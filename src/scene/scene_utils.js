import * as THREE from 'three';
import { computeOcclusionFromDistance } from '../state.js';

const DISPOSE_MAP_KEYS = ['map', 'roughnessMap', 'metalnessMap', 'bumpMap', 'normalMap', 'emissiveMap', 'alphaMap'];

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
 * Dispose all geometries, materials, textures, and PMREM environment owned by a scene.
 */
export function disposeScene(scene, extraTextures = [], envRT = null) {
  const geos = new Set();
  const mats = new Set();
  const texs = new Set(extraTextures.filter(Boolean));
  scene.traverse((obj) => {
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

  const raycaster = new THREE.Raycaster();
  const eyeOD = new THREE.Vector3();
  const eyeOS = new THREE.Vector3();
  const localEyeOD = new THREE.Vector3(0.029, 0, 0);
  const localEyeOS = new THREE.Vector3(-0.029, 0, 0);
  const localHeld = new THREE.Vector3();
  const heldWorldPos = new THREE.Vector3();
  const toTarget = new THREE.Vector3();
  const heldBox = new THREE.Box3();
  const heldRotEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const heldRotQuat = new THREE.Quaternion();

  function update(dt, state, camera, forward) {
    let heldEntry = null;
    if (pickables.length > 0 && state.holding) {
      heldEntry = pickables.find((p) => p.id === state.holding) || null;
      if (heldEntry) {
        const off = state.heldOffset;
        heldRotEuler.set(state.heldRot?.pitch || 0, state.heldRot?.yaw || 0, 0, 'YXZ');
        heldRotQuat.setFromEuler(heldRotEuler);
        const baseTilt = heldTiltFn ? heldTiltFn(heldEntry) : null;
        if (heldEntry.anchorToHead === false) {
          // Hands-in-cabin anchor: fixed orientation facing passenger so mouse look scans pages & glances up at road freely
          heldWorldPos.set(
            camera.position.x + off.x,
            camera.position.y + off.y,
            camera.position.z - off.z
          );
          heldEntry.mesh.position.copy(heldWorldPos);
          heldEntry.mesh.quaternion.copy(heldRotQuat);
          if (baseTilt) heldEntry.mesh.quaternion.multiply(baseTilt);
        } else {
          localHeld.set(off.x, off.y, -off.z);
          heldWorldPos.copy(localHeld).applyMatrix4(camera.matrixWorld);
          heldEntry.mesh.position.copy(heldWorldPos);
          heldEntry.mesh.quaternion.copy(camera.quaternion).multiply(heldRotQuat);
          if (baseTilt) heldEntry.mesh.quaternion.multiply(baseTilt);
        }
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
            heldLiftY += (reqLift - heldLiftY) * (1 - Math.exp(-12 * Math.min(dt || 0, 0.1)));
            if (Math.abs(heldLiftY - reqLift) < 1e-4) heldLiftY = reqLift;
          }
          if (heldLiftY > 0) {
            heldWorldPos.y += heldLiftY;
            heldEntry.mesh.position.copy(heldWorldPos);
            heldEntry.mesh.updateMatrixWorld(true);
          }
        }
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
        // Direct per-eye raycast against held mesh captures exact 3D card/case/prop silhouette for both OD and OS
        const evalHeldRay = (eyePos) => {
          raycaster.set(eyePos, forward);
          raycaster.near = 0.01;
          raycaster.far = 0.25;
          const hits = raycaster.intersectObject(heldEntry.mesh, true);
          return hits.length > 0 ? computeOcclusionFromDistance(hits[0].distance) : 0;
        };
        // Soft proximity cone fallback for thin props (pencil/eraser) held near either pupil
        const evalHeldOccl = (eyePos, maxLat) => {
          toTarget.copy(heldWorldPos).sub(eyePos);
          const depthAlongRay = toTarget.dot(forward);
          if (depthAlongRay <= 0.01) return 0;
          const distSq = toTarget.lengthSq();
          const lateralDist = Math.sqrt(Math.max(0, distSq - depthAlongRay * depthAlongRay));
          if (lateralDist > maxLat) return 0;
          return computeOcclusionFromDistance(Math.max(0.01, Math.sqrt(distSq) - r * 0.45));
        };
        const coneLat = Math.max(0.044, Math.min(0.056, r + 0.014));
        occlOD = Math.max(occlOD, evalHeldRay(eyeOD), evalHeldOccl(eyeOD, coneLat));
        occlOS = Math.max(occlOS, evalHeldRay(eyeOS), evalHeldOccl(eyeOS, coneLat));
      }

      if (envRayFrame % 2 === 0) {
        const heldRoot = heldEntry?.mesh || null;
        const isHeldObj = (obj) => {
          let cur = obj;
          while (cur) {
            if (cur === heldRoot) return true;
            cur = cur.parent;
          }
          return false;
        };
        const evalEyeRayOccl = (eyePos) => {
          raycaster.set(eyePos, forward);
          raycaster.near = 0.01;
          raycaster.far = 0.25;
          const eyeHits = raycaster.intersectObjects(focusTargets, true);
          for (let i = 0; i < eyeHits.length; i += 1) {
            if (!heldRoot || !isHeldObj(eyeHits[i].object)) {
              return computeOcclusionFromDistance(eyeHits[i].distance);
            }
          }
          return 0;
        };
        cachedEnvOcclOD = evalEyeRayOccl(eyeOD);
        cachedEnvOcclOS = evalEyeRayOccl(eyeOS);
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
    const hits = raycaster.intersectObjects(focusTargets, true);
    if (hits.length > 0) {
      state.focusDistM = Math.min(rayFar, Math.max(minFocusDist, hits[0].distance));
    } else {
      state.focusDistM = defaultFocusDistM;
    }
  }

  return { update };
}
