/**
 * Pure simulation state and clinical optical/ocular math helpers for Vuarbit.
 * Zero DOM or Three.js dependencies so Node unit tests can import directly.
 */

import {
  PERSONAS,
  SCENES,
  SETTING_SPECS,
  TIME_OF_DAY_PRESETS,
  LENS_PROFILES,
  IOL_GLASSES_SLOTS,
  IOL_INTERMEDIATE_ADD_D,
  IOL_OS_RESIDUAL_DIFF_D,
  IOL_OS_RESIDUAL_CYL_D,
  FRAME_SHAPES,
  FRAME_COLORS,
  PER_EYE_KEYS,
  getEyeSetting,
  resolveGlaucomaViewState,
  hasAsymmetricEyes,
  getUnilateralEyeMode,
  canUseUnilateralEyeMode,
  setUnilateralEyeMode,
  getPrimarySeverityControl,
  stepPrimarySeverity,
  isMatchingPersona,
  getPersonaById,
  getSceneById,
  cycleSceneId,
  cyclePersonaId,
  createDefaultVisualSettings,
  sanitizeVisualSettings,
  sanitizeCustomName,
  encodeCustomProfileParams,
  decodeCustomProfileParams,
  applyCustomProfile,
  resolveIolGlassesOptics,
  applyPersona,
  updateVisualSetting,
  ACUITY_RT_MIN_BLUR,
  computeAcuityBlurUV,
  computeAcuityPassParams,
  computePhotophobiaDrive,
  formatSnellenAcuity,
  hasSuppressionMechanics,
  computeAmbientLight,
  computeWindowAmbientLight,
  computeAdaptedExposure,
  stepRetinalAdaptation,
  computeTransientAdaptationGain,
  computeDazzleFactor,
  cycleTimeOfDay,
  getClockTimeForTod,
} from './personas.js';

import {
  LANGUAGES,
  LANGUAGE_OPTIONS,
  detectDefaultLanguage,
  normalizeLanguage,
  t,
} from './i18n.js';

export {
  LANGUAGES,
  LANGUAGE_OPTIONS,
  detectDefaultLanguage,
  normalizeLanguage,
  t,
  PERSONAS,
  SCENES,
  SETTING_SPECS,
  TIME_OF_DAY_PRESETS,
  LENS_PROFILES,
  IOL_GLASSES_SLOTS,
  IOL_INTERMEDIATE_ADD_D,
  IOL_OS_RESIDUAL_DIFF_D,
  IOL_OS_RESIDUAL_CYL_D,
  FRAME_SHAPES,
  FRAME_COLORS,
  PER_EYE_KEYS,
  getEyeSetting,
  resolveGlaucomaViewState,
  hasAsymmetricEyes,
  getUnilateralEyeMode,
  canUseUnilateralEyeMode,
  setUnilateralEyeMode,
  getPrimarySeverityControl,
  stepPrimarySeverity,
  isMatchingPersona,
  getPersonaById,
  getSceneById,
  cycleSceneId,
  cyclePersonaId,
  createDefaultVisualSettings,
  sanitizeVisualSettings,
  sanitizeCustomName,
  encodeCustomProfileParams,
  decodeCustomProfileParams,
  applyCustomProfile,
  resolveIolGlassesOptics,
  applyPersona,
  updateVisualSetting,
  ACUITY_RT_MIN_BLUR,
  computeAcuityBlurUV,
  computeAcuityPassParams,
  computePhotophobiaDrive,
  formatSnellenAcuity,
  hasSuppressionMechanics,
  computeAmbientLight,
  computeWindowAmbientLight,
  computeAdaptedExposure,
  stepRetinalAdaptation,
  computeTransientAdaptationGain,
  computeDazzleFactor,
  cycleTimeOfDay,
  getClockTimeForTod,
};

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Pure touch-primary environment detection (hybrid laptops with fine mouse + touchscreen stay desktop).
 */
export function detectTouchDevice(env) {
  if (env && typeof env === 'object') {
    const coarse = Boolean(env.coarsePointer);
    const fine = Boolean(env.finePointer);
    const points = Number(env.maxTouchPoints) || 0;
    return coarse || (points > 0 && !fine);
  }
  const hasMatchMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
  const coarse = hasMatchMedia ? window.matchMedia('(pointer: coarse)').matches : false;
  const fine = hasMatchMedia ? window.matchMedia('(pointer: fine)').matches : false;
  const points = typeof navigator !== 'undefined' ? (navigator.maxTouchPoints || 0) : 0;
  return coarse || (points > 0 && !fine);
}

/**
 * Pure Meta Quest / Oculus Browser detection (Quest reports desktop fine pointer despite mobile XR GPU).
 */
export function detectQuestBrowser(env) {
  let ua = '';
  if (env && typeof env === 'object') {
    ua = typeof env.userAgent === 'string' ? env.userAgent : '';
  } else if (typeof navigator !== 'undefined' && typeof navigator.userAgent === 'string') {
    ua = navigator.userAgent;
  }
  return /OculusBrowser|\bMeta\s+Quest\b|\bQuest\s+(?:2|3S?|Pro)\b/i.test(ua);
}

const QUEST_FLAT_MAX_PIXELS = 1_150_000;
const REF_TAN_HALF_Y = Math.tan((62 * Math.PI) / 360);

/**
 * Extract optical-axis UV center and angular FOV scale from a column-major 4x4 perspective projection matrix.
 * Symmetric 62 deg desktop camera -> { projCenterX: 0.5, projCenterY: 0.5, fovScale: 1.0 }.
 * Asymmetric VR eye frustum -> exact optical center & angular scale so acuity/scotomas/frames stay degree-accurate.
 */
export function computeXrProjectionParams(projElements, refTanHalfY = REF_TAN_HALF_Y) {
  if (!projElements || projElements.length < 16) {
    return { projCenterX: 0.5, projCenterY: 0.5, fovScale: 1.0 };
  }
  const m5 = Number(projElements[5]);
  const m8 = Number(projElements[8]);
  const m9 = Number(projElements[9]);
  const tanHalfY = Number.isFinite(m5) && m5 > 1e-4 ? 1.0 / m5 : refTanHalfY;
  const fovScale = clamp(tanHalfY / (Number.isFinite(refTanHalfY) && refTanHalfY > 1e-4 ? refTanHalfY : REF_TAN_HALF_Y), 0.5, 3.0);
  const projCenterX = Number.isFinite(m8) ? clamp(0.5 - 0.5 * m8, 0.15, 0.85) : 0.5;
  const projCenterY = Number.isFinite(m9) ? clamp(0.5 - 0.5 * m9, 0.15, 0.85) : 0.5;
  return { projCenterX, projCenterY, fovScale };
}

/**
 * Smooth physiological cortical suppression on the non-dominant strabismic eye in stereo VR when Focusing
 * (caps at 0.62 to avoid jarring full monocular blackout in headset).
 */
export function computeXrEyeSuppression(focusStrength, hasDiplopia, isDominantEye, compareNormal) {
  if (compareNormal || !hasDiplopia || isDominantEye) return 0;
  return clamp(Number(focusStrength) || 0, 0, 1) * 0.62;
}

/**
 * Radial/axis deadzone with smooth linear rescaling to [-1, 1] for VR controller thumbsticks.
 */
export function applyStickDeadzone(v, deadzone = 0.18) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  const dz = clamp(Number.isFinite(deadzone) ? deadzone : 0.18, 0, 0.9);
  const mag = Math.abs(n);
  if (mag <= dz) return 0;
  return Math.sign(n) * clamp((mag - dz) / (1 - dz), 0, 1);
}

/**
 * Hysteresis snap-turn state step for VR right thumbstick X (positive right = negative Three.js yaw).
 */
export function stepSnapTurn(axisX, latched, snapRad = Math.PI / 6, engage = 0.62, release = 0.30) {
  const x = Number.isFinite(axisX) ? axisX : 0;
  if (!latched && Math.abs(x) >= engage) {
    return { deltaYaw: x > 0 ? -snapRad : snapRad, latched: true };
  }
  if (latched && Math.abs(x) <= release) {
    return { deltaYaw: 0, latched: false };
  }
  return { deltaYaw: 0, latched: Boolean(latched) };
}

/**
 * Smooth 6-DoF VR comfort fade-to-black [0, 1] when the physical HMD approaches or enters
 * room walls, ceiling/roof, floor, or 3D solid geometry AABBs (desks, car seatbacks/headrests, etc.).
 */
export function computeVrClipFade(headPos, bounds, boxes = null, opts = {}) {
  if (!headPos || !Number.isFinite(headPos.x) || !Number.isFinite(headPos.y) || !Number.isFinite(headPos.z)) {
    return 0;
  }
  const x = headPos.x;
  const y = headPos.y;
  const z = headPos.z;
  const wallMargin = Number.isFinite(opts.wallMargin) ? opts.wallMargin : 0.11;
  const boxMargin = Number.isFinite(opts.boxMargin) ? opts.boxMargin : 0.075;
  const minY = Number.isFinite(opts.minY) ? opts.minY : 0.25;
  const maxY = Number.isFinite(opts.maxY) ? opts.maxY : Infinity;

  let fade = 0;

  if (bounds) {
    if (Number.isFinite(bounds.minX)) {
      fade = Math.max(fade, smoothstep(wallMargin, 0.01, x - bounds.minX));
    }
    if (Number.isFinite(bounds.maxX)) {
      fade = Math.max(fade, smoothstep(wallMargin, 0.01, bounds.maxX - x));
    }
    if (Number.isFinite(bounds.minZ)) {
      fade = Math.max(fade, smoothstep(wallMargin, 0.01, z - bounds.minZ));
    }
    if (Number.isFinite(bounds.maxZ)) {
      fade = Math.max(fade, smoothstep(wallMargin, 0.01, bounds.maxZ - z));
    }
  }

  if (Number.isFinite(minY)) {
    fade = Math.max(fade, smoothstep(wallMargin, 0.01, y - minY));
  }
  if (Number.isFinite(maxY)) {
    fade = Math.max(fade, smoothstep(wallMargin, 0.01, maxY - y));
  }

  if (Array.isArray(boxes)) {
    for (let i = 0; i < boxes.length; i += 1) {
      const b = boxes[i];
      if (!b) continue;
      const dx = x < b.minX ? b.minX - x : x > b.maxX ? x - b.maxX : 0;
      const dy = y < b.minY ? b.minY - y : y > b.maxY ? y - b.maxY : 0;
      const dz = z < b.minZ ? b.minZ - z : z > b.maxZ ? z - b.maxZ : 0;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < boxMargin) {
        fade = Math.max(fade, smoothstep(boxMargin, 0.01, dist));
        if (fade >= 0.999) return 1;
      }
    }
  }

  return clamp(fade, 0, 1);
}

/**
 * Pause continuous 2D WebGL rendering on Quest Browser while the welcome card is up
 * so resizing the 2D flat panel never stalls Horizon OS Passthrough / Loft compositing.
 */
export function shouldPauseQuestFlatRender(isQuestBrowser, state) {
  return Boolean(isQuestBrowser) && !state?.xrPresenting && !state?.entered && !state?.settingsOpen;
}

/**
 * Automatic pixel-ratio cap: crisp 1.75x on desktop/large displays, 1.25x on touch/compact viewports,
 * and <= 1.0x capped to ~1.15 MP on Quest Browser flat panel so resizing never starves XR passthrough.
 */
export function computeAutoDprCap(env) {
  if (detectQuestBrowser(env)) {
    const hasEnv = Boolean(env && typeof env === 'object');
    const w = hasEnv
      ? Number(env.width) || 0
      : typeof window !== 'undefined'
        ? window.innerWidth || 0
        : 0;
    const h = hasEnv
      ? Number(env.height) || 0
      : typeof window !== 'undefined'
        ? window.innerHeight || 0
        : 0;
    const area = w * h;
    if (area > QUEST_FLAT_MAX_PIXELS) {
      return clamp(Math.sqrt(QUEST_FLAT_MAX_PIXELS / area), 0.65, 1.0);
    }
    return 1.0;
  }
  if (detectTouchDevice(env)) return 1.25;
  const minDim =
    env && typeof env === 'object' && Number.isFinite(env.minScreenDim)
      ? env.minScreenDim
      : typeof window !== 'undefined'
        ? Math.min(window.innerWidth || 0, window.innerHeight || 0)
        : 1080;
  return minDim > 0 && minDim <= 640 ? 1.25 : 1.75;
}

/**
 * Reject OS/Chromium Pointer Lock cursor-recenter warp spikes (typically 400-2500 px in one event)
 * that otherwise slam seated yaw straight to extreme left/right limits.
 */
export function filterPointerLockDelta(dx, dy, maxStepPx = 260) {
  const sx = Number.isFinite(dx) ? dx : 0;
  const sy = Number.isFinite(dy) ? dy : 0;
  const limit = Number.isFinite(maxStepPx) && maxStepPx > 0 ? maxStepPx : 260;
  if (Math.abs(sx) > limit || Math.abs(sy) > limit || Math.hypot(sx, sy) > limit * 1.2) {
    return { dx: 0, dy: 0, rejected: true };
  }
  return { dx: sx, dy: sy, rejected: false };
}

/**
 * Apply pixel look delta to simulation yaw/pitch with anatomical posture clamp.
 */
export function applyLookDelta(state, dx, dy, sensitivity = 0.0021, centerYaw = 0, uprightMaxYaw = undefined) {
  if (!state || typeof state !== 'object') return state;
  const sens = Number.isFinite(sensitivity) ? sensitivity : 0.0021;
  const safeDx = Number.isFinite(dx) ? dx : 0;
  const safeDy = Number.isFinite(dy) ? dy : 0;
  const baseYaw = Number.isFinite(centerYaw) ? centerYaw : 0;
  state.yaw = (Number.isFinite(state.yaw) ? state.yaw : 0) - safeDx * sens;
  state.pitch = clamp(
    (Number.isFinite(state.pitch) ? state.pitch : 0) - safeDy * sens,
    -1.48,
    state.mode === 'seated' ? 1.15 : 1.45
  );
  const maxYaw = computeMaxYaw(state.mode, state.lean, uprightMaxYaw);
  if (Number.isFinite(maxYaw)) {
    state.yaw = clamp(state.yaw, baseYaw - maxYaw, baseYaw + maxYaw);
  }
  return state;
}

/**
 * Reserve-depletion -> tipping-point crash curve:
 * Compensatory reserve masks symptoms up to ~58% fatigue, then decompensates sharply toward 100%.
 */
export function computeDecompensation(fatigue) {
  return smoothstep(0.58, 0.96, clamp(fatigue || 0, 0, 1));
}

function cycleNoise(idx, salt) {
  const s = Math.sin(idx * 12.9898 + salt * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Vertex-distance lens power shift when glasses slide forward down the nose (0..14 mm).
 * D_eff = D / (1 - d * D): +13 D slipped 14 mm -> ~+15.89 D; +17 D near half -> ~+22.31 D (10 cm loupe!).
 */
export function computeEffectiveLensPower(powerD, slideNorm) {
  const p = Number.isFinite(powerD) ? powerD : 0;
  const dMeters = clamp(Number.isFinite(slideNorm) ? slideNorm : 0, 0, 1) * 0.014;
  const denom = Math.max(0.25, 1.0 - dMeters * p);
  return p / denom;
}

/**
 * Compute MLN beat frequency multiplier (base 2.5 Hz relaxed -> ~1.125 Hz mean calmly focused).
 * When beatIdx is provided and calmly focused, varies per-beat period irregularly (0.45x..2.10x, mean 1.0x)
 * so focused nystagmus produces natural unpredictable pauses and quick doublets instead of a metronome.
 * Alexander's law: panning toward fast-phase side (fastPanSpike > 0) restores regular 1.0x (2.5 Hz).
 */
export function computeMlnFreqScale(focusStrength, fatigue, occlusionLevel, fastPanSpike = 0, beatIdx = null) {
  const focus = clamp(focusStrength || 0, 0, 1);
  const decomp = computeDecompensation(fatigue || 0);
  const occl = clamp(occlusionLevel || 0, 0, 1);
  const fastPan = clamp((fastPanSpike || 0) * 2.0, 0, 1);
  const calmFocus = focus * (1.0 - decomp) * (1.0 - occl) * (1.0 - fastPan);
  const baseScale = 1.0 - 0.55 * calmFocus;
  if (beatIdx === null || beatIdx === undefined || calmFocus < 0.01) {
    return baseScale;
  }
  const u = cycleNoise(Math.floor(beatIdx), 7.1);
  // Skewed random period [0.45, 2.10] with mean 1.0 -> ~0.40s quick beats to ~1.85s quiet holds
  const periodScale = 1.0 + calmFocus * ((0.45 + 1.65 * u * u) - 1.0);
  return clamp(baseScale / periodScale, 0.18, 1.35);
}

/**
 * Compute centered stereo-comfortable head-local offset (meters) for VR held objects
 * (avoids 2D desktop OD rightward shift and 22 cm vergence-accommodation strain).
 */
export function computeVrHeldRestOffset(zMeters, glassesOn, isAphakic = false) {
  const z = clamp(Number.isFinite(zMeters) ? zMeters : (isAphakic ? 0.28 : 0.38), 0.14, 0.65);
  const y = glassesOn && isAphakic ? -0.055 : -0.03;
  return { x: 0, y, z };
}

/**
 * Compute target head-local offset (meters) placing a held object in the center
 * of the dominant right eye's lower bifocal lens (or bare OD pupil when glasses off).
 * Converges gently toward OD's pupillary axis at very close range (<0.18m) for smooth monocular occlusion.
 */
export function computeHeldRestOffset(zMeters, glassesOn, dominantEye = 'OD', glassesSlide = 0) {
  const z = clamp(Number.isFinite(zMeters) ? zMeters : 0.22, 0.04, 0.65);
  const slide = clamp(Number.isFinite(glassesSlide) ? glassesSlide : 0, 0, 1);
  const closeBlend = smoothstep(0.08, 0.18, z);
  const xMag = 0.029 + (glassesOn ? 0.22 * z * closeBlend : 0);
  // Keep held items centered inside lower +17 D near segment even as glasses slide down (clear of split-line glare)
  const nearDrop = glassesOn ? -(0.23 * (0.72 + 0.28 * closeBlend) + 0.055 * slide) * z : 0;
  return {
    x: dominantEye === 'OS' ? -xMag : xMag,
    y: nearDrop,
    z,
  };
}

/**
 * Compute anatomical horizontal yaw limit (radians) from posture.
 * Standing allows full 360 deg body turn; fixed seats constrain neck/torso (~95 deg),
 * swivel chairs may pass a wider uprightMaxYaw (e.g. Math.PI), tightening smoothly (~49 deg) when leaned over desk.
 */
export function computeMaxYaw(mode, lean, uprightMaxYaw = 1.66) {
  if (mode !== 'seated') return Infinity;
  const baseMax = Number.isFinite(uprightMaxYaw) ? Math.max(0.85, uprightMaxYaw) : 1.66;
  const t = smoothstep(0.3, 0.85, lean || 0);
  return baseMax + (0.85 - baseMax) * t;
}

/**
 * Update held-object inspection rotation from mouse deltas.
 * Ignores non-finite inputs, wraps yaw into [-PI, PI], and clamps pitch to [-1.45, 1.45].
 */
export function updateHeldRotation(heldRot, dx, dy, sensitivity = 0.0075) {
  if (!heldRot || typeof heldRot !== 'object') return heldRot;
  const sens = Number.isFinite(sensitivity) ? sensitivity : 0.0075;
  const safeDx = Number.isFinite(dx) ? dx : 0;
  const safeDy = Number.isFinite(dy) ? dy : 0;

  let yaw = (Number.isFinite(heldRot.yaw) ? heldRot.yaw : 0) + safeDx * sens;
  const twoPi = Math.PI * 2;
  if (yaw > Math.PI || yaw < -Math.PI) {
    yaw = ((((yaw + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
  }

  const basePitch = Number.isFinite(heldRot.pitch) ? heldRot.pitch : 0;
  heldRot.yaw = yaw;
  heldRot.pitch = clamp(basePitch + safeDy * sens, -1.45, 1.45);
  return heldRot;
}

/**
 * Shared Compare Normal (V) toggle used by both keyboard controls and settings drawer.
 */
export function toggleCompareNormal(state) {
  if (!state) return false;
  state.compareNormal = !state.compareNormal;
  state.fatigue = 0.05;
  if (!state.compareNormal) {
    const supp = hasSuppressionMechanics(state.settings);
    state.focusing = supp;
    state.focusStrength = supp ? 1 : 0;
  }
  return state.compareNormal;
}

/**
 * Shared Glasses ON/OFF (Z) toggle, or 3-glasses cycle (Distance -> Computer -> Reading -> Off) for pseudophakic IOL.
 */
export function toggleGlasses(state) {
  if (!state || state.settings?.lensProfile === 'none') return false;
  if (state.settings?.lensProfile === 'pseudophakic_iol') {
    const curSlot = !state.glassesOn
      ? 'off'
      : IOL_GLASSES_SLOTS.includes(state.glassesSlot)
        ? state.glassesSlot
        : 'distance';
    const nextSlot = IOL_GLASSES_SLOTS[(IOL_GLASSES_SLOTS.indexOf(curSlot) + 1) % IOL_GLASSES_SLOTS.length];
    state.glassesSlot = nextSlot;
    state.glassesOn = nextSlot !== 'off';
    state.glassesSlide = 0;
    if (state.glassesOn) {
      state.glassesBounce = -0.014;
    }
    return state.glassesOn;
  }
  state.glassesOn = !state.glassesOn;
  state.glassesSlot = state.glassesOn ? 'distance' : 'off';
  if (state.glassesOn) {
    state.glassesSlide = 0;
    state.glassesBounce = -0.014;
  }
  return state.glassesOn;
}

/**
 * Create initial simulation state.
 */
export function createSimState(env) {
  const isTouchDevice = detectTouchDevice(env);
  return {
    language: detectDefaultLanguage(),
    isTouchDevice,
    entered: false,
    xrSupported: false,
    xrPresenting: false,
    vrClipFade: 0,
    sceneId: 'classroom',
    sceneLoading: false,
    personaId: 'vuarbit_frut',
    customProfile: null,
    settings: createDefaultVisualSettings(),
    previewEye: null,
    settingsOpen: false,
    timeOfDay: 'sunny',
    lightsOn: true,
    glareLightOn: true,
    ambientLight: 1.0,
    ambientLightOverride: null,
    mode: 'seated',
    aimingPickable: false,
    reticleFlipSide: null,
    glassesOn: true,
    glassesSlot: 'distance',
    glassesSlide: 0,
    glassesPinned: false,
    glassesSlidingDown: false,
    glassesHand: 0,
    glassesBounce: 0,
    squinting: false,
    squint: 0,
    eyesClosed: false,
    eyelidClose: 0,
    lean: 0,
    holding: null,
    heldOffset: computeHeldRestOffset(0.22, true),
    heldRot: { yaw: 0, pitch: 0 },
    pendingAudioCue: null,
    occlOD: 0,
    occlOS: 0,
    occlusionLevel: 0,
    eyelidLight: 0.35,
    fatigue: 0.08,
    focusing: true,
    focusStrength: 1,
    compareNormal: false,
    mlnIntensity: 0,
    mlnOnlyIntensity: 0,
    gazeVel: 0,
    gazeVelX: 0,
    gazeVelY: 0,
    activeZone: 'distance',
    focusDistM: 3.8,
    muted: false,
    hudVisible: true,
    pointerLocked: false,
    yaw: 0,
    pitch: 0,
    headYaw: 0,
    headPitch: 0,
    eyeYaw: 0,
    eyePitch: 0,
  };
}

/**
 * Compute monocular occlusion factor [0, 1] from object-to-eye distance in meters.
 * Returns 0 at >= 0.165 m (normal 18-22 cm reading stays unoccluded), smoothly ramping to 1 at <= 0.06 m.
 */
export function computeOcclusionFromDistance(distMeters) {
  if (!Number.isFinite(distMeters) || distMeters >= 0.165) {
    return 0;
  }
  if (distMeters <= 0.06) {
    return 1;
  }
  const t = clamp((0.165 - distMeters) / (0.165 - 0.06), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Compute diplopic angular offset (degrees) of amblyopic OS image relative to OD.
 * Constant angular offset (kept in sync with vision.frag.glsl):
 *  - Horizontal (left): -2.8 deg (~1.8cm / ~3.7 workbook squares @ 0.375m seated triangle)
 *  - Vertical (up): +0.3 deg (~0.2cm @ 0.375m)
 */
export function computeDiplopiaOffsetDeg(distMeters, settings) {
  void distMeters;
  if (settings && typeof settings === 'object') {
    return {
      dxDeg: Number.isFinite(settings.diplopiaH) ? settings.diplopiaH : -2.8,
      dyDeg: Number.isFinite(settings.diplopiaV) ? settings.diplopiaV : 0.3,
    };
  }
  return { dxDeg: -2.8, dyDeg: 0.3 };
}

/**
 * Compute instantaneous MLN eye-oscillation angle (degrees) and angular velocity (deg/s).
 * Clinical MLN decelerating slow-phase drift + fast corrective snap toward beatDir (+1 right / -1 left).
 * - Relaxed (2.5 Hz): regular, gentler decelerating drift between snapping points.
 * - Focused (~1.125 Hz mean, randomized inter-beat timing): irregular, jerkier, tight narrow beats when still;
 *   expands to relaxed amplitude when panning (Alexander's law restores regular 2.5 Hz on fast-phase pan).
 * - Monocularly occluded: strong mechanical jerk beating toward the uncovered fixating eye.
 */
export function computeMlnAngleDeg(
  wave,
  elapsed,
  freqHz,
  occlusionLevel,
  mlnScale,
  gazeSpike,
  focusStrength = 0,
  beatDir = 1,
  fastPanSpike = 0
) {
  const f = freqHz > 0 ? freqHz : 2.5;
  const dir = beatDir < 0 ? -1 : 1;
  const occl = clamp(occlusionLevel || 0, 0, 1);
  const focus = clamp(focusStrength || 0, 0, 1);
  const gaze = clamp(gazeSpike || 0, 0, 1);
  const fastPan = clamp(fastPanSpike || 0, 0, 1);
  const scale = clamp(mlnScale || 0, 0, 2.2);

  // Calm focused stillness yields irregular, tight narrow jerky beats;
  // monocular occlusion ramps gradually (0 -> 1 over 16.5..6 cm) from focused back to full unfocused MLN
  const calmFocus = focus * (1.0 - occl) * (1.0 - smoothstep(0.05, 0.45, fastPan));
  const rawCycles = elapsed * f;
  const cycleIdx = Math.floor(rawCycles);
  const phase = ((rawCycles % 1.0) + 1.0) % 1.0;

  const irregA = cycleNoise(cycleIdx, 1.3);
  const slowFrac = clamp(0.84 + calmFocus * (irregA - 0.5) * 0.18, 0.70, 0.92);

  // Decelerating exponential slow phase (MLN hallmark): gentler when relaxed, sharper/jerkier when calmly focused
  const decelK = 1.5 + 2.8 * calmFocus;
  const expDenom = 1.0 - Math.exp(-decelK);

  // Half-amplitude (deg): relaxed ~1.35 deg (2.7 deg p2p), focused still ~0.24 deg (0.48 deg p2p), occluded ~2.5 deg
  const panWiden = smoothstep(0.04, 0.45, gaze);
  const focusAmpFactor = 1.0 - calmFocus * (1.0 - panWiden) * 0.82;
  const baseHalfAmp = 1.35 + (2.50 - 1.35) * smoothstep(0.10, 0.75, occl);
  const beatBounds = (idx) => {
    const amp = baseHalfAmp * focusAmpFactor * (1.0 + calmFocus * (cycleNoise(idx, 4.7) - 0.5) * 0.65) * scale;
    const center = calmFocus * (1.0 - panWiden) * (cycleNoise(idx, 9.2) - 0.5) * 0.22 * scale;
    return { start: dir * amp + center, end: -dir * amp + center };
  };
  const cur = beatBounds(cycleIdx);
  const next = beatBounds(cycleIdx + 1);

  // Slow phase drifts from cur.start -> cur.end; fast phase snaps continuously from cur.end -> next.start (zero boundary jump)
  let dxDeg;
  let velDegS;
  if (phase < slowFrac) {
    const t = phase / slowFrac;
    const decel = (1.0 - Math.exp(-decelK * t)) / expDenom;
    const span = cur.end - cur.start;
    dxDeg = cur.start + span * decel;
    velDegS = span * ((decelK * Math.exp(-decelK * t)) / expDenom) * (f / slowFrac);
  } else {
    const t = (phase - slowFrac) / (1.0 - slowFrac);
    const snap = t * t * (3.0 - 2.0 * t);
    const span = next.start - cur.end;
    dxDeg = cur.end + span * snap;
    velDegS = span * (6.0 * t * (1.0 - t)) * (f / (1.0 - slowFrac));
  }

  // Subtle vertical coupling from recorded waveform when unoccluded (damped under horizontal mechanical occlusion)
  const dyDeg = (wave?.dyDeg || 0) * scale * 0.35 * (1.0 - occl * 0.85);

  return { dxDeg, dyDeg, velDegS };
}

/**
 * Advance simulation state by dt seconds.
 */
export function updateSimState(state, dt) {
  const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
  const s = state.settings || createDefaultVisualSettings();
  const baseAmbient = computeAmbientLight(state.timeOfDay, state.lightsOn !== false, state.sceneId);
  state.ambientLight = Number.isFinite(state.ambientLightOverride)
    ? clamp(state.ambientLightOverride, 0.03, 1.0)
    : baseAmbient;
  state.ambientLightOverride = null;
  const suppressionActive = hasSuppressionMechanics(s);
  const paused = Boolean(state.settingsOpen);

  // Smooth eyelid transition
  const targetClose = state.eyesClosed ? 1 : 0;
  const closeAlpha = 1 - Math.exp(-12 * step);
  state.eyelidClose = clamp(
    state.eyelidClose + (targetClose - state.eyelidClose) * closeAlpha,
    0,
    1
  );
  if (Math.abs(targetClose - state.eyelidClose) < 1e-4) {
    state.eyelidClose = targetClose;
  }

  state.occlOD = clamp(state.occlOD || 0, 0, 1);
  state.occlOS = clamp(state.occlOS || 0, 0, 1);
  // MLN Patching Paradox: asymmetric monocular occlusion when open; closed eyelids = symmetric darkness (0 occlusion)
  state.occlusionLevel = state.eyesClosed ? 0 : clamp(Math.abs(state.occlOD - state.occlOS), 0, 1);

  // Cortical focus suppression (C toggle): active only when suppression mechanics apply
  const wantsFocus = suppressionActive && Boolean(state.focusing) && !state.eyesClosed && !state.compareNormal;
  const decomp = computeDecompensation(state.fatigue);
  const fatigueBreakdown = 1.0 - 0.78 * decomp;
  const targetFocusStrength = wantsFocus ? fatigueBreakdown : 0;
  const focusAlpha = 1 - Math.exp(-8 * step);
  state.focusStrength = suppressionActive
    ? clamp((state.focusStrength || 0) + (targetFocusStrength - (state.focusStrength || 0)) * focusAlpha, 0, 1)
    : 0;

  // Glasses nose-slip dynamics (0..14 mm): creeps down when upright/pitched down/leaning;
  // slips back toward nose bridge when tilting head up or flicking upward sharply; Space pins, Shift slides down.
  // Disabled on touch devices and in VR (no manual Space/Shift slide controls; prevents head-motion jitter in headset).
  if (!state.glassesOn || s.lensProfile === 'none' || state.isTouchDevice || state.xrPresenting) {
    state.glassesSlide = 0;
    state.glassesPinned = false;
    state.glassesSlidingDown = false;
  } else if (!paused && !state.compareNormal && !state.glassesPinned) {
    const isAphakic = s.lensProfile === 'aphakic_bifocal';
    // Glasses sit on the head/nose bridge, so nose-slip gravity and upward-flick seat-back follow headPitch, not eye-in-head glance
    const headPitch = (state.pitch || 0) - (state.eyePitch || 0);
    const uprightGravity = 1.0 - smoothstep(-0.04, 0.14, headPitch);
    const downTilt = smoothstep(-0.15, -0.78, headPitch);
    const leanFactor = clamp(state.lean || 0, 0, 1);
    const motionFactor = clamp((state.gazeVel || 0) * 0.45, 0, 1);
    const maxSlide = isAphakic ? 1.0 : 0.35;
    const weightScale = isAphakic ? 1.0 : 0.22;
    const forwardRate =
      (0.0022 * uprightGravity + 0.022 * downTilt + 0.012 * leanFactor + 0.0055 * motionFactor * uprightGravity) *
      weightScale;

    let backRate = 0;
    if (!state.glassesSlidingDown && (state.glassesSlide || 0) > 0) {
      const upTilt = smoothstep(0.22, 0.95, headPitch);
      const upFlick = clamp((state.gazeVelY || 0) - 1.1, 0, 6.0);
      const flickPitchWeight = smoothstep(0.0, 0.25, headPitch);
      const backScale = isAphakic ? 1.0 : 0.55;
      backRate = (0.045 * upTilt + 0.28 * upFlick * flickPitchWeight) * backScale;
    }

    state.glassesSlide = clamp((state.glassesSlide || 0) + (forwardRate - backRate) * step, 0, maxSlide);
  }
  // Smooth peripheral hand reach when actively pinning (Space) or sliding (Shift) glasses
  const handActive =
    !paused &&
    !state.compareNormal &&
    !state.eyesClosed &&
    Boolean(state.glassesOn) &&
    s.lensProfile !== 'none' &&
    Boolean(state.glassesPinned || state.glassesSlidingDown);
  const targetHand = handActive ? 1 : 0;
  const handAlpha = 1 - Math.exp(-13 * step);
  state.glassesHand = clamp((state.glassesHand || 0) + (targetHand - (state.glassesHand || 0)) * handAlpha, 0, 1);
  if (Math.abs(targetHand - state.glassesHand) < 1e-4) state.glassesHand = targetHand;

  // Decay tactile glasses-on spring settle
  if (Math.abs(state.glassesBounce || 0) > 1e-4) {
    state.glassesBounce *= Math.exp(-10 * step);
    if (Math.abs(state.glassesBounce) < 1e-4) state.glassesBounce = 0;
  }

  // Stenopeic squint: heavy manual Hold-C brute-force squint (fades slightly past decompensation) + mild auto-reflex < 17 cm
  const manualSquint = !paused && !state.eyesClosed && Boolean(state.squinting);
  const autoSquint =
    !state.compareNormal &&
    !state.eyesClosed &&
    state.holding &&
    state.heldOffset &&
    state.heldOffset.z < 0.17
      ? smoothstep(0.17, 0.085, state.heldOffset.z) * 0.62
      : 0;
  const decompPre = computeDecompensation(state.fatigue || 0);
  const targetSquint = manualSquint ? clamp(1.0 - decompPre * 0.22, 0.65, 1.0) : autoSquint;
  const squintAlpha = 1 - Math.exp(-(targetSquint > (state.squint || 0) ? 10 : 8) * step);
  state.squint = clamp((state.squint || 0) + (targetSquint - (state.squint || 0)) * squintAlpha, 0, 1);

  // Clinically calibrated central visual fatigue dynamics:
  // - Focus ON: comfortable at distance (~3 min to 60% prompt), faster during near work / defocus / occlusion (~50-65s).
  // - Hold C (heavy stenopeic squint): rapid periocular/visual strain (~15-20s to 60%, ~25-30s to decompensation) across all personas.
  // - Focus OFF (Relaxed): stops draining under calm viewing and eases slowly toward 15% waking baseline.
  // - Rest (R, eyes closed): rapid recovery toward 5% (~7-8s).
  if (!paused) {
    if (state.eyesClosed) {
      const recovAlpha = 1 - Math.exp(-0.28 * step);
      state.fatigue = clamp(state.fatigue + (0.05 - state.fatigue) * recovAlpha, 0, 1);
    } else if (!state.compareNormal) {
      const squintDrain = manualSquint ? 0.034 : autoSquint > 0.05 ? 0.0045 * autoSquint : 0;
      if (!suppressionActive) {
        if (squintDrain > 0) {
          state.fatigue = clamp(state.fatigue + squintDrain * step, 0, 1);
        } else {
          const recovAlpha = 1 - Math.exp(-0.18 * step);
          state.fatigue = clamp(state.fatigue + (0.05 - state.fatigue) * recovAlpha, 0, 1);
        }
      } else {
        const isAphakic = (s.aphakia || 0) > 0.5;
        const isIol = s.lensProfile === 'pseudophakic_iol';
        const hasDip = Math.abs(s.diplopiaH || 0) >= 0.01 || Math.abs(s.diplopiaV || 0) >= 0.01;
        const occlStrain = (s.mlnScale || 0) > 0.005 && state.occlusionLevel > 0.05 ? state.occlusionLevel : 0;

        if (wantsFocus) {
          let rate = 0.0028 + squintDrain;
          if ((isAphakic || isIol || hasDip) && state.focusDistM > 0 && state.focusDistM < 0.7) {
            rate += 0.0052;
          }
          // Sub-15 cm binocular convergence mismatch strain (both eyes unoccluded, trying & failing to converge)
          if ((isAphakic || isIol || hasDip) && state.focusDistM > 0 && state.focusDistM < 0.16 && state.occlOD < 0.25 && state.occlOS < 0.25) {
            rate += 0.0030;
          }
          if (occlStrain > 0) {
            rate += 0.0065 * occlStrain;
          }
          // Photophobia & infantile nystagmus (ocular albinism or complete achromatopsia): steadying drains reserve faster near & in bright glare (sunglasses relieve glare)
          const photoLevel = computePhotophobiaDrive(s);
          if (photoLevel > 0.05) {
            if (state.focusDistM > 0 && state.focusDistM < 0.7) {
              rate += 0.0038 * photoLevel;
            }
            const sunRelief = s.lensProfile === 'sunglasses' && state.glassesOn ? 0.25 : 1.0;
            const glareStrain = smoothstep(0.42, 0.92, state.eyelidLight || 0) * sunRelief;
            rate += 0.0042 * photoLevel * glareStrain;
          }
          if (isAphakic && !state.glassesOn) {
            rate += 0.0045;
          } else if (isIol && state.focusDistM > 0.02) {
            const iol = resolveIolGlassesOptics(s, state.glassesSlot, state.glassesOn);
            const objVerg = 1.0 / state.focusDistM;
            const minF = iol.domNetFocusD;
            const maxF = minF + iol.residualDomCylD * 0.5;
            const iolDefocus = Math.max(0, minF - objVerg, objVerg - maxF) - 0.35;
            if (iolDefocus > 0) {
              rate += 0.0032 * clamp(iolDefocus / 2.0, 0, 1);
            }
          }
          state.fatigue = clamp(state.fatigue + rate * step, 0, 1);
        } else {
          const stressRate =
            squintDrain +
            (occlStrain > 0 ? 0.0028 * occlStrain : 0) +
            (isAphakic && !state.glassesOn ? 0.0014 : 0);
          if (stressRate > 0) {
            state.fatigue = clamp(state.fatigue + stressRate * step, 0, 1);
          } else if (state.fatigue > 0.15) {
            const calmAlpha = 1 - Math.exp(-0.045 * step);
            state.fatigue = clamp(state.fatigue + (0.15 - state.fatigue) * calmAlpha, 0.15, 1);
          }
        }
      }
    }
  }

  // Separate MLN jerk drive from infantile albinism pendular nystagmus drive (no double-counting in optics.js)
  // Closed eyelids behave like open + Focused (unaffected by monocular occlusion)
  const postDecomp = computeDecompensation(state.fatigue);
  const effFocusForMln = state.eyesClosed ? 1.0 : state.focusStrength;
  const unocclDrive = (0.38 + 0.34 * postDecomp) * (1 - 0.58 * effFocusForMln);
  const mlnScale = clamp(s.mlnScale ?? 1, 0, 2);
  const mlnDrive = clamp(state.occlusionLevel * 0.95 + unocclDrive * (1 - 0.45 * state.occlusionLevel), 0, 1.15) * mlnScale;
  const albinismDrive =
    computePhotophobiaDrive(s) *
    0.48 *
    (1.0 + 0.30 * postDecomp) *
    (state.eyesClosed ? 0.25 : 1.0) *
    (1 - 0.55 * state.focusStrength);
  state.mlnOnlyIntensity = clamp(mlnDrive, 0, 1);
  state.mlnIntensity = clamp(mlnDrive + albinismDrive, 0, 1);

  if (state.eyelidClose > 0.8) {
    state.activeZone = 'closed';
    state.focusDistM = 0;
  } else if (state.compareNormal) {
    state.activeZone = 'normal';
  } else if (s.lensProfile === 'none') {
    state.activeZone = 'emmetropic';
  } else if (!state.glassesOn) {
    state.activeZone = 'uncorrected';
  } else if (s.lensProfile === 'pseudophakic_iol') {
    if (state.glassesSlot === 'intermediate') {
      state.activeZone = 'intermediate';
    } else if (state.glassesSlot === 'near') {
      state.activeZone = 'near';
    } else {
      state.activeZone = 'distance';
    }
  } else if (
    (s.lensProfile === 'aphakic_bifocal' || s.lensProfile === 'bifocal' || s.lensProfile === 'progressive') &&
    s.nearAddD > 0.25 &&
    (state.pitch < -0.22 || (state.focusDistM > 0 && state.focusDistM < 0.7))
  ) {
    state.activeZone = 'near';
  } else {
    state.activeZone = 'distance';
  }

  return state;
}
