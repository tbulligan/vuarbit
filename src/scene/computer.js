import * as THREE from 'three';
import { computeAmbientLight, computeWindowAmbientLight, getClockTimeForTod } from '../personas.js';
import { paintMountainHorizonCanvas } from './car_assets.js';
import {
  createPalazzoUpperEmissiveTexture,
  createPalazzoUpperTexture,
  createPiasentinaSidewalkTexture,
} from './downtown_assets.js';
import {
  COMPUTER_FAR_CLIP,
  CRT_EYE_DISTANCE_M,
  computeComputerLighting,
  createCrtScreenController,
  getCrtClickDirection,
} from './computer_crt.js';
import {
  createAlpsPrintTexture,
  createCalendar1994Texture,
  createCampanileClockTexture,
  createCocoaBottomTexture,
  createCocoaWallTexture,
  createCrtChinTexture,
  createDilanCjanMugTexture,
  createFloppyBackTexture,
  createFloppyFrontTexture,
  createFloppyShutterTexture,
  createKeyboardTexture,
  createParquetFloorTexture,
  createPcFrontTexture,
  createPcRearTexture,
  createStudyPlasterTexture,
  createStudyWoodTexture,
  createTerracottaRoofTexture,
  createTurboLedTexture,
} from './computer_assets.js';
import { createMood2Manual, MANUAL_PAGE_HEIGHT_M, MANUAL_THICKNESS_M } from './mood2_manual.js';
import { createPlayerShadowCaster } from './player_shadow.js';
import {
  NO_RAYCAST,
  createEyeOcclusionTracker,
  createRoomEnv,
  createStarField,
  disposeScene,
  isWorldVisible,
  paintSkyDomeCanvas,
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

function buildHistoricPalazzo({ width, height, depth, wallMat, gableMat, roofMat, chimneyMat }) {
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

  // Terracotta chimney pot
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.08, 0.44), chimneyMat);
  chimney.position.set(width * 0.24, height + roofH * 0.70, -depth * 0.14);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), roofMat);
  cap.position.set(width * 0.24, height + roofH * 0.70 + 0.60, -depth * 0.14);
  group.add(chimney, cap);
  return group;
}

/**
 * Fifth Scene (P9): Walkable 1994 Home Study ("Computer") starting seated at an authentic curved 15" CRT,
 * interactive MOOD II / DOS / Desktop / Standby screens (LMB right/left), pickable 3.5" floppy disk,
 * empty hot-cocoa collector mug, flippable MOOD II instruction manual on the right bookshelf (within seated reach),
 * and left-wall 2nd-floor window overlooking San Daniele del Friuli's historic center & Friulian Prealps.
 */
export function createComputerScene(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9ec4ea');
  scene.fog = new THREE.Fog('#c8def2', 26, 168);

  let envRT = createRoomEnv(scene, renderer, 0.26, 0.04);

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
  //    Desk sits near front wall (walkable 0.96 m behind PC); 2nd-floor window on LEFT wall,
  //    bookshelf on RIGHT wall (both within seated view/reach for desktop & mobile + full room walk)
  // -------------------------------------------------------------------------
  const roomW = 3.60;
  const roomH = 2.85;
  const roomZMin = -1.56;
  const roomZMax = 2.34;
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

  // Solid shadow-casting perimeter walls (front, right, back) so outside sun ONLY enters through the LEFT-wall window aperture
  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.32, roomH + 0.1, 0.16), wallPlasterMat);
  frontWall.position.set(0, roomH * 0.5, roomZMin - 0.08);
  frontWall.castShadow = true;
  frontWall.receiveShadow = true;
  scene.add(addFocusMesh(frontWall));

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

  // Wooden skirting baseboards around full study perimeter + 1990s interior study door on back wall
  const baseH = 0.095;
  const baseLeft = new THREE.Mesh(new THREE.BoxGeometry(0.022, baseH, roomD), woodTrimMat);
  baseLeft.position.set(-roomW * 0.5 + 0.011, baseH * 0.5, roomMidZ);
  const baseRight = new THREE.Mesh(new THREE.BoxGeometry(0.022, baseH, roomD), woodTrimMat);
  baseRight.position.set(roomW * 0.5 - 0.011, baseH * 0.5, roomMidZ);
  const baseFront = new THREE.Mesh(new THREE.BoxGeometry(roomW, baseH, 0.022), woodTrimMat);
  baseFront.position.set(0, baseH * 0.5, roomZMin + 0.011);
  const baseBack = new THREE.Mesh(new THREE.BoxGeometry(roomW, baseH, 0.022), woodTrimMat);
  baseBack.position.set(0, baseH * 0.5, roomZMax - 0.011);
  scene.add(baseLeft, baseRight, baseFront, baseBack);

  const doorGroup = new THREE.Group();
  const doorWoodMat = new THREE.MeshStandardMaterial({ color: '#7d5434', roughness: 0.64 });
  const doorPanelMat = new THREE.MeshStandardMaterial({ color: '#6b4528', roughness: 0.70 });
  const doorBrassMat = new THREE.MeshStandardMaterial({ color: '#c4a454', roughness: 0.30, metalness: 0.78 });
  const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.07, 0.06), woodTrimMat);
  doorFrameTop.position.set(0, 2.085, 0);
  const doorFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.12, 0.06), woodTrimMat);
  doorFrameL.position.set(-0.475, 1.06, 0);
  const doorFrameR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.12, 0.06), woodTrimMat);
  doorFrameR.position.set(0.475, 1.06, 0);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.05, 0.042), doorWoodMat);
  doorLeaf.position.set(0, 1.025, 0.005);
  const upperPanel = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.82, 0.012), doorPanelMat);
  upperPanel.position.set(0, 1.46, -0.018);
  const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.012), doorPanelMat);
  lowerPanel.position.set(0, 0.54, -0.018);
  const escutcheon = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.008), doorBrassMat);
  escutcheon.position.set(0.34, 1.00, -0.020);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.045), doorBrassMat);
  lever.position.set(0.30, 1.03, -0.042);
  doorGroup.add(doorFrameTop, doorFrameL, doorFrameR, doorLeaf, upperPanel, lowerPanel, escutcheon, lever);
  doorGroup.position.set(-0.78, 0, roomZMax - 0.022);
  scene.add(addFocusMesh(doorGroup));

  // Framed vintage Friulian Prealps mountain landscape print on front-left solid wall
  const posterGroup = new THREE.Group();
  const posterFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.46, 0.022), woodTrimMat);
  const posterMat = new THREE.MeshStandardMaterial({ map: createAlpsPrintTexture(), roughness: 0.78 });
  const posterArt = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.40), posterMat);
  posterArt.position.z = 0.012;
  posterGroup.add(posterFrame, posterArt);
  posterGroup.position.set(-0.92, 1.50, roomZMin + 0.016);
  scene.add(addFocusMesh(posterGroup));

  // Left window wall (x = -1.80) with recessed aperture & shadow casting so sunlight streams strictly through window
  const winZMin = -1.06;
  const winZMax = 0.46;
  const winYMin = 0.88;
  const winYMax = 2.34;
  const winMidZ = (winZMin + winZMax) * 0.5;
  const winMidY = (winYMin + winYMax) * 0.5;
  const winW = winZMax - winZMin;
  const winH = winYMax - winYMin;
  const wallThick = 0.34;
  const leftWallX = -roomW * 0.5;

  const addLeftWallSegment = (z0, z1, y0, y1) => {
    const d = z1 - z0;
    const h = y1 - y0;
    if (d <= 0.001 || h <= 0.001) return;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(wallThick, h, d), wallPlasterMat);
    mesh.position.set(leftWallX - wallThick * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(addFocusMesh(mesh));
  };
  addLeftWallSegment(roomZMin - 0.08, winZMin, 0, roomH);
  addLeftWallSegment(winZMax, roomZMax + 0.08, 0, roomH);
  addLeftWallSegment(winZMin, winZMax, 0, winYMin);
  addLeftWallSegment(winZMin, winZMax, winYMax, roomH);

  // Wooden window casing, center mullion, stone sill, side curtains & open green Friulian scuri shutters on LEFT wall
  const sillMat = new THREE.MeshStandardMaterial({ color: '#cfc9bc', roughness: 0.78 });
  const sill = new THREE.Mesh(new THREE.BoxGeometry(wallThick + 0.12, 0.06, winW + 0.16), sillMat);
  sill.position.set(leftWallX - wallThick * 0.5 + 0.02, winYMin + 0.02, winMidZ);
  sill.receiveShadow = true;
  scene.add(addFocusMesh(sill));

  const frameX = leftWallX - 0.12;
  const frameBars = [
    [winMidZ, winYMax - 0.03, 0.08, 0.06, winW],
    [winMidZ, winYMin + 0.06, 0.08, 0.06, winW],
    [winZMin + 0.03, winMidY, 0.08, winH, 0.06],
    [winZMax - 0.03, winMidY, 0.08, winH, 0.06],
    [winMidZ, winMidY, 0.075, winH, 0.055],
    [winMidZ, winMidY + 0.22, 0.04, 0.032, winW - 0.08],
  ];
  for (const [bz, by, bw, bh, bd] of frameBars) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), woodTrimMat);
    bar.position.set(frameX, by, bz);
    bar.castShadow = true;
    scene.add(addFocusMesh(bar));
  }

  // Curtain rod & pleated cream side drapes framing the left-wall 2nd-floor window
  const curtainRod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, winW + 0.48, 10), woodTrimMat);
  curtainRod.rotation.x = Math.PI * 0.5;
  curtainRod.position.set(leftWallX + 0.08, winYMax + 0.12, winMidZ);
  const northDrape = new THREE.Mesh(new THREE.BoxGeometry(0.07, winH + 0.36, 0.22), curtainMat);
  northDrape.position.set(leftWallX + 0.07, winMidY - 0.04, winZMin - 0.06);
  const southDrape = new THREE.Mesh(new THREE.BoxGeometry(0.07, winH + 0.36, 0.22), curtainMat);
  southDrape.position.set(leftWallX + 0.07, winMidY - 0.04, winZMax + 0.06);
  scene.add(curtainRod, northDrape, southDrape);

  // MeshBasicMaterial avoids impossible unshadowed PointLight specular dots; opacity scales down at night so glass stays crystal-clear
  const winGlassMat = new THREE.MeshBasicMaterial({
    color: '#dce8f6',
    transparent: true,
    opacity: 0.035,
    depthWrite: false,
  });
  const winGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(winW - 0.08, winH - 0.08),
    winGlassMat
  );
  winGlass.position.set(frameX, winMidY, winMidZ);
  winGlass.rotation.y = Math.PI * 0.5;
  winGlass.raycast = NO_RAYCAST;
  scene.add(winGlass);

  const shutterLen = winW * 0.46;
  const shutterHalf = shutterLen * 0.5;
  const shutterAng = 0.48;
  const shutterGeo = new THREE.BoxGeometry(0.045, winH - 0.04, shutterLen);
  const northShutter = new THREE.Mesh(shutterGeo, shutterGreenMat);
  northShutter.position.set(
    leftWallX - wallThick - shutterHalf * Math.sin(shutterAng),
    winMidY,
    winZMin - shutterHalf * Math.cos(shutterAng)
  );
  northShutter.rotation.y = shutterAng;
  const southShutter = new THREE.Mesh(shutterGeo, shutterGreenMat);
  southShutter.position.set(
    leftWallX - wallThick - shutterHalf * Math.sin(shutterAng),
    winMidY,
    winZMax + shutterHalf * Math.cos(shutterAng)
  );
  southShutter.rotation.y = -shutterAng;
  scene.add(addFocusMesh(northShutter), addFocusMesh(southShutter));

  // Cast-iron Italian termosifone radiator beneath left-wall window
  const radMat = new THREE.MeshStandardMaterial({ color: '#dddad2', roughness: 0.48, metalness: 0.2 });
  const radFinGeo = new THREE.BoxGeometry(0.11, 0.56, 0.042);
  const radGroup = new THREE.Group();
  for (let i = 0; i < 11; i += 1) {
    const fin = new THREE.Mesh(radFinGeo, radMat);
    fin.position.set(leftWallX + 0.09, 0.42, winMidZ - 0.40 + i * 0.08);
    radGroup.add(fin);
  }
  scene.add(addFocusMesh(radGroup));

  // -------------------------------------------------------------------------
  // 2. Study Furniture: Right-Wall Bookshelf with MOOD II Manual + 1994 Wall Calendar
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
  // Shared book materials (8 pooled colors; row 2 leaves a clean open display bay solely for the grabbable MOOD II manual)
  const bookMats = ['#8a2c24', '#294978', '#2f6845', '#b8822e', '#5a3a6b', '#c6b89a', '#2e5d6b', '#a8442a'].map(
    (col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.82 })
  );
  const unitBookGeo = new THREE.BoxGeometry(1, 1, 1);
  for (let row = 1; row <= 3; row += 1) {
    const baseY = shelfLevels[row] + 0.014;
    let bx = -shW * 0.5 + 0.06;
    let idx = row * 7;
    while (bx < shW * 0.5 - 0.14) {
      if (row === 2 && bx > 0.04) break;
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
  const shelfX = roomW * 0.5 - shD * 0.5 - 0.01;
  const shelfZ = -0.14;
  shelfGroup.position.set(shelfX, 0, shelfZ);
  shelfGroup.rotation.y = -Math.PI * 0.5;
  scene.add(addFocusMesh(shelfGroup));

  // Pickable flippable "MOOD II: Haze on Earth" manual displayed alone in the row-2 bay (~1.60 m from seated desk eyes -> desktop & mobile reachable!)
  const manualTiltBack = 0.10;
  const manualRestQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(Math.PI * 0.5 - manualTiltBack, -Math.PI * 0.5 + 0.14, 0, 'YXZ')
  );
  const manualHalfExtentY =
    MANUAL_PAGE_HEIGHT_M * 0.5 * Math.cos(manualTiltBack) + MANUAL_THICKNESS_M * 0.5 * Math.sin(manualTiltBack);
  const manualRestPos = new THREE.Vector3(
    shelfX - 0.06,
    shelfLevels[2] + 0.014 + manualHalfExtentY + 0.001,
    shelfZ + 0.26
  );
  const mood2Manual = createMood2Manual({
    restPosition: manualRestPos,
    restQuaternion: manualRestQuat,
    initialLang: 'en',
  });
  mood2Manual.root.updateMatrixWorld(true);
  scene.add(addFocusMesh(mood2Manual.root));

  // 1994 Italian wall calendar on front-right solid wall (~1.9 m distance from seated desk)
  const calMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.48),
    new THREE.MeshStandardMaterial({ map: createCalendar1994Texture(), roughness: 0.84 })
  );
  calMesh.position.set(0.86, 1.48, roomZMin + 0.015);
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

  // Complete 1990s fabric swivel chair (seat, armrests + posts, upholstered backrest, gas lift & 5-star caster base)
  const chairMat = new THREE.MeshStandardMaterial({ color: '#2b3e58', roughness: 0.86 });
  const chairMetalMat = new THREE.MeshStandardMaterial({ color: '#25282d', roughness: 0.46, metalness: 0.55 });
  const chairGroup = new THREE.Group();
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.44), chairMat);
  chairSeat.position.set(0, 0.47, 0.36);
  chairSeat.castShadow = true;
  chairSeat.receiveShadow = true;
  const chairUnderPan = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.40), darkBezelMat);
  chairUnderPan.position.set(0, 0.425, 0.36);
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.42, 0.055), chairMat);
  chairBack.position.set(0, 0.78, 0.565);
  chairBack.rotation.x = 0.08;
  chairBack.castShadow = true;
  const chairBackShell = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.43, 0.016), darkBezelMat);
  chairBackShell.position.set(0, 0.78, 0.594);
  chairBackShell.rotation.x = 0.08;
  const chairSpine = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.34, 0.026), chairMetalMat);
  chairSpine.position.set(0, 0.56, 0.575);
  chairSpine.rotation.x = 0.18;
  const chairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.34, 14), chairMetalMat);
  chairStem.position.set(0, 0.25, 0.36);
  chairStem.castShadow = true;
  const casterGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.026, 10);
  casterGeo.rotateZ(Math.PI * 0.5);
  const starLegGeo = new THREE.BoxGeometry(0.036, 0.028, 0.27);
  for (let i = 0; i < 5; i += 1) {
    const ang = (i / 5) * Math.PI * 2 + 0.3;
    const leg = new THREE.Mesh(starLegGeo, chairMetalMat);
    leg.position.set(Math.sin(ang) * 0.135, 0.075, 0.36 + Math.cos(ang) * 0.135);
    leg.rotation.y = ang;
    const wheel = new THREE.Mesh(casterGeo, darkBezelMat);
    wheel.position.set(Math.sin(ang) * 0.255, 0.024, 0.36 + Math.cos(ang) * 0.255);
    wheel.rotation.y = ang;
    chairGroup.add(leg, wheel);
  }
  for (const ax of [-0.255, 0.255]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.034, 0.30), darkBezelMat);
    arm.position.set(ax, 0.64, 0.35);
    arm.castShadow = true;
    const armPost = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.17, 0.038), chairMetalMat);
    armPost.position.set(ax, 0.55, 0.37);
    const armBracket = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.022, 0.038), chairMetalMat);
    armBracket.position.set(ax * 0.86, 0.455, 0.37);
    chairGroup.add(arm, armPost, armBracket);
  }
  chairGroup.add(chairSeat, chairUnderPan, chairBack, chairBackShell, chairSpine, chairStem);
  scene.add(addFocusMesh(chairGroup));

  // 486DX2-66 Beige Mini-Tower PC right of CRT (detailed front + realistic steel AT rear I/O panel for 360° walking)
  const pcGroup = new THREE.Group();
  const pcW = 0.19;
  const pcH = 0.38;
  const pcD = 0.38;
  const pcFrontMat = new THREE.MeshStandardMaterial({ map: createPcFrontTexture(), roughness: 0.55 });
  const pcRearMat = new THREE.MeshStandardMaterial({ map: createPcRearTexture(), roughness: 0.48, metalness: 0.28 });
  const pcBody = new THREE.Mesh(
    new THREE.BoxGeometry(pcW, pcH, pcD),
    [beigePlasticMat, beigePlasticMat, beigePlasticMat, beigePlasticMat, pcFrontMat, pcRearMat]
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

  // Pickable empty collector ceramic mug ("DILAN CJAN" portrait wrap + dried hot-cocoa bottom ring, centered at y=0 for clean 360° pivot)
  const mugH = 0.078;
  const mugHalfH = mugH * 0.5;
  const mugCreamMat = new THREE.MeshStandardMaterial({ color: '#eee7da', roughness: 0.30 });
  const mugOuterMat = new THREE.MeshStandardMaterial({ map: createDilanCjanMugTexture(), roughness: 0.28, side: THREE.FrontSide });
  const mugInnerMat = new THREE.MeshStandardMaterial({ map: createCocoaWallTexture(), roughness: 0.36, side: THREE.BackSide });
  const mugBottomInMat = new THREE.MeshStandardMaterial({ map: createCocoaBottomTexture(), roughness: 0.52 });
  const mugGroup = new THREE.Group();
  const mugOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, mugH, 24, 1, true), mugOuterMat);
  mugOuter.rotation.y = -Math.PI * 0.5;
  mugOuter.castShadow = true;
  const mugInner = new THREE.Mesh(new THREE.CylinderGeometry(0.0335, 0.0295, mugH - 0.002, 24, 1, true), mugInnerMat);
  const mugBottomIn = new THREE.Mesh(new THREE.CircleGeometry(0.0295, 20), mugBottomInMat);
  mugBottomIn.rotation.x = -Math.PI * 0.5;
  mugBottomIn.position.y = -mugHalfH + 0.005;
  const mugBottomOut = new THREE.Mesh(new THREE.CircleGeometry(0.032, 20), mugCreamMat);
  mugBottomOut.rotation.x = Math.PI * 0.5;
  mugBottomOut.position.y = -mugHalfH + 0.001;
  const mugRim = new THREE.Mesh(new THREE.TorusGeometry(0.0348, 0.0024, 8, 24), mugCreamMat);
  mugRim.rotation.x = Math.PI * 0.5;
  mugRim.position.y = mugHalfH;
  const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0048, 8, 14, Math.PI), mugCreamMat);
  mugHandle.rotation.z = -Math.PI * 0.5;
  mugHandle.position.set(0.035, 0.002, 0);
  mugGroup.add(mugOuter, mugInner, mugBottomIn, mugBottomOut, mugRim, mugHandle);
  const mugRestPos = new THREE.Vector3(-0.40, deskTopY + mugHalfH, 0.06);
  mugGroup.position.copy(mugRestPos);
  // Face the "DILAN CJAN" portrait panel cleanly toward the seated desk viewer with handle on the right
  mugGroup.rotation.y = 0.12;
  mugGroup.updateMatrixWorld(true);
  scene.add(addFocusMesh(mugGroup));

  // Mechanical beige AT keyboard + 2-button ball mouse on cloth pad + clean non-clipping cables
  const kbMat = new THREE.MeshStandardMaterial({ map: createKeyboardTexture(), roughness: 0.62 });
  const keyboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.026, 0.165),
    [beigeTrimMat, beigeTrimMat, kbMat, beigeTrimMat, beigePlasticMat, beigePlasticMat]
  );
  keyboard.position.set(0.0, deskTopY + 0.015, -0.05);
  keyboard.rotation.x = 0.085;
  keyboard.castShadow = true;
  keyboard.receiveShadow = true;
  scene.add(addFocusMesh(keyboard));

  // Exact world-space rear PC port helper so KB, Mouse & VGA cables plug dead-center into their painted rear I/O ports
  pcGroup.updateMatrixWorld(true);
  const pcRearPortWorld = (canvasX, canvasY, outOffset = 0) => {
    const localX = (0.5 - canvasX / 256) * pcW;
    const localY = (1.0 - canvasY / 512) * pcH;
    return pcGroup.localToWorld(new THREE.Vector3(localX, localY, -pcD * 0.5 - outOffset));
  };
  const addRearPlug = (canvasX, canvasY, w, h, d, mat) => {
    const plug = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    plug.position.set((0.5 - canvasX / 256) * pcW, (1.0 - canvasY / 512) * pcH, -pcD * 0.5 - d * 0.5);
    pcGroup.add(plug);
  };
  const vgaBlueMat = new THREE.MeshStandardMaterial({ color: '#204584', roughness: 0.55 });
  addRearPlug(54, 198, 0.015, 0.015, 0.022, cableMat);
  addRearPlug(83, 292, 0.028, 0.013, 0.026, vgaBlueMat);
  addRearPlug(154, 356, 0.022, 0.012, 0.024, cableMat);

  // Desk-clamped centripetal cable builder so no spline overshoot ever dips into the desk top
  const buildDeskCable = (points, segments, radius, mat, name) => {
    const rawCurve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
    const minY = deskTopY + radius + 0.002;
    const clamped = rawCurve.getPoints(segments).map((pt) => {
      if (pt.y < minY) pt.y = minY;
      return pt;
    });
    const safeCurve = new THREE.CatmullRomCurve3(clamped, false, 'centripetal', 0.5);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(safeCurve, segments, radius, 6, false), mat);
    mesh.name = name;
    return mesh;
  };

  // Keyboard cord runs cleanly over the desk surface between CRT pedestal & right speaker into the AT 5-pin DIN KB port
  const kbPort = pcRearPortWorld(54, 198, 0.012);
  const kbApproach = pcRearPortWorld(54, 198, 0.052);
  const kbCable = buildDeskCable(
    [
      new THREE.Vector3(0.14, deskTopY + 0.014, -0.13),
      new THREE.Vector3(0.165, deskTopY + 0.008, -0.22),
      new THREE.Vector3(0.175, deskTopY + 0.008, -0.38),
      new THREE.Vector3(0.30, deskTopY + 0.010, -0.55),
      new THREE.Vector3(kbApproach.x - 0.03, deskTopY + 0.065, kbApproach.z - 0.025),
      kbApproach,
      kbPort,
    ],
    32,
    0.0034,
    cableMat,
    'pc_kb_cable'
  );
  // Mouse cord exits mouse front, glides strictly above deskTopY between right speaker & 486 PC, and plugs cleanly into COM1
  const mousePort = pcRearPortWorld(154, 356, 0.012);
  const mouseApproach = pcRearPortWorld(154, 356, 0.052);
  const mouseCable = buildDeskCable(
    [
      new THREE.Vector3(0.39, deskTopY + 0.013, -0.108),
      new THREE.Vector3(0.39, deskTopY + 0.009, -0.145),
      new THREE.Vector3(0.365, deskTopY + 0.008, -0.20),
      new THREE.Vector3(0.345, deskTopY + 0.008, -0.31),
      new THREE.Vector3(0.356, deskTopY + 0.009, -0.47),
      new THREE.Vector3(mouseApproach.x - 0.02, deskTopY + 0.024, mouseApproach.z - 0.03),
      new THREE.Vector3(mouseApproach.x, deskTopY + 0.065, mouseApproach.z - 0.015),
      mouseApproach,
      mousePort,
    ],
    34,
    0.0028,
    cableMat,
    'pc_mouse_cable'
  );
  scene.add(kbCable, mouseCable);

  const padMat = new THREE.MeshStandardMaterial({ color: '#1b3158', roughness: 0.92 });
  const mousePad = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.004, 0.21), padMat);
  mousePad.position.set(0.39, deskTopY + 0.002, -0.07);
  mousePad.receiveShadow = true;
  scene.add(addFocusMesh(mousePad));

  const mouseBody = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.026, 0.104), beigePlasticMat);
  mouseBody.position.set(0.39, deskTopY + 0.017, -0.06);
  mouseBody.castShadow = true;
  const mouseSeam = new THREE.Mesh(new THREE.BoxGeometry(0.060, 0.0025, 0.0035), darkBezelMat);
  mouseSeam.position.set(0.39, deskTopY + 0.030, -0.080);
  const mouseSplit = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.0025, 0.032), darkBezelMat);
  mouseSplit.position.set(0.39, deskTopY + 0.030, -0.096);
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
    spk.position.set(sx, deskTopY, -0.33);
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

  // Compute exact socket entry in lampGroup local coordinates so chrome gooseneck joins dead-center into lampSocket with zero gap
  shadeGroup.updateMatrix();
  const socketSeat = new THREE.Vector3(0, 0.068, 0).applyMatrix4(shadeGroup.matrix);
  const socketLeadIn = new THREE.Vector3(0, 0.118, 0).applyMatrix4(shadeGroup.matrix);
  const neckCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.0, 0.022, 0.0),
      new THREE.Vector3(-0.018, 0.22, -0.012),
      new THREE.Vector3(0.045, 0.42, 0.032),
      socketLeadIn,
      socketSeat,
    ],
    false,
    'centripetal',
    0.5
  );
  const lampNeck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 24, 0.009, 10, false), lampChromeMat);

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

  // Room-bounded warm reflected tungsten bounce centered inside study (never spills onto outdoor buildings at x=-14 m!)
  const deskLampBounce = new THREE.PointLight('#ffca88', 0.52, 4.4, 1.8);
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

  // Rear CRT vents & VGA/power cable exiting toward 486 PC rear (visible when walking around desk)
  const rearVentGeo = new THREE.BoxGeometry(0.16, 0.006, 0.005);
  for (let i = 0; i < 6; i += 1) {
    const rv = new THREE.Mesh(rearVentGeo, darkBezelMat);
    rv.position.set(0, 0.045 - i * 0.018, -0.332);
    crtHead.add(rv);
  }
  const vgaPort = pcRearPortWorld(83, 292, 0.014);
  const vgaApproach = pcRearPortWorld(83, 292, 0.068);
  const vgaCable = buildDeskCable(
    [
      new THREE.Vector3(0.02, deskTopY + 0.21, -0.62),
      new THREE.Vector3(0.14, deskTopY + 0.09, -0.66),
      new THREE.Vector3(0.34, deskTopY + 0.11, -0.64),
      vgaApproach,
      vgaPort,
    ],
    26,
    0.0044,
    darkBezelMat,
    'pc_vga_cable'
  );
  scene.add(vgaCable);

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

  // Resting naturally in open front-right desk space clear of centered keyboard & mousepad
  const floppyRestPos = new THREE.Vector3(0.29, deskTopY + 0.0024, 0.095);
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
    {
      id: 'cocoa_mug',
      mesh: mugGroup,
      restPosition: mugRestPos.clone(),
      restQuaternion: mugGroup.quaternion.clone(),
      occluderRadius: 0.045,
      halfDepth: 0.044,
      defaultHoldZ: 0.26,
    },
    mood2Manual.pickable,
  ];

  // -------------------------------------------------------------------------
  // 6. Clean 2nd-Floor Hilltop Exterior Vista Outside LEFT Window (-X, zero unseen clutter)
  // -------------------------------------------------------------------------
  const STREET_Y = -7.2;
  const exteriorGroup = new THREE.Group();
  const roofMat = new THREE.MeshStandardMaterial({ map: createTerracottaRoofTexture(), roughness: 0.84 });
  const chimneyMat = new THREE.MeshStandardMaterial({ color: '#b89f86', roughness: 0.90 });

  // Terracotta geranium flowerbox on our 2nd-floor exterior stone sill (-X face)
  const boxGroup = new THREE.Group();
  const terraMat = new THREE.MeshStandardMaterial({ color: '#b05638', roughness: 0.84 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#3b2b1e', roughness: 0.96 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#2b5d31', roughness: 0.86 });
  const leafDarkMat = new THREE.MeshStandardMaterial({ color: '#204926', roughness: 0.88 });
  const bloomMat = new THREE.MeshStandardMaterial({ color: '#cc2928', roughness: 0.72 });
  const bloomLightMat = new THREE.MeshStandardMaterial({ color: '#e44b42', roughness: 0.72 });
  const flowerTrough = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.13, 0.16), terraMat);
  flowerTrough.position.y = 0.065;
  const troughLip = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.022, 0.18), terraMat);
  troughLip.position.y = 0.125;
  const soilBed = new THREE.Mesh(new THREE.BoxGeometry(0.63, 0.02, 0.13), soilMat);
  soilBed.position.y = 0.128;
  boxGroup.add(flowerTrough, troughLip, soilBed);
  const leafGeo = new THREE.IcosahedronGeometry(0.036, 1);
  const bloomGeo = new THREE.IcosahedronGeometry(0.015, 0);
  for (let i = 0; i < 8; i += 1) {
    const fx = -0.26 + i * 0.074;
    const fz = (i % 2 === 0 ? -0.022 : 0.020);
    const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? leafMat : leafDarkMat);
    leaf.position.set(fx, 0.152 + (i % 3) * 0.010, fz);
    leaf.scale.set(1.25, 0.65, 1.05);
    boxGroup.add(leaf);
    // Tiny 3-floret geranium umbel cluster per sprig
    for (let k = 0; k < 3; k += 1) {
      const ang = k * 2.1 + i;
      const fl = new THREE.Mesh(bloomGeo, k === 0 ? bloomLightMat : bloomMat);
      fl.position.set(fx + Math.cos(ang) * 0.015, 0.186 + (i % 2) * 0.014 + (k === 1 ? 0.008 : 0), fz + Math.sin(ang) * 0.014);
      boxGroup.add(fl);
    }
  }
  boxGroup.position.set(leftWallX - wallThick + 0.01, winYMin + 0.05, winMidZ - 0.16);
  boxGroup.rotation.y = Math.PI * 0.5;
  exteriorGroup.add(boxGroup);

  // Continuous Friulian Piasentina cobbled village street & piazza beneath all palazzi (zero grass meadow islands!)
  const townPaveTex = createPiasentinaSidewalkTexture();
  townPaveTex.repeat.set(16, 18);
  const townPaveMat = new THREE.MeshStandardMaterial({ map: townPaveTex, color: '#b7b0a2', roughness: 0.92 });
  const townPiazza = new THREE.Mesh(new THREE.PlaneGeometry(72, 82), townPaveMat);
  townPiazza.rotation.x = -Math.PI * 0.5;
  townPiazza.position.set(-28.0, STREET_Y, -2.0);
  townPiazza.receiveShadow = true;
  exteriorGroup.add(townPiazza);

  // Reuse 3 shared Friulian palazzo façade textures + 2 window-only night emissive maps (exact 1.5x repeat lock!)
  const palazzoPalette = [
    { base: '#d8b489', shutter: '#2b4a36' },
    { base: '#cfa079', shutter: '#2f4e3c' },
    { base: '#e2cfb1', shutter: '#355440' },
  ];
  const emissiveMaps = [1, 2].map((seed) => {
    const emap = createPalazzoUpperEmissiveTexture(seed);
    emap.wrapS = THREE.RepeatWrapping;
    emap.wrapT = THREE.RepeatWrapping;
    emap.repeat.set(1.5, 1.5);
    return emap;
  });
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

  // Historic Friulian borgo street: opposite row + midground palazzo + curving North/South end-cap corner houses (inspired by Bus Stop closure)
  const townSpecs = [
    // Opposite side of narrow village street
    { x: -14.2, z: 4.0, w: 6.4, h: 8.6, d: 6.0, matIdx: 2, rotY: Math.PI * 0.5 - 0.08 },
    { x: -15.0, z: -4.2, w: 6.6, h: 8.2, d: 6.0, matIdx: 0, rotY: Math.PI * 0.5 + 0.05 },
    { x: -16.4, z: -11.6, w: 6.4, h: 8.0, d: 6.0, matIdx: 1, rotY: Math.PI * 0.5 + 0.12 },
    // Midground palazzo glimpsed cleanly down central alley toward bell tower
    { x: -25.5, z: -1.8, w: 6.8, h: 7.8, d: 6.4, matIdx: 2, rotY: Math.PI * 0.5 - 0.05 },
    // South & North curving cross-street corner palazzi (6.4 m bays keep window shutter aspect ratio 1:1)
    { x: -12.6, z: 12.6, w: 6.4, h: 8.4, d: 6.2, matIdx: 1, rotY: Math.PI - 0.22 },
    { x: -6.4, z: 11.2, w: 6.4, h: 8.2, d: 6.2, matIdx: 0, rotY: Math.PI - 0.22 },
    { x: -13.9, z: -19.8, w: 6.5, h: 8.2, d: 6.2, matIdx: 0, rotY: 0.22 },
  ];
  for (let i = 0; i < townSpecs.length; i += 1) {
    const spec = townSpecs[i];
    const pair = palazzoMats[spec.matIdx];
    const pal = buildHistoricPalazzo({
      width: spec.w,
      height: spec.h,
      depth: spec.d,
      wallMat: pair.wallMat,
      gableMat: pair.gableMat,
      roofMat,
      chimneyMat,
    });
    pal.name = `borgo_palazzo_${i}`;
    pal.position.set(spec.x, STREET_Y, spec.z);
    pal.rotation.y = spec.rotY;
    exteriorGroup.add(pal);
  }

  // Two distant gliding swallows soaring over terracotta roofs & bell tower (daylight/dusk)
  const birdMat = new THREE.MeshBasicMaterial({ color: '#1b1f26', side: THREE.DoubleSide });
  const wingGeo = new THREE.PlaneGeometry(0.42, 0.11);
  const birds = [];
  function updateBirds(tSec) {
    for (const b of birds) {
      const a = tSec * 0.34 + b.phase;
      const nx = -23.5 + Math.cos(a) * b.radiusX;
      const nz = -4.5 + Math.sin(a) * b.radiusZ;
      b.group.position.set(nx, b.baseY + Math.sin(a * 2.0) * 0.55, nz);
      b.group.rotation.y = -a;
      const flap = Math.sin(tSec * 11.0 + b.phase) * 0.42;
      b.lWing.rotation.z = flap;
      b.rWing.rotation.z = -flap;
    }
  }
  for (let b = 0; b < 2; b += 1) {
    const bg = new THREE.Group();
    bg.name = 'exterior_swallow';
    const lWing = new THREE.Mesh(wingGeo, birdMat);
    lWing.position.x = -0.20;
    const rWing = new THREE.Mesh(wingGeo, birdMat);
    rWing.position.x = 0.20;
    bg.add(lWing, rWing);
    exteriorGroup.add(bg);
    birds.push({ group: bg, lWing, rWing, phase: b * 3.1, radiusX: 3.8 + b * 1.4, radiusZ: 5.5 + b * 2.2, baseY: 5.2 + b * 1.6 });
  }
  updateBirds(0);

  // Iconic hilltop stone bell tower framed directly through the left window (natural unlit stone clock face)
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
  const campHandMat = new THREE.MeshStandardMaterial({ color: '#1e1c18', roughness: 0.72 });
  const campHourPivot = new THREE.Group();
  campHourPivot.position.set(0, 13.6, 1.965);
  const campHourHand = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.50, 0.02), campHandMat);
  campHourHand.position.set(0, 0.21, 0);
  campHourPivot.add(campHourHand);
  const campMinPivot = new THREE.Group();
  campMinPivot.position.set(0, 13.6, 2.00);
  const campMinHand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.02), campHandMat);
  campMinHand.position.set(0, 0.31, 0);
  campMinPivot.add(campMinHand);
  const campSpire = new THREE.Mesh(new THREE.ConeGeometry(2.3, 5.2, 4), roofMat);
  campSpire.rotation.y = Math.PI * 0.25;
  campSpire.position.y = 21.8;
  campanileGroup.add(campShaft, campCornice, campBelfry, campClock, campHourPivot, campMinPivot, campSpire);
  campanileGroup.position.set(-29.5, STREET_Y, -6.2);
  campanileGroup.rotation.y = Math.PI * 0.5;
  exteriorGroup.add(campanileGroup);
  // Subtle cool urban night skyglow aimed strictly -X onto opposite borgo palazzi & campanile (64.8 deg cone clears study floor at 75.4 deg -> zero indoor leak)
  const nightSkyglow = new THREE.SpotLight('#5c7db0', 0.0, 46.0, Math.PI * 0.36, 0.55, 0.85);
  nightSkyglow.name = 'computer_night_skyglow';
  nightSkyglow.position.set(-6.8, 9.8, -2.5);
  nightSkyglow.target.position.set(-16.5, 1.0, -3.5);
  // Warm borgo street-level lamp glow washing lower facades & cobblestones far below 2nd-floor study (Y = -1.2 -> -7.2)
  const nightStreetLamp = new THREE.SpotLight('#ffba68', 0.0, 16.0, Math.PI * 0.38, 0.65, 1.15);
  nightStreetLamp.name = 'computer_night_streetlamp';
  nightStreetLamp.position.set(-9.0, -1.2, -2.5);
  nightStreetLamp.target.position.set(-14.5, -7.2, -3.5);
  exteriorGroup.add(nightSkyglow, nightSkyglow.target, nightStreetLamp, nightStreetLamp.target);
  scene.add(addFocusMesh(exteriorGroup));

  // Full closed HDR Sky Sphere + crisp pinpoint night starfield oriented out the LEFT (-X) window
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 256;
  const skyCtx = skyCanvas.getContext('2d');
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  const skySphere = new THREE.Mesh(new THREE.SphereGeometry(142, 24, 16), skyMat);
  skySphere.raycast = NO_RAYCAST;
  scene.add(skySphere);

  // Crisp 1-2px pinpoint stars across the -X western/northern sky outside the left window
  const starField = createStarField({
    count: 120,
    radius: 136,
    azCenter: Math.PI,
    azSpan: Math.PI * 1.15,
    minEl: 0.16,
    maxEl: 1.21,
    seed: 19941122,
  });
  scene.add(starField);

  // High-resolution smooth Prealps panoramic horizon centered on -X; y_bot=-11 places fog skirt right at STREET_Y=-7.2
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
    new THREE.CylinderGeometry(118, 118, 44, 48, 1, true, Math.PI * 0.925, Math.PI * 1.15),
    mountainMat
  );
  mountainArc.position.set(0, 11.0, 0);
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

  // Window sky-bounce SpotLight anchored at left-wall aperture so daylight/dusk fill radiates physically from glass
  const windowLight = new THREE.SpotLight('#d4e8ff', 2.2 * 2.6, 6.8, Math.PI * 0.44, 0.85, 1.2);
  windowLight.name = 'computer_window_bounce';
  windowLight.position.set(leftWallX + 0.04, winMidY + 0.14, winMidZ);
  windowLight.target.position.set(0.85, 0.95, -0.15);
  scene.add(windowLight, windowLight.target);

  // -------------------------------------------------------------------------
  // 8. Poses, Bounds, Occlusion & CRT World-Click Interaction
  // -------------------------------------------------------------------------
  const seatPose = {
    position: new THREE.Vector3(0.0, 1.18, 0.34),
    xrPosition: new THREE.Vector3(0.0, 1.20, 0.36),
    yaw: 0.0,
    pitch: -0.20,
  };
  const standPose = {
    position: new THREE.Vector3(-1.05, 1.48, 0.88),
    yaw: 0.45,
    xrYaw: 0.0,
    pitch: -0.04,
  };
  const deskPos = new THREE.Vector3(0.0, deskTopY, deskCenterZ);
  // Generous desk-chair lean bounds: allows leaning forward to ~23 cm from CRT glass (aphakic +17 D near focus on desktop & mobile pinch!)
  const seatPanBounds = { minX: -0.42, maxX: 0.42, minZ: -0.44, maxZ: 0.22 };
  const seatLeanRange = { fwd: 0.42, drop: 0.06 };
  const bounds = { minX: -roomW * 0.5, maxX: roomW * 0.5, minZ: roomZMin, maxZ: roomZMax };
  const colliders = [
    // Desk footprint
    { minX: -deskW * 0.5 - 0.02, maxX: deskW * 0.5 + 0.02, minZ: deskCenterZ - deskD * 0.5 - 0.02, maxZ: deskCenterZ + deskD * 0.5 + 0.02 },
    // Swivel chair footprint
    { minX: -0.32, maxX: 0.32, minZ: 0.10, maxZ: 0.64 },
    // Right-wall bookshelf footprint
    { minX: roomW * 0.5 - shD - 0.04, maxX: roomW * 0.5, minZ: shelfZ - shW * 0.5 - 0.02, maxZ: shelfZ + shW * 0.5 + 0.02 },
    // Left-wall radiator under window (allows walking right up to ~0.50 m from glass)
    { minX: leftWallX, maxX: leftWallX + 0.22, minZ: winZMin + 0.16, maxZ: winZMax - 0.16 },
  ];
  const vrClipBoxes = [
    { minX: -deskW * 0.5, maxX: deskW * 0.5, minY: 0, maxY: deskTopY, minZ: deskCenterZ - deskD * 0.5, maxZ: deskCenterZ + deskD * 0.5 },
    { minX: -0.22, maxX: 0.22, minY: deskTopY, maxY: deskTopY + 0.42, minZ: -0.58, maxZ: -0.25 },
    { minX: 0.32, maxX: 0.56, minY: deskTopY, maxY: deskTopY + 0.40, minZ: -0.48, maxZ: -0.06 },
    { minX: -0.23, maxX: 0.23, minY: 0.55, maxY: 1.00, minZ: 0.53, maxZ: 0.62 },
    { minX: roomW * 0.5 - shD - 0.04, maxX: roomW * 0.5, minY: 0, maxY: shH, minZ: shelfZ - shW * 0.5, maxZ: shelfZ + shW * 0.5 },
  ];

  const playerShadow = createPlayerShadowCaster(scene);
  const floppyTiltQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI * 0.5, 0, 0));
  const mugTiltQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.24, 0, 0));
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
    heldTiltFn: (entry) => (entry?.id === 'cocoa_mug' ? mugTiltQuat : floppyTiltQuat),
    heldFocusMaxZ: 0.48,
    heldFocusMaxY: 0.10,
    defaultFocusDistM: CRT_EYE_DISTANCE_M,
    rayFar: 85.0,
  });

  const crtHits = [];
  const crtBlockerHits = [];

  function raycastCrtScreen(raycaster, requireMargin = false) {
    if (!raycaster) return null;
    const prevFar = raycaster.far;
    raycaster.far = 2.2;
    crtHits.length = 0;
    raycaster.intersectObject(crtScreenMesh, false, crtHits);
    if (crtHits.length === 0) {
      raycaster.far = prevFar;
      return null;
    }
    const hit = crtHits[0];
    // Skip full-scene occlusion raycast while hovering center 48% of CRT where no flip cue is shown
    if (requireMargin && (!hit.uv || (hit.uv.x > 0.26 && hit.uv.x < 0.74))) {
      raycaster.far = prevFar;
      return null;
    }
    // Block clicks/cues through intervening opaque desk props (e.g. 486 PC tower or desk lamp shade)
    const blockFar = hit.distance - 0.015;
    if (blockFar > raycaster.near) {
      raycaster.far = blockFar;
      crtBlockerHits.length = 0;
      raycaster.intersectObjects(focusTargets, true, crtBlockerHits);
      for (let i = 0; i < crtBlockerHits.length; i += 1) {
        if (crtBlockerHits[i].object !== crtScreenMesh && isWorldVisible(crtBlockerHits[i].object)) {
          raycaster.far = prevFar;
          return null;
        }
      }
    }
    raycaster.far = prevFar;
    return hit;
  }

  function getWorldClickCue(raycaster, state, outHit = null) {
    if (state?.holding || state?.settingsOpen || state?.eyesClosed) return null;
    const hit = raycastCrtScreen(raycaster, true);
    if (!hit?.uv) return null;
    if (outHit) outHit.distance = hit.distance;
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
  let lastLedStandby = null;
  let activeLighting = computeComputerLighting('sunny', true);
  let hddPhase = 0;
  let ledTime = 0;
  let outdoorTime = 0;
  const forward = new THREE.Vector3();
  const winCenterPos = new THREE.Vector3(leftWallX, winMidY, winMidZ);
  const crtCenterPos = new THREE.Vector3(0, 1.075, -0.31);
  const toWin = new THREE.Vector3();
  const toCrt = new THREE.Vector3();
  const hazeHillColor = new THREE.Color();
  const hazeFogColor = new THREE.Color();

  function applyLighting(tod, lightsOn) {
    lastTod = tod;
    lastLightsOn = lightsOn;
    activeLighting = computeComputerLighting(tod, lightsOn);
    paintSkyDomeCanvas(skyCtx, skyCanvas.width, skyCanvas.height, activeLighting);
    skyTex.needsUpdate = true;
    skyMat.color.setScalar(activeLighting.skyGain);

    const isNight = activeLighting.tod === 'night';
    const isFoggy = activeLighting.tod === 'foggy';
    const campClk = getClockTimeForTod(activeLighting.tod);
    campHourPivot.rotation.z = campClk.hourRad;
    campMinPivot.rotation.z = campClk.minuteRad;
    // Blend distant foothills toward horizon fog so the circular hillside dissolves smoothly into mountainArc
    mountainArc.visible = !isFoggy;
    if (!isFoggy) {
      hazeHillColor.set(activeLighting.nearHillHex);
      hazeFogColor.set(activeLighting.fogColor);
      hazeHillColor.lerp(hazeFogColor, 0.34);
      paintMountainHorizonCanvas(
        mountainCtx,
        mountainCanvas.width,
        mountainCanvas.height,
        `#${hazeHillColor.getHexString()}`,
        activeLighting.farPeakHex,
        activeLighting.fogColor
      );
      mountainTex.needsUpdate = true;
    }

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
    windowLight.intensity = activeLighting.winInt * 2.6;

    deskLampLight.intensity = activeLighting.lampInt * 0.42;
    deskLampLight.shadow.autoUpdate = activeLighting.lampOn;
    if (activeLighting.lampOn) deskLampLight.shadow.needsUpdate = true;
    deskLampBounce.intensity = activeLighting.lampOn ? (activeLighting.tod === 'night' ? 0.56 : 0.34) : 0.0;
    lampBulbMat.emissiveIntensity = activeLighting.lampEmissive * 0.72;
    lampInnerMat.emissiveIntensity = activeLighting.lampOn ? 1.4 : 0.0;

    winGlassMat.color.set(
      activeLighting.tod === 'sunny'
        ? '#dce8f6'
        : isFoggy
          ? '#cfd8e0'
          : activeLighting.tod === 'dusk'
            ? '#7a8aa0'
            : '#1b2840'
    );
    winGlassMat.opacity =
      activeLighting.tod === 'sunny' ? 0.035 : isFoggy ? 0.025 : activeLighting.tod === 'dusk' ? 0.014 : 0.006;
    starField.visible = isNight;
    nightSkyglow.intensity = isNight ? 11.5 : 0.0;
    nightStreetLamp.intensity = activeLighting.streetlightsOn ? (isNight ? 18.0 : 8.0) : 0.0;
    const showBirds = !isNight && !isFoggy;
    for (const b of birds) {
      b.group.visible = showBirds;
    }
    for (const pair of palazzoMats) {
      pair.wallMat.emissiveIntensity = activeLighting.neighborWindowEmissive;
    }

    if (scene.environment) {
      scene.environmentIntensity =
        activeLighting.tod === 'night'
          ? 0.012
          : activeLighting.tod === 'dusk'
            ? 0.042
            : isFoggy
              ? 0.14
              : 0.24;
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
      outdoorTime += step;
      // Subtle gliding swallows soaring near the bell tower during daytime/dusk
      if (tod !== 'night' && tod !== 'foggy') {
        updateBirds(outdoorTime);
      }
    }
    mood2Manual.update(step, state.language || 'en');
    const isStandby = mode === 'standby';
    if (isStandby !== lastLedStandby) {
      lastLedStandby = isStandby;
      crtLedMat.color.set(isStandby ? '#ffaa28' : '#4cff6a');
      crtLedMat.emissive.set(isStandby ? '#ff9918' : '#3eff5e');
    }
    if (isStandby) {
      const blink = Math.sin(ledTime * 4.0) > 0;
      crtLedMat.emissiveIntensity = blink ? 2.6 : 0.15;
    } else {
      crtLedMat.emissiveIntensity = 2.8;
    }

    const hddBurst = Math.sin(hddPhase * 17.0) * Math.sin(hddPhase * 4.3) > 0.42;
    hddLedMat.emissiveIntensity = hddBurst ? 3.2 : 0.08;

    camera.getWorldDirection(forward);
    eyeTracker.update(step, state, camera, forward);
    // CRITICAL: playerShadow.update expects (state, camera)
    playerShadow.update(state, camera);

    // Dynamic indoor <-> 2nd-floor window light adaptation (smooth cone/rod exposure & pupil shift as user walks to window)
    toWin.copy(winCenterPos).sub(camera.position);
    const distToWin = toWin.length();
    if (distToWin > 1e-4) toWin.divideScalar(distToWin);
    const winDot = Math.max(0, forward.dot(toWin));
    const winProxRaw = Math.max(0, Math.min(1, (2.60 - distToWin) / 1.90));
    const winProx = winProxRaw * winProxRaw * (3 - 2 * winProxRaw);
    const baseAmbient = computeAmbientLight(tod, lightsOn, 'computer');
    state.ambientLightOverride = computeWindowAmbientLight(baseAmbient, tod, winProx, winDot);

    toCrt.copy(crtCenterPos).sub(camera.position);
    const distToCrt = toCrt.length();
    if (distToCrt > 1e-4) toCrt.divideScalar(distToCrt);
    const crtDot = Math.max(0, forward.dot(toCrt));
    const crtProx = Math.max(0, Math.min(1, (2.2 - distToCrt) / 1.55));
    const crtFlux = mode === 'standby' ? 0.0 : (mode === 'desktop' ? 0.58 : 0.34) * crtDot * crtDot * crtProx;
    const lampFlux = activeLighting.lampOn ? 0.14 * crtProx : 0.0;
    const winFluxGain = 0.30 + 0.70 * winDot + 0.32 * winProx * winDot;
    state.eyelidLight = Math.min(
      1.0,
      Math.max(0.05, activeLighting.eyelidWindowFlux * winFluxGain + crtFlux + lampFlux)
    );
  }

  function dispose() {
    mood2Manual.dispose();
    disposeScene(scene, [crtTexture, skyTex, mountainTex, ...emissiveMaps], envRT);
    envRT = null;
  }

  applyLighting('sunny', true);
  scene.updateMatrixWorld(true);

  return {
    id: 'computer',
    defaultMode: 'seated',
    canStand: true,
    farClip: COMPUTER_FAR_CLIP,
    seatMaxYaw: Math.PI,
    seatPanBounds,
    seatLeanRange,
    bounds,
    scene,
    deskPos,
    seatPose,
    standPose,
    pickables,
    colliders,
    vrClipBoxes,
    vrCeilingY: 2.75,
    getWorldClickCue,
    onWorldClick,
    updateScene,
    dispose,
  };
}
