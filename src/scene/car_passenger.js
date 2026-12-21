import * as THREE from 'three';
import { TIME_OF_DAY_PRESETS, getClockTimeForTod } from '../state.js';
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
  CAR_CRUISE_SPEED_MPS,
  CAR_FAR_CLIP,
  FRIULI_ROUTE_SIGNS,
  ROAD_LOOP_LEN_M,
  computeLeadCarZ,
  computeRoadHeadingRad,
  computeRoadLighting,
  computeRoadRelativeOffset,
  computeSteeringWheelAngle,
  createOncomingTrafficState,
  fillRoadRibbonOffsets,
  stepOncomingTraffic,
  wrapLoopZ,
} from './car_math.js';
import {
  createCenterConsoleTexture,
  createHeadlightPoolTexture,
  createInstrumentClusterTexture,
  createRoadAsphaltTexture,
  createRoadSignTexture,
  createRoadsideGroundTexture,
  paintCenterConsoleClock,
  paintMountainHorizonCanvas,
} from './car_assets.js';
import { createComicBookProp } from './comic_book.js';
import { COMIC_THICKNESS_M, computeComicCabinShade } from './comic_data.js';

// shortcut: procedural cabin/traffic/Friulian landscape geometry + additive wet-road speculars (no SSR/glTF), upgrade if custom vehicle models are added

function createWetStreakRibbon(width, length, segZ, tex, colorHex) {
  const geo = new THREE.PlaneGeometry(width, length, 1, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const count = pos.count;
  const baseX = new Float32Array(count);
  const baseZ = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    baseX[i] = pos.getX(i);
    baseZ[i] = pos.getZ(i);
  }
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: colorHex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.raycast = NO_RAYCAST;
  return { mesh, geo, mat, baseX, baseZ };
}

const roadOffScratch = { dx: 0, dy: 0, yaw: 0, pitch: 0 };

function updateWetStreakRibbon(ribbon, lateralX, centerZ, travelDist, opacity, fogFar = 108.0) {
  const fadeEnd = fogFar - 2.0;
  const distFade = Math.min(1, Math.max(0, (fadeEnd + centerZ) / 28.0));
  const effOp = opacity * distFade;
  const show = effOp > 0.002 && centerZ > -fadeEnd && centerZ < 14.0;
  ribbon.mesh.visible = show;
  if (!show) return;
  ribbon.mat.opacity = effOp;
  const { geo, baseX, baseZ } = ribbon;
  const pos = geo.attributes.position;
  const count = pos.count;
  let lastZ = Infinity;
  let cachedDx = 0;
  let cachedDy = 0;
  for (let i = 0; i < count; i += 1) {
    const wz = centerZ + baseZ[i];
    if (wz !== lastZ) {
      lastZ = wz;
      computeRoadRelativeOffset(wz, travelDist, roadOffScratch);
      cachedDx = roadOffScratch.dx;
      cachedDy = roadOffScratch.dy;
    }
    pos.setXYZ(i, lateralX + baseX[i] + cachedDx, cachedDy + 0.035, wz);
  }
  pos.needsUpdate = true;
}

function computeEmbankmentY(lateralX) {
  // Continuous piecewise-linear slope anchored at road edges (+2.25 / -6.15) so 2-seg ground ribbons & headlight pool match with zero step/clipping
  if (lateralX > 2.25) return (lateralX - 2.25) * 0.041;
  if (lateralX < -6.15) return (-6.15 - lateralX) * 0.034;
  return 0;
}

function buildTrafficVehicle({
  bodyColor,
  kind = 'sedan',
  facingViewer,
  headlightMat,
  headlightHaloMat,
  taillightMat,
  wetHeadTex,
  wetTailTex,
  shared,
  scene,
}) {
  const { group, bodyMat, width, halfL, lampY } = buildItalianCarBody({
    bodyColor,
    kind,
    facingSign: facingViewer ? 1 : -1,
    castShadow: true,
    shared,
  });

  const wetRibbons = [];
  const halos = [];
  const lampX = width * 0.35;

  if (facingViewer) {
    const headZ = halfL + 0.02;
    for (const lx of [-lampX, lampX]) {
      const lamp = new THREE.Mesh(shared.carHeadGeo, headlightMat);
      lamp.position.set(lx, lampY, headZ);
      const halo = new THREE.Mesh(shared.headHaloGeo, headlightHaloMat);
      halo.position.set(lx, lampY, headZ + 0.06);
      halo.visible = false;
      halo.raycast = NO_RAYCAST;
      group.add(lamp, halo);
      halos.push(halo);

      const ribbon = createWetStreakRibbon(0.95, 8.5, 6, wetHeadTex, '#fff2d8');
      scene.add(ribbon.mesh);
      wetRibbons.push({ ribbon, lx, zOffset: headZ + 4.3 });
    }
  } else {
    const tailZ = halfL + 0.02;
    for (const lx of [-lampX, lampX]) {
      const lamp = new THREE.Mesh(shared.carTailGeo, taillightMat);
      lamp.position.set(lx, 0.60, tailZ);
      group.add(lamp);

      const ribbon = createWetStreakRibbon(0.85, 7.2, 6, wetTailTex, '#ff2b1a');
      scene.add(ribbon.mesh);
      wetRibbons.push({ ribbon, lx, zOffset: tailZ + 3.6 });
    }
  }

  return { group, bodyMat, wetRibbons, halos };
}

function buildFriulianHouse(plasterColor, windowMat) {
  const group = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: plasterColor, roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#8f442b', roughness: 0.82 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#2b4a3c', roughness: 0.78 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(8.5, 5.2, 6.8), wallMat);
  body.position.y = 2.6;
  body.castShadow = true;
  body.receiveShadow = true;

  // Classic Friulian pitched terracotta roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.6, 2.5, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.06, 1.0, 0.88);
  roof.position.y = 6.4;
  roof.castShadow = true;

  group.add(body, roof);

  // Two rows of shuttered windows on road-facing facade
  for (const wy of [1.8, 3.85]) {
    for (const wx of [-2.4, 0.0, 2.4]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.08), windowMat);
      win.position.set(wx, wy, 3.42);
      const shutterL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.10, 0.05), shutterMat);
      shutterL.position.set(wx - 0.56, wy, 3.43);
      const shutterR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.10, 0.05), shutterMat);
      shutterR.position.set(wx + 0.56, wy, 3.43);
      group.add(win, shutterL, shutterR);
    }
  }
  return group;
}

function buildCabinInterior(dashTex, consoleTex, addFocusMesh) {
  const cabin = new THREE.Group();
  const dashMat = new THREE.MeshStandardMaterial({ color: '#1f2329', roughness: 0.84 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.78 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#383d44', roughness: 0.86 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#45494e', roughness: 0.92 });
  const hoodMat = new THREE.MeshStandardMaterial({ color: '#2b445e', roughness: 0.34, metalness: 0.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#aeb7c2', metalness: 0.75, roughness: 0.25 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#c6997a', roughness: 0.78 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: '#27313d', roughness: 0.88 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#2f241c', roughness: 0.9 });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: '#7b8c9d', metalness: 0.86, roughness: 0.14 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#33373f', roughness: 0.90 });
  // CRITICAL: transparent glass MUST have depthWrite: false so tDepthOD reads true outdoor road/traffic distances!
  // MeshBasicMaterial avoids artificial floating PointLight specular dots on windshield & saves full-screen PBR cost.
  const glassMat = new THREE.MeshBasicMaterial({
    color: '#c9dff0',
    transparent: true,
    opacity: 0.04,
    depthWrite: false,
  });

  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.06, 2.30), dashMat);
  floorPan.position.set(0, 0.32, 0.42);

  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 0.46), dashMat);
  dashUpper.position.set(0, 0.87, -0.52);
  dashUpper.receiveShadow = true;

  const dashFront = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.36, 0.28), trimMat);
  dashFront.position.set(0, 0.66, -0.44);

  // Passenger glovebox recess & latch
  const gloveLid = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.20, 0.02), dashMat);
  gloveLid.position.set(0.42, 0.66, -0.295);
  const gloveLatch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.022, 0.026), trimMat);
  gloveLatch.position.set(0.42, 0.73, -0.288);

  // Lower center gearshift tunnel + visible upper center-stack 90s cassette stereo & HVAC panel
  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.56), dashMat);
  centerConsole.position.set(0, 0.44, -0.14);
  const consoleFaceMat = new THREE.MeshStandardMaterial({
    map: consoleTex,
    emissiveMap: consoleTex,
    emissive: '#ffffff',
    emissiveIntensity: 0.18,
    roughness: 0.45,
  });
  const consoleFace = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.19), consoleFaceMat);
  consoleFace.position.set(0, 0.70, -0.282);
  consoleFace.rotation.x = -0.16;

  const gearStick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.18, 8), trimMat);
  gearStick.position.set(0, 0.60, -0.06);
  gearStick.rotation.x = 0.18;
  const gearKnob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), dashMat);
  gearKnob.position.set(0, 0.69, -0.04);

  // Driver instrument binnacle (left side, X = -0.36; face sits cleanly in front of z = -0.34 front face)
  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.24), dashMat);
  binnacle.position.set(-0.36, 0.97, -0.46);
  const dashFaceMat = new THREE.MeshStandardMaterial({
    map: dashTex,
    emissiveMap: dashTex,
    emissive: '#ffffff',
    emissiveIntensity: 0.2,
    roughness: 0.35,
  });
  const dashFace = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.12), dashFaceMat);
  dashFace.position.set(-0.36, 0.96, -0.324);
  dashFace.rotation.x = -0.18;

  // Turning steering wheel pivot with driver's hands gripping at 9 & 3 o'clock!
  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(-0.36, 0.92, -0.18);
  wheelPivot.rotation.x = -0.34;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.018, 10, 24), dashMat);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14), trimMat);
  wheelHub.rotation.x = Math.PI * 0.5;
  const wheelSpokeH = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.026, 0.018), trimMat);
  const wheelSpokeV = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.15, 0.018), trimMat);
  wheelSpokeV.position.y = -0.085;
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), skinMat);
  handL.scale.set(0.95, 1.15, 0.85);
  handL.position.set(-0.172, 0.02, 0.015);
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), skinMat);
  handR.scale.set(0.95, 1.15, 0.85);
  handR.position.set(0.172, 0.02, 0.015);
  wheelPivot.add(wheelRim, wheelHub, wheelSpokeH, wheelSpokeV, handL, handR);

  // Driver torso, forearms, and articulated head with facial anatomy on left (X = -0.38)
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#f2f0ea', roughness: 0.45 });
  const irisMat = new THREE.MeshStandardMaterial({ color: '#221c17', roughness: 0.30 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: '#8f544b', roughness: 0.72 });

  const driverTorso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.22), jacketMat);
  driverTorso.position.set(-0.38, 0.92, 0.18);

  const driverHeadGroup = new THREE.Group();
  driverHeadGroup.position.set(-0.38, 1.22, 0.18);
  const driverNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.043, 0.10, 10), skinMat);
  driverNeck.position.set(0, -0.095, 0);
  const driverHead = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), skinMat);
  const earGeo = new THREE.SphereGeometry(0.020, 8, 6);
  const lEar = new THREE.Mesh(earGeo, skinMat);
  lEar.position.set(-0.094, -0.002, 0.004);
  lEar.scale.set(0.45, 1.0, 0.75);
  const rEar = new THREE.Mesh(earGeo, skinMat);
  rEar.position.set(0.094, -0.002, 0.004);
  rEar.scale.set(0.45, 1.0, 0.75);
  const scleraGeo = new THREE.SphereGeometry(0.015, 8, 6);
  const lSclera = new THREE.Mesh(scleraGeo, scleraMat);
  lSclera.position.set(-0.032, 0.012, -0.088);
  lSclera.scale.set(1.0, 0.86, 0.42);
  const rSclera = new THREE.Mesh(scleraGeo, scleraMat);
  rSclera.position.set(0.032, 0.012, -0.088);
  rSclera.scale.set(1.0, 0.86, 0.42);
  const eyeGeo = new THREE.SphereGeometry(0.0068, 8, 6);
  const lEye = new THREE.Mesh(eyeGeo, irisMat);
  lEye.position.set(-0.032, 0.012, -0.091);
  lEye.scale.set(1.0, 1.0, 0.55);
  const rEye = new THREE.Mesh(eyeGeo, irisMat);
  rEye.position.set(0.032, 0.012, -0.091);
  rEye.scale.set(1.0, 1.0, 0.55);
  const browGeo = new THREE.BoxGeometry(0.028, 0.006, 0.008);
  const lBrow = new THREE.Mesh(browGeo, hairMat);
  lBrow.position.set(-0.032, 0.028, -0.086);
  const rBrow = new THREE.Mesh(browGeo, hairMat);
  rBrow.position.set(0.032, 0.028, -0.086);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), skinMat);
  nose.position.set(0, -0.004, -0.096);
  nose.scale.set(0.75, 1.15, 1.35);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.0040, 0.0032), mouthMat);
  mouth.position.set(0, -0.034, -0.0880);
  mouth.rotation.x = -0.34;
  const driverHair = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  driverHair.position.set(0, 0.008, 0.010);
  driverHair.rotation.x = 0.24;
  driverHeadGroup.name = 'driver_head';
  driverHeadGroup.add(driverNeck, driverHead, lEar, rEar, lSclera, rSclera, lEye, rEye, lBrow, rBrow, nose, mouth, driverHair);

  // Articulated shoulder -> elbow -> wrist sleeves linked dynamically to wheelPivot's hands
  // CylinderGeometry(radiusTop, radiusBottom): +Y points from -> to, so radiusTop is distal (elbow / wrist)
  const driverArms = new THREE.Group();
  driverArms.name = 'driver_arms';
  const shoulderCapGeo = new THREE.SphereGeometry(0.044, 10, 8);
  const elbowCapGeo = new THREE.SphereGeometry(0.033, 10, 8);
  const upperArmGeo = new THREE.CylinderGeometry(0.032, 0.040, 1.0, 12);
  const forearmGeo = new THREE.CylinderGeometry(0.023, 0.031, 1.0, 12);
  const armRigs = [
    { side: -1, shoulder: new THREE.Vector3(-0.545, 1.075, 0.17), handMesh: handL },
    { side: 1, shoulder: new THREE.Vector3(-0.215, 1.075, 0.17), handMesh: handR },
  ].map((spec) => {
    const cap = new THREE.Mesh(shoulderCapGeo, jacketMat);
    cap.position.copy(spec.shoulder);
    const upper = new THREE.Mesh(upperArmGeo, jacketMat);
    const elbow = new THREE.Mesh(elbowCapGeo, jacketMat);
    const forearm = new THREE.Mesh(forearmGeo, jacketMat);
    driverArms.add(cap, upper, elbow, forearm);
    return { ...spec, upper, elbow, forearm };
  });

  // Simple seated driver legs (thighs on cushion + shins into pedal footwell)
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#222b36', roughness: 0.90 });
  const driverLegs = new THREE.Group();
  driverLegs.name = 'driver_legs';
  const thighGeo = new THREE.BoxGeometry(0.118, 0.105, 0.36);
  const shinGeo = new THREE.BoxGeometry(0.10, 0.28, 0.10);
  for (const lx of [-0.092, 0.092]) {
    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.position.set(-0.38 + lx, 0.585, 0.02);
    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.position.set(-0.38 + lx, 0.49, -0.19);
    shin.rotation.x = 0.28;
    driverLegs.add(thigh, shin);
  }

  const armYUp = new THREE.Vector3(0, 1, 0);
  const armHandPos = new THREE.Vector3();
  const armWristPos = new THREE.Vector3();
  const armElbowPos = new THREE.Vector3();
  const armSegVec = new THREE.Vector3();
  const armSegDir = new THREE.Vector3();
  function orientLimbSegment(mesh, from, to) {
    armSegVec.subVectors(to, from);
    const len = armSegVec.length();
    if (len < 1e-4) return;
    mesh.position.addVectors(from, to).multiplyScalar(0.5);
    mesh.scale.set(1, len, 1);
    armSegDir.copy(armSegVec).divideScalar(len);
    mesh.quaternion.setFromUnitVectors(armYUp, armSegDir);
  }
  function syncDriverArms() {
    wheelPivot.updateMatrix();
    for (const rig of armRigs) {
      armHandPos.copy(rig.handMesh.position).applyMatrix4(wheelPivot.matrix);
      armElbowPos.set(
        (rig.shoulder.x + armHandPos.x) * 0.5 + rig.side * 0.032,
        Math.min(rig.shoulder.y, armHandPos.y) - 0.065,
        rig.shoulder.z * 0.55 + armHandPos.z * 0.45
      );
      rig.elbow.position.copy(armElbowPos);
      orientLimbSegment(rig.upper, rig.shoulder, armElbowPos);
      // Stop cuff cleanly at wrist (1.8 cm before hand center) so sleeve meets palm with zero sawtooth overlap
      armSegVec.subVectors(armHandPos, armElbowPos);
      const forearmLen = armSegVec.length();
      if (forearmLen > 0.03) {
        armWristPos.copy(armHandPos).addScaledVector(armSegVec, -0.018 / forearmLen);
        orientLimbSegment(rig.forearm, armElbowPos, armWristPos);
      } else {
        orientLimbSegment(rig.forearm, armElbowPos, armHandPos);
      }
    }
  }
  syncDriverArms();

  // Sloped left & right A-pillars framing the windshield (+0.56 tilts top backward to roof header)
  const pillarGeo = new THREE.BoxGeometry(0.075, 0.74, 0.085);
  const pillarL = new THREE.Mesh(pillarGeo, pillarMat);
  pillarL.position.set(-0.73, 1.18, -0.46);
  pillarL.rotation.x = 0.56;
  const pillarR = new THREE.Mesh(pillarGeo, pillarMat);
  pillarR.position.set(0.73, 1.18, -0.46);
  pillarR.rotation.x = 0.56;

  // Roof headliner & windshield upper header
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.06, 1.88), roofMat);
  roof.position.set(0, 1.49, 0.67);
  roof.castShadow = true;
  const header = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.07, 0.14), roofMat);
  header.position.set(0, 1.47, -0.25);
  header.castShadow = true;
  const rearHeader = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.07, 0.14), roofMat);
  rearHeader.position.set(0, 1.46, 1.54);

  // B-pillars & sloped C-pillars enclosing rear cabin
  const bPillarGeo = new THREE.BoxGeometry(0.08, 0.64, 0.10);
  const bPillarL = new THREE.Mesh(bPillarGeo, pillarMat);
  bPillarL.position.set(-0.74, 1.18, 0.56);
  const bPillarR = new THREE.Mesh(bPillarGeo, pillarMat);
  bPillarR.position.set(0.74, 1.18, 0.56);
  const cPillarGeo = new THREE.BoxGeometry(0.09, 0.64, 0.14);
  const cPillarL = new THREE.Mesh(cPillarGeo, pillarMat);
  cPillarL.position.set(-0.73, 1.18, 1.46);
  cPillarL.rotation.x = -0.34;
  const cPillarR = new THREE.Mesh(cPillarGeo, pillarMat);
  cPillarR.position.set(0.73, 1.18, 1.46);
  cPillarR.rotation.x = -0.34;

  // Front seatbacks + headrests (clear of passenger camera pan maxZ = 0.28) & rear bench/parcel shelf/bulkhead
  const seatBackGeo = new THREE.BoxGeometry(0.46, 0.58, 0.10);
  const headrestGeo = new THREE.BoxGeometry(0.22, 0.16, 0.08);
  const driverSeatBack = new THREE.Mesh(seatBackGeo, seatMat);
  driverSeatBack.position.set(-0.38, 0.84, 0.36);
  driverSeatBack.rotation.x = -0.10;
  const driverHeadrest = new THREE.Mesh(headrestGeo, seatMat);
  driverHeadrest.position.set(-0.38, 1.22, 0.39);
  const passSeatBack = new THREE.Mesh(seatBackGeo, seatMat);
  passSeatBack.position.set(0.36, 0.84, 0.42);
  passSeatBack.rotation.x = -0.10;
  const passHeadrest = new THREE.Mesh(headrestGeo, seatMat);
  passHeadrest.position.set(0.36, 1.22, 0.45);
  const seatCushionGeo = new THREE.BoxGeometry(0.46, 0.14, 0.48);
  const driverSeatCushion = new THREE.Mesh(seatCushionGeo, seatMat);
  driverSeatCushion.position.set(-0.38, 0.46, 0.08);
  const passSeatCushion = new THREE.Mesh(seatCushionGeo, seatMat);
  passSeatCushion.position.set(0.36, 0.46, 0.12);

  const rearBench = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 0.48), seatMat);
  rearBench.position.set(0, 0.48, 1.02);
  const rearSeatBack = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.58, 0.14), seatMat);
  rearSeatBack.position.set(0, 0.80, 1.28);
  rearSeatBack.rotation.x = -0.16;
  const parcelShelf = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.05, 0.34), dashMat);
  parcelShelf.position.set(0, 1.02, 1.44);
  const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.72, 0.08), trimMat);
  rearBulkhead.position.set(0, 0.68, 1.56);

  // Interior rearview mirror
  const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 8), dashMat);
  mirrorStem.position.set(0, 1.41, -0.34);
  const mirrorCase = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.025), dashMat);
  mirrorCase.position.set(0, 1.36, -0.34);
  const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.052), mirrorMat);
  mirrorGlass.position.set(0, 1.36, -0.326);

  // Full-length side door panels (front + rear doors)
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.58, 2.05), trimMat);
  doorR.position.set(0.76, 0.62, 0.53);
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.58, 2.05), trimMat);
  doorL.position.set(-0.76, 0.62, 0.53);

  // Right exterior passenger side mirror
  const sideMirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.05), dashMat);
  sideMirrorArm.position.set(0.84, 0.94, -0.38);
  const sideMirrorCase = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.07), hoodMat);
  sideMirrorCase.position.set(0.95, 0.96, -0.38);
  sideMirrorCase.rotation.y = -0.18;
  const sideMirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.145, 0.088), mirrorMat);
  sideMirrorGlass.position.set(0.95, 0.96, -0.342);
  sideMirrorGlass.rotation.y = -0.18;

  // Metallic car hood + resting wipers
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 1.24), hoodMat);
  hood.position.set(0, 0.81, -1.32);
  hood.rotation.x = 0.05;
  hood.receiveShadow = true;

  const wiper1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.018), dashMat);
  wiper1.position.set(-0.26, 0.89, -0.68);
  wiper1.rotation.z = 0.06;
  const wiper2 = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.012, 0.018), dashMat);
  wiper2.position.set(0.28, 0.89, -0.67);
  wiper2.rotation.z = 0.05;

  // depthWrite: false transparent windshield & side glass
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.72), glassMat);
  windshield.position.set(0, 1.18, -0.46);
  windshield.rotation.x = 0.56;
  const sideWindowR = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.56), glassMat);
  sideWindowR.position.set(0.75, 1.19, 0.10);
  sideWindowR.rotation.y = -Math.PI / 2;

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.024, 0.09), chromeMat);
  handle.position.set(0.71, 0.80, -0.06);

  cabin.add(
    floorPan,
    addFocusMesh(dashUpper),
    addFocusMesh(dashFront),
    gloveLid,
    gloveLatch,
    centerConsole,
    addFocusMesh(consoleFace),
    gearStick,
    gearKnob,
    addFocusMesh(binnacle),
    addFocusMesh(dashFace),
    addFocusMesh(wheelPivot),
    addFocusMesh(driverTorso),
    addFocusMesh(driverHeadGroup),
    addFocusMesh(driverArms),
    addFocusMesh(driverLegs),
    addFocusMesh(pillarL),
    addFocusMesh(pillarR),
    roof,
    header,
    rearHeader,
    bPillarL,
    bPillarR,
    cPillarL,
    cPillarR,
    addFocusMesh(driverSeatBack),
    addFocusMesh(driverHeadrest),
    driverSeatCushion,
    passSeatBack,
    passHeadrest,
    passSeatCushion,
    rearBench,
    rearSeatBack,
    parcelShelf,
    rearBulkhead,
    mirrorStem,
    addFocusMesh(mirrorCase),
    mirrorGlass,
    addFocusMesh(doorR),
    doorL,
    sideMirrorArm,
    sideMirrorCase,
    sideMirrorGlass,
    addFocusMesh(hood),
    wiper1,
    wiper2,
    windshield,
    sideWindowR,
    handle
  );

  return { cabin, wheelPivot, driverHeadGroup, syncDriverArms, dashFaceMat, consoleFaceMat, mirrorMat, glassMat };
}

function buildTree(variant, shared) {
  const group = new THREE.Group();
  if (variant === 0) {
    const trunk = new THREE.Mesh(shared.trunkGeo0, shared.trunkMat);
    trunk.position.y = 0.8;
    trunk.castShadow = true;
    const foliage = new THREE.Mesh(shared.foliageGeo0, shared.pineMat0);
    foliage.position.y = 4.4;
    foliage.castShadow = true;
    group.add(trunk, foliage);
  } else if (variant === 1) {
    const trunk = new THREE.Mesh(shared.trunkGeo1, shared.trunkMat);
    trunk.position.y = 1.0;
    trunk.castShadow = true;
    const c1 = new THREE.Mesh(shared.coneGeo1a, shared.pineMat1);
    c1.position.y = 3.2;
    c1.castShadow = true;
    const c2 = new THREE.Mesh(shared.coneGeo1b, shared.pineMat1);
    c2.position.y = 4.9;
    c2.castShadow = true;
    group.add(trunk, c1, c2);
  } else {
    const trunk = new THREE.Mesh(shared.trunkGeo2, shared.trunkMat);
    trunk.position.y = 1.25;
    trunk.castShadow = true;
    const crownTop = new THREE.Mesh(shared.crownGeo2, shared.leafMat);
    crownTop.position.set(0, 3.85, 0);
    crownTop.scale.set(1.12, 0.90, 1.08);
    crownTop.castShadow = true;
    const crownL = new THREE.Mesh(shared.crownGeo2, shared.pineMat1);
    crownL.position.set(-0.82, 3.32, 0.42);
    crownL.scale.set(0.86, 0.78, 0.84);
    crownL.castShadow = true;
    const crownR = new THREE.Mesh(shared.crownGeo2, shared.leafMat);
    crownR.position.set(0.78, 3.38, -0.44);
    crownR.scale.set(0.88, 0.80, 0.86);
    crownR.castShadow = true;
    group.add(trunk, crownTop, crownL, crownR);
  }
  return group;
}

function createDeformableRibbon(width, length, segX, segZ, centerX, centerZ, ySlopeFn) {
  const geo = new THREE.PlaneGeometry(width, length, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(centerX, 0, centerZ);
  const pos = geo.attributes.position;
  const count = pos.count;
  const baseX = new Float32Array(count);
  const baseY = new Float32Array(count);
  const baseZ = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const bx = pos.getX(i);
    const bz = pos.getZ(i);
    const by = ySlopeFn ? ySlopeFn(bx) : 0;
    baseX[i] = bx;
    baseY[i] = by;
    baseZ[i] = bz;
    pos.setY(i, by);
  }
  const cols = segX + 1;
  const rows = segZ + 1;
  const zRows = new Float32Array(rows);
  for (let r = 0; r < rows; r += 1) {
    zRows[r] = baseZ[r * cols];
  }
  return { geo, baseX, baseY, baseZ, cols, rows, zRows };
}

function deformRibbonWithTable(ribbon, dxRows, dyRows) {
  const { geo, baseX, baseY, baseZ, cols, rows } = ribbon;
  const pos = geo.attributes.position;
  for (let r = 0; r < rows; r += 1) {
    const dx = dxRows[r];
    const dy = dyRows[r];
    const rowStart = r * cols;
    for (let c = 0; c < cols; c += 1) {
      const i = rowStart + c;
      pos.setXYZ(i, baseX[i] + dx, baseY[i] + dy, baseZ[i]);
    }
  }
  pos.needsUpdate = true;
}

/**
 * Build P4 Car Passenger Scene: Friuli moraine-hills road (Fagagna -> San Daniele del Friuli)
 * with curving & rolling 3D road, Julian Prealps horizon, coherent signage, wet-road HDR glare, and traffic.
 */
export function createCarPassengerScene(renderer = null) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#b9d6ef');
  scene.fog = new THREE.Fog('#b9d6ef', 56, 136);

  const envRT = createRoomEnv(scene, renderer, 0.28, 0.04);

  const focusTargets = [];
  const addFocusMesh = (mesh) => {
    focusTargets.push(mesh);
    return mesh;
  };

  // --- SKY DOME, ROTATING JULIAN PREALPS HORIZON RING & HDR SUN ---
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 128;
  const skyCtx = skyCanvas.getContext('2d');
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const paintSky = (topHex, midHex, horizonHex) => {
    const g = skyCtx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, topHex);
    g.addColorStop(0.45, midHex);
    g.addColorStop(0.56, horizonHex);
    g.addColorStop(1.0, horizonHex);
    skyCtx.fillStyle = g;
    skyCtx.fillRect(0, 0, 4, 128);
    skyTex.needsUpdate = true;
  };
  paintSky('#357bd1', '#86bbea', '#e5eef8');

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(132, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  skyDome.renderOrder = -3;
  scene.add(skyDome);

  const horizonPivot = new THREE.Group();
  scene.add(horizonPivot);

  const sunDiskMat = new THREE.MeshStandardMaterial({
    color: '#fffef5',
    emissive: '#fff4d4',
    emissiveIntensity: 16.0,
    roughness: 0.1,
    fog: false,
    depthWrite: false,
  });
  const sunDisk = new THREE.Mesh(new THREE.SphereGeometry(3.0, 16, 12), sunDiskMat);
  sunDisk.position.set(-32, 26, -118);
  sunDisk.renderOrder = -2;
  horizonPivot.add(sunDisk);

  // Rural Friulian night sky stars rotating smoothly with road heading behind the Prealps ridge
  // Concentrate elevation in [0.09..0.72 rad] so stars appear cleanly through windshield, right window, and low-angle left driver window (max ~0.26 rad)
  const starField = createStarField({
    count: 220,
    radius: 124,
    azCenter: 0,
    azSpan: Math.PI * 2,
    minEl: 0.09,
    maxEl: 0.72,
    size: 1.7,
    opacity: 0.78,
    seed: 19940915,
    renderOrder: -2,
  });
  horizonPivot.add(starField);

  const mtnCanvas = document.createElement('canvas');
  mtnCanvas.width = 1024;
  mtnCanvas.height = 256;
  const mtnCtx = mtnCanvas.getContext('2d');
  const mtnTex = new THREE.CanvasTexture(mtnCanvas);
  mtnTex.colorSpace = THREE.SRGBColorSpace;
  paintMountainHorizonCanvas(mtnCtx, 1024, 256, '#3b5246', '#6b85a3', '#b9d6ef');
  mtnTex.needsUpdate = true;

  // Render mountains AFTER sunDisk (and closer at r=114 < sun r=124) so Prealps cleanly silhouette in front of setting sun
  const mountainRing = new THREE.Mesh(
    new THREE.CylinderGeometry(114, 114, 34, 48, 1, true),
    new THREE.MeshBasicMaterial({ map: mtnTex, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  mountainRing.position.y = 11.5;
  mountainRing.renderOrder = -1;
  horizonPivot.add(mountainRing);

  // --- LIGHTS ---
  const hemiLight = new THREE.HemisphereLight('#d9eaff', '#5d5548', 0.9);
  scene.add(hemiLight);

  const sunTarget = new THREE.Object3D();
  sunTarget.position.set(0, 0, -48);
  scene.add(sunTarget);

  const sunLight = new THREE.DirectionalLight('#fff2dc', 2.8);
  sunLight.position.set(-22, 24, -108);
  sunLight.target = sunTarget;
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 185;
  sunLight.shadow.camera.left = -56;
  sunLight.shadow.camera.right = 56;
  sunLight.shadow.camera.top = 62;
  sunLight.shadow.camera.bottom = -58;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.015;
  scene.add(sunLight);

  // Asymmetric 1990s European (ECE) warm-halogen low beams: left shorter/lower to spare oncoming drivers,
  // right reaching farther along the right verge, delineators, and provincial road signs.
  const ownBeamSpecs = [
    { bx: -0.62, tx: -0.75, ty: 0.15, tz: -24.0, angle: Math.PI * 0.18, penumbra: 0.76, decay: 1.25, dist: 56, scale: 0.85 },
    { bx: 0.62, tx: 1.35, ty: 0.65, tz: -30.0, angle: Math.PI * 0.21, penumbra: 0.72, decay: 1.20, dist: 64, scale: 1.15 },
  ];
  const ownBeamTargets = [];
  const ownBeams = ownBeamSpecs.map((spec) => {
    const spot = new THREE.SpotLight('#ffe4b5', 0, spec.dist, spec.angle, spec.penumbra, spec.decay);
    spot.position.set(spec.bx, 0.68, -1.85);
    const tgt = new THREE.Object3D();
    tgt.position.set(spec.tx, spec.ty, spec.tz);
    scene.add(tgt);
    spot.target = tgt;
    scene.add(spot);
    ownBeamTargets.push({ tgt, spec });
    return { spot, scale: spec.scale };
  });

  const oncomingFlashLight = new THREE.PointLight('#fff4de', 0, 34, 1.6);
  oncomingFlashLight.position.set(-3.9, 0.85, -30);
  scene.add(oncomingFlashLight);

  // Soft night cabin ambient fill + dynamic oncoming-headlight & passing-farmhouse interior sweep (stays strictly inside cabin)
  const cabinFillBaseColor = new THREE.Color('#9ab0c4');
  const cabinSweepColor = new THREE.Color('#ffefd2');
  const dashBounceLight = new THREE.PointLight('#9ab0c4', 0, 2.2, 1.15);
  dashBounceLight.position.set(0.0, 1.24, 0.05);
  scene.add(dashBounceLight);

  // --- CURVING & ROLLING ROAD RIBBON + FRIULIAN MORAINE EMBANKMENTS ---
  const roadTileM = 16.0;
  const roadLenM = 168.0; // spans Z: [-152, +16]
  const roadTex = createRoadAsphaltTexture(roadLenM / roadTileM);
  // Zero envMapIntensity on road/ground prevents RoomEnvironment's indoor studio softboxes from casting fake specular streaks on wet asphalt
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.62, metalness: 0.04, envMapIntensity: 0.0 });
  const roadRibbon = createDeformableRibbon(8.4, roadLenM, 2, 56, -1.95, -68, null);
  const sharedRibbonDx = new Float32Array(roadRibbon.rows);
  const sharedRibbonDy = new Float32Array(roadRibbon.rows);
  const roadMesh = new THREE.Mesh(roadRibbon.geo, roadMat);
  roadMesh.receiveShadow = true;
  roadMesh.frustumCulled = false;
  scene.add(addFocusMesh(roadMesh));

  // Road-and-verge draping warm-halogen low-beam ground pool (compensates for grazing Lambertian loss on asphalt)
  const ownBeamPoolTex = createHeadlightPoolTexture();
  const ownBeamPoolGeo = new THREE.PlaneGeometry(11.5, 48.0, 12, 28);
  ownBeamPoolGeo.rotateX(-Math.PI / 2);
  ownBeamPoolGeo.translate(0.25, 0, -26.0);
  const ownBeamPoolPos = ownBeamPoolGeo.attributes.position;
  const ownBeamPoolBaseX = new Float32Array(ownBeamPoolPos.count);
  const ownBeamPoolBaseZ = new Float32Array(ownBeamPoolPos.count);
  for (let i = 0; i < ownBeamPoolPos.count; i += 1) {
    ownBeamPoolBaseX[i] = ownBeamPoolPos.getX(i);
    ownBeamPoolBaseZ[i] = ownBeamPoolPos.getZ(i);
  }
  const ownBeamPoolMat = new THREE.MeshBasicMaterial({
    map: ownBeamPoolTex,
    color: '#ffebd0',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const ownBeamPoolMesh = new THREE.Mesh(ownBeamPoolGeo, ownBeamPoolMat);
  ownBeamPoolMesh.frustumCulled = false;
  ownBeamPoolMesh.visible = false;
  ownBeamPoolMesh.raycast = NO_RAYCAST;
  scene.add(ownBeamPoolMesh);

  const groundTex = createRoadsideGroundTexture(4, roadLenM / roadTileM);
  const groundMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.94, envMapIntensity: 0.0 });
  const groundRightRibbon = createDeformableRibbon(42, roadLenM, 2, 56, 23.25, -68, computeEmbankmentY);
  const groundRight = new THREE.Mesh(groundRightRibbon.geo, groundMat);
  groundRight.receiveShadow = true;
  groundRight.frustumCulled = false;
  const groundLeftRibbon = createDeformableRibbon(42, roadLenM, 2, 56, -27.15, -68, computeEmbankmentY);
  const groundLeft = new THREE.Mesh(groundLeftRibbon.geo, groundMat);
  groundLeft.receiveShadow = true;
  groundLeft.frustumCulled = false;
  scene.add(groundRight, groundLeft);

  // --- PASSENGER CABIN ---
  const dashTex = createInstrumentClusterTexture();
  const consoleTex = createCenterConsoleTexture();
  const { cabin, wheelPivot, driverHeadGroup, syncDriverArms, dashFaceMat, consoleFaceMat, mirrorMat, glassMat } = buildCabinInterior(
    dashTex,
    consoleTex,
    addFocusMesh
  );
  scene.add(cabin);

  // --- SHARED HDR MATERIALS ---
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#fff6e0',
    emissiveIntensity: 0.6,
    roughness: 0.1,
  });
  const headlightHaloTex = createGlowHaloTexture();
  const carPlateTex = createLicensePlateTexture('UD 629140');
  const headlightHaloMat = new THREE.MeshBasicMaterial({
    map: headlightHaloTex,
    color: '#fff5dc',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#991b1b',
    emissive: '#ff2214',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const houseWindowMat = new THREE.MeshStandardMaterial({
    color: '#343c48',
    emissive: '#ffbe6b',
    emissiveIntensity: 0.0,
    roughness: 0.35,
  });
  const wetHeadTex = createWetStreakTexture('#fff2d4');
  const wetTailTex = createWetStreakTexture('#ff2414');

  // --- COHERENT FRIULI ROUTE SIGNS & CURVE CHEVRONS ---
  const poleMat = new THREE.MeshStandardMaterial({ color: '#5b6470', metalness: 0.6, roughness: 0.42 });
  const uniqueKinds = [...new Set(FRIULI_ROUTE_SIGNS.map((item) => item.kind))];
  const signTextures = Object.fromEntries(uniqueKinds.map((k) => [k, createRoadSignTexture(k)]));
  const signBackMat = new THREE.MeshStandardMaterial({ color: '#8b939c', roughness: 0.65 });
  const roadSigns = FRIULI_ROUTE_SIGNS.map((spec) => {
    const group = new THREE.Group();
    const isRound = spec.kind.startsWith('speed_');
    const isDir = spec.kind.startsWith('dir_');
    const isHamlet = spec.kind.startsWith('hamlet_');
    const isChevron = spec.kind.startsWith('chevron_');

    const postH = isChevron ? 1.30 : 2.35;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, postH, 8), poleMat);
    post.position.y = postH * 0.5;
    post.castShadow = true;

    const faceMat = new THREE.MeshStandardMaterial({
      map: signTextures[spec.kind],
      roughness: 0.36,
      metalness: 0.08,
    });
    const signGeo = isRound
      ? new THREE.CircleGeometry(0.39, 28)
      : isChevron
        ? new THREE.PlaneGeometry(1.15, 0.44)
        : isDir
          ? new THREE.PlaneGeometry(1.68, 0.78)
          : isHamlet
            ? new THREE.PlaneGeometry(1.55, 0.64)
            : new THREE.PlaneGeometry(0.78, 0.78);
    const boardY = isChevron ? 1.18 : 2.22;
    const board = new THREE.Mesh(signGeo, faceMat);
    board.position.set(0, boardY, 0.02);
    board.castShadow = true;
    const back = new THREE.Mesh(signGeo, signBackMat);
    back.position.set(0, boardY, -0.02);
    back.rotation.y = Math.PI;
    back.castShadow = true;
    group.add(post, board, back);
    group.visible = false;
    scene.add(addFocusMesh(group));
    return {
      group,
      s: spec.s,
      lateralX: spec.lateralX,
      yawBias: isChevron ? (spec.side === 'right' ? -0.22 : 0.22) : 0,
    };
  });

  // --- DELINEATOR POSTS (16 pairs along 320 m route) ---
  const postWhiteMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.5 });
  const reflectorRedMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.35, roughness: 0.25 });
  const reflectorWhiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#e2e8f0', emissiveIntensity: 0.30, roughness: 0.25 });
  const delineators = [];
  for (let i = 0; i < 16; i += 1) {
    const group = new THREE.Group();
    for (const [px, refMat] of [
      [2.45, reflectorRedMat],
      [-6.35, reflectorWhiteMat],
    ]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.85, 0.04), postWhiteMat);
      p.position.set(px, 0.425, 0);
      p.castShadow = true;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.14, 0.048), refMat);
      strip.position.set(px, 0.68, 0);
      group.add(p, strip);
    }
    scene.add(group);
    delineators.push({ group, s: i * (ROAD_LOOP_LEN_M / 16) });
  }

  // --- FRIULIAN FARMHOUSES (case friulane around Fagagna hillside stretch) ---
  const houseSpecs = [
    { s: 156, x: 11.5, rotY: -Math.PI * 0.52, col: '#dfd0b8' },
    { s: 174, x: -14.8, rotY: Math.PI * 0.46, col: '#d8b796' },
    { s: 190, x: 13.0, rotY: -Math.PI * 0.44, col: '#e2dcd0' },
    { s: 280, x: -16.2, rotY: Math.PI * 0.55, col: '#d9c5a3' },
  ];
  const houses = houseSpecs.map((h) => {
    const mesh = buildFriulianHouse(h.col, houseWindowMat);
    scene.add(mesh);
    return { group: mesh, s: h.s, lateralX: h.x, baseRotY: h.rotY };
  });

  // --- ROADSIDE TREES (36 cypresses, pines & deciduous trees along 320 m route, shared materials & geometries) ---
  const treeShared = {
    trunkMat: new THREE.MeshStandardMaterial({ color: '#4c3a2b', roughness: 0.92 }),
    pineMat0: new THREE.MeshStandardMaterial({ color: '#244028', roughness: 0.88 }),
    pineMat1: new THREE.MeshStandardMaterial({ color: '#2e4f30', roughness: 0.88 }),
    leafMat: new THREE.MeshStandardMaterial({ color: '#395a33', roughness: 0.86 }),
    trunkGeo0: new THREE.CylinderGeometry(0.11, 0.15, 1.6, 6),
    foliageGeo0: new THREE.ConeGeometry(0.72, 6.2, 8),
    trunkGeo1: new THREE.CylinderGeometry(0.14, 0.20, 2.0, 6),
    coneGeo1a: new THREE.ConeGeometry(1.7, 3.4, 7),
    coneGeo1b: new THREE.ConeGeometry(1.25, 2.8, 7),
    trunkGeo2: new THREE.CylinderGeometry(0.14, 0.20, 2.5, 6),
    crownGeo2: new THREE.IcosahedronGeometry(1.22, 1),
  };
  const trees = [];
  for (let i = 0; i < 36; i += 1) {
    const sideRight = i % 2 === 0;
    const tree = buildTree(i % 3, treeShared);
    const lateralJitter = ((i * 37) % 10) * 0.72;
    const x = sideRight ? 5.4 + lateralJitter : -(8.4 + lateralJitter);
    const scale = 0.85 + ((i * 19) % 7) * 0.08;
    tree.scale.setScalar(scale);
    scene.add(tree);
    trees.push({ group: tree, s: (i / 36) * ROAD_LOOP_LEN_M, lateralX: x });
  }

  // --- TRAFFIC: LEAD HATCHBACK (our lane) & 4 VARIED ONCOMING VEHICLES (shared 1990s Italian car assets) ---
  const trafficShared = createSharedVehicleAssets({ carPlateTex });
  const leadCar = buildTrafficVehicle({
    bodyColor: '#8d2d2d',
    kind: 'hatch',
    facingViewer: false,
    headlightMat,
    headlightHaloMat,
    taillightMat,
    wetHeadTex,
    wetTailTex,
    shared: trafficShared,
    scene,
  });
  scene.add(addFocusMesh(leadCar.group));

  const oncomingSpecs = [
    { col: '#c9ced6', kind: 'sedan' },
    { col: '#eef1f5', kind: 'van' },
    { col: '#2e4a62', kind: 'hatch' },
    { col: '#3d454d', kind: 'sedan' },
  ];
  const oncomingTraffic = createOncomingTrafficState(oncomingSpecs.length, Math.random, ITALIAN_CAR_PALETTE.length);
  const oncomingCars = oncomingSpecs.map((spec, idx) => {
    const slot = oncomingTraffic[idx];
    const initColor = spec.kind === 'van' ? spec.col : ITALIAN_CAR_PALETTE[slot.colorIdx];
    const car = buildTrafficVehicle({
      bodyColor: initColor,
      kind: spec.kind,
      facingViewer: true,
      headlightMat,
      headlightHaloMat,
      taillightMat,
      wetHeadTex,
      wetTailTex,
      shared: trafficShared,
      scene,
    });
    scene.add(addFocusMesh(car.group));
    return { ...car, kind: spec.kind, slot };
  });

  // P7 pickable 1990s Bonelli-format comic book ("Dilan Cjan — Aganis!") anchored to rolling passenger dash
  const comicRestAnchor = new THREE.Object3D();
  comicRestAnchor.position.set(0.44, 0.94 + COMIC_THICKNESS_M * 0.5 + 0.001, -0.43);
  comicRestAnchor.rotation.set(0, -0.22, 0);
  cabin.add(comicRestAnchor);
  cabin.updateMatrixWorld(true);
  const comicBook = createComicBookProp({
    restPos: comicRestAnchor.getWorldPosition(new THREE.Vector3()),
    restEuler: new THREE.Euler(0, -0.22, 0),
  });
  scene.add(addFocusMesh(comicBook.root));
  const pickables = [comicBook.pickable];

  const seatPose = {
    position: new THREE.Vector3(0.36, 1.16, 0.20),
    xrPosition: new THREE.Vector3(0.36, 1.16, 0.16),
    yaw: 0.0,
    pitch: -0.02,
  };
  const vrBounds = { minX: -0.72, maxX: 0.72, minZ: -0.36, maxZ: 1.15 };
  const vrClipBoxes = [
    { minX: 0.12, maxX: 0.60, minY: 0.45, maxY: 1.32, minZ: 0.37, maxZ: 0.52 },
    { minX: -0.62, maxX: -0.14, minY: 0.45, maxY: 1.32, minZ: 0.31, maxZ: 0.48 },
    { minX: -0.75, maxX: 0.75, minY: 0.45, maxY: 0.95, minZ: -0.95, maxZ: -0.26 },
    { minX: -0.75, maxX: 0.75, minY: 0.95, maxY: 1.52, minZ: -0.95, maxZ: -0.34 },
    { minX: -0.80, maxX: 0.80, minY: 1.44, maxY: 1.65, minZ: -0.35, maxZ: 1.65 },
    { minX: 0.71, maxX: 0.95, minY: 0.40, maxY: 1.50, minZ: -0.45, maxZ: 1.55 },
    { minX: -0.95, maxX: -0.71, minY: 0.40, maxY: 1.50, minZ: -0.45, maxZ: 1.55 },
    { minX: -0.80, maxX: 0.80, minY: 0.40, maxY: 1.50, minZ: 1.15, maxZ: 1.65 },
  ];
  const standPose = {
    position: seatPose.position.clone(),
    yaw: seatPose.yaw,
    pitch: seatPose.pitch,
  };

  // Zero-GC update scratch objects
  let simTime = 0;
  let travelDist = 0;
  let lastTimeOfDay = null;
  let currentRoadLight = computeRoadLighting('sunny');
  let worldDirty = true;
  let closestOncomingZ = -999;
  let closestOncomingX = -3.9;
  let closestOncomingY = 0;
  let comicHeadlightPulse = 0;
  let closestHousePulse = 0;
  let lastSteerAng = 0;
  const forward = new THREE.Vector3();
  const sunWorldDir = new THREE.Vector3(-0.24, 0.20, -0.95).normalize();
  const toOncoming = new THREE.Vector3();
  // Tilt +Y comic face upright toward passenger with natural 22 deg upward reading angle
  const comicTiltQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI * 0.38, 0, 0));
  const eyeTracker = createEyeOcclusionTracker({
    focusTargets,
    pickables,
    seatAnchorPos: seatPose.position,
    // Keep held comic strictly inside practical passenger-side reach (never invades driver/console, doorR, dash, roof, or lap)
    worldBounds: {
      minX: 0.10,
      maxX: 0.665,
      minY: 0.72,
      maxY: 1.24,
      minZ: -0.255,
      maxZ: 0.22,
    },
    heldSwayFn: (_entry, st, out) => {
      if (st?.settingsOpen) return;
      out.x = Math.sin(simTime * 2.1) * 0.0008;
      out.y = Math.sin(simTime * 5.8) * 0.0012 + Math.sin(simTime * 11.3) * 0.0005;
      out.roll = -lastSteerAng * 0.012;
    },
    heldTiltFn: () => comicTiltQuat,
    heldFocusMaxZ: 0.55,
    heldFocusMaxY: 0.16,
    defaultFocusDistM: 24.0,
    rayNear: 0.02,
    rayFar: CAR_FAR_CLIP,
    minFocusDist: 0.08,
  });

  function placeRouteObject(objGroup, itemS, lateralX, yawBias = 0, useEmbankment = false) {
    const ahead = wrapLoopZ(itemS - travelDist, -18.0, ROAD_LOOP_LEN_M);
    const z = -ahead;
    // Spawn behind fog.far (<=108 m) inside CAR_FAR_CLIP so props dissolve seamlessly out of fog without pop-in
    const visible = z > -118.0 && z < 16.0;
    objGroup.visible = visible;
    if (!visible) return z;
    const off = computeRoadRelativeOffset(z, travelDist, roadOffScratch);
    const embankY = useEmbankment ? computeEmbankmentY(lateralX) : 0;
    objGroup.position.set(lateralX + off.dx, off.dy + embankY, z);
    objGroup.rotation.y = off.yaw + yawBias;
    return z;
  }

  function updateScene(dt, state, camera) {
    const step = Math.min(dt || 0, 0.1);
    const paused = Boolean(state.settingsOpen);

    if (!paused) {
      simTime += step;
      travelDist += CAR_CRUISE_SPEED_MPS * step;

      const uvDelta = (CAR_CRUISE_SPEED_MPS * step) / roadTileM;
      roadTex.offset.y = (roadTex.offset.y + uvDelta) % 1.0;
      groundTex.offset.y = (groundTex.offset.y + uvDelta) % 1.0;

      stepOncomingTraffic(oncomingTraffic, step, Math.random, ITALIAN_CAR_PALETTE.length);
      for (const oc of oncomingCars) {
        if (oc.slot.respawned && oc.kind !== 'van') {
          oc.bodyMat.color.set(ITALIAN_CAR_PALETTE[oc.slot.colorIdx]);
        }
      }
      worldDirty = true;
    }

    const todId = TIME_OF_DAY_PRESETS[state.timeOfDay] ? state.timeOfDay : 'sunny';
    const todPreset = TIME_OF_DAY_PRESETS[todId];
    const lightingChanged = todId !== lastTimeOfDay;

    if (lightingChanged) {
      lastTimeOfDay = todId;
      currentRoadLight = computeRoadLighting(todId);
      worldDirty = true;

      scene.background.set(currentRoadLight.fogColor);
      scene.fog.color.set(currentRoadLight.fogColor);
      scene.fog.near = currentRoadLight.fogNear;
      scene.fog.far = currentRoadLight.fogFar;
      paintSky(currentRoadLight.skyTop, currentRoadLight.skyMid, currentRoadLight.skyHorizon);
      mountainRing.visible = todId !== 'foggy';
      if (mountainRing.visible) {
        paintMountainHorizonCanvas(
          mtnCtx,
          1024,
          256,
          currentRoadLight.mountainNear,
          currentRoadLight.mountainFar,
          currentRoadLight.fogColor
        );
        mtnTex.needsUpdate = true;
      }

      sunDisk.visible = currentRoadLight.sunVisible;
      starField.visible = todId === 'night';
      sunDisk.position.set(currentRoadLight.sunPos[0], currentRoadLight.sunPos[1], currentRoadLight.sunPos[2]);
      sunDiskMat.emissiveIntensity = currentRoadLight.sunEmissive;

      hemiLight.color.set(todPreset.hemiSky);
      hemiLight.groundColor.set(todPreset.hemiGround);
      hemiLight.intensity = todPreset.hemiInt + (todId === 'night' ? 0.08 : 0.02);

      sunLight.color.set(todPreset.sunColor);
      sunLight.intensity = todPreset.sunInt * 0.85;

      roadMat.roughness = currentRoadLight.roadRoughness;
      roadMat.metalness = currentRoadLight.roadMetalness;

      headlightMat.emissiveIntensity = currentRoadLight.headlightEmissive;
      headlightHaloMat.opacity = currentRoadLight.wetness * 0.65;
      const showHalo = currentRoadLight.wetness > 0.001;
      for (const oc of oncomingCars) {
        for (const h of oc.halos) h.visible = showHalo;
      }
      taillightMat.emissiveIntensity = currentRoadLight.taillightEmissive;
      dashFaceMat.emissiveIntensity = currentRoadLight.dashEmissive;
      consoleFaceMat.emissiveIntensity = currentRoadLight.dashEmissive * 0.9;
      paintCenterConsoleClock(consoleTex, getClockTimeForTod(todId).label);
      houseWindowMat.emissiveIntensity = currentRoadLight.houseWindowEmissive;
      mirrorMat.color.set(currentRoadLight.mirrorColor);
      glassMat.opacity = 0.005 + todPreset.outdoorLux * 0.032;

      for (const b of ownBeams) {
        b.spot.intensity = currentRoadLight.ownBeamIntensity * b.scale;
      }
      ownBeamPoolMat.opacity = currentRoadLight.ownBeamPoolOpacity;
      ownBeamPoolMesh.visible = currentRoadLight.ownBeamPoolOpacity > 0.002;

      reflectorRedMat.emissiveIntensity = todId === 'night' || todId === 'dusk' ? 1.8 : todId === 'foggy' ? 0.75 : 0.2;
      reflectorWhiteMat.emissiveIntensity = todId === 'night' || todId === 'dusk' ? 1.4 : todId === 'foggy' ? 0.65 : 0.15;
      scene.environmentIntensity = (todId === 'night' ? 0.015 : 0.018) + todPreset.outdoorLux * 0.28;
    }

    if (worldDirty) {
      // Deform curving & rolling road + grassy hillsides from one shared 57-row curve table
      fillRoadRibbonOffsets(roadRibbon.zRows, travelDist, sharedRibbonDx, sharedRibbonDy);
      deformRibbonWithTable(roadRibbon, sharedRibbonDx, sharedRibbonDy);
      deformRibbonWithTable(groundRightRibbon, sharedRibbonDx, sharedRibbonDy);
      deformRibbonWithTable(groundLeftRibbon, sharedRibbonDx, sharedRibbonDy);

      // Rotate distant horizon & sun azimuth with road heading; steer wheel & subtle body roll into bends
      const heading = computeRoadHeadingRad(travelDist);
      horizonPivot.rotation.y = heading;
      const steerAng = computeSteeringWheelAngle(travelDist);
      lastSteerAng = steerAng;
      wheelPivot.rotation.z = steerAng;
      syncDriverArms();
      driverHeadGroup.rotation.y = steerAng * 0.25;
      cabin.rotation.z = -steerAng * 0.022;
      cabin.updateMatrixWorld(true);
      comicRestAnchor.getWorldPosition(comicBook.pickable.restPosition);
      comicRestAnchor.getWorldQuaternion(comicBook.pickable.restQuaternion);
      if (state.holding !== comicBook.pickable.id && !eyeTracker.isTransitioning(comicBook.pickable.id)) {
        comicBook.root.position.copy(comicBook.pickable.restPosition);
        comicBook.root.quaternion.copy(comicBook.pickable.restQuaternion);
      }

      // Position looping route props & landmarks cleanly along the live curve
      for (const sg of roadSigns) {
        placeRouteObject(sg.group, sg.s, sg.lateralX, sg.yawBias);
      }
      for (const d of delineators) {
        placeRouteObject(d.group, d.s, 0);
      }
      closestHousePulse = 0;
      const housesLit = currentRoadLight.houseWindowEmissive > 0.5;
      for (const h of houses) {
        const hz = placeRouteObject(h.group, h.s, h.lateralX, h.baseRotY, true);
        if (housesLit && Math.abs(hz) < 18.0 && Math.abs(h.lateralX) < 22.0) {
          const hp = (1.0 - Math.abs(hz) / 18.0) * (1.0 - Math.abs(h.lateralX) / 22.0);
          if (hp > closestHousePulse) closestHousePulse = hp;
        }
      }
      for (const tr of trees) {
        placeRouteObject(tr.group, tr.s, tr.lateralX, 0, true);
      }

      // Position lead car & oncoming cars on curved/rolling road surface
      const leadZ = computeLeadCarZ(simTime);
      const leadOff = computeRoadRelativeOffset(leadZ, travelDist, roadOffScratch);
      leadCar.group.position.set(leadOff.dx, leadOff.dy + Math.sin(simTime * 5.2) * 0.008, leadZ);
      leadCar.group.rotation.set(leadOff.pitch, leadOff.yaw, 0, 'YXZ');

      closestOncomingZ = -999;
      closestOncomingX = -3.9;
      closestOncomingY = 0;
      for (const oc of oncomingCars) {
        const z = oc.slot.relZ;
        const vis = z > -118.0 && z < 16.0;
        oc.group.visible = vis;
        if (!vis) continue;
        const off = computeRoadRelativeOffset(z, travelDist, roadOffScratch);
        const wx = -3.90 + oc.slot.laneJitterX + off.dx;
        oc.group.position.set(wx, off.dy, z);
        oc.group.rotation.set(off.pitch, off.yaw, 0, 'YXZ');
        // Smoothly scale additive headlight halos down to 0 before current fog.far so distant cars never pop bright dots
        const haloScale = Math.min(1, Math.max(0, (currentRoadLight.fogFar - 2.0 + z) / 26.0));
        for (const h of oc.halos) {
          h.scale.setScalar(haloScale);
        }
        if (z < -1.0 && z > -48.0 && z > closestOncomingZ) {
          closestOncomingZ = z;
          closestOncomingX = wx;
          closestOncomingY = off.dy;
        }
      }

      // Keep 1990s fixed low beams aligned to chassis -Z while tracking crest/dip pitch so beams sweep authentically on curves
      for (const { tgt, spec } of ownBeamTargets) {
        const beamOff = computeRoadRelativeOffset(spec.tz, travelDist, roadOffScratch);
        tgt.position.set(spec.tx, spec.ty + beamOff.dy, spec.tz);
      }

      // Drape own headlight ground pool over curved road & flanking embankments along fixed chassis -Z heading
      if (ownBeamPoolMesh.visible) {
        const count = ownBeamPoolPos.count;
        let lastZ = Infinity;
        let cachedDx = 0;
        let cachedDy = 0;
        for (let i = 0; i < count; i += 1) {
          const bz = ownBeamPoolBaseZ[i];
          if (bz !== lastZ) {
            lastZ = bz;
            computeRoadRelativeOffset(bz, travelDist, roadOffScratch);
            cachedDx = roadOffScratch.dx;
            cachedDy = roadOffScratch.dy;
          }
          const bx = ownBeamPoolBaseX[i];
          const roadRelX = bx - cachedDx;
          ownBeamPoolPos.setXYZ(i, bx, cachedDy + computeEmbankmentY(roadRelX) + 0.032, bz);
        }
        ownBeamPoolPos.needsUpdate = true;
      }

      // Update road-conforming wet reflections (follows roadGlobalX/Y spline to eliminate hill-clipping & Z-fighting flicker)
      const wetHeadOp = currentRoadLight.wetness * 0.28;
      const wetTailOp = currentRoadLight.wetness * 0.26;
      const fogFar = currentRoadLight.fogFar;
      for (const wr of leadCar.wetRibbons) {
        updateWetStreakRibbon(wr.ribbon, wr.lx, leadZ + wr.zOffset, travelDist, wetTailOp, fogFar);
      }
      for (const oc of oncomingCars) {
        for (const wr of oc.wetRibbons) {
          updateWetStreakRibbon(wr.ribbon, -3.90 + oc.slot.laneJitterX + wr.lx, oc.slot.relZ + wr.zOffset, travelDist, wetHeadOp, fogFar);
        }
      }

      if (closestOncomingZ > -900 && currentRoadLight.headlightEmissive > 2.0) {
        oncomingFlashLight.position.set(closestOncomingX, closestOncomingY + 0.85, closestOncomingZ + 2.2);
        const prox = Math.max(0, 1.0 - Math.abs(closestOncomingZ) / 48.0);
        const nearFade = Math.min(1, Math.max(0, (-closestOncomingZ - 1.0) / 4.5));
        const flashGain = todId === 'foggy' ? 0.28 : 0.85;
        oncomingFlashLight.intensity = prox * prox * nearFade * currentRoadLight.headlightEmissive * flashGain;
        comicHeadlightPulse = prox * prox * nearFade * (todId === 'foggy' ? 0.35 : 1.0);
      } else {
        oncomingFlashLight.intensity = 0;
        comicHeadlightPulse = 0;
      }

      // Realistic dark-adapted cabin fill + warm sweep from oncoming headlights & passing lit farmhouses
      if (todId === 'night' || todId === 'dusk') {
        const isNight = todId === 'night';
        const baseFill = isNight ? 0.32 : 0.18;
        const sweepGain = comicHeadlightPulse * (isNight ? 1.65 : 0.90) + closestHousePulse * (isNight ? 0.45 : 0.20);
        dashBounceLight.intensity = baseFill + sweepGain;
        const warmMix = Math.min(1, comicHeadlightPulse * 1.15 + closestHousePulse * 0.75);
        dashBounceLight.color.lerpColors(cabinFillBaseColor, cabinSweepColor, warmMix);
      } else {
        dashBounceLight.intensity = 0.0;
      }

      // Sync horizonPivot world matrix before reading sun direction (no 1-frame shadow lag in bends or on T switch)
      horizonPivot.updateMatrixWorld(true);
      sunDisk.getWorldPosition(sunWorldDir).normalize();
      if (currentRoadLight.sunVisible) {
        sunLight.position.set(
          sunTarget.position.x + sunWorldDir.x * 76,
          Math.max(8.0, sunWorldDir.y * 76),
          sunTarget.position.z + sunWorldDir.z * 76
        );
      } else {
        // Park overhead/behind at night so faint moonlight never throws a fake forward specular stripe down the wet road
        sunLight.position.set(14, 38, 24);
      }

      worldDirty = false;
    }

    if (!camera) return;
    camera.updateMatrixWorld(true);
    camera.getWorldDirection(forward);

    const sunAlign = currentRoadLight.sunVisible ? Math.max(0, forward.dot(sunWorldDir)) : 0;
    let oncomingGlare = 0;
    if (closestOncomingZ > -900 && currentRoadLight.headlightEmissive > 2.0) {
      toOncoming.set(
        closestOncomingX - camera.position.x,
        closestOncomingY + 0.65 - camera.position.y,
        closestOncomingZ - camera.position.z
      );
      const dist = toOncoming.length();
      if (dist > 0.5) {
        const align = Math.max(0, forward.dot(toOncoming.divideScalar(dist)));
        oncomingGlare = Math.pow(align, 3.0) * Math.max(0, 1.0 - dist / 46.0) * 0.65;
      }
    }
    state.eyelidLight = Math.min(
      1,
      Math.max(0.02, 0.03 + todPreset.outdoorLux * (0.18 + sunAlign * 0.78) + oncomingGlare)
    );

    const cabinShade = computeComicCabinShade(todPreset.outdoorLux, closestHousePulse * 0.35, comicHeadlightPulse);
    comicBook.update(step, state.language, cabinShade);
    eyeTracker.update(dt, state, camera, forward);
  }

  function dispose() {
    comicBook.dispose();
    trafficShared.dispose();
    disposeScene(
      scene,
      [skyTex, mtnTex, headlightHaloTex, carPlateTex, wetHeadTex, wetTailTex, ownBeamPoolTex],
      envRT
    );
  }

  return {
    id: 'car_passenger',
    defaultMode: 'seated',
    canStand: false,
    farClip: CAR_FAR_CLIP,
    seatPanBounds: { minX: -0.10, maxX: 0.10, minZ: -0.14, maxZ: 0.08 },
    bounds: { minX: -1.0, maxX: 1.0, minZ: -1.0, maxZ: 1.0 },
    scene,
    deskPos: new THREE.Vector3(0.36, 0.85, -0.35),
    seatPose,
    standPose,
    pickables,
    colliders: [],
    vrBounds,
    vrClipBoxes,
    vrCeilingY: 1.44,
    updateScene,
    dispose,
  };
}
