import * as THREE from 'three';
import {
  applyStickDeadzone,
  clamp,
  cycleTimeOfDay,
  getSceneById,
  hasSuppressionMechanics,
  stepSnapTurn,
  toggleCompareNormal,
  toggleGlasses,
} from './state.js';

const DEFAULT_BOUNDS = { minX: -3.8, maxX: 3.8, minZ: -4.15, maxZ: 4.2 };
const PLAYER_RADIUS = 0.30;
const XR_WALK_SPEED = 2.0;
const XR_FRAMEBUFFER_SCALE = 0.8;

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
 * WebXR immersive-vr session manager, HMD pose rig, and Quest Touch controller bindings.
 * Uses a dedicated rigCamera child of xrRig so odCamera stays root-level (world-space) and
 * keeps its 2D 62 deg FOV untouched after exiting VR.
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

  const standPos = activeSceneApi.standPose.position.clone();
  let standEyeY = activeSceneApi.standPose.position.y || 1.40;
  let standBaseGroundY = activeSceneApi.getGroundY ? activeSceneApi.getGroundY(standPos.x, standPos.z) : 0;
  let smoothedGroundY = standBaseGroundY;
  let seatPos = activeSceneApi.seatPose.position;
  let rigYaw = activeSceneApi.seatPose?.xrYaw ?? activeSceneApi.seatPose?.yaw ?? 0;
  let seatPanX = 0;
  let seatPanZ = 0;

  let snapLatched = false;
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

  if (renderer?.xr) {
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    renderer.xr.setFramebufferScaleFactor?.(XR_FRAMEBUFFER_SCALE);
    renderer.xr.addEventListener?.('sessionend', onSessionEnd);
  }

  function resetButtonState() {
    snapLatched = false;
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
    seatPos = activeSceneApi.seatPose.position;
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

  function onSessionEnd() {
    activeSession = null;
    if (!presenting && !state.xrPresenting) return;
    presenting = false;
    state.xrPresenting = false;
    state.squinting = false;
    hasPrevHmd = false;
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
      renderer.xr.setFoveation?.(1.0);
      presenting = true;
      state.xrPresenting = true;
      resetButtonState();
      if (xrRig.parent !== activeSceneApi.scene) {
        activeSceneApi.scene.add(xrRig);
      }
      syncRigFromScene(true);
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
    if (presenting) {
      activeSceneApi.scene.add(xrRig);
      syncRigFromScene(false);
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

    // Edge-triggered clinical & interaction controls
    if (aBtn && !prevBtns.a) {
      toggleGlasses(state);
    }
    if (bBtn && !prevBtns.b) {
      toggleCompareNormal(state);
    }
    if (xBtn && !prevBtns.x && !getSceneById(state.sceneId)?.fixedTimeOfDay) {
      state.timeOfDay = cycleTimeOfDay(state.timeOfDay);
    }
    if (yBtn && !prevBtns.y) {
      state.eyesClosed = !state.eyesClosed;
      if (state.eyesClosed) {
        state.focusing = false;
      } else {
        state.focusing = hasSuppressionMechanics(state.settings);
      }
    }
    if (lGrip && !prevBtns.lGrip && !state.eyesClosed) {
      state.focusing = !state.focusing;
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
      if (state.holding) {
        const acted = controls.triggerPrimaryAction(headCamera);
        if (!acted) {
          controls.toggleGrab(headCamera);
        }
      } else {
        const grabbed = controls.toggleGrab(headCamera);
        if (!grabbed) {
          controls.triggerPrimaryAction(headCamera);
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

    // Right thumbstick: 30 deg comfort snap-turn (X) + lean / held Z distance (Y)
    const rStick = readStickAxes(rightGp);
    const snap = stepSnapTurn(rStick.x, snapLatched);
    snapLatched = snap.latched;
    if (snap.deltaYaw !== 0) {
      rigYaw += snap.deltaYaw;
      if (hasPrevHmd) {
        prevHmdYaw += snap.deltaYaw;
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

    // Left thumbstick: HMD-oriented walk (standing), desk pan (seated), or held XY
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

    // 3. Feed HMD angular velocity into Alexander's law MLN fast-pan spikes and vitreous floater inertia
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
    if (activeSession) {
      activeSession.end().catch(() => {});
      activeSession = null;
    }
    presenting = false;
    state.xrPresenting = false;
    if (xrRig.parent) {
      xrRig.parent.remove(xrRig);
    }
  }

  return {
    isSupported: () => supported,
    isPresenting: () => presenting,
    enterVr,
    exitVr,
    setScene,
    update,
    dispose,
  };
}
