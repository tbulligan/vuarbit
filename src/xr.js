import * as THREE from 'three';
import {
  applyStickDeadzone,
  clamp,
  computeVrClipFade,
  cycleTimeOfDay,
  getSceneById,
  hasSuppressionMechanics,
  setUnilateralEyeMode,
  stepPrimarySeverity,
  stepSnapTurn,
  toggleCompareNormal,
  toggleGlasses,
  updateHeldRotation,
} from './state.js';
import { NO_RAYCAST } from './scene/scene_utils.js';
import { createXrQuickPanel } from './xr_panel.js';

const DEFAULT_BOUNDS = { minX: -3.8, maxX: 3.8, minZ: -4.15, maxZ: 4.2 };
const PLAYER_RADIUS = 0.30;
const XR_WALK_SPEED = 2.0;
const VR_HELD_ROT_SPEED = 2.2;
const XR_FRAMEBUFFER_SCALE = 0.85;
const LASER_MAX_LEN = 2.2;

function wrapAngleDelta(delta) {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function readStickAxes(gp) {
  const axes = gp?.axes;
  if (!axes || axes.length === 0) return { x: 0, y: 0 };
  if (axes.length >= 4) return { x: axes[2] || 0, y: axes[3] || 0 };
  return { x: axes[0] || 0, y: axes[1] || 0 };
}

function isBtnPressed(gp, idx) {
  return Boolean(gp?.buttons?.[idx]?.pressed);
}

/**
 * WebXR immersive-vr session manager, HMD pose rig, 6-DoF clipping guard,
 * right-controller laser/hand-anchored held props, and in-VR 3D quick-settings panel.
 */
export function createXrManager(renderer, state, sceneApi, controls, callbacks = {}) {
  let activeSceneApi = sceneApi;
  let colliders = activeSceneApi.colliders || [];
  let bounds = activeSceneApi.bounds || DEFAULT_BOUNDS;
  let supported = false;
  let presenting = false;
  let activeSession = null;
  let entering = false;
  let disposed = false;

  const xrRig = new THREE.Group();
  xrRig.name = 'vuarbit-xr-rig';
  const rigCamera = new THREE.PerspectiveCamera(62, 1, 0.02, 30.0);
  xrRig.add(rigCamera);

  // Subtle right-controller laser & tip reticle dot (non-raycastable, zero-GC)
  const laserGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -1),
  ]);
  const laserMat = new THREE.LineBasicMaterial({
    color: '#cfe4ff',
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    fog: false,
  });
  const laserLine = new THREE.Line(laserGeo, laserMat);
  laserLine.name = 'vuarbit-xr-laser';
  laserLine.visible = false;
  laserLine.renderOrder = 20;
  laserLine.raycast = NO_RAYCAST;

  const dotGeo = new THREE.SphereGeometry(0.0055, 8, 8);
  const dotMat = new THREE.MeshBasicMaterial({
    color: '#e8f4ff',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    fog: false,
  });
  const laserDot = new THREE.Mesh(dotGeo, dotMat);
  laserDot.name = 'vuarbit-xr-laser-dot';
  laserDot.visible = false;
  laserDot.renderOrder = 21;
  laserDot.raycast = NO_RAYCAST;

  // Post-shader pathology-immune overlay scene (holds VR quick-settings panel + its laser & dot)
  const xrOverlayScene = new THREE.Scene();
  const overlayLaserPos = new Float32Array(6);
  const overlayLaserGeo = new THREE.BufferGeometry();
  overlayLaserGeo.setAttribute('position', new THREE.BufferAttribute(overlayLaserPos, 3));
  const overlayLaserMat = new THREE.LineBasicMaterial({
    color: '#cfe4ff',
    transparent: true,
    opacity: 0.72,
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });
  const overlayLaserLine = new THREE.Line(overlayLaserGeo, overlayLaserMat);
  overlayLaserLine.frustumCulled = false;
  overlayLaserLine.visible = false;
  overlayLaserLine.renderOrder = 20;
  overlayLaserLine.raycast = NO_RAYCAST;

  const overlayDotMat = new THREE.MeshBasicMaterial({
    color: '#eef6ff',
    transparent: true,
    opacity: 0.95,
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });
  const overlayLaserDot = new THREE.Mesh(dotGeo, overlayDotMat);
  overlayLaserDot.visible = false;
  overlayLaserDot.renderOrder = 21;
  overlayLaserDot.raycast = NO_RAYCAST;
  xrOverlayScene.add(overlayLaserLine, overlayLaserDot);

  // WebXR target-ray controller tracking (slots 0 & 1) for right laser aiming & quick-settings panel
  const ctrlSlots = [];
  let rightSlotIdx = -1;
  const ctrlCleanups = [];

  function resolveRightSlot() {
    let fallback = -1;
    for (let i = 0; i < ctrlSlots.length; i += 1) {
      const slot = ctrlSlots[i];
      if (!slot.connected) continue;
      if (slot.handedness === 'right') return i;
      if (fallback < 0 && slot.handedness !== 'left') fallback = i;
    }
    return fallback;
  }

  function attachLaserToRightSlot() {
    if (laserLine.parent) laserLine.parent.remove(laserLine);
    if (laserDot.parent) laserDot.parent.remove(laserDot);
    rightSlotIdx = resolveRightSlot();
    if (rightSlotIdx >= 0) {
      ctrlSlots[rightSlotIdx].ray.add(laserLine);
      ctrlSlots[rightSlotIdx].ray.add(laserDot);
    } else {
      laserLine.visible = false;
      laserDot.visible = false;
    }
  }

  if (renderer?.xr?.getController) {
    for (let i = 0; i < 2; i += 1) {
      const ray = renderer.xr.getController(i);
      xrRig.add(ray);
      const slot = { ray, connected: false, handedness: null };
      ctrlSlots.push(slot);

      const onConnected = (ev) => {
        slot.connected = true;
        slot.handedness = ev?.data?.handedness || null;
        attachLaserToRightSlot();
      };
      const onDisconnected = () => {
        slot.connected = false;
        slot.handedness = null;
        attachLaserToRightSlot();
      };
      const onSelect = (ev) => {
        if (!presenting || !quickPanel.isOpen() || state.eyesClosed || ev?.data?.gamepad) return;
        quickPanel.triggerHovered(state);
      };
      ray.addEventListener?.('connected', onConnected);
      ray.addEventListener?.('disconnected', onDisconnected);
      ray.addEventListener?.('select', onSelect);
      ctrlCleanups.push(() => {
        ray.removeEventListener?.('connected', onConnected);
        ray.removeEventListener?.('disconnected', onDisconnected);
        ray.removeEventListener?.('select', onSelect);
      });
    }
  }

  // Diegetic in-VR 3D quick-settings panel (Left Grip + X chord, rendered pathology-immune in xrOverlayScene)
  const quickPanel = createXrQuickPanel({
    onCyclePersona(dir) {
      callbacks.onCyclePersona?.(dir);
    },
    onStepSeverity(dir) {
      stepPrimarySeverity(state, dir);
    },
    onCycleScene(dir) {
      callbacks.onCycleScene?.(dir);
    },
    onEyeMode(mode) {
      setUnilateralEyeMode(state, mode);
    },
    onTimeOfDay(tod) {
      if (!getSceneById(state.sceneId)?.fixedTimeOfDay) {
        state.timeOfDay = tod;
      }
    },
    onLightsToggle() {
      if (state.sceneId !== 'car_passenger') {
        state.lightsOn = state.lightsOn === false;
      }
    },
    onGlassesToggle() {
      toggleGlasses(state);
    },
    onCompareToggle() {
      toggleCompareNormal(state);
    },
    onLanguageChange(lang) {
      if (callbacks.onLanguageChange) {
        callbacks.onLanguageChange(lang);
      } else {
        state.language = lang;
      }
    },
    onExitVr() {
      exitVr();
    },
  });
  xrOverlayScene.add(quickPanel.mesh);
  let panelNeedsReposition = false;
  let hasShownInitialPanel = false;
  let panelNeedsInitialOpen = false;

  const standPos = activeSceneApi.standPose.position.clone();
  let standEyeY = activeSceneApi.standPose.position.y || 1.40;
  let standBaseGroundY = activeSceneApi.getGroundY ? activeSceneApi.getGroundY(standPos.x, standPos.z) : 0;
  let smoothedGroundY = standBaseGroundY;
  let seatPos = activeSceneApi.seatPose.xrPosition || activeSceneApi.seatPose.position;
  let rigYaw = activeSceneApi.seatPose?.xrYaw ?? activeSceneApi.seatPose?.yaw ?? 0;
  let seatPanX = 0;
  let seatPanZ = 0;

  let snapLatched = false;
  let lGripChordUsed = false;
  const prevBtns = {
    rTrig: false,
    lTrig: false,
    lGrip: false,
    a: false,
    b: false,
    x: false,
    y: false,
    lStick: false,
    rStick: false,
  };

  let hasPrevHmd = false;
  let prevHmdYaw = 0;
  let prevHmdPitch = 0;
  let needsHmdZero = false;
  const hmdZeroOffset = new THREE.Vector3();
  const hmdLocalPos = new THREE.Vector3();
  const hmdLocalQuat = new THREE.Quaternion();
  const hmdLocalScale = new THREE.Vector3();
  const zeroRotated = new THREE.Vector3();

  const hmdEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const hmdForward = new THREE.Vector3();
  const hmdRight = new THREE.Vector3();
  const moveDir = new THREE.Vector3();
  const rayOrigin = new THREE.Vector3();
  const rayDir = new THREE.Vector3();
  const rayQuat = new THREE.Quaternion();
  const rayScale = new THREE.Vector3();
  const panelRaycaster = new THREE.Raycaster();
  const panelHits = [];

  if (renderer?.xr) {
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    renderer.xr.setFramebufferScaleFactor?.(XR_FRAMEBUFFER_SCALE);
    renderer.xr.addEventListener?.('sessionend', onSessionEnd);
  }

  function resetButtonState() {
    snapLatched = false;
    lGripChordUsed = false;
    for (const k of Object.keys(prevBtns)) {
      prevBtns[k] = false;
    }
  }

  function syncRigFromScene(preserveMode = false) {
    if (!preserveMode) {
      state.mode = activeSceneApi.defaultMode || 'standing';
    } else if (state.mode === 'standing' && activeSceneApi.canStand === false) {
      state.mode = 'seated';
    }
    state.lean = 0;
    seatPanX = 0;
    seatPanZ = 0;
    standPos.copy(activeSceneApi.standPose.position);
    standEyeY = activeSceneApi.standPose.position.y || 1.40;
    standBaseGroundY = activeSceneApi.getGroundY ? activeSceneApi.getGroundY(standPos.x, standPos.z) : 0;
    smoothedGroundY = standBaseGroundY;
    seatPos = activeSceneApi.seatPose.xrPosition || activeSceneApi.seatPose.position;
    const pose = state.mode === 'seated' ? activeSceneApi.seatPose : activeSceneApi.standPose;
    rigYaw = pose?.xrYaw ?? pose?.yaw ?? 0;
    hasPrevHmd = false;
    needsHmdZero = true;
    hmdZeroOffset.set(0, 0, 0);
    updateRigTransform(0);
  }

  function collidesAt(x, z) {
    if (x < bounds.minX + PLAYER_RADIUS || x > bounds.maxX - PLAYER_RADIUS) return true;
    if (z < bounds.minZ + PLAYER_RADIUS || z > bounds.maxZ - PLAYER_RADIUS) return true;
    for (const c of colliders) {
      if (
        x + PLAYER_RADIUS > c.minX &&
        x - PLAYER_RADIUS < c.maxX &&
        z + PLAYER_RADIUS > c.minZ &&
        z - PLAYER_RADIUS < c.maxZ
      ) {
        return true;
      }
    }
    if (activeSceneApi.collidesDynamic && activeSceneApi.collidesDynamic(x, z, PLAYER_RADIUS)) {
      return true;
    }
    return false;
  }

  function getSeatedLeanFwd() {
    return activeSceneApi.seatLeanRange?.fwd ?? (activeSceneApi.canStand === false ? 0.18 : 0.28);
  }

  function updateRigTransform(step) {
    xrRig.rotation.set(0, rigYaw, 0);
    if (state.mode === 'seated') {
      const panBounds = activeSceneApi.seatPanBounds || { minX: -0.34, maxX: 0.34, minZ: -0.48, maxZ: 0.12 };
      const fwdLean = (state.lean || 0) * getSeatedLeanFwd();
      const dropFwd = activeSceneApi.seatLeanRange?.drop ?? (activeSceneApi.canStand === false ? 0.08 : 0.24);
      const dropBack = activeSceneApi.canStand === false ? 0.03 : 0.05;
      const dropLean = Math.max(0, state.lean || 0) * dropFwd - Math.min(0, state.lean || 0) * dropBack;
      const fwdX = -Math.sin(rigYaw) * fwdLean;
      const fwdZ = -Math.cos(rigYaw) * fwdLean;
      seatPanX = clamp(seatPanX, panBounds.minX - fwdX, panBounds.maxX - fwdX);
      seatPanZ = clamp(seatPanZ, panBounds.minZ - fwdZ, panBounds.maxZ - fwdZ);
      xrRig.position.set(seatPos.x + fwdX + seatPanX, seatPos.y - dropLean, seatPos.z + fwdZ + seatPanZ);
    } else {
      const fwdLean = (state.lean || 0) * 0.20;
      const dropLean = Math.max(0, state.lean || 0) * 0.08;
      const targetGroundY = activeSceneApi.getGroundY
        ? activeSceneApi.getGroundY(standPos.x, standPos.z)
        : standBaseGroundY;
      smoothedGroundY += (targetGroundY - smoothedGroundY) * (step > 0 ? 1 - Math.exp(-14 * step) : 1);
      const groundDeltaY = smoothedGroundY - standBaseGroundY;
      xrRig.position.set(
        standPos.x - Math.sin(rigYaw) * fwdLean,
        standEyeY + groundDeltaY - dropLean,
        standPos.z - Math.cos(rigYaw) * fwdLean
      );
    }
    // Subtract initial HMD local offset rotated into rig yaw so eyes spawn dead-center on seatPose/standPose
    if (hmdZeroOffset.lengthSq() > 1e-8) {
      const c = Math.cos(rigYaw);
      const s = Math.sin(rigYaw);
      zeroRotated.set(
        hmdZeroOffset.x * c + hmdZeroOffset.z * s,
        hmdZeroOffset.y,
        -hmdZeroOffset.x * s + hmdZeroOffset.z * c
      );
      xrRig.position.sub(zeroRotated);
    }
    xrRig.updateMatrixWorld(true);
  }

  function getRightAimRay(headCamera) {
    if (rightSlotIdx >= 0 && ctrlSlots[rightSlotIdx]?.connected) {
      const ctrl = ctrlSlots[rightSlotIdx].ray;
      ctrl.updateMatrixWorld(true);
      ctrl.matrixWorld.decompose(rayOrigin, rayQuat, rayScale);
      rayDir.set(0, 0, -1).applyQuaternion(rayQuat).normalize();
      return { hasControllerRay: true, origin: rayOrigin, direction: rayDir };
    }
    if (headCamera) {
      rayOrigin.copy(headCamera.position);
      headCamera.getWorldDirection(rayDir);
      return { hasControllerRay: false, origin: rayOrigin, direction: rayDir };
    }
    return null;
  }

  function updateLaserPointer(headCamera) {
    const hasRightCtrl = rightSlotIdx >= 0 && ctrlSlots[rightSlotIdx]?.connected;
    const panelOpen = quickPanel.isOpen();
    const showLaser = presenting && hasRightCtrl && !state.eyesClosed && (panelOpen || !state.holding);
    if (!showLaser) {
      laserLine.visible = false;
      laserDot.visible = false;
      overlayLaserLine.visible = false;
      overlayLaserDot.visible = false;
      if (panelOpen && headCamera) {
        // Fallback head-gaze pointer when no controller ray is connected
        panelRaycaster.set(headCamera.position, headCamera.getWorldDirection(rayDir));
        panelRaycaster.near = 0.05;
        panelRaycaster.far = 3.0;
        panelHits.length = 0;
        panelRaycaster.intersectObject(quickPanel.mesh, false, panelHits);
        quickPanel.setHoverUv(panelHits.length > 0 ? panelHits[0].uv : null);
      }
      return;
    }

    const aim = getRightAimRay(headCamera);
    if (!aim) {
      laserLine.visible = false;
      laserDot.visible = false;
      overlayLaserLine.visible = false;
      overlayLaserDot.visible = false;
      return;
    }

    let len = LASER_MAX_LEN;
    let isTarget = false;
    if (panelOpen) {
      // Render laser + dot inside pathology-immune xrOverlayScene when quick panel is open
      laserLine.visible = false;
      laserDot.visible = false;
      panelRaycaster.set(aim.origin, aim.direction);
      panelRaycaster.near = 0.05;
      panelRaycaster.far = 3.0;
      panelHits.length = 0;
      panelRaycaster.intersectObject(quickPanel.mesh, false, panelHits);
      if (panelHits.length > 0) {
        len = panelHits[0].distance;
        const hov = quickPanel.setHoverUv(panelHits[0].uv);
        isTarget = Boolean(hov);
      } else {
        quickPanel.setHoverUv(null);
      }
      const endX = aim.origin.x + aim.direction.x * Math.max(0.05, len);
      const endY = aim.origin.y + aim.direction.y * Math.max(0.05, len);
      const endZ = aim.origin.z + aim.direction.z * Math.max(0.05, len);
      overlayLaserPos[0] = aim.origin.x;
      overlayLaserPos[1] = aim.origin.y;
      overlayLaserPos[2] = aim.origin.z;
      overlayLaserPos[3] = endX;
      overlayLaserPos[4] = endY;
      overlayLaserPos[5] = endZ;
      overlayLaserGeo.attributes.position.needsUpdate = true;
      overlayLaserLine.visible = true;
      overlayLaserMat.opacity = isTarget ? 0.92 : 0.48;
      overlayLaserMat.color.set(isTarget ? '#8cc8ff' : '#d6e8ff');
      overlayLaserDot.visible = panelHits.length > 0;
      overlayLaserDot.position.set(endX, endY, endZ);
      overlayDotMat.opacity = isTarget ? 1.0 : 0.60;
      return;
    }

    overlayLaserLine.visible = false;
    overlayLaserDot.visible = false;
    const hit = controls.hitTestRay?.(aim.origin, aim.direction, LASER_MAX_LEN);
    if (hit) {
      len = Math.min(LASER_MAX_LEN, hit.distance);
      isTarget = true;
    }

    laserLine.visible = true;
    laserLine.scale.set(1, 1, Math.max(0.05, len));
    laserMat.opacity = isTarget ? 0.78 : 0.32;
    laserMat.color.set(isTarget ? '#8cc8ff' : '#cfe4ff');

    laserDot.visible = isTarget;
    laserDot.position.set(0, 0, -Math.max(0.05, len));
    dotMat.opacity = isTarget ? 0.95 : 0.45;
  }

  function onSessionEnd() {
    activeSession = null;
    if (!presenting && !state.xrPresenting) return;
    presenting = false;
    state.xrPresenting = false;
    state.squinting = false;
    state.vrClipFade = 0;
    hasPrevHmd = false;
    laserLine.visible = false;
    laserDot.visible = false;
    overlayLaserLine.visible = false;
    overlayLaserDot.visible = false;
    quickPanel.close();
    panelNeedsInitialOpen = false;
    resetButtonState();
    if (xrRig.parent) {
      xrRig.parent.remove(xrRig);
    }
    callbacks.onSessionEnd?.();
  }

  async function enterVr() {
    if (disposed || entering || presenting || !supported || !navigator.xr) return false;
    entering = true;
    let acquiredSession = null;
    try {
      acquiredSession = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local', 'local-floor', 'bounded-floor'],
      });
      if (disposed) {
        await acquiredSession.end().catch(() => {});
        return false;
      }
      activeSession = acquiredSession;
      await renderer.xr.setSession(acquiredSession);
      renderer.xr.setFoveation?.(0.85);
      presenting = true;
      state.xrPresenting = true;
      state.vrClipFade = 0;
      resetButtonState();
      if (xrRig.parent !== activeSceneApi.scene) {
        activeSceneApi.scene.add(xrRig);
      }
      syncRigFromScene(true);
      if (!hasShownInitialPanel) {
        panelNeedsInitialOpen = true;
      }
      callbacks.onSessionStart?.();
      return true;
    } catch {
      if (acquiredSession) {
        await acquiredSession.end().catch(() => {});
      }
      activeSession = null;
      presenting = false;
      state.xrPresenting = false;
      callbacks.onSessionError?.();
      return false;
    } finally {
      entering = false;
    }
  }

  async function exitVr() {
    if (!activeSession) return;
    try {
      await activeSession.end();
    } catch {
      onSessionEnd();
    }
  }

  function setScene(nextSceneApi) {
    if (!nextSceneApi) return;
    if (xrRig.parent) {
      xrRig.parent.remove(xrRig);
    }
    activeSceneApi = nextSceneApi;
    colliders = activeSceneApi.colliders || [];
    bounds = activeSceneApi.bounds || DEFAULT_BOUNDS;
    state.vrClipFade = 0;
    if (presenting) {
      activeSceneApi.scene.add(xrRig);
      syncRigFromScene(false);
      if (quickPanel.isOpen()) {
        panelNeedsReposition = true;
      }
    }
  }

  function pollControllers(step, headCamera) {
    const session = renderer.xr.getSession?.();
    if (!session || !session.inputSources) return;

    let leftGp = null;
    let rightGp = null;
    for (const src of session.inputSources) {
      if (!src.gamepad) continue;
      if (src.handedness === 'left') leftGp = src.gamepad;
      else if (src.handedness === 'right') rightGp = src.gamepad;
      else if (!rightGp) rightGp = src.gamepad;
    }

    const rTrig = isBtnPressed(rightGp, 0);
    const lTrig = isBtnPressed(leftGp, 0);
    const rGrip = isBtnPressed(rightGp, 1);
    const lGrip = isBtnPressed(leftGp, 1);
    const aBtn = isBtnPressed(rightGp, 4);
    const bBtn = isBtnPressed(rightGp, 5);
    const xBtn = isBtnPressed(leftGp, 4);
    const yBtn = isBtnPressed(leftGp, 5);
    const lStickBtn = isBtnPressed(leftGp, 3);
    const rStickBtn = isBtnPressed(rightGp, 3);

    // Continuous squint on Right Grip hold
    state.squinting = !state.eyesClosed && rGrip;

    // Left Grip + X chord toggles the in-VR 3D quick-settings panel (without misfiring Focus or Time of Day)
    if (lGrip && xBtn && !prevBtns.x) {
      lGripChordUsed = true;
      if (quickPanel.isOpen()) {
        quickPanel.close();
      } else {
        if (state.eyesClosed) {
          state.eyesClosed = false;
          state.focusing = hasSuppressionMechanics(state.settings);
        }
        quickPanel.open(headCamera, state);
      }
    } else if (xBtn && !prevBtns.x && !lGrip && !getSceneById(state.sceneId)?.fixedTimeOfDay) {
      state.timeOfDay = cycleTimeOfDay(state.timeOfDay);
    }

    // Left Grip release (when not used as panel chord) toggles Focus suppression
    if (!lGrip && prevBtns.lGrip) {
      if (!lGripChordUsed && !state.eyesClosed) {
        state.focusing = !state.focusing;
      }
      lGripChordUsed = false;
    }

    // Edge-triggered clinical & interaction controls
    if (aBtn && !prevBtns.a) {
      toggleGlasses(state);
    }
    if (bBtn && !prevBtns.b) {
      toggleCompareNormal(state);
    }
    if (yBtn && !prevBtns.y) {
      state.eyesClosed = !state.eyesClosed;
      if (state.eyesClosed) {
        state.focusing = false;
        if (quickPanel.isOpen()) quickPanel.close();
      } else {
        state.focusing = hasSuppressionMechanics(state.settings);
      }
    }
    if (lStickBtn && !prevBtns.lStick && state.sceneId !== 'car_passenger') {
      state.lightsOn = state.lightsOn === false;
    }
    if (rStickBtn && !prevBtns.rStick && activeSceneApi.canStand !== false) {
      controls.toggleSeatMode();
      syncRigFromScene(true);
    }
    if (lTrig && !prevBtns.lTrig && state.holding) {
      controls.toggleGrab(headCamera);
    }
    if (rTrig && !prevBtns.rTrig) {
      if (quickPanel.isOpen()) {
        if (!state.eyesClosed) {
          quickPanel.triggerHovered(state);
        }
      } else if (state.holding) {
        const acted = controls.triggerPrimaryAction(headCamera, true);
        if (!acted) {
          controls.toggleGrab(headCamera);
        }
      } else {
        const aim = getRightAimRay(headCamera);
        let handled = false;
        if (aim?.hasControllerRay) {
          handled =
            Boolean(controls.grabWithRay?.(aim.origin, aim.direction, LASER_MAX_LEN)) ||
            Boolean(controls.triggerActionWithRay?.(aim.origin, aim.direction, LASER_MAX_LEN));
        }
        if (!handled) {
          const grabbed = controls.toggleGrab(headCamera);
          if (!grabbed) {
            controls.triggerPrimaryAction(headCamera);
          }
        }
      }
    }

    prevBtns.rTrig = rTrig;
    prevBtns.lTrig = lTrig;
    prevBtns.lGrip = lGrip;
    prevBtns.a = aBtn;
    prevBtns.b = bBtn;
    prevBtns.x = xBtn;
    prevBtns.y = yBtn;
    prevBtns.lStick = lStickBtn;
    prevBtns.rStick = rStickBtn;

    // Right thumbstick: rotate held object (X) & held Z distance (Y), or 30 deg snap-turn (X) & lean (Y)
    const rStick = readStickAxes(rightGp);
    if (state.holding) {
      const rx = applyStickDeadzone(rStick.x);
      if (rx !== 0) {
        updateHeldRotation(state.heldRot, rx * VR_HELD_ROT_SPEED * step, 0, 1.0);
      }
      // Keep snap-turn latched while stick stays deflected so dropping an object never misfires a 30 deg turn
      snapLatched = stepSnapTurn(rStick.x, true).latched;
    } else {
      const snap = stepSnapTurn(rStick.x, snapLatched);
      snapLatched = snap.latched;
      if (snap.deltaYaw !== 0) {
        rigYaw += snap.deltaYaw;
        if (hasPrevHmd) {
          prevHmdYaw += snap.deltaYaw;
        }
      }
    }
    const ry = applyStickDeadzone(rStick.y);
    if (ry !== 0) {
      if (state.holding) {
        const heldItem = activeSceneApi.pickables.find((p) => p.id === state.holding);
        const halfDepth = heldItem?.halfDepth || 0.048;
        const minZ = (state.glassesOn ? 0.048 : 0.042) + halfDepth;
        const maxZ = Number.isFinite(heldItem?.maxHoldZ) ? heldItem.maxHoldZ : 0.65;
        const zDist = clamp(state.heldOffset.z, 0.07, 0.50);
        const zSpeed = 0.20 + 0.45 * zDist;
        state.heldOffset.z = clamp(state.heldOffset.z + ry * zSpeed * step, minZ, maxZ);
      } else {
        state.lean = clamp((state.lean || 0) - ry * 1.15 * step, -0.25, 1.0);
      }
    }

    // Left thumbstick: HMD-oriented walk (standing), desk pan (seated), or head-anchored held XY
    const lStick = readStickAxes(leftGp);
    const lx = applyStickDeadzone(lStick.x);
    const ly = applyStickDeadzone(lStick.y);
    if (lx !== 0 || ly !== 0) {
      const heldItem = state.holding ? activeSceneApi.pickables.find((p) => p.id === state.holding) : null;
      if (heldItem && heldItem.anchorToHead !== false) {
        const zDist = clamp(state.heldOffset.z, 0.07, 0.50);
        const xySpeed = 0.68 * zDist;
        state.heldOffset.x = clamp(state.heldOffset.x + lx * xySpeed * step, -0.22, 0.22);
        state.heldOffset.y = clamp(state.heldOffset.y - ly * xySpeed * step, -0.18, 0.16);
      } else {
        headCamera.getWorldDirection(hmdForward);
        hmdForward.y = 0;
        if (hmdForward.lengthSq() > 1e-6) {
          hmdForward.normalize();
        } else {
          hmdForward.set(-Math.sin(rigYaw), 0, -Math.cos(rigYaw));
        }
        hmdRight.set(-hmdForward.z, 0, hmdForward.x);
        moveDir.set(0, 0, 0).addScaledVector(hmdForward, -ly).addScaledVector(hmdRight, lx);
        if (moveDir.lengthSq() > 1e-6) {
          if (state.mode === 'seated') {
            const panBounds = activeSceneApi.seatPanBounds || { minX: -0.34, maxX: 0.34, minZ: -0.48, maxZ: 0.12 };
            const panSpeed = 0.34 - 0.14 * clamp(state.lean || 0, 0, 1);
            moveDir.multiplyScalar(panSpeed * step);
            const fwdLean = (state.lean || 0) * getSeatedLeanFwd();
            const fwdX = -Math.sin(rigYaw) * fwdLean;
            const fwdZ = -Math.cos(rigYaw) * fwdLean;
            seatPanX = clamp(seatPanX + moveDir.x, panBounds.minX - fwdX, panBounds.maxX - fwdX);
            seatPanZ = clamp(seatPanZ + moveDir.z, panBounds.minZ - fwdZ, panBounds.maxZ - fwdZ);
          } else {
            moveDir.multiplyScalar(XR_WALK_SPEED * step);
            const nextX = standPos.x + moveDir.x;
            if (!collidesAt(nextX, standPos.z)) {
              standPos.x = nextX;
            }
            const nextZ = standPos.z + moveDir.z;
            if (!collidesAt(standPos.x, nextZ)) {
              standPos.z = nextZ;
            }
          }
        }
      }
    }
  }

  function update(dt, _xrFrame, headCamera) {
    if (!presenting || !headCamera) return;
    const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);

    rigCamera.near = headCamera.near;
    rigCamera.far = headCamera.far;

    // 1. Update rig from previous pose, sync XR stereo cameras, capture initial HMD zero-offset if needed
    updateRigTransform(step);
    renderer.xr.updateCamera(rigCamera);
    if (needsHmdZero) {
      rigCamera.matrix.decompose(hmdLocalPos, hmdLocalQuat, hmdLocalScale);
      hmdZeroOffset.copy(hmdLocalPos);
      needsHmdZero = false;
      updateRigTransform(step);
      renderer.xr.updateCamera(rigCamera);
    }
    const xrCam = renderer.xr.getCamera();
    xrCam.matrixWorld.decompose(headCamera.position, headCamera.quaternion, headCamera.scale);
    headCamera.updateMatrixWorld(true);

    pollControllers(step, headCamera);

    // 2. Apply any controller movement/snap-turn immediately to rig + stereo cameras for zero-lag rendering
    updateRigTransform(step);
    renderer.xr.updateCamera(rigCamera);
    if (needsHmdZero) {
      rigCamera.matrix.decompose(hmdLocalPos, hmdLocalQuat, hmdLocalScale);
      hmdZeroOffset.copy(hmdLocalPos);
      needsHmdZero = false;
      updateRigTransform(step);
      renderer.xr.updateCamera(rigCamera);
    }
    xrCam.matrixWorld.decompose(headCamera.position, headCamera.quaternion, headCamera.scale);
    headCamera.updateMatrixWorld(true);

    // Auto-open VR Controls help panel once on first VR entry (after real HMD pose is ready),
    // or reposition an already-open panel after a scene switch inside VR
    if (panelNeedsInitialOpen) {
      panelNeedsInitialOpen = false;
      hasShownInitialPanel = true;
      if (!quickPanel.isOpen()) {
        if (state.eyesClosed) {
          state.eyesClosed = false;
          state.focusing = hasSuppressionMechanics(state.settings);
        }
        quickPanel.open(headCamera, state, 'help');
      }
      panelNeedsReposition = false;
    } else if (panelNeedsReposition && quickPanel.isOpen()) {
      panelNeedsReposition = false;
      quickPanel.placeInFrontOf(headCamera);
    }

    // 3. Update right-controller laser aim and 3D quick-settings panel
    updateLaserPointer(headCamera);
    if (quickPanel.isOpen()) {
      quickPanel.sync(state);
    }

    // 4. 6-DoF VR clipping guard: smooth fade-to-black when physical head enters desks, seatbacks, or walls
    const clipBounds = activeSceneApi.vrBounds || bounds;
    const targetClipFade = computeVrClipFade(headCamera.position, clipBounds, activeSceneApi.vrClipBoxes, {
      maxY: activeSceneApi.vrCeilingY,
    });
    const clipRate = targetClipFade > (state.vrClipFade || 0) ? 18 : 12;
    const clipAlpha = 1 - Math.exp(-clipRate * step);
    const nextFade = (state.vrClipFade || 0) + (targetClipFade - (state.vrClipFade || 0)) * clipAlpha;
    state.vrClipFade = nextFade < 0.002 ? 0 : clamp(nextFade, 0, 1);

    // 5. Feed HMD angular velocity into Alexander's law MLN fast-pan spikes and vitreous floater inertia
    hmdEuler.setFromQuaternion(headCamera.quaternion, 'YXZ');
    const curYaw = hmdEuler.y;
    const curPitch = hmdEuler.x;
    state.yaw = curYaw;
    state.pitch = curPitch;
    state.headYaw = curYaw;
    state.headPitch = curPitch;
    state.eyeYaw = 0;
    state.eyePitch = 0;
    if (hasPrevHmd && step > 1e-4) {
      const vx = -wrapAngleDelta(curYaw - prevHmdYaw) / step;
      const vy = -wrapAngleDelta(curPitch - prevHmdPitch) / step;
      const vMag = Math.hypot(vx, vy);
      if (vMag < 0.04) {
        state.gazeVel = 0;
        state.gazeVelX = 0;
        state.gazeVelY = 0;
      } else {
        state.gazeVel = vMag;
        state.gazeVelX = vx;
        state.gazeVelY = vy;
      }
    } else {
      state.gazeVel = 0;
      state.gazeVelX = 0;
      state.gazeVelY = 0;
      hasPrevHmd = true;
    }
    prevHmdYaw = curYaw;
    prevHmdPitch = curPitch;
  }

  // Probe immersive-vr support asynchronously (hidden on non-XR desktop/mobile browsers)
  if (typeof navigator !== 'undefined' && navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
    navigator.xr
      .isSessionSupported('immersive-vr')
      .then((ok) => {
        if (disposed) return;
        supported = Boolean(ok);
        callbacks.onSupportChange?.(supported);
      })
      .catch(() => {
        if (disposed) return;
        supported = false;
        callbacks.onSupportChange?.(false);
      });
  }

  function dispose() {
    disposed = true;
    renderer?.xr?.removeEventListener?.('sessionend', onSessionEnd);
    for (let i = 0; i < ctrlCleanups.length; i += 1) {
      ctrlCleanups[i]();
    }
    ctrlCleanups.length = 0;
    if (activeSession) {
      activeSession.end().catch(() => {});
      activeSession = null;
    }
    presenting = false;
    state.xrPresenting = false;
    state.vrClipFade = 0;
    quickPanel.dispose();
    laserGeo.dispose();
    laserMat.dispose();
    dotGeo.dispose();
    dotMat.dispose();
    overlayLaserGeo.dispose();
    overlayLaserMat.dispose();
    overlayDotMat.dispose();
    if (xrRig.parent) {
      xrRig.parent.remove(xrRig);
    }
  }

  return {
    isSupported: () => supported,
    isPresenting: () => presenting,
    getOverlayScene: () => (presenting && quickPanel.isOpen() ? xrOverlayScene : null),
    enterVr,
    exitVr,
    setScene,
    update,
    dispose,
  };
}
