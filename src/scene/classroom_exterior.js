import * as THREE from 'three';
import { paintMountainHorizonCanvas } from './car_assets.js';
import {
  createPedCrossingSignTexture,
  createPiasentinaSidewalkTexture,
} from './downtown_assets.js';
import {
  NO_RAYCAST,
  createGlowHaloTexture,
  createLicensePlateTexture,
  makeCanvasTexture,
} from './scene_utils.js';
import { ITALIAN_CAR_PALETTE, buildItalianCarBody, createSharedVehicleAssets } from './vehicles.js';

export const CLASSROOM_FAR_CLIP = 165.0;
const GROUND_Y = -3.8; // Authentic 1st-floor (primo piano) height above school garden & street

function createOneWayAsphaltTexture() {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#36393f';
      ctx.fillRect(0, 0, w, h);
      let seed = 441994;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < 6000; i += 1) {
        const g = 38 + Math.floor(rand() * 34);
        ctx.fillStyle = `rgb(${g}, ${g + 1}, ${g + 3})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      // Subtle single-lane tire wear tracks on right-to-left one-way travel lane (school side)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.fillRect(w * 0.18, 0, w * 0.14, h);
      ctx.fillRect(w * 0.44, 0, w * 0.14, h);
      // Curbside gutters
      ctx.fillStyle = '#292c31';
      ctx.fillRect(0, 0, 14, h);
      ctx.fillRect(w - 14, 0, 14, h);
    },
    1,
    22
  );
}

function createPalazzinaFacadeTexture(wallHex, blindHex) {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = wallHex;
    ctx.fillRect(0, 0, w, h);

    // Subtle weathered plaster speckle (1960s-1980s Italian condominium render)
    let seed = 19780412;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 1800; i += 1) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(65,68,72,0.07)';
      ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2 + rand() * 3);
    }

    // 3 stories x 2 wide balcony-door / window bays with horizontal tapparelle rolling shutters
    const rows = [52, 208, 362];
    const cols = [56, 294];
    for (const ry of rows) {
      // Subtle floor slab shadow line
      ctx.fillStyle = 'rgba(40, 44, 50, 0.14)';
      ctx.fillRect(0, ry + 124, w, 6);
      for (const cx of cols) {
        const bw = 162;
        const bh = 114;
        // White shutter box header (cassonetto)
        ctx.fillStyle = '#d4d6d8';
        ctx.fillRect(cx - 4, ry - 12, bw + 8, 12);
        // Dark window glass backing
        ctx.fillStyle = '#202b38';
        ctx.fillRect(cx, ry, bw, bh);
        // Partially lowered tapparelle rolling shutter (iconic Udine sky-blue/slate/cream blinds)
        const blindH = Math.round(bh * (ry === 362 ? 0.62 : 0.44));
        ctx.fillStyle = blindHex;
        ctx.fillRect(cx + 2, ry, bw - 4, blindH);
        ctx.fillStyle = 'rgba(15, 22, 32, 0.22)';
        for (let sy = ry + 6; sy < ry + blindH; sy += 7) {
          ctx.fillRect(cx + 2, sy, bw - 4, 2);
        }
        // Aluminum frame mullions over glass portion
        ctx.strokeStyle = '#dde0e3';
        ctx.lineWidth = 4;
        ctx.strokeRect(cx + 2, ry + 2, bw - 4, bh - 4);
        ctx.beginPath();
        ctx.moveTo(cx + bw * 0.5, ry + blindH);
        ctx.lineTo(cx + bw * 0.5, ry + bh);
        ctx.stroke();
      }
    }
  });
}

function createPalazzinaEmissiveTexture(seed = 1) {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    const rows = [52, 208, 362];
    const cols = [56, 294];
    let idx = seed * 3;
    for (const ry of rows) {
      for (const cx of cols) {
        idx += 1;
        if (idx % 3 === 0) {
          const bw = 162;
          const bh = 114;
          const blindH = Math.round(bh * (ry === 362 ? 0.62 : 0.44));
          ctx.fillStyle = '#ffd088';
          ctx.fillRect(cx + 6, ry + blindH + 2, bw - 12, bh - blindH - 6);
        }
      }
    }
  });
}

function buildModernPalazzina({ width, height, depth, wallMat, concreteMat, railMat, roofMat, awningMat, withAwnings = true }) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height + 0.4, depth), wallMat);
  body.position.y = height * 0.5 - 0.2;
  group.add(body);

  // Overhanging low-pitched Italian condominium roof slab + terracotta eave cap
  const overhang = new THREE.Mesh(new THREE.BoxGeometry(width + 1.1, 0.24, depth + 1.1), concreteMat);
  overhang.position.y = height + 0.12;
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.9, 0.52, depth + 0.9), roofMat);
  roofCap.position.y = height + 0.46;
  group.add(overhang, roofCap);

  // Projecting white concrete balconies + metal railings + optional rolled sun-awnings on street face (+Z local)
  const balW = width * 0.34;
  const balD = 1.05;
  const slabGeo = new THREE.BoxGeometry(balW, 0.14, balD);
  const railFrontGeo = new THREE.BoxGeometry(balW, 0.05, 0.04);
  const railSideGeo = new THREE.BoxGeometry(0.04, 0.05, balD);
  const postGeo = new THREE.BoxGeometry(0.035, 0.88, 0.035);
  // Align 2 upper concrete balconies flush under the middle (y_px=322) & top (y_px=166) window bays of createPalazzinaFacadeTexture
  const bodyH = height + 0.4;
  const floorHeights = [
    (1 - 322 / 512) * bodyH - 0.4,
    (1 - 166 / 512) * bodyH - 0.4,
  ];

  for (let r = 0; r < floorHeights.length; r += 1) {
    const by = floorHeights[r];
    for (const sx of [-width * 0.24, width * 0.24]) {
      const slab = new THREE.Mesh(slabGeo, concreteMat);
      slab.position.set(sx, by, depth * 0.5 + balD * 0.5);
      const topRail = new THREE.Mesh(railFrontGeo, railMat);
      topRail.position.set(sx, by + 0.88, depth * 0.5 + balD - 0.04);
      const midRail = new THREE.Mesh(railFrontGeo, railMat);
      midRail.position.set(sx, by + 0.46, depth * 0.5 + balD - 0.04);
      const sideL = new THREE.Mesh(railSideGeo, railMat);
      sideL.position.set(sx - balW * 0.5 + 0.02, by + 0.88, depth * 0.5 + balD * 0.5);
      const sideR = new THREE.Mesh(railSideGeo, railMat);
      sideR.position.set(sx + balW * 0.5 - 0.02, by + 0.88, depth * 0.5 + balD * 0.5);
      group.add(slab, topRail, midRail, sideL, sideR);
      for (const px of [-balW * 0.46, -balW * 0.16, balW * 0.16, balW * 0.46]) {
        const p = new THREE.Mesh(postGeo, railMat);
        p.position.set(sx + px, by + 0.46, depth * 0.5 + balD - 0.04);
        group.add(p);
      }
      if (withAwnings && r === floorHeights.length - 1) {
        const awning = new THREE.Mesh(new THREE.BoxGeometry(balW * 0.94, 0.05, 0.88), awningMat);
        awning.position.set(sx, by + 2.55, depth * 0.5 + 0.44);
        awning.rotation.x = 0.36;
        group.add(awning);
      }
    }
  }
  return group;
}

function buildLeafyTree(trunkMat, leafMatA, leafMatB, treeGeos, scale = 1.0, kind = 'magnolia') {
  const g = new THREE.Group();
  const isCedar = kind === 'cedar';
  const trunkH = isCedar ? 3.8 : 2.5;
  const trunk = new THREE.Mesh(isCedar ? treeGeos.cedarTrunk : treeGeos.magTrunk, trunkMat);
  trunk.position.y = trunkH * 0.5;
  g.add(trunk);

  if (isCedar) {
    for (let i = 0; i < 4; i += 1) {
      const tier = new THREE.Mesh(treeGeos.cedarTier, i % 2 === 0 ? leafMatB : leafMatA);
      const s = 1.15 - i * 0.22;
      tier.scale.set(s, 0.92, s);
      tier.position.y = 3.8 + i * 1.45;
      g.add(tier);
    }
  } else {
    const puffs = [
      [0.0, 3.8, 0.0, 1.32, 1.15, 1.25, 0],
      [-0.95, 3.2, 0.62, 1.02, 0.92, 0.98, 1],
      [0.95, 3.3, -0.52, 1.04, 0.90, 1.00, 1],
      [0.12, 4.7, 0.20, 0.95, 0.86, 0.92, 0],
      [-0.55, 2.9, -0.82, 0.90, 0.82, 0.90, 1],
    ];
    for (const [px, py, pz, sx, sy, sz, m] of puffs) {
      const puff = new THREE.Mesh(treeGeos.magPuff, m === 0 ? leafMatA : leafMatB);
      puff.position.set(px, py, pz);
      puff.scale.set(sx, sy, sz);
      g.add(puff);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

function paintSkyDome(ctx, w, h, palette) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, palette.skyTop);
  grad.addColorStop(0.36, palette.skyMid);
  grad.addColorStop(0.51, palette.skyHorizon);
  grad.addColorStop(0.62, palette.fogColor);
  grad.addColorStop(1.0, palette.fogColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

const EXTERIOR_PALETTES = Object.freeze({
  sunny: {
    skyTop: '#4c90dc',
    skyMid: '#96c2ec',
    skyHorizon: '#e8f2fc',
    skyGain: 2.25,
    nearHill: '#5a7a56',
    farPeak: '#7e9bba',
    fogColor: '#c9dff3',
    fogNear: 36,
    fogFar: 158,
    sunVisible: true,
    sunColor: '#fff2d8',
    sunPos: [-92, 54, -22],
    sunMult: 5.4,
    lampsOn: false,
    lampPoolInt: 0.0,
    neighborEmissive: 0.0,
    glassColor: '#dce8f6',
    glassOpacity: 0.032,
  },
  overcast: {
    skyTop: '#7b8a99',
    skyMid: '#9ca8b5',
    skyHorizon: '#c2ccd5',
    skyGain: 1.35,
    nearHill: '#5c6c5f',
    farPeak: '#808e9a',
    fogColor: '#aab6c0',
    fogNear: 28,
    fogFar: 140,
    sunVisible: false,
    sunColor: '#d7e2ec',
    sunPos: [-80, 52, -20],
    sunMult: 1.0,
    lampsOn: false,
    lampPoolInt: 0.0,
    neighborEmissive: 0.0,
    glassColor: '#bcc8d4',
    glassOpacity: 0.024,
  },
  dusk: {
    skyTop: '#1d1e3e',
    skyMid: '#583b5f',
    skyHorizon: '#df7648',
    skyGain: 1.05,
    nearHill: '#2d2934',
    farPeak: '#443350',
    fogColor: '#4c384d',
    fogNear: 26,
    fogFar: 135,
    sunVisible: true,
    sunColor: '#ff7e42',
    sunPos: [-112, 16, -24],
    sunMult: 4.2,
    lampsOn: true,
    lampPoolInt: 68.0,
    neighborEmissive: 1.2,
    glassColor: '#7a8aa0',
    glassOpacity: 0.014,
  },
  night: {
    skyTop: '#03060f',
    skyMid: '#070e21',
    skyHorizon: '#101d39',
    skyGain: 0.48,
    nearHill: '#070e1a',
    farPeak: '#0d182e',
    fogColor: '#070d1c',
    fogNear: 22,
    fogFar: 122,
    sunVisible: false,
    sunColor: '#6f92cc',
    sunPos: [-80, 42, -24],
    sunMult: 1.0,
    lampsOn: true,
    lampPoolInt: 135.0,
    neighborEmissive: 1.85,
    glassColor: '#1b2840',
    glassOpacity: 0.008,
  },
});

/**
 * 1st-floor Italian middle-school outdoor outlook: planted green front garden with tall magnolia/cedar trees,
 * concrete retaining wall & sage-green railing, porphyry sidewalks with pedestrian guardrails, straight one-way
 * tree-lined residential street with blue parking bays & cruising 1990s cars, and 1960s-1980s white-balconied palazzine.
 */
export function createClassroomExterior(scene, addFocusMesh) {
  const exteriorGroup = new THREE.Group();
  exteriorGroup.name = 'classroom_exterior';

  // 1. Planted school front garden lawn (X: -3.8 .. -10.8) + concrete retaining wall & sage-green picket fence
  const grassMat = new THREE.MeshStandardMaterial({ color: '#45683d', roughness: 0.95 });
  const schoolLawn = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 132), grassMat);
  schoolLawn.rotation.x = -Math.PI * 0.5;
  schoolLawn.position.set(-7.3, GROUND_Y, 0);
  exteriorGroup.add(schoolLawn);

  const concreteWallMat = new THREE.MeshStandardMaterial({ color: '#a8a49c', roughness: 0.92 });
  const fenceSageMat = new THREE.MeshStandardMaterial({ color: '#4e6c5e', roughness: 0.65, metalness: 0.30 });
  const retainWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.05, 130), concreteWallMat);
  retainWall.position.set(-10.8, GROUND_Y + 0.525, 0);
  const fenceTopRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 130), fenceSageMat);
  fenceTopRail.position.set(-10.8, GROUND_Y + 1.92, 0);
  const fenceBotRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 130), fenceSageMat);
  fenceBotRail.position.set(-10.8, GROUND_Y + 1.16, 0);
  exteriorGroup.add(retainWall, fenceTopRail, fenceBotRail);

  const fencePostGeo = new THREE.BoxGeometry(0.055, 0.88, 0.055);
  for (let fz = -34; fz <= 34; fz += 2.2) {
    const p = new THREE.Mesh(fencePostGeo, fenceSageMat);
    p.position.set(-10.8, GROUND_Y + 1.50, fz);
    exteriorGroup.add(p);
  }

  // Tall lush magnolia & cedar trees inside the school front garden rising past 1st-floor windows
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4c3a2b', roughness: 0.92 });
  const leafDarkMat = new THREE.MeshStandardMaterial({ color: '#2b4f28', roughness: 0.90 });
  const leafMidMat = new THREE.MeshStandardMaterial({ color: '#3b6533', roughness: 0.88 });
  const leafBrightMat = new THREE.MeshStandardMaterial({ color: '#4c793c', roughness: 0.86 });
  const treeGeos = {
    cedarTrunk: new THREE.CylinderGeometry(0.15, 0.24, 3.8, 8),
    magTrunk: new THREE.CylinderGeometry(0.15, 0.24, 2.5, 8),
    cedarTier: new THREE.ConeGeometry(1.75, 2.5, 9),
    magPuff: new THREE.IcosahedronGeometry(1.18, 1),
  };
  for (const [tx, tz, sc, kind] of [
    [-8.8, -11.5, 1.18, 'cedar'],
    [-8.6, -4.6, 1.02, 'magnolia'],
    [-8.9, 5.2, 1.12, 'magnolia'],
    [-8.8, 13.8, 1.24, 'cedar'],
    [-8.8, -22.5, 1.22, 'cedar'],
    [-8.8, 24.0, 1.20, 'magnolia'],
  ]) {
    const tree = buildLeafyTree(trunkMat, leafMidMat, leafDarkMat, treeGeos, sc, kind);
    tree.position.set(tx, GROUND_Y, tz);
    exteriorGroup.add(tree);
  }

  // 2. Porphyry sidewalks, galvanized pedestrian guardrails, crossing sign & straight one-way asphalt street
  const sideTex = createPiasentinaSidewalkTexture();
  sideTex.repeat.set(2, 32);
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, color: '#aba7a0', roughness: 0.90 });
  const schoolSidewalk = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.14, 132), sideMat);
  schoolSidewalk.position.set(-11.88, GROUND_Y + 0.07, 0);
  const oppSidewalk = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.14, 132), sideMat);
  oppSidewalk.position.set(-20.25, GROUND_Y + 0.07, 0);
  exteriorGroup.add(schoolSidewalk, oppSidewalk);

  // White inverted-U galvanized school pedestrian safety guardrails & Italian blue crosswalk sign
  const railWhiteMat = new THREE.MeshStandardMaterial({ color: '#d8dcd8', roughness: 0.45, metalness: 0.40 });
  const guardTopGeo = new THREE.BoxGeometry(0.05, 0.05, 1.45);
  const guardLegGeo = new THREE.BoxGeometry(0.05, 0.92, 0.05);
  for (const gz of [-6.2, -3.6, 2.8, 5.4]) {
    const top = new THREE.Mesh(guardTopGeo, railWhiteMat);
    top.position.set(-12.62, GROUND_Y + 1.04, gz);
    const l1 = new THREE.Mesh(guardLegGeo, railWhiteMat);
    l1.position.set(-12.62, GROUND_Y + 0.58, gz - 0.68);
    const l2 = new THREE.Mesh(guardLegGeo, railWhiteMat);
    l2.position.set(-12.62, GROUND_Y + 0.58, gz + 0.68);
    exteriorGroup.add(top, l1, l2);
  }
  const pedSignTex = createPedCrossingSignTexture();
  const signBackMat = new THREE.MeshStandardMaterial({ color: '#8c9298', roughness: 0.65, metalness: 0.35 });
  const signFaceMat = new THREE.MeshStandardMaterial({ map: pedSignTex, roughness: 0.45 });
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.35, 8), railWhiteMat);
  signPost.position.set(-12.55, GROUND_Y + 1.24, -2.1);
  // Broad face points -Z toward oncoming right-to-left traffic (not toward classroom window!)
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.54, 0.04),
    [signBackMat, signBackMat, signBackMat, signBackMat, signBackMat, signFaceMat]
  );
  signBoard.position.set(-12.55, GROUND_Y + 2.38, -2.1);
  exteriorGroup.add(signPost, signBoard);

  // Straight one-way (right-to-left: -Z -> +Z) residential asphalt street + blue parking bays (strisce blu)
  const asphaltTex = createOneWayAsphaltTexture();
  const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.86, metalness: 0.04 });
  const streetMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 132), roadMat);
  streetMesh.rotation.x = -Math.PI * 0.5;
  streetMesh.position.set(-16.05, GROUND_Y + 0.01, 0);
  exteriorGroup.add(streetMesh);

  // Physically lit zebra crosswalk stripes, one-way travel arrow (+Z), & boxed Italian blue parking spots (MeshStandardMaterial -> dark at night unless lit by streetlights!)
  const paintWhiteMat = new THREE.MeshStandardMaterial({
    color: '#dcdbd4',
    roughness: 0.82,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const paintBlueMat = new THREE.MeshStandardMaterial({
    color: '#3474b4',
    roughness: 0.82,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const zebraGeo = new THREE.PlaneGeometry(0.46, 2.4);
  for (let zx = -18.5; zx <= -13.5; zx += 0.96) {
    const s = new THREE.Mesh(zebraGeo, paintWhiteMat);
    s.rotation.x = -Math.PI * 0.5;
    s.position.set(zx, GROUND_Y + 0.02, -0.3);
    exteriorGroup.add(s);
  }
  // Subtle painted white one-way lane arrow pointing +Z (right -> left out the classroom windows)
  const arrowStem = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 1.8), paintWhiteMat);
  arrowStem.rotation.x = -Math.PI * 0.5;
  arrowStem.position.set(-14.6, GROUND_Y + 0.02, -4.4);
  const arrowHeadGeo = new THREE.BufferGeometry();
  arrowHeadGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.75, 0.45, 0, -0.15, -0.45, 0, -0.15]), 3));
  arrowHeadGeo.computeVertexNormals();
  const arrowHead = new THREE.Mesh(arrowHeadGeo, paintWhiteMat);
  arrowHead.position.set(-14.6, GROUND_Y + 0.02, -3.35);
  exteriorGroup.add(arrowStem, arrowHead);

  // Boxed Italian strisce blu parallel parking bays along opposite curb (X: -17.30 .. -19.25)
  const baySepGeo = new THREE.PlaneGeometry(1.95, 0.10);
  for (const [z0, z1] of [[-24.0, -3.2], [2.4, 23.2]]) {
    const outerBlue = new THREE.Mesh(new THREE.PlaneGeometry(0.10, z1 - z0), paintBlueMat);
    outerBlue.rotation.x = -Math.PI * 0.5;
    outerBlue.position.set(-17.30, GROUND_Y + 0.02, (z0 + z1) * 0.5);
    exteriorGroup.add(outerBlue);
    for (let bz = z0; bz <= z1 + 0.05; bz += 5.2) {
      const sep = new THREE.Mesh(baySepGeo, paintBlueMat);
      sep.rotation.x = -Math.PI * 0.5;
      sep.position.set(-18.28, GROUND_Y + 0.02, bz);
      exteriorGroup.add(sep);
    }
  }

  // Continuous residential neighborhood ground plane behind opposite sidewalk (zero floating gaps)
  const oppLawn = new THREE.Mesh(new THREE.PlaneGeometry(46, 138), grassMat);
  oppLawn.rotation.x = -Math.PI * 0.5;
  oppLawn.position.set(-44.0, GROUND_Y - 0.02, 0);
  exteriorGroup.add(oppLawn);

  // 3 parked 1990s Italian cars aligned to one-way (+Z) inside blue parking bays + 1 passing car cruising right -> left (-Z -> +Z)
  const plateTex = createLicensePlateTexture('UD 618422');
  const sharedVeh = createSharedVehicleAssets({ carPlateTex: plateTex });
  for (const [color, kind, fz] of [
    ['#4a5d73', 'hatch', -5.8],
    ['#b8bab4', 'sedan', 5.0],
    ['#2e5440', 'hatch', 10.2],
  ]) {
    const pCar = buildItalianCarBody({ bodyColor: color, kind, facingSign: 1, castShadow: false, shared: sharedVeh });
    pCar.group.position.set(-18.25, GROUND_Y + 0.02, fz);
    exteriorGroup.add(pCar.group);
  }

  let carColorIdx = 0;
  let carSpeedMps = 6.4;
  const movingCar = buildItalianCarBody({ bodyColor: ITALIAN_CAR_PALETTE[0], kind: 'hatch', facingSign: 1, castShadow: false, shared: sharedVeh });
  const carHeadMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1cc').multiplyScalar(2.4) });
  const carTailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2b24').multiplyScalar(2.2) });
  const movingCarLamps = [];
  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(sharedVeh.carHeadGeo, carHeadMat);
    hl.position.set(sx, 0.62, movingCar.halfL + 0.02);
    hl.visible = false;
    const tl = new THREE.Mesh(sharedVeh.carTailGeo, carTailMat);
    tl.position.set(sx, 0.64, -movingCar.halfL - 0.02);
    tl.visible = false;
    movingCar.group.add(hl, tl);
    movingCarLamps.push(hl, tl);
  }
  const carBeamLight = new THREE.PointLight('#ffebc2', 0.0, 10.5, 1.8);
  carBeamLight.position.set(0, 0.65, movingCar.halfL + 2.6);
  movingCar.group.add(carBeamLight);
  movingCar.group.name = 'classroom_street_car';
  let carZ = -18.0;
  movingCar.group.position.set(-14.6, GROUND_Y + 0.02, carZ);
  exteriorGroup.add(movingCar.group);

  // Slim tall grey streetlamps along opposite sidewalk + downward hooded SpotLights aimed squarely onto asphalt & crosswalk (never flooding house facades!)
  const haloTex = createGlowHaloTexture();
  const lampPostMat = new THREE.MeshStandardMaterial({ color: '#6b7075', roughness: 0.55, metalness: 0.50 });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffbe66').multiplyScalar(2.8) });
  const lampHaloMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    color: '#ffaa46',
    transparent: true,
    opacity: 0.50,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lampPoleGeo = new THREE.CylinderGeometry(0.045, 0.075, 6.8, 8);
  const lampArmGeo = new THREE.BoxGeometry(1.25, 0.055, 0.055);
  const lampHeadGeo = new THREE.BoxGeometry(0.42, 0.09, 0.16);
  const lampBulbGeo = new THREE.BoxGeometry(0.28, 0.045, 0.12);
  const lampHaloGeo = new THREE.PlaneGeometry(1.4, 1.4);
  const streetLampNodes = [];
  const streetLampLights = [];
  for (const lz of [-18.0, -4.5, 9.0, 22.5]) {
    const lg = new THREE.Group();
    const pole = new THREE.Mesh(lampPoleGeo, lampPostMat);
    pole.position.y = 3.4;
    const arm = new THREE.Mesh(lampArmGeo, lampPostMat);
    arm.position.set(0.60, 6.75, 0);
    const head = new THREE.Mesh(lampHeadGeo, lampPostMat);
    head.position.set(1.15, 6.75, 0);
    const bulb = new THREE.Mesh(lampBulbGeo, lampBulbMat);
    bulb.position.set(1.15, 6.69, 0);
    bulb.visible = false;
    const halo = new THREE.Mesh(lampHaloGeo, lampHaloMat);
    halo.position.set(1.32, 6.66, 0);
    halo.rotation.y = Math.PI * 0.5;
    halo.visible = false;
    halo.raycast = NO_RAYCAST;
    lg.add(pole, arm, head, bulb, halo);
    lg.position.set(-20.4, GROUND_Y, lz);
    exteriorGroup.add(lg);
    streetLampNodes.push(bulb, halo);

    if (lz >= -18.5 && lz <= 9.5) {
      const pool = new THREE.SpotLight('#ffba62', 0.0, 15.2, Math.PI * 0.35, 0.78, 1.45);
      pool.position.set(-19.2, GROUND_Y + 6.55, lz);
      pool.target.position.set(-16.8, GROUND_Y, lz);
      exteriorGroup.add(pool, pool.target);
      streetLampLights.push(pool);
    }
  }
  // Subtle cool urban night skyglow aimed strictly -X onto opposite palazzine (cone stops far outside X = -3.8 classroom wall)
  const nightSkyglow = new THREE.SpotLight('#5878a8', 0.0, 42.0, Math.PI * 0.42, 0.60, 1.0);
  nightSkyglow.name = 'classroom_night_skyglow';
  nightSkyglow.position.set(-13.5, 11.0, 0.0);
  nightSkyglow.target.position.set(-28.0, 4.5, 0.0);
  exteriorGroup.add(nightSkyglow, nightSkyglow.target);

  // 3. Opposite residential boundary wall + iron picket fence + lush front garden trees + 1960s-1980s white-balconied palazzine
  const oppLowWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.92, 130), concreteWallMat);
  oppLowWall.position.set(-21.25, GROUND_Y + 0.46, 0);
  const oppIronMat = new THREE.MeshStandardMaterial({ color: '#586066', roughness: 0.55, metalness: 0.45 });
  const oppTopRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 130), oppIronMat);
  oppTopRail.position.set(-21.25, GROUND_Y + 1.85, 0);
  exteriorGroup.add(oppLowWall, oppTopRail);
  const oppPostGeo = new THREE.BoxGeometry(0.045, 0.95, 0.045);
  for (let oz = -34; oz <= 34; oz += 2.0) {
    const p = new THREE.Mesh(oppPostGeo, oppIronMat);
    p.position.set(-21.25, GROUND_Y + 1.38, oz);
    exteriorGroup.add(p);
  }

  // Dense lush trees & hedges in the front gardens across the street (matches Street View green avenue canopy!)
  for (const [tx, tz, sc, kind] of [
    [-22.8, -28.0, 1.32, 'cedar'],
    [-22.5, -18.0, 1.18, 'magnolia'],
    [-22.4, -9.8, 1.10, 'magnolia'],
    [-22.2, 2.2, 1.06, 'magnolia'],
    [-22.6, 13.4, 1.22, 'magnolia'],
    [-22.8, 25.0, 1.28, 'cedar'],
    [-22.8, -38.0, 1.36, 'cedar'],
    [-22.8, 37.5, 1.35, 'cedar'],
  ]) {
    const tree = buildLeafyTree(trunkMat, leafBrightMat, leafDarkMat, treeGeos, sc, kind);
    tree.position.set(tx, GROUND_Y, tz);
    exteriorGroup.add(tree);
  }

  // 1960s-1980s Udine residential palazzine (clean white/light-grey/cream render, concrete balconies, blue/slate/beige tapparelle)
  const concreteSlabMat = new THREE.MeshStandardMaterial({ color: '#dcdbd6', roughness: 0.82 });
  const balconyRailMat = new THREE.MeshStandardMaterial({ color: '#5c646c', roughness: 0.48, metalness: 0.48 });
  const roofCapMat = new THREE.MeshStandardMaterial({ color: '#7d5446', roughness: 0.88 });
  const awningMat = new THREE.MeshStandardMaterial({ color: '#d8ceb8', roughness: 0.86 });

  const palazzinaPalette = [
    { wall: '#e4e5e2', blind: '#3f7fb4' }, // Classic off-white condominium with sky-blue tapparelle (Street View hero!)
    { wall: '#dfd5c3', blind: '#526878' }, // Warm cream apartment with slate-blue tapparelle
    { wall: '#dcded9', blind: '#768c72' }, // Light-grey plaster with sage shutters
  ];
  const emissiveMaps = [1, 2, 3].map((seed) => createPalazzinaEmissiveTexture(seed));
  const palazzinaMats = palazzinaPalette.map((pal, i) => {
    const tex = createPalazzinaFacadeTexture(pal.wall, pal.blind);
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.86,
      emissive: new THREE.Color('#ffbe6e'),
      emissiveMap: emissiveMaps[i % emissiveMaps.length],
      emissiveIntensity: 0.0,
    });
  });

  // 7 residential palazzine running cleanly along the straight avenue (Z: -44 .. +44, zero road obstruction!)
  const buildingSpecs = [
    { x: -29.8, z: -42.0, w: 11.4, h: 10.6, d: 8.6, matIdx: 1, awnings: false },
    { x: -29.5, z: -28.0, w: 11.6, h: 11.0, d: 8.6, matIdx: 2, awnings: true },
    { x: -29.2, z: -14.2, w: 11.4, h: 10.4, d: 8.4, matIdx: 1, awnings: true },
    { x: -28.8, z: -0.5, w: 12.2, h: 10.8, d: 8.8, matIdx: 0, awnings: true },
    { x: -29.4, z: 13.6, w: 11.6, h: 11.4, d: 8.6, matIdx: 2, awnings: true },
    { x: -29.6, z: 27.6, w: 11.6, h: 10.6, d: 8.6, matIdx: 0, awnings: false },
    { x: -29.8, z: 41.8, w: 11.4, h: 10.8, d: 8.6, matIdx: 1, awnings: false },
  ];
  for (let i = 0; i < buildingSpecs.length; i += 1) {
    const spec = buildingSpecs[i];
    const bld = buildModernPalazzina({
      width: spec.w,
      height: spec.h,
      depth: spec.d,
      wallMat: palazzinaMats[spec.matIdx],
      concreteMat: concreteSlabMat,
      railMat: balconyRailMat,
      roofMat: roofCapMat,
      awningMat,
      withAwnings: spec.awnings,
    });
    bld.name = `classroom_ext_bld_${i}`;
    bld.position.set(spec.x, GROUND_Y, spec.z);
    bld.rotation.y = Math.PI * 0.5;
    exteriorGroup.add(bld);
  }

  // 4. Two distant gliding swifts soaring over avenue trees & rooftops (initialized outdoors!)
  const birdMat = new THREE.MeshBasicMaterial({ color: '#1b1f26', side: THREE.DoubleSide });
  const wingGeo = new THREE.PlaneGeometry(0.40, 0.10);
  const birds = [];
  function updateBirds(tSec) {
    for (const b of birds) {
      const a = tSec * 0.36 + b.phase;
      b.group.position.set(-19.5 + Math.cos(a) * b.rx, b.baseY + Math.sin(a * 2.0) * 0.5, -1.0 + Math.sin(a) * b.rz);
      b.group.rotation.y = -a;
      const flap = Math.sin(tSec * 12.0 + b.phase) * 0.44;
      b.lWing.rotation.z = flap;
      b.rWing.rotation.z = -flap;
    }
  }
  for (let i = 0; i < 2; i += 1) {
    const bg = new THREE.Group();
    bg.name = 'classroom_swift';
    const lWing = new THREE.Mesh(wingGeo, birdMat);
    lWing.position.x = -0.19;
    const rWing = new THREE.Mesh(wingGeo, birdMat);
    rWing.position.x = 0.19;
    bg.add(lWing, rWing);
    exteriorGroup.add(bg);
    birds.push({ group: bg, lWing, rWing, phase: i * 3.1, rx: 4.0 + i * 1.4, rz: 7.0 + i * 2.2, baseY: 7.8 + i * 1.6 });
  }
  updateBirds(0);

  scene.add(addFocusMesh(exteriorGroup));

  // 5. Full closed HDR Sky Sphere + pinpoint night starfield + high-res Julian Prealps ridge + HDR Sun Disc
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 256;
  skyCanvas.height = 256;
  const skyCtx = skyCanvas.getContext('2d');
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  const skySphere = new THREE.Mesh(new THREE.SphereGeometry(148, 24, 16), skyMat);
  skySphere.raycast = NO_RAYCAST;
  scene.add(skySphere);

  const starCount = 110;
  const starPositions = new Float32Array(starCount * 3);
  let starSeed = 19941125;
  const nextStarRand = () => {
    starSeed = (starSeed * 1664525 + 1013904223) >>> 0;
    return starSeed / 4294967296;
  };
  for (let i = 0; i < starCount; i += 1) {
    const az = Math.PI + (nextStarRand() - 0.5) * Math.PI * 1.15;
    const el = 0.18 + nextStarRand() * 1.02;
    const r = 140;
    starPositions[i * 3] = Math.cos(el) * Math.cos(az) * r;
    starPositions[i * 3 + 1] = Math.sin(el) * r;
    starPositions[i * 3 + 2] = Math.cos(el) * Math.sin(az) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: '#e6efff',
    size: 1.8,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.85,
    fog: false,
  });
  const starField = new THREE.Points(starGeo, starMat);
  starField.visible = false;
  starField.raycast = NO_RAYCAST;
  scene.add(starField);

  const mountainCanvas = document.createElement('canvas');
  mountainCanvas.width = 1536;
  mountainCanvas.height = 384;
  const mountainCtx = mountainCanvas.getContext('2d');
  const mountainTex = new THREE.CanvasTexture(mountainCanvas);
  mountainTex.colorSpace = THREE.SRGBColorSpace;
  mountainTex.anisotropy = 4;
  const mountainMat = new THREE.MeshBasicMaterial({
    map: mountainTex,
    transparent: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mountainArc = new THREE.Mesh(
    new THREE.CylinderGeometry(126, 126, 46, 48, 1, true, Math.PI * 0.925, Math.PI * 1.15),
    mountainMat
  );
  mountainArc.position.set(0, 14.5, 0);
  mountainArc.raycast = NO_RAYCAST;
  scene.add(mountainArc);

  const sunDiscMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2d8'), fog: false });
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(2.8, 16, 12), sunDiscMat);
  sunDisc.raycast = NO_RAYCAST;
  scene.add(sunDisc);

  const hazeHillColor = new THREE.Color();
  const hazeFogColor = new THREE.Color();
  let outdoorTime = 0;

  function applyTimeOfDay(todId, glassMat) {
    const pal = EXTERIOR_PALETTES[todId] || EXTERIOR_PALETTES.sunny;
    paintSkyDome(skyCtx, skyCanvas.width, skyCanvas.height, pal);
    skyTex.needsUpdate = true;
    skyMat.color.setScalar(pal.skyGain);

    hazeHillColor.set(pal.nearHill);
    hazeFogColor.set(pal.fogColor);
    hazeHillColor.lerp(hazeFogColor, 0.36);
    paintMountainHorizonCanvas(
      mountainCtx,
      mountainCanvas.width,
      mountainCanvas.height,
      `#${hazeHillColor.getHexString()}`,
      pal.farPeak,
      pal.fogColor
    );
    mountainTex.needsUpdate = true;

    scene.background.set(pal.skyMid);
    if (scene.fog) {
      scene.fog.color.set(pal.fogColor);
      scene.fog.near = pal.fogNear;
      scene.fog.far = pal.fogFar;
    }

    sunDisc.visible = pal.sunVisible;
    if (pal.sunVisible) {
      sunDisc.position.set(...pal.sunPos);
      sunDiscMat.color.set(pal.sunColor).multiplyScalar(pal.sunMult);
    }

    const isNight = todId === 'night';
    starField.visible = isNight;
    for (const b of birds) {
      b.group.visible = !isNight;
    }
    for (const node of streetLampNodes) {
      node.visible = pal.lampsOn;
    }
    for (const pool of streetLampLights) {
      pool.intensity = pal.lampPoolInt;
    }
    nightSkyglow.intensity = isNight ? 10.5 : 0.0;
    for (const lamp of movingCarLamps) {
      lamp.visible = pal.lampsOn;
    }
    carBeamLight.intensity = pal.lampsOn ? (isNight ? 9.0 : 4.5) : 0.0;
    for (const mat of palazzinaMats) {
      mat.emissiveIntensity = pal.neighborEmissive;
    }
    if (glassMat) {
      glassMat.color.set(pal.glassColor);
      glassMat.opacity = pal.glassOpacity;
    }
  }

  function update(dt, state) {
    if (state?.settingsOpen) return;
    const step = Math.min(Math.max(dt || 0, 0), 0.1);
    outdoorTime += step;
    if ((state?.timeOfDay || 'sunny') !== 'night') {
      updateBirds(outdoorTime);
    }
    // One-way right -> left (-Z -> +Z when looking out -X classroom windows); cycle color & speed on wrap
    carZ += carSpeedMps * step;
    if (carZ > 56.0) {
      carZ = -56.0;
      carColorIdx = (carColorIdx + 1) % ITALIAN_CAR_PALETTE.length;
      movingCar.bodyMat.color.set(ITALIAN_CAR_PALETTE[carColorIdx]);
      carSpeedMps = 5.8 + (carColorIdx % 3) * 0.85;
    }
    movingCar.group.position.z = carZ;
  }

  return {
    applyTimeOfDay,
    update,
    disposeExtras() {
      sharedVeh.headHaloGeo.dispose();
    },
  };
}
