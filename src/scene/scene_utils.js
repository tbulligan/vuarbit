import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { computeOcclusionFromDistance } from '../state.js';
import {
  COMIC_STATE_BACK,
  COMIC_STATE_FRONT,
  COMIC_STATE_SPREAD_1,
  COMIC_STATE_SPREAD_2,
  getComicFlipDirection,
  isComicOpen,
  stepComicPage,
} from './comic_data.js';

const DISPOSE_MAP_KEYS = ['map', 'roughnessMap', 'metalnessMap', 'bumpMap', 'normalMap', 'emissiveMap', 'alphaMap'];

/** Assign to mesh.raycast on additive halos, wet-road streaks, and contact shadows so focus raycasts skip non-physical VFX. */
export const NO_RAYCAST = () => {};

/** True only when obj and every ancestor in the Three.js scene graph have visible !== false. */
export function isWorldVisible(obj) {
  let cur = obj;
  while (cur) {
    if (cur.visible === false) return false;
    cur = cur.parent;
  }
  return true;
}

/**
 * Deterministic LCG PRNG returning values in [0, 1).
 */
export function createPrng(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Word-wrap a single paragraph string to fit within maxWidth in the current Canvas2D font.
 */
export function wrapLines(ctx, text, maxWidth) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let line = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${line} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      lines.push(line);
      line = words[i];
    }
  }
  lines.push(line);
  return lines;
}

/**
 * Create a mutable Canvas2D surface backed by an sRGB CanvasTexture.
 */
export function createCanvasSurface(width, height, anisotropy = 16) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return { canvas, ctx, tex };
}

/**
 * Paint a vertical 5-stop HDR sky dome gradient (zenith -> mid -> horizon -> fog).
 */
export function paintSkyDomeCanvas(ctx, w, h, palette) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, palette.skyTop);
  grad.addColorStop(0.35, palette.skyMid);
  grad.addColorStop(0.51, palette.skyHorizon);
  grad.addColorStop(0.62, palette.fogColor);
  grad.addColorStop(1.0, palette.fogColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Create an sRGB anisotropic CanvasTexture with optional repeat wrapping.
 */
export function makeCanvasTexture(width, height, drawFn, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

/**
 * Soft radial additive glow halo texture shared by headlights, streetlights, and traffic/pharmacy beacons.
 */
export function createGlowHaloTexture() {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, w * 0.48);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.45)');
    grad.addColorStop(0.68, 'rgba(255,255,255,0.10)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}

/**
 * Soft radial-elongated wet-road reflection glow texture shared by Car Passenger and Bus Stop.
 */
export function createWetStreakTexture(hexColor = '#ffffff') {
  return makeCanvasTexture(128, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const clean = hexColor.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(0.36, 1.0);
    const rg = ctx.createRadialGradient(0, 0, 2, 0, 0, h * 0.5);
    rg.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, 0.85)`);
    rg.addColorStop(0.32, `rgba(${r}, ${g}, ${b}, 0.36)`);
    rg.addColorStop(0.70, `rgba(${r}, ${g}, ${b}, 0.09)`);
    rg.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0.0)`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, h * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

/**
 * 1990s white Italian rectangular license plate texture (e.g. UD 714285).
 */
export function createLicensePlateTexture(code = 'UD 714285') {
  return makeCanvasTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f0efe9';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#20242b';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#181c22';
    ctx.font = 'bold 38px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, w * 0.5, h * 0.54);
  });
}

/**
 * Bake a one-time RoomEnvironment PMREM cubemap onto a scene and dispose temporary generator/room safely.
 * Returns the PMREM RenderTarget (or null in headless/null-renderer mode) for disposal in scene.dispose().
 */
export function createRoomEnv(scene, renderer, intensity = 0.28, sigma = 0.04) {
  if (!renderer) return null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmrem.fromScene(roomEnv, sigma);
  scene.environment = envRT.texture;
  scene.environmentIntensity = intensity;
  roomEnv.dispose();
  pmrem.dispose();
  return envRT;
}

/**
 * Deterministic pinpoint night starfield (visible toggled by scene lighting; zero raycast/fog).
 */
export function createStarField({
  count = 120,
  radius = 136,
  azCenter = 0,
  azSpan = Math.PI * 2,
  minEl = 0.20,
  maxEl = 1.25,
  size = 1.8,
  opacity = 0.85,
  color = '#e6efff',
  seed = 19941125,
  renderOrder = -2,
} = {}) {
  const safeCount = Math.max(1, Math.floor(count));
  const positions = new Float32Array(safeCount * 3);
  const nextRand = createPrng(seed);
  const elSpan = Math.max(0.05, maxEl - minEl);
  for (let i = 0; i < safeCount; i += 1) {
    const az = azCenter + (nextRand() - 0.5) * azSpan;
    const el = minEl + nextRand() * elSpan;
    positions[i * 3] = Math.cos(el) * Math.cos(az) * radius;
    positions[i * 3 + 1] = Math.sin(el) * radius;
    positions[i * 3 + 2] = Math.cos(el) * Math.sin(az) * radius;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    sizeAttenuation: false,
    transparent: true,
    opacity,
    depthWrite: false,
    fog: false,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'night_starfield';
  points.visible = false;
  points.renderOrder = renderOrder;
  points.raycast = NO_RAYCAST;
  return points;
}

/**
 * Shared 4-state 3D page-flip controller for held booklets (Car Passenger comic & Computer MOOD II manual).
 */
export function createBookletFlipController({
  root,
  closedGroup,
  openGroup,
  leftLeaf,
  rightLeaf,
  flipLeafPivot,
  leftPageMat,
  rightPageMat,
  flipFrontMat,
  flipBackMat,
  coverTex,
  backTex,
  pageTexs,
  pageWidth,
  thickness,
  openAngleRad,
  flipSideKey,
  flipDuration = 0.28,
  dropDuration = 0.22,
  flipLift = 0.006,
  glossyRoughness = 0.42,
  matteRoughness = 0.90,
}) {
  let pageState = COMIC_STATE_FRONT;
  let flipAnim = null;
  const halfW = pageWidth * 0.5;
  const halfThick = thickness * 0.5;
  const localHit = new THREE.Vector3();

  function setMatTex(mat, tex, glossy = false) {
    mat.map = tex;
    mat.roughness = glossy ? glossyRoughness : matteRoughness;
    mat.needsUpdate = true;
  }

  function applyPageState(nextState) {
    pageState = nextState;
    flipAnim = null;
    flipLeafPivot.visible = false;
    openGroup.position.set(0, 0, 0);
    leftLeaf.visible = true;
    rightLeaf.visible = true;
    const open = isComicOpen(pageState);
    closedGroup.visible = !open;
    openGroup.visible = open;
    if (!open) {
      closedGroup.rotation.z = pageState === COMIC_STATE_BACK ? Math.PI : 0;
    } else if (pageState === COMIC_STATE_SPREAD_1) {
      setMatTex(leftPageMat, pageTexs[0], false);
      setMatTex(rightPageMat, pageTexs[1], false);
    } else if (pageState === COMIC_STATE_SPREAD_2) {
      setMatTex(leftPageMat, pageTexs[2], false);
      setMatTex(rightPageMat, pageTexs[3], false);
    }
  }

  function startFlipTransition(fromState, toState, duration = flipDuration) {
    const forward = toState > fromState;
    closedGroup.visible = false;
    openGroup.visible = true;
    flipLeafPivot.visible = true;

    let startX = 0;
    let endX = 0;
    const pairKey = `${Math.min(fromState, toState)}-${Math.max(fromState, toState)}`;
    if (pairKey === '0-1' || (fromState === COMIC_STATE_SPREAD_2 && toState === COMIC_STATE_FRONT)) {
      leftLeaf.visible = false;
      rightLeaf.visible = true;
      setMatTex(rightPageMat, fromState === COMIC_STATE_SPREAD_2 ? pageTexs[3] : pageTexs[1], false);
      setMatTex(flipFrontMat, coverTex, true);
      setMatTex(flipBackMat, fromState === COMIC_STATE_SPREAD_2 ? pageTexs[2] : pageTexs[0], false);
      startX = forward ? -halfW : 0;
      endX = forward ? 0 : -halfW;
    } else if (pairKey === '1-2') {
      leftLeaf.visible = true;
      rightLeaf.visible = true;
      setMatTex(leftPageMat, pageTexs[0], false);
      setMatTex(rightPageMat, pageTexs[3], false);
      setMatTex(flipFrontMat, pageTexs[1], false);
      setMatTex(flipBackMat, pageTexs[2], false);
    } else {
      leftLeaf.visible = true;
      rightLeaf.visible = false;
      setMatTex(leftPageMat, pageTexs[2], false);
      setMatTex(flipFrontMat, pageTexs[3], false);
      setMatTex(flipBackMat, backTex, true);
      startX = forward ? 0 : halfW;
      endX = forward ? halfW : 0;
    }

    const startAngle = forward ? openAngleRad : Math.PI - openAngleRad;
    const endAngle = forward ? Math.PI - openAngleRad : openAngleRad;
    pageState = toState;
    flipAnim = { t: 0, duration, toState, startAngle, endAngle, startX, endX };
    openGroup.position.x = startX;
    flipLeafPivot.rotation.z = startAngle;
    flipLeafPivot.position.y = halfThick * 0.5 + 0.0012;
  }

  function resolveHitSide(hit) {
    if (!hit) return null;
    if (hit.side === 'left' || hit.side === 'right') return hit.side;
    if (!flipAnim && flipSideKey && hit.object?.userData?.[flipSideKey]) {
      return hit.object.userData[flipSideKey];
    }
    if (hit.point) {
      localHit.copy(hit.point);
      root.worldToLocal(localHit);
      return localHit.x >= 0 ? 'right' : 'left';
    }
    return null;
  }

  function getFlipSideForHit(hit) {
    if (!hit?.point) return null;
    localHit.copy(hit.point);
    root.worldToLocal(localHit);
    const totalW = isComicOpen(pageState) ? pageWidth * 2 : pageWidth;
    const u = localHit.x / totalW + 0.5;
    if (u > 0.26 && u < 0.74) return null;
    const side = resolveHitSide(hit);
    return side ? getComicFlipDirection(pageState, side) : null;
  }

  function onPrimaryClick(hit, simState) {
    const side = resolveHitSide(hit);
    if (!side) return false;
    const prev = pageState;
    const next = stepComicPage(prev, side);
    if (next === prev) return false;
    if (flipAnim) applyPageState(flipAnim.toState);
    startFlipTransition(prev, next);
    if (simState) {
      simState.pendingAudioCue = next > prev ? 'page_next' : 'page_prev';
    }
    return true;
  }

  function onDrop(instant = false) {
    if (!instant && isComicOpen(pageState)) {
      startFlipTransition(pageState, COMIC_STATE_FRONT, dropDuration);
    } else if (flipAnim || pageState !== COMIC_STATE_FRONT) {
      applyPageState(COMIC_STATE_FRONT);
    }
  }

  function stepFlip(dt) {
    if (!flipAnim) return;
    const step = Math.min(dt || 0, 0.1);
    flipAnim.t = Math.min(1, flipAnim.t + step / flipAnim.duration);
    const u = flipAnim.t;
    const k = u * u * (3 - 2 * u);
    flipLeafPivot.rotation.z = flipAnim.startAngle + (flipAnim.endAngle - flipAnim.startAngle) * k;
    flipLeafPivot.position.y = halfThick * 0.5 + 0.0012 + Math.sin(u * Math.PI) * flipLift;
    openGroup.position.x = flipAnim.startX + (flipAnim.endX - flipAnim.startX) * k;
    if (flipAnim.t >= 1) applyPageState(flipAnim.toState);
  }

  return {
    getFlipSideForHit,
    onPrimaryClick,
    onDrop,
    stepFlip,
    getPageState: () => pageState,
  };
}

/**
 * Dispose all geometries, materials, textures, and PMREM environment owned by a scene.
 */
export function disposeScene(scene, extraTextures = [], envRT = null) {
  const geos = new Set();
  const mats = new Set();
  const texs = new Set(extraTextures.filter(Boolean));
  scene.traverse((obj) => {
    if (obj.isLight || obj.isInstancedMesh) obj.dispose?.();
    if (obj.geometry) geos.add(obj.geometry);
    if (!obj.material) return;
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of list) {
      if (!mat) continue;
      mats.add(mat);
      for (const key of DISPOSE_MAP_KEYS) {
        if (mat[key]?.dispose) texs.add(mat[key]);
      }
    }
  });
  for (const g of geos) g.dispose();
  for (const t of texs) t.dispose();
  for (const m of mats) m.dispose();
  envRT?.dispose();
  scene.environment = null;
  scene.background = null;
  scene.fog = null;
}

/**
 * Shared zero-GC held-item positioning, per-eye monocular occlusion, and focus-distance tracker.
 */
export function createEyeOcclusionTracker({
  focusTargets,
  pickables = [],
  surfaceBounds = null,
  surfaceLiftOffset = 0.012,
  seatAnchorPos = null,
  worldBounds = null,
  heldSwayFn = null,
  heldTiltFn = null,
  heldFocusMaxZ = 0.45,
  heldFocusMaxY = 0.08,
  defaultFocusDistM = 3.8,
  rayNear = 0.02,
  rayFar = 20.0,
  minFocusDist = 0.04,
} = {}) {
  let heldLiftY = 0;
  let envRayFrame = 0;
  let cachedEnvOcclOD = 0;
  let cachedEnvOcclOS = 0;

  // Smooth pickup / put-down interpolation state (zero-GC)
  let prevHeldEntry = null;
  let grabT = 1;
  const grabStartPos = new THREE.Vector3();
  const grabStartQuat = new THREE.Quaternion();
  let droppingEntry = null;
  let dropT = 1;
  const dropStartPos = new THREE.Vector3();
  const dropStartQuat = new THREE.Quaternion();

  const raycaster = new THREE.Raycaster();
  const eyeOD = new THREE.Vector3();
  const eyeOS = new THREE.Vector3();
  const localEyeOD = new THREE.Vector3(0.029, 0, 0);
  const localEyeOS = new THREE.Vector3(-0.029, 0, 0);
  const localHeld = new THREE.Vector3();
  const heldWorldPos = new THREE.Vector3();
  const targetHeldQuat = new THREE.Quaternion();
  const swayQuat = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const yAxis = new THREE.Vector3(0, 1, 0);
  const grabAnchorPos = new THREE.Vector3();
  const grabAnchorQuat = new THREE.Quaternion();
  let grabAnchorMode = null;
  const anchorFwd = new THREE.Vector3();
  const anchorRight = new THREE.Vector3();
  const eyeDelta = new THREE.Vector3();
  const swayOut = { x: 0, y: 0, roll: 0 };
  const toTarget = new THREE.Vector3();
  const heldBox = new THREE.Box3();
  const heldRotEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const heldRotQuat = new THREE.Quaternion();
  const rayHits = [];

  const isHeldObj = (obj, heldRoot) => {
    let cur = obj;
    while (cur) {
      if (cur === heldRoot) return true;
      cur = cur.parent;
    }
    return false;
  };

  const evalHeldRay = (eyePos, forward, heldMesh) => {
    raycaster.set(eyePos, forward);
    raycaster.near = 0.01;
    raycaster.far = 0.25;
    rayHits.length = 0;
    raycaster.intersectObject(heldMesh, true, rayHits);
    for (let i = 0; i < rayHits.length; i += 1) {
      if (isWorldVisible(rayHits[i].object)) {
        return computeOcclusionFromDistance(rayHits[i].distance);
      }
    }
    return 0;
  };

  const evalHeldOccl = (eyePos, forward, r, maxLat) => {
    toTarget.copy(heldWorldPos).sub(eyePos);
    const depthAlongRay = toTarget.dot(forward);
    if (depthAlongRay <= 0.01) return 0;
    const distSq = toTarget.lengthSq();
    const lateralDist = Math.sqrt(Math.max(0, distSq - depthAlongRay * depthAlongRay));
    if (lateralDist > maxLat) return 0;
    return computeOcclusionFromDistance(Math.max(0.01, Math.sqrt(distSq) - r * 0.45));
  };

  const evalEyeRayOccl = (eyePos, forward, heldRoot) => {
    raycaster.set(eyePos, forward);
    raycaster.near = 0.01;
    raycaster.far = 0.25;
    rayHits.length = 0;
    raycaster.intersectObjects(focusTargets, true, rayHits);
    for (let i = 0; i < rayHits.length; i += 1) {
      if (isWorldVisible(rayHits[i].object) && (!heldRoot || !isHeldObj(rayHits[i].object, heldRoot))) {
        return computeOcclusionFromDistance(rayHits[i].distance);
      }
    }
    return 0;
  };

  const smoothEase = (u) => {
    const t = Math.max(0, Math.min(1, u));
    return t * t * (3 - 2 * t);
  };

  function isTransitioning(id) {
    return Boolean(droppingEntry && droppingEntry.id === id && dropT < 1);
  }

  function update(dt, state, camera, forward) {
    const step = Math.min(dt || 0, 0.1);
    let heldEntry = null;
    if (pickables.length > 0 && state.holding) {
      for (let i = 0; i < pickables.length; i += 1) {
        if (pickables[i].id === state.holding) {
          heldEntry = pickables[i];
          break;
        }
      }
    }

    // Detect grab & drop transitions for tactile pickup / put-down ease
    if (heldEntry && heldEntry !== prevHeldEntry) {
      grabStartPos.copy(heldEntry.mesh.position);
      grabStartQuat.copy(heldEntry.mesh.quaternion);
      grabAnchorPos.copy(camera.position);
      grabAnchorQuat.setFromAxisAngle(yAxis, Math.atan2(-forward.x, -forward.z));
      grabAnchorMode = state.mode;
      grabT = 0;
      if (droppingEntry === heldEntry) {
        droppingEntry = null;
        dropT = 1;
      }
    } else if (!heldEntry && prevHeldEntry) {
      if (prevHeldEntry.mesh.position.distanceToSquared(prevHeldEntry.restPosition) > 1e-6) {
        if (droppingEntry && droppingEntry !== prevHeldEntry) {
          droppingEntry.mesh.position.copy(droppingEntry.restPosition);
          droppingEntry.mesh.quaternion.copy(droppingEntry.restQuaternion);
          droppingEntry.mesh.updateMatrixWorld(true);
        }
        droppingEntry = prevHeldEntry;
        dropStartPos.copy(prevHeldEntry.mesh.position);
        dropStartQuat.copy(prevHeldEntry.mesh.quaternion);
        dropT = 0;
      }
    }
    prevHeldEntry = heldEntry;

    if (droppingEntry) {
      dropT = Math.min(1, dropT + step / 0.34);
      const k = smoothEase(dropT);
      droppingEntry.mesh.position.lerpVectors(dropStartPos, droppingEntry.restPosition, k);
      // Gentle natural lift arc so books/cards clear dashboard/tray edges smoothly when set down
      droppingEntry.mesh.position.y += Math.sin(k * Math.PI) * 0.038;
      droppingEntry.mesh.quaternion.slerpQuaternions(dropStartQuat, droppingEntry.restQuaternion, k);
      droppingEntry.mesh.updateMatrixWorld(true);
      if (dropT >= 1) {
        droppingEntry = null;
      }
    }

    if (heldEntry) {
      const off = state.heldOffset;
      heldRotEuler.set(state.heldRot?.pitch || 0, state.heldRot?.yaw || 0, 0, 'YXZ');
      heldRotQuat.setFromEuler(heldRotEuler);
      const baseTilt = heldTiltFn ? heldTiltFn(heldEntry) : null;
      if (heldEntry.anchorToHead === false) {
        // Comic/manual-style hands: steady in space at seat (Car) or grab heading (Computer) so mouse look scans pages freely
        const minEyeClearance = (state.glassesOn ? 0.052 : 0.044) + (heldEntry.halfDepth || 0.036);
        if (seatAnchorPos) {
          heldWorldPos.set(seatAnchorPos.x + off.x, seatAnchorPos.y + off.y, seatAnchorPos.z - off.z);
          // Yield gently forward if head pans/leans right up to held comic and sync heldOffset.z (zero Q-key windup)
          const maxWorldZ = camera.position.z - minEyeClearance;
          if (heldWorldPos.z > maxWorldZ) {
            heldWorldPos.z = maxWorldZ;
            off.z = Math.max(minEyeClearance, seatAnchorPos.z - maxWorldZ);
          }
          targetHeldQuat.copy(heldRotQuat);
        } else {
          if (state.mode !== grabAnchorMode) {
            grabAnchorPos.copy(camera.position);
            grabAnchorQuat.setFromAxisAngle(yAxis, Math.atan2(-forward.x, -forward.z));
            grabAnchorMode = state.mode;
          }
          anchorFwd.set(0, 0, -1).applyQuaternion(grabAnchorQuat);
          anchorRight.set(1, 0, 0).applyQuaternion(grabAnchorQuat);
          heldWorldPos
            .copy(grabAnchorPos)
            .addScaledVector(anchorRight, off.x)
            .addScaledVector(anchorFwd, off.z);
          heldWorldPos.y += off.y;
          eyeDelta.copy(heldWorldPos).sub(camera.position);
          const alongFwd = eyeDelta.dot(anchorFwd);
          if (alongFwd < minEyeClearance) {
            const push = minEyeClearance - alongFwd;
            heldWorldPos.addScaledVector(anchorFwd, push);
            off.z += push;
          }
          targetHeldQuat.copy(grabAnchorQuat).multiply(heldRotQuat);
        }
        if (baseTilt) targetHeldQuat.multiply(baseTilt);
      } else {
        localHeld.set(off.x, off.y, -off.z);
        heldWorldPos.copy(localHeld).applyMatrix4(camera.matrixWorld);
        targetHeldQuat.copy(camera.quaternion).multiply(heldRotQuat);
        if (baseTilt) targetHeldQuat.multiply(baseTilt);
      }

      if (heldSwayFn) {
        swayOut.x = 0;
        swayOut.y = 0;
        swayOut.roll = 0;
        heldSwayFn(heldEntry, state, swayOut);
        heldWorldPos.x += swayOut.x;
        heldWorldPos.y += swayOut.y;
        if (Math.abs(swayOut.roll) > 1e-5) {
          swayQuat.setFromAxisAngle(zAxis, swayOut.roll);
          targetHeldQuat.premultiply(swayQuat);
        }
      }

      heldEntry.mesh.position.copy(heldWorldPos);
      heldEntry.mesh.quaternion.copy(targetHeldQuat);
      heldEntry.mesh.updateMatrixWorld(true);

      if (surfaceBounds) {
        heldBox.setFromObject(heldEntry.mesh);
        const overSurface =
          heldBox.max.x >= surfaceBounds.minX &&
          heldBox.min.x <= surfaceBounds.maxX &&
          heldBox.max.z >= surfaceBounds.minZ &&
          heldBox.min.z <= surfaceBounds.maxZ;
        const minSurfaceY = surfaceBounds.y + surfaceLiftOffset;
        const reqLift = overSurface && heldBox.min.y < minSurfaceY ? minSurfaceY - heldBox.min.y : 0;
        if (reqLift >= heldLiftY) {
          heldLiftY = reqLift;
        } else {
          heldLiftY += (reqLift - heldLiftY) * (1 - Math.exp(-12 * step));
          if (Math.abs(heldLiftY - reqLift) < 1e-4) heldLiftY = reqLift;
        }
        if (heldLiftY > 0) {
          heldWorldPos.y += heldLiftY;
          heldEntry.mesh.position.copy(heldWorldPos);
          heldEntry.mesh.updateMatrixWorld(true);
        }
      }

      if (worldBounds) {
        heldBox.setFromObject(heldEntry.mesh);
        let dx = 0;
        let dy = 0;
        let dz = 0;
        if (Number.isFinite(worldBounds.minX) && heldBox.min.x < worldBounds.minX) dx = worldBounds.minX - heldBox.min.x;
        else if (Number.isFinite(worldBounds.maxX) && heldBox.max.x > worldBounds.maxX) dx = worldBounds.maxX - heldBox.max.x;
        if (Number.isFinite(worldBounds.minY) && heldBox.min.y < worldBounds.minY) dy = worldBounds.minY - heldBox.min.y;
        else if (Number.isFinite(worldBounds.maxY) && heldBox.max.y > worldBounds.maxY) dy = worldBounds.maxY - heldBox.max.y;
        if (Number.isFinite(worldBounds.minZ) && heldBox.min.z < worldBounds.minZ) dz = worldBounds.minZ - heldBox.min.z;
        else if (Number.isFinite(worldBounds.maxZ) && heldBox.max.z > worldBounds.maxZ) dz = worldBounds.maxZ - heldBox.max.z;
        if (dx !== 0 || dy !== 0 || dz !== 0) {
          heldWorldPos.x += dx;
          heldWorldPos.y += dy;
          heldWorldPos.z += dz;
          heldEntry.mesh.position.copy(heldWorldPos);
          heldEntry.mesh.updateMatrixWorld(true);
          // Sync Z clamp back into state.heldOffset.z so E/Q never winds up against dash without drifting fixed seat X/Y
          if (heldEntry.anchorToHead === false && state.heldOffset && dz !== 0) {
            state.heldOffset.z = Math.max(0.08, state.heldOffset.z - dz);
          }
        }
      }

      if (grabT < 1) {
        grabT = Math.min(1, grabT + step / 0.30);
        const k = smoothEase(grabT);
        heldEntry.mesh.position.lerpVectors(grabStartPos, heldWorldPos, k);
        heldEntry.mesh.position.y += Math.sin(k * Math.PI) * 0.022;
        heldEntry.mesh.quaternion.slerpQuaternions(grabStartQuat, targetHeldQuat, k);
        heldEntry.mesh.updateMatrixWorld(true);
        heldWorldPos.copy(heldEntry.mesh.position);
      }
    } else {
      heldLiftY = 0;
    }

    eyeOD.copy(localEyeOD).applyMatrix4(camera.matrixWorld);
    eyeOS.copy(localEyeOS).applyMatrix4(camera.matrixWorld);

    let occlOD = 0;
    let occlOS = 0;
    const domIsOS = state.settings?.dominantEye === 'OS';

    if (state.eyelidClose <= 0.8 && !state.compareNormal) {
      if (heldEntry) {
        const r = heldEntry.occluderRadius;
        const coneLat = Math.max(0.044, Math.min(0.056, r + 0.014));
        occlOD = Math.max(occlOD, evalHeldRay(eyeOD, forward, heldEntry.mesh), evalHeldOccl(eyeOD, forward, r, coneLat));
        occlOS = Math.max(occlOS, evalHeldRay(eyeOS, forward, heldEntry.mesh), evalHeldOccl(eyeOS, forward, r, coneLat));
      }

      if (envRayFrame % 2 === 0) {
        const heldRoot = heldEntry?.mesh || null;
        cachedEnvOcclOD = evalEyeRayOccl(eyeOD, forward, heldRoot);
        cachedEnvOcclOS = evalEyeRayOccl(eyeOS, forward, heldRoot);
      }
      envRayFrame += 1;
      occlOD = Math.max(occlOD, cachedEnvOcclOD);
      occlOS = Math.max(occlOS, cachedEnvOcclOS);
    } else {
      cachedEnvOcclOD = 0;
      cachedEnvOcclOS = 0;
    }

    state.occlOD = occlOD;
    state.occlOS = occlOS;

    if (state.eyelidClose > 0.8) {
      state.focusDistM = 0;
      return;
    }

    const domEye = domIsOS ? eyeOS : eyeOD;
    const domX = domIsOS ? -0.029 : 0.029;
    if (
      heldEntry &&
      heldEntry.anchorToHead !== false &&
      state.heldOffset.z <= heldFocusMaxZ &&
      Math.abs(state.heldOffset.x - domX) < 0.16 &&
      state.heldOffset.y < heldFocusMaxY
    ) {
      state.focusDistM = Math.min(rayFar, Math.max(minFocusDist, domEye.distanceTo(heldWorldPos)));
      return;
    }

    raycaster.set(heldEntry?.anchorToHead === false ? domEye : camera.position, forward);
    raycaster.near = rayNear;
    raycaster.far = rayFar;
    rayHits.length = 0;
    raycaster.intersectObjects(focusTargets, true, rayHits);
    let firstVisHit = null;
    for (let i = 0; i < rayHits.length; i += 1) {
      if (isWorldVisible(rayHits[i].object)) {
        firstVisHit = rayHits[i];
        break;
      }
    }
    if (firstVisHit) {
      state.focusDistM = Math.min(rayFar, Math.max(minFocusDist, firstVisHit.distance));
    } else {
      state.focusDistM = defaultFocusDistM;
    }
  }

  return { update, isTransitioning };
}
