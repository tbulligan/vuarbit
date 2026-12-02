import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { paintMountainHorizonCanvas } from './car_assets.js';
import { createPalazzoUpperEmissiveTexture, createPalazzoUpperTexture } from './downtown_assets.js';
import {
  COMPUTER_FAR_CLIP,
  CRT_EYE_DISTANCE_M,
  computeComputerLighting,
  createCrtScreenController,
  getCrtClickDirection,
} from './computer_crt.js';
import {
  createCalendar1994Texture,
  createCampanileClockTexture,
  createCrtChinTexture,
  createFloppyBackTexture,
  createFloppyFrontTexture,
  createFloppyShutterTexture,
  createKeyboardTexture,
  createMood2BoxTexture,
  createParquetFloorTexture,
  createPcFrontTexture,
  createStudyPlasterTexture,
  createStudyWoodTexture,
  createTerracottaRoofTexture,
  createTurboLedTexture,
} from './computer_assets.js';
import { createPlayerShadowCaster } from './player_shadow.js';
import {
  NO_RAYCAST,
  createEyeOcclusionTracker,
  createGlowHaloTexture,
  disposeScene,
} from './scene_utils.js';

// shortcut: procedural 1994 CRT/486 hardware & 2nd-floor San Daniele del Friuli center vista (no external glTF models)

function createCurvedCrtGeometry(width, height, bulgeM = 0.017, segX = 24, segY = 18) {
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position;
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  for (let i = 0; i < pos.count; i += 1) {
    const nx = pos.getX(i) / halfW;
    const ny = pos.getY(i) / halfH;
    const z = bulgeM * (1.0 - 0.84 * nx * nx) * (1.0 - 0.84 * ny * ny);
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createGableTriangleGeometry(depth, roofH) {
  const halfD = depth * 0.5;
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    0, 0, -halfD,
    0, 0, halfD,
    0, roofH, 0,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

function paintSkyDomeCanvas(ctx, w, h, lighting) {
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  grad.addColorStop(0.0, lighting.skyTop);
  grad.addColorStop(0.55, lighting.skyMid);
  grad.addColorStop(1.0, lighting.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (lighting.tod === 'night') {
    ctx.fillStyle = 'rgba(225, 236, 255, 0.78)';
    for (let i = 0; i < 140; i += 1) {
      const sx = (i * 193 + 41) % w;
      const sy = (i * 89 + 17) % Math.floor(h * 0.44);
      const sz = i % 6 === 0 ? 2 : 1;
      ctx.fillRect(sx, sy, sz, sz);
    }
  }
}

function buildHistoricPalazzo({ width, height, depth, wallMat, gableMat, roofMat, chimneyMat, ironMat }) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  body.position.y = height * 0.5;
  group.add(body);

  // Closed pitched Friulian terracotta coppi roof (two sloped eaves + solid triangular gable ends)
  const roofH = Math.min(2.3, depth * 0.34);
  const eaveOver = 0.36;
  const slopeLen = Math.hypot(depth * 0.5 + eaveOver, roofH);
  const slopeAng = Math.atan2(roofH, depth * 0.5 + eaveOver);
  const slopeGeo = new THREE.BoxGeometry(width + eaveOver * 2, 0.14, slopeLen);

  const frontSlope = new THREE.Mesh(slopeGeo, roofMat);
  frontSlope.position.set(0, height + roofH * 0.5, (depth * 0.5 + eaveOver) * 0.5);
  frontSlope.rotation.x = slopeAng;
  const backSlope = new THREE.Mesh(slopeGeo, roofMat);
  backSlope.position.set(0, height + roofH * 0.5, -(depth * 0.5 + eaveOver) * 0.5);
  backSlope.rotation.x = -slopeAng;
  group.add(frontSlope, backSlope);

  const gableGeo = createGableTriangleGeometry(depth, roofH);
  const leftGable = new THREE.Mesh(gableGeo, gableMat);
  leftGable.position.set(-width * 0.5, height, 0);
  const rightGable = new THREE.Mesh(gableGeo, gableMat);
  rightGable.position.set(width * 0.5, height, 0);
  rightGable.rotation.y = Math.PI;
  group.add(leftGable, rightGable);

  // Wrought-iron Juliet balcony railing on 2nd-floor center façade
  const rail = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.72, 0.08), ironMat);
  rail.position.set(0, height * 0.62, depth * 0.5 + 0.18);
  const balFloor = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.12, 0.42), chimneyMat);
  balFloor.position.set(0, height * 0.62 - 0.38, depth * 0.5 + 0.18);
  group.add(rail, balFloor);

  // Terracotta chimney pot
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.08, 0.44), chimneyMat);
  chimney.position.set(width * 0.24, height + roofH * 0.70, -depth * 0.14);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), roofMat);
  cap.position.set(width * 0.24, height + roofH * 0.70 + 0.60, -depth * 0.14);
  group.add(chimney, cap);
  return group;
}

/**
 * Fifth Scene (P9): 1994 Sit-Only Home Study ("Computer") with authentic curved 15" CRT monitor,
 * interactive MOOD II / DOS / Desktop / Standby screens (LMB right/left), pickable 3.5" floppy disk,
 * and 2nd-floor window overlooking San Daniele del Friuli's historic center & Friulian Prealps.
 */
export function createComputerScene(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9ec4ea');
  scene.fog = new THREE.Fog('#c8def2', 26, 168);

  let envRT = null;
  if (renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.26;
    pmrem.dispose();
  }

  const focusTargets = [];
  const addFocusMesh = (obj) => {
    focusTargets.push(obj);
    return obj;
  };

  // Shared materials (lean & reused across all room/desk/exterior meshes)
  const beigePlasticMat = new THREE.MeshStandardMaterial({ color: '#d5cebc', roughness: 0.52, metalness: 0.04 });
  const beigeTrimMat = new THREE.MeshStandardMaterial({ color: '#bfb7a4', roughness: 0.58, metalness: 0.05 });
  const darkBezelMat = new THREE.MeshStandardMaterial({ color: '#1b1d21', roughness: 0.62, metalness: 0.08 });
  const deskWoodMat = new THREE.MeshStandardMaterial({
    map: createStudyWoodTexture(),
    roughness: 0.54,
    metalness: 0.04,
  });
  const wallPlasterMat = new THREE.MeshStandardMaterial({
    map: createStudyPlasterTexture(),
    roughness: 0.90,
    side: THREE.DoubleSide,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    map: createParquetFloorTexture(),
    roughness: 0.62,
    metalness: 0.04,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: '#f3f0e8', roughness: 0.92, side: THREE.DoubleSide });
  const woodTrimMat = new THREE.MeshStandardMaterial({ color: '#6b492f', roughness: 0.66 });
  const shutterGreenMat = new THREE.MeshStandardMaterial({ color: '#274834', roughness: 0.78 });
  const curtainMat = new THREE.MeshStandardMaterial({ color: '#ede5d6', roughness: 0.92 });
  const cableMat = new THREE.MeshStandardMaterial({ color: '#b5ae9d', roughness: 0.72 });

  // -------------------------------------------------------------------------
  // 1. Cozy 1994 2nd-Floor Study Room (floor y = 0.0, ceiling y = 2.85)
  //    Window wall at z = -3.15 (~3.49 m from seated eyes at z = 0.34)
  // -------------------------------------------------------------------------
  const roomW = 3.90;
  const roomH = 2.85;
  const roomZMin = -3.15;
  const roomZMax = 1.65;
  const roomD = roomZMax - roomZMin;
  const roomMidZ = (roomZMin + roomZMax) * 0.5;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.set(0, 0, roomMidZ);
  floor.receiveShadow = true;
  scene.add(addFocusMesh(floor));

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), ceilingMat);
  ceiling.rotation.x = Math.PI * 0.5;
  ceiling.position.set(0, roomH, roomMidZ);
  ceiling.castShadow = true;
  scene.add(addFocusMesh(ceiling));

  // Solid shadow-casting perimeter walls so outside sun ONLY enters through the real 2nd-floor window aperture
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, roomH + 0.1, roomD + 0.2), wallPlasterMat);
  leftWall.position.set(-roomW * 0.5 - 0.08, roomH * 0.5, roomMidZ);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  scene.add(addFocusMesh(leftWall));

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, roomH + 0.1, roomD + 0.2), wallPlasterMat);
  rightWall.position.set(roomW * 0.5 + 0.08, roomH * 0.5, roomMidZ);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  scene.add(addFocusMesh(rightWall));

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.32, roomH + 0.1, 0.16), wallPlasterMat);
  backWall.position.set(0, roomH * 0.5, roomZMax + 0.08);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  scene.add(addFocusMesh(backWall));

  // Wooden skirting baseboards around study perimeter
  const baseH = 0.095;
  const baseLeft = new THREE.Mesh(new THREE.BoxGeometry(0.022, baseH, roomD), woodTrimMat);
  baseLeft.position.set(-roomW * 0.5 + 0.011, baseH * 0.5, roomMidZ);
  const baseRight = new THREE.Mesh(new THREE.BoxGeometry(0.022, baseH, roomD), woodTrimMat);
  baseRight.position.set(roomW * 0.5 - 0.011, baseH * 0.5, roomMidZ);
  const baseFront = new THREE.Mesh(new THREE.BoxGeometry(roomW, baseH, 0.022), woodTrimMat);
  baseFront.position.set(0, baseH * 0.5, roomZMin + 0.011);
  scene.add(baseLeft, baseRight, baseFront);

  // Front window wall (z = -3.15) with recessed aperture & shadow casting so sunlight streams strictly through window
  const winXMin = -1.62;
  const winXMax = -0.14;
  const winYMin = 0.88;
  const winYMax = 2.34;
  const winMidX = (winXMin + winXMax) * 0.5;
  const winMidY = (winYMin + winYMax) * 0.5;
  const winW = winXMax - winXMin;
  const winH = winYMax - winYMin;
  const wallThick = 0.34;

  const addFrontWallSegment = (x0, x1, y0, y1) => {
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 0.001 || h <= 0.001) return;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallThick), wallPlasterMat);
    mesh.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, roomZMin - wallThick * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(addFocusMesh(mesh));
  };
  addFrontWallSegment(-roomW * 0.5, winXMin, 0, roomH);
  addFrontWallSegment(winXMax, roomW * 0.5, 0, roomH);
  addFrontWallSegment(winXMin, winXMax, 0, winYMin);
  addFrontWallSegment(winXMin, winXMax, winYMax, roomH);

  // Wooden window casing, center mullion, stone sill, side curtains & open green Friulian scuri shutters
  const sillMat = new THREE.MeshStandardMaterial({ color: '#cfc9bc', roughness: 0.78 });
  const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.16, 0.06, wallThick + 0.12), sillMat);
  sill.position.set(winMidX, winYMin + 0.02, roomZMin - wallThick * 0.5 + 0.02);
  sill.receiveShadow = true;
  scene.add(addFocusMesh(sill));

  const frameZ = roomZMin - 0.12;
  const frameBars = [
    [winMidX, winYMax - 0.03, winW, 0.06, 0.08],
    [winMidX, winYMin + 0.06, winW, 0.06, 0.08],
    [winXMin + 0.03, winMidY, 0.06, winH, 0.08],
    [winXMax - 0.03, winMidY, 0.06, winH, 0.08],
    [winMidX, winMidY, 0.055, winH, 0.075],
    [winMidX, winMidY + 0.22, winW - 0.08, 0.032, 0.04],
  ];
  for (const [bx, by, bw, bh, bd] of frameBars) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), woodTrimMat);
    bar.position.set(bx, by, frameZ);
    bar.castShadow = true;
    scene.add(addFocusMesh(bar));
  }

  // Curtain rod & pleated cream side drapes framing the 2nd-floor window
  const curtainRod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, winW + 0.48, 10), woodTrimMat);
  curtainRod.rotation.z = Math.PI * 0.5;
  curtainRod.position.set(winMidX, winYMax + 0.12, roomZMin + 0.08);
  const leftDrape = new THREE.Mesh(new THREE.BoxGeometry(0.22, winH + 0.36, 0.07), curtainMat);
  leftDrape.position.set(winXMin - 0.06, winMidY - 0.04, roomZMin + 0.07);
  const rightDrape = new THREE.Mesh(new THREE.BoxGeometry(0.22, winH + 0.36, 0.07), curtainMat);
  rightDrape.position.set(winXMax + 0.06, winMidY - 0.04, roomZMin + 0.07);
  scene.add(curtainRod, leftDrape, rightDrape);

  const winGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(winW - 0.08, winH - 0.08),
    new THREE.MeshPhysicalMaterial({
      color: '#dce8f6',
      transparent: true,
      opacity: 0.07,
      roughness: 0.06,
      metalness: 0.05,
      depthWrite: false,
    })
  );
  winGlass.position.set(winMidX, winMidY, frameZ);
  winGlass.raycast = NO_RAYCAST;
  scene.add(winGlass);

  const shutterGeo = new THREE.BoxGeometry(winW * 0.46, winH - 0.04, 0.045);
  const leftShutter = new THREE.Mesh(shutterGeo, shutterGreenMat);
  leftShutter.position.set(winXMin - 0.22, winMidY, roomZMin - wallThick - 0.14);
  leftShutter.rotation.y = 0.48;
  const rightShutter = new THREE.Mesh(shutterGeo, shutterGreenMat);
  rightShutter.position.set(winXMax + 0.22, winMidY, roomZMin - wallThick - 0.14);
  rightShutter.rotation.y = -0.48;
  scene.add(addFocusMesh(leftShutter), addFocusMesh(rightShutter));

  // Cast-iron Italian termosifone radiator beneath window
  const radMat = new THREE.MeshStandardMaterial({ color: '#dddad2', roughness: 0.48, metalness: 0.2 });
  const radFinGeo = new THREE.BoxGeometry(0.042, 0.56, 0.11);
  const radGroup = new THREE.Group();
  for (let i = 0; i < 11; i += 1) {
    const fin = new THREE.Mesh(radFinGeo, radMat);
    fin.position.set(winMidX - 0.40 + i * 0.08, 0.42, roomZMin + 0.09);
    radGroup.add(fin);
  }
  scene.add(addFocusMesh(radGroup));

  // -------------------------------------------------------------------------
  // 2. Study Furniture: Bookshelf with MOOD II Big Box + 1994 Wall Calendar
  // -------------------------------------------------------------------------
  const shelfGroup = new THREE.Group();
  const shelfMat = new THREE.MeshStandardMaterial({ color: '#6f4c30', roughness: 0.70 });
  const shW = 1.08;
  const shH = 1.88;
  const shD = 0.32;
  const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(shW, shH, 0.02), shelfMat);
  shelfBack.position.set(0, shH * 0.5, -shD * 0.5 + 0.01);
  shelfGroup.add(shelfBack);
  for (const sx of [-shW * 0.5 + 0.018, shW * 0.5 - 0.018]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.036, shH, shD), shelfMat);
    side.position.set(sx, shH * 0.5, 0);
    shelfGroup.add(side);
  }
  const shelfLevels = [0.06, 0.46, 0.86, 1.26, 1.66, shH - 0.018];
  const plankGeo = new THREE.BoxGeometry(shW - 0.04, 0.028, shD);
  for (const sy of shelfLevels) {
    const plank = new THREE.Mesh(plankGeo, shelfMat);
    plank.position.set(0, sy, 0);
    shelfGroup.add(plank);
  }
  // Shared book materials (8 pooled colors instead of ~40 duplicate materials)
  const bookMats = ['#8a2c24', '#294978', '#2f6845', '#b8822e', '#5a3a6b', '#c6b89a', '#2e5d6b', '#a8442a'].map(
    (col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.82 })
  );
  const unitBookGeo = new THREE.BoxGeometry(1, 1, 1);
  for (let row = 1; row <= 3; row += 1) {
    const baseY = shelfLevels[row] + 0.014;
    let bx = -shW * 0.5 + 0.06;
    let idx = row * 7;
    while (bx < shW * 0.5 - 0.14) {
      if (row === 2 && bx > 0.12) break;
      const bw = 0.026 + (idx % 3) * 0.011;
      const bh = 0.21 + (idx % 4) * 0.028;
      const bk = new THREE.Mesh(unitBookGeo, bookMats[idx % bookMats.length]);
      bk.scale.set(bw, bh, 0.21);
      bk.position.set(bx + bw * 0.5, baseY + bh * 0.5, 0.02);
      shelfGroup.add(bk);
      bx += bw + 0.008;
      idx += 1;
    }
  }
  const boxFrontMat = new THREE.MeshStandardMaterial({ map: createMood2BoxTexture(), roughness: 0.45 });
  const boxSideMat = new THREE.MeshStandardMaterial({ color: '#0f2b36', roughness: 0.65 });
  const mood2Box = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.25, 0.055),
    [boxSideMat, boxSideMat, boxSideMat, boxSideMat, boxFrontMat, boxSideMat]
  );
  mood2Box.position.set(0.28, shelfLevels[2] + 0.014 + 0.125, 0.03);
  mood2Box.rotation.y = -0.14;
  shelfGroup.add(mood2Box);

  shelfGroup.position.set(0.95, 0, roomZMin + 0.20);
  scene.add(addFocusMesh(shelfGroup));

  // 1994 Italian wall calendar on right wall (~1.95 m distance)
  const calMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.48),
    new THREE.MeshStandardMaterial({ map: createCalendar1994Texture(), roughness: 0.84 })
  );
  calMesh.position.set(roomW * 0.5 - 0.012, 1.48, -1.25);
  calMesh.rotation.y = -Math.PI * 0.5;
  scene.add(addFocusMesh(calMesh));

  // -------------------------------------------------------------------------
  // 3. Study Desk (y = 0.74 m), Swivel Chair, 486 PC, Keyboard/Mouse, Cables, Lamp
  // -------------------------------------------------------------------------
  const deskTopY = 0.74;
  const deskCenterZ = -0.22;
  const deskW = 1.44;
  const deskD = 0.76;

  const deskGroup = new THREE.Group();
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(deskW, 0.036, deskD), deskWoodMat);
  deskTop.position.set(0, deskTopY - 0.018, deskCenterZ);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  deskGroup.add(deskTop);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.04, deskTopY - 0.036, deskD - 0.06), deskWoodMat);
  leftLeg.position.set(-deskW * 0.5 + 0.05, (deskTopY - 0.036) * 0.5, deskCenterZ);
  const drawerCab = new THREE.Mesh(new THREE.BoxGeometry(0.40, deskTopY - 0.036, deskD - 0.08), deskWoodMat);
  drawerCab.position.set(deskW * 0.5 - 0.22, (deskTopY - 0.036) * 0.5, deskCenterZ);
  const modesty = new THREE.Mesh(new THREE.BoxGeometry(deskW - 0.14, 0.36, 0.024), deskWoodMat);
  modesty.position.set(0, deskTopY - 0.21, deskCenterZ - deskD * 0.5 + 0.06);
  deskGroup.add(leftLeg, drawerCab, modesty);

  // Brass/dark drawer pulls on right pedestal
  const handleMat = new THREE.MeshStandardMaterial({ color: '#3b3730', roughness: 0.42, metalness: 0.65 });
  for (let d = 0; d < 3; d += 1) {
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.014, 0.018), handleMat);
    pull.position.set(deskW * 0.5 - 0.22, 0.22 + d * 0.20, deskCenterZ + (deskD - 0.08) * 0.5 + 0.01);
    deskGroup.add(pull);
  }
  scene.add(addFocusMesh(deskGroup));

  // Subtle 1990s fabric swivel chair seat/armrests visible when glancing down
  const chairMat = new THREE.MeshStandardMaterial({ color: '#2b3e58', roughness: 0.86 });
  const chairGroup = new THREE.Group();
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.44), chairMat);
  chairSeat.position.set(0, 0.47, 0.36);
  for (const ax of [-0.26, 0.26]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.30), darkBezelMat);
    arm.position.set(ax, 0.64, 0.34);
    chairGroup.add(arm);
  }
  chairGroup.add(chairSeat);
  scene.add(chairGroup);

  // 486DX2-66 Beige Mini-Tower PC right of CRT
  const pcGroup = new THREE.Group();
  const pcW = 0.19;
  const pcH = 0.38;
  const pcD = 0.38;
  const pcFrontMat = new THREE.MeshStandardMaterial({ map: createPcFrontTexture(), roughness: 0.55 });
  const pcBody = new THREE.Mesh(
    new THREE.BoxGeometry(pcW, pcH, pcD),
    [beigePlasticMat, beigePlasticMat, beigePlasticMat, beigePlasticMat, pcFrontMat, beigeTrimMat]
  );
  pcBody.position.y = pcH * 0.5;
  pcBody.castShadow = true;
  pcBody.receiveShadow = true;
  pcGroup.add(pcBody);

  const turboTex = createTurboLedTexture();
  const turboMat = new THREE.MeshStandardMaterial({
    map: turboTex,
    emissive: new THREE.Color('#42ff5f'),
    emissiveMap: turboTex,
    emissiveIntensity: 2.2,
    roughness: 0.25,
  });
  const turboMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.046, 0.025), turboMat);
  turboMesh.position.set(-0.044, pcH * 0.50, pcD * 0.5 + 0.002);
  pcGroup.add(turboMesh);

  const hddLedMat = new THREE.MeshStandardMaterial({
    color: '#ff7b1c',
    emissive: new THREE.Color('#ff6a10'),
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });
  const hddLed = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.005, 0.004), hddLedMat);
  hddLed.position.set(0.008, pcH * 0.515, pcD * 0.5 + 0.002);
  pcGroup.add(hddLed);

  pcGroup.position.set(0.49, deskTopY, -0.34);
  pcGroup.rotation.y = -0.16;
  scene.add(addFocusMesh(pcGroup));

  // 1994 translucent smoked-acrylic 3.5" floppy storage flip-box (far-left desk prop)
  const diskBoxGroup = new THREE.Group();
  const diskBase = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.062, 0.175), beigeTrimMat);
  diskBase.position.y = 0.031;
  diskBase.castShadow = true;
  const diskLid = new THREE.Mesh(
    new THREE.BoxGeometry(0.117, 0.056, 0.177),
    new THREE.MeshPhysicalMaterial({
      color: '#463f38',
      transparent: true,
      opacity: 0.42,
      roughness: 0.18,
      depthWrite: false,
    })
  );
  diskLid.position.y = 0.088;
  const tabCols = ['#1e4280', '#9e2620', '#2a6c44', '#d8a828', '#22262e'];
  for (let i = 0; i < 5; i += 1) {
    const tab = new THREE.Mesh(
      new THREE.BoxGeometry(0.094, 0.085, 0.005),
      new THREE.MeshStandardMaterial({ color: tabCols[i], roughness: 0.55 })
    );
    tab.position.set(0, 0.056, -0.056 + i * 0.026);
    diskBoxGroup.add(tab);
  }
  diskBoxGroup.add(diskBase, diskLid);
  diskBoxGroup.position.set(-0.54, deskTopY, 0.02);
  diskBoxGroup.rotation.y = 0.18;
  scene.add(addFocusMesh(diskBoxGroup));

  // Hollow ceramic espresso mug left-front of desk (visible dark espresso inside rim, zero solid-cap lid)
  const mugMat = new THREE.MeshStandardMaterial({ color: '#e6dfd2', roughness: 0.34, side: THREE.DoubleSide });
  const mugGroup = new THREE.Group();
  const mugOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.031, 0.072, 18, 1, true), mugMat);
  mugOuter.position.y = 0.036;
  mugOuter.castShadow = true;
  const mugBottom = new THREE.Mesh(new THREE.CircleGeometry(0.031, 16), mugMat);
  mugBottom.rotation.x = -Math.PI * 0.5;
  mugBottom.position.y = 0.002;
  const mugRim = new THREE.Mesh(new THREE.TorusGeometry(0.0335, 0.0026, 8, 18), mugMat);
  mugRim.rotation.x = Math.PI * 0.5;
  mugRim.position.y = 0.072;
  const coffee = new THREE.Mesh(
    new THREE.CircleGeometry(0.0315, 16),
    new THREE.MeshStandardMaterial({ color: '#24130a', roughness: 0.22 })
  );
  coffee.rotation.x = -Math.PI * 0.5;
  coffee.position.y = 0.058;
  const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 8, 12, Math.PI), mugMat);
  mugHandle.rotation.z = -Math.PI * 0.5;
  mugHandle.position.set(0.034, 0.038, 0);
  mugGroup.add(mugOuter, mugBottom, mugRim, coffee, mugHandle);
  mugGroup.position.set(-0.40, deskTopY, 0.06);
  scene.add(addFocusMesh(mugGroup));

  // Mechanical beige AT keyboard + 2-button ball mouse on cloth pad + clean non-clipping cables
  const kbMat = new THREE.MeshStandardMaterial({ map: createKeyboardTexture(), roughness: 0.62 });
  const keyboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.026, 0.165),
    [beigeTrimMat, beigeTrimMat, kbMat, beigeTrimMat, beigePlasticMat, beigePlasticMat]
  );
  keyboard.position.set(-0.06, deskTopY + 0.015, -0.05);
  keyboard.rotation.x = 0.085;
  keyboard.castShadow = true;
  keyboard.receiveShadow = true;
  scene.add(addFocusMesh(keyboard));

  // Keyboard cord runs strictly through the open 7 cm gap (x ~ 0.185) between CRT pedestal and right speaker, tucking behind 486 PC rear
  const kbCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.09, deskTopY + 0.014, -0.13),
    new THREE.Vector3(0.175, deskTopY + 0.005, -0.21),
    new THREE.Vector3(0.185, deskTopY + 0.005, -0.36),
    new THREE.Vector3(0.24, deskTopY + 0.005, -0.50),
    new THREE.Vector3(0.42, deskTopY + 0.006, -0.56),
  ]);
  const kbCable = new THREE.Mesh(new THREE.TubeGeometry(kbCurve, 22, 0.0036, 6, false), cableMat);
  // Mouse cord exits dead-center from mouse front face and routes cleanly through the channel between right speaker & 486 PC chassis
  const mouseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.37, deskTopY + 0.013, -0.078),
    new THREE.Vector3(0.37, deskTopY + 0.008, -0.108),
    new THREE.Vector3(0.352, deskTopY + 0.005, -0.165),
    new THREE.Vector3(0.335, deskTopY + 0.005, -0.27),
    new THREE.Vector3(0.352, deskTopY + 0.005, -0.43),
    new THREE.Vector3(0.45, deskTopY + 0.006, -0.56),
  ]);
  const mouseCable = new THREE.Mesh(new THREE.TubeGeometry(mouseCurve, 26, 0.0028, 6, false), cableMat);
  scene.add(kbCable, mouseCable);

  const padMat = new THREE.MeshStandardMaterial({ color: '#1b3158', roughness: 0.92 });
  const mousePad = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.004, 0.21), padMat);
  mousePad.position.set(0.37, deskTopY + 0.002, -0.04);
  mousePad.receiveShadow = true;
  scene.add(addFocusMesh(mousePad));

  const mouseBody = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.026, 0.104), beigePlasticMat);
  mouseBody.position.set(0.37, deskTopY + 0.017, -0.03);
  mouseBody.castShadow = true;
  const mouseSeam = new THREE.Mesh(new THREE.BoxGeometry(0.060, 0.0025, 0.0035), darkBezelMat);
  mouseSeam.position.set(0.37, deskTopY + 0.030, -0.050);
  const mouseSplit = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.0025, 0.032), darkBezelMat);
  mouseSplit.position.set(0.37, deskTopY + 0.030, -0.066);
  scene.add(addFocusMesh(mouseBody), mouseSeam, mouseSplit);

  // Beige 1994 stereo multimedia speakers flanking CRT
  const grilleMat = new THREE.MeshStandardMaterial({ color: '#383a3e', roughness: 0.86 });
  for (const sx of [-0.27, 0.255]) {
    const spk = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.175, 0.105), beigePlasticMat);
    box.position.y = 0.088;
    box.castShadow = true;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.125, 0.008), grilleMat);
    grille.position.set(0, 0.098, 0.053);
    spk.add(box, grille);
    if (sx > 0) {
      const spkLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.007, 0.005, 0.004),
        new THREE.MeshBasicMaterial({ color: '#4cff6a' })
      );
      spkLed.position.set(0.022, 0.024, 0.054);
      spk.add(spkLed);
    }
    spk.position.set(sx, deskTopY, -0.31);
    spk.rotation.y = sx < 0 ? 0.16 : -0.16;
    scene.add(addFocusMesh(spk));
  }

  // Gooseneck retro desk lamp (left side, L toggle) — socket child of shadeGroup for exact alignment; warm 40 W tungsten pool (zero clipped white blowout)
  const lampGroup = new THREE.Group();
  const lampGreenMat = new THREE.MeshStandardMaterial({ color: '#1f4935', roughness: 0.36, metalness: 0.35 });
  const lampInnerMat = new THREE.MeshStandardMaterial({
    color: '#fff4dc',
    emissive: new THREE.Color('#ffd38a'),
    emissiveIntensity: 1.8,
    roughness: 0.45,
    side: THREE.BackSide,
  });
  const lampChromeMat = new THREE.MeshStandardMaterial({ color: '#b4bcc4', roughness: 0.28, metalness: 0.78 });
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.026, 20), lampGreenMat);
  lampBase.position.y = 0.013;
  lampBase.castShadow = true;
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.024, 0.0),
    new THREE.Vector3(-0.02, 0.22, -0.02),
    new THREE.Vector3(0.03, 0.39, 0.02),
    new THREE.Vector3(0.140, 0.422, 0.074),
  ]);
  const lampNeck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 18, 0.009, 10, false), lampChromeMat);

  const shadeGroup = new THREE.Group();
  shadeGroup.position.set(0.165, 0.355, 0.085);
  shadeGroup.rotation.set(0.14, 0, -0.34);
  const lampSocket = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.034, 14), lampGreenMat);
  lampSocket.position.set(0, 0.072, 0);
  const lampShadeOuter = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.135, 22, 1, true), lampGreenMat);
  const lampShadeInner = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.132, 22, 1, true), lampInnerMat);
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff8e6',
    emissive: new THREE.Color('#ffd890'),
    emissiveIntensity: 3.2,
    roughness: 0.2,
  });
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 10), lampBulbMat);
  lampBulb.position.set(0, -0.028, 0);
  shadeGroup.add(lampSocket, lampShadeOuter, lampShadeInner, lampBulb);

  lampGroup.add(lampBase, lampNeck, shadeGroup);
  lampGroup.position.set(-0.52, deskTopY, -0.28);
  scene.add(addFocusMesh(lampGroup));

  // Physically balanced 40 W desk-lamp SpotLight placed inside shade opening aimed directly below shade onto desk & left keys
  const deskLampLight = new THREE.SpotLight('#ffd69a', 1.45, 3.2, Math.PI * 0.42, 0.72, 1.5);
  deskLampLight.position.set(-0.34, deskTopY + 0.32, -0.19);
  deskLampLight.target.position.set(-0.26, deskTopY, -0.08);
  deskLampLight.castShadow = true;
  deskLampLight.shadow.mapSize.set(512, 512);
  deskLampLight.shadow.bias = -0.0008;
  deskLampLight.shadow.normalBias = 0.015;
  scene.add(deskLampLight, deskLampLight.target);

  // Subtle reflected warm wood bounce centered directly inside the desk light pool
  const deskLampBounce = new THREE.PointLight('#ffca88', 0.22, 2.8, 2.0);
  deskLampBounce.position.set(-0.24, deskTopY + 0.07, -0.08);
  scene.add(deskLampBounce);

  // -------------------------------------------------------------------------
  // 4. STAR ASSET: Authentic 15" 1994 Curved CRT Monitor (Eye-to-Glass = 0.65 m)
  // -------------------------------------------------------------------------
  const crtController = createCrtScreenController();
  const crtTexture = new THREE.CanvasTexture(crtController.canvas);
  crtTexture.colorSpace = THREE.SRGBColorSpace;
  crtTexture.minFilter = THREE.LinearFilter;
  crtTexture.magFilter = THREE.LinearFilter;
  crtTexture.anisotropy = 8;

  const crtGroup = new THREE.Group();
  const crtScreenW = 0.292;
  const crtScreenH = 0.219;
  const crtCenterY = 0.295; // seated firmly on swivel pedestal (zero air gap!)

  // Solid tilt-and-swivel pedestal base + collar + cradle tucked strictly under midHousing (z <= -0.045, clears chin & dials)
  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.146, 0.024, 24), beigeTrimMat);
  pedBase.position.set(0, 0.012, -0.09);
  pedBase.castShadow = true;
  const pedNeck = new THREE.Mesh(
    new THREE.SphereGeometry(0.088, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    beigeTrimMat
  );
  pedNeck.position.set(0, 0.022, -0.09);
  const pedCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.080, 0.062, 20), beigeTrimMat);
  pedCollar.position.set(0, 0.114, -0.10);
  const pedCradle = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.022, 0.12), beigeTrimMat);
  pedCradle.position.set(0, 0.136, -0.115);
  crtGroup.add(pedBase, pedNeck, pedCollar, pedCradle);

  const crtHead = new THREE.Group();
  crtHead.position.set(0, crtCenterY, 0);
  crtHead.rotation.x = 0.055;

  const frameOuterW = 0.376;
  const frameOuterH = 0.322;
  const bezelSideW = (frameOuterW - crtScreenW) * 0.5;
  const bezelTopH = 0.042;
  const bezelBotH = frameOuterH - crtScreenH - bezelTopH;
  const screenShiftY = (bezelBotH - bezelTopH) * 0.5;

  const frameDepth = 0.072;
  const crtChinMat = new THREE.MeshStandardMaterial({ map: createCrtChinTexture(), roughness: 0.52, metalness: 0.04 });
  const topBezel = new THREE.Mesh(new THREE.BoxGeometry(frameOuterW, bezelTopH, frameDepth), beigePlasticMat);
  topBezel.position.set(0, screenShiftY + crtScreenH * 0.5 + bezelTopH * 0.5, -0.016);
  const botBezel = new THREE.Mesh(
    new THREE.BoxGeometry(frameOuterW, bezelBotH, frameDepth),
    [beigePlasticMat, beigePlasticMat, beigePlasticMat, beigePlasticMat, crtChinMat, beigePlasticMat]
  );
  botBezel.position.set(0, screenShiftY - crtScreenH * 0.5 - bezelBotH * 0.5, -0.016);
  const leftBezel = new THREE.Mesh(new THREE.BoxGeometry(bezelSideW, crtScreenH, frameDepth), beigePlasticMat);
  leftBezel.position.set(-(crtScreenW * 0.5 + bezelSideW * 0.5), screenShiftY, -0.016);
  const rightBezel = new THREE.Mesh(new THREE.BoxGeometry(bezelSideW, crtScreenH, frameDepth), beigePlasticMat);
  rightBezel.position.set(crtScreenW * 0.5 + bezelSideW * 0.5, screenShiftY, -0.016);
  for (const b of [topBezel, botBezel, leftBezel, rightBezel]) {
    b.castShadow = true;
    b.receiveShadow = true;
    crtHead.add(b);
  }

  const innerLip = new THREE.Mesh(new THREE.BoxGeometry(crtScreenW + 0.022, crtScreenH + 0.022, 0.036), darkBezelMat);
  innerLip.position.set(0, screenShiftY, -0.024);
  crtHead.add(innerLip);

  const midHousing = new THREE.Mesh(new THREE.BoxGeometry(0.354, 0.298, 0.145), beigePlasticMat);
  midHousing.position.set(0, 0, -0.122);
  midHousing.castShadow = true;
  const rearTubeBox = new THREE.Mesh(new THREE.BoxGeometry(0.242, 0.210, 0.145), beigeTrimMat);
  rearTubeBox.position.set(0, -0.008, -0.258);
  rearTubeBox.castShadow = true;
  crtHead.add(midHousing, rearTubeBox);

  const ventGeo = new THREE.BoxGeometry(0.24, 0.004, 0.008);
  for (let i = 0; i < 6; i += 1) {
    const vent = new THREE.Mesh(ventGeo, darkBezelMat);
    vent.position.set(0, 0.150, -0.08 - i * 0.016);
    crtHead.add(vent);
  }

  // Front-bottom hardware details aligned with printed chin strip icons
  const chinY = screenShiftY - crtScreenH * 0.5 - bezelBotH * 0.5;
  const powerBtn = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.014, 0.012), beigeTrimMat);
  powerBtn.position.set(0.145, chinY - 0.006, 0.022);
  const crtLedMat = new THREE.MeshStandardMaterial({
    color: '#4cff6a',
    emissive: new THREE.Color('#3eff5e'),
    emissiveIntensity: 3.0,
    roughness: 0.2,
  });
  const crtPowerLed = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.005, 0.005), crtLedMat);
  crtPowerLed.position.set(0.118, chinY - 0.006, 0.022);

  const dialGeo = new THREE.CylinderGeometry(0.0075, 0.0075, 0.008, 12);
  for (let i = 0; i < 3; i += 1) {
    const dial = new THREE.Mesh(dialGeo, darkBezelMat);
    dial.rotation.x = Math.PI * 0.5;
    dial.position.set(0.040 + i * 0.022, chinY - 0.006, 0.021);
    crtHead.add(dial);
  }
  crtHead.add(powerBtn, crtPowerLed);

  // Curved phosphor display surface (matte emissive behind glass — zero artificial specular dot)
  const crtScreenGeo = createCurvedCrtGeometry(crtScreenW, crtScreenH, 0.017);
  const crtScreenMat = new THREE.MeshStandardMaterial({
    color: '#06080b',
    map: crtTexture,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: crtTexture,
    emissiveIntensity: 1.34,
    roughness: 0.92,
    metalness: 0.0,
  });
  const crtScreenMesh = new THREE.Mesh(crtScreenGeo, crtScreenMat);
  crtScreenMesh.position.set(0, screenShiftY, -0.002);
  crtHead.add(crtScreenMesh);

  // Subtle curved outer glass shell catching soft ambient window sheen without point-light hotspot
  const crtGlassGeo = createCurvedCrtGeometry(crtScreenW + 0.004, crtScreenH + 0.004, 0.0185);
  const crtGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#d8e4ec',
    transparent: true,
    opacity: 0.07,
    roughness: 0.16,
    metalness: 0.02,
    clearcoat: 0.45,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.9,
    depthWrite: false,
  });
  const crtGlassMesh = new THREE.Mesh(crtGlassGeo, crtGlassMat);
  crtGlassMesh.position.set(0, screenShiftY, 0.0005);
  crtGlassMesh.raycast = NO_RAYCAST;
  crtHead.add(crtGlassMesh);

  crtGroup.add(crtHead);
  crtGroup.position.set(0.0, deskTopY, -0.325);
  scene.add(addFocusMesh(crtGroup));

  // Forward-aimed SpotLight casts dynamic CRT phosphor spill onto keyboard/floppy/desk WITHOUT reflecting back on the CRT glass!
  const crtSpillLight = new THREE.SpotLight('#58c8cc', 0.45, 2.2, Math.PI * 0.48, 0.85, 1.6);
  crtSpillLight.position.set(0.0, deskTopY + crtCenterY - 0.02, -0.28);
  crtSpillLight.target.position.set(0.0, deskTopY, 0.08);
  scene.add(crtSpillLight, crtSpillLight.target);

  // -------------------------------------------------------------------------
  // 5. Hero Pickable (G): 3.5" 1.44 MB Floppy Disk with 3D Brushed-Metal Shutter
  // -------------------------------------------------------------------------
  const floppyGroup = new THREE.Group();
  const floppyEdgeMat = new THREE.MeshStandardMaterial({ color: '#173468', roughness: 0.55 });
  const floppyFrontMat = new THREE.MeshStandardMaterial({ map: createFloppyFrontTexture(), roughness: 0.48 });
  const floppyBackMat = new THREE.MeshStandardMaterial({ map: createFloppyBackTexture(), roughness: 0.52 });
  const floppyBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.090, 0.0034, 0.094),
    [floppyEdgeMat, floppyEdgeMat, floppyFrontMat, floppyBackMat, floppyEdgeMat, floppyEdgeMat]
  );
  floppyBody.castShadow = true;
  floppyBody.receiveShadow = true;

  // Raised 3D brushed-aluminum sliding shutter cap wrapping the top edge
  const shutterMat = new THREE.MeshStandardMaterial({
    map: createFloppyShutterTexture(),
    roughness: 0.28,
    metalness: 0.72,
  });
  const shutterCap = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.0042, 0.031), shutterMat);
  shutterCap.position.set(-0.004, 0.0, -0.0315);
  shutterCap.castShadow = true;
  floppyGroup.add(floppyBody, shutterCap);

  // Resting cleanly in open desk space in front-right of keyboard & clear of mousepad
  const floppyRestPos = new THREE.Vector3(0.215, deskTopY + 0.0024, 0.105);
  floppyGroup.position.copy(floppyRestPos);
  floppyGroup.rotation.y = -0.14;
  floppyGroup.updateMatrixWorld(true);
  scene.add(addFocusMesh(floppyGroup));

  const pickables = [
    {
      id: 'floppy_mood2',
      mesh: floppyGroup,
      restPosition: floppyRestPos.clone(),
      restQuaternion: floppyGroup.quaternion.clone(),
      occluderRadius: 0.048,
      halfDepth: 0.026,
      defaultHoldZ: 0.24,
    },
  ];

  // -------------------------------------------------------------------------
  // 6. Frustum-Culled 2nd-Floor San Daniele del Friuli Exterior Vista
  //    Strictly models what is visible through the 2nd-floor window (no occluded street/360-deg waste!)
  // -------------------------------------------------------------------------
  const STREET_Y = -7.2;
  const exteriorGroup = new THREE.Group();
  const roofMat = new THREE.MeshStandardMaterial({ map: createTerracottaRoofTexture(), roughness: 0.84 });
  const chimneyMat = new THREE.MeshStandardMaterial({ color: '#b89f86', roughness: 0.90 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#24272c', roughness: 0.65, metalness: 0.55 });

  // Reuse 3 shared Friulian palazzo façade textures + 2 window-only night emissive maps from downtown_assets.js
  const palazzoPalette = [
    { base: '#d8b489', shutter: '#2b4a36' },
    { base: '#cfa079', shutter: '#2f4e3c' },
    { base: '#e2cfb1', shutter: '#355440' },
  ];
  const emissiveMaps = [1, 2].map((seed) => createPalazzoUpperEmissiveTexture(seed));
  const palazzoMats = palazzoPalette.map((pal, i) => {
    const tex = createPalazzoUpperTexture(pal.base, pal.shutter);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1.5, 1.5);
    const emap = emissiveMaps[i % emissiveMaps.length];
    return {
      wallMat: new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.88,
        emissive: new THREE.Color('#ffbd6e'),
        emissiveMap: emap,
        emissiveIntensity: 0.0,
      }),
      gableMat: new THREE.MeshStandardMaterial({ color: pal.base, roughness: 0.90, side: THREE.DoubleSide }),
    };
  });

  // 4 hilltop palazzi strictly positioned inside the 2nd-floor window frustum (zero unseen rear/side buildings)
  const townSpecs = [
    { x: -7.4, z: -15.0, w: 6.4, h: 8.6, d: 6.2, matIdx: 0, rotY: 0.06 },
    { x: -1.1, z: -16.2, w: 5.8, h: 7.5, d: 6.0, matIdx: 1, rotY: -0.04 },
    { x: -11.8, z: -25.5, w: 7.0, h: 8.1, d: 6.6, matIdx: 2, rotY: 0.12 },
    { x: -3.2, z: -27.2, w: 6.8, h: 7.8, d: 6.4, matIdx: 0, rotY: -0.03 },
  ];
  for (const spec of townSpecs) {
    const pair = palazzoMats[spec.matIdx];
    const pal = buildHistoricPalazzo({
      width: spec.w,
      height: spec.h,
      depth: spec.d,
      wallMat: pair.wallMat,
      gableMat: pair.gableMat,
      roofMat,
      chimneyMat,
      ironMat,
    });
    pal.position.set(spec.x, STREET_Y, spec.z);
    pal.rotation.y = spec.rotY;
    exteriorGroup.add(pal);
  }

  // 3 hilltop cypresses framing the terracotta roofs & Campanile
  const foliageMat = new THREE.MeshStandardMaterial({ color: '#335334', roughness: 0.90 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4d3929', roughness: 0.92 });
  const cypressGeo = new THREE.ConeGeometry(0.85, 4.8, 8);
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.4, 7);
  for (const [tx, tz, sc] of [
    [-10.6, -19.0, 1.15],
    [-4.6, -20.5, 0.95],
    [-13.4, -31.5, 1.25],
  ]) {
    const tree = new THREE.Group();
    const tr = new THREE.Mesh(trunkGeo, trunkMat);
    tr.position.y = 0.7;
    const crown = new THREE.Mesh(cypressGeo, foliageMat);
    crown.position.y = 3.5;
    tree.add(tr, crown);
    tree.scale.setScalar(sc);
    tree.position.set(tx, STREET_Y, tz);
    exteriorGroup.add(tree);
  }

  // Iconic San Daniele hilltop stone Campanile (natural unlit stone clock face — never glows at night)
  const campanileGroup = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#cfc5b4', roughness: 0.88 });
  const darkArchMat = new THREE.MeshStandardMaterial({ color: '#242321', roughness: 0.92 });
  const campShaft = new THREE.Mesh(new THREE.BoxGeometry(3.8, 15.8, 3.8), stoneMat);
  campShaft.position.y = 7.9;
  const campCornice = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.55, 4.3), stoneMat);
  campCornice.position.y = 15.8;
  const campBelfry = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.4, 3.4), stoneMat);
  campBelfry.position.y = 17.6;
  for (const ax of [-0.65, 0.65]) {
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.85, 3.52), darkArchMat);
    arch.position.set(ax, 17.5, 0);
    campanileGroup.add(arch);
  }
  const clockTex = createCampanileClockTexture();
  const campClockMat = new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.78 });
  const campClock = new THREE.Mesh(new THREE.CircleGeometry(0.95, 20), campClockMat);
  campClock.position.set(0, 13.6, 1.94);
  const campSpire = new THREE.Mesh(new THREE.ConeGeometry(2.3, 5.2, 4), roofMat);
  campSpire.rotation.y = Math.PI * 0.25;
  campSpire.position.y = 21.8;
  campanileGroup.add(campShaft, campCornice, campBelfry, campClock, campSpire);
  campanileGroup.position.set(-7.2, STREET_Y, -31.5);
  exteriorGroup.add(campanileGroup);

  // 2 distant hilltop terrace streetlamps actually inside the 2nd-floor window sightline at Dusk/Night
  const haloTex = createGlowHaloTexture();
  const streetLampBulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffbe66').multiplyScalar(2.8) });
  const streetLampHaloMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    color: new THREE.Color('#ffaa46'),
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const streetLampNodes = [];
  for (const [lx, ly, lz] of [
    [-8.8, 0.65, -21.0],
    [-4.5, 0.55, -22.8],
  ]) {
    const lampHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), streetLampBulbMat);
    lampHead.position.set(lx, ly, lz);
    lampHead.visible = false;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), streetLampHaloMat);
    halo.position.set(lx, ly, lz + 0.12);
    halo.visible = false;
    halo.raycast = NO_RAYCAST;
    exteriorGroup.add(lampHead, halo);
    streetLampNodes.push(lampHead, halo);
  }
  scene.add(addFocusMesh(exteriorGroup));

  // Window-frustum-only (~120 deg) HDR Sky Arc + Reused Prealps Mountain Arc (zero 360-deg unseen geometry!)
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 256;
  skyCanvas.height = 192;
  const skyCtx = skyCanvas.getContext('2d');
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  const skyArc = new THREE.Mesh(
    new THREE.CylinderGeometry(132, 132, 128, 20, 1, true, Math.PI * 0.68, Math.PI * 0.64),
    skyMat
  );
  skyArc.position.set(0, 18, 0);
  skyArc.raycast = NO_RAYCAST;
  scene.add(skyArc);

  const mountainCanvas = document.createElement('canvas');
  mountainCanvas.width = 512;
  mountainCanvas.height = 192;
  const mountainCtx = mountainCanvas.getContext('2d');
  const mountainTex = new THREE.CanvasTexture(mountainCanvas);
  mountainTex.colorSpace = THREE.SRGBColorSpace;
  const mountainMat = new THREE.MeshBasicMaterial({
    map: mountainTex,
    transparent: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mountainArc = new THREE.Mesh(
    new THREE.CylinderGeometry(118, 118, 44, 24, 1, true, Math.PI * 0.68, Math.PI * 0.64),
    mountainMat
  );
  mountainArc.position.set(0, 7.0, 0);
  mountainArc.raycast = NO_RAYCAST;
  scene.add(mountainArc);

  const sunDiscMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff5dc'), fog: false });
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(2.8, 16, 12), sunDiscMat);
  sunDisc.raycast = NO_RAYCAST;
  scene.add(sunDisc);

  // -------------------------------------------------------------------------
  // 7. Dynamic Lighting Rig (T Time of Day x L Desk Lamp)
  // -------------------------------------------------------------------------
  const hemiLight = new THREE.HemisphereLight('#c7ddf6', '#8c775c', 0.55);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#fff1d6', 2.8);
  sunLight.position.set(-28, 22, -26);
  sunLight.target.position.set(0, 0.8, -0.3);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 85;
  sunLight.shadow.camera.left = -6.0;
  sunLight.shadow.camera.right = 6.0;
  sunLight.shadow.camera.top = 6.0;
  sunLight.shadow.camera.bottom = -6.0;
  sunLight.shadow.bias = -0.0008;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight, sunLight.target);

  const windowLight = new THREE.DirectionalLight('#d4e8ff', 2.2);
  windowLight.position.set(-2.2, 2.2, -5.2);
  windowLight.target.position.set(0.2, 0.9, 0.2);
  scene.add(windowLight, windowLight.target);

  // -------------------------------------------------------------------------
  // 8. Poses, Bounds, Occlusion & CRT World-Click Interaction
  // -------------------------------------------------------------------------
  const seatPose = {
    position: new THREE.Vector3(0.0, 1.18, 0.34),
    yaw: 0.0,
    pitch: -0.20,
  };
  const standPose = {
    position: seatPose.position.clone(),
    yaw: 0.0,
    pitch: -0.20,
  };
  const deskPos = new THREE.Vector3(0.0, deskTopY, deskCenterZ);
  // Generous desk-chair lean bounds: allows leaning forward to ~21 cm from CRT glass (aphakic +17 D near focus!) or back to ~87 cm
  const seatPanBounds = { minX: -0.42, maxX: 0.42, minZ: -0.44, maxZ: 0.22 };
  const bounds = { minX: -1.65, maxX: 1.65, minZ: -2.85, maxZ: 1.45 };

  const playerShadow = createPlayerShadowCaster(scene);
  const floppyTiltQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI * 0.5, 0, 0));
  const eyeTracker = createEyeOcclusionTracker({
    focusTargets,
    pickables,
    surfaceBounds: {
      minX: -deskW * 0.5,
      maxX: deskW * 0.5,
      y: deskTopY,
      minZ: deskCenterZ - deskD * 0.5,
      maxZ: deskCenterZ + deskD * 0.5,
    },
    surfaceLiftOffset: 0.010,
    heldTiltFn: () => floppyTiltQuat,
    heldFocusMaxZ: 0.48,
    heldFocusMaxY: 0.10,
    defaultFocusDistM: CRT_EYE_DISTANCE_M,
    rayFar: 85.0,
  });

  function raycastCrtScreen(raycaster) {
    if (!raycaster) return null;
    const prevFar = raycaster.far;
    raycaster.far = 2.2;
    const hits = raycaster.intersectObject(crtScreenMesh, false);
    raycaster.far = prevFar;
    return hits.length > 0 ? hits[0] : null;
  }

  function getWorldClickCue(raycaster, state) {
    if (state?.holding || state?.settingsOpen || state?.eyesClosed) return null;
    const hit = raycastCrtScreen(raycaster);
    if (!hit?.uv) return null;
    // Keep central viewing zone unobstructed; show subtle [LMB] cue near left/right margins (click still works across full half)
    if (hit.uv.x > 0.26 && hit.uv.x < 0.74) return null;
    return getCrtClickDirection(hit.uv.x);
  }

  function onWorldClick(raycaster, state) {
    if (state?.holding || state?.settingsOpen || state?.eyesClosed) return false;
    const hit = raycastCrtScreen(raycaster);
    if (!hit?.uv) return false;
    const dir = getCrtClickDirection(hit.uv.x) === 'next' ? 1 : -1;
    crtController.cycleMode(dir);
    state.pendingAudioCue = dir > 0 ? 'crt_next' : 'crt_prev';
    return true;
  }

  let lastTod = null;
  let lastLightsOn = null;
  let activeLighting = computeComputerLighting('sunny', true);
  let hddPhase = 0;
  let ledTime = 0;
  const forward = new THREE.Vector3();
  const winDir = new THREE.Vector3(winMidX, winMidY - 1.18, roomZMin - 0.34).normalize();
  const crtDir = new THREE.Vector3(0, 1.075 - 1.18, -0.31 - 0.34).normalize();

  function applyLighting(tod, lightsOn) {
    activeLighting = computeComputerLighting(tod, lightsOn);
    paintSkyDomeCanvas(skyCtx, skyCanvas.width, skyCanvas.height, activeLighting);
    skyTex.needsUpdate = true;
    skyMat.color.setScalar(activeLighting.skyGain);

    paintMountainHorizonCanvas(
      mountainCtx,
      mountainCanvas.width,
      mountainCanvas.height,
      activeLighting.nearHillHex,
      activeLighting.farPeakHex,
      activeLighting.fogColor
    );
    mountainTex.needsUpdate = true;

    scene.background.set(activeLighting.skyMid);
    scene.fog.color.set(activeLighting.fogColor);
    scene.fog.near = activeLighting.fogNear;
    scene.fog.far = activeLighting.fogFar;

    hemiLight.color.set(activeLighting.hemiSky);
    hemiLight.groundColor.set(activeLighting.hemiGround);
    hemiLight.intensity = activeLighting.hemiInt;

    sunLight.color.set(activeLighting.sunColor);
    sunLight.intensity = activeLighting.sunInt;
    sunLight.position.set(...activeLighting.sunPos);
    sunDisc.visible = activeLighting.sunVisible;
    if (activeLighting.sunVisible) {
      sunDisc.position.set(
        activeLighting.sunPos[0] * 2.7,
        activeLighting.sunPos[1] * 2.7,
        activeLighting.sunPos[2] * 2.7
      );
      sunDiscMat.color.set(activeLighting.sunColor).multiplyScalar(activeLighting.tod === 'dusk' ? 4.2 : 5.5);
    }

    windowLight.color.set(activeLighting.winColor);
    windowLight.intensity = activeLighting.winInt;

    deskLampLight.intensity = activeLighting.lampInt * 0.42;
    deskLampBounce.intensity = activeLighting.lampOn ? 0.22 : 0.0;
    lampBulbMat.emissiveIntensity = activeLighting.lampEmissive * 0.72;
    lampInnerMat.emissiveIntensity = activeLighting.lampOn ? 1.4 : 0.0;

    const showLamps = activeLighting.streetlightsOn;
    for (const node of streetLampNodes) {
      node.visible = showLamps;
    }
    for (const pair of palazzoMats) {
      pair.wallMat.emissiveIntensity = activeLighting.neighborWindowEmissive;
    }

    if (scene.environment) {
      scene.environmentIntensity = activeLighting.tod === 'night' ? (activeLighting.lampOn ? 0.14 : 0.05) : 0.26;
    }
  }

  function updateScene(dt, state, camera) {
    if (!camera) return;
    const step = Math.min(Math.max(dt || 0, 0), 0.1);
    const tod = state.timeOfDay || 'sunny';
    const lightsOn = state.lightsOn !== false;

    if (tod !== lastTod || lightsOn !== lastLightsOn) {
      lastTod = tod;
      lastLightsOn = lightsOn;
      applyLighting(tod, lightsOn);
    }

    const crtUpdated = crtController.update(step, state, state.language || 'en');
    if (crtUpdated) {
      crtTexture.needsUpdate = true;
    }
    const mode = crtController.getMode();
    const baseEmissive = crtController.getEmissiveGain();
    crtScreenMat.emissiveIntensity = baseEmissive * activeLighting.crtEmissiveScale;

    const avg = crtController.getAverageColor();
    crtSpillLight.color.setRGB(avg.r, avg.g, avg.b);
    const spillScale = activeLighting.tod === 'night' ? (activeLighting.lampOn ? 0.65 : 1.05) : 0.35;
    crtSpillLight.intensity =
      (mode === 'standby' ? 0.0 : 0.58) * spillScale * Math.max(0.25, (avg.r + avg.g + avg.b) * 0.65);

    if (!state.settingsOpen) {
      ledTime += step;
      hddPhase += step;
    }
    if (mode === 'standby') {
      const blink = Math.sin(ledTime * 4.0) > 0;
      crtLedMat.color.set('#ffaa28');
      crtLedMat.emissive.set('#ff9918');
      crtLedMat.emissiveIntensity = blink ? 2.6 : 0.15;
    } else {
      crtLedMat.color.set('#4cff6a');
      crtLedMat.emissive.set('#3eff5e');
      crtLedMat.emissiveIntensity = 2.8;
    }

    const hddBurst = Math.sin(hddPhase * 17.0) * Math.sin(hddPhase * 4.3) > 0.42;
    hddLedMat.emissiveIntensity = hddBurst ? 3.2 : 0.08;

    camera.getWorldDirection(forward);
    eyeTracker.update(step, state, camera, forward);
    // CRITICAL: playerShadow.update expects (state, camera)
    playerShadow.update(state, camera);

    const winDot = Math.max(0, forward.dot(winDir));
    const crtDot = Math.max(0, forward.dot(crtDir));
    const crtFlux = mode === 'standby' ? 0.0 : (mode === 'desktop' ? 0.58 : 0.34) * crtDot * crtDot;
    const lampFlux = activeLighting.lampOn ? 0.14 : 0.0;
    state.eyelidLight = Math.min(
      1.0,
      Math.max(0.05, activeLighting.eyelidWindowFlux * (0.30 + 0.70 * winDot) + crtFlux + lampFlux)
    );
  }

  function dispose() {
    disposeScene(scene, [crtTexture, skyTex, mountainTex, haloTex, ...emissiveMaps], envRT);
    envRT = null;
  }

  applyLighting('sunny', true);
  scene.updateMatrixWorld(true);

  return {
    id: 'computer',
    defaultMode: 'seated',
    canStand: false,
    farClip: COMPUTER_FAR_CLIP,
    seatPanBounds,
    bounds,
    scene,
    deskPos,
    seatPose,
    standPose,
    pickables,
    colliders: [],
    getWorldClickCue,
    onWorldClick,
    updateScene,
    dispose,
  };
}
