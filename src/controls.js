import * as THREE from 'three';
import {
  applyLookDelta,
  clamp,
  computeHeldRestOffset,
  computeVrHeldRestOffset,
  computeMaxYaw,
  cycleTimeOfDay,
  filterPointerLockDelta,
  getSceneById,
  hasSuppressionMechanics,
  toggleCompareNormal,
  toggleGlasses,
  updateHeldRotation,
} from './state.js';

/**
 * Pointer-lock mouse look, standing collision movement, seating toggle,
 * object pickup/manipulation, and clinical toggle keybinds.
 */
export function createControls(domElement, state, sceneApi, callbacks = {}) {
  const keys = new Set();
  const DEFAULT_BOUNDS = { minX: -3.8, maxX: 3.8, minZ: -4.15, maxZ: 4.2 };
  let activeSceneApi = sceneApi;
  let colliders = activeSceneApi.colliders || [];
  let bounds = activeSceneApi.bounds || DEFAULT_BOUNDS;
  const standPos = activeSceneApi.standPose.position.clone();
  let standEyeY = activeSceneApi.standPose.position.y || 1.40;
  let standBaseGroundY = activeSceneApi.getGroundY ? activeSceneApi.getGroundY(standPos.x, standPos.z) : 0;
  let smoothedGroundY = standBaseGroundY;
  let seatPos = activeSceneApi.seatPose.position;
  let pickableMeshes = activeSceneApi.pickables.map((p) => p.mesh);
  const playerRadius = 0.30;

  let dxAccum = 0;
  let dyAccum = 0;
  const MAX_EYE_YAW = 0.26;
  const MAX_EYE_PITCH = 0.21;
  const raycaster = new THREE.Raycaster();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const moveDir = new THREE.Vector3();
  const toItem = new THREE.Vector3();

  const getSeatCenterYaw = () => (state.mode === 'seated' ? activeSceneApi.seatPose?.yaw || 0 : 0);
  const getSeatMaxYaw = () => (state.mode === 'seated' ? activeSceneApi.seatMaxYaw : undefined);

  let seatPanX = 0;
  let seatPanZ = 0;

  function applySceneInitialPose(targetApi) {
    // Touch devices always stay seated (no virtual joystick for walking)
    const rawStartMode = targetApi.defaultMode || 'standing';
    const startMode = state.isTouchDevice ? 'seated' : rawStartMode;
    state.mode = startMode;
    state.lean = 0;
    seatPanX = 0;
    seatPanZ = 0;
    standPos.copy(targetApi.standPose.position);
    standEyeY = targetApi.standPose.position.y || 1.40;
    standBaseGroundY = targetApi.getGroundY ? targetApi.getGroundY(standPos.x, standPos.z) : 0;
    smoothedGroundY = standBaseGroundY;
    seatPos = targetApi.seatPose.position;
    const pose = startMode === 'seated' ? targetApi.seatPose : targetApi.standPose;
    state.yaw = pose.yaw;
    state.pitch = pose.pitch;
    state.headYaw = state.yaw;
    state.headPitch = state.pitch;
    state.eyeYaw = 0;
    state.eyePitch = 0;
  }

  applySceneInitialPose(activeSceneApi);

  function placeBackHeldObject(instant = false) {
    state.heldRot.yaw = 0;
    state.heldRot.pitch = 0;
    state.reticleFlipSide = null;
    if (!state.holding) return;
    const item = activeSceneApi.pickables.find((p) => p.id === state.holding);
    if (item) {
      item.onDrop?.(instant);
      if (instant) {
        item.mesh.position.copy(item.restPosition);
        item.mesh.quaternion.copy(item.restQuaternion);
        item.mesh.updateMatrixWorld(true);
      }
    }
    state.holding = null;
  }

  function setScene(nextSceneApi) {
    if (!nextSceneApi) return;
    placeBackHeldObject(true);
    activeSceneApi = nextSceneApi;
    colliders = activeSceneApi.colliders || [];
    bounds = activeSceneApi.bounds || DEFAULT_BOUNDS;
    pickableMeshes = activeSceneApi.pickables.map((p) => p.mesh);
    keys.clear();
    rmbDown = false;
    activeTouchId = null;
    touchMode = 'look';
    wheelDeltaAccum = 0;
    dxAccum = 0;
    dyAccum = 0;
    applySceneInitialPose(activeSceneApi);
  }

  const MAX_PICKUP_DIST = 1.85;
  const PICKUP_NYSTAGMUS_MARGIN_RAD = 0.095; // ~5.4 deg margin around object silhouette (forgiving for MLN & bifocal jump, blocks ~20 deg off-axis)
  const MAX_PICKUP_CONE_RAD = 0.18; // ~10.3 deg cap
  const eyeOrigin = new THREE.Vector3();
  const projVec = new THREE.Vector3();

  function findPickableFromObject(obj) {
    return (
      activeSceneApi.pickables.find((item) => {
        let cur = obj;
        while (cur) {
          if (cur === item.mesh) return true;
          cur = cur.parent;
        }
        return false;
      }) || null
    );
  }

  function setDominantEyeRay(camera, near, far) {
    camera.getWorldDirection(forward);
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const domSign = state.compareNormal ? 0 : state.settings?.dominantEye === 'OS' ? -1 : 1;
    eyeOrigin.copy(camera.position).addScaledVector(right, 0.029 * domSign);
    raycaster.set(eyeOrigin, forward);
    raycaster.near = near;
    raycaster.far = far;
  }

  function findAimedPickable(camera) {
    if (!camera || activeSceneApi.pickables.length === 0) return null;
    if (state.eyesClosed || (state.eyelidClose || 0) > 0.15) return null;

    // Raycast from rendered dominant eye position (+-2.9 cm) so close-range aim matches screen reticle
    setDominantEyeRay(camera, 0.02, MAX_PICKUP_DIST);
    const hits = raycaster.intersectObjects(pickableMeshes, true);
    if (hits.length > 0) {
      const direct = findPickableFromObject(hits[0].object);
      if (direct) return direct;
    }

    const focusDist = state.focusDistM || 0;
    let chosen = null;
    let bestScore = Infinity;
    for (const item of activeSceneApi.pickables) {
      toItem.copy(item.mesh.position).sub(eyeOrigin);
      const dist = toItem.length();
      if (dist > MAX_PICKUP_DIST || dist < 1e-4) continue;
      if (focusDist > 0.02 && dist > focusDist + 0.25) continue;
      const itemRadius = Math.max(0.028, item.halfDepth || 0.035, item.occluderRadius || 0.025);
      const maxAngle = Math.min(MAX_PICKUP_CONE_RAD, Math.atan2(itemRadius, dist) + PICKUP_NYSTAGMUS_MARGIN_RAD);
      const angle = forward.angleTo(toItem.divideScalar(dist));
      if (angle > maxAngle) continue;
      const score = angle + dist * 0.05;
      if (score < bestScore) {
        bestScore = score;
        chosen = item;
      }
    }
    return chosen;
  }

  function findTappedPickable(camera, ndc) {
    if (!camera || activeSceneApi.pickables.length === 0) return null;
    if (state.eyesClosed || (state.eyelidClose || 0) > 0.15) return null;

    raycaster.setFromCamera(ndc, camera);
    raycaster.near = 0.02;
    raycaster.far = MAX_PICKUP_DIST;
    const hits = raycaster.intersectObjects(pickableMeshes, true);
    if (hits.length > 0) {
      const direct = findPickableFromObject(hits[0].object);
      if (direct) return direct;
    }

    // Forgiving screen-space proximity fallback for small desk props & reading cards on touchscreens
    let chosen = null;
    let bestScore = Infinity;
    for (const item of activeSceneApi.pickables) {
      const dist = item.mesh.position.distanceTo(camera.position);
      if (dist > MAX_PICKUP_DIST || dist < 1e-4) continue;
      projVec.copy(item.mesh.position).project(camera);
      if (projVec.z < -1 || projVec.z > 1) continue;
      const ndcDist = Math.hypot(projVec.x - ndc.x, projVec.y - ndc.y);
      if (ndcDist > 0.16) continue;
      const score = ndcDist + dist * 0.03;
      if (score < bestScore) {
        bestScore = score;
        chosen = item;
      }
    }
    return chosen;
  }

  function getHeldZBounds(heldItem) {
    const halfDepth = heldItem?.halfDepth || 0.048;
    const minZ = (state.glassesOn ? 0.048 : 0.042) + halfDepth;
    const maxZ = Number.isFinite(heldItem?.maxHoldZ) ? heldItem.maxHoldZ : 0.65;
    return { minZ, maxZ };
  }

  function setTouchNdc(clientX, clientY) {
    const rect = domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    touchNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1)
    );
    return true;
  }

  function isTouchOnHeldItem(touch, heldItem, camera) {
    if (!heldItem?.mesh || !camera || !setTouchNdc(touch.clientX, touch.clientY)) return false;
    raycaster.setFromCamera(touchNdc, camera);
    raycaster.near = 0.02;
    raycaster.far = 1.4;
    if (raycaster.intersectObject(heldItem.mesh, true).length > 0) return true;
    projVec.copy(heldItem.mesh.position).project(camera);
    if (projVec.z < -1 || projVec.z > 1) return false;
    return Math.hypot(projVec.x - touchNdc.x, projVec.y - touchNdc.y) <= 0.38;
  }

  function raycastHeldMesh(camera, item) {
    if (!camera || !item?.mesh) return null;
    setDominantEyeRay(camera, 0.02, 1.2);
    const hits = raycaster.intersectObject(item.mesh, true);
    return hits.length > 0 ? hits[0] : null;
  }

  function grabPickable(chosen, fromTouch = false) {
    if (!chosen) return false;
    state.holding = chosen.id;
    const isAphakic = (state.settings?.aphakia || 0) > 0.5 && state.settings?.lensProfile === 'aphakic_bifocal';
    if (chosen.anchorToHead === false) {
      const baseZ =
        isAphakic && Number.isFinite(chosen.aphakicHoldZ)
          ? chosen.aphakicHoldZ
          : Number.isFinite(chosen.defaultHoldZ)
            ? chosen.defaultHoldZ
            : 0.26;
      const maxZ = Number.isFinite(chosen.maxHoldZ) ? chosen.maxHoldZ : 0.65;
      const initZ = state.xrPresenting
        ? clamp(isAphakic ? Math.max(0.28, baseZ) : Math.max(0.36, baseZ), 0.18, maxZ)
        : baseZ;
      state.heldOffset = {
        x: Number.isFinite(chosen.defaultHoldX) ? chosen.defaultHoldX : 0,
        y: Number.isFinite(chosen.defaultHoldY) ? chosen.defaultHoldY : -0.10,
        z: initZ,
      };
    } else if (state.xrPresenting) {
      const maxZ = Number.isFinite(chosen.maxHoldZ) ? chosen.maxHoldZ : 0.65;
      const baseZ = Number.isFinite(chosen.defaultHoldZ) ? chosen.defaultHoldZ : 0.38;
      const initZ = clamp(isAphakic ? 0.28 : Math.max(0.38, baseZ), 0.18, maxZ);
      state.heldOffset = computeVrHeldRestOffset(initZ, state.glassesOn, isAphakic);
    } else {
      const initZ = !isAphakic && Number.isFinite(chosen.defaultHoldZ) ? chosen.defaultHoldZ : 0.22;
      // Start centered in dominant eye's lower bifocal reading sweet spot (~22cm for +17 D, or clinical distance for exam cards)
      state.heldOffset = computeHeldRestOffset(initZ, state.glassesOn, state.settings?.dominantEye, state.glassesSlide);
    }
    state.heldRot.yaw = 0;
    state.heldRot.pitch = 0;
    if (fromTouch || state.isTouchDevice) {
      callbacks.onTouchGrab?.(chosen);
    }
    return true;
  }

  function tryTogglePickup(camera, fromTouch = false) {
    if (state.holding) {
      placeBackHeldObject();
      return true;
    }

    const chosen = findAimedPickable(camera);
    if (chosen) {
      grabPickable(chosen, fromTouch);
      return true;
    }
    return false;
  }

  function findPickableByRay(origin, direction, maxDist = 2.2) {
    if (!origin || !direction || activeSceneApi.pickables.length === 0) return null;
    if (state.eyesClosed || (state.eyelidClose || 0) > 0.15) return null;
    raycaster.set(origin, direction);
    raycaster.near = 0.02;
    raycaster.far = maxDist;
    const hits = raycaster.intersectObjects(pickableMeshes, true);
    if (hits.length > 0) {
      const direct = findPickableFromObject(hits[0].object);
      if (direct) return { item: direct, distance: hits[0].distance };
    }
    let chosen = null;
    let chosenDist = maxDist;
    let bestScore = Infinity;
    for (const item of activeSceneApi.pickables) {
      toItem.copy(item.mesh.position).sub(origin);
      const dist = toItem.length();
      if (dist > maxDist || dist < 1e-4) continue;
      const itemRadius = Math.max(0.032, item.halfDepth || 0.035, item.occluderRadius || 0.025);
      const maxAngle = Math.min(0.14, Math.atan2(itemRadius, dist) + 0.055);
      const angle = direction.angleTo(toItem.divideScalar(dist));
      if (angle > maxAngle) continue;
      const score = angle + dist * 0.04;
      if (score < bestScore) {
        bestScore = score;
        chosen = item;
        chosenDist = dist;
      }
    }
    return chosen ? { item: chosen, distance: chosenDist } : null;
  }

  const worldHitScratch = { distance: 0 };

  function hitTestRay(origin, direction, maxDist = 2.2) {
    if (!origin || !direction || state.settingsOpen || state.eyesClosed || (state.eyelidClose || 0) > 0.15) {
      return null;
    }
    if (!state.holding) {
      const pick = findPickableByRay(origin, direction, maxDist);
      if (pick) return { kind: 'pickable', distance: pick.distance };
      if (activeSceneApi.getWorldClickCue) {
        raycaster.set(origin, direction);
        raycaster.near = 0.02;
        raycaster.far = maxDist;
        worldHitScratch.distance = maxDist;
        const cue = activeSceneApi.getWorldClickCue(raycaster, state, worldHitScratch);
        if (cue) return { kind: 'world', distance: Math.min(maxDist, worldHitScratch.distance) };
      }
    }
    return null;
  }

  function grabWithRay(origin, direction, maxDist = 2.2) {
    if (state.holding) {
      placeBackHeldObject();
      return true;
    }
    const pick = findPickableByRay(origin, direction, maxDist);
    if (pick) {
      grabPickable(pick.item, false);
      return true;
    }
    return false;
  }

  function triggerActionWithRay(origin, direction, maxDist = 2.2) {
    if (!origin || !direction || state.holding || state.settingsOpen || state.eyesClosed || (state.eyelidClose || 0) > 0.15) {
      return false;
    }
    if (activeSceneApi.onWorldClick) {
      raycaster.set(origin, direction);
      raycaster.near = 0.02;
      raycaster.far = maxDist;
      return Boolean(activeSceneApi.onWorldClick(raycaster, state));
    }
    return false;
  }

  function toggleGrab(cameraOverride = null, fromTouch = false) {
    return tryTogglePickup(cameraOverride || latestCamera, fromTouch);
  }

  const vrFlipLocalPos = new THREE.Vector3();
  const vrFlipLocalDir = new THREE.Vector3();

  function triggerPrimaryAction(cameraOverride = null, isVr = false) {
    const cam = cameraOverride || latestCamera;
    if (!cam || state.settingsOpen || state.eyesClosed || (state.eyelidClose || 0) > 0.15) return false;
    if (state.holding) {
      const heldItem = activeSceneApi.pickables.find((p) => p.id === state.holding);
      if (heldItem?.onPrimaryClick) {
        const hit = raycastHeldMesh(cam, heldItem);
        if (hit) {
          if (heldItem.onPrimaryClick(hit, state) || !isVr) return true;
        }
        if (isVr && heldItem.mesh) {
          // In VR, glancing down with eyes misses dead-center forehead raycast: project gaze onto booklet local X
          cam.getWorldDirection(forward);
          vrFlipLocalPos.copy(cam.position);
          vrFlipLocalDir.copy(cam.position).add(forward);
          heldItem.mesh.worldToLocal(vrFlipLocalPos);
          heldItem.mesh.worldToLocal(vrFlipLocalDir);
          vrFlipLocalDir.sub(vrFlipLocalPos);
          // Evaluate where gaze passes booklet depth (local y = 0 for flat booklets, else nearest x)
          let localX = 0;
          if (Math.abs(vrFlipLocalDir.y) > 1e-4) {
            const tPlane = -vrFlipLocalPos.y / vrFlipLocalDir.y;
            if (tPlane > 0 && tPlane < 2.0) {
              localX = vrFlipLocalPos.x + vrFlipLocalDir.x * tPlane;
            }
          }
          const primarySide = localX < -0.025 ? 'left' : 'right';
          const flipped = heldItem.onPrimaryClick({ side: primarySide }, state);
          if (!flipped) {
            heldItem.onPrimaryClick({ side: primarySide === 'right' ? 'left' : 'right' }, state);
          }
          return true;
        }
      }
      return false;
    }
    if (activeSceneApi.onWorldClick) {
      setDominantEyeRay(cam, 0.02, 2.2);
      return Boolean(activeSceneApi.onWorldClick(raycaster, state));
    }
    return false;
  }

  function toggleSeatMode() {
    if (state.mode === 'standing') {
      state.mode = 'seated';
      state.lean = 0;
      seatPanX = 0;
      seatPanZ = 0;
      state.yaw = activeSceneApi.seatPose.yaw;
      state.pitch = activeSceneApi.seatPose.pitch;
      state.headYaw = state.yaw;
      state.headPitch = state.pitch;
      state.eyeYaw = 0;
      state.eyePitch = 0;
    } else {
      if (activeSceneApi.canStand === false || (state.isTouchDevice && !state.xrPresenting)) return;
      placeBackHeldObject(true);
      state.mode = 'standing';
      state.lean = 0;
      seatPanX = 0;
      seatPanZ = 0;
      standPos.copy(activeSceneApi.standPose.position);
      standBaseGroundY = activeSceneApi.getGroundY ? activeSceneApi.getGroundY(standPos.x, standPos.z) : 0;
      smoothedGroundY = standBaseGroundY;
      state.headYaw = state.yaw;
      state.headPitch = state.pitch;
      state.eyeYaw = 0;
      state.eyePitch = 0;
    }
  }

  const getSeatedLeanFwd = () =>
    activeSceneApi.seatLeanRange?.fwd ?? (activeSceneApi.canStand === false ? 0.18 : 0.28);

  function applySeatedPan(fwdInput, strafeInput, step) {
    if (state.mode !== 'seated' || (fwdInput === 0 && strafeInput === 0)) return;
    forward.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
    moveDir
      .set(0, 0, 0)
      .addScaledVector(forward, fwdInput)
      .addScaledVector(right, strafeInput);
    if (moveDir.lengthSq() <= 1e-6) return;
    const panBounds = activeSceneApi.seatPanBounds || { minX: -0.34, maxX: 0.34, minZ: -0.48, maxZ: 0.12 };
    const leanScale = getSeatedLeanFwd();
    const panSpeed = 0.34 - 0.14 * clamp(state.lean, 0, 1);
    moveDir.normalize().multiplyScalar(panSpeed * step);
    const fwdLean = state.lean * leanScale;
    const fwdX = -Math.sin(state.yaw) * fwdLean;
    const fwdZ = -Math.cos(state.yaw) * fwdLean;
    seatPanX = clamp(seatPanX + moveDir.x, panBounds.minX - fwdX, panBounds.maxX - fwdX);
    seatPanZ = clamp(seatPanZ + moveDir.z, panBounds.minZ - fwdZ, panBounds.maxZ - fwdZ);
  }

  function collidesAt(x, z) {
    if (x < bounds.minX + playerRadius || x > bounds.maxX - playerRadius) return true;
    if (z < bounds.minZ + playerRadius || z > bounds.maxZ - playerRadius) return true;
    for (const c of colliders) {
      if (
        x + playerRadius > c.minX &&
        x - playerRadius < c.maxX &&
        z + playerRadius > c.minZ &&
        z - playerRadius < c.maxZ
      ) {
        return true;
      }
    }
    if (activeSceneApi.collidesDynamic?.(x, z, playerRadius)) {
      return true;
    }
    return false;
  }

  let latestCamera = null;
  let wheelDeltaAccum = 0;
  let rmbDown = false;
  let lockIgnoreMoves = 0;
  let lockAcquiredAt = 0;
  let activeTouchId = null;
  let touchMode = 'look'; // 'look' | 'move_held' | 'pinch_held' | 'pinch_lean'
  let pinchDist = 0;
  let pinchMidX = 0;
  let pinchMidY = 0;
  let lastTouchX = 0;
  let lastTouchY = 0;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartAt = 0;
  let touchMoved = false;
  const touchNdc = new THREE.Vector2();

  const onCanvasClick = () => {
    if (state.settingsOpen || state.isTouchDevice) return;
    if (document.pointerLockElement !== domElement && domElement.requestPointerLock) {
      try {
        const res = domElement.requestPointerLock({ unadjustedMovement: true });
        if (res && typeof res.catch === 'function') {
          res.catch((err) => {
            if (err?.name === 'NotSupportedError') {
              Promise.resolve(domElement.requestPointerLock()).catch(() => {});
            }
          });
        }
      } catch {
        Promise.resolve(domElement.requestPointerLock()).catch(() => {});
      }
    }
  };

  const onTouchStart = (e) => {
    state.isTouchDevice = true;
    if (state.mode === 'standing') {
      toggleSeatMode();
      if (!state.settingsOpen) {
        activeTouchId = null;
        touchMode = 'look';
        return;
      }
    }
    if (state.settingsOpen) {
      activeTouchId = null;
      touchMode = 'look';
      return;
    }
    if (e.touches.length === 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      activeTouchId = null;
      touchMode = state.holding ? 'pinch_held' : 'pinch_lean';
      touchMoved = true;
      pinchDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      pinchMidX = (t0.clientX + t1.clientX) * 0.5;
      pinchMidY = (t0.clientY + t1.clientY) * 0.5;
      return;
    }
    if (e.touches.length !== 1) {
      activeTouchId = null;
      touchMode = 'look';
      return;
    }
    const touch = e.touches[0];
    activeTouchId = touch.identifier;
    lastTouchX = touch.clientX;
    lastTouchY = touch.clientY;
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    touchStartAt = performance.now();
    touchMoved = false;
    touchMode = 'look';
    if (state.holding && latestCamera) {
      const heldItem = activeSceneApi.pickables.find((p) => p.id === state.holding);
      if (heldItem && heldItem.anchorToHead !== false && isTouchOnHeldItem(touch, heldItem, latestCamera)) {
        touchMode = 'move_held';
      }
    }
  };

  const onTouchMove = (e) => {
    if (state.settingsOpen) return;
    if (touchMode === 'pinch_lean') {
      if (e.touches.length !== 2 || state.holding || state.eyesClosed || (state.eyelidClose || 0) > 0.15) {
        touchMode = 'look';
        activeTouchId = null;
        return;
      }
      e.preventDefault();
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const currDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const dDist = currDist - pinchDist;
      pinchDist = currDist;
      const vh = Math.max(300, domElement.clientHeight || window.innerHeight || 600);
      if (Math.abs(dDist) > 0.25) {
        state.lean = clamp((state.lean || 0) + (dDist / vh) * 2.2, -0.25, 1.0);
      }
      return;
    }
    if (touchMode === 'pinch_held') {
      if (e.touches.length !== 2 || !state.holding) {
        touchMode = 'look';
        activeTouchId = null;
        return;
      }
      e.preventDefault();
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const currDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const currMidX = (t0.clientX + t1.clientX) * 0.5;
      const currMidY = (t0.clientY + t1.clientY) * 0.5;
      const dDist = currDist - pinchDist;
      const dmx = currMidX - pinchMidX;
      const dmy = currMidY - pinchMidY;
      pinchDist = currDist;
      pinchMidX = currMidX;
      pinchMidY = currMidY;

      const heldItem = activeSceneApi.pickables.find((p) => p.id === state.holding);
      const { minZ, maxZ } = getHeldZBounds(heldItem);
      const zDist = clamp(state.heldOffset.z, 0.07, 0.50);
      const vh = Math.max(300, domElement.clientHeight || window.innerHeight || 600);
      if (Math.abs(dDist) > 0.25) {
        const zStep = (dDist / vh) * (0.28 + 0.90 * zDist);
        state.heldOffset.z = clamp(state.heldOffset.z - zStep, minZ, maxZ);
      }
      // Require clear parallel 2-finger drag so asymmetric 1-thumb pinches never tilt reading cards
      const midMove = Math.hypot(dmx, dmy);
      if (midMove > 1.0 && midMove > Math.abs(dDist) * 1.25) {
        updateHeldRotation(state.heldRot, dmx * 1.35, dmy * 1.35);
      }
      return;
    }
    if (activeTouchId === null) return;
    if (e.touches.length !== 1) {
      activeTouchId = null;
      touchMode = 'look';
      return;
    }
    let touch = null;
    for (let i = 0; i < e.touches.length; i++) {
      if (e.touches[i].identifier === activeTouchId) {
        touch = e.touches[i];
        break;
      }
    }
    if (!touch) return;
    e.preventDefault();
    const dx = touch.clientX - lastTouchX;
    const dy = touch.clientY - lastTouchY;
    lastTouchX = touch.clientX;
    lastTouchY = touch.clientY;
    if (!touchMoved && Math.hypot(touch.clientX - touchStartX, touch.clientY - touchStartY) > 10) {
      touchMoved = true;
    }
    if (touchMode === 'move_held' && state.holding) {
      const vh = Math.max(300, domElement.clientHeight || window.innerHeight || 600);
      const zDist = clamp(state.heldOffset.z, 0.07, 0.65);
      const metersPerPx = (zDist * 0.60) / (vh * 0.5);
      state.heldOffset.x = clamp(state.heldOffset.x + dx * metersPerPx, -0.22, 0.22);
      state.heldOffset.y = clamp(state.heldOffset.y - dy * metersPerPx, -0.18, 0.16);
      return;
    }
    const touchSens = 0.0042;
    const prevYaw = state.yaw;
    const prevPitch = state.pitch;
    // Drag-to-pan viewport naturally; measure actual post-clamp delta so seated yaw stops never spike gazeVel
    applyLookDelta(state, -dx, -dy, touchSens, getSeatCenterYaw(), getSeatMaxYaw());
    dxAccum += -(state.yaw - prevYaw);
    dyAccum += state.pitch - prevPitch;
  };

  const onTouchEnd = (e) => {
    if (e.type === 'touchcancel' || state.settingsOpen) {
      activeTouchId = null;
      touchMode = 'look';
      return;
    }
    if (touchMode === 'pinch_held' || touchMode === 'pinch_lean') {
      if (e.touches.length < 2) {
        touchMode = 'look';
        activeTouchId = null;
      }
      return;
    }
    if (activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const changed = e.changedTouches[i];
      if (changed.identifier === activeTouchId) {
        activeTouchId = null;
        touchMode = 'look';
        if (
          !touchMoved &&
          performance.now() - touchStartAt < 260 &&
          !state.settingsOpen &&
          !state.eyesClosed &&
          (state.eyelidClose || 0) <= 0.15 &&
          latestCamera &&
          setTouchNdc(changed.clientX, changed.clientY)
        ) {
          if (state.holding) {
            const heldItem = activeSceneApi.pickables.find((p) => p.id === state.holding);
            if (heldItem?.onPrimaryClick) {
              raycaster.setFromCamera(touchNdc, latestCamera);
              raycaster.near = 0.02;
              raycaster.far = 1.4;
              const hits = raycaster.intersectObject(heldItem.mesh, true);
              if (hits.length > 0) {
                heldItem.onPrimaryClick(hits[0], state);
              }
            }
          } else {
            const tapped = findTappedPickable(latestCamera, touchNdc);
            if (tapped) {
              grabPickable(tapped, true);
            } else if (activeSceneApi.onWorldClick) {
              raycaster.setFromCamera(touchNdc, latestCamera);
              raycaster.near = 0.02;
              raycaster.far = 2.2;
              activeSceneApi.onWorldClick(raycaster, state);
            }
          }
        }
        break;
      }
    }
  };

  const onMouseDown = (e) => {
    if (state.settingsOpen) return;
    if (e.button === 2) {
      rmbDown = true;
    } else if (
      e.button === 0 &&
      state.pointerLocked &&
      !state.eyesClosed &&
      (state.eyelidClose || 0) <= 0.15 &&
      latestCamera &&
      performance.now() - lockAcquiredAt > 120
    ) {
      if (state.holding) {
        const heldItem = activeSceneApi.pickables.find((p) => p.id === state.holding);
        if (heldItem?.onPrimaryClick) {
          const hit = raycastHeldMesh(latestCamera, heldItem);
          if (hit) {
            heldItem.onPrimaryClick(hit, state);
          }
        }
      } else if (activeSceneApi.onWorldClick) {
        setDominantEyeRay(latestCamera, 0.02, 2.2);
        activeSceneApi.onWorldClick(raycaster, state);
      }
    }
  };

  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && state.isTouchDevice) {
      state.isTouchDevice = false;
      activeTouchId = null;
      touchMode = 'look';
    }
  };

  const onMouseUp = (e) => {
    if (e.button === 2) {
      rmbDown = false;
    }
  };

  const onContextMenu = (e) => {
    e.preventDefault();
  };

  const onPointerLockChange = () => {
    const wasLocked = state.pointerLocked;
    state.pointerLocked = document.pointerLockElement === domElement;
    if (state.pointerLocked && !wasLocked) {
      lockIgnoreMoves = 2;
      lockAcquiredAt = performance.now();
    } else if (!state.pointerLocked) {
      rmbDown = false;
      lockIgnoreMoves = 0;
    }
  };

  const onMouseMove = (e) => {
    if (!state.pointerLocked || state.settingsOpen) return;
    if (lockIgnoreMoves > 0) {
      lockIgnoreMoves -= 1;
      if (performance.now() - lockAcquiredAt < 80) return;
      lockIgnoreMoves = 0;
    }
    const { dx, dy, rejected } = filterPointerLockDelta(e.movementX, e.movementY);
    if (rejected) return;
    if (state.holding && rmbDown) {
      updateHeldRotation(state.heldRot, dx, dy);
      return;
    }
    const sens = 0.0021;
    const prevYaw = state.yaw;
    const prevPitch = state.pitch;
    applyLookDelta(state, dx, dy, sens, getSeatCenterYaw(), getSeatMaxYaw());
    // Measure actual post-clamp delta so bumping seated yaw limit never injects phantom gaze velocity
    dxAccum += -(state.yaw - prevYaw);
    dyAccum += state.pitch - prevPitch;
  };

  const onWheel = (e) => {
    if (state.settingsOpen) return;
    if (Math.abs(e.deltaY) < 0.01) return;
    // Scroll up (<0) -> positive (lean in / push held away); drained smoothly across frames in update()
    wheelDeltaAccum = clamp(
      wheelDeltaAccum + Math.sign(-e.deltaY) * Math.min(1.5, Math.abs(e.deltaY) / 100),
      -3.0,
      3.0
    );
  };

  const onKeyDown = (e) => {
    const targetEl = e.target;
    if (
      typeof HTMLElement !== 'undefined' &&
      targetEl instanceof HTMLElement &&
      ((targetEl.tagName === 'INPUT' && targetEl.type === 'text') || targetEl.tagName === 'TEXTAREA')
    ) {
      if (e.code === 'Escape') {
        targetEl.blur();
      }
      return;
    }

    if (!e.repeat && e.code === 'KeyP') {
      e.preventDefault();
      const opening = !state.settingsOpen;
      state.settingsOpen = opening;
      if (opening) {
        document.exitPointerLock?.();
        keys.clear();
        rmbDown = false;
        wheelDeltaAccum = 0;
        state.glassesPinned = false;
        state.glassesSlidingDown = false;
        state.squinting = false;
      } else if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      return;
    }

    if (!e.repeat && e.code === 'Escape' && state.settingsOpen) {
      state.settingsOpen = false;
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      return;
    }

    if (!e.repeat && e.code === 'KeyV') {
      if (state.settingsOpen) e.preventDefault();
      toggleCompareNormal(state);
      return;
    }

    if (!e.repeat && e.code === 'KeyZ') {
      if (state.settingsOpen) e.preventDefault();
      toggleGlasses(state);
      return;
    }

    if (!e.repeat && e.code === 'KeyL') {
      if (state.sceneId === 'car_passenger') return;
      if (state.settingsOpen) e.preventDefault();
      state.lightsOn = state.lightsOn === false;
      return;
    }

    if (!e.repeat && e.code === 'KeyN') {
      if (state.settingsOpen) e.preventDefault();
      callbacks.onCycleScene?.();
      return;
    }

    if (!e.repeat && (e.code === 'KeyI' || e.code === 'KeyO')) {
      if (state.settingsOpen) {
        e.preventDefault();
      }
      callbacks.onCyclePersona?.(e.code === 'KeyI' ? -1 : 1);
      return;
    }

    if (!e.repeat && e.code === 'KeyT') {
      if (state.settingsOpen) e.preventDefault();
      if (getSceneById(state.sceneId)?.fixedTimeOfDay) return;
      state.timeOfDay = cycleTimeOfDay(state.timeOfDay);
      return;
    }

    if (!e.repeat && e.code === 'KeyF') {
      if (state.eyesClosed) return;
      if (state.settingsOpen) e.preventDefault();
      state.focusing = !state.focusing;
      return;
    }

    if (!e.repeat && e.code === 'KeyM') {
      if (state.settingsOpen) e.preventDefault();
      state.muted = !state.muted;
      return;
    }

    if (state.settingsOpen) return;

    keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
    }
    if (e.repeat) return;

    switch (e.code) {
      case 'KeyX':
        toggleSeatMode();
        break;
      case 'KeyG':
        tryTogglePickup(latestCamera);
        break;
      case 'KeyR':
        state.eyesClosed = !state.eyesClosed;
        if (state.eyesClosed) {
          state.focusing = false;
        } else {
          // Resume Focused if suppression applies; let updateSimState ramp focusStrength respecting current fatigue reserve
          state.focusing = hasSuppressionMechanics(state.settings);
        }
        break;
      case 'KeyH':
        state.hudVisible = !state.hudVisible;
        break;
      default:
        break;
    }
  };

  const onKeyUp = (e) => {
    keys.delete(e.code);
  };

  const onBlur = () => {
    keys.clear();
    rmbDown = false;
    activeTouchId = null;
    touchMode = 'look';
    state.glassesPinned = false;
    state.glassesSlidingDown = false;
    state.squinting = false;
  };

  domElement.addEventListener('click', onCanvasClick);
  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('touchstart', onTouchStart, { passive: true });
  domElement.addEventListener('touchmove', onTouchMove, { passive: false });
  domElement.addEventListener('touchend', onTouchEnd, { passive: true });
  domElement.addEventListener('touchcancel', onTouchEnd, { passive: true });
  domElement.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  domElement.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('wheel', onWheel, { passive: true });
  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('mousemove', onMouseMove);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  function update(dt, camera) {
    latestCamera = camera;
    const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);

    // Signed directional gaze velocity (rad/s); crisp stop when mouse stops
    const instVx = step > 1e-4 ? dxAccum / step : 0;
    const instVy = step > 1e-4 ? dyAccum / step : 0;
    dxAccum = 0;
    dyAccum = 0;
    const instVel = Math.hypot(instVx, instVy);
    if (state.settingsOpen || instVel < 0.04) {
      state.gazeVel = 0;
      state.gazeVelX = 0;
      state.gazeVelY = 0;
    } else {
      state.gazeVel = instVel;
      state.gazeVelX = instVx;
      state.gazeVelY = instVy;
    }

    // Symmetric glasses slide control: Hold Shift slides down (near loupe); Hold Space slides up smoothly & pins at 0 mm
    const canAdjustGlasses = !state.settingsOpen && Boolean(state.glassesOn) && state.settings?.lensProfile !== 'none';
    const holdingSpace = canAdjustGlasses && keys.has('Space');
    const holdingShift = canAdjustGlasses && (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !holdingSpace;
    state.glassesPinned = holdingSpace;
    state.glassesSlidingDown = holdingShift;
    if (holdingSpace) {
      state.glassesSlide = Math.max(0, (state.glassesSlide || 0) - 1.15 * step);
    } else if (holdingShift) {
      const maxSlide = state.settings?.lensProfile === 'aphakic_bifocal' ? 1.0 : 0.35;
      state.glassesSlide = clamp((state.glassesSlide || 0) + 1.15 * step, 0, maxSlide);
    }

    if (state.settingsOpen) {
      activeTouchId = null;
      touchMode = 'look';
    }
    const suppressed = Boolean(state.settingsOpen);
    state.squinting = !suppressed && !state.eyesClosed && keys.has('KeyC');
    const fwdInput = suppressed
      ? 0
      : (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const strafeInput = suppressed
      ? 0
      : (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const leanIn = suppressed ? 0 : keys.has('KeyE') ? 1 : 0;
    const leanOut = suppressed ? 0 : keys.has('KeyQ') ? 1 : 0;
    // Exponentially drain wheel accumulator so discrete scroll detents glide continuously (~100ms)
    const wheelStep = suppressed ? 0 : wheelDeltaAccum * (1 - Math.exp(-14 * step));
    if (suppressed) {
      wheelDeltaAccum = 0;
    } else {
      wheelDeltaAccum -= wheelStep;
      if (Math.abs(wheelDeltaAccum) < 1e-4) wheelDeltaAccum = 0;
    }

    if (state.holding) {
      // Keep nearest rotated corner outside glasses (~4.8cm) or bare cornea (~4.2cm, clear of 2cm near clip)
      const heldItem = activeSceneApi.pickables.find((p) => p.id === state.holding);
      const { minZ, maxZ } = getHeldZBounds(heldItem);

      // Distance-scaled precision speed: keeps constant gentle angular speed up close (10-15 cm) while staying brisk at arm's length
      const zDist = clamp(state.heldOffset.z, 0.07, 0.50);
      const xySpeed = 0.68 * zDist;
      const zSpeed = 0.20 + 0.45 * zDist;

      if (heldItem?.anchorToHead === false && state.mode === 'seated') {
        // Seat-anchored comic/manual: WASD moves head/torso across pages identically to Classroom workbook; E/Q/Scroll sets reading distance
        applySeatedPan(fwdInput, strafeInput, step);
      } else {
        state.heldOffset.x = clamp(state.heldOffset.x + strafeInput * xySpeed * step, -0.22, 0.22);
        state.heldOffset.y = clamp(state.heldOffset.y + fwdInput * xySpeed * step, -0.18, 0.16);
      }

      // Scroll down (wheelStep < 0) pulls held object closer; scroll up (wheelStep > 0) pushes it further away
      const zDelta = (leanIn - leanOut) * zSpeed * step - wheelStep * (0.014 + 0.045 * zDist);
      state.heldOffset.z = clamp(state.heldOffset.z - zDelta, minZ, maxZ);
    } else {
      // Lean control via E/Q or mouse scroll wheel
      const leanDelta = (leanIn - leanOut) * 1.5 * step + wheelStep * 0.14;
      if (leanDelta !== 0) {
        state.lean = clamp(state.lean + leanDelta, -0.25, 1.0);
      }

      if (state.mode === 'seated') {
        applySeatedPan(fwdInput, strafeInput, step);
      } else if (state.mode === 'standing' && (fwdInput !== 0 || strafeInput !== 0)) {
        forward.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
        right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
        moveDir
          .set(0, 0, 0)
          .addScaledVector(forward, fwdInput)
          .addScaledVector(right, strafeInput);
        if (moveDir.lengthSq() > 1e-6) {
          moveDir.normalize().multiplyScalar(2.4 * step);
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

    const maxYaw = computeMaxYaw(state.mode, state.lean, getSeatMaxYaw());
    if (Number.isFinite(maxYaw)) {
      const seatCenterYaw = getSeatCenterYaw();
      state.yaw = clamp(state.yaw, seatCenterYaw - maxYaw, seatCenterYaw + maxYaw);
    }

    // Eye-in-head gaze lead computed after final yaw/lean clamp so headYaw & eyeYaw never lag a clamped turn
    if (state.headYaw === undefined) state.headYaw = state.yaw;
    if (state.headPitch === undefined) state.headPitch = state.pitch;
    let rawEyeYaw = state.yaw - state.headYaw;
    let rawEyePitch = state.pitch - state.headPitch;
    if (Math.abs(rawEyeYaw) > MAX_EYE_YAW) {
      state.headYaw = state.yaw - Math.sign(rawEyeYaw) * MAX_EYE_YAW;
      rawEyeYaw = state.yaw - state.headYaw;
    }
    if (Math.abs(rawEyePitch) > MAX_EYE_PITCH) {
      state.headPitch = state.pitch - Math.sign(rawEyePitch) * MAX_EYE_PITCH;
      rawEyePitch = state.pitch - state.headPitch;
    }
    const yawFollowRate = 1.6 + 4.4 * clamp((Math.abs(rawEyeYaw) - 0.05) / 0.18, 0, 1);
    const pitchFollowRate = 1.1 + 3.0 * clamp((Math.abs(rawEyePitch) - 0.06) / 0.15, 0, 1);
    state.headYaw += rawEyeYaw * (1 - Math.exp(-yawFollowRate * step));
    state.headPitch += rawEyePitch * (1 - Math.exp(-pitchFollowRate * step));
    state.eyeYaw = clamp(state.yaw - state.headYaw, -MAX_EYE_YAW, MAX_EYE_YAW);
    state.eyePitch = clamp(state.pitch - state.headPitch, -MAX_EYE_PITCH, MAX_EYE_PITCH);

    if (camera) {
      camera.rotation.order = 'YXZ';
      camera.rotation.y = state.yaw;
      camera.rotation.x = state.pitch;
      camera.rotation.z = 0;

      if (state.mode === 'seated') {
        // Yaw-aligned slouch (E/Q/Scroll/Pinch) + desk-aligned torso pan (WASD); keep seatPan clamped to live bounds (no windup)
        const panBounds = activeSceneApi.seatPanBounds || { minX: -0.34, maxX: 0.34, minZ: -0.48, maxZ: 0.12 };
        const fwdLean = state.lean * getSeatedLeanFwd();
        const dropFwd = activeSceneApi.seatLeanRange?.drop ?? (activeSceneApi.canStand === false ? 0.08 : 0.24);
        const dropBack = activeSceneApi.canStand === false ? 0.03 : 0.05;
        const dropLean = Math.max(0, state.lean) * dropFwd - Math.min(0, state.lean) * dropBack;
        const fwdX = -Math.sin(state.yaw) * fwdLean;
        const fwdZ = -Math.cos(state.yaw) * fwdLean;
        seatPanX = clamp(seatPanX, panBounds.minX - fwdX, panBounds.maxX - fwdX);
        seatPanZ = clamp(seatPanZ, panBounds.minZ - fwdZ, panBounds.maxZ - fwdZ);
        camera.position.set(seatPos.x + fwdX + seatPanX, seatPos.y - dropLean, seatPos.z + fwdZ + seatPanZ);
      } else {
        const fwdLean = state.lean * 0.20;
        const dropLean = Math.max(0, state.lean) * 0.08;
        const targetGroundY = activeSceneApi.getGroundY
          ? activeSceneApi.getGroundY(standPos.x, standPos.z)
          : standBaseGroundY;
        smoothedGroundY += (targetGroundY - smoothedGroundY) * (1 - Math.exp(-14 * step));
        const groundDeltaY = smoothedGroundY - standBaseGroundY;
        camera.position.set(
          standPos.x - Math.sin(state.yaw) * fwdLean,
          standEyeY + groundDeltaY - dropLean,
          standPos.z - Math.cos(state.yaw) * fwdLean
        );
      }
      camera.updateMatrixWorld(true);
      const resting = Boolean(state.eyesClosed) || (state.eyelidClose || 0) > 0.15;
      state.aimingPickable = !state.holding && !state.settingsOpen && !resting && Boolean(findAimedPickable(camera));
      if (state.holding && !state.settingsOpen && !resting) {
        const heldItem = activeSceneApi.pickables.find((p) => p.id === state.holding);
        if (heldItem?.getFlipSideForHit) {
          const hit = raycastHeldMesh(camera, heldItem);
          state.reticleFlipSide = hit ? heldItem.getFlipSideForHit(hit) : null;
        } else {
          state.reticleFlipSide = null;
        }
      } else if (!state.holding && !state.aimingPickable && !state.settingsOpen && !resting && activeSceneApi.getWorldClickCue) {
        setDominantEyeRay(camera, 0.02, 2.2);
        state.reticleFlipSide = activeSceneApi.getWorldClickCue(raycaster, state);
      } else {
        state.reticleFlipSide = null;
      }
    }
  }

  function dispose() {
    domElement.removeEventListener('click', onCanvasClick);
    domElement.removeEventListener('pointerdown', onPointerDown);
    domElement.removeEventListener('touchstart', onTouchStart);
    domElement.removeEventListener('touchmove', onTouchMove);
    domElement.removeEventListener('touchend', onTouchEnd);
    domElement.removeEventListener('touchcancel', onTouchEnd);
    domElement.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    domElement.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('wheel', onWheel);
    document.removeEventListener('pointerlockchange', onPointerLockChange);
    document.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  }

  return {
    update,
    setScene,
    toggleSeatMode,
    toggleGrab,
    triggerPrimaryAction,
    hitTestRay,
    grabWithRay,
    triggerActionWithRay,
    dispose,
  };
}
