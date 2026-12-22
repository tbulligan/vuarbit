/**
 * Clinical vision presets, allow-listed visual setting specs, and pure validation helpers.
 * Zero DOM or Three.js dependencies so Node unit tests can import directly.
 */

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export const SCENES = Object.freeze([
  Object.freeze({
    id: 'classroom',
    label: 'Classroom',
    shortName: 'Classroom',
    description: '1990s Italian classroom with 3.8 m blackboard, quadretti math workbook, classmates, and pickable desk props.',
    defaultMode: 'seated',
    seatedOnly: false,
  }),
  Object.freeze({
    id: 'car_passenger',
    label: 'Car Passenger',
    shortName: 'Car Passenger',
    description: 'Seated passenger cabin cruising a curving hillside road with mountain horizon, low sun glare, oncoming traffic, and wet-road night headlights.',
    defaultMode: 'seated',
    seatedOnly: true,
  }),
  Object.freeze({
    id: 'bus_stop',
    label: 'Bus Stop',
    shortName: 'Bus Stop',
    description: 'Walkable 1994 Italian downtown street & bus shelter with compact timetable, approaching urban bus route signs, working traffic lights, zebra crosswalk, and hillside vista.',
    defaultMode: 'standing',
    seatedOnly: false,
  }),
  Object.freeze({
    id: 'computer',
    label: 'Computer',
    shortName: 'Computer',
    description: 'Walkable 1994 study with curved 15" radiant CRT monitor at 65 cm intermediate distance, warm desk lamp, pickable floppy, cocoa mug & shelf manual, and 2nd-floor hilltop town window vista.',
    defaultMode: 'seated',
    seatedOnly: false,
  }),
  Object.freeze({
    id: 'exam_room',
    label: 'Optometry Exam Room',
    shortName: 'Exam Room',
    description: '4.0 m 1990s clinical exam lane with backlit ETDRS acuity chart, Pelli-Robson contrast, Amsler grid, Ishihara plates, near Jaeger card, and HDR glare lamp.',
    defaultMode: 'seated',
    seatedOnly: false,
    fixedTimeOfDay: true,
  }),
]);

export function getSceneById(id) {
  return SCENES.find((scene) => scene.id === id);
}

export function cycleSceneId(current, step = 1) {
  const n = SCENES.length;
  const dir = step < 0 ? -1 : 1;
  const idx = SCENES.findIndex((scene) => scene.id === current);
  if (idx < 0) return SCENES[dir > 0 ? 0 : n - 1].id;
  return SCENES[((idx + dir) % n + n) % n].id;
}

export function cyclePersonaId(current, step = 1) {
  const n = PERSONAS.length;
  const dir = step < 0 ? -1 : 1;
  const idx = PERSONAS.findIndex((p) => p.id === current);
  if (idx < 0) return PERSONAS[dir > 0 ? 0 : n - 1].id;
  return PERSONAS[((idx + dir) % n + n) % n].id;
}

export const TIME_OF_DAY_PRESETS = Object.freeze({
  foggy: Object.freeze({
    id: 'foggy',
    label: 'Foggy Morning',
    skyBg: '#cfd6dc',
    skyTop: '#aeb8c2',
    skyPlane: '#d8dfe5',
    skyGain: 1.45,
    hemiSky: '#d2dae0',
    hemiGround: '#8b8e8c',
    hemiInt: 0.74,
    sunColor: '#e2e6ea',
    sunInt: 0.55,
    sunPos: Object.freeze([-7.5, 5.5, -1.0]),
    winColor: '#cfd8df',
    winInt: 1.95,
    outdoorLux: 0.54,
  }),
  sunny: Object.freeze({
    id: 'sunny',
    label: 'Sunny Day',
    skyBg: '#b8d8f4',
    skyTop: '#5ca0e6',
    skyPlane: '#e8f3ff',
    skyGain: 2.5,
    hemiSky: '#d9eaff',
    hemiGround: '#b59d7a',
    hemiInt: 0.62,
    sunColor: '#fff2dc',
    sunInt: 3.6,
    sunPos: Object.freeze([-7.5, 4.3, -1.0]),
    winColor: '#cfe4ff',
    winInt: 3.6,
    outdoorLux: 1.0,
  }),
  dusk: Object.freeze({
    id: 'dusk',
    label: 'Dusk',
    skyBg: '#271e35',
    skyTop: '#1d1b38',
    skyPlane: '#c45e3d',
    skyGain: 0.95,
    hemiSky: '#684860',
    hemiGround: '#3d281f',
    hemiInt: 0.14,
    sunColor: '#ff7b3b',
    sunInt: 1.45,
    sunPos: Object.freeze([-9.0, 1.35, 1.4]),
    winColor: '#8f5d72',
    winInt: 0.60,
    outdoorLux: 0.14,
  }),
  night: Object.freeze({
    id: 'night',
    label: 'Night',
    skyBg: '#040710',
    skyTop: '#03060f',
    skyPlane: '#0b1429',
    skyGain: 0.55,
    hemiSky: '#152344',
    hemiGround: '#0a0c12',
    hemiInt: 0.015,
    sunColor: '#7ea2e0',
    sunInt: 0.035,
    sunPos: Object.freeze([-7.5, 4.6, 2.0]),
    winColor: '#203666',
    winInt: 0.025,
    outdoorLux: 0.02,
  }),
});

const TIME_OF_DAY_ORDER = Object.freeze(['foggy', 'sunny', 'dusk', 'night']);

const TIME_OF_DAY_CLOCK = Object.freeze({
  foggy: Object.freeze({ hours: 6, minutes: 30, label: '06:30', tempC: 17 }),
  sunny: Object.freeze({ hours: 11, minutes: 15, label: '11:15', tempC: 25 }),
  dusk: Object.freeze({ hours: 20, minutes: 45, label: '20:45', tempC: 21 }),
  night: Object.freeze({ hours: 22, minutes: 30, label: '22:30', tempC: 18 }),
});

export function getClockTimeForTod(timeOfDay) {
  const c = TIME_OF_DAY_CLOCK[timeOfDay] || TIME_OF_DAY_CLOCK.sunny;
  const minuteRad = -((c.minutes / 60) * Math.PI * 2);
  const hourRad = -((((c.hours % 12) + c.minutes / 60) / 12) * Math.PI * 2);
  return { ...c, hourRad, minuteRad };
}

export function cycleTimeOfDay(current) {
  const idx = TIME_OF_DAY_ORDER.indexOf(current);
  if (idx < 0) return 'sunny';
  return TIME_OF_DAY_ORDER[(idx + 1) % TIME_OF_DAY_ORDER.length];
}

export function computeAmbientLight(timeOfDay, lightsOn, sceneId = 'classroom') {
  if (getSceneById(sceneId)?.fixedTimeOfDay) {
    // Standardized clinical lane with closed venetian blinds: governed by room lights (L), independent of outdoor time of day
    return lightsOn ? 0.78 : 0.08;
  }
  const preset = TIME_OF_DAY_PRESETS[timeOfDay] || TIME_OF_DAY_PRESETS.sunny;
  if (sceneId === 'car_passenger') {
    return clamp(preset.outdoorLux, 0.03, 1.0);
  }
  if (sceneId === 'bus_stop') {
    const isDark = timeOfDay === 'dusk' || timeOfDay === 'night';
    const streetLux = isDark ? 0.09 + (lightsOn ? 0.06 : 0.0) : 0.0;
    return clamp(preset.outdoorLux + streetLux, 0.03, 1.0);
  }
  if (sceneId === 'computer') {
    const deskLampLux = lightsOn ? 0.34 : 0.0;
    return clamp(preset.outdoorLux * 0.62 + deskLampLux, 0.04, 1.0);
  }
  const artLux = lightsOn ? 0.46 : 0.0;
  return clamp(preset.outdoorLux * 0.54 + artLux, 0.03, 1.0);
}

/**
 * Blend indoor ambient light toward outdoor window luminance as the user walks to a window
 * and looks out, driving realistic cone light adaptation vs slow rod dark adaptation.
 */
const WINDOW_OUTDOOR_LUX = Object.freeze({
  sunny: 1.0,
  foggy: 0.54,
  dusk: 0.22,
  night: 0.04,
});

export function computeWindowAmbientLight(baseAmbient, timeOfDay, winProx = 0, winLook = 0) {
  const base = clamp(Number.isFinite(baseAmbient) ? baseAmbient : 0.5, 0.03, 1.0);
  const prox = clamp(Number.isFinite(winProx) ? winProx : 0, 0, 1);
  const look = clamp(Number.isFinite(winLook) ? winLook : 0, 0, 1);
  const outdoorLux = WINDOW_OUTDOOR_LUX[timeOfDay] ?? 1.0;
  const weight = prox * (0.35 + 0.65 * look);
  return clamp(base + (outdoorLux - base) * weight, 0.03, 1.0);
}

/**
 * Physiological eye/retinal light adaptation multiplier for steady-state tone mapping exposure.
 */
export function computeAdaptedExposure(ambientLight) {
  const a = clamp(Number.isFinite(ambientLight) ? ambientLight : 1.0, 0.03, 1.0);
  return 1.34 - 0.48 * Math.pow(a, 0.7);
}

/**
 * Effective photophobia / infantile-nystagmus drive (0..1) from ocular albinism
 * or rod-only achromatopsia (complete achromatopsia drives 0.35 without coupling
 * to the Ocular Albinism slider).
 */
export function computePhotophobiaDrive(settings) {
  if (!settings || typeof settings !== 'object') return 0;
  const alb = clamp(Number.isFinite(settings.albinism) ? settings.albinism : 0, 0, 1);
  const achrom = settings.cvdType === 'achromatopsia'
    ? clamp(Number.isFinite(settings.cvdSeverity) ? settings.cvdSeverity : 0, 0, 1) * 0.35
    : 0;
  return Math.max(alb, achrom);
}

/**
 * Logarithmic (Weber-Fechner) retinal adaptation step between current adaptation state and live luminance.
 * Accepts either a numeric Retinitis Pigmentosa severity (0..1) or a clinical condition descriptor:
 * - Dark adaptation slowed by rod/RPE/inner-retinal disease: RP (3.5x), Wet AMD (1.85x), DR (1.6x), Glaucoma (1.4x).
 * - Light adaptation (photostress recovery) slowed by macular/retinal/photophobia load: Wet AMD (2.05x), DR (1.55x),
 *   RP (1.5x), and unshaded ocular albinism (1.45x, relieved by sunglasses).
 */
export function stepRetinalAdaptation(adaptedAmbient, liveAmbient, dt, conditions = 0, sunglassesOn = false) {
  const cur = clamp(Number.isFinite(liveAmbient) ? liveAmbient : 1.0, 0.03, 1.0);
  const ad = clamp(Number.isFinite(adaptedAmbient) ? adaptedAmbient : cur, 0.03, 1.0);
  const stepDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
  if (stepDt <= 0) return ad;

  let rp = 0;
  let amd = 0;
  let dr = 0;
  let glaucoma = 0;
  let albinism = 0;
  let shaded = Boolean(sunglassesOn);
  if (typeof conditions === 'number') {
    rp = clamp(Number.isFinite(conditions) ? conditions : 0, 0, 1);
  } else if (conditions && typeof conditions === 'object') {
    rp = clamp(Number.isFinite(conditions.retinitisPigmentosa) ? conditions.retinitisPigmentosa : 0, 0, 1);
    amd = clamp(Number.isFinite(conditions.amd) ? conditions.amd : 0, 0, 1);
    dr = clamp(Number.isFinite(conditions.diabeticRetinopathy) ? conditions.diabeticRetinopathy : 0, 0, 1);
    glaucoma = clamp(Number.isFinite(conditions.glaucoma) ? conditions.glaucoma : 0, 0, 1);
    albinism = computePhotophobiaDrive(conditions);
    if (conditions.sunglassesOn !== undefined) shaded = Boolean(conditions.sunglassesOn);
  }

  const isDarkening = cur < ad;
  const effAlb = albinism * (shaded ? 0.25 : 1.0);
  const adaptRate = isDarkening
    ? 0.36 / (1.0 + rp * 2.5 + amd * 0.85 + dr * 0.60 + glaucoma * 0.40)
    : 0.72 / (1.0 + amd * 1.05 + dr * 0.55 + rp * 0.50 + effAlb * 0.45);
  const alpha = 1 - Math.exp(-adaptRate * stepDt);
  return clamp(Math.exp(Math.log(ad) + (Math.log(cur) - Math.log(ad)) * alpha), 0.03, 1.0);
}

/**
 * Condition-modulated photostress veiling dazzle drive (0..1.55) from transient adaptation gain.
 * Amplified by forward-scatter/photophobia conditions (unshaded albinism, cataracts, aphakia).
 */
export function computeDazzleFactor(transientGain, settings = null, sunglassesOn = false) {
  const gain = Number.isFinite(transientGain) ? transientGain : 1.0;
  const base = clamp((gain - 1.0) / 0.95, 0.0, 1.0);
  if (base <= 0) return 0;
  const alb = computePhotophobiaDrive(settings);
  const cat = clamp(Number.isFinite(settings?.cataract) ? settings.cataract : 0, 0, 1);
  const aphakic = (settings?.aphakia || 0) > 0.5 ? 1 : 0;
  const effAlb = alb * (sunglassesOn ? 0.22 : 1.0);
  const glareMult = 1.0 + effAlb * 0.75 + cat * 0.65 + aphakic * 0.25;
  return clamp(base * glareMult, 0.0, 1.55);
}

/**
 * Transient retinal bleach / dark-adaptation sensitivity multiplier between live scene luminance
 * and current retinal adaptation state:
 * - Bright -> Dark (current < adapted): photopigment still bleached -> briefly darker (~0.24x), recovering slowly via rods.
 * - Dark -> Bright (current > adapted): dark-adapted retina dazzled -> brief glare (~1.95x), recovering quickly via cones.
 * - Steady state (current === adapted): exactly 1.0 (zero steady-state exposure shift).
 */
export function computeTransientAdaptationGain(currentAmbient, adaptedAmbient) {
  const cur = clamp(Number.isFinite(currentAmbient) ? currentAmbient : 1.0, 0.03, 1.0);
  const ad = clamp(Number.isFinite(adaptedAmbient) ? adaptedAmbient : cur, 0.03, 1.0);
  const ratio = cur / ad;
  if (ratio < 1.0) {
    return clamp(Math.pow(ratio, 0.36), 0.24, 1.0);
  }
  return clamp(Math.pow(ratio, 0.34), 1.0, 1.95);
}

export const LENS_PROFILES = Object.freeze([
  'aphakic_bifocal',
  'pseudophakic_iol',
  'single_vision',
  'bifocal',
  'progressive',
  'sunglasses',
  'none',
]);

export const IOL_GLASSES_SLOTS = Object.freeze(['distance', 'intermediate', 'near', 'off']);
export const IOL_INTERMEDIATE_ADD_D = 1.0; // +1.00 D over distance Rx -> OD 0.00 D / OS -0.75 D sphere + toric cyl
export const IOL_OS_RESIDUAL_DIFF_D = 0.75; // Residual OS -1.75 D vs OD -1.00 D anisometropia
export const IOL_OS_RESIDUAL_CYL_D = 1.5; // Residual OS -1.50 D × 180° astigmatism when bare or wearing spherical OTC readers

/**
 * Resolve effective spectacle lens power, cylinder, and OD/OS fixed focal planes for pseudophakic IOL 3-glasses cycle.
 */
export function resolveIolGlassesOptics(settings, glassesSlot = 'distance', glassesOn = true) {
  const s = settings || createDefaultVisualSettings();
  const myopiaD = Number.isFinite(s.myopiaD) ? s.myopiaD : 1.0;
  const distRxD = Number.isFinite(s.lensPowerD) ? s.lensPowerD : -1.0;
  const nearOtcD = Number.isFinite(s.nearAddD) ? s.nearAddD : 3.5;
  const cylD = Number.isFinite(s.lensCylD) ? s.lensCylD : 0.0;
  const eyeAstigD = Number.isFinite(s.astigmatismD) ? s.astigmatismD : 0.0;
  const slot = !glassesOn || glassesSlot === 'off'
    ? 'off'
    : IOL_GLASSES_SLOTS.includes(glassesSlot)
      ? glassesSlot
      : 'distance';
  const osExtraBase = myopiaD > 0.05 ? Math.min(IOL_OS_RESIDUAL_DIFF_D, myopiaD * 0.75) : 0.0;
  const osCylBase = eyeAstigD > 0.05 ? Math.min(IOL_OS_RESIDUAL_CYL_D, eyeAstigD * 0.75) : 0.0;

  let lensPowerD = 0.0;
  let lensCylD = 0.0;
  let osExtraMyopiaD = osExtraBase;
  let osResidualCylD = osCylBase;
  let frameShape = 'auto';
  let frameColor = 'auto';

  if (slot === 'distance') {
    lensPowerD = distRxD;
    lensCylD = cylD;
    osExtraMyopiaD = 0.0;
    osResidualCylD = 0.0;
    frameShape = 'rounded_rect';
    frameColor = 'navy';
  } else if (slot === 'intermediate') {
    // Computer pair: OD 0.00 D / OS -0.75 D sphere + full toric astigmatism correction
    lensPowerD = distRxD + IOL_INTERMEDIATE_ADD_D;
    lensCylD = cylD;
    osExtraMyopiaD = 0.0;
    osResidualCylD = 0.0;
    frameShape = 'rect';
    frameColor = 'charcoal';
  } else if (slot === 'near') {
    // Off-the-shelf +3.50 D reading glasses: identical sphere both eyes, zero astigmatism correction -> optimal focus at 20 cm
    lensPowerD = nearOtcD;
    lensCylD = 0.0;
    osExtraMyopiaD = osExtraBase;
    osResidualCylD = osCylBase;
    frameShape = 'half_eye';
    frameColor = 'burgundy';
  }

  const domNetFocusD = myopiaD + lensPowerD;
  const osNetFocusD = myopiaD + osExtraMyopiaD + lensPowerD;
  const residualDomCylD = Math.max(0, eyeAstigD - lensCylD);
  // Conoid of Sturm midpoint (matches vision.frag.glsl [minFocusD, minFocusD + 0.5*residualAstigD]): bare IOL ~67 cm, +3.50 D OTC = 20 cm
  const domMidFocusD = domNetFocusD + 0.25 * residualDomCylD;
  return {
    slot,
    glassesOn: slot !== 'off',
    lensPowerD,
    lensCylD,
    residualDomCylD,
    frameShape,
    frameColor,
    domNetFocusD,
    osNetFocusD,
    osExtraMyopiaD,
    osResidualCylD,
    focalDistM: domMidFocusD > 0.01 ? 1.0 / domMidFocusD : Infinity,
  };
}

export const FRAME_SHAPES = Object.freeze([
  'auto',
  'round',
  'rect',
  'rounded_rect',
  'semi_rimless',
  'rimless',
  'half_eye',
  'wrap',
]);

export const FRAME_COLORS = Object.freeze([
  'auto',
  'amber',
  'charcoal',
  'tortoise',
  'titanium',
  'gold',
  'navy',
  'burgundy',
]);

export const PER_EYE_KEYS = Object.freeze([
  'glaucoma',
  'amd',
  'cataract',
  'diabeticRetinopathy',
  'myopiaD',
  'presbyopiaD',
  'astigmatismD',
  'astigmatismAxisDeg',
]);

const PER_EYE_KEY_SET = new Set(PER_EYE_KEYS);

/**
 * Read a setting key for a specific eye ('OD' or 'OS'); omitted OS overrides inherit from OD/shared settings.
 */
export function getEyeSetting(settings, key, eye = 'OD') {
  const s = settings || createDefaultVisualSettings();
  const spec = SETTING_SPECS[key];
  const fallback = spec ? spec.default : 0;
  if (eye === 'OS' && PER_EYE_KEY_SET.has(key) && s.os && Object.hasOwn(s.os, key)) {
    const ov = s.os[key];
    return Number.isFinite(ov) ? ov : fallback;
  }
  const base = s[key];
  if (spec?.type === 'enum') return base !== undefined ? base : fallback;
  return Number.isFinite(base) ? base : fallback;
}

/**
 * Resolve glaucoma uniform & dark-adaptation state for 2D binocular (Both), 2D monocular preview (OD/OS), or WebXR eye.
 */
export function resolveGlaucomaViewState(settings, previewEye = null, xrEye = null) {
  const s = settings || createDefaultVisualSettings();
  const gOD = getEyeSetting(s, 'glaucoma', 'OD');
  const gOS = getEyeSetting(s, 'glaucoma', 'OS');
  const singleEye = xrEye === 'OD' || xrEye === 'OS'
    ? xrEye
    : previewEye === 'OD' || previewEye === 'OS'
      ? previewEye
      : null;
  if (singleEye) {
    const val = singleEye === 'OS' ? gOS : gOD;
    return { primary: val, other: -1.0, adaptGlaucoma: val, domIsOS: singleEye === 'OS' ? 1.0 : 0.0 };
  }
  const domIsOS = (s.dominantEye ?? 'OD') === 'OS';
  return {
    primary: domIsOS ? gOS : gOD,
    other: domIsOS ? gOD : gOS,
    adaptGlaucoma: 0.5 * (gOD + gOS),
    domIsOS: domIsOS ? 1.0 : 0.0,
  };
}

/**
 * True when any per-eye pathology or refractive override differs between OD and OS.
 */
export function hasAsymmetricEyes(settings) {
  if (!settings || typeof settings !== 'object') return false;
  if (settings.os && typeof settings.os === 'object') {
    for (let i = 0; i < PER_EYE_KEYS.length; i += 1) {
      const k = PER_EYE_KEYS[i];
      if (Object.hasOwn(settings.os, k)) {
        const odVal = Number.isFinite(settings[k]) ? settings[k] : SETTING_SPECS[k].default;
        if (Math.abs(settings.os[k] - odVal) > 1e-4) return true;
      }
    }
  }
  return false;
}

const UNILATERAL_MAG_KEYS = Object.freeze([
  'glaucoma',
  'amd',
  'cataract',
  'diabeticRetinopathy',
  'myopiaD',
  'presbyopiaD',
  'astigmatismD',
]);

/**
 * Detect whether active pathologies/refraction/acuity are symmetric ('both'),
 * unilateral right ('OD'), unilateral left ('OS'), or custom mixed ('custom').
 */
export function getUnilateralEyeMode(settings) {
  if (!settings || typeof settings !== 'object') return 'both';
  const vod = Number.isFinite(settings.vodAcuity) ? settings.vodAcuity : 1.0;
  const vos = Number.isFinite(settings.vosAcuity) ? settings.vosAcuity : 1.0;
  let odHas = vod < 0.99;
  let osHas = vos < 0.99;
  let anyDiff = Math.abs(vod - vos) > 0.01;
  for (let i = 0; i < UNILATERAL_MAG_KEYS.length; i += 1) {
    const k = UNILATERAL_MAG_KEYS[i];
    const od = getEyeSetting(settings, k, 'OD');
    const os = getEyeSetting(settings, k, 'OS');
    if (od > 0.005) odHas = true;
    if (os > 0.005) osHas = true;
    if (Math.abs(od - os) > 1e-4) anyDiff = true;
  }
  if (!anyDiff) return 'both';
  if (odHas && !osHas) return 'OD';
  if (osHas && !odHas) return 'OS';
  return 'custom';
}

/**
 * True when active settings contain a lateralizable pathology/refraction and are not a fixed
 * bilateral profile (Frut aphakia, Grant IOL, RP, Albinism, Achromatopsia, Deuteranopia, Normal, or pure Low Vision).
 */
export function canUseUnilateralEyeMode(settings) {
  if (!settings || typeof settings !== 'object') return false;
  if ((settings.aphakia || 0) > 0.5 || settings.lensProfile === 'pseudophakic_iol') return false;
  if ((settings.albinism || 0) > 0.005 || (settings.retinitisPigmentosa || 0) > 0.005) return false;
  for (let i = 0; i < UNILATERAL_MAG_KEYS.length; i += 1) {
    const k = UNILATERAL_MAG_KEYS[i];
    if (getEyeSetting(settings, k, 'OD') > 0.005 || getEyeSetting(settings, k, 'OS') > 0.005) {
      return true;
    }
  }
  return false;
}

const SEVERITY_SPECS = Object.freeze([
  Object.freeze({ key: 'glaucoma', step: 0.1, min: 0.05, max: 1.0, kind: 'pct' }),
  Object.freeze({ key: 'amd', step: 0.1, min: 0.05, max: 1.0, kind: 'pct' }),
  Object.freeze({ key: 'cataract', step: 0.1, min: 0.05, max: 1.0, kind: 'pct' }),
  Object.freeze({ key: 'diabeticRetinopathy', step: 0.1, min: 0.05, max: 1.0, kind: 'pct' }),
  Object.freeze({ key: 'retinitisPigmentosa', step: 0.1, min: 0.05, max: 1.0, kind: 'pct' }),
  Object.freeze({ key: 'albinism', step: 0.1, min: 0.05, max: 1.0, kind: 'pct' }),
  Object.freeze({ key: 'myopiaD', step: 0.5, min: 0.5, max: 10.0, kind: 'minusD' }),
  Object.freeze({ key: 'presbyopiaD', step: 0.5, min: 0.5, max: 4.0, kind: 'plusD' }),
  Object.freeze({ key: 'astigmatismD', step: 0.5, min: 0.5, max: 5.0, kind: 'plusD' }),
]);

/**
 * Identify the active primary severity control for compact VR [- / val / +] stepping.
 * Returns null for Normal Vision and multi-parameter bilateral profiles (Frut/Grant).
 */
export function getPrimarySeverityControl(settings) {
  if (!settings || typeof settings !== 'object') return null;
  if ((settings.aphakia || 0) > 0.5 || settings.lensProfile === 'pseudophakic_iol') return null;
  for (let i = 0; i < SEVERITY_SPECS.length; i += 1) {
    const sp = SEVERITY_SPECS[i];
    const od = getEyeSetting(settings, sp.key, 'OD');
    const os = getEyeSetting(settings, sp.key, 'OS');
    const mag = Math.max(od, os);
    if (mag > 0.005) {
      return { ...sp, value: mag };
    }
  }
  if (settings.cvdType && settings.cvdType !== 'none' && (settings.cvdSeverity || 0) > 0.005) {
    return { key: 'cvdSeverity', step: 0.1, min: 0.1, max: 1.0, kind: 'pct', value: settings.cvdSeverity };
  }
  const minAcuity = Math.min(
    Number.isFinite(settings.vodAcuity) ? settings.vodAcuity : 1.0,
    Number.isFinite(settings.vosAcuity) ? settings.vosAcuity : 1.0
  );
  if (minAcuity < 0.99) {
    return { key: '_acuity', step: 0.05, min: 0.05, max: 0.95, kind: 'acuity', value: minAcuity };
  }
  return null;
}

/**
 * Step the active primary condition's severity up (+1) or down (-1) while preserving unilateral OD/OS mode.
 */
export function stepPrimarySeverity(state, dir = 1) {
  if (!state || !state.settings) return false;
  const ctrl = getPrimarySeverityControl(state.settings);
  if (!ctrl) return false;
  const stepSign = dir < 0 ? -1 : 1;
  const s = state.settings;
  if (ctrl.key === '_acuity') {
    // Higher severity = lower Snellen acuity (e.g. 20/100 -> 20/200)
    const next = clamp(Math.round((ctrl.value - stepSign * ctrl.step) * 100) / 100, ctrl.min, ctrl.max);
    s.vodAcuity = next;
    s.vosAcuity = next;
    return true;
  }
  const next = clamp(Math.round((ctrl.value + stepSign * ctrl.step) * 100) / 100, ctrl.min, ctrl.max);
  if (PER_EYE_KEY_SET.has(ctrl.key)) {
    const mode = getUnilateralEyeMode(s);
    if (mode === 'OD') {
      s[ctrl.key] = next;
      if (!s.os || typeof s.os !== 'object') s.os = {};
      s.os[ctrl.key] = 0;
    } else if (mode === 'OS') {
      s[ctrl.key] = 0;
      if (!s.os || typeof s.os !== 'object') s.os = {};
      s.os[ctrl.key] = next;
    } else if (mode === 'custom' && s.os && Object.hasOwn(s.os, ctrl.key)) {
      const odVal = getEyeSetting(s, ctrl.key, 'OD');
      const osVal = getEyeSetting(s, ctrl.key, 'OS');
      const nextOd = odVal > 0.005 ? clamp(Math.round((odVal + stepSign * ctrl.step) * 100) / 100, ctrl.min, ctrl.max) : 0;
      const nextOs = osVal > 0.005 ? clamp(Math.round((osVal + stepSign * ctrl.step) * 100) / 100, ctrl.min, ctrl.max) : 0;
      s[ctrl.key] = nextOd;
      if (Math.abs(nextOs - nextOd) > 1e-4) {
        s.os[ctrl.key] = nextOs;
      } else {
        delete s.os[ctrl.key];
        if (Object.keys(s.os).length === 0) delete s.os;
      }
    } else {
      s[ctrl.key] = next;
      if (s.os && Object.hasOwn(s.os, ctrl.key)) {
        delete s.os[ctrl.key];
        if (Object.keys(s.os).length === 0) delete s.os;
      }
    }
  } else {
    s[ctrl.key] = next;
  }
  return true;
}

/**
 * Losslessly switch active per-eye conditions/refraction/acuity between bilateral ('both'),
 * right-eye-only ('OD'), or left-eye-only ('OS') — ideal for 1-click stereo VR comparison.
 */
export function setUnilateralEyeMode(state, mode) {
  if (!state || !state.settings || (mode !== 'both' && mode !== 'OD' && mode !== 'OS')) return false;
  if (!canUseUnilateralEyeMode(state.settings)) return false;
  const s = state.settings;
  const prevVod = Number.isFinite(s.vodAcuity) ? s.vodAcuity : 1.0;
  const prevVos = Number.isFinite(s.vosAcuity) ? s.vosAcuity : 1.0;
  const worstAcuity = Math.min(prevVod, prevVos);
  const odAstig = getEyeSetting(s, 'astigmatismD', 'OD');
  const osAstig = getEyeSetting(s, 'astigmatismD', 'OS');
  const sharedAxis =
    osAstig > odAstig + 1e-4
      ? getEyeSetting(s, 'astigmatismAxisDeg', 'OS')
      : getEyeSetting(s, 'astigmatismAxisDeg', 'OD');

  const nextOs = {};
  for (let i = 0; i < UNILATERAL_MAG_KEYS.length; i += 1) {
    const k = UNILATERAL_MAG_KEYS[i];
    const mag = Math.max(getEyeSetting(s, k, 'OD'), getEyeSetting(s, k, 'OS'));
    if (mode === 'both') {
      s[k] = mag;
    } else if (mode === 'OD') {
      s[k] = mag;
      if (mag > 1e-4) nextOs[k] = 0;
    } else {
      s[k] = 0;
      if (mag > 1e-4) nextOs[k] = mag;
    }
  }
  s.astigmatismAxisDeg = sharedAxis;

  if (mode === 'both') {
    s.vodAcuity = worstAcuity;
    s.vosAcuity = worstAcuity;
    delete s.os;
  } else if (mode === 'OD') {
    s.vodAcuity = worstAcuity;
    s.vosAcuity = 1.0;
    if (Object.keys(nextOs).length > 0) s.os = nextOs;
    else delete s.os;
  } else {
    s.vodAcuity = 1.0;
    s.vosAcuity = worstAcuity;
    if (Object.keys(nextOs).length > 0) s.os = nextOs;
    else delete s.os;
  }
  return true;
}

export const SETTING_SPECS = Object.freeze({
  aphakia: Object.freeze({ type: 'number', min: 0, max: 1, step: 1, default: 1 }),
  lensProfile: Object.freeze({ type: 'enum', values: LENS_PROFILES, default: 'aphakic_bifocal' }),
  frameShape: Object.freeze({ type: 'enum', values: FRAME_SHAPES, default: 'auto' }),
  frameColor: Object.freeze({ type: 'enum', values: FRAME_COLORS, default: 'auto' }),
  lensPowerD: Object.freeze({ type: 'number', min: -12.0, max: 18.0, step: 0.25, default: 13.0 }),
  nearAddD: Object.freeze({ type: 'number', min: 0.0, max: 5.0, step: 0.25, default: 4.0 }),
  lensCylD: Object.freeze({ type: 'number', min: 0.0, max: 5.0, step: 0.25, default: 2.0 }),
  lensAxisDeg: Object.freeze({ type: 'number', min: 0, max: 180, step: 1, default: 123 }),
  myopiaD: Object.freeze({ type: 'number', min: 0.0, max: 10.0, step: 0.25, default: 0.0 }),
  presbyopiaD: Object.freeze({ type: 'number', min: 0.0, max: 4.0, step: 0.25, default: 0.0 }),
  astigmatismD: Object.freeze({ type: 'number', min: 0.0, max: 5.0, step: 0.25, default: 2.0 }),
  astigmatismAxisDeg: Object.freeze({ type: 'number', min: 0, max: 180, step: 1, default: 123 }),
  dominantEye: Object.freeze({ type: 'enum', values: ['OD', 'OS'], default: 'OD' }),
  vodAcuity: Object.freeze({ type: 'number', min: 0.05, max: 1.0, step: 0.05, default: 0.70 }),
  vosAcuity: Object.freeze({ type: 'number', min: 0.05, max: 1.0, step: 0.05, default: 0.15 }),
  diplopiaH: Object.freeze({ type: 'number', min: -6.0, max: 6.0, step: 0.1, default: -2.8 }),
  diplopiaV: Object.freeze({ type: 'number', min: -4.0, max: 4.0, step: 0.1, default: 0.3 }),
  mlnScale: Object.freeze({ type: 'number', min: 0, max: 2.0, step: 0.05, default: 1.0 }),
  phosphenes: Object.freeze({ type: 'number', min: 0, max: 2.0, step: 0.05, default: 1.0 }),
  floaters: Object.freeze({ type: 'number', min: 0, max: 2.0, step: 0.05, default: 1.0 }),
  tinnitus: Object.freeze({ type: 'number', min: 0, max: 2.0, step: 0.05, default: 1.0 }),
  glaucoma: Object.freeze({ type: 'number', min: 0, max: 1.0, step: 0.05, default: 0.0 }),
  amd: Object.freeze({ type: 'number', min: 0, max: 1.0, step: 0.05, default: 0.0 }),
  albinism: Object.freeze({ type: 'number', min: 0, max: 1.0, step: 0.05, default: 0.0 }),
  cataract: Object.freeze({ type: 'number', min: 0, max: 1.0, step: 0.05, default: 0.0 }),
  diabeticRetinopathy: Object.freeze({ type: 'number', min: 0, max: 1.0, step: 0.05, default: 0.0 }),
  retinitisPigmentosa: Object.freeze({ type: 'number', min: 0, max: 1.0, step: 0.05, default: 0.0 }),
  cvdType: Object.freeze({ type: 'enum', values: ['none', 'deutan', 'protan', 'tritan', 'achromatopsia'], default: 'none' }),
  cvdSeverity: Object.freeze({ type: 'number', min: 0, max: 1.0, step: 0.05, default: 0.0 }),
});

function sanitizeSettingValue(spec, raw) {
  if (spec.type === 'enum') {
    return spec.values.includes(raw) ? raw : spec.default;
  }
  let num = NaN;
  if (typeof raw === 'number') {
    num = raw;
  } else if (typeof raw === 'string' && raw.trim() !== '') {
    num = Number(raw);
  }
  if (!Number.isFinite(num)) {
    return spec.default;
  }
  return clamp(num, spec.min, spec.max);
}

/**
 * Return a fresh settings object populated with clinical Vuarbit 1994 defaults.
 */
export function createDefaultVisualSettings() {
  const settings = {};
  for (const [key, spec] of Object.entries(SETTING_SPECS)) {
    settings[key] = spec.default;
  }
  return settings;
}

/**
 * Sanitize a partial settings map against SETTING_SPECS:
 * ignores unknown keys, replaces non-finite/invalid values with defaults, and clamps numbers to [min, max].
 */
export function sanitizeVisualSettings(partial) {
  const out = createDefaultVisualSettings();
  if (!partial || typeof partial !== 'object') {
    return out;
  }
  for (const [key, spec] of Object.entries(SETTING_SPECS)) {
    if (Object.hasOwn(partial, key)) {
      out[key] = sanitizeSettingValue(spec, partial[key]);
    }
  }
  if (partial.os && typeof partial.os === 'object') {
    let hasOsOverride = false;
    const cleanOs = {};
    for (let i = 0; i < PER_EYE_KEYS.length; i += 1) {
      const key = PER_EYE_KEYS[i];
      if (!Object.hasOwn(partial.os, key)) continue;
      const val = sanitizeSettingValue(SETTING_SPECS[key], partial.os[key]);
      if (Math.abs(val - out[key]) > 1e-4) {
        cleanOs[key] = val;
        hasOsOverride = true;
      }
    }
    if (hasOsOverride) {
      out.os = cleanOs;
    }
  }
  return out;
}

const EMMETROPIC_BASE = {
  aphakia: 0,
  lensProfile: 'none',
  lensPowerD: 0.0,
  nearAddD: 0.0,
  lensCylD: 0.0,
  lensAxisDeg: 90,
  myopiaD: 0.0,
  presbyopiaD: 0.0,
  astigmatismD: 0.0,
  astigmatismAxisDeg: 90,
  vodAcuity: 1.0,
  vosAcuity: 1.0,
  diplopiaH: 0.0,
  diplopiaV: 0.0,
  mlnScale: 0.0,
  phosphenes: 0.0,
  floaters: 0.0,
  tinnitus: 0.0,
  glaucoma: 0.0,
  amd: 0.0,
  albinism: 0.0,
  cataract: 0.0,
  diabeticRetinopathy: 0.0,
  retinitisPigmentosa: 0.0,
  cvdType: 'none',
  cvdSeverity: 0.0,
};

export const PERSONAS = Object.freeze([
  Object.freeze({
    id: 'vuarbit_frut',
    group: 'vuarbit',
    defaultGlassesOn: true,
    name: 'Frut (Childhood Aphakia)',
    shortName: 'Frut',
    description: 'Childhood bilateral aphakia (+13/+17 D amber executive bifocal), OD-dominant (0.70) with OS amblyopia (0.15) & diplopia, corneal astigmatism & higher-order aberrations (123°/180°), manifest latent nystagmus (MLN), and tinnitus (M to mute).',
    settings: Object.freeze(createDefaultVisualSettings()),
  }),
  Object.freeze({
    id: 'vuarbit_grant',
    group: 'vuarbit',
    defaultGlassesOn: true,
    defaultGlassesSlot: 'distance',
    name: 'Grant (Adult Pseudophakic IOL)',
    shortName: 'Grant',
    description: 'Adult monofocal pseudophakic IOLs (fixed focal plane, residual OD -1.00 / -2.00×123° · OS -1.75 / -1.50×180°, mild night halos), OD 0.70 / OS 0.15 acuity, diplopia, MLN & tinnitus (M to mute). Press Z to cycle Distance / Computer / Off-the-shelf Reading / Off.',
    settings: Object.freeze(sanitizeVisualSettings({
      aphakia: 0,
      lensProfile: 'pseudophakic_iol',
      lensPowerD: -1.0,
      nearAddD: 3.5,
      lensCylD: 2.0,
      lensAxisDeg: 123,
      myopiaD: 1.0,
      presbyopiaD: 0.0,
      astigmatismD: 2.0,
      astigmatismAxisDeg: 123,
    })),
  }),
  Object.freeze({
    id: 'normal',
    group: 'vuarbit',
    defaultGlassesOn: false,
    name: 'Normal Vision',
    shortName: 'Normal Vision',
    description: 'Healthy 20/20 binocular vision with full accommodation and no refractive error or ocular disease.',
    settings: Object.freeze(sanitizeVisualSettings(EMMETROPIC_BASE)),
  }),
  Object.freeze({
    id: 'glaucoma',
    group: 'condition',
    defaultGlassesOn: false,
    name: 'Primary Open-Angle Glaucoma',
    shortName: 'Glaucoma',
    description: 'Arcuate & outer-field blind spots filled in by the brain as soft blur rather than black holes; 100% reaches total blindness.',
    settings: Object.freeze(sanitizeVisualSettings({
      ...EMMETROPIC_BASE,
      vodAcuity: 0.90,
      vosAcuity: 0.85,
      floaters: 0.0,
      glaucoma: 0.55,
    })),
  }),
  Object.freeze({
    id: 'amd',
    group: 'condition',
    defaultGlassesOn: false,
    name: 'Macular Degeneration (Wet AMD)',
    shortName: 'Wet AMD',
    description: 'Retinal-locked Amsler metamorphopsia (wavy straight lines) and central macular scotoma.',
    settings: Object.freeze(sanitizeVisualSettings({
      ...EMMETROPIC_BASE,
      floaters: 0.20,
      amd: 0.65,
    })),
  }),
  Object.freeze({
    id: 'cataracts',
    group: 'condition',
    defaultGlassesOn: false,
    name: 'Nuclear & Cortical Cataracts',
    shortName: 'Cataracts',
    description: 'Nuclear brunescence yellowing, cortical haze, and forward disability glare; 100% is light-perception only.',
    settings: Object.freeze(sanitizeVisualSettings({
      ...EMMETROPIC_BASE,
      vodAcuity: 0.55,
      vosAcuity: 0.50,
      floaters: 0.30,
      cataract: 0.68,
    })),
  }),
  Object.freeze({
    id: 'diabetic_retinopathy',
    group: 'condition',
    defaultGlassesOn: false,
    name: 'Diabetic Retinopathy',
    shortName: 'Diabetic Retinop.',
    description: 'Retinal-locked hemorrhage blotches, patchy exudate blur, and contrast loss; 100% causes dense vitreous hemorrhage.',
    settings: Object.freeze(sanitizeVisualSettings({
      ...EMMETROPIC_BASE,
      vodAcuity: 0.55,
      vosAcuity: 0.50,
      floaters: 0.55,
      diabeticRetinopathy: 0.65,
    })),
  }),
  Object.freeze({
    id: 'retinitis_pigmentosa',
    group: 'condition',
    defaultGlassesOn: false,
    name: 'Retinitis Pigmentosa',
    shortName: 'Retinitis Pigm.',
    description: 'Progressive dark concentric tunnel constriction and low-light shadow collapse (nyctalopia); 100% is total blindness.',
    settings: Object.freeze(sanitizeVisualSettings({
      ...EMMETROPIC_BASE,
      vodAcuity: 0.80,
      vosAcuity: 0.80,
      retinitisPigmentosa: 0.65,
    })),
  }),
  Object.freeze({
    id: 'albinism',
    group: 'condition',
    defaultGlassesOn: true,
    name: 'Albinism',
    shortName: 'Albinism',
    description: 'Underdeveloped fovea (reduced sharpness), congenital astigmatism, bright-light photophobia glare, and continuous horizontal nystagmus (~3.8 Hz). Starts with wrap-around tinted Rx sunglasses; press Z to remove.',
    settings: Object.freeze(sanitizeVisualSettings({
      ...EMMETROPIC_BASE,
      lensProfile: 'sunglasses',
      lensCylD: 2.0,
      lensAxisDeg: 90,
      astigmatismD: 2.0,
      astigmatismAxisDeg: 90,
      vodAcuity: 0.25,
      vosAcuity: 0.25,
      mlnScale: 0.0,
      floaters: 0.0,
      albinism: 0.75,
    })),
  }),
  Object.freeze({
    id: 'deuteranopia',
    group: 'refraction',
    defaultGlassesOn: false,
    name: 'Deuteranopia (Red-Green CVD)',
    shortName: 'Deuteranopia',
    description: 'Red-green color blindness from missing M-cones with normal spatial sharpness.',
    settings: Object.freeze(sanitizeVisualSettings({
      ...EMMETROPIC_BASE,
      cvdType: 'deutan',
      cvdSeverity: 1.0,
    })),
  }),
  Object.freeze({
    id: 'achromatopsia',
    group: 'refraction',
    defaultGlassesOn: true,
    name: 'Achromatopsia (Rod Monochromacy)',
    shortName: 'Achromatopsia',
    description: 'Complete cone absence: monochrome Purkinje rod vision (reds darken), ~20/133 acuity, bright-light photophobia, and mild infantile nystagmus. Starts with tinted sunglasses; press Z to remove.',
    settings: Object.freeze(sanitizeVisualSettings({
      ...EMMETROPIC_BASE,
      lensProfile: 'sunglasses',
      vodAcuity: 0.15,
      vosAcuity: 0.15,
      cvdType: 'achromatopsia',
      cvdSeverity: 1.0,
    })),
  }),
  Object.freeze({
    id: 'myopia',
    group: 'refraction',
    defaultGlassesOn: false,
    name: 'Myopia (Nearsighted)',
    shortName: 'Myopia',
    description: 'Nearsightedness: close objects stay sharp while distant ones blur. Press Z to wear glasses.',
    settings: Object.freeze(sanitizeVisualSettings({
      ...EMMETROPIC_BASE,
      lensProfile: 'single_vision',
      lensPowerD: -4.0,
      myopiaD: 4.0,
    })),
  }),
  Object.freeze({
    id: 'astigmatism',
    group: 'refraction',
    defaultGlassesOn: false,
    name: 'Astigmatism',
    shortName: 'Astigmatism',
    description: 'Directional blur & light streaks along one axis. Press Z for toric glasses (detune axis in Optics Details).',
    settings: Object.freeze(sanitizeVisualSettings({
      ...EMMETROPIC_BASE,
      lensProfile: 'single_vision',
      lensPowerD: 0.0,
      lensCylD: 2.75,
      lensAxisDeg: 135,
      astigmatismD: 2.75,
      astigmatismAxisDeg: 135,
    })),
  }),
  Object.freeze({
    id: 'presbyopia',
    group: 'refraction',
    defaultGlassesOn: false,
    name: 'Presbyopia (Near Loss)',
    shortName: 'Presbyopia',
    description: 'Age-related near focus loss: distance stays sharp while close print blurs. Press Z for progressive glasses.',
    settings: Object.freeze(sanitizeVisualSettings({
      ...EMMETROPIC_BASE,
      lensProfile: 'progressive',
      lensPowerD: 0.0,
      nearAddD: 2.5,
      presbyopiaD: 3.0,
    })),
  }),
  Object.freeze({
    id: 'low_vision',
    group: 'refraction',
    defaultGlassesOn: false,
    name: 'Low Vision (20/200)',
    shortName: 'Low Vision 20/200',
    description: 'Severe reduced visual acuity at the 20/200 (0.10) clinical threshold with full visual field and normal color perception.',
    settings: Object.freeze(sanitizeVisualSettings({
      ...EMMETROPIC_BASE,
      vodAcuity: 0.10,
      vosAcuity: 0.10,
    })),
  }),
]);

/**
 * Look up a clinical persona by id.
 */
export function getPersonaById(id) {
  return PERSONAS.find((persona) => persona.id === id);
}

/**
 * Sanitize user-provided or URL-shared custom profile label (plain text only, <=20 chars).
 */
export function sanitizeCustomName(raw) {
  if (typeof raw !== 'string') return 'Custom';
  const cleaned = raw
    .replace(/\s+/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 20);
  return cleaned || 'Custom';
}

function isValidGlassesSlot(val) {
  return typeof val === 'string' && (val === 'off' || IOL_GLASSES_SLOTS.includes(val));
}

function settingsEqual(a, b) {
  for (const [key, spec] of Object.entries(SETTING_SPECS)) {
    const va = a[key];
    const vb = b[key];
    if (spec.type === 'number') {
      if (Math.abs((va ?? spec.default) - (vb ?? spec.default)) > 1e-4) return false;
    } else if (va !== vb) {
      return false;
    }
  }
  for (let i = 0; i < PER_EYE_KEYS.length; i += 1) {
    const key = PER_EYE_KEYS[i];
    if (Math.abs(getEyeSetting(a, key, 'OS') - getEyeSetting(b, key, 'OS')) > 1e-4) {
      return false;
    }
  }
  return true;
}

/**
 * True when state.personaId names a built-in preset whose settings still match state.settings.
 */
export function isMatchingPersona(state) {
  if (!state || !state.settings || !state.personaId) return false;
  const preset = getPersonaById(state.personaId);
  if (!preset) return false;
  return settingsEqual(sanitizeVisualSettings(state.settings), preset.settings);
}

/**
 * Encode active preset or custom visual settings + scene/lighting into a compact shareable URL query string.
 * Built-in presets emit `?preset=<id>` plus only non-default scene/lighting/glasses overrides;
 * custom configs emit compact diff-only parameter overrides relative to Normal Vision.
 */
export function encodeCustomProfileParams(settings, opts = {}) {
  const clean = sanitizeVisualSettings(settings);
  const params = new URLSearchParams();
  const preset =
    typeof opts.personaId === 'string' && opts.personaId !== 'custom'
      ? getPersonaById(opts.personaId)
      : null;
  const matchesPreset = Boolean(preset && settingsEqual(clean, preset.settings));

  if (matchesPreset) {
    params.set('preset', preset.id);
  } else {
    const name = sanitizeCustomName(opts.name);
    if (name !== 'Custom') {
      params.set('name', name);
    }
  }

  if (typeof opts.sceneId === 'string' && getSceneById(opts.sceneId) && opts.sceneId !== 'classroom') {
    params.set('scene', opts.sceneId);
  }
  if (
    !getSceneById(opts.sceneId)?.fixedTimeOfDay &&
    typeof opts.timeOfDay === 'string' &&
    Object.hasOwn(TIME_OF_DAY_PRESETS, opts.timeOfDay) &&
    opts.timeOfDay !== 'sunny'
  ) {
    params.set('tod', opts.timeOfDay);
  }
  if (opts.lightsOn === false) {
    params.set('lights', '0');
  }

  if (matchesPreset) {
    if (clean.lensProfile === 'pseudophakic_iol') {
      const defOn = typeof preset.defaultGlassesOn === 'boolean' ? preset.defaultGlassesOn : true;
      const defSlot = preset.defaultGlassesSlot || (defOn ? 'distance' : 'off');
      const effSlot =
        opts.glassesOn === false
          ? 'off'
          : isValidGlassesSlot(opts.glassesSlot)
            ? opts.glassesSlot
            : defSlot;
      if (effSlot !== defSlot) {
        params.set('slot', effSlot);
      }
    } else if (clean.lensProfile !== 'none' && typeof opts.glassesOn === 'boolean') {
      const defOn = typeof preset.defaultGlassesOn === 'boolean' ? preset.defaultGlassesOn : true;
      if (opts.glassesOn !== defOn) {
        params.set('glasses', opts.glassesOn ? '1' : '0');
      }
    }
    return params.toString();
  }

  let wroteSetting = false;
  for (const [key, spec] of Object.entries(SETTING_SPECS)) {
    const val = clean[key];
    const base = Object.hasOwn(EMMETROPIC_BASE, key) ? EMMETROPIC_BASE[key] : spec.default;
    if (spec.type === 'number') {
      if (Math.abs(val - base) > 1e-4) {
        params.set(key, String(Number(val.toFixed(2))));
        wroteSetting = true;
      }
    } else if (val !== base) {
      params.set(key, String(val));
      wroteSetting = true;
    }
  }
  if (clean.os) {
    for (let i = 0; i < PER_EYE_KEYS.length; i += 1) {
      const key = PER_EYE_KEYS[i];
      if (Object.hasOwn(clean.os, key)) {
        params.set(`os_${key}`, String(Number(clean.os[key].toFixed(2))));
        wroteSetting = true;
      }
    }
  }
  if (!wroteSetting) {
    params.set('lensProfile', clean.lensProfile);
  }
  if (clean.lensProfile !== 'none' && typeof opts.glassesOn === 'boolean') {
    params.set('glasses', opts.glassesOn ? '1' : '0');
  }
  if (
    clean.lensProfile === 'pseudophakic_iol' &&
    opts.glassesOn !== false &&
    typeof opts.glassesSlot === 'string' &&
    IOL_GLASSES_SLOTS.includes(opts.glassesSlot) &&
    opts.glassesSlot !== 'distance'
  ) {
    params.set('slot', opts.glassesSlot);
  }
  return params.toString();
}

/**
 * Parse and strictly sanitize a preset or custom profile from URL query parameters (?preset=... or ?myopiaD=4&...).
 * Returns null if neither an allow-listed preset nor any allow-listed visual setting parameter is present.
 */
export function decodeCustomProfileParams(searchOrParams) {
  if (!searchOrParams) return null;
  const params =
    searchOrParams instanceof URLSearchParams
      ? searchOrParams
      : new URLSearchParams(String(searchOrParams));
  const rawPreset = params.get('preset');
  const preset = rawPreset ? getPersonaById(rawPreset) : null;
  const rawPartial = preset ? { ...preset.settings } : { ...EMMETROPIC_BASE };
  let foundSetting = false;
  for (const key of Object.keys(SETTING_SPECS)) {
    if (params.has(key)) {
      rawPartial[key] = params.get(key);
      foundSetting = true;
    }
  }
  let rawOs = null;
  for (let i = 0; i < PER_EYE_KEYS.length; i += 1) {
    const key = PER_EYE_KEYS[i];
    const paramKey = `os_${key}`;
    if (params.has(paramKey)) {
      if (!rawOs) rawOs = {};
      rawOs[key] = params.get(paramKey);
      foundSetting = true;
    }
  }
  if (rawOs) {
    rawPartial.os = rawOs;
  }
  if (!preset && !foundSetting) return null;
  const settings = sanitizeVisualSettings(rawPartial);
  const personaId = preset && !foundSetting ? preset.id : 'custom';
  const name = sanitizeCustomName(params.get('name'));
  const rawScene = params.get('scene');
  const sceneId = rawScene && getSceneById(rawScene) ? rawScene : null;
  const rawTod = params.get('tod');
  const timeOfDay = rawTod && Object.hasOwn(TIME_OF_DAY_PRESETS, rawTod) ? rawTod : null;
  const rawLights = params.get('lights');
  const lightsOn =
    rawLights === '0' || rawLights === 'false'
      ? false
      : rawLights === '1' || rawLights === 'true'
        ? true
        : null;
  const rawSlot = params.get('slot');
  const validSlot = isValidGlassesSlot(rawSlot) ? rawSlot : null;
  const rawGlasses = params.get('glasses');
  const defaultGlassesOn =
    settings.lensProfile === 'none'
      ? false
      : preset && typeof preset.defaultGlassesOn === 'boolean'
        ? preset.defaultGlassesOn
        : true;
  let glassesOn;
  if (settings.lensProfile === 'none') {
    glassesOn = false;
  } else if (settings.lensProfile === 'pseudophakic_iol' && validSlot) {
    glassesOn = validSlot !== 'off';
  } else if (rawGlasses === '0' || rawGlasses === 'false') {
    glassesOn = false;
  } else if (rawGlasses === '1' || rawGlasses === 'true') {
    glassesOn = true;
  } else {
    glassesOn = defaultGlassesOn;
  }
  const glassesSlot =
    settings.lensProfile === 'pseudophakic_iol'
      ? validSlot || (glassesOn ? preset?.defaultGlassesSlot || 'distance' : 'off')
      : glassesOn
        ? 'distance'
        : 'off';
  return { personaId, name, settings, sceneId, glassesOn, glassesSlot, timeOfDay, lightsOn };
}

/**
 * Apply a saved or URL-shared custom profile to simulation state.
 */
export function applyCustomProfile(state, profile) {
  if (!state || !profile || typeof profile !== 'object' || !profile.settings) {
    return false;
  }
  state.settings = sanitizeVisualSettings(profile.settings);
  state.personaId = 'custom';
  state.previewEye = null;
  state.compareNormal = false;
  state.fatigue = 0.08;
  const suppression = hasSuppressionMechanics(state.settings);
  state.focusing = suppression;
  state.focusStrength = suppression ? 1 : 0;
  state.eyesClosed = false;
  state.eyelidClose = 0;
  state.glassesSlide = 0;
  state.glassesPinned = false;
  state.glassesSlidingDown = false;
  state.glassesHand = 0;
  state.glassesBounce = 0;
  state.squinting = false;
  state.squint = 0;
  state.glassesOn =
    state.settings.lensProfile === 'none'
      ? false
      : typeof profile.glassesOn === 'boolean'
        ? profile.glassesOn
        : true;
  if (state.settings.lensProfile === 'pseudophakic_iol' && isValidGlassesSlot(profile.glassesSlot)) {
    state.glassesSlot = state.glassesOn ? (profile.glassesSlot === 'off' ? 'distance' : profile.glassesSlot) : 'off';
  } else {
    state.glassesSlot = state.glassesOn ? 'distance' : 'off';
  }
  return true;
}

/**
 * Whether cortical focus suppression & asthenopia fatigue reserve apply to these settings.
 */
export function hasSuppressionMechanics(settings) {
  const s = settings || createDefaultVisualSettings();
  return (
    (s.aphakia || 0) > 0.5 ||
    (s.mlnScale || 0) > 0.005 ||
    computePhotophobiaDrive(s) > 0.005 ||
    Math.abs(s.diplopiaH || 0) >= 0.01 ||
    Math.abs(s.diplopiaV || 0) >= 0.01
  );
}

/**
 * Apply a named clinical persona to simulation state. Returns true if applied, false if id unknown.
 */
export function applyPersona(state, personaId) {
  const persona = getPersonaById(personaId);
  if (!state || !persona) {
    return false;
  }
  state.settings = sanitizeVisualSettings(persona.settings);
  state.personaId = persona.id;
  state.previewEye = null;
  state.compareNormal = false;
  state.fatigue = 0.08;
  const suppression = hasSuppressionMechanics(state.settings);
  state.focusing = suppression;
  state.focusStrength = suppression ? 1 : 0;
  state.eyesClosed = false;
  state.eyelidClose = 0;
  state.glassesSlide = 0;
  state.glassesPinned = false;
  state.glassesSlidingDown = false;
  state.glassesHand = 0;
  state.glassesBounce = 0;
  state.squinting = false;
  state.squint = 0;
  state.glassesOn =
    typeof persona.defaultGlassesOn === 'boolean'
      ? persona.defaultGlassesOn
      : persona.settings.lensProfile !== 'none';
  state.glassesSlot =
    persona.defaultGlassesSlot || (state.glassesOn ? 'distance' : 'off');
  return true;
}

/**
 * Validate and apply one setting key/value to simulation state, marking personaId as 'custom'.
 * Optional eyeScope ('both' | 'OD' | 'OS') enables independent per-eye editing for PER_EYE_KEYS.
 * Returns the validated value, or undefined if key is not in SETTING_SPECS.
 */
export function updateVisualSetting(state, key, value, eyeScope = 'both') {
  if (!state || typeof key !== 'string' || !Object.hasOwn(SETTING_SPECS, key)) {
    return undefined;
  }
  if (!state.settings || typeof state.settings !== 'object') {
    state.settings = createDefaultVisualSettings();
  }
  const validated = sanitizeSettingValue(SETTING_SPECS[key], value);
  const scope = eyeScope === 'OD' || eyeScope === 'OS' ? eyeScope : 'both';
  if (PER_EYE_KEY_SET.has(key) && scope !== 'both') {
    const prevOd = Number.isFinite(state.settings[key]) ? state.settings[key] : SETTING_SPECS[key].default;
    const prevOs = getEyeSetting(state.settings, key, 'OS');
    if (scope === 'OD') {
      state.settings[key] = validated;
      if (Math.abs(validated - prevOs) > 1e-4) {
        if (!state.settings.os || typeof state.settings.os !== 'object') state.settings.os = {};
        state.settings.os[key] = prevOs;
      } else if (state.settings.os && Object.hasOwn(state.settings.os, key)) {
        delete state.settings.os[key];
      }
    } else {
      if (Math.abs(validated - prevOd) > 1e-4) {
        if (!state.settings.os || typeof state.settings.os !== 'object') state.settings.os = {};
        state.settings.os[key] = validated;
      } else if (state.settings.os && Object.hasOwn(state.settings.os, key)) {
        delete state.settings.os[key];
      }
    }
    if (state.settings.os && Object.keys(state.settings.os).length === 0) {
      delete state.settings.os;
    }
  } else {
    state.settings[key] = validated;
    if (PER_EYE_KEY_SET.has(key) && state.settings.os && Object.hasOwn(state.settings.os, key)) {
      delete state.settings.os[key];
      if (Object.keys(state.settings.os).length === 0) {
        delete state.settings.os;
      }
    }
  }
  state.personaId = 'custom';
  if (key === 'lensProfile') {
    state.glassesOn = validated !== 'none';
    state.glassesSlot = validated === 'none' ? 'off' : 'distance';
    if ((validated === 'bifocal' || validated === 'progressive') && (state.settings.nearAddD || 0) < 0.5) {
      state.settings.nearAddD = 2.5;
    } else if (validated === 'pseudophakic_iol') {
      state.settings.aphakia = 0;
      if ((state.settings.lensPowerD || 0) > 6) {
        state.settings.lensPowerD = -1.0;
        if ((state.settings.myopiaD || 0) < 0.05) state.settings.myopiaD = 1.0;
      }
      if ((state.settings.nearAddD || 0) < 0.5) state.settings.nearAddD = 3.5;
    } else if (validated === 'aphakic_bifocal') {
      if ((state.settings.lensPowerD || 0) < 6) state.settings.lensPowerD = 13.0;
      if ((state.settings.nearAddD || 0) < 0.5) state.settings.nearAddD = 4.0;
    } else if (validated === 'sunglasses') {
      if ((state.settings.lensPowerD || 0) > 6) state.settings.lensPowerD = 0.0;
      state.settings.nearAddD = 0.0;
    }
  } else if (key === 'dominantEye' && state.holding && state.heldOffset) {
    const absX = Math.abs(state.heldOffset.x || 0);
    state.heldOffset.x = validated === 'OS' ? -absX : absX;
  } else if (key === 'cvdType') {
    if (validated === 'none') {
      state.settings.cvdSeverity = 0.0;
    } else if ((state.settings.cvdSeverity || 0) < 0.05) {
      state.settings.cvdSeverity = 1.0;
    }
  }
  return validated;
}

const ACUITY_SIGMA_FROM_RADIUS = 0.40; // Exact 2D truncated exp(-2.2 r^2) sigma/R matching sampleOD Vogel disk
const ACUITY_TRUNC_SIGMA = 3.06; // Effective sigma in steps of 15-tap exp(-0.5*(i/3.3)^2) Gaussian kernel
const ACUITY_MAX_BASE_H = 540; // Caps 20/400 blur step <= 1.09 texels (0% Nyquist ripple through 4K & VR)
export const ACUITY_RT_MIN_BLUR = 0.0028; // Engage separable perceptual acuity pass below ~0.27 acuity (0 extra passes for >= 0.30)

/**
 * Convert Snellen decimal acuity [0.05, 1.0] into MAR-calibrated UV blur radius [0, 0.034].
 * Physical Gaussian quadrature against 20/20 baseline (sigma_arcmin = 1.28 * sqrt(1/a^2 - 1),
 * mapped to 62 deg VFOV via R_UV = sigma_UV / 0.40):
 * 1.00 (20/20) -> 0.0, 0.70 (20/29) -> ~0.00079, 0.25 (20/80) -> ~0.00300,
 * 0.15 (20/133) -> ~0.00511, 0.10 (20/200) -> ~0.00771, 0.05 (20/400) -> ~0.01548.
 */
export function computeAcuityBlurUV(acuityDecimal) {
  const a = clamp(Number.isFinite(acuityDecimal) ? acuityDecimal : 1.0, 0.05, 1.0);
  const marQuad = Math.sqrt(Math.max(0, 1.0 / (a * a) - 1.0));
  return clamp(0.000775 * marQuad, 0, 0.034);
}

/**
 * Compute Nyquist-safe target dimensions and separable Gaussian step for the perceptual acuity pass.
 */
export function computeAcuityPassParams(srcW, srcH, blurRadiusUV, fovScale = 1.0) {
  const w = Math.max(1, Math.floor(Number.isFinite(srcW) ? srcW : 1));
  const h = Math.max(1, Math.floor(Number.isFinite(srcH) ? srcH : 1));
  const fov = Math.max(0.5, Number.isFinite(fovScale) ? fovScale : 1.0);
  const maxH = Math.round(ACUITY_MAX_BASE_H * Math.max(1.0, fov));
  const acH = Math.max(1, Math.min(h, maxH));
  const acW = Math.max(1, Math.min(w, Math.round((acH * w) / h)));
  const eyeAspect = Math.max(0.5, w / h);
  const radius = Number.isFinite(blurRadiusUV) ? Math.max(0, blurRadiusUV) : 0;
  const sigmaUV = (radius * ACUITY_SIGMA_FROM_RADIUS) / fov;
  const ratio = h / acH;
  const sBase = ratio > 1.05 ? 0.46 / acH : 0.0;
  const active = radius >= ACUITY_RT_MIN_BLUR && sigmaUV >= sBase * 1.15;
  const sPass = active ? Math.sqrt(Math.max(0, sigmaUV * sigmaUV - sBase * sBase)) : 0.0;
  const stepUV = sPass / ACUITY_TRUNC_SIGMA;
  return {
    active,
    acW,
    acH,
    eyeAspect,
    stepUV,
    downTexelX: ratio > 1.05 ? 0.25 / acW : 0.0,
    downTexelY: ratio > 1.05 ? 0.25 / acH : 0.0,
  };
}

/**
 * Format Snellen decimal acuity alongside 20/xx equivalent (e.g. "0.70 (20/29)").
 */
export function formatSnellenAcuity(acuityDecimal) {
  const a = clamp(Number.isFinite(acuityDecimal) ? acuityDecimal : 1.0, 0.05, 1.0);
  const denom = Math.round(20 / a);
  return `${a.toFixed(2)} (20/${denom})`;
}
