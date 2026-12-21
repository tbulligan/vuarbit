/**
 * Pure Friulian moraine-hill curving road spline, coherent regional signage,
 * traffic headway, and day/night glare lighting math for P4 Car Passenger.
 * Zero DOM or Three.js dependencies so Node unit tests verify directly.
 */

export const CAR_CRUISE_SPEED_MPS = 18.0; // ~65 km/h Friulian provincial road (SR 464 / SP 49)
export const ONCOMING_CLOSING_SPEED_MPS = 34.0; // nominal combined relative speed (~122 km/h)
export const ONCOMING_SPAWN_Z = -132.0; // behind fog.far (<=108 m) so spawns dissolve cleanly from fog
const ONCOMING_DESPAWN_Z = 18.0;
export const ONCOMING_MIN_GAP_M = 22.0; // minimum headway so faster oncoming vehicles never clip slower ones
export const ROAD_LOOP_LEN_M = 320.0; // full scenic loop with left & right sweeping moraine bends
export const ROAD_Z_MIN = -140.0;
export const ROAD_Z_MAX = ROAD_Z_MIN + ROAD_LOOP_LEN_M;
export const CAR_FAR_CLIP = 140.0;

const TWO_PI_OVER_LOOP = (Math.PI * 2) / ROAD_LOOP_LEN_M;

/**
 * Wrap any world coordinate seamlessly into [zMin, zMin + loopLen).
 */
export function wrapLoopZ(z, zMin = ROAD_Z_MIN, loopLen = ROAD_LOOP_LEN_M) {
  const safeZ = Number.isFinite(z) ? z : zMin;
  const span = Math.max(1, Number.isFinite(loopLen) ? loopLen : ROAD_LOOP_LEN_M);
  const rel = (((safeZ - zMin) % span) + span) % span;
  return zMin + rel;
}

/**
 * Periodic global centerline X(s) for the Fagagna -> San Daniele moraine road.
 * Curves left smoothly around s ~ 80 m (curvature < 0) and right around s ~ 240 m (curvature > 0).
 */
function roadGlobalX(s) {
  const safeS = Number.isFinite(s) ? s : 0;
  return 16.0 * Math.sin(safeS * TWO_PI_OVER_LOOP) + 4.2 * Math.sin(safeS * 2.0 * TWO_PI_OVER_LOOP + 0.55);
}

function roadGlobalSlopeX(s) {
  const safeS = Number.isFinite(s) ? s : 0;
  return (
    16.0 * TWO_PI_OVER_LOOP * Math.cos(safeS * TWO_PI_OVER_LOOP) +
    8.4 * TWO_PI_OVER_LOOP * Math.cos(safeS * 2.0 * TWO_PI_OVER_LOOP + 0.55)
  );
}

export function roadGlobalCurvatureX(s) {
  const safeS = Number.isFinite(s) ? s : 0;
  const k2 = TWO_PI_OVER_LOOP * TWO_PI_OVER_LOOP;
  return (
    -16.0 * k2 * Math.sin(safeS * TWO_PI_OVER_LOOP) -
    16.8 * k2 * Math.sin(safeS * 2.0 * TWO_PI_OVER_LOOP + 0.55)
  );
}

/**
 * Gentle Friulian moraine hills elevation profile Y(s) (+/- 2.2 m smooth crests & dips).
 */
function roadGlobalY(s) {
  const safeS = Number.isFinite(s) ? s : 0;
  return 1.7 * Math.sin(safeS * TWO_PI_OVER_LOOP + 0.85) + 0.55 * Math.cos(safeS * 2.0 * TWO_PI_OVER_LOOP);
}

function roadGlobalSlopeY(s) {
  const safeS = Number.isFinite(s) ? s : 0;
  return (
    1.7 * TWO_PI_OVER_LOOP * Math.cos(safeS * TWO_PI_OVER_LOOP + 0.85) -
    1.1 * TWO_PI_OVER_LOOP * Math.sin(safeS * 2.0 * TWO_PI_OVER_LOOP)
  );
}

/**
 * Tangent-frame offset (dx, dy, yaw, pitch) of a road point at car-local Z (z < 0 ahead)
 * when the car is at continuous road arc distance s0.
 * Strictly satisfies dx(0, s0) = 0, dy(0, s0) = 0, yaw(0, s0) = 0 so the car stays aligned with its lane.
 */
export function computeRoadRelativeOffset(z, s0, out = null) {
  const ahead = -(Number.isFinite(z) ? z : 0);
  const baseS = Number.isFinite(s0) ? s0 : 0;
  const s = baseS + ahead;
  const x0 = roadGlobalX(baseS);
  const sx0 = roadGlobalSlopeX(baseS);
  const y0 = roadGlobalY(baseS);
  const sy0 = roadGlobalSlopeY(baseS);
  const dx = roadGlobalX(s) - x0 - ahead * sx0;
  const dy = roadGlobalY(s) - y0 - ahead * sy0;
  const yaw = -Math.atan(roadGlobalSlopeX(s) - sx0);
  const pitch = Math.atan(roadGlobalSlopeY(s) - sy0);
  if (out) {
    out.dx = dx;
    out.dy = dy;
    out.yaw = yaw;
    out.pitch = pitch;
    return out;
  }
  return { dx, dy, yaw, pitch };
}

/**
 * Fill shared (dx, dy) curve offsets for a sorted array of unique ribbon Z rows (zero per-frame allocs).
 */
export function fillRoadRibbonOffsets(zRows, s0, dxOut, dyOut) {
  const baseS = Number.isFinite(s0) ? s0 : 0;
  const x0 = roadGlobalX(baseS);
  const sx0 = roadGlobalSlopeX(baseS);
  const y0 = roadGlobalY(baseS);
  const sy0 = roadGlobalSlopeY(baseS);
  for (let i = 0; i < zRows.length; i += 1) {
    const ahead = -zRows[i];
    const s = baseS + ahead;
    dxOut[i] = roadGlobalX(s) - x0 - ahead * sx0;
    dyOut[i] = roadGlobalY(s) - y0 - ahead * sy0;
  }
}

/**
 * Instantaneous global road heading (radians) used to rotate the distant Julian Prealps & sun azimuth.
 */
export function computeRoadHeadingRad(s0) {
  return Math.atan(roadGlobalSlopeX(s0));
}

/**
 * Steering wheel rotation angle (radians around +Z, negative = clockwise right turn) from live curvature.
 */
export function computeSteeringWheelAngle(s0) {
  const k = roadGlobalCurvatureX(s0);
  return Math.max(-0.55, Math.min(0.55, -k * 52.0));
}

/**
 * Coherent Fagagna -> San Daniele del Friuli provincial route signs (s in [0, 320 m)),
 * placed strictly in sync with the physical left bend (s ~ 75..125 m) and right bend (s ~ 225..275 m).
 */
export const FRIULI_ROUTE_SIGNS = Object.freeze([
  Object.freeze({ s: 24, kind: 'dir_fagagna', side: 'right', lateralX: 3.1 }),
  Object.freeze({ s: 54, kind: 'warning_curve_left', side: 'right', lateralX: 2.95 }),
  Object.freeze({ s: 82, kind: 'chevron_left', side: 'right', lateralX: 2.65 }),
  Object.freeze({ s: 96, kind: 'chevron_left', side: 'right', lateralX: 2.65 }),
  Object.freeze({ s: 110, kind: 'chevron_left', side: 'right', lateralX: 2.65 }),
  Object.freeze({ s: 146, kind: 'speed_50', side: 'right', lateralX: 2.95 }),
  Object.freeze({ s: 162, kind: 'hamlet_fagagna', side: 'right', lateralX: 3.05 }),
  Object.freeze({ s: 196, kind: 'warning_curve_right', side: 'right', lateralX: 2.95 }),
  Object.freeze({ s: 226, kind: 'chevron_right', side: 'left', lateralX: -6.55 }),
  Object.freeze({ s: 240, kind: 'chevron_right', side: 'left', lateralX: -6.55 }),
  Object.freeze({ s: 254, kind: 'chevron_right', side: 'left', lateralX: -6.55 }),
  Object.freeze({ s: 286, kind: 'dir_san_daniele', side: 'right', lateralX: 3.1 }),
  Object.freeze({ s: 306, kind: 'speed_70', side: 'right', lateralX: 2.95 }),
]);

/**
 * Smooth lead-car distance ahead in our lane (meters, negative Z in front of camera).
 */
export function computeLeadCarZ(simTime) {
  const t = Number.isFinite(simTime) ? simTime : 0;
  return -23.0 + Math.sin(t * 0.35) * 3.0;
}

const oncomingOrderScratch = [];

function nextUnitRand(rng) {
  const v = typeof rng === 'function' ? rng() : Math.random();
  return Number.isFinite(v) ? Math.min(0.999999, Math.max(0, v)) : 0.5;
}

/**
 * Sample irregular rural oncoming headway (meters): mix of tight 2-3 car platoons,
 * typical solitary vehicles, and longer dark stretches with zero oncoming traffic.
 */
function sampleOncomingGapM(rng = Math.random) {
  const r = nextUnitRand(rng);
  if (r < 0.32) return 24.0 + nextUnitRand(rng) * 24.0; // platoon follower (~0.7..1.4 s)
  if (r < 0.75) return 62.0 + nextUnitRand(rng) * 82.0; // normal rural gap (~1.8..4.2 s)
  return 165.0 + nextUnitRand(rng) * 145.0; // quiet dark stretch (~4.8..9.1 s)
}

/**
 * Sample oncoming vehicle closing speed (m/s) around nominal ONCOMING_CLOSING_SPEED_MPS.
 */
function sampleOncomingSpeedMps(rng = Math.random) {
  return ONCOMING_CLOSING_SPEED_MPS - 4.5 + nextUnitRand(rng) * 9.0; // ~29.5..38.5 m/s
}

/**
 * Create initial irregular oncoming traffic slots spaced behind the initial approaching vehicle.
 */
export function createOncomingTrafficState(count = 4, rng = Math.random, paletteLen = 8) {
  const safeCount = Math.max(1, Math.floor(count));
  const safePal = Math.max(1, Math.floor(paletteLen));
  const slots = [];
  let z = -(34.0 + nextUnitRand(rng) * 34.0);
  for (let i = 0; i < safeCount; i += 1) {
    if (i > 0) z -= sampleOncomingGapM(rng);
    slots.push({
      relZ: z,
      speedMps: sampleOncomingSpeedMps(rng),
      laneJitterX: (nextUnitRand(rng) - 0.5) * 0.22,
      colorIdx: Math.floor(nextUnitRand(rng) * safePal),
      respawned: false,
    });
  }
  return slots;
}

/**
 * Advance irregular oncoming traffic with zero-GC anti-clipping headway enforcement and non-metronomic respawns.
 */
export function stepOncomingTraffic(slots, dt, rng = Math.random, paletteLen = 8) {
  const step = Math.max(0, Number.isFinite(dt) ? dt : 0);
  const safePal = Math.max(1, Math.floor(paletteLen));
  const n = slots.length;
  for (let i = 0; i < n; i += 1) {
    const s = slots[i];
    s.respawned = false;
    s.relZ += s.speedMps * step;
  }

  // Enforce safe headway front-to-back (highest relZ is closest/leading) via zero-GC insertion sort
  oncomingOrderScratch.length = n;
  for (let i = 0; i < n; i += 1) oncomingOrderScratch[i] = i;
  for (let i = 1; i < n; i += 1) {
    const key = oncomingOrderScratch[i];
    const keyZ = slots[key].relZ;
    let j = i - 1;
    while (j >= 0 && slots[oncomingOrderScratch[j]].relZ < keyZ) {
      oncomingOrderScratch[j + 1] = oncomingOrderScratch[j];
      j -= 1;
    }
    oncomingOrderScratch[j + 1] = key;
  }
  for (let k = 1; k < n; k += 1) {
    const ahead = slots[oncomingOrderScratch[k - 1]];
    const behind = slots[oncomingOrderScratch[k]];
    const maxZ = ahead.relZ - ONCOMING_MIN_GAP_M;
    if (behind.relZ > maxZ) {
      behind.relZ = maxZ;
      if (behind.speedMps > ahead.speedMps) behind.speedMps = ahead.speedMps;
    }
  }

  for (let i = 0; i < n; i += 1) {
    const s = slots[i];
    if (s.relZ <= ONCOMING_DESPAWN_Z) continue;
    let furthestZ = ONCOMING_SPAWN_Z;
    for (let j = 0; j < n; j += 1) {
      if (j !== i && slots[j].relZ < furthestZ) furthestZ = slots[j].relZ;
    }
    s.relZ = furthestZ - sampleOncomingGapM(rng);
    s.speedMps = sampleOncomingSpeedMps(rng);
    s.laneJitterX = (nextUnitRand(rng) - 0.5) * 0.22;
    const nextColor = Math.floor(nextUnitRand(rng) * safePal);
    s.colorIdx = nextColor === s.colorIdx ? (nextColor + 1) % safePal : nextColor;
    s.respawned = true;
  }
}

const ROAD_LIGHTING_PROFILES = Object.freeze({
  sunny: Object.freeze({
    fogColor: '#b9d6ef',
    fogNear: 46,
    fogFar: 108,
    skyTop: '#357bd1',
    skyMid: '#86bbea',
    skyHorizon: '#e5eef8',
    mountainNear: '#3b5246',
    mountainFar: '#6b85a3',
    sunVisible: true,
    sunEmissive: 16.0,
    sunPos: Object.freeze([-32, 30, -118]),
    roadRoughness: 0.72,
    roadMetalness: 0.02,
    wetness: 0.0,
    headlightEmissive: 0.6,
    taillightEmissive: 1.4,
    ownBeamIntensity: 0.0,
    ownBeamPoolOpacity: 0.0,
    dashEmissive: 0.15,
    houseWindowEmissive: 0.0,
    mirrorColor: '#7b8c9d',
  }),
  foggy: Object.freeze({
    fogColor: '#cfd7dd',
    fogNear: 8,
    fogFar: 46,
    skyTop: '#aeb7bf',
    skyMid: '#c5ced5',
    skyHorizon: '#d6dde2',
    mountainNear: '#b7c1c8',
    mountainFar: '#c9d1d7',
    sunVisible: false,
    sunEmissive: 0.0,
    sunPos: Object.freeze([-32, 30, -118]),
    roadRoughness: 0.56,
    roadMetalness: 0.03,
    wetness: 0.28,
    headlightEmissive: 7.2,
    taillightEmissive: 5.2,
    ownBeamIntensity: 5.5,
    ownBeamPoolOpacity: 0.045,
    dashEmissive: 0.35,
    houseWindowEmissive: 0.45,
    mirrorColor: '#aeb8c0',
  }),
  dusk: Object.freeze({
    fogColor: '#2a2236',
    fogNear: 34,
    fogFar: 98,
    skyTop: '#141730',
    skyMid: '#4c344f',
    skyHorizon: '#d97244',
    mountainNear: '#1c1c28',
    mountainFar: '#3a2d44',
    sunVisible: true,
    sunEmissive: 7.5,
    sunPos: Object.freeze([-28, 19.5, -120]),
    roadRoughness: 0.40,
    roadMetalness: 0.05,
    wetness: 0.75,
    headlightEmissive: 12.5,
    taillightEmissive: 7.2,
    ownBeamIntensity: 16.0,
    ownBeamPoolOpacity: 0.11,
    dashEmissive: 0.65,
    houseWindowEmissive: 2.2,
    mirrorColor: '#262b38',
  }),
  night: Object.freeze({
    fogColor: '#040710',
    fogNear: 24,
    fogFar: 92,
    skyTop: '#02040a',
    skyMid: '#060c1a',
    skyHorizon: '#0e182c',
    mountainNear: '#060910',
    mountainFar: '#0b1220',
    sunVisible: false,
    sunEmissive: 0.0,
    sunPos: Object.freeze([-20, 26, -100]),
    roadRoughness: 0.36,
    roadMetalness: 0.06,
    wetness: 0.90,
    headlightEmissive: 15.0,
    taillightEmissive: 8.5,
    ownBeamIntensity: 32.0,
    ownBeamPoolOpacity: 0.16,
    dashEmissive: 0.78,
    houseWindowEmissive: 2.8,
    mirrorColor: '#101520',
  }),
});

/**
 * Resolve outdoor road lighting, wet-asphalt speculars, and HDR vehicle/streetlight intensities.
 */
export function computeRoadLighting(timeOfDay) {
  const base = ROAD_LIGHTING_PROFILES[timeOfDay] || ROAD_LIGHTING_PROFILES.sunny;
  // Authentic unlit Friulian rural provincial road (SR 464 / SP 49): no highway streetlights
  return {
    ...base,
    streetlightsOn: false,
    streetlightEmissive: 0.0,
  };
}
