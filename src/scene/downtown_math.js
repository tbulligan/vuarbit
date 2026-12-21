/**
 * Pure simulation math for P8 Downtown & Bus Stop (1990s Italian town street):
 * Italian right-hand traffic, traffic/pedestrian signal state machine, urban bus kinematics,
 * curb ground elevation, crosswalk yielding, and day/dusk/night urban lighting.
 * Zero DOM or Three.js dependencies so Node unit tests verify directly.
 */

export const DOWNTOWN_FAR_CLIP = 140.0;
export const CURB_HEIGHT_M = 0.14;

// Right-hand coordinate layout facing -Z (South along Piazza I Maggio east portici):
// Left (-X): East portici & bus shelter sidewalk (X <= 0.0)
// Middle:    2-lane street (X in (0.0, 7.0)); near lane X = +1.85 (+Z north), far lane X = +5.15 (-Z south)
// Right (+X): promenade (X >= 7.0) & hilltop castle vista
export const ROAD_EAST_CURB_X = 0.0;
export const ROAD_WEST_CURB_X = 7.0;
export const WEST_BAY_CURB_X = 9.1; // Recessed asphalt parallel-parking bay (X in [7.0, 9.1]) outside crosswalk bulb-out
export const BULB_Z_MIN = -13.2;
export const BULB_Z_MAX = -8.4;
export const NEAR_LANE_X = 1.85;
export const FAR_LANE_X = 5.15;

export const CROSSWALK_Z_MIN = -12.2;
export const CROSSWALK_Z_MAX = -9.4;
export const NEAR_STOP_LINE_Z = -13.6;
export const FAR_STOP_LINE_Z = -8.0;

export const BUS_LENGTH_M = 10.6;
export const BUS_HALF_LEN_M = BUS_LENGTH_M * 0.5;
export const BUS_WIDTH_M = 2.48;
export const BUS_STOP_Z = -2.6; // Front boarding door (+3.6) aligns with shelter; rear (-7.9) clears crosswalk (-9.4)
const BUS_SPAWN_Z = -58.0;
const BUS_DESPAWN_Z = 56.0;
const BUS_CRUISE_SPEED_MPS = 8.4; // ~30 km/h historic-center urban bus speed
export const BUS_DWELL_SEC = 7.5;

export const CAR_HALF_LEN_M = 2.08;
export const CAR_WIDTH_M = 1.72;
const TRAFFIC_LOOP_MIN_Z = -60.0;
const TRAFFIC_LOOP_MAX_Z = 60.0;

export const SIGNAL_CYCLE_SEC = 36.0;

// Authentic 1990s urban bus lines (clinically confusable digits: 1/7, 3/8/9)
export const DOWNTOWN_BUS_ROUTES = Object.freeze([
  Object.freeze({ line: '1', dest: 'STAZIONE FS', via: 'P.ZA I MAGGIO · CHIAVRIS', freqMin: 12 }),
  Object.freeze({ line: '3', dest: 'PADERNO', via: 'P.ZA I MAGGIO · BASALDELLA', freqMin: 15 }),
  Object.freeze({ line: '7', dest: 'GODIA', via: 'V.LE VAT · P.ZA I MAGGIO', freqMin: 20 }),
  Object.freeze({ line: '8', dest: 'LUMIGNACCO', via: 'STAZIONE FS · P.ZA I MAGGIO', freqMin: 20 }),
  Object.freeze({ line: '9', dest: 'RIZZI · FIERA', via: 'CIRCOLARE · P.ZA I MAGGIO', freqMin: 15 }),
  Object.freeze({ line: '2', dest: 'FELETTO U.', via: 'RIZZI · P.ZA I MAGGIO', freqMin: 15 }),
]);

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Sidewalk vs roadway elevation for physical 14 cm granite curb step feel.
 * Respects crosswalk curb bulb-out (X >= 7.0 in [-13.2, -8.4]) and recessed west asphalt parking bay (7.0..9.1).
 */
export function getDowntownGroundY(x, z = 0) {
  const safeX = Number.isFinite(x) ? x : 0;
  const safeZ = Number.isFinite(z) ? z : 0;
  if (safeX <= ROAD_EAST_CURB_X) return CURB_HEIGHT_M;
  if (safeX >= WEST_BAY_CURB_X) return CURB_HEIGHT_M;
  if (safeX >= ROAD_WEST_CURB_X && safeZ >= BULB_Z_MIN && safeZ <= BULB_Z_MAX) {
    return CURB_HEIGHT_M;
  }
  return 0.0;
}

/**
 * True when a point (e.g. player position) is actively on or stepping into the zebra crosswalk roadway.
 */
export function isOnCrosswalk(x, z, marginX = 0.35, marginZ = 0.55) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  return (
    x > ROAD_EAST_CURB_X - marginX &&
    x < ROAD_WEST_CURB_X + marginX &&
    z >= CROSSWALK_Z_MIN - marginZ &&
    z <= CROSSWALK_Z_MAX + marginZ
  );
}

/**
 * Deterministic 36 s Italian 3-aspect vehicle + pedestrian traffic signal cycle.
 * Enforces 1.5 s all-red clearance on both transitions so road Green and pedestrian Green never overlap.
 */
export function computeTrafficSignalState(simTime) {
  const safeT = Number.isFinite(simTime) ? simTime : 0;
  const phase = ((safeT % SIGNAL_CYCLE_SEC) + SIGNAL_CYCLE_SEC) % SIGNAL_CYCLE_SEC;

  if (phase < 16.0) {
    return { roadAspect: 'green', pedAspect: 'red', pedFlashing: false, phaseRemainingSec: 16.0 - phase };
  }
  if (phase < 19.5) {
    return { roadAspect: 'amber', pedAspect: 'red', pedFlashing: false, phaseRemainingSec: 19.5 - phase };
  }
  if (phase < 21.0) {
    return { roadAspect: 'red', pedAspect: 'red', pedFlashing: false, phaseRemainingSec: 21.0 - phase };
  }
  if (phase < 31.0) {
    return { roadAspect: 'red', pedAspect: 'green', pedFlashing: false, phaseRemainingSec: 31.0 - phase };
  }
  if (phase < 34.5) {
    return {
      roadAspect: 'red',
      pedAspect: 'amber',
      pedFlashing: Math.floor(phase * 2.5) % 2 === 0,
      phaseRemainingSec: 34.5 - phase,
    };
  }
  return { roadAspect: 'red', pedAspect: 'red', pedFlashing: false, phaseRemainingSec: SIGNAL_CYCLE_SEC - phase };
}

/**
 * Create initial urban bus agent already approaching at ~30 m so users immediately see the hero wayfinding target.
 */
export function createBusState(startZ = -32.0, routeIndex = 0) {
  return {
    z: startZ,
    speed: BUS_CRUISE_SPEED_MPS * 0.85,
    state: 'approaching', // 'approaching' | 'waiting_light' | 'dwelling' | 'departing'
    dwellTimer: 0,
    doorOpen: 0,
    brakeLightOn: false,
    routeIndex: ((routeIndex % DOWNTOWN_BUS_ROUTES.length) + DOWNTOWN_BUS_ROUTES.length) % DOWNTOWN_BUS_ROUTES.length,
  };
}

/**
 * Advance urban bus kinematics along the near lane (+Z):
 * obeys red/amber stop line, yields if player stands on crosswalk or ahead in near lane,
 * stops smoothly at shelter, opens doors during dwell, departs, and recycles clear of lead traffic.
 */
export function stepBusKinematics(
  bus,
  dt,
  signalState,
  playerOnCrosswalk = false,
  blockerCenterZ = Infinity,
  playerInLaneZ = Infinity,
  respawnMinZ = Infinity
) {
  const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
  if (step <= 0) return bus;

  const frontZ = bus.z + BUS_HALF_LEN_M;
  const amberStopDist = Math.max(1.2, (bus.speed * bus.speed) / (2.0 * 4.4));
  const mustHoldCrosswalk =
    signalState.roadAspect === 'red' ||
    (signalState.roadAspect === 'amber' && frontZ < NEAR_STOP_LINE_Z - amberStopDist) ||
    playerOnCrosswalk;

  if (bus.state === 'dwelling') {
    bus.speed = 0;
    bus.brakeLightOn = true;
    bus.dwellTimer += step;
    const opening = bus.dwellTimer < BUS_DWELL_SEC - 1.2;
    bus.doorOpen = clamp(bus.doorOpen + (opening ? 1.6 : -1.6) * step, 0, 1);
    if (bus.dwellTimer >= BUS_DWELL_SEC && bus.doorOpen <= 0.02) {
      bus.doorOpen = 0;
      bus.state = 'departing';
    }
    return bus;
  }

  bus.doorOpen = Math.max(0, bus.doorOpen - 2.2 * step);

  // Determine nearest forward stop constraint (in bus-center Z coordinates)
  let stopTargetZ = Infinity;
  let stopReason = null;

  // 1. Crosswalk stop line (only when front bumper hasn't already crossed it)
  const stopLineCenterZ = NEAR_STOP_LINE_Z - BUS_HALF_LEN_M - 0.35;
  if (mustHoldCrosswalk && bus.z <= stopLineCenterZ + 0.6) {
    stopTargetZ = Math.min(stopTargetZ, stopLineCenterZ);
    stopReason = 'light';
  }

  // 2. Bus shelter stop zone (when approaching/waiting_light and before shelter)
  if (bus.state !== 'departing' && bus.z <= BUS_STOP_Z + 0.25) {
    if (BUS_STOP_Z < stopTargetZ) {
      stopTargetZ = BUS_STOP_Z;
      stopReason = 'shelter';
    }
  }

  // 3. Lead vehicle in near lane
  if (Number.isFinite(blockerCenterZ) && blockerCenterZ > bus.z) {
    const gapLimitZ = blockerCenterZ - CAR_HALF_LEN_M - BUS_HALF_LEN_M - 2.6;
    if (gapLimitZ < stopTargetZ) {
      stopTargetZ = gapLimitZ;
      stopReason = 'traffic';
    }
  }

  // 4. Player standing directly ahead in near lane (never drive through viewer)
  if (Number.isFinite(playerInLaneZ) && playerInLaneZ > bus.z - BUS_HALF_LEN_M) {
    const playerLimitZ = playerInLaneZ - BUS_HALF_LEN_M - 1.65;
    if (playerLimitZ < stopTargetZ) {
      stopTargetZ = playerLimitZ;
      stopReason = 'pedestrian';
    }
  }

  if (bus.state === 'waiting_light' && stopReason !== 'light') {
    bus.state = 'approaching';
  }

  let targetSpeed = BUS_CRUISE_SPEED_MPS;
  let emergencyBrake = false;
  if (Number.isFinite(stopTargetZ)) {
    const dist = stopTargetZ - bus.z;
    if (dist <= 0.08) {
      targetSpeed = 0;
      if (stopReason === 'shelter') {
        bus.z = BUS_STOP_Z;
        bus.speed = 0;
        bus.state = 'dwelling';
        bus.dwellTimer = 0;
        bus.brakeLightOn = true;
        return bus;
      }
      if (stopReason === 'light') {
        bus.state = 'waiting_light';
      } else if (stopReason === 'pedestrian' || stopReason === 'traffic') {
        emergencyBrake = true;
      }
    } else if (dist < 18.0) {
      targetSpeed = Math.min(targetSpeed, Math.sqrt(2.0 * 2.1 * dist));
      if ((stopReason === 'pedestrian' || stopReason === 'traffic') && dist < 3.5) {
        emergencyBrake = true;
      }
    }
  }

  const decelRate = emergencyBrake ? 8.5 : 4.4;
  const accel = targetSpeed < bus.speed ? decelRate : 2.3;
  if (bus.speed < targetSpeed) {
    bus.speed = Math.min(targetSpeed, bus.speed + accel * step);
    bus.brakeLightOn = false;
  } else if (bus.speed > targetSpeed + 0.08) {
    bus.speed = Math.max(targetSpeed, bus.speed - accel * step);
    bus.brakeLightOn = true;
  } else {
    bus.speed = targetSpeed;
    bus.brakeLightOn = bus.speed < 0.25;
  }

  const nextZ = bus.z + bus.speed * step;
  if ((stopReason === 'pedestrian' || stopReason === 'traffic') && Number.isFinite(stopTargetZ) && nextZ > stopTargetZ) {
    bus.z = Math.max(bus.z, stopTargetZ);
    bus.speed = 0;
    bus.brakeLightOn = true;
  } else {
    bus.z = nextZ;
  }

  // Recycle smoothly beyond northern vista, strictly clear of any near-lane car near spawn
  if (bus.z > BUS_DESPAWN_Z) {
    const safeSpawnZ = Number.isFinite(respawnMinZ)
      ? Math.min(BUS_SPAWN_Z, respawnMinZ - BUS_HALF_LEN_M - CAR_HALF_LEN_M - 4.5)
      : BUS_SPAWN_Z;
    bus.z = safeSpawnZ;
    bus.speed = BUS_CRUISE_SPEED_MPS * 0.75;
    bus.state = 'approaching';
    bus.dwellTimer = 0;
    bus.doorOpen = 0;
    bus.routeIndex = (bus.routeIndex + 1) % DOWNTOWN_BUS_ROUTES.length;
  }

  return bus;
}

/**
 * Advance a 1990s urban traffic car in either near (+1) or far (-1) lane.
 * Respects traffic signals, crosswalk/in-lane pedestrian yield, lead vehicle headway, and safe wrap clearance.
 */
export function stepTrafficCar(
  car,
  dt,
  signalState,
  blockerDistM = Infinity,
  playerOnCrosswalk = false,
  respawnClearZ = null
) {
  const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
  if (step <= 0) return car;

  const dir = car.dir >= 0 ? 1 : -1;
  const maxSpeed = car.cruiseSpeed || 9.2;
  let stopDist = Infinity;

  const distToStopLine =
    dir > 0
      ? NEAR_STOP_LINE_Z - (car.z + CAR_HALF_LEN_M)
      : (car.z - CAR_HALF_LEN_M) - FAR_STOP_LINE_Z;

  const amberStopDist = Math.max(1.4, (car.speed * car.speed) / (2.0 * 5.6));
  const mustStopLight =
    signalState.roadAspect === 'red' ||
    (signalState.roadAspect === 'amber' && distToStopLine > amberStopDist) ||
    playerOnCrosswalk;

  if (mustStopLight && distToStopLine >= -0.45) {
    stopDist = Math.min(stopDist, Math.max(0, distToStopLine - 0.35));
  }

  let blockerStopDist = Infinity;
  if (Number.isFinite(blockerDistM) && blockerDistM >= -0.5) {
    blockerStopDist = Math.max(0, blockerDistM - 2.3);
    stopDist = Math.min(stopDist, blockerStopDist);
  }

  let targetSpeed = maxSpeed;
  if (Number.isFinite(stopDist)) {
    if (stopDist <= 0.08) {
      targetSpeed = 0;
    } else if (stopDist < 16.0) {
      targetSpeed = Math.min(targetSpeed, Math.sqrt(2.0 * 2.8 * stopDist));
    }
  }

  const prevSpeed = car.speed;
  const decelRate = Number.isFinite(blockerDistM) && blockerDistM < 3.5 ? 9.5 : 5.6;
  const rate = targetSpeed < car.speed ? decelRate : 3.0;
  if (car.speed < targetSpeed) {
    car.speed = Math.min(targetSpeed, car.speed + rate * step);
  } else {
    car.speed = Math.max(targetSpeed, car.speed - rate * step);
  }
  car.brakeLightOn = car.speed < 0.25 || car.speed < prevSpeed - 0.03;
  let stepMove = car.speed * step;
  if (Number.isFinite(blockerStopDist) && stepMove > blockerStopDist) {
    stepMove = blockerStopDist;
    car.speed = 0;
    car.brakeLightOn = true;
  }
  car.z += dir * stepMove;

  if (dir > 0 && car.z > TRAFFIC_LOOP_MAX_Z) {
    car.z = Number.isFinite(respawnClearZ) ? Math.min(TRAFFIC_LOOP_MIN_Z, respawnClearZ) : TRAFFIC_LOOP_MIN_Z;
    car.speed = maxSpeed * 0.65;
  } else if (dir < 0 && car.z < TRAFFIC_LOOP_MIN_Z) {
    car.z = Number.isFinite(respawnClearZ) ? Math.max(TRAFFIC_LOOP_MAX_Z, respawnClearZ) : TRAFFIC_LOOP_MAX_Z;
    car.speed = maxSpeed * 0.65;
  }

  return car;
}

/**
 * Advance a pedestrian (kind: 'sidewalk' walking along Z, or 'crosswalk' crossing X on green).
 * Pauses politely if the player or another pedestrian stands directly ahead so nobody ever clips.
 */
export function stepPedestrian(ped, dt, signalState, playerPos = null, peers = null) {
  const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
  if (step <= 0) return ped;

  if (ped.kind === 'idle') {
    ped.walking = false;
    ped.walkPhase = (ped.walkPhase || 0) + step * 1.4;
    return ped;
  }

  const isBlockedAhead = (axis) => {
    const checkPos = (ox, oz) => {
      if (!Number.isFinite(ox) || !Number.isFinite(oz)) return false;
      if (axis === 'z') {
        const dx = ox - ped.x;
        const dz = (oz - ped.z) * ped.dir;
        return Math.abs(dx) < 0.65 && dz > 0.0 && dz < 0.92;
      }
      const dz = oz - ped.z;
      const dx = (ox - ped.x) * ped.dir;
      return Math.abs(dz) < 0.65 && dx > 0.0 && dx < 0.92;
    };
    if (playerPos && checkPos(playerPos.x, playerPos.z)) return true;
    if (Array.isArray(peers)) {
      for (let i = 0; i < peers.length; i += 1) {
        const other = peers[i];
        if (!other || other === ped) continue;
        if (checkPos(other.x, other.z)) return true;
      }
    }
    return false;
  };

  if (ped.kind === 'sidewalk') {
    const speed = ped.speed || 1.25;
    if (isBlockedAhead('z')) {
      ped.walking = false;
      ped.yaw = ped.dir > 0 ? Math.PI : 0;
      return ped;
    }
    ped.z += ped.dir * speed * step;
    if (ped.z > ped.maxZ) {
      ped.z = ped.minZ;
    } else if (ped.z < ped.minZ) {
      ped.z = ped.maxZ;
    }
    // Stylized person faces local -Z: yaw=0 -> -Z, yaw=PI -> +Z
    ped.yaw = ped.dir > 0 ? Math.PI : 0;
    ped.walking = true;
    ped.walkPhase = (ped.walkPhase || 0) + step * speed * 4.8;
    return ped;
  }

  if (ped.kind === 'crosswalk') {
    const speed = ped.speed || 1.3;
    const onRoad = ped.x > ROAD_EAST_CURB_X - 0.15 && ped.x < ROAD_WEST_CURB_X + 0.15;
    const canStart = signalState.pedAspect === 'green';
    const nearStartCurb =
      (ped.dir > 0 && ped.x <= ROAD_EAST_CURB_X - 0.15 && ped.x >= ROAD_EAST_CURB_X - 1.15) ||
      (ped.dir < 0 && ped.x >= ROAD_WEST_CURB_X + 0.15 && ped.x <= ROAD_WEST_CURB_X + 1.15);

    if (nearStartCurb && !onRoad && !canStart) {
      ped.walking = false;
      ped.yaw = ped.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      return ped;
    }

    if (isBlockedAhead('x')) {
      ped.walking = false;
      ped.yaw = ped.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      return ped;
    }

    // Walk slightly brisker if caught on road during flashing amber clearance
    const effSpeed = onRoad && signalState.pedAspect !== 'green' ? speed * 1.32 : speed;
    ped.x += ped.dir * effSpeed * step;
    if (ped.x >= ped.maxX) {
      ped.x = ped.maxX;
      ped.dir = -1;
    } else if (ped.x <= ped.minX) {
      ped.x = ped.minX;
      ped.dir = 1;
    }
    ped.yaw = ped.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    ped.walking = true;
    ped.walkPhase = (ped.walkPhase || 0) + step * effSpeed * 4.8;
    return ped;
  }

  return ped;
}

/**
 * Urban day/dusk/night lighting & HDR emissive parameters for Piazza Primo Maggio.
 */
export function computeDowntownLighting(timeOfDay, lightsOn) {
  const tod =
    timeOfDay === 'foggy' || timeOfDay === 'dusk' || timeOfDay === 'night' ? timeOfDay : 'sunny';
  const streetOn = tod === 'dusk' || tod === 'night';
  const shopsOn = lightsOn !== false && (streetOn || tod === 'foggy');

  if (tod === 'sunny') {
    return {
      tod,
      streetlightsOn: false,
      shopsOn: false,
      skyTop: '#3e84d2',
      skyMid: '#8ec0ec',
      skyHorizon: '#e5eef6',
      fogColor: '#cedde9',
      fogNear: 52.0,
      fogFar: 138.0,
      sunVisible: true,
      sunPos: [44.0, 34.0, -28.0],
      sunEmissive: 10.5,
      sunInt: 3.0,
      hemiInt: 0.78,
      roadRoughness: 0.84,
      roadMetalness: 0.04,
      wetness: 0.0,
      headlightEmissive: 0.65,
      taillightEmissive: 0.7,
      brakeEmissive: 3.2,
      busSignEmissive: 2.2,
      signalEmissive: 3.8,
      streetlightEmissive: 0.05,
      streetlightPoolIntensity: 0.0,
      shopWindowEmissive: 0.06,
      pharmacyEmissive: 2.2,
      timetableEmissive: 0.0,
    };
  }

  if (tod === 'foggy') {
    return {
      tod,
      streetlightsOn: false,
      shopsOn,
      skyTop: '#aeb8c0',
      skyMid: '#c6cfd6',
      skyHorizon: '#d8dfe4',
      fogColor: '#cdd6dc',
      fogNear: 10.0,
      fogFar: 54.0,
      sunVisible: false,
      sunPos: [44.0, 34.0, -28.0],
      sunEmissive: 0.0,
      sunInt: 0.45,
      hemiInt: 0.82,
      roadRoughness: 0.60,
      roadMetalness: 0.06,
      wetness: 0.24,
      headlightEmissive: 6.2,
      taillightEmissive: 3.4,
      brakeEmissive: 5.4,
      busSignEmissive: 4.8,
      signalEmissive: 5.2,
      streetlightEmissive: 0.08,
      streetlightPoolIntensity: 0.0,
      shopWindowEmissive: shopsOn ? 0.28 : 0.04,
      pharmacyEmissive: 3.8,
      timetableEmissive: 0.04,
    };
  }

  if (tod === 'dusk') {
    return {
      tod,
      streetlightsOn: streetOn,
      shopsOn,
      skyTop: '#1c2b54',
      skyMid: '#785a70',
      skyHorizon: '#e88a4c',
      fogColor: '#765c64',
      fogNear: 34.0,
      fogFar: 118.0,
      sunVisible: true,
      sunPos: [62.0, 9.5, -28.0], // Low sunset behind Castello hill (+X West) casting grazing glare across crosswalk
      sunEmissive: 13.0,
      sunInt: 1.55,
      hemiInt: shopsOn ? 0.30 : 0.23,
      roadRoughness: 0.30,
      roadMetalness: 0.18,
      wetness: 0.58,
      headlightEmissive: 8.8,
      taillightEmissive: 4.4,
      brakeEmissive: 7.2,
      busSignEmissive: 5.8,
      signalEmissive: 7.8,
      streetlightEmissive: 6.5,
      streetlightPoolIntensity: 11.0,
      shopWindowEmissive: shopsOn ? 0.78 : 0.0,
      pharmacyEmissive: 5.0,
      timetableEmissive: 0.08,
    };
  }

  // Night: municipal sodium streetlights & bus shelter stay ON; L toggles shopfronts & portico displays (evening vs late night)
  return {
    tod: 'night',
    streetlightsOn: streetOn,
    shopsOn,
    skyTop: '#03060f',
    skyMid: '#070e20',
    skyHorizon: '#121c34',
    fogColor: shopsOn ? '#0c1220' : '#080d18',
    fogNear: shopsOn ? 24.0 : 21.0,
    fogFar: shopsOn ? 98.0 : 88.0,
    sunVisible: false,
    sunPos: [48.0, 22.0, -24.0],
    sunEmissive: 0.0,
    sunInt: 0.12,
    hemiInt: shopsOn ? 0.14 : 0.095,
    roadRoughness: 0.24,
    roadMetalness: 0.22,
    wetness: 0.78,
    headlightEmissive: 11.5,
    taillightEmissive: 5.4,
    brakeEmissive: 8.8,
    busSignEmissive: 7.2,
    signalEmissive: 9.2,
    streetlightEmissive: 8.2,
    streetlightPoolIntensity: 15.5,
    shopWindowEmissive: shopsOn ? 1.05 : 0.0,
    pharmacyEmissive: 6.2,
    timetableEmissive: 0.08,
  };
}
