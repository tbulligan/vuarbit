import * as THREE from 'three';
import { TIME_OF_DAY_PRESETS, getClockTimeForTod } from '../state.js';
import { createPersonAssets, createStylizedPerson } from './classmates.js';
import { createPlayerShadowCaster } from './player_shadow.js';
import {
  NO_RAYCAST,
  createEyeOcclusionTracker,
  createGlowHaloTexture,
  createLicensePlateTexture,
  createRoomEnv,
  createStarField,
  createWetStreakTexture,
  disposeScene,
} from './scene_utils.js';
import { ITALIAN_CAR_PALETTE, buildItalianCarBody, createSharedVehicleAssets } from './vehicles.js';
import {
  BULB_Z_MAX,
  BULB_Z_MIN,
  BUS_HALF_LEN_M,
  BUS_LENGTH_M,
  BUS_WIDTH_M,
  CAR_HALF_LEN_M,
  CAR_WIDTH_M,
  CROSSWALK_Z_MAX,
  CROSSWALK_Z_MIN,
  CURB_HEIGHT_M,
  DOWNTOWN_FAR_CLIP,
  FAR_LANE_X,
  FAR_STOP_LINE_Z,
  NEAR_LANE_X,
  NEAR_STOP_LINE_Z,
  ROAD_EAST_CURB_X,
  ROAD_WEST_CURB_X,
  WEST_BAY_CURB_X,
  computeDowntownLighting,
  computeTrafficSignalState,
  createBusState,
  getDowntownGroundY,
  isOnCrosswalk,
  stepBusKinematics,
  stepPedestrian,
  stepTrafficCar,
} from './downtown_math.js';
import {
  createBusBayMarkingTexture,
  createBusRouteDisplayTextures,
  createFermataSignTexture,
  createGraniteCurbTexture,
  createPalazzoUpperEmissiveTexture,
  createPalazzoUpperTexture,
  createPedCrossingSignTexture,
  createPiasentinaSidewalkTexture,
  createPocketTimetableTexture,
  createShopfrontTextures,
  createStreetPlaqueTexture,
  createTabacchiSignTexture,
  createTimetableTexture,
  createUrbanAsphaltTexture,
  paintCastleVistaCanvas,
} from './downtown_assets.js';

// shortcut: procedural 1994 downtown portici/shelter/vehicles + static baked shadows with contact quads under moving traffic (no glTF/SSR)

function buildParkedOrTrafficCar({
  bodyColor,
  kind = 'hatch',
  facingSign = 1,
  shared,
  headlightMat,
  taillightMat,
  brakeMat,
  haloMat,
  wetHeadMat,
  wetTailMat,
  dynamic = false,
}) {
  const { group, bodyMat, length, width, halfL } = buildItalianCarBody({
    bodyColor,
    kind,
    facingSign,
    castShadow: !dynamic,
    shared,
    carWidth: CAR_WIDTH_M,
  });

  if (dynamic) {
    const contact = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 0.45, length + 0.55),
      shared.contactShadowMat
    );
    contact.rotation.x = -Math.PI * 0.5;
    contact.position.y = 0.012;
    contact.raycast = NO_RAYCAST;
    group.add(contact);
  }

  const frontZ = facingSign * (halfL + 0.02);
  const rearZ = -facingSign * (halfL + 0.02);
  const lampX = width * 0.35;
  const halos = [];
  const wetMeshes = [];

  for (const lx of [-lampX, lampX]) {
    const hLamp = new THREE.Mesh(shared.carHeadGeo, headlightMat);
    hLamp.position.set(lx, 0.58, frontZ);
    group.add(hLamp);

    const tLamp = new THREE.Mesh(shared.carTailGeo, brakeMat || taillightMat);
    tLamp.position.set(lx, 0.60, rearZ);
    group.add(tLamp);

    if (dynamic && haloMat) {
      const halo = new THREE.Mesh(shared.headHaloGeo, haloMat);
      halo.position.set(lx, 0.58, frontZ + facingSign * 0.05);
      if (facingSign < 0) halo.rotation.y = Math.PI;
      halo.visible = false;
      halo.raycast = NO_RAYCAST;
      group.add(halo);
      halos.push(halo);
    }

    if (dynamic && wetHeadMat && wetTailMat) {
      const wh = new THREE.Mesh(shared.carWetGeo, wetHeadMat);
      wh.rotation.x = -Math.PI * 0.5;
      wh.position.set(lx, 0.018, frontZ + facingSign * 3.1);
      wh.visible = false;
      wh.raycast = NO_RAYCAST;
      group.add(wh);
      wetMeshes.push(wh);

      const wt = new THREE.Mesh(shared.carWetGeo, wetTailMat);
      wt.rotation.x = -Math.PI * 0.5;
      wt.position.set(lx, 0.018, rearZ - facingSign * 2.6);
      wt.visible = false;
      wt.raycast = NO_RAYCAST;
      group.add(wt);
      wetMeshes.push(wt);
    }
  }

  return { group, bodyMat, halos, wetMeshes };
}

function buildUrbanBus({ shared, routeTextures, headlightMat, haloMat, wetHeadMat, wetTailMat }) {
  const group = new THREE.Group();
  // Classic 1994 Italian ministerial orange (RAL 2004 arancione ministeriale) + cream upper fascia
  const orangeMat = new THREE.MeshStandardMaterial({ color: '#de6514', roughness: 0.42, metalness: 0.18 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#ebe4d4', roughness: 0.52, metalness: 0.08 });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: '#1b2634',
    emissive: '#ffcf86',
    emissiveIntensity: 0.04,
    roughness: 0.18,
    metalness: 0.35,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: '#9e1c14',
    emissive: '#ff2818',
    emissiveIntensity: 0.8,
    roughness: 0.25,
  });

  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(BUS_WIDTH_M, 1.05, BUS_LENGTH_M), orangeMat);
  lowerBody.position.y = 0.86;
  const upperBand = new THREE.Mesh(new THREE.BoxGeometry(BUS_WIDTH_M - 0.04, 0.52, BUS_LENGTH_M - 0.06), orangeMat);
  upperBand.position.y = 2.68;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(BUS_WIDTH_M - 0.12, 0.12, BUS_LENGTH_M - 0.20), creamMat);
  roof.position.y = 2.98;
  // Continuous dark-tinted cabin window band glowing softly & evenly at night (no exposed glowing corner blocks!)
  const windowCore = new THREE.Mesh(new THREE.BoxGeometry(BUS_WIDTH_M - 0.04, 1.06, BUS_LENGTH_M - 0.16), interiorMat);
  windowCore.position.y = 1.90;

  // Solid ministerial-orange corner pillars framing windshield, rear window & side windows
  const cornerPillarGeo = new THREE.BoxGeometry(0.18, 1.12, 0.22);
  for (const cx of [-BUS_WIDTH_M * 0.5 + 0.08, BUS_WIDTH_M * 0.5 - 0.08]) {
    for (const cz of [-BUS_HALF_LEN_M + 0.10, BUS_HALF_LEN_M - 0.10]) {
      const cp = new THREE.Mesh(cornerPillarGeo, orangeMat);
      cp.position.set(cx, 1.90, cz);
      group.add(cp);
    }
  }
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(BUS_WIDTH_M - 0.26, 1.12, 0.06), shared.glassMat);
  windshield.position.set(0, 1.88, BUS_HALF_LEN_M - 0.02);

  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(BUS_WIDTH_M + 0.04, 0.22, 0.18), shared.trimMat);
  bumperF.position.set(0, 0.42, BUS_HALF_LEN_M);
  const bumperR = new THREE.Mesh(new THREE.BoxGeometry(BUS_WIDTH_M + 0.04, 0.22, 0.18), shared.trimMat);
  bumperR.position.set(0, 0.42, -BUS_HALF_LEN_M);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(BUS_WIDTH_M + 0.02, 0.08, BUS_LENGTH_M + 0.01), creamMat);
  stripe.position.y = 1.36;

  // Authentic 1994 Iveco Effeuno / Menarini front grille, badge bar, wipers, wing mirrors, license plates & roof vents
  const busGrille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.32, 0.04), shared.trimMat);
  busGrille.position.set(0, 0.78, BUS_HALF_LEN_M + 0.015);
  const busBadgeBar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.05), shared.hubMat);
  busBadgeBar.position.set(0, 1.06, BUS_HALF_LEN_M + 0.015);
  const busPlateF = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.11), shared.busPlateMat);
  busPlateF.position.set(0, 0.43, BUS_HALF_LEN_M + 0.095);
  const busPlateR = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.11), shared.busPlateMat);
  busPlateR.rotation.y = Math.PI;
  busPlateR.position.set(0, 0.43, -BUS_HALF_LEN_M - 0.095);

  // Twin windshield wipers + side wing mirrors on arms
  for (const wx of [-0.48, 0.48]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.62, 0.025), shared.trimMat);
    wiper.position.set(wx, 1.60, BUS_HALF_LEN_M + 0.025);
    wiper.rotation.z = 0.22;
    group.add(wiper);
  }
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.03), shared.trimMat);
    arm.position.set(side * (BUS_WIDTH_M * 0.5 + 0.10), 2.15, BUS_HALF_LEN_M + 0.02);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.12), shared.trimMat);
    mirror.position.set(side * (BUS_WIDTH_M * 0.5 + 0.20), 2.04, BUS_HALF_LEN_M + 0.08);
    group.add(arm, mirror);
  }

  // Roof vent hatches & rear window
  for (const hz of [-2.4, 1.5]) {
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.10, 0.88), creamMat);
    hatch.position.set(0, 3.06, hz);
    group.add(hatch);
  }
  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(BUS_WIDTH_M - 0.30, 1.02, 0.06), interiorMat);
  rearWin.position.set(0, 1.90, -BUS_HALF_LEN_M + 0.02);

  group.add(
    lowerBody,
    upperBand,
    roof,
    windowCore,
    windshield,
    rearWin,
    bumperF,
    bumperR,
    stripe,
    busGrille,
    busBadgeBar,
    busPlateF,
    busPlateR
  );

  for (let pz = -4.2; pz <= 3.6; pz += 1.56) {
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.06, 0.12), orangeMat);
    pL.position.set(BUS_WIDTH_M * 0.5, 1.90, pz);
    const pR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.06, 0.12), orangeMat);
    pR.position.set(-BUS_WIDTH_M * 0.5, 1.90, pz);
    group.add(pL, pR);
  }

  // Front double-leaf folding boarding doors on curb side (-X, centered at z = +3.65)
  const doorMat = new THREE.MeshStandardMaterial({ color: '#c85810', roughness: 0.46, metalness: 0.15 });
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.02, 1.24), shared.trimMat);
  doorFrame.position.set(-BUS_WIDTH_M * 0.5 - 0.005, 1.40, 3.65);
  group.add(doorFrame);

  const doorLeafA = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.94, 0.56), doorMat);
  doorLeafA.position.set(-BUS_WIDTH_M * 0.5 - 0.03, 1.40, 3.94);
  const doorLeafB = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.94, 0.56), doorMat);
  doorLeafB.position.set(-BUS_WIDTH_M * 0.5 - 0.03, 1.40, 3.36);
  const doorGlassA = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.42), interiorMat);
  doorGlassA.position.set(0, 0.34, 0);
  doorLeafA.add(doorGlassA);
  const doorGlassB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.42), interiorMat);
  doorGlassB.position.set(0, 0.34, 0);
  doorLeafB.add(doorGlassB);
  group.add(doorLeafA, doorLeafB);

  const busWheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.30, 16);
  busWheelGeo.rotateZ(Math.PI * 0.5);
  const busHubGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.32, 12);
  busHubGeo.rotateZ(Math.PI * 0.5);
  for (const wx of [-BUS_WIDTH_M * 0.46, BUS_WIDTH_M * 0.46]) {
    for (const wz of [-3.05, 2.75]) {
      const w = new THREE.Mesh(busWheelGeo, shared.wheelMat);
      w.position.set(wx, 0.46, wz);
      const hub = new THREE.Mesh(busHubGeo, shared.hubMat);
      hub.position.set(wx, 0.46, wz);
      group.add(w, hub);
    }
  }

  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(BUS_WIDTH_M + 0.65, BUS_LENGTH_M + 0.8),
    shared.contactShadowMat
  );
  contact.rotation.x = -Math.PI * 0.5;
  contact.position.y = 0.014;
  contact.raycast = NO_RAYCAST;
  group.add(contact);

  // Authentic 1994 Italian flip-dot route fascia (1.38 x 0.32 m front; 0.94 x 0.22 m curb side)
  const routeMat = new THREE.MeshStandardMaterial({
    map: routeTextures[0],
    emissive: '#ffffff',
    emissiveMap: routeTextures[0],
    emissiveIntensity: 2.2,
    roughness: 0.25,
    metalness: 0.05,
  });
  const frontBezel = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.38, 0.04), shared.trimMat);
  frontBezel.position.set(0, 2.66, BUS_HALF_LEN_M + 0.005);
  const frontRouteBox = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.32), routeMat);
  frontRouteBox.position.set(0, 2.66, BUS_HALF_LEN_M + 0.028);
  group.add(frontBezel, frontRouteBox);

  const sideRouteBox = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.22), routeMat);
  sideRouteBox.rotation.y = -Math.PI * 0.5;
  sideRouteBox.position.set(-BUS_WIDTH_M * 0.5 - 0.02, 2.54, 2.15);
  const rearRouteBox = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.22), routeMat);
  rearRouteBox.rotation.y = Math.PI;
  rearRouteBox.position.set(0, 2.66, -BUS_HALF_LEN_M - 0.015);
  group.add(sideRouteBox, rearRouteBox);

  const halos = [];
  const wetMeshes = [];
  for (const lx of [-0.90, 0.90]) {
    const hLamp = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.16, 0.04), headlightMat);
    hLamp.position.set(lx, 0.78, BUS_HALF_LEN_M + 0.02);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.42), haloMat);
    halo.position.set(lx, 0.78, BUS_HALF_LEN_M + 0.08);
    halo.visible = false;
    halo.raycast = NO_RAYCAST;
    group.add(hLamp, halo);
    halos.push(halo);

    const wh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 7.5), wetHeadMat);
    wh.rotation.x = -Math.PI * 0.5;
    wh.position.set(lx, 0.02, BUS_HALF_LEN_M + 3.9);
    wh.visible = false;
    wh.raycast = NO_RAYCAST;
    group.add(wh);
    wetMeshes.push(wh);

    const tLamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.04), brakeMat);
    tLamp.position.set(lx, 0.86, -BUS_HALF_LEN_M - 0.02);
    group.add(tLamp);

    const wt = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 5.2), wetTailMat);
    wt.rotation.x = -Math.PI * 0.5;
    wt.position.set(lx, 0.02, -BUS_HALF_LEN_M - 2.8);
    wt.visible = false;
    wt.raycast = NO_RAYCAST;
    group.add(wt);
    wetMeshes.push(wt);
  }

  const markerMat = new THREE.MeshStandardMaterial({
    color: '#ffbe40',
    emissive: '#ffaa18',
    emissiveIntensity: 2.5,
    roughness: 0.25,
  });
  for (const mx of [-1.04, 1.04]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.05), markerMat);
    m.position.set(mx, 2.90, BUS_HALF_LEN_M + 0.01);
    group.add(m);
  }

  let currentRouteIdx = 0;
  function setRouteIndex(idx) {
    if (idx === currentRouteIdx || !routeTextures[idx]) return;
    currentRouteIdx = idx;
    routeMat.map = routeTextures[idx];
    routeMat.emissiveMap = routeTextures[idx];
    routeMat.needsUpdate = true;
  }

  function setDoorOpen(frac) {
    doorLeafA.position.z = 3.94 + frac * 0.44;
    doorLeafB.position.z = 3.36 - frac * 0.44;
  }

  return { group, routeMat, brakeMat, interiorMat, halos, wetMeshes, setRouteIndex, setDoorOpen };
}

function buildTrafficLightAssembly(haloTex, colliders) {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#3b4248', roughness: 0.55, metalness: 0.55 });
  const housingMat = new THREE.MeshStandardMaterial({ color: '#1b1e22', roughness: 0.65, metalness: 0.25 });

  const makeLens = (offHex, onHex) =>
    new THREE.MeshStandardMaterial({
      color: offHex,
      emissive: onHex,
      emissiveIntensity: 0.05,
      roughness: 0.22,
    });

  const roadMats = {
    red: makeLens('#330b08', '#ff2418'),
    amber: makeLens('#332208', '#ffaa10'),
    green: makeLens('#083318', '#14e062'),
  };
  const pedMats = {
    red: makeLens('#330b08', '#ff2418'),
    amber: makeLens('#332208', '#ffaa10'),
    green: makeLens('#083318', '#14e062'),
  };

  const makeHalo = (hex) =>
    new THREE.MeshBasicMaterial({
      map: haloTex,
      color: hex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  const roadHalos = { red: makeHalo('#ff4232'), amber: makeHalo('#ffc440'), green: makeHalo('#38ff8c') };
  const pedHalos = { red: makeHalo('#ff4232'), amber: makeHalo('#ffc440'), green: makeHalo('#38ff8c') };

  const lensGeo = new THREE.CircleGeometry(0.115, 16);
  const pedLensGeo = new THREE.CircleGeometry(0.088, 16);
  const visorGeo = new THREE.CylinderGeometry(0.125, 0.125, 0.16, 12, 1, true, -Math.PI * 0.5, Math.PI);
  visorGeo.rotateZ(Math.PI * 0.5);
  visorGeo.rotateY(Math.PI * 0.5);
  const sigHaloGeo = new THREE.PlaneGeometry(0.54, 0.54);

  function createSignalHead(mats, halos, isPed = false) {
    const head = new THREE.Group();
    const w = isPed ? 0.27 : 0.32;
    const h = isPed ? 0.72 : 0.92;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.24), housingMat);
    head.add(box);
    const ys = isPed ? [0.22, 0.0, -0.22] : [0.28, 0.0, -0.28];
    const order = ['red', 'amber', 'green'];
    for (let i = 0; i < 3; i += 1) {
      const k = order[i];
      const lens = new THREE.Mesh(isPed ? pedLensGeo : lensGeo, mats[k]);
      lens.position.set(0, ys[i], 0.124);
      const visor = new THREE.Mesh(visorGeo, housingMat);
      visor.position.set(0, ys[i] + 0.01, 0.18);
      if (isPed) visor.scale.setScalar(0.76);
      const halo = new THREE.Mesh(sigHaloGeo, halos[k]);
      halo.position.set(0, ys[i], 0.15);
      halo.raycast = NO_RAYCAST;
      if (isPed) halo.scale.setScalar(0.75);
      head.add(lens, visor, halo);
    }
    return head;
  }

  const pushPoleCollider = (x, z, r = 0.14) => {
    colliders.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
  };

  // East corner pole (near shelter & crosswalk): X = -0.35, Z = -8.7
  const eastPole = new THREE.Group();
  eastPole.position.set(-0.35, CURB_HEIGHT_M, -8.7);
  const eastPost = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 5.2, 12), poleMat);
  eastPost.position.y = 2.6;
  eastPost.castShadow = true;
  const eastArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.5, 10), poleMat);
  eastArm.rotation.z = Math.PI * 0.5;
  eastArm.position.set(1.2, 4.85, 0);
  eastPole.add(eastPost, eastArm);
  pushPoleCollider(-0.35, -8.7, 0.15);

  const overHeadSouth = createSignalHead(roadMats, roadHalos, false);
  overHeadSouth.position.set(2.15, 4.55, -0.14);
  overHeadSouth.rotation.y = Math.PI;
  const overHeadNorth = createSignalHead(roadMats, roadHalos, false);
  overHeadNorth.position.set(2.15, 4.55, 0.14);
  const poleHeadShelter = createSignalHead(roadMats, roadHalos, false);
  poleHeadShelter.position.set(0, 2.75, 0.16);
  // Mount pedestrian signal posts flanking the zebra crossing edges (Z=-12.6 and Z=-8.8), never mid-crosswalk
  const pedHeadEast = createSignalHead(pedMats, pedHalos, true);
  pedHeadEast.position.set(0.16, 2.55, -3.9);
  pedHeadEast.rotation.y = Math.PI * 0.5;
  const pedSubPostE = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 2.9, 10), poleMat);
  pedSubPostE.position.set(0, 1.45, -3.9);
  eastPole.add(overHeadSouth, overHeadNorth, poleHeadShelter, pedHeadEast, pedSubPostE);
  pushPoleCollider(-0.35, -12.6, 0.13);
  group.add(eastPole);

  // West crosswalk bulb-out corner pole: X = +7.35, Z = -12.6
  const westPole = new THREE.Group();
  westPole.position.set(ROAD_WEST_CURB_X + 0.35, CURB_HEIGHT_M, -12.6);
  const westPost = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 5.2, 12), poleMat);
  westPost.position.y = 2.6;
  westPost.castShadow = true;
  const westArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.5, 10), poleMat);
  westArm.rotation.z = Math.PI * 0.5;
  westArm.position.set(-1.2, 4.85, 0);
  const westOverHead = createSignalHead(roadMats, roadHalos, false);
  westOverHead.position.set(-2.15, 4.55, 0.14);
  const pedHeadWest = createSignalHead(pedMats, pedHalos, true);
  pedHeadWest.position.set(-0.16, 2.55, 3.8);
  pedHeadWest.rotation.y = -Math.PI * 0.5;
  const pedSubPostW = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 2.9, 10), poleMat);
  pedSubPostW.position.set(0, 1.45, 3.8);
  westPole.add(westPost, westArm, westOverHead, pedHeadWest, pedSubPostW);
  pushPoleCollider(ROAD_WEST_CURB_X + 0.35, -12.6, 0.15);
  pushPoleCollider(ROAD_WEST_CURB_X + 0.35, -8.8, 0.13);
  group.add(westPole);

  function update(signalState, emissiveGain, haloGain) {
    for (const k of ['red', 'amber', 'green']) {
      const roadOn = signalState.roadAspect === k;
      roadMats[k].emissiveIntensity = roadOn ? emissiveGain : 0.04;
      roadHalos[k].opacity = roadOn ? haloGain : 0.0;

      const pedActive =
        signalState.pedAspect === k && !(k === 'amber' && signalState.pedFlashing);
      pedMats[k].emissiveIntensity = pedActive ? emissiveGain * 0.92 : 0.04;
      pedHalos[k].opacity = pedActive ? haloGain * 0.85 : 0.0;
    }
  }

  return { group, update };
}

/**
 * Multi-cluster organic Giardin Grande plane tree (platano) replacing single low-poly sphere.
 */
function buildPlaneTree(trunkGeo, branchGeo, lobeGeo, trunkMat, leafMats) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 2.05;
  trunk.castShadow = true;
  tree.add(trunk);

  const branchSpecs = [
    { rx: 0.42, rz: 0.38, px: -0.35, pz: 0.25 },
    { rx: -0.38, rz: -0.44, px: 0.38, pz: -0.25 },
    { rx: 0.32, rz: -0.30, px: 0.24, pz: 0.30 },
  ];
  for (const b of branchSpecs) {
    const br = new THREE.Mesh(branchGeo, trunkMat);
    br.position.set(b.px, 3.85, b.pz);
    br.rotation.set(b.rx, 0, b.rz);
    tree.add(br);
  }

  const lobes = [
    { x: 0.0, y: 5.95, z: 0.0, sx: 1.55, sy: 1.15, sz: 1.50, m: 0 },
    { x: -1.25, y: 5.10, z: 0.68, sx: 1.18, sy: 0.92, sz: 1.12, m: 1 },
    { x: 1.22, y: 5.15, z: -0.62, sx: 1.20, sy: 0.96, sz: 1.15, m: 2 },
    { x: 0.50, y: 4.95, z: 1.25, sx: 1.08, sy: 0.88, sz: 1.10, m: 1 },
    { x: -0.62, y: 5.20, z: -1.18, sx: 1.14, sy: 0.90, sz: 1.06, m: 2 },
    { x: 0.85, y: 6.25, z: 0.65, sx: 1.02, sy: 0.84, sz: 0.98, m: 0 },
    { x: -0.82, y: 6.18, z: -0.58, sx: 0.98, sy: 0.82, sz: 1.02, m: 2 },
  ];
  for (const l of lobes) {
    const mesh = new THREE.Mesh(lobeGeo, leafMats[l.m]);
    mesh.position.set(l.x, l.y, l.z);
    mesh.scale.set(l.sx, l.sy, l.sz);
    mesh.castShadow = true;
    tree.add(mesh);
  }
  return tree;
}

/**
 * Fourth Scene (P8): Walkable 1994 Downtown & Bus Stop.
 */
export function createDowntownScene(renderer = null) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cedde9');
  scene.fog = new THREE.Fog('#cedde9', 52, 138);

  const envRT = createRoomEnv(scene, renderer, 0.28, 0.05);

  // Dynamic sky dome
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 32;
  skyCanvas.height = 256;
  const skyCtx = skyCanvas.getContext('2d');
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const paintSky = (topHex, midHex, horizHex) => {
    const g = skyCtx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, topHex);
    g.addColorStop(0.45, midHex);
    g.addColorStop(0.70, horizHex);
    g.addColorStop(1.0, horizHex);
    skyCtx.fillStyle = g;
    skyCtx.fillRect(0, 0, 32, 256);
    skyTex.needsUpdate = true;
  };
  paintSky('#3e84d2', '#8ec0ec', '#e5eef6');

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(120, 20, 14),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  skyDome.renderOrder = -3;
  scene.add(skyDome);

  // HDR sun disk
  const sunDiskMat = new THREE.MeshStandardMaterial({
    color: '#fff6e4',
    emissive: '#ffcf88',
    emissiveIntensity: 10.5,
    roughness: 1.0,
    fog: false,
    depthWrite: false,
  });
  const sunDisk = new THREE.Mesh(new THREE.SphereGeometry(4.0, 16, 12), sunDiskMat);
  sunDisk.renderOrder = -2;
  scene.add(sunDisk);

  // Grounded hilltop castle distant panorama (+X West backdrop)
  const castleCanvas = document.createElement('canvas');
  castleCanvas.width = 1024;
  castleCanvas.height = 320;
  const castleCtx = castleCanvas.getContext('2d');
  const castleTex = new THREE.CanvasTexture(castleCanvas);
  castleTex.colorSpace = THREE.SRGBColorSpace;
  const castleMat = new THREE.MeshBasicMaterial({
    map: castleTex,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  const castleBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(132, 38), castleMat);
  castleBackdrop.rotation.y = -Math.PI * 0.5;
  castleBackdrop.position.set(74, 15.2, -6);
  castleBackdrop.renderOrder = -1;
  scene.add(castleBackdrop);

  // Sparse dimmer high-altitude stars fitting downtown urban skyglow (r=116 stays inside skyDome=126 & farClip=140 everywhere in walkable bounds)
  const starField = createStarField({
    count: 75,
    radius: 116,
    azCenter: 0,
    azSpan: Math.PI * 2,
    minEl: 0.34,
    maxEl: 1.32,
    size: 1.5,
    opacity: 0.42,
    seed: 19941008,
    renderOrder: -2,
  });
  scene.add(starField);

  // Lighting rig
  const hemiLight = new THREE.HemisphereLight('#d9eaff', '#8e8475', 0.72);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#fff2dc', 3.1);
  sunLight.position.set(-28, 22, -20);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 92;
  sunLight.shadow.camera.left = -28;
  sunLight.shadow.camera.right = 28;
  sunLight.shadow.camera.top = 28;
  sunLight.shadow.camera.bottom = -28;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);

  const shelterPool = new THREE.PointLight('#ffbf6a', 0, 26, 1.5);
  shelterPool.position.set(-0.2, 5.4, 0.2);
  // Twin soft warm streetlamp-to-arcade fill lights along walkable portici (Z=-9.5 crosswalk end & Z=+2.5 shelter end) so closed shops never crush to #000
  const porticoBounceNorth = new THREE.PointLight('#ffbd70', 0, 18, 1.2);
  porticoBounceNorth.position.set(-3.8, 3.2, -9.5);
  const porticoBounceSouth = new THREE.PointLight('#ffbd70', 0, 18, 1.2);
  porticoBounceSouth.position.set(-3.8, 3.2, 2.5);
  // Downward hooded streetlamp SpotLight focuses sodium-vapor pool onto zebra crosswalk & asphalt instead of upper walls
  const crosswalkPool = new THREE.SpotLight('#ffbf6a', 0, 24, Math.PI * 0.44, 0.80, 1.4);
  crosswalkPool.position.set(3.5, 5.6, -10.8);
  crosswalkPool.target.position.set(3.5, 0.0, -10.8);
  scene.add(shelterPool, porticoBounceNorth, porticoBounceSouth, crosswalkPool, crosswalkPool.target);

  // Procedural textures (repeat counts scaled cleanly to 196 m road/sidewalk length)
  const sidewalkTex = createPiasentinaSidewalkTexture();
  sidewalkTex.repeat.set(3, 28);
  const curbTex = createGraniteCurbTexture(98, 1);
  const curbBulbTex = createGraniteCurbTexture(2, 1);
  const asphaltTex = createUrbanAsphaltTexture();
  asphaltTex.repeat.set(1, 24.5);
  const busBayTex = createBusBayMarkingTexture();
  const pedSignTex = createPedCrossingSignTexture();
  const carPlateTex = createLicensePlateTexture('UD 714285');
  const busPlateTex = createLicensePlateTexture('UD 482910');
  const wetStreakTex = createWetStreakTexture();
  const haloTex = createGlowHaloTexture();
  const timetableTex = createTimetableTexture();
  const pocketTex = createPocketTimetableTexture();
  const routeTextures = createBusRouteDisplayTextures();
  const fermataTex = createFermataSignTexture();
  const plaqueTex = createStreetPlaqueTexture();
  const tabacchiTex = createTabacchiSignTexture();
  const extraTextures = [];

  const shared = createSharedVehicleAssets({ carPlateTex, busPlateTex, withFlatShadows: true });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fff9ec',
    emissive: '#fff2d2',
    emissiveIntensity: 0.65,
    roughness: 0.18,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#8f1b14',
    emissive: '#ff2818',
    emissiveIntensity: 0.7,
    roughness: 0.24,
  });
  const headHaloMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    color: '#fff4da',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wetHeadMat = new THREE.MeshBasicMaterial({
    map: wetStreakTex,
    color: '#fff0d0',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wetTailMat = new THREE.MeshBasicMaterial({
    map: wetStreakTex,
    color: '#ff3420',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wetStreetMat = new THREE.MeshBasicMaterial({
    map: wetStreakTex,
    color: '#ffbe6a',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Ground: 2-lane roadway + recessed asphalt parallel-parking bay (X in [7.0, 9.1]) + sidewalks & crosswalk bulb-out
  // Zero envMapIntensity prevents RoomEnvironment softboxes from casting fake reflections on wet night asphalt
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.84,
    metalness: 0.04,
    envMapIntensity: 0.0,
  });
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WEST_CURB_X - ROAD_EAST_CURB_X, 196), roadMat);
  roadMesh.rotation.x = -Math.PI * 0.5;
  roadMesh.position.set(3.5, 0.0, 0);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  // Dedicated asphalt apron for West promenade parallel-parking bay (no cars on sidewalk!)
  const bayMat = new THREE.MeshStandardMaterial({ color: '#33363c', roughness: 0.86, metalness: 0.04, envMapIntensity: 0.0 });
  const bayApron = new THREE.Mesh(new THREE.PlaneGeometry(WEST_BAY_CURB_X - ROAD_WEST_CURB_X + 0.1, 196), bayMat);
  bayApron.rotation.x = -Math.PI * 0.5;
  bayApron.position.set((ROAD_WEST_CURB_X + WEST_BAY_CURB_X) * 0.5, -0.002, 0);
  bayApron.receiveShadow = true;
  scene.add(bayApron);

  // High-contrast road markings material shared across zebra stripes, stop lines, and parking bay edge
  const stripeMat = new THREE.MeshStandardMaterial({
    color: '#ecece4',
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const [zStart, zEnd] of [[-48, BULB_Z_MIN - 0.3], [BULB_Z_MAX + 0.3, 48]]) {
    const len = zEnd - zStart;
    const bayEdge = new THREE.Mesh(new THREE.PlaneGeometry(0.12, len), stripeMat);
    bayEdge.rotation.x = -Math.PI * 0.5;
    bayEdge.position.set(ROAD_WEST_CURB_X + 0.06, 0.005, (zStart + zEnd) * 0.5);
    scene.add(bayEdge);
  }

  const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.88, metalness: 0.02 });
  const curbSideMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.80 });
  const curbBulbSideMat = new THREE.MeshStandardMaterial({ map: curbBulbTex, roughness: 0.80 });
  const plainStoneMat = new THREE.MeshStandardMaterial({ color: '#b4afa4', roughness: 0.82 });
  const longCurbMats = [curbSideMat, curbSideMat, plainStoneMat, plainStoneMat, plainStoneMat, plainStoneMat];
  const bulbCurbMats = [curbBulbSideMat, curbBulbSideMat, plainStoneMat, plainStoneMat, plainStoneMat, plainStoneMat];

  // East Portici sidewalk (extends back under the arcade to X = -5.1 and all the way to horizon closure)
  const eastSidewalk = new THREE.Mesh(new THREE.BoxGeometry(5.2, CURB_HEIGHT_M, 196), sidewalkMat);
  eastSidewalk.position.set(-2.6, CURB_HEIGHT_M * 0.5, 0);
  eastSidewalk.receiveShadow = true;
  const eastCurb = new THREE.Mesh(new THREE.BoxGeometry(0.18, CURB_HEIGHT_M + 0.004, 196), longCurbMats);
  eastCurb.position.set(-0.09, CURB_HEIGHT_M * 0.5, 0);
  eastCurb.receiveShadow = true;

  // West Giardin Grande promenade (X in [9.1, 11.6]) + crosswalk curb bulb-out (X in [7.0, 9.1], Z in [-13.2, -8.4])
  const westSidewalk = new THREE.Mesh(new THREE.BoxGeometry(2.5, CURB_HEIGHT_M, 196), sidewalkMat);
  westSidewalk.position.set(WEST_BAY_CURB_X + 1.25, CURB_HEIGHT_M * 0.5, 0);
  westSidewalk.receiveShadow = true;
  const westBayCurb = new THREE.Mesh(new THREE.BoxGeometry(0.18, CURB_HEIGHT_M + 0.004, 196), longCurbMats);
  westBayCurb.position.set(WEST_BAY_CURB_X + 0.09, CURB_HEIGHT_M * 0.5, 0);
  westBayCurb.receiveShadow = true;

  const bulbW = WEST_BAY_CURB_X - ROAD_WEST_CURB_X;
  const bulbL = BULB_Z_MAX - BULB_Z_MIN;
  const bulbMidZ = (BULB_Z_MIN + BULB_Z_MAX) * 0.5;
  const westBulb = new THREE.Mesh(new THREE.BoxGeometry(bulbW, CURB_HEIGHT_M, bulbL), sidewalkMat);
  westBulb.position.set(ROAD_WEST_CURB_X + bulbW * 0.5, CURB_HEIGHT_M * 0.5, bulbMidZ);
  westBulb.receiveShadow = true;
  const westBulbCurb = new THREE.Mesh(new THREE.BoxGeometry(0.18, CURB_HEIGHT_M + 0.004, bulbL + 0.02), bulbCurbMats);
  westBulbCurb.position.set(ROAD_WEST_CURB_X + 0.09, CURB_HEIGHT_M * 0.5, bulbMidZ);
  scene.add(eastSidewalk, eastCurb, westSidewalk, westBayCurb, westBulb, westBulbCurb);

  // Giardin Grande lawn beyond balustrade
  const lawnMat = new THREE.MeshStandardMaterial({ color: '#557548', roughness: 0.96 });
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(82, 196), lawnMat);
  lawn.rotation.x = -Math.PI * 0.5;
  lawn.position.set(52, 0.08, 0);
  lawn.receiveShadow = true;
  scene.add(lawn);

  // Zebra crosswalk stripes & stop lines (shared stripe geometry)
  const cwLength = CROSSWALK_Z_MAX - CROSSWALK_Z_MIN;
  const cwCenterZ = (CROSSWALK_Z_MIN + CROSSWALK_Z_MAX) * 0.5;
  const stripeGeo = new THREE.PlaneGeometry(0.54, cwLength);
  for (let i = 0; i < 6; i += 1) {
    const sx = 0.65 + i * 1.14;
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.rotation.x = -Math.PI * 0.5;
    stripe.position.set(sx, 0.007, cwCenterZ);
    stripe.receiveShadow = true;
    scene.add(stripe);
  }
  const stopLineGeo = new THREE.PlaneGeometry(3.15, 0.36);
  const nearStopLine = new THREE.Mesh(stopLineGeo, stripeMat);
  nearStopLine.rotation.x = -Math.PI * 0.5;
  nearStopLine.position.set(1.75, 0.007, NEAR_STOP_LINE_Z);
  const farStopLine = new THREE.Mesh(stopLineGeo, stripeMat);
  farStopLine.rotation.x = -Math.PI * 0.5;
  farStopLine.position.set(5.25, 0.007, FAR_STOP_LINE_Z);
  scene.add(nearStopLine, farStopLine);

  // Iconic 1990s Italian yellow BUS curb bay road marking + gutter storm drains + asphalt manholes
  const busBayMat = new THREE.MeshStandardMaterial({
    map: busBayTex,
    transparent: true,
    roughness: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const busBayMark = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 11.4), busBayMat);
  busBayMark.rotation.x = -Math.PI * 0.5;
  busBayMark.position.set(1.26, 0.009, -2.5);
  scene.add(busBayMark);

  const grateMat = new THREE.MeshStandardMaterial({ color: '#2b2f35', roughness: 0.65, metalness: 0.55 });
  const grateGeo = new THREE.BoxGeometry(0.32, 0.014, 0.52);
  for (const gz of [-14.8, -5.2, 5.4]) {
    const grate = new THREE.Mesh(grateGeo, grateMat);
    grate.position.set(0.22, 0.005, gz);
    scene.add(grate);
  }
  const manholeGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.012, 16);
  for (const mz of [-4.2, 11.4]) {
    const mh = new THREE.Mesh(manholeGeo, grateMat);
    mh.position.set(3.5, 0.004, mz);
    scene.add(mh);
  }

  const colliders = [];

  // Authentic 3D downtown Portici Arcade + 7 unique 1994 shopfronts (recessed shop wall X = -5.0, stone piers X = -3.45)
  const shopKinds = [
    { z: -24, kind: 'libreria', wall: '#d6b489', shutter: '#355644' },
    { z: -16, kind: 'edicola', wall: '#cc9d7c', shutter: '#4d3a2c' },
    { z: -8, kind: 'farmacia', wall: '#ded4c2', shutter: '#2f5946' },
    { z: 0, kind: 'tabacchi', wall: '#d9b587', shutter: '#445a6e' },
    { z: 8, kind: 'panificio', wall: '#d4a67f', shutter: '#573d2c' },
    { z: 16, kind: 'gelateria', wall: '#dfd0b4', shutter: '#345542' },
    { z: 24, kind: 'bar', wall: '#cca380', shutter: '#3d4c5c' },
  ];
  const shopGlowMats = [];
  const upperGlowMats = [];
  const shopFrontMeshes = [];
  const roofMat = new THREE.MeshStandardMaterial({ color: '#8f4732', roughness: 0.90 });
  const porticoStoneMat = new THREE.MeshStandardMaterial({ color: '#cfc6b5', roughness: 0.84 });
  const porticoCeilMat = new THREE.MeshStandardMaterial({ color: '#dfd6c6', roughness: 0.90 });
  const porticoLampMat = new THREE.MeshStandardMaterial({
    color: '#fff1d4',
    emissive: '#ffcf86',
    emissiveIntensity: 0.12,
    roughness: 0.3,
  });

  // Recessed portico ceiling soffit spanning all bays
  const porticoCeiling = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 56), porticoCeilMat);
  porticoCeiling.position.set(-4.2, CURB_HEIGHT_M + 3.68, 0);
  scene.add(porticoCeiling);

  // Portico colonnade stone piers every 4.0 m along Z with REAL 3D extruded Venetian segmental stone arches!
  const pierGeo = new THREE.BoxGeometry(0.42, 2.94, 0.42);
  const pierBaseGeo = new THREE.BoxGeometry(0.50, 0.36, 0.50);
  const pierCapGeo = new THREE.BoxGeometry(0.54, 0.16, 0.54);
  const archSpanGeo = (() => {
    const halfSpan = 1.79;
    const rise = 0.56;
    const R = (halfSpan * halfSpan + rise * rise) / (2 * rise);
    const cy = rise - R;
    const thetaR = Math.atan2(-cy, halfSpan);
    const thetaL = Math.PI - thetaR;
    const shape = new THREE.Shape();
    shape.moveTo(-halfSpan, 0);
    shape.absarc(0, cy, R, thetaL, thetaR, true);
    shape.lineTo(halfSpan, 1.02);
    shape.lineTo(-halfSpan, 1.02);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.40, bevelEnabled: false, curveSegments: 14 });
    g.translate(0, 0, -0.20);
    g.rotateY(Math.PI * 0.5);
    return g;
  })();
  const archKeyGeo = new THREE.BoxGeometry(0.44, 0.28, 0.28);
  const porticoLampGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const lampStemGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6);

  for (let pz = -28; pz <= 28; pz += 4) {
    const pier = new THREE.Mesh(pierGeo, porticoStoneMat);
    pier.position.set(-3.45, CURB_HEIGHT_M + 1.47, pz);
    pier.castShadow = true;
    pier.receiveShadow = true;
    const base = new THREE.Mesh(pierBaseGeo, plainStoneMat);
    base.position.set(-3.45, CURB_HEIGHT_M + 0.18, pz);
    const cap = new THREE.Mesh(pierCapGeo, porticoStoneMat);
    cap.position.set(-3.45, CURB_HEIGHT_M + 2.94, pz);
    scene.add(pier, base, cap);

    if (pz >= -16 && pz <= 12) {
      colliders.push({ minX: -3.72, maxX: -3.18, minZ: pz - 0.27, maxZ: pz + 0.27 });
    }

    if (pz < 28) {
      const spandrel = new THREE.Mesh(archSpanGeo, porticoStoneMat);
      spandrel.position.set(-3.45, CURB_HEIGHT_M + 2.94, pz + 2);
      spandrel.castShadow = true;
      spandrel.receiveShadow = true;
      const keystone = new THREE.Mesh(archKeyGeo, plainStoneMat);
      keystone.position.set(-3.43, CURB_HEIGHT_M + 3.55, pz + 2);
      const stem = new THREE.Mesh(lampStemGeo, shared.trimMat);
      stem.position.set(-4.22, CURB_HEIGHT_M + 3.55, pz + 2);
      const lamp = new THREE.Mesh(porticoLampGeo, porticoLampMat);
      lamp.position.set(-4.22, CURB_HEIGHT_M + 3.40, pz + 2);
      scene.add(spandrel, keystone, stem, lamp);
    }
  }

  const groundBayGeo = new THREE.BoxGeometry(0.4, 3.7, 7.96);
  const upperBayGeo = new THREE.BoxGeometry(1.70, 7.2, 7.98);
  const eaveGeo = new THREE.BoxGeometry(0.85, 0.24, 8.02);
  const pitchedRoofGeo = new THREE.CylinderGeometry(1.32, 1.32, 7.98, 3);
  pitchedRoofGeo.rotateX(-Math.PI * 0.5);
  const chimneyGeo = new THREE.BoxGeometry(0.55, 1.15, 0.55);
  const balconyDeckGeo = new THREE.BoxGeometry(0.45, 0.12, 1.65);
  const balconyRailGeo = new THREE.BoxGeometry(0.05, 0.78, 1.62);
  const ironMat = new THREE.MeshStandardMaterial({ color: '#24272b', roughness: 0.58, metalness: 0.62 });
  const chimneyMat = new THREE.MeshStandardMaterial({ color: '#a86952', roughness: 0.90 });
  const awningGeo = new THREE.BoxGeometry(0.72, 0.05, 3.85);
  const awningColors = { bar: '#7a2522', gelateria: '#2a6875', panificio: '#8c4e24', edicola: '#2e5740' };

  for (let idx = 0; idx < shopKinds.length; idx += 1) {
    const bay = shopKinds[idx];
    const { map: shopTex, emissiveMap: shopEmissiveTex } = createShopfrontTextures(bay.kind);
    extraTextures.push(shopTex, shopEmissiveTex);
    const shopFaceMat = new THREE.MeshStandardMaterial({
      map: shopTex,
      emissive: '#fff2dc',
      emissiveMap: shopEmissiveTex,
      emissiveIntensity: 0.06,
      roughness: 0.72,
    });
    const shopSideMat = new THREE.MeshStandardMaterial({ color: bay.wall, roughness: 0.88 });
    shopGlowMats.push(shopFaceMat);

    // Multi-material BoxGeometry: index 0 (+X street face) displays crisp vitrine; side caps stay clean plaster
    const groundBay = new THREE.Mesh(groundBayGeo, [
      shopFaceMat,
      shopSideMat,
      shopSideMat,
      shopSideMat,
      shopSideMat,
      shopSideMat,
    ]);
    groundBay.position.set(-5.05, CURB_HEIGHT_M + 1.85, bay.z);
    groundBay.receiveShadow = true;
    scene.add(groundBay);
    shopFrontMeshes.push(groundBay);

    if (awningColors[bay.kind]) {
      const awnMat = new THREE.MeshStandardMaterial({ color: awningColors[bay.kind], roughness: 0.85 });
      const awning = new THREE.Mesh(awningGeo, awnMat);
      awning.position.set(-4.52, CURB_HEIGHT_M + 2.74, bay.z - 0.95);
      awning.rotation.z = -0.34;
      scene.add(awning);
    }

    const upperTex = createPalazzoUpperTexture(bay.wall, bay.shutter);
    const upperEmissiveTex = createPalazzoUpperEmissiveTexture(idx + 1);
    extraTextures.push(upperTex, upperEmissiveTex);
    const upperFaceMat = new THREE.MeshStandardMaterial({
      map: upperTex,
      emissive: '#ffcb80',
      emissiveMap: upperEmissiveTex,
      emissiveIntensity: 0.0,
      roughness: 0.88,
    });
    upperGlowMats.push(upperFaceMat);
    const upperBay = new THREE.Mesh(upperBayGeo, [
      upperFaceMat,
      shopSideMat,
      shopSideMat,
      shopSideMat,
      shopSideMat,
      shopSideMat,
    ]);
    upperBay.position.set(-4.15, CURB_HEIGHT_M + 7.42, bay.z);
    upperBay.castShadow = true;
    scene.add(upperBay);

    const eave = new THREE.Mesh(eaveGeo, roofMat);
    eave.position.set(-3.12, CURB_HEIGHT_M + 11.08, bay.z);
    scene.add(eave);

    // Pitched Friulian terracotta roofline + occasional brick chimney & Juliet balcony
    const pitched = new THREE.Mesh(pitchedRoofGeo, roofMat);
    pitched.position.set(-4.15, CURB_HEIGHT_M + 11.42, bay.z);
    pitched.scale.set(1.0, 0.58, 1.0);
    scene.add(pitched);

    if (idx % 2 === 1) {
      const chim = new THREE.Mesh(chimneyGeo, chimneyMat);
      chim.position.set(-4.10, CURB_HEIGHT_M + 12.65, bay.z + 1.4);
      scene.add(chim);

      const balDeck = new THREE.Mesh(balconyDeckGeo, plainStoneMat);
      balDeck.position.set(-3.16, CURB_HEIGHT_M + 6.95, bay.z);
      const balRail = new THREE.Mesh(balconyRailGeo, ironMat);
      balRail.position.set(-2.98, CURB_HEIGHT_M + 7.38, bay.z);
      scene.add(balDeck, balRail);
    }
  }

  // Distant urban boulevard horizon closure (North & South palazzi + skyline silhouettes fading into fog, clear of traffic wraps)
  const farPalazzoMat = new THREE.MeshStandardMaterial({ color: '#c8b498', roughness: 0.92 });
  const farPalazzoMat2 = new THREE.MeshStandardMaterial({ color: '#b79e82', roughness: 0.92 });
  for (const hz of [-46, 46]) {
    const extBuilding = new THREE.Mesh(new THREE.BoxGeometry(3.2, 11.4, 36), hz < 0 ? farPalazzoMat : farPalazzoMat2);
    extBuilding.position.set(-4.9, CURB_HEIGHT_M + 5.7, hz);
    const extRoof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.9, 36.2), roofMat);
    extRoof.position.set(-4.9, CURB_HEIGHT_M + 11.8, hz);
    scene.add(extBuilding, extRoof);
  }
  const skylineMat = new THREE.MeshStandardMaterial({ color: '#9c968b', roughness: 0.95 });
  for (const endZ of [-84, 84]) {
    // Grounded foundations extending slightly below road y=0 so distant boulevard closure buildings never float
    const blockA = new THREE.Mesh(new THREE.BoxGeometry(22, 14.4, 8), skylineMat);
    blockA.position.set(-8, 7.0, endZ);
    const roofA = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.8, 8.6), roofMat);
    roofA.position.set(-8, 14.6, endZ);
    const blockB = new THREE.Mesh(new THREE.BoxGeometry(18, 11.4, 8), farPalazzoMat2);
    blockB.position.set(14, 5.5, endZ + (endZ < 0 ? -4 : 4));
    const roofB = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.8, 8.6), roofMat);
    roofB.position.set(14, 11.6, endZ + (endZ < 0 ? -4 : 4));
    scene.add(blockA, roofA, blockB, roofB);
  }

  // Marble PIAZZA I° MAGGIO street plaque mounted on the crosswalk portico pier
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(0.66, 0.25),
    new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.65 })
  );
  plaque.rotation.y = Math.PI * 0.5;
  plaque.position.set(-3.23, CURB_HEIGHT_M + 3.35, -10.0);
  scene.add(plaque);

  // Iconic luminous emerald-green Italian Pharmacy Cross HDR beacon (always ON, including farmacia di turno at night)
  const pharmacyMat = new THREE.MeshStandardMaterial({
    color: '#049e38',
    emissive: '#00e632',
    emissiveIntensity: 2.2,
    roughness: 0.22,
  });
  const pharmGroup = new THREE.Group();
  pharmGroup.position.set(-2.78, CURB_HEIGHT_M + 3.32, -7.8);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.08), pharmacyMat);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.08), pharmacyMat);
  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 0.07), shared.trimMat);
  crossArm.position.x = -0.38;
  const pharmHaloMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    color: '#2aff88',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const pharmHalo = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), pharmHaloMat);

  // Period-accurate 1990s Italian Farmacia green-LED alternating clock / thermometer box beneath cross
  const pharmLedCanvas = document.createElement('canvas');
  pharmLedCanvas.width = 192;
  pharmLedCanvas.height = 72;
  const pharmLedCtx = pharmLedCanvas.getContext('2d');
  const pharmLedTex = new THREE.CanvasTexture(pharmLedCanvas);
  pharmLedTex.colorSpace = THREE.SRGBColorSpace;
  let lastPharmLedStr = '';
  function paintPharmLed(text) {
    if (!pharmLedCtx || text === lastPharmLedStr) return;
    lastPharmLedStr = text;
    pharmLedCtx.fillStyle = '#061109';
    pharmLedCtx.fillRect(0, 0, 192, 72);
    pharmLedCtx.strokeStyle = '#183622';
    pharmLedCtx.lineWidth = 4;
    pharmLedCtx.strokeRect(3, 3, 186, 66);
    pharmLedCtx.fillStyle = '#36ff6e';
    pharmLedCtx.font = 'bold 42px monospace';
    pharmLedCtx.textAlign = 'center';
    pharmLedCtx.textBaseline = 'middle';
    pharmLedCtx.fillText(text, 96, 38);
    pharmLedTex.needsUpdate = true;
  }
  paintPharmLed('11:15');
  const pharmLedBox = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.08), shared.trimMat);
  pharmLedBox.position.set(0, -0.49, 0);
  const pharmLedStrut = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.05), shared.trimMat);
  pharmLedStrut.position.set(0, -0.36, 0);
  const pharmLedMat = new THREE.MeshStandardMaterial({
    map: pharmLedTex,
    emissive: '#ffffff',
    emissiveMap: pharmLedTex,
    emissiveIntensity: 1.5,
    roughness: 0.28,
  });
  const pharmLedFront = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.17), pharmLedMat);
  pharmLedFront.position.set(0, -0.49, 0.043);
  const pharmLedBack = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.17), pharmLedMat);
  pharmLedBack.rotation.y = Math.PI;
  pharmLedBack.position.set(0, -0.49, -0.043);

  pharmGroup.add(crossV, crossH, crossArm, pharmHalo, pharmLedBox, pharmLedStrut, pharmLedFront, pharmLedBack);
  scene.add(pharmGroup);

  // Classic Italian blue Tabacchi "T" blade sign projecting from Bar Tabacchi portico
  const tabacchiSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.72, 0.09),
    new THREE.MeshStandardMaterial({
      map: tabacchiTex,
      emissive: '#9ec4ff',
      emissiveMap: tabacchiTex,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    })
  );
  tabacchiSign.position.set(-2.90, CURB_HEIGHT_M + 3.25, 2.4);
  scene.add(tabacchiSign);

  // Authentic 1994 Italian ATM Pensilina (tubular dark-green steel + curved smoked-bronze plexiglass vault roof)
  // Critical: depthWrite: false on all transparent shelter glass so tDepthOD stays accurate for seated acuity/CoC!
  const shelterSteelMat = new THREE.MeshStandardMaterial({ color: '#243a34', roughness: 0.44, metalness: 0.62 });
  const shelterGlassMat = new THREE.MeshStandardMaterial({
    color: '#c8dce6',
    roughness: 0.14,
    metalness: 0.22,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const smokedRoofMat = new THREE.MeshStandardMaterial({
    color: '#5c4430',
    roughness: 0.24,
    metalness: 0.15,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const benchMetalMat = new THREE.MeshStandardMaterial({ color: '#c4521c', roughness: 0.46, metalness: 0.32 });
  const aluFrameMat = new THREE.MeshStandardMaterial({ color: '#b4bcc4', roughness: 0.36, metalness: 0.72 });

  const shelter = new THREE.Group();
  shelter.position.set(-1.78, CURB_HEIGHT_M, 0.35);

  // Curved 1990s smoked-plexiglass barrel-vault canopy arching OVER matching curved steel arch ribs & gutter rails
  const vaultGeo = new THREE.CylinderGeometry(1.15, 1.15, 3.64, 18, 1, true, -Math.PI * 0.28, Math.PI * 0.56);
  vaultGeo.rotateX(-Math.PI * 0.5);
  const vaultMesh = new THREE.Mesh(vaultGeo, smokedRoofMat);
  vaultMesh.position.set(0.06, 1.65, 0);
  shelter.add(vaultMesh);

  const archRibGeo = new THREE.TorusGeometry(1.135, 0.026, 8, 18, Math.PI * 0.56);
  const tieBarGeo = new THREE.BoxGeometry(1.75, 0.05, 0.05);
  const gutterRailGeo = new THREE.BoxGeometry(0.065, 0.065, 3.66);
  const rearPostGeo = new THREE.CylinderGeometry(0.042, 0.045, 2.38, 10);
  for (const rz of [-1.78, 0.0, 1.78]) {
    const archRib = new THREE.Mesh(archRibGeo, shelterSteelMat);
    archRib.position.set(0.06, 1.65, rz);
    archRib.rotation.z = Math.PI * 0.22;
    const rib = new THREE.Mesh(tieBarGeo, shelterSteelMat);
    rib.position.set(0.06, 2.375, rz);
    rib.castShadow = true;
    const post = new THREE.Mesh(rearPostGeo, shelterSteelMat);
    post.position.set(-0.62, 1.19, rz);
    post.castShadow = true;
    shelter.add(archRib, rib, post);
  }
  const frontGutter = new THREE.Mesh(gutterRailGeo, shelterSteelMat);
  frontGutter.position.set(0.06 + 0.874, 2.375, 0);
  const rearGutter = new THREE.Mesh(gutterRailGeo, shelterSteelMat);
  rearGutter.position.set(0.06 - 0.874, 2.375, 0);
  shelter.add(frontGutter, rearGutter);

  // Under-canopy recessed fluorescent light bar illuminating bench & timetable at dusk/night
  const shelterLampMat = new THREE.MeshStandardMaterial({
    color: '#f5f2e8',
    emissive: '#ffe4b5',
    emissiveIntensity: 0.08,
    roughness: 0.25,
  });
  const shelterLampCase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 1.28), aluFrameMat);
  shelterLampCase.position.set(0.06, 2.35, -0.25);
  const shelterLampTube = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 1.20), shelterLampMat);
  shelterLampTube.position.set(0.06, 2.325, -0.25);
  shelter.add(shelterLampCase, shelterLampTube);
  const backGlass = new THREE.Mesh(new THREE.BoxGeometry(0.025, 2.12, 3.48), shelterGlassMat);
  backGlass.position.set(-0.62, 1.22, 0);
  const northGlass = new THREE.Mesh(new THREE.BoxGeometry(1.26, 2.12, 0.025), shelterGlassMat);
  northGlass.position.set(0.02, 1.22, 1.78);
  const northFrontPost = new THREE.Mesh(rearPostGeo, shelterSteelMat);
  northFrontPost.position.set(0.65, 1.20, 1.78);
  northFrontPost.castShadow = true;
  shelter.add(backGlass, northGlass, northFrontPost);

  // Classic 1994 Italian tubular metal bench with 3 contoured slats & armrests (north half)
  const seatSlatGeo = new THREE.BoxGeometry(0.11, 0.032, 1.62);
  for (let s = 0; s < 3; s += 1) {
    const slat = new THREE.Mesh(seatSlatGeo, benchMetalMat);
    slat.position.set(-0.42 + s * 0.13, 0.45, 0.58);
    slat.castShadow = true;
    shelter.add(slat);
  }
  const backSlatGeo = new THREE.BoxGeometry(0.03, 0.12, 1.62);
  for (let s = 0; s < 2; s += 1) {
    const backSlat = new THREE.Mesh(backSlatGeo, benchMetalMat);
    backSlat.position.set(-0.52, 0.68 + s * 0.15, 0.58);
    shelter.add(backSlat);
  }
  const benchLegGeo = new THREE.BoxGeometry(0.38, 0.44, 0.055);
  const benchArmGeo = new THREE.BoxGeometry(0.36, 0.04, 0.04);
  const benchStrutGeo = new THREE.BoxGeometry(0.035, 0.20, 0.035);
  for (const lz of [-0.12, 1.28]) {
    const leg = new THREE.Mesh(benchLegGeo, shelterSteelMat);
    leg.position.set(-0.30, 0.22, lz);
    const arm = new THREE.Mesh(benchArmGeo, shelterSteelMat);
    arm.position.set(-0.32, 0.62, lz);
    const armFront = new THREE.Mesh(benchStrutGeo, shelterSteelMat);
    armFront.position.set(-0.16, 0.52, lz);
    const armBack = new THREE.Mesh(benchStrutGeo, shelterSteelMat);
    armBack.position.set(-0.48, 0.52, lz);
    shelter.add(leg, arm, armFront, armBack);
  }

  // Compact 1994 ATM A4/A3 metal-framed timetable case (0.30 x 0.42 m — authentic small tabular print!)
  const ttBacking = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.47, 0.35), aluFrameMat);
  ttBacking.position.set(-0.575, 1.44, -0.96);
  const timetableMat = new THREE.MeshStandardMaterial({
    map: timetableTex,
    emissive: '#fff4dc',
    emissiveMap: timetableTex,
    emissiveIntensity: 0.0,
    roughness: 0.42,
  });
  const timetableFace = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.42), timetableMat);
  timetableFace.rotation.y = Math.PI * 0.5;
  timetableFace.position.set(-0.548, 1.44, -0.96);
  shelter.add(ttBacking, timetableFace);

  // Classic municipal hollow galvanized trash bin (cestino) mounted off rear post (open top, solid bottom)
  const binPost = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.88, 8), shelterSteelMat);
  binPost.position.set(0.54, 0.44, 2.27);
  const binBracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.12), shelterSteelMat);
  binBracket.position.set(0.54, 0.68, 2.20);
  const binOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.145, 0.46, 16, 1, true), aluFrameMat);
  binOuter.position.set(0.54, 0.64, 2.04);
  binOuter.castShadow = true;
  const binInnerMat = new THREE.MeshStandardMaterial({ color: '#14171a', roughness: 0.95, side: THREE.BackSide });
  const binInner = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.138, 0.45, 16, 1, true), binInnerMat);
  binInner.position.set(0.54, 0.64, 2.04);
  const binFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.02, 14), shared.trimMat);
  binFloor.position.set(0.54, 0.42, 2.04);
  const binRim = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.014, 8, 18), shelterSteelMat);
  binRim.rotation.x = Math.PI * 0.5;
  binRim.position.set(0.54, 0.87, 2.04);
  shelter.add(binPost, binBracket, binOuter, binInner, binFloor, binRim);

  scene.add(shelter);

  // Full shelter colliders (back wall, north glass, north front post + trash bin + rear post, bench)
  colliders.push(
    { minX: -2.52, maxX: -2.28, minZ: -1.48, maxZ: 2.22 }, // Back wall & timetable post
    { minX: -2.44, maxX: -1.06, minZ: 2.04, maxZ: 2.24 }, // North glass windbreak
    { minX: -1.42, maxX: -1.04, minZ: 2.00, maxZ: 2.70 }, // North front post, trash bin & rear post
    { minX: -2.42, maxX: -1.84, minZ: 0.10, maxZ: 1.76 } // Shelter bench
  );

  // Classic yellow/blue FERMATA palina pole south of shelter (pole terminates cleanly into bottom clamp, zero pass-through)
  const fermataPole = new THREE.Group();
  fermataPole.position.set(-0.45, CURB_HEIGHT_M, -2.55);
  const fPost = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 2.12, 10), shelterSteelMat);
  fPost.position.y = 1.06;
  fPost.castShadow = true;
  const fClamp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.068), shelterSteelMat);
  fClamp.position.set(0, 2.10, 0);
  fClamp.rotation.y = 0.28;
  const fSignMat = new THREE.MeshStandardMaterial({ map: fermataTex, roughness: 0.45 });
  const fSign = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.04), fSignMat);
  fSign.position.set(0, 2.38, 0);
  fSign.rotation.y = 0.28;
  fermataPole.add(fPost, fClamp, fSign);
  scene.add(fermataPole);
  colliders.push({ minX: -0.59, maxX: -0.31, minZ: -2.69, maxZ: -2.41 });

  // Pickable Folded Pocket Timetable + ATM Bus Ticket resting on bench (both standing & seated!)
  const pocketFaceMat = new THREE.MeshStandardMaterial({ map: pocketTex, roughness: 0.78 });
  const pocketBackMat = new THREE.MeshStandardMaterial({ color: '#dcd5c3', roughness: 0.85 });
  const pocketEdgeMat = new THREE.MeshStandardMaterial({ color: '#c4bca8', roughness: 0.85 });
  const pocketMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.005, 0.11), [
    pocketEdgeMat,
    pocketEdgeMat,
    pocketFaceMat,
    pocketBackMat,
    pocketEdgeMat,
    pocketEdgeMat,
  ]);
  pocketMesh.position.set(-2.02, CURB_HEIGHT_M + 0.472, 0.46);
  pocketMesh.rotation.y = 0.26;
  pocketMesh.castShadow = true;
  pocketMesh.updateMatrixWorld(true);
  scene.add(pocketMesh);

  const pickables = [
    {
      id: 'pocket_timetable',
      mesh: pocketMesh,
      restPosition: pocketMesh.position.clone(),
      restQuaternion: pocketMesh.quaternion.clone(),
      defaultHoldZ: 0.24,
      maxHoldZ: 0.56,
      halfDepth: 0.06,
      occluderRadius: 0.075,
    },
  ];

  // Giardin Grande classical open stone balustrade (plinth + coping rail + instanced stone balusters) + gravel promenade & benches
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#cfc7b8', roughness: 0.86 });
  const balPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 112), stoneMat);
  balPlinth.position.set(11.45, CURB_HEIGHT_M + 0.14, 0);
  balPlinth.castShadow = true;
  balPlinth.receiveShadow = true;
  const balCoping = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 112), stoneMat);
  balCoping.position.set(11.45, CURB_HEIGHT_M + 0.86, 0);
  balCoping.castShadow = true;
  scene.add(balPlinth, balCoping);

  const balPierGeo = new THREE.BoxGeometry(0.48, 1.06, 0.48);
  const balPierCapGeo = new THREE.BoxGeometry(0.56, 0.10, 0.56);
  for (let bz = -36; bz <= 36; bz += 6) {
    const pier = new THREE.Mesh(balPierGeo, stoneMat);
    pier.position.set(11.45, CURB_HEIGHT_M + 0.53, bz);
    pier.castShadow = true;
    const pCap = new THREE.Mesh(balPierCapGeo, plainStoneMat);
    pCap.position.set(11.45, CURB_HEIGHT_M + 1.08, bz);
    scene.add(pier, pCap);
  }
  const balusterGeo = new THREE.CylinderGeometry(0.052, 0.068, 0.54, 8);
  const balusterPositions = [];
  for (let bz = -36; bz < 36; bz += 6) {
    for (let k = 1; k <= 8; k += 1) {
      balusterPositions.push(bz + k * (6 / 9));
    }
  }
  const balusterMesh = new THREE.InstancedMesh(balusterGeo, stoneMat, balusterPositions.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < balusterPositions.length; i += 1) {
    dummy.position.set(11.45, CURB_HEIGHT_M + 0.54, balusterPositions[i]);
    dummy.updateMatrix();
    balusterMesh.setMatrixAt(i, dummy.matrix);
  }
  balusterMesh.instanceMatrix.needsUpdate = true;
  scene.add(balusterMesh);

  // Giardin Grande gravel park promenade + 2 classic wood-and-iron park benches
  const gravelMat = new THREE.MeshStandardMaterial({ color: '#c9bfa8', roughness: 0.96 });
  const parkPath = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 128), gravelMat);
  parkPath.rotation.x = -Math.PI * 0.5;
  parkPath.position.set(13.6, 0.095, 0);
  parkPath.receiveShadow = true;
  scene.add(parkPath);

  const parkWoodMat = new THREE.MeshStandardMaterial({ color: '#7a4b2a', roughness: 0.85 });
  for (const pbz of [-8.0, 6.5]) {
    const pb = new THREE.Group();
    pb.position.set(12.25, 0.10, pbz);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 1.65), parkWoodMat);
    seat.position.set(0, 0.44, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 1.65), parkWoodMat);
    back.position.set(-0.20, 0.72, 0);
    for (const lz of [-0.65, 0.65]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.06), ironMat);
      leg.position.set(0, 0.22, lz);
      pb.add(leg);
    }
    pb.add(seat, back);
    scene.add(pb);
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b5c4d', roughness: 0.94 });
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: '#456a38', roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ color: '#3b5d31', roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ color: '#537842', roughness: 0.90 }),
  ];
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 4.1, 8);
  const branchGeo = new THREE.CylinderGeometry(0.11, 0.16, 1.7, 6);
  const lobeGeo = new THREE.IcosahedronGeometry(1.30, 2);
  for (const tz of [-36, -24, -12, 1, 14, 27, 40]) {
    const tree = buildPlaneTree(trunkGeo, branchGeo, lobeGeo, trunkMat, leafMats);
    tree.position.set(15.8, 0.10, tz);
    tree.rotation.y = tz * 0.45;
    scene.add(tree);
  }
  // Distant park trees bridging Giardin Grande lawn organically into Colle del Castello
  const farCanopyGeo = new THREE.IcosahedronGeometry(3.2, 1);
  for (const [fx, fz, fy] of [
    [34, -34, 3.6], [38, -18, 4.0], [42, -2, 3.8], [39, 14, 4.1], [35, 30, 3.7],
    [48, -26, 4.6], [50, 22, 4.4],
  ]) {
    const farCrown = new THREE.Mesh(farCanopyGeo, leafMats[Math.abs(Math.round(fz)) % leafMats.length]);
    farCrown.position.set(fx, fy, fz);
    farCrown.scale.set(1.2, 0.95, 1.3);
    scene.add(farCrown);
  }

  // 3 parked 1990s Italian cars neatly on the West asphalt parallel-parking bay (Y = 0.0, zero cars on sidewalk!)
  const parkedCarGroups = [];
  const parkedSpecs = [
    { x: 8.05, z: -17.8, color: '#2b4363', kind: 'hatch', facingSign: -1 },
    { x: 8.05, z: -2.4, color: '#8f3032', kind: 'sedan', facingSign: -1 },
    { x: 8.05, z: 4.8, color: '#9ea4a8', kind: 'hatch', facingSign: -1 },
  ];
  for (const ps of parkedSpecs) {
    const pc = buildParkedOrTrafficCar({
      bodyColor: ps.color,
      kind: ps.kind,
      facingSign: ps.facingSign,
      shared,
      headlightMat,
      taillightMat,
      dynamic: false,
    });
    pc.group.position.set(ps.x, 0.0, ps.z);
    scene.add(pc.group);
    parkedCarGroups.push(pc.group);
    colliders.push({
      minX: ps.x - CAR_WIDTH_M * 0.5 - 0.12,
      maxX: ps.x + CAR_WIDTH_M * 0.5 + 0.12,
      minZ: ps.z - CAR_HALF_LEN_M - 0.16,
      maxZ: ps.z + CAR_HALF_LEN_M + 0.16,
    });
  }

  // Warm sodium downtown streetlights spaced clear of the shelter bench (Z = -26, -13, +6.5, +20) with solid pole colliders!
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: '#394046', roughness: 0.58, metalness: 0.55 });
  const streetLampMat = new THREE.MeshStandardMaterial({
    color: '#ffe8c2',
    emissive: '#ffbd66',
    emissiveIntensity: 0.05,
    roughness: 0.25,
  });
  const streetHaloMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    color: '#ffc676',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const streetWetStreaks = [];
  const lampPoleGeo = new THREE.CylinderGeometry(0.06, 0.08, 6.2, 10);
  const lampArmEastGeo = new THREE.BoxGeometry(1.35, 0.08, 0.08);
  const lampArmWestGeo = new THREE.BoxGeometry(2.35, 0.08, 0.08);
  const lampBulbGeo = new THREE.BoxGeometry(0.42, 0.10, 0.24);
  const lampHaloGeo = new THREE.PlaneGeometry(1.4, 1.4);
  const lampWetGeo = new THREE.PlaneGeometry(1.1, 6.8);
  for (const sz of [-26, -13, 6.5, 20]) {
    for (const side of [-1, 1]) {
      const px = side < 0 ? -0.36 : WEST_BAY_CURB_X + 0.36;
      const g = new THREE.Group();
      g.position.set(px, CURB_HEIGHT_M, sz);
      const pole = new THREE.Mesh(lampPoleGeo, lampPoleMat);
      pole.position.y = 3.1;
      const armLen = side < 0 ? 1.35 : 2.35;
      const arm = new THREE.Mesh(side < 0 ? lampArmEastGeo : lampArmWestGeo, lampPoleMat);
      arm.position.set(-side * armLen * 0.5, 6.05, 0);
      const bulb = new THREE.Mesh(lampBulbGeo, streetLampMat);
      bulb.position.set(-side * (armLen - 0.18), 5.96, 0);
      const halo = new THREE.Mesh(lampHaloGeo, streetHaloMat);
      halo.position.set(-side * (armLen - 0.18), 5.92, 0);
      g.add(pole, arm, bulb, halo);
      scene.add(g);

      colliders.push({ minX: px - 0.14, maxX: px + 0.14, minZ: sz - 0.14, maxZ: sz + 0.14 });

      const wet = new THREE.Mesh(lampWetGeo, wetStreetMat);
      wet.rotation.x = -Math.PI * 0.5;
      wet.position.set(side < 0 ? 1.1 : 5.8, 0.016, sz);
      wet.visible = false;
      scene.add(wet);
      streetWetStreaks.push(wet);
    }
  }

  // Working 3-aspect Italian traffic lights & pedestrian crossing signals + blue Italian crosswalk signs
  const trafficLights = buildTrafficLightAssembly(haloTex, colliders);
  const pedSignMat = new THREE.MeshStandardMaterial({ map: pedSignTex, roughness: 0.45 });
  const pedSignGeo = new THREE.BoxGeometry(0.46, 0.46, 0.03);
  const eastCrossSign = new THREE.Mesh(pedSignGeo, pedSignMat);
  eastCrossSign.position.set(-0.35, CURB_HEIGHT_M + 3.55, -8.84);
  const westCrossSign = new THREE.Mesh(pedSignGeo, pedSignMat);
  westCrossSign.position.set(ROAD_WEST_CURB_X + 0.35, CURB_HEIGHT_M + 3.55, -12.46);
  trafficLights.group.add(eastCrossSign, westCrossSign);
  scene.add(trafficLights.group);

  // Approaching 1994 ministerial-orange urban bus
  const busState = createBusState(-30.0, 0);
  const busRig = buildUrbanBus({
    shared,
    routeTextures,
    headlightMat,
    haloMat: headHaloMat,
    wetHeadMat,
    wetTailMat,
  });
  busRig.group.position.set(NEAR_LANE_X, 0.0, busState.z);
  scene.add(busRig.group);

  // Moving 1990s urban cars
  const trafficCarSpecs = [
    { x: NEAR_LANE_X, z: 16.0, dir: 1, cruiseSpeed: 9.0, color: '#c4bfb4', kind: 'hatch' },
    { x: FAR_LANE_X, z: -24.0, dir: -1, cruiseSpeed: 9.4, color: '#334d6e', kind: 'sedan' },
    { x: FAR_LANE_X, z: 24.0, dir: -1, cruiseSpeed: 8.8, color: '#8f3932', kind: 'hatch' },
  ];
  const trafficCars = trafficCarSpecs.map((spec, idx) => {
    const brakeMat = taillightMat.clone();
    const rig = buildParkedOrTrafficCar({
      bodyColor: spec.color,
      kind: spec.kind,
      facingSign: spec.dir,
      shared,
      headlightMat,
      taillightMat,
      brakeMat,
      haloMat: headHaloMat,
      wetHeadMat,
      wetTailMat,
      dynamic: true,
    });
    rig.group.position.set(spec.x, 0.0, spec.z);
    scene.add(rig.group);
    return {
      x: spec.x,
      z: spec.z,
      dir: spec.dir,
      speed: spec.cruiseSpeed * 0.7,
      cruiseSpeed: spec.cruiseSpeed,
      brakeLightOn: false,
      colorIdx: idx * 2,
      brakeMat,
      rig,
    };
  });

  // 6 stylized 1994 pedestrians (varied natural Friulian skin tones, commuter props; clear of piers & cars; all collide cleanly!)
  const personAssets = createPersonAssets();
  const briefcaseMat = new THREE.MeshStandardMaterial({ color: '#4c3222', roughness: 0.72 });
  const bagMat = new THREE.MeshStandardMaterial({ color: '#2f4558', roughness: 0.85 });
  const paperMat = new THREE.MeshStandardMaterial({ color: '#e5dfd0', roughness: 0.90 });
  const pedSpecs = [
    { kind: 'sidewalk', x: -2.80, z: -18.0, minZ: -28, maxZ: 22, dir: 1, speed: 1.24, shirt: '#3b5878', pants: '#2f343d', hair: '#2c221b', skin: '#dcad89', hairStyle: 'short', expression: 'focused', prop: 'briefcase', scale: 1.04 },
    { kind: 'sidewalk', x: -4.18, z: 12.0, minZ: -24, maxZ: 24, dir: -1, speed: 1.15, shirt: '#944348', pants: '#343b48', hair: '#5a3b26', skin: '#f0d2bc', hairStyle: 'bob', expression: 'smile', prop: 'bag', scale: 0.98 },
    { kind: 'sidewalk', x: 10.15, z: -6.0, minZ: -26, maxZ: 22, dir: 1, speed: 1.20, shirt: '#496e52', pants: '#403b35', hair: '#251d17', skin: '#c9956f', hairStyle: 'parted', expression: 'warm', prop: 'paper', scale: 1.03 },
    { kind: 'crosswalk', x: -0.78, z: -10.3, minX: -1.15, maxX: 8.2, dir: 1, speed: 1.30, shirt: '#b67d36', pants: '#2e3a4a', hair: '#3d2a1e', skin: '#e8c2a2', hairStyle: 'ponytail', expression: 'neutral', prop: 'bag', scale: 0.99 },
    { kind: 'crosswalk', x: 7.85, z: -11.3, minX: -1.15, maxX: 8.2, dir: -1, speed: 1.25, shirt: '#545f82', pants: '#35353a', hair: '#6b4d34', skin: '#d5a37e', hairStyle: 'short', expression: 'focused', prop: 'briefcase', scale: 1.05 },
    { kind: 'idle', x: -1.38, z: 1.68, dir: -1, speed: 0, shirt: '#6a4c6e', pants: '#2f3744', hair: '#38271e', skin: '#e4b998', hairStyle: 'bob', expression: 'smile', prop: 'bag', scale: 0.99 },
  ];
  const pedestrians = pedSpecs.map((spec, idx) => {
    const person = createStylizedPerson(spec.shirt, spec.pants, spec.hair, false, {
      hairStyle: spec.hairStyle,
      skinColor: spec.skin,
      expression: spec.expression,
      scale: spec.scale,
      assets: personAssets,
    });
    if (spec.prop === 'briefcase') {
      const bc = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.34), briefcaseMat);
      bc.position.set(0.02, -0.40, -0.02);
      person.rightArm.add(bc);
    } else if (spec.prop === 'bag') {
      const bg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.24, 0.22), bagMat);
      bg.position.set(-0.04, -0.35, 0.02);
      person.leftArm.add(bg);
    } else if (spec.prop === 'paper') {
      const np = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.28, 8), paperMat);
      np.rotation.x = Math.PI * 0.45;
      np.position.set(0, -0.32, -0.04);
      person.rightArm.add(np);
    }
    const shadowQuad = new THREE.Mesh(new THREE.CircleGeometry(0.32, 12), shared.contactShadowMat);
    shadowQuad.rotation.x = -Math.PI * 0.5;
    shadowQuad.position.y = 0.015;
    person.group.add(shadowQuad);
    const groundY = getDowntownGroundY(spec.x, spec.z);
    person.group.position.set(spec.x, groundY, spec.z);
    if (spec.kind === 'idle') {
      person.group.rotation.y = -0.35;
    }
    scene.add(person.group);
    return {
      ...spec,
      yaw: spec.kind === 'idle' ? -0.35 : 0,
      walking: spec.kind !== 'idle',
      walkPhase: idx * 1.1,
      person,
    };
  });

  // Player shadow caster + comprehensive clinical focusTargets (excludes transparent shelter glass!)
  const playerShadow = createPlayerShadowCaster(scene, { getGroundY: getDowntownGroundY });
  const cardTiltQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI * 0.5, 0, 0));
  const focusTargets = [
    timetableFace,
    ttBacking,
    binOuter,
    pocketMesh,
    fermataPole,
    trafficLights.group,
    busRig.group,
    ...trafficCars.map((c) => c.rig.group),
    ...parkedCarGroups,
    ...pedestrians.flatMap((p) => [p.person.torso, p.person.head]),
    ...shopFrontMeshes,
    balPlinth,
    roadMesh,
    eastSidewalk,
    westSidewalk,
  ];
  const eyeTracker = createEyeOcclusionTracker({
    focusTargets,
    pickables,
    heldTiltFn: () => cardTiltQuat,
    defaultFocusDistM: 12.0,
    rayFar: 55.0,
  });

  const vrClipBoxes = [
    { minX: -2.46, maxX: -2.36, minY: CURB_HEIGHT_M, maxY: CURB_HEIGHT_M + 2.38, minZ: -1.42, maxZ: 2.14 },
    { minX: -2.44, maxX: -1.10, minY: CURB_HEIGHT_M, maxY: CURB_HEIGHT_M + 2.38, minZ: 2.08, maxZ: 2.18 },
    { minX: -2.65, maxX: -0.85, minY: CURB_HEIGHT_M + 2.35, maxY: CURB_HEIGHT_M + 2.85, minZ: -1.48, maxZ: 2.18 },
    { minX: -2.36, maxX: -1.86, minY: CURB_HEIGHT_M, maxY: CURB_HEIGHT_M + 0.50, minZ: 0.10, maxZ: 1.76 },
    { minX: -4.80, maxX: -4.45, minY: 0, maxY: 4.5, minZ: -14.0, maxZ: 10.0 },
  ];

  // Standing (desktop default, clear of curb pedestrian path) & Seated (shelter bench, unobstructed diagonal view)
  const standPose = {
    position: new THREE.Vector3(-1.25, CURB_HEIGHT_M + 1.46, -0.55),
    yaw: -0.24,
    xrYaw: 0.0,
    pitch: -0.02,
  };
  const seatPose = {
    position: new THREE.Vector3(-1.82, CURB_HEIGHT_M + 1.24, 0.96),
    yaw: -0.62,
    xrYaw: -Math.PI * 0.5,
    pitch: -0.02,
  };
  const deskPos = new THREE.Vector3(-2.02, CURB_HEIGHT_M + 0.47, 0.46);

  // Full dynamic collisions: moving bus, moving cars, AND every pedestrian (zero walk-through!)
  function collidesDynamic(x, z, radius = 0.30) {
    if (
      Math.abs(x - NEAR_LANE_X) < BUS_WIDTH_M * 0.5 + radius &&
      Math.abs(z - busState.z) < BUS_HALF_LEN_M + radius
    ) {
      return true;
    }
    for (const c of trafficCars) {
      if (
        Math.abs(x - c.x) < CAR_WIDTH_M * 0.5 + radius &&
        Math.abs(z - c.z) < CAR_HALF_LEN_M + radius
      ) {
        return true;
      }
    }
    const pedMinDist = 0.28 + radius;
    const pedMinDistSq = pedMinDist * pedMinDist;
    for (const ped of pedestrians) {
      const dx = x - ped.x;
      const dz = z - ped.z;
      if (dx * dx + dz * dz < pedMinDistSq) {
        return true;
      }
    }
    return false;
  }

  let simTime = 4.0;
  let lastTimeOfDay = null;
  let lastLightsOn = null;
  let currentLight = computeDowntownLighting('sunny', true);
  const forward = new THREE.Vector3();
  const sunWorldDir = new THREE.Vector3();
  const toBusHead = new THREE.Vector3();

  function applyLighting(todId, lightsOn) {
    const todPreset = TIME_OF_DAY_PRESETS[todId] || TIME_OF_DAY_PRESETS.sunny;
    currentLight = computeDowntownLighting(todId, lightsOn);

    scene.background.set(currentLight.fogColor);
    scene.fog.color.set(currentLight.fogColor);
    scene.fog.near = currentLight.fogNear;
    scene.fog.far = currentLight.fogFar;
    paintSky(currentLight.skyTop, currentLight.skyMid, currentLight.skyHorizon);
    paintCastleVistaCanvas(castleCtx, 1024, 320, currentLight);
    castleTex.needsUpdate = true;

    sunDisk.visible = currentLight.sunVisible;
    starField.visible = todId === 'night';
    sunDisk.position.set(currentLight.sunPos[0], currentLight.sunPos[1], currentLight.sunPos[2]);
    sunDiskMat.emissiveIntensity = currentLight.sunEmissive;

    hemiLight.color.set(todPreset.hemiSky);
    hemiLight.groundColor.set(todPreset.hemiGround);
    hemiLight.intensity = currentLight.hemiInt;

    sunLight.color.set(todPreset.sunColor);
    sunLight.intensity = currentLight.sunInt;
    sunLight.position.set(
      currentLight.sunPos[0] * 0.65,
      Math.max(9.0, currentLight.sunPos[1]),
      currentLight.sunPos[2] * 0.65
    );
    if (renderer) renderer.shadowMap.needsUpdate = true;
    if (scene.environment) {
      scene.environmentIntensity = (todId === 'night' ? 0.015 : 0.02) + todPreset.outdoorLux * 0.26;
    }

    // Municipal bus shelter stays warmly lit all night even when private shops close (slight drop reflects lost shop spill)
    shelterPool.intensity = currentLight.shopsOn
      ? currentLight.streetlightPoolIntensity
      : currentLight.streetlightPoolIntensity * 0.78;
    const porticoFill = currentLight.streetlightsOn
      ? currentLight.shopsOn
        ? 2.2
        : 1.25
      : 0.0;
    porticoBounceNorth.intensity = porticoFill;
    porticoBounceSouth.intensity = porticoFill;
    crosswalkPool.intensity = currentLight.streetlightPoolIntensity * 2.4;

    roadMat.roughness = currentLight.roadRoughness;
    roadMat.metalness = currentLight.roadMetalness;
    bayMat.roughness = Math.min(0.92, currentLight.roadRoughness + 0.04);

    headlightMat.emissiveIntensity = currentLight.headlightEmissive;
    taillightMat.emissiveIntensity = currentLight.taillightEmissive;
    headHaloMat.opacity = currentLight.wetness * 0.62;
    wetHeadMat.opacity = currentLight.wetness * 0.28;
    wetTailMat.opacity = currentLight.wetness * 0.24;
    wetStreetMat.opacity = currentLight.streetlightsOn ? currentLight.wetness * 0.14 : 0.0;

    const showHalo = currentLight.wetness > 0.02;
    for (const h of busRig.halos) h.visible = showHalo;
    for (const w of busRig.wetMeshes) w.visible = showHalo;
    for (const c of trafficCars) {
      for (const h of c.rig.halos) h.visible = showHalo;
      for (const w of c.rig.wetMeshes) w.visible = showHalo;
    }
    const showStreetWet = currentLight.streetlightsOn && currentLight.wetness > 0.02;
    for (const sw of streetWetStreaks) sw.visible = showStreetWet;

    busRig.routeMat.emissiveIntensity = currentLight.busSignEmissive;
    busRig.interiorMat.emissiveIntensity = currentLight.streetlightsOn
      ? 0.34
      : currentLight.tod === 'foggy'
        ? 0.16
        : 0.03;
    streetLampMat.emissiveIntensity = currentLight.streetlightEmissive;
    streetHaloMat.opacity = currentLight.streetlightsOn ? 0.58 : 0.0;
    porticoLampMat.emissiveIntensity = currentLight.shopsOn
      ? currentLight.tod === 'foggy'
        ? 1.15
        : 4.2
      : currentLight.streetlightsOn
        ? 0.45
        : 0.0;
    // Municipal bus shelter canopy light remains ON alongside streetlights when shops close
    shelterLampMat.emissiveIntensity = currentLight.streetlightsOn ? 3.8 : 0.0;
    // Recessed portico shopfronts dim noticeably when closed while staying softly legible under arcade night bounce
    const closedShopTint =
      !currentLight.shopsOn && currentLight.tod === 'night'
        ? '#6c727c'
        : !currentLight.shopsOn && currentLight.tod === 'dusk'
          ? '#8c8e96'
          : '#ffffff';
    for (const sm of shopGlowMats) {
      sm.emissiveIntensity = currentLight.shopWindowEmissive;
      sm.color.set(closedShopTint);
    }
    const upperWinInt = currentLight.shopsOn
      ? currentLight.tod === 'night'
        ? 1.55
        : currentLight.tod === 'foggy'
          ? 0.32
          : 0.95
      : currentLight.streetlightsOn
        ? 0.22
        : 0.0;
    for (const um of upperGlowMats) {
      um.emissiveIntensity = upperWinInt;
    }
    pharmacyMat.emissiveIntensity = currentLight.pharmacyEmissive;
    pharmLedMat.emissiveIntensity = Math.max(1.1, currentLight.pharmacyEmissive * 0.58);
    pharmHaloMat.opacity =
      currentLight.tod === 'night' || currentLight.tod === 'dusk'
        ? 0.42
        : currentLight.tod === 'foggy'
          ? 0.24
          : 0.08;
    tabacchiSign.material.emissiveIntensity = currentLight.shopsOn
      ? currentLight.tod === 'foggy'
        ? 0.75
        : 1.65
      : 0.0;
    timetableMat.emissiveIntensity = currentLight.timetableEmissive;
  }

  function updateScene(dt, state, camera) {
    const step = Math.min(Number.isFinite(dt) ? dt : 0.016, 0.05);
    const paused = Boolean(state.settingsOpen);

    const todId = TIME_OF_DAY_PRESETS[state.timeOfDay] ? state.timeOfDay : 'sunny';
    const lightsOn = state.lightsOn !== false;
    if (todId !== lastTimeOfDay || lightsOn !== lastLightsOn) {
      lastTimeOfDay = todId;
      lastLightsOn = lightsOn;
      applyLighting(todId, lightsOn);
    }

    if (!paused) {
      simTime += step;
    }

    const pharmClk = getClockTimeForTod(todId);
    const pharmShowTemp = Math.floor(simTime / 3.5) % 2 === 1;
    paintPharmLed(pharmShowTemp ? `${pharmClk.tempC}°C` : pharmClk.label);

    const signalState = computeTrafficSignalState(simTime);
    const sigHalo = currentLight.wetness > 0.05 ? 0.35 + currentLight.wetness * 0.35 : 0.08;
    trafficLights.update(signalState, currentLight.signalEmissive, sigHalo);

    const playerOnCw = camera ? isOnCrosswalk(camera.position.x, camera.position.z) : false;
    let crosswalkOccupied = playerOnCw;
    if (!crosswalkOccupied) {
      for (let i = 0; i < pedestrians.length; i += 1) {
        const p = pedestrians[i];
        if (p.kind === 'crosswalk' && isOnCrosswalk(p.x, p.z, 0.15, 0.25)) {
          crosswalkOccupied = true;
          break;
        }
      }
    }

    if (!paused) {
      const playerPos = camera ? camera.position : null;
      const nearCar = trafficCars[0];
      const busBlockerZ = nearCar.z > busState.z ? nearCar.z : Infinity;
      const playerInNearLaneZ =
        playerPos && Math.abs(playerPos.x - NEAR_LANE_X) < BUS_WIDTH_M * 0.5 + 0.45
          ? playerPos.z
          : Infinity;
      stepBusKinematics(busState, step, signalState, crosswalkOccupied, busBlockerZ, playerInNearLaneZ, nearCar.z);
      busRig.group.position.z = busState.z;
      busRig.setRouteIndex(busState.routeIndex);
      busRig.setDoorOpen(busState.doorOpen);
      busRig.brakeMat.emissiveIntensity = busState.brakeLightOn
        ? currentLight.brakeEmissive
        : currentLight.taillightEmissive;

      for (let i = 0; i < trafficCars.length; i += 1) {
        const car = trafficCars[i];
        let blockerDist = Infinity;
        let respawnClearZ = null;
        if (car.dir > 0) {
          if (busState.z > car.z) {
            blockerDist = Math.min(blockerDist, busState.z - BUS_HALF_LEN_M - (car.z + CAR_HALF_LEN_M));
          }
          respawnClearZ = busState.z - BUS_HALF_LEN_M - CAR_HALF_LEN_M - 4.5;
        } else {
          let maxPeerZ = -Infinity;
          for (let j = 0; j < trafficCars.length; j += 1) {
            if (i === j || trafficCars[j].dir !== car.dir) continue;
            maxPeerZ = Math.max(maxPeerZ, trafficCars[j].z);
            if (trafficCars[j].z < car.z) {
              blockerDist = Math.min(blockerDist, car.z - CAR_HALF_LEN_M - (trafficCars[j].z + CAR_HALF_LEN_M));
            }
          }
          if (Number.isFinite(maxPeerZ)) {
            respawnClearZ = maxPeerZ + CAR_HALF_LEN_M * 2 + 5.0;
          }
        }
        // Yield smoothly if player stands anywhere ahead in this car's lane (prevents run-over & trapping)
        if (playerPos && Math.abs(playerPos.x - car.x) < CAR_WIDTH_M * 0.5 + 0.45) {
          const distToPlayer =
            car.dir > 0
              ? playerPos.z - (car.z + CAR_HALF_LEN_M)
              : (car.z - CAR_HALF_LEN_M) - playerPos.z;
          if (distToPlayer > -0.35) {
            blockerDist = Math.min(blockerDist, distToPlayer + 0.65);
          }
        }
        const prevCarZ = car.z;
        stepTrafficCar(car, step, signalState, blockerDist, crosswalkOccupied, respawnClearZ);
        if (Math.abs(car.z - prevCarZ) > 30) {
          car.colorIdx = (car.colorIdx + 1) % ITALIAN_CAR_PALETTE.length;
          car.rig.bodyMat.color.set(ITALIAN_CAR_PALETTE[car.colorIdx]);
        }
        car.rig.group.position.z = car.z;
        car.brakeMat.emissiveIntensity = car.brakeLightOn
          ? currentLight.brakeEmissive
          : currentLight.taillightEmissive;
      }

      for (const ped of pedestrians) {
        stepPedestrian(ped, step, signalState, playerPos, pedestrians);
        const gy = getDowntownGroundY(ped.x, ped.z);
        const bob = ped.walking ? Math.abs(Math.sin(ped.walkPhase)) * 0.032 : 0;
        ped.person.group.position.set(ped.x, gy + bob, ped.z);
        ped.person.group.rotation.y = ped.yaw;
        const swing = ped.walking ? Math.sin(ped.walkPhase) * 0.44 : 0;
        if (ped.person.leftLeg && ped.person.rightLeg) {
          ped.person.leftLeg.rotation.x = swing;
          ped.person.rightLeg.rotation.x = -swing;
        }
        ped.person.leftArm.rotation.x = -swing * 0.72;
        ped.person.rightArm.rotation.x = swing * 0.72;
        ped.person.headPivot.rotation.y = ped.walking
          ? Math.sin(ped.walkPhase * 0.25) * 0.08
          : Math.sin(ped.walkPhase) * 0.14;
      }
    }

    if (!camera) return;
    camera.updateMatrixWorld(true);
    camera.getWorldDirection(forward);
    playerShadow.update(state, camera);

    const todPreset = TIME_OF_DAY_PRESETS[todId] || TIME_OF_DAY_PRESETS.sunny;
    sunWorldDir.set(currentLight.sunPos[0], currentLight.sunPos[1], currentLight.sunPos[2]).normalize();
    const sunAlign = currentLight.sunVisible ? Math.max(0, forward.dot(sunWorldDir)) : 0;
    let vehicleGlare = 0;
    if (currentLight.headlightEmissive > 2.0) {
      if (busState.z + BUS_HALF_LEN_M < camera.position.z + 1.0) {
        toBusHead.set(
          NEAR_LANE_X - camera.position.x,
          0.78 - camera.position.y,
          busState.z + BUS_HALF_LEN_M - camera.position.z
        );
        const dist = toBusHead.length();
        if (dist > 0.8 && dist < 44.0) {
          const align = Math.max(0, forward.dot(toBusHead.divideScalar(dist)));
          vehicleGlare = Math.max(vehicleGlare, Math.pow(align, 3.0) * (1.0 - dist / 44.0) * 0.62);
        }
      }
      for (const car of trafficCars) {
        const headZ = car.z + car.dir * CAR_HALF_LEN_M;
        const approaching = car.dir > 0 ? headZ < camera.position.z + 1.0 : headZ > camera.position.z - 1.0;
        if (!approaching) continue;
        toBusHead.set(car.x - camera.position.x, 0.58 - camera.position.y, headZ - camera.position.z);
        const dist = toBusHead.length();
        if (dist > 0.8 && dist < 38.0) {
          const align = Math.max(0, forward.dot(toBusHead.divideScalar(dist)));
          vehicleGlare = Math.max(vehicleGlare, Math.pow(align, 3.2) * (1.0 - dist / 38.0) * 0.50);
        }
      }
    }
    const urbanFlux = currentLight.streetlightsOn ? 0.09 + Math.max(0, forward.y) * 0.12 : 0.0;
    state.eyelidLight = Math.min(
      1,
      Math.max(0.02, 0.03 + todPreset.outdoorLux * (0.18 + sunAlign * 0.72) + urbanFlux + vehicleGlare)
    );

    eyeTracker.update(dt, state, camera, forward);
  }

  function dispose() {
    personAssets.dispose();
    shared.dispose();
    disposeScene(
      scene,
      [
        skyTex,
        castleTex,
        sidewalkTex,
        curbTex,
        curbBulbTex,
        asphaltTex,
        busBayTex,
        pedSignTex,
        carPlateTex,
        busPlateTex,
        wetStreakTex,
        haloTex,
        timetableTex,
        pocketTex,
        fermataTex,
        plaqueTex,
        tabacchiTex,
        pharmLedTex,
        ...routeTextures,
        ...extraTextures,
      ],
      envRT
    );
  }

  return {
    id: 'bus_stop',
    defaultMode: 'standing',
    canStand: true,
    farClip: DOWNTOWN_FAR_CLIP,
    seatPanBounds: { minX: -0.22, maxX: 0.30, minZ: -0.28, maxZ: 0.20 },
    bounds: { minX: -4.55, maxX: 11.0, minZ: -13.0, maxZ: 8.0 },
    scene,
    deskPos,
    seatPose,
    standPose,
    pickables,
    colliders,
    vrClipBoxes,
    vrCeilingY: Infinity,
    getGroundY: getDowntownGroundY,
    collidesDynamic,
    updateScene,
    dispose,
  };
}
