import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PERSONAS,
  SCENES,
  SETTING_SPECS,
  TIME_OF_DAY_PRESETS,
  FRAME_SHAPES,
  FRAME_COLORS,
  IOL_GLASSES_SLOTS,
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
  createSimState,
  detectTouchDevice,
  detectQuestBrowser,
  shouldPauseQuestFlatRender,
  computeVrClipFade,
  computeAutoDprCap,
  computeXrProjectionParams,
  computeXrEyeSuppression,
  applyStickDeadzone,
  stepSnapTurn,
  filterPointerLockDelta,
  applyLookDelta,
  computeOcclusionFromDistance,
  computeDiplopiaOffsetDeg,
  computeMlnAngleDeg,
  computeMlnFreqScale,
  computeEffectiveLensPower,
  computeHeldRestOffset,
  computeVrHeldRestOffset,
  computeMaxYaw,
  computeDecompensation,
  updateHeldRotation,
  toggleCompareNormal,
  toggleGlasses,
  updateSimState,
} from '../src/state.js';
import { computeTinnitusGain } from '../src/audio.js';
import { VR_HELP_BUTTONS, VR_LANG_BUTTONS, VR_PANEL_BUTTONS, hitTestVrPanelUv } from '../src/xr_panel.js';
import {
  AMSLER_SPEC,
  ETDRS_ROWS,
  EXAM_VIEW_DISTANCE_M,
  ISHIHARA_PLATES,
  JAEGER_COPY,
  JAEGER_ROWS,
  MACHADO_CVD_MATRICES,
  PELLI_ROBSON_TRIPLETS,
  SLOAN_GLYPHS,
  applyMachadoCvd,
  computeAmslerAngularDeg,
  computeJaegerHeightM,
  computeOptotypeHeightM,
  computePelliRobsonInkByte,
  computeWeberContrast,
  getJaegerCopy,
  rgbDistance,
} from '../src/scene/exam_calibration.js';
import {
  CAR_CRUISE_SPEED_MPS,
  CAR_FAR_CLIP,
  FRIULI_ROUTE_SIGNS,
  ONCOMING_CLOSING_SPEED_MPS,
  ONCOMING_MIN_GAP_M,
  ONCOMING_SPAWN_Z,
  ROAD_LOOP_LEN_M,
  ROAD_Z_MIN,
  ROAD_Z_MAX,
  computeLeadCarZ,
  computeRoadHeadingRad,
  computeRoadLighting,
  computeRoadRelativeOffset,
  computeSteeringWheelAngle,
  createOncomingTrafficState,
  roadGlobalCurvatureX,
  stepOncomingTraffic,
  wrapLoopZ,
} from '../src/scene/car_math.js';
import {
  LANGUAGES,
  LANGUAGE_OPTIONS,
  TRANSLATIONS,
  detectDefaultLanguage,
  normalizeLanguage,
  t,
} from '../src/i18n.js';
import {
  COMIC_ART_PATHS,
  COMIC_CHARACTER_NAME,
  COMIC_ISSUE_TITLE,
  COMIC_PAGE_HEIGHT_M,
  COMIC_PAGE_OVERLAYS,
  COMIC_PAGE_WIDTH_M,
  COMIC_REQUIRED_I18N_KEYS,
  COMIC_SPREAD_WIDTH_M,
  COMIC_STATE_BACK,
  COMIC_STATE_FRONT,
  COMIC_STATE_SPREAD_1,
  COMIC_STATE_SPREAD_2,
  clampComicState,
  computeComicCabinShade,
  getComicFlipDirection,
  isComicOpen,
  stepComicPage,
} from '../src/scene/comic_data.js';
import {
  BUS_DWELL_SEC,
  BUS_HALF_LEN_M,
  BUS_STOP_Z,
  CROSSWALK_Z_MAX,
  CROSSWALK_Z_MIN,
  CURB_HEIGHT_M,
  DOWNTOWN_FAR_CLIP,
  FAR_STOP_LINE_Z,
  NEAR_STOP_LINE_Z,
  ROAD_EAST_CURB_X,
  ROAD_WEST_CURB_X,
  SIGNAL_CYCLE_SEC,
  DOWNTOWN_BUS_ROUTES,
  computeDowntownLighting,
  computeTrafficSignalState,
  createBusState,
  getDowntownGroundY,
  isOnCrosswalk,
  stepBusKinematics,
  stepPedestrian,
  stepTrafficCar,
} from '../src/scene/downtown_math.js';
import {
  COMPUTER_FAR_CLIP,
  CRT_EYE_DISTANCE_M,
  CRT_MODES,
  MOOD2_MAP,
  castMood2Ray,
  computeComputerLighting,
  createCrtScreenController,
  evaluateMood2Camera,
  getCrtClickDirection,
  stepCrtMode,
} from '../src/scene/computer_crt.js';

function assertFiniteNumber(value, label) {
  assert.equal(typeof value, 'number', `${label} must be a number`);
  assert.ok(Number.isFinite(value), `${label} must be finite (got ${value})`);
}

// 1. Validate public/data/nystagmus_waveform.json
const waveformUrl = new URL('../public/data/nystagmus_waveform.json', import.meta.url);
const waveformRaw = fs.readFileSync(waveformUrl, 'utf8');

const forbiddenPatterns = [
  new RegExp('tom' + 'aso', 'i'),
  new RegExp('\\btom' + 'as\\b', 'i'),
  new RegExp('\\bmo' + 'ok\\b', 'i'),
  new RegExp('\\bu' + 'wv\\b', 'i'),
  new RegExp('/mnt' + '/c', 'i'),
  new RegExp('\\.mp' + '4', 'i'),
  new RegExp('/ho' + 'me/', 'i'),
  /C:\\(?:Users|Documents|Program\s+Files|Windows|Desktop)/i,
];
for (const pat of forbiddenPatterns) {
  assert.equal(pat.test(waveformRaw), false, `Waveform JSON matched forbidden pattern ${pat}`);
}

const wf = JSON.parse(waveformRaw);
assertFiniteNumber(wf.source_fps, 'source_fps');
assert.ok(wf.source_fps > 0, 'source_fps must be > 0');
assertFiniteNumber(wf.duration_s, 'duration_s');
assert.ok(wf.duration_s > 0, 'duration_s must be > 0');
assertFiniteNumber(wf.exotropia_estimate_deg, 'exotropia_estimate_deg');

assert.equal(wf.calibration?.method, 'inner_canthus_normalized', 'calibration.method mismatch');
assertFiniteNumber(wf.calibration?.eye_radius_mm, 'calibration.eye_radius_mm');
assert.ok(wf.calibration.eye_radius_mm > 0, 'eye_radius_mm must be > 0');

for (const phaseName of ['binocular', 'mln_occluded']) {
  const phase = wf.phases?.[phaseName];
  assert.ok(phase && typeof phase === 'object', `missing phase ${phaseName}`);
  assertFiniteNumber(phase.frame_count, `phases.${phaseName}.frame_count`);
  assert.ok(phase.frame_count > 0, `phases.${phaseName}.frame_count must be > 0`);
  assertFiniteNumber(phase.dominant_freq_hz, `phases.${phaseName}.dominant_freq_hz`);
  assertFiniteNumber(phase.peak_to_peak_deg, `phases.${phaseName}.peak_to_peak_deg`);
  assertFiniteNumber(phase.slow_phase_velocity_deg_s, `phases.${phaseName}.slow_phase_velocity_deg_s`);
}
assert.ok(
  wf.phases.mln_occluded.occluded_eye === 'OD' || wf.phases.mln_occluded.occluded_eye === 'OS',
  'mln_occluded.occluded_eye must be OD or OS'
);

assertFiniteNumber(wf.waveform?.sample_rate_hz, 'waveform.sample_rate_hz');
assertFiniteNumber(wf.waveform?.cycle_freq_hz, 'waveform.cycle_freq_hz');
assertFiniteNumber(wf.waveform?.amplitude_deg, 'waveform.amplitude_deg');
assert.ok(Array.isArray(wf.waveform?.samples_x_deg) && wf.waveform.samples_x_deg.length > 0, 'samples_x_deg must be non-empty');
assert.ok(Array.isArray(wf.waveform?.samples_y_deg) && wf.waveform.samples_y_deg.length > 0, 'samples_y_deg must be non-empty');
assert.equal(wf.waveform.samples_x_deg.length, wf.waveform.samples_y_deg.length, 'samples_x_deg and samples_y_deg length mismatch');

for (let i = 0; i < wf.waveform.samples_x_deg.length; i++) {
  assertFiniteNumber(wf.waveform.samples_x_deg[i], `samples_x_deg[${i}]`);
  assertFiniteNumber(wf.waveform.samples_y_deg[i], `samples_y_deg[${i}]`);
}

// 2. Validate src/state.js: computeOcclusionFromDistance (gradual ramp from 16.5 cm down to 6 cm)
assert.equal(computeOcclusionFromDistance(0.25), 0);
assert.equal(computeOcclusionFromDistance(0.165), 0);
assert.equal(computeOcclusionFromDistance(0.5), 0);
assert.equal(computeOcclusionFromDistance(3.8), 0);
assert.equal(computeOcclusionFromDistance(Infinity), 0);
assert.equal(computeOcclusionFromDistance(NaN), 0);

assert.equal(computeOcclusionFromDistance(0.06), 1);
assert.equal(computeOcclusionFromDistance(0.04), 1);
assert.equal(computeOcclusionFromDistance(0.0), 1);

const occFar = computeOcclusionFromDistance(0.145);
const occMid = computeOcclusionFromDistance(0.1125);
const occNear = computeOcclusionFromDistance(0.08);
assert.ok(occFar > 0 && occFar < occMid && occMid < occNear && occNear < 1, 'occlusion ramp must be strictly monotonic in (0.06, 0.165)');
assert.ok(Math.abs(occMid - 0.5) < 1e-6, `midpoint occlusion expected 0.5, got ${occMid}`);

// 3. Validate src/state.js: computeDiplopiaOffsetDeg (-2.8 deg L / +0.3 deg U -> 1.8cm L / 0.2cm U @ 0.375m seated triangle)
const metricFromDeg = (deg, distM) => Math.tan((Math.abs(deg) * Math.PI) / 180) * distM;
const dipTriangle = computeDiplopiaOffsetDeg(0.375);
const dipNear = computeDiplopiaOffsetDeg(0.10);
const dipFar = computeDiplopiaOffsetDeg(3.75);

assert.ok(dipTriangle.dxDeg < 0 && dipTriangle.dyDeg > 0, 'OS ghost must shift left (dx<0) and up (dy>0)');
assert.ok(Math.abs(metricFromDeg(dipTriangle.dxDeg, 0.375) - 0.0183) < 2e-4, '0.375m seated triangle horizontal offset expected ~1.8cm');
assert.ok(Math.abs(metricFromDeg(dipTriangle.dyDeg, 0.375) - 0.002) < 2e-4, '0.375m seated triangle vertical offset expected ~0.2cm');
assert.equal(dipNear.dxDeg, dipTriangle.dxDeg, 'angular horizontal diplopia must stay constant across depths');
assert.equal(dipFar.dyDeg, dipTriangle.dyDeg, 'angular vertical diplopia must stay constant across depths');

// Verify GLSL diplopia constants stay in sync with state.js
const fragSrc = fs.readFileSync(new URL('../src/shaders/vision.frag.glsl', import.meta.url), 'utf8');
for (const c of ['-2.8', '0.3']) {
  assert.ok(fragSrc.includes(c), `vision.frag.glsl missing diplopia constant ${c}`);
}

// 4. Validate src/state.js: computeMlnAngleDeg (calibrated 2.5/1.125 Hz MLN decelerating slow phase + Alexander's law)
const dummyWave = { dxDeg: 1.2, dyDeg: -0.4, vxDegS: 10 };
const mlnRelaxStart = computeMlnAngleDeg(dummyWave, 0.01 / 2.5, 2.5, 0.0, 1.0, 0.0, 0.0, 1, 0.0);
const mlnRelaxMid = computeMlnAngleDeg(dummyWave, 0.42 / 2.5, 2.5, 0.0, 1.0, 0.0, 0.0, 1, 0.0);
const mlnRelaxLate = computeMlnAngleDeg(dummyWave, 0.80 / 2.5, 2.5, 0.0, 1.0, 0.0, 0.0, 1, 0.0);
assert.ok(
  Math.abs(mlnRelaxStart.velDegS) > Math.abs(mlnRelaxMid.velDegS) &&
    Math.abs(mlnRelaxMid.velDegS) > Math.abs(mlnRelaxLate.velDegS),
  'MLN slow-phase drift velocity must decelerate across beat'
);
assert.ok(mlnRelaxStart.dxDeg > 0 && mlnRelaxLate.dxDeg < 0, 'right-beating MLN slow phase drifts from + to - before rightward snap');

// Beat direction reverses when OS fixates (beatDir = -1)
const mlnLeftBeat = computeMlnAngleDeg(dummyWave, 0.01 / 2.5, 2.5, 0.0, 1.0, 0.0, 0.0, -1, 0.0);
assert.ok(Math.abs(mlnLeftBeat.dxDeg + mlnRelaxStart.dxDeg) < 1e-6, 'beatDir=-1 must mirror horizontal MLN direction');

// Occluded mechanical MLN ramps to full +/-2.5 deg horizontal sweep
const mlnOcclStart = computeMlnAngleDeg(dummyWave, 0.0, 2.5, 1.0, 1.0, 0.0, 0.0, 1, 0.0);
const mlnOcclEnd = computeMlnAngleDeg(dummyWave, 0.839 / 2.5, 2.5, 1.0, 1.0, 0.0, 0.0, 1, 0.0);
assert.ok(Math.abs(mlnOcclStart.dxDeg - 2.5) < 0.05, `occluded right-beating MLN starts at +2.5 deg, got ${mlnOcclStart.dxDeg}`);
assert.ok(mlnOcclEnd.dxDeg < -2.4, `occluded right-beating MLN drifts to -2.5 deg, got ${mlnOcclEnd.dxDeg}`);
assert.ok(Math.abs(mlnOcclStart.dyDeg) < 0.1, 'occluded mechanical MLN must be primarily horizontal');

// Focused stillness narrows amplitude vs relaxed; panning left/up/down expands amplitude back toward relaxed
const mlnFocusedStill = computeMlnAngleDeg({ dxDeg: 0, dyDeg: 0, vxDegS: 0 }, 0.0, 2.5, 0.0, 1.0, 0.0, 1.0, 1, 0.0);
const mlnFocusedPanOther = computeMlnAngleDeg({ dxDeg: 0, dyDeg: 0, vxDegS: 0 }, 0.0, 2.5, 0.0, 1.0, 0.8, 1.0, 1, 0.0);
const mlnRelaxZero = computeMlnAngleDeg({ dxDeg: 0, dyDeg: 0, vxDegS: 0 }, 0.0, 2.5, 0.0, 1.0, 0.0, 0.0, 1, 0.0);
assert.ok(
  Math.abs(mlnFocusedStill.dxDeg) < Math.abs(mlnRelaxZero.dxDeg) * 0.45,
  'calm Focus must tightly narrow MLN amplitude'
);
assert.ok(
  Math.abs(mlnFocusedPanOther.dxDeg) > Math.abs(mlnFocusedStill.dxDeg) * 2.5,
  'panning while focused must expand amplitude back toward relaxed'
);

// MLN frequency: 0.45x (~1.125 Hz mean) when calmly focused with irregular per-beat variation; 1.0x (2.5 Hz) when relaxed/occluded/fatigued/fast-pan
assert.ok(Math.abs(computeMlnFreqScale(1.0, 0.1, 0.0, 0.0) - 0.45) < 1e-6, 'calm Focus mean must scale MLN freq to 0.45x (~1.125 Hz)');
const fBeat0 = computeMlnFreqScale(1.0, 0.1, 0.0, 0.0, 0);
const fBeat1 = computeMlnFreqScale(1.0, 0.1, 0.0, 0.0, 1);
const fBeat2 = computeMlnFreqScale(1.0, 0.1, 0.0, 0.0, 2);
assert.ok(fBeat0 !== fBeat1 || fBeat1 !== fBeat2, 'calm Focus beat-to-beat frequency must vary irregularly (non-metronomic)');
assert.equal(computeMlnFreqScale(0.0, 0.1, 0.0, 0.0, 3), 1.0, 'relaxed MLN frequency must stay strictly regular 1.0x (2.5 Hz)');
assert.equal(computeMlnFreqScale(1.0, 0.96, 0.0, 0.0), 1.0, 'fatigued MLN frequency must stay 1.0x');
assert.equal(computeMlnFreqScale(1.0, 0.1, 1.0, 0.0), 1.0, 'full occlusion MLN frequency must reach 1.0x');
assert.ok(
  computeMlnFreqScale(1.0, 0.1, 0.5, 0.0) > 0.45 && computeMlnFreqScale(1.0, 0.1, 0.5, 0.0) < 1.0,
  'partial occlusion must gradually ramp MLN frequency from focused to full'
);
assert.equal(computeMlnFreqScale(1.0, 0.1, 0.0, 0.6, 2), 1.0, 'Alexander law fast-phase pan must restore regular 1.0x (2.5 Hz)');

// Vertex-distance lens power shift when glasses slide down nose (0..14 mm)
assert.equal(computeEffectiveLensPower(13.0, 0.0), 13.0, 'zero slide preserves nominal +13 D');
const slidPlus = computeEffectiveLensPower(13.0, 1.0);
assert.ok(slidPlus > 15.8 && slidPlus < 16.0, `+13 D slipped 14 mm expected ~+15.89 D, got ${slidPlus}`);
const slidNear = computeEffectiveLensPower(17.0, 1.0);
assert.ok(slidNear > 22.1 && slidNear < 22.5, `+17 D near half slipped 14 mm expected ~+22.31 D (10cm loupe), got ${slidNear}`);
const slidMinus = computeEffectiveLensPower(-4.0, 1.0);
assert.ok(slidMinus > -3.85 && slidMinus < -3.75, `-4 D slipped 14 mm expected ~-3.79 D, got ${slidMinus}`);

// Posture neck constraints & lower-right-lens held alignment
assert.equal(computeMaxYaw('standing', 0), Infinity, 'standing allows full 360 deg turn');
assert.ok(computeMaxYaw('seated', 0) < Math.PI && computeMaxYaw('seated', 0) > 1.2, 'seated yaw must constrain neck/body');
assert.ok(computeMaxYaw('seated', 1) < computeMaxYaw('seated', 0) * 0.6, 'deep lean must constrain neck yaw more tightly than upright');

const heldGlasses = computeHeldRestOffset(0.21, true);
assert.ok(heldGlasses.x > 0.065 && heldGlasses.y < -0.035, 'held object with glasses must center in lower right lens');
const heldClose = computeHeldRestOffset(0.14, true);
assert.ok(
  Math.hypot(heldClose.x - 0.029, heldClose.y) < 0.055,
  'held object pulled to 14cm must stay inside OD monocular occlusion cone'
);
const heldBare = computeHeldRestOffset(0.21, false);
assert.equal(heldBare.x, 0.029, 'held object without glasses must align to bare OD pupil');
assert.equal(heldBare.y, 0, 'held object without glasses must align to OD pupil height');

// 5. Validate src/state.js: updateSimState (starts Focused, clinical fatigue balance, Focus suppression, occlusion, closed eyes)
const stRelaxed = createSimState();
assert.equal(stRelaxed.focusing, true, 'Vuarbit 1994 must start in Focused mode');
assert.equal(stRelaxed.focusStrength, 1, 'initial focusStrength must start engaged');
stRelaxed.focusing = false;
stRelaxed.focusStrength = 0;
stRelaxed.fatigue = 0.50;
const stFocused = createSimState();
stFocused.focusing = true;
const stFocusedNear = createSimState();
stFocusedNear.focusing = true;
stFocusedNear.focusDistM = 0.35;
for (let i = 0; i < 60; i++) {
  updateSimState(stRelaxed, 0.05);
  updateSimState(stFocused, 0.05);
  updateSimState(stFocusedNear, 0.05);
}
assert.ok(stRelaxed.fatigue < 0.50 && stRelaxed.fatigue >= 0.15, `calm Relaxed mode should ease elevated fatigue slowly toward 0.15, got ${stRelaxed.fatigue}`);
assert.ok(stFocused.fatigue > 0.085, 'Focus effort at distance must gently build fatigue');
assert.ok(stFocusedNear.fatigue > stFocused.fatigue + 0.01, 'near reading Focus effort must build fatigue substantially faster than distance');
assert.ok(stFocused.focusStrength > 0.8, 'Focus effort should engage strongly at low fatigue');
assert.ok(stRelaxed.mlnIntensity >= 0.12, `unfocused baseline MLN should be clearly present, got ${stRelaxed.mlnIntensity}`);
assert.ok(
  stFocused.mlnIntensity < stRelaxed.mlnIntensity * 0.5,
  `Focus effort must curb baseline MLN (${stRelaxed.mlnIntensity} -> ${stFocused.mlnIntensity})`
);
assert.equal(stRelaxed.activeZone, 'distance');

// Uncorrected aphakia still slowly drains even when Relaxed
const stRelaxUncorr = createSimState();
stRelaxUncorr.focusing = false;
stRelaxUncorr.glassesOn = false;
for (let i = 0; i < 40; i++) {
  updateSimState(stRelaxUncorr, 0.05);
}
assert.ok(stRelaxUncorr.fatigue > 0.08, 'uncorrected aphakia must still build mild strain even when Relaxed');

// Reserve-depletion -> tipping-point crash curve
assert.equal(computeDecompensation(0.35), 0, 'symptoms must stay masked while compensatory reserve holds (<0.58)');
assert.ok(computeDecompensation(0.85) > 0.7, 'symptoms must spike sharply past tipping point');
assert.equal(computeDecompensation(1.0), 1, 'full exhaustion must reach 1.0 decompensation');

// Asymmetric monocular occlusion triggers MLN; symmetric bilateral occlusion does NOT
const stUnoccluded = createSimState();
stUnoccluded.fatigue = 0.2;
updateSimState(stUnoccluded, 0.016);

const stMonocular = createSimState();
stMonocular.fatigue = 0.2;
stMonocular.occlOS = 1.0;
stMonocular.occlOD = 0.0;
updateSimState(stMonocular, 0.016);
assert.equal(stMonocular.occlusionLevel, 1.0);
assert.ok(
  stMonocular.mlnIntensity > stUnoccluded.mlnIntensity + 0.5,
  `Monocular occlusion must ramp MLN strongly (${stUnoccluded.mlnIntensity} -> ${stMonocular.mlnIntensity})`
);

const stBilateral = createSimState();
stBilateral.fatigue = 0.2;
stBilateral.occlOS = 1.0;
stBilateral.occlOD = 1.0;
updateSimState(stBilateral, 0.016);
assert.equal(stBilateral.occlusionLevel, 0.0, 'Symmetric bilateral occlusion must not trigger monocular MLN');

// Near, uncorrected, normal compare, and closed zones + fatigue recovery
stRelaxed.focusDistM = 0.36;
updateSimState(stRelaxed, 0.016);
assert.equal(stRelaxed.activeZone, 'near');

stRelaxed.glassesOn = false;
updateSimState(stRelaxed, 0.016);
assert.equal(stRelaxed.activeZone, 'uncorrected');

stRelaxed.compareNormal = true;
updateSimState(stRelaxed, 0.016);
assert.equal(stRelaxed.activeZone, 'normal');
stRelaxed.compareNormal = false;

stRelaxed.eyesClosed = true;
stRelaxed.fatigue = 0.8;
for (let i = 0; i < 100; i++) {
  updateSimState(stRelaxed, 0.05);
}
assert.ok(stRelaxed.eyelidClose > 0.99, `eyelidClose should approach 1, got ${stRelaxed.eyelidClose}`);
assert.equal(stRelaxed.activeZone, 'closed');
assert.equal(stRelaxed.focusDistM, 0, 'focusDistM must be 0 when eyes are closed');
assert.ok(stRelaxed.fatigue < 0.8 && stRelaxed.fatigue >= 0.05, `fatigue should recover toward 0.05 when closed, got ${stRelaxed.fatigue}`);

// 6. Validate src/state.js: heldRot and updateHeldRotation
const stHeld = createSimState();
assert.deepEqual(stHeld.heldRot, { yaw: 0, pitch: 0 }, 'initial heldRot must be { yaw: 0, pitch: 0 }');

const returnedRot = updateHeldRotation(stHeld.heldRot, 100, -50);
assert.equal(returnedRot, stHeld.heldRot, 'updateHeldRotation must mutate and return heldRot');
assert.ok(Math.abs(stHeld.heldRot.yaw - 0.75) < 1e-9, `expected yaw 0.75, got ${stHeld.heldRot.yaw}`);
assert.ok(Math.abs(stHeld.heldRot.pitch - (-0.375)) < 1e-9, `expected pitch -0.375, got ${stHeld.heldRot.pitch}`);

// Pitch clamp [-1.45, 1.45]
updateHeldRotation(stHeld.heldRot, 0, 1000);
assert.equal(stHeld.heldRot.pitch, 1.45, 'pitch must clamp to +1.45');
updateHeldRotation(stHeld.heldRot, 0, -1000);
assert.equal(stHeld.heldRot.pitch, -1.45, 'pitch must clamp to -1.45');

// Yaw wrap [-Math.PI, Math.PI]
stHeld.heldRot.yaw = Math.PI - 0.1;
updateHeldRotation(stHeld.heldRot, 100, 0); // +0.75 -> wraps past +PI
assert.ok(stHeld.heldRot.yaw >= -Math.PI && stHeld.heldRot.yaw <= Math.PI, `wrapped yaw out of range: ${stHeld.heldRot.yaw}`);
assert.ok(Math.abs(stHeld.heldRot.yaw - (Math.PI - 0.1 + 0.75 - Math.PI * 2)) < 1e-9);

stHeld.heldRot.yaw = -Math.PI + 0.1;
updateHeldRotation(stHeld.heldRot, -100, 0); // -0.75 -> wraps past -PI
assert.ok(stHeld.heldRot.yaw >= -Math.PI && stHeld.heldRot.yaw <= Math.PI, `wrapped yaw out of range: ${stHeld.heldRot.yaw}`);
assert.ok(Math.abs(stHeld.heldRot.yaw - (-Math.PI + 0.1 - 0.75 + Math.PI * 2)) < 1e-9);

// Non-finite input safety
const snapYaw = stHeld.heldRot.yaw;
const snapPitch = stHeld.heldRot.pitch;
updateHeldRotation(stHeld.heldRot, NaN, Infinity);
assert.equal(stHeld.heldRot.yaw, snapYaw, 'non-finite dx must be ignored');
assert.equal(stHeld.heldRot.pitch, snapPitch, 'non-finite dy must be ignored');
updateHeldRotation(stHeld.heldRot, -Infinity, NaN, NaN);
assert.equal(stHeld.heldRot.yaw, snapYaw, 'non-finite dx/sensitivity must leave yaw finite and unchanged');
assert.equal(stHeld.heldRot.pitch, snapPitch, 'non-finite dy/sensitivity must leave pitch finite and unchanged');

// 7. Validate src/personas.js & persona/settings integration in src/state.js
assert.equal(PERSONAS.length, 15, 'must define exactly 15 clinical presets');
const expectedPersonas = {
  vuarbit_frut: {
    shortName: 'Frut',
    lensProfile: 'aphakic_bifocal',
    vodAcuity: 0.70,
    vosAcuity: 0.15,
    astigmatismD: 2.0,
    astigmatismAxisDeg: 123,
    mlnScale: 1.0,
  },
  vuarbit_grant: {
    shortName: 'Grant',
    lensProfile: 'pseudophakic_iol',
    myopiaD: 1.0,
    lensPowerD: -1.0,
    nearAddD: 3.5,
    astigmatismD: 2.0,
    astigmatismAxisDeg: 123,
    lensCylD: 2.0,
    lensAxisDeg: 123,
    vodAcuity: 0.70,
    vosAcuity: 0.15,
    diplopiaH: -2.8,
    diplopiaV: 0.3,
    mlnScale: 1.0,
  },
  normal: { shortName: 'Normal Vision', aphakia: 0, lensProfile: 'none', vodAcuity: 1.0, vosAcuity: 1.0, mlnScale: 0.0 },
  glaucoma: { shortName: 'Glaucoma', aphakia: 0, lensProfile: 'none', vodAcuity: 0.90, vosAcuity: 0.85, floaters: 0.0, glaucoma: 0.55 },
  amd: { shortName: 'Wet AMD', aphakia: 0, lensProfile: 'none', vodAcuity: 1.0, vosAcuity: 1.0, amd: 0.65 },
  cataracts: { shortName: 'Cataracts', aphakia: 0, lensProfile: 'none', vodAcuity: 0.55, vosAcuity: 0.50, cataract: 0.68 },
  diabetic_retinopathy: { shortName: 'Diabetic Retinop.', aphakia: 0, lensProfile: 'none', diabeticRetinopathy: 0.65 },
  retinitis_pigmentosa: { shortName: 'Retinitis Pigm.', aphakia: 0, lensProfile: 'none', retinitisPigmentosa: 0.65 },
  albinism: { shortName: 'Albinism', aphakia: 0, lensProfile: 'sunglasses', vodAcuity: 0.25, vosAcuity: 0.25, astigmatismD: 2.0, lensCylD: 2.0, floaters: 0.0, albinism: 0.75, mlnScale: 0.0 },
  deuteranopia: { shortName: 'Deuteranopia', aphakia: 0, lensProfile: 'none', vodAcuity: 1.0, vosAcuity: 1.0, cvdType: 'deutan', cvdSeverity: 1.0 },
  achromatopsia: { shortName: 'Achromatopsia', aphakia: 0, lensProfile: 'sunglasses', vodAcuity: 0.15, vosAcuity: 0.15, albinism: 0.0, cvdType: 'achromatopsia', cvdSeverity: 1.0 },
  myopia: { shortName: 'Myopia', aphakia: 0, lensProfile: 'single_vision', lensPowerD: -4.0, myopiaD: 4.0 },
  astigmatism: { shortName: 'Astigmatism', aphakia: 0, lensProfile: 'single_vision', astigmatismD: 2.75, astigmatismAxisDeg: 135, lensCylD: 2.75, lensAxisDeg: 135 },
  presbyopia: { shortName: 'Presbyopia', aphakia: 0, lensProfile: 'progressive', nearAddD: 2.5, presbyopiaD: 3.0 },
  low_vision: { shortName: 'Low Vision 20/200', aphakia: 0, lensProfile: 'none', vodAcuity: 0.10, vosAcuity: 0.10 },
};
for (const [id, checks] of Object.entries(expectedPersonas)) {
  const persona = getPersonaById(id);
  assert.ok(persona, `missing persona ${id}`);
  assert.equal(persona.shortName, checks.shortName, `persona ${id} shortName mismatch`);
  for (const [k, v] of Object.entries(checks)) {
    if (k !== 'shortName') {
      assert.equal(persona.settings[k], v, `persona ${id} setting ${k} mismatch`);
    }
  }
  for (const specKey of Object.keys(SETTING_SPECS)) {
    assert.ok(Object.hasOwn(persona.settings, specKey), `persona ${id} missing setting ${specKey}`);
  }
}
assert.equal(getPersonaById('nonexistent'), undefined);

// Sanitization, clamping, invalid/NaN/unknown-key rejection
const defaults = createDefaultVisualSettings();
assert.deepEqual(sanitizeVisualSettings(null), defaults);
const sanitized = sanitizeVisualSettings({
  lensProfile: 'invalid_lens',
  lensPowerD: 99,
  nearAddD: -5,
  dominantEye: 'OS',
  vodAcuity: NaN,
  vosAcuity: '0.35',
  diplopiaH: Infinity,
  diplopiaV: null,
  mlnScale: '',
  glaucoma: false,
  cvdType: 'protan',
  cvdSeverity: 2.5,
  unknownHack: 'drop_me',
});
assert.equal(sanitized.lensProfile, defaults.lensProfile, 'invalid enum must fall back to default');
assert.equal(sanitized.lensPowerD, 18, 'lensPowerD must clamp to max 18');
assert.equal(sanitized.nearAddD, 0, 'nearAddD must clamp to min 0');
assert.equal(sanitized.dominantEye, 'OS', 'valid enum must be preserved');
assert.equal(sanitized.vodAcuity, defaults.vodAcuity, 'NaN must fall back to default');
assert.equal(sanitized.vosAcuity, 0.35, 'numeric string must coerce cleanly');
assert.equal(sanitized.diplopiaH, defaults.diplopiaH, 'Infinity must fall back to default');
assert.equal(sanitized.diplopiaV, defaults.diplopiaV, 'null must fall back to default');
assert.equal(sanitized.mlnScale, defaults.mlnScale, 'empty string must fall back to default');
assert.equal(sanitized.glaucoma, defaults.glaucoma, 'boolean must fall back to default');
assert.equal(sanitized.cvdType, 'protan');
assert.equal(sanitized.cvdSeverity, 1.0, 'cvdSeverity must clamp to max 1.0');
assert.equal(Object.hasOwn(sanitized, 'unknownHack'), false, 'unknown keys must be ignored');

// computeAcuityBlurUV MAR calibration, shader cutoff clearance & Snellen formatting
assert.equal(computeAcuityBlurUV(1.0), 0);
assert.equal(computeAcuityBlurUV(2.0), 0);
assert.equal(computeAcuityBlurUV(NaN), 0);
assert.ok(computeAcuityBlurUV(0.05) >= 0.013 && computeAcuityBlurUV(0.05) <= 0.020, '0.05 (20/400) must produce strong MAR-calibrated blur');
assert.equal(computeAcuityBlurUV(0.01), computeAcuityBlurUV(0.05));
const blur006 = computeAcuityBlurUV(0.06);
const blur015 = computeAcuityBlurUV(0.15);
const blur040 = computeAcuityBlurUV(0.40);
const blur070 = computeAcuityBlurUV(0.70);
assert.ok(blur070 > 0.0007 && blur070 < 0.0012, `VOD 0.70 blur (${blur070}) must produce subtle 20/29 softness above full-blur ramp`);
assert.ok(blur015 > 0.0045 && blur015 < 0.0068, `VOS 0.15 blur (${blur015}) must match 20/133 MAR without wiping close large print`);
assert.ok(
  blur006 > blur015 && blur015 > blur040 && blur040 > blur070 && blur070 > 0,
  'computeAcuityBlurUV must be strictly decreasing with higher acuity'
);
assert.equal(formatSnellenAcuity(1.0), '1.00 (20/20)');
assert.equal(formatSnellenAcuity(0.70), '0.70 (20/29)');
assert.equal(formatSnellenAcuity(0.05), '0.05 (20/400)');

// dominantEye === 'OS' mirroring & custom diplopia offset
const heldOD = computeHeldRestOffset(0.21, true, 'OD');
const heldOS = computeHeldRestOffset(0.21, true, 'OS');
assert.equal(heldOS.x, -heldOD.x, 'OS dominant eye must mirror X held offset');
assert.equal(heldOS.y, heldOD.y, 'OS dominant eye must preserve Y held offset');
assert.equal(heldOS.z, heldOD.z, 'OS dominant eye must preserve Z held offset');
assert.equal(computeHeldRestOffset(0.21, false, 'OS').x, -0.029, 'bare OS pupil must mirror to -0.029m');

assert.deepEqual(computeDiplopiaOffsetDeg(0.375, { diplopiaH: 0, diplopiaV: 0 }), { dxDeg: 0, dyDeg: 0 });
assert.deepEqual(computeDiplopiaOffsetDeg(0.375, { diplopiaH: 2.2, diplopiaV: -0.9 }), { dxDeg: 2.2, dyDeg: -0.9 });

// createSimState persona defaults + applyPersona + updateVisualSetting
const stPersona = createSimState();
assert.equal(stPersona.personaId, 'vuarbit_frut');
assert.equal(stPersona.settingsOpen, false);
assert.deepEqual(stPersona.settings, defaults);

assert.equal(applyPersona(stPersona, 'does_not_exist'), false);
assert.equal(stPersona.personaId, 'vuarbit_frut');

stPersona.compareNormal = true;
stPersona.fatigue = 0.72;
stPersona.focusStrength = 0.9;
assert.equal(applyPersona(stPersona, 'amd'), true);
assert.equal(stPersona.personaId, 'amd');
assert.equal(stPersona.compareNormal, false);
assert.equal(stPersona.fatigue, 0.08);
assert.equal(stPersona.focusStrength, 0);
assert.equal(stPersona.glassesOn, false);
assert.equal(stPersona.settings.amd, 0.65);

assert.equal(updateVisualSetting(stPersona, 'notASetting', 123), undefined);
assert.equal(stPersona.personaId, 'amd', 'unknown setting key must not change personaId');

assert.equal(updateVisualSetting(stPersona, 'lensProfile', 'aphakic_bifocal'), 'aphakic_bifocal');
assert.equal(stPersona.personaId, 'custom');
assert.equal(stPersona.glassesOn, true, 'lensProfile aphakic_bifocal must sync glassesOn=true');
assert.equal(stPersona.settings.aphakia, 0, 'putting aphakic glasses on phakic eye must keep eye phakic (aphakia=0)');
assert.equal(hasSuppressionMechanics(stPersona.settings), false, 'phakic eye wearing aphakic glasses must not enable aphakic suppression');
assert.equal(updateVisualSetting(stPersona, 'lensPowerD', 99), 18);
assert.equal(stPersona.settings.lensPowerD, 18);
assert.equal(updateVisualSetting(stPersona, 'lensProfile', 'none'), 'none');
assert.equal(stPersona.glassesOn, false, 'lensProfile none must sync glassesOn=false');

// Normal vision: zero MLN (even occluded) and fatigue relaxes toward 0.05
const stNormal = createSimState();
applyPersona(stNormal, 'normal');
stNormal.fatigue = 0.4;
stNormal.occlOS = 1.0;
for (let i = 0; i < 60; i++) {
  updateSimState(stNormal, 0.05);
}
assert.equal(stNormal.mlnIntensity, 0, 'normal vision must have 0 MLN even under monocular occlusion');
assert.ok(stNormal.fatigue < 0.4 && stNormal.fatigue >= 0.05, `normal vision fatigue must relax toward 0.05, got ${stNormal.fatigue}`);
assert.equal(stNormal.activeZone, 'emmetropic');

// Albinism infantile nystagmus drive (starts Focused when suppression applies; relaxing raises MLN drive)
const stAlb = createSimState();
applyPersona(stAlb, 'albinism');
assert.equal(stAlb.focusing, true, 'albinism preset has suppression mechanics so starts Focused');
stAlb.focusing = false;
stAlb.focusStrength = 0;
updateSimState(stAlb, 0.016);
const albUnfocused = stAlb.mlnIntensity;
assert.equal(stAlb.mlnOnlyIntensity, 0, 'albinism preset must not inject MLN jerk drive');
assert.ok(albUnfocused > 0.25, `albinism must drive infantile nystagmus, got ${albUnfocused}`);
stAlb.focusing = true;
for (let i = 0; i < 30; i++) {
  updateSimState(stAlb, 0.05);
}
assert.ok(stAlb.mlnIntensity < albUnfocused * 0.6, 'focus effort must strongly damp albinism nystagmus');
const stAlbBrightNear = createSimState();
applyPersona(stAlbBrightNear, 'albinism');
stAlbBrightNear.focusDistM = 0.35;
stAlbBrightNear.eyelidLight = 0.90;
const stAlbDimFar = createSimState();
applyPersona(stAlbDimFar, 'albinism');
stAlbDimFar.focusDistM = 3.8;
stAlbDimFar.eyelidLight = 0.15;
for (let i = 0; i < 40; i++) {
  updateSimState(stAlbBrightNear, 0.05);
  updateSimState(stAlbDimFar, 0.05);
}
assert.ok(
  stAlbBrightNear.fatigue > stAlbDimFar.fatigue + 0.005,
  'albinism near reading + bright photophobia glare must build fatigue faster than dim distance'
);
// Albinism sunglasses (Z) start ON (clinical norm: wrap-around tinted Rx sunglasses), toggling OFF exposes raw glare & faster fatigue
assert.equal(stAlb.glassesOn, true, 'albinism preset must start wearing wrap-around tinted sunglasses');
const stAlbSunOn = createSimState();
applyPersona(stAlbSunOn, 'albinism');
stAlbSunOn.eyelidLight = 0.90;
const stAlbSunOff = createSimState();
applyPersona(stAlbSunOff, 'albinism');
toggleGlasses(stAlbSunOff);
assert.equal(stAlbSunOff.glassesOn, false, 'Z must remove albinism sunglasses');
stAlbSunOff.eyelidLight = 0.90;
for (let i = 0; i < 40; i++) {
  updateSimState(stAlbSunOn, 0.05);
  updateSimState(stAlbSunOff, 0.05);
}
assert.ok(
  stAlbSunOn.fatigue < stAlbSunOff.fatigue - 0.002,
  'tinted sunglasses must relieve bright-light photophobia fatigue in albinism'
);

// Suppression gating: non-aphakic conditions must NOT suffer +13 D uncorrected glasses fatigue penalty
assert.equal(hasSuppressionMechanics(getPersonaById('vuarbit_frut').settings), true);
assert.equal(hasSuppressionMechanics(getPersonaById('albinism').settings), true);
assert.equal(hasSuppressionMechanics(getPersonaById('normal').settings), false);
assert.equal(hasSuppressionMechanics(getPersonaById('glaucoma').settings), false);
assert.equal(hasSuppressionMechanics(getPersonaById('amd').settings), false);
assert.equal(hasSuppressionMechanics(getPersonaById('cataracts').settings), false);
assert.equal(hasSuppressionMechanics(getPersonaById('deuteranopia').settings), false);
assert.equal(hasSuppressionMechanics(getPersonaById('achromatopsia').settings), true);
assert.equal(hasSuppressionMechanics(getPersonaById('low_vision').settings), false);

// Decoupled Achromatopsia photophobia & infantile nystagmus (albinism stays 0)
const achromSet = getPersonaById('achromatopsia').settings;
assert.equal(achromSet.albinism, 0);
assert.ok(Math.abs(computePhotophobiaDrive(achromSet) - 0.35) < 1e-6);
assert.equal(computePhotophobiaDrive(getPersonaById('deuteranopia').settings), 0);
assert.ok(Math.abs(computePhotophobiaDrive({ ...achromSet, albinism: 0.75 }) - 0.75) < 1e-6);
assert.ok(
  computeDazzleFactor(1.5, achromSet, false) > computeDazzleFactor(1.5, achromSet, true),
  'sunglasses must relieve achromatopsia photostress dazzle even with albinism=0',
);
const stAchrom = createSimState();
applyPersona(stAchrom, 'achromatopsia');
stAchrom.focusing = false;
stAchrom.focusStrength = 0;
updateSimState(stAchrom, 0.1);
assert.equal(stAchrom.mlnOnlyIntensity, 0, 'achromatopsia must not activate MLN jerk drive');
assert.ok(stAchrom.mlnIntensity > 0.1, 'achromatopsia must drive infantile nystagmus with albinism=0');

const stGlauc = createSimState();
applyPersona(stGlauc, 'glaucoma');
stGlauc.fatigue = 0.25;
stGlauc.focusing = true;
for (let i = 0; i < 40; i++) {
  updateSimState(stGlauc, 0.05);
}
assert.ok(stGlauc.fatigue < 0.25, `glaucoma must relax fatigue rather than drain aphakic strain, got ${stGlauc.fatigue}`);
assert.equal(stGlauc.focusStrength, 0, 'focusStrength must stay 0 when suppression mechanics do not apply');

// Opening settings drawer pauses fatigue accumulation; applyPersona clears focusing & eyesClosed
const stPaused = createSimState();
stPaused.focusing = true;
stPaused.settingsOpen = true;
const fatigueBefore = stPaused.fatigue;
for (let i = 0; i < 40; i++) {
  updateSimState(stPaused, 0.05);
}
assert.equal(stPaused.fatigue, fatigueBefore, 'settingsOpen must freeze fatigue drain');

stPaused.eyesClosed = true;
stPaused.eyelidClose = 1;
applyPersona(stPaused, 'normal');
assert.equal(stPaused.focusing, false, 'applyPersona must clear focusing');
assert.equal(stPaused.eyesClosed, false, 'applyPersona must clear eyesClosed');

// Flipping dominantEye mirrors currently held object X immediately
const stFlip = createSimState();
stFlip.holding = 'pencil';
stFlip.heldOffset = computeHeldRestOffset(0.22, true, 'OD');
const origX = stFlip.heldOffset.x;
updateVisualSetting(stFlip, 'dominantEye', 'OS');
assert.equal(stFlip.heldOffset.x, -origX, 'dominantEye OS swap must mirror active heldOffset.x');

// Refractive presets start uncorrected (glassesOn=false) so user sees condition, then Z toggles glasses; negative minus lenses clamp cleanly
const stMyo = createSimState();
applyPersona(stMyo, 'myopia');
assert.equal(stMyo.glassesOn, false, 'myopia preset starts uncorrected so Z demonstrates minus glasses');
assert.equal(stMyo.settings.lensProfile, 'single_vision');
assert.equal(stMyo.settings.lensPowerD, -4.0);
assert.equal(updateVisualSetting(stMyo, 'lensPowerD', -20), -12.0, 'lensPowerD must clamp to min -12 D');
assert.equal(updateVisualSetting(stMyo, 'lensProfile', 'progressive'), 'progressive');
assert.equal(stMyo.glassesOn, true, 'selecting progressive lens profile must put glasses on');
assert.equal(stMyo.settings.nearAddD, 2.5, 'switching to progressive with 0 add must default nearAddD to +2.5 D');

const stBif = createSimState();
applyPersona(stBif, 'myopia');
assert.equal(updateVisualSetting(stBif, 'lensProfile', 'bifocal'), 'bifocal');
assert.equal(stBif.glassesOn, true, 'switching to bifocal must put glasses on');
assert.equal(stBif.settings.nearAddD, 2.5, 'switching to bifocal with 0 add must default nearAddD to +2.5 D');

const stPresby = createSimState();
applyPersona(stPresby, 'presbyopia');
assert.equal(stPresby.glassesOn, false, 'presbyopia starts uncorrected');
stPresby.glassesOn = true;
stPresby.pitch = -0.4;
updateSimState(stPresby, 0.016);
assert.equal(stPresby.activeZone, 'near', 'progressive lens looking down must report near zone');

// Time-of-Day & Ceiling Lights ambient lux ordering, cycling + Exam Room fixed clinical lane
assert.deepEqual(Object.keys(TIME_OF_DAY_PRESETS), ['foggy', 'sunny', 'dusk', 'night']);
assert.equal(cycleTimeOfDay('foggy'), 'sunny');
assert.equal(cycleTimeOfDay('sunny'), 'dusk');
assert.equal(cycleTimeOfDay('dusk'), 'night');
assert.equal(cycleTimeOfDay('night'), 'foggy');
assert.equal(cycleTimeOfDay('invalid'), 'sunny');
assert.equal(getSceneById('exam_room')?.fixedTimeOfDay, true, 'Exam Room must declare fixedTimeOfDay');
assert.equal(
  computeAmbientLight('sunny', true, 'exam_room'),
  computeAmbientLight('foggy', true, 'exam_room'),
  'Exam Room ambient light must stay invariant on foggy when lights are ON'
);
assert.equal(
  computeAmbientLight('sunny', true, 'exam_room'),
  computeAmbientLight('night', true, 'exam_room'),
  'Exam Room ambient light must stay invariant across timeOfDay when lights are ON'
);
assert.equal(
  computeAmbientLight('sunny', false, 'exam_room'),
  computeAmbientLight('night', false, 'exam_room'),
  'Exam Room ambient light must stay invariant across timeOfDay when lights are OFF'
);
assert.ok(
  computeAmbientLight('sunny', true, 'exam_room') > computeAmbientLight('sunny', false, 'exam_room'),
  'Exam Room ceiling lights must still toggle photopic vs darkened lane'
);
const examUrlQs = encodeCustomProfileParams(createDefaultVisualSettings(), {
  sceneId: 'exam_room',
  timeOfDay: 'night',
});
assert.equal(examUrlQs.includes('tod='), false, 'Exam Room share URL must omit fixed timeOfDay');
const luxSunnyOn = computeAmbientLight('sunny', true);
const luxSunnyOff = computeAmbientLight('sunny', false);
const luxNightOn = computeAmbientLight('night', true);
const luxDuskOff = computeAmbientLight('dusk', false);
const luxNightOff = computeAmbientLight('night', false);
assert.ok(
  luxSunnyOn === 1.0 && luxSunnyOn > luxSunnyOff && luxSunnyOff > luxNightOn && luxNightOn > luxDuskOff && luxDuskOff > luxNightOff && luxNightOff > 0,
  `ambient light must decrease monotonically from sunny+on -> sunny+off -> night+on -> dusk+off -> night+off (${luxSunnyOn}, ${luxSunnyOff}, ${luxNightOn}, ${luxDuskOff}, ${luxNightOff})`
);

// Retinal light adaptation exposure: lower in bright sun, higher in dim rooms, finite on bad input
const expSunny = computeAdaptedExposure(luxSunnyOn);
const expNightOn = computeAdaptedExposure(luxNightOn);
const expNightOff = computeAdaptedExposure(luxNightOff);
assert.ok(expSunny < expNightOn && expNightOn < expNightOff, `adapted exposure must rise as light drops (${expSunny}, ${expNightOn}, ${expNightOff})`);
assert.equal(computeAdaptedExposure(NaN), expSunny, 'non-finite ambient light must fall back cleanly');
// Transient retinal light/dark adaptation: steady state = 1.0, bright->dark dips sharply, dark->bright briefly dazzles
assert.equal(computeTransientAdaptationGain(0.04, 0.04), 1.0, 'steady-state dark adaptation gain must equal 1.0');
assert.equal(computeTransientAdaptationGain(1.0, 1.0), 1.0, 'steady-state bright adaptation gain must equal 1.0');
assert.ok(computeTransientAdaptationGain(0.04, 1.0) < 0.40, 'bright->dark transition must visibly dim while rods adapt');
assert.ok(computeTransientAdaptationGain(1.0, 0.04) > 1.50, 'dark->bright transition must briefly dazzle before cones adapt');
assert.equal(computeTransientAdaptationGain(NaN, NaN), 1.0, 'non-finite adaptation inputs must fall back cleanly');
// Logarithmic dark adaptation: 2.5 s in darkness reliably sensitizes retina so flipping lights ON triggers dazzle; RP adapts much slower
{
  let adNorm = 1.0;
  let adRp = 1.0;
  for (let i = 0; i < 50; i += 1) {
    adNorm = stepRetinalAdaptation(adNorm, 0.04, 0.05, 0.0);
    adRp = stepRetinalAdaptation(adRp, 0.04, 0.05, 1.0);
  }
  assert.ok(adNorm < 0.18, `2.5 s dark adaptation must reach <=0.18 in log space, got ${adNorm}`);
  assert.ok(computeTransientAdaptationGain(0.38, adNorm) > 1.30, 'flipping computer lamp ON after 2.5 s dark must reliably trigger dazzle');
  assert.ok(adRp > adNorm * 2.5, `RP dark adaptation must lag far behind normal (${adRp} vs ${adNorm})`);
  assert.equal(stepRetinalAdaptation(NaN, 0.5, 0.05, NaN), 0.5, 'non-finite stepRetinalAdaptation inputs must fall back cleanly');

  // Condition-specific clinical dark adaptation & photostress recovery (PSRT): Wet AMD, DR, Glaucoma, Albinism, Cataracts, Aphakia
  let adAmdDark = 1.0;
  let adDrDark = 1.0;
  let adGlaucDark = 1.0;
  let adNormBright = 0.04;
  let adAmdBright = 0.04;
  let adAlbRawBright = 0.04;
  let adAlbShadedBright = 0.04;
  for (let i = 0; i < 40; i += 1) {
    adAmdDark = stepRetinalAdaptation(adAmdDark, 0.04, 0.05, { amd: 0.75 });
    adDrDark = stepRetinalAdaptation(adDrDark, 0.04, 0.05, { diabeticRetinopathy: 0.75 });
    adGlaucDark = stepRetinalAdaptation(adGlaucDark, 0.04, 0.05, { glaucoma: 0.75 });
    adNormBright = stepRetinalAdaptation(adNormBright, 1.0, 0.05, {});
    adAmdBright = stepRetinalAdaptation(adAmdBright, 1.0, 0.05, { amd: 0.75 });
    adAlbRawBright = stepRetinalAdaptation(adAlbRawBright, 1.0, 0.05, { albinism: 0.75 }, false);
    adAlbShadedBright = stepRetinalAdaptation(adAlbShadedBright, 1.0, 0.05, { albinism: 0.75 }, true);
  }
  assert.ok(adAmdDark > adDrDark && adDrDark > adGlaucDark && adGlaucDark > adNorm, 'dark adaptation delay ordering must be Wet AMD > DR > Glaucoma > Normal');
  assert.ok(adAmdBright < adNormBright * 0.75, 'Wet AMD photostress recovery (PSRT) must lag normal eye');
  assert.ok(adAlbRawBright < adAlbShadedBright, 'Sunglasses must speed albinism photostress recovery');
  assert.equal(computeDazzleFactor(1.0, { cataract: 1.0 }, false), 0, 'steady-state gain must produce 0 dazzle');
  assert.equal(computeDazzleFactor(NaN, null, false), 0, 'non-finite dazzle gain must fall back to 0');
  const dazNorm = computeDazzleFactor(1.6, {}, false);
  const dazCat = computeDazzleFactor(1.6, { cataract: 0.8 }, false);
  const dazAph = computeDazzleFactor(1.6, { aphakia: 1.0 }, false);
  const dazAlbRaw = computeDazzleFactor(1.6, { albinism: 0.75 }, false);
  const dazAlbSun = computeDazzleFactor(1.6, { albinism: 0.75 }, true);
  assert.ok(dazCat > dazNorm && dazAph > dazNorm && dazAlbRaw > dazAlbSun, 'Cataract, Aphakia & unshaded Albinism must amplify photostress dazzle');
}

// Every Time-of-Day preset defines HDR sky & window portal fields
for (const [id, p] of Object.entries(TIME_OF_DAY_PRESETS)) {
  assert.ok(typeof p.skyTop === 'string' && p.skyGain > 0, `${id} preset must define skyTop and positive skyGain`);
  assert.ok(typeof p.winColor === 'string' && p.winInt > 0, `${id} preset must define winColor and positive winInt`);
}

const stEnv = createSimState();
assert.equal(stEnv.timeOfDay, 'sunny');
assert.equal(stEnv.lightsOn, true);
stEnv.timeOfDay = 'night';
stEnv.lightsOn = false;
updateSimState(stEnv, 0.016);
assert.equal(stEnv.ambientLight, luxNightOff);
applyPersona(stEnv, 'retinitis_pigmentosa');
assert.equal(stEnv.timeOfDay, 'night', 'switching preset must preserve room timeOfDay');
assert.equal(stEnv.lightsOn, false, 'switching preset must preserve room lightsOn');

// Frame customization (shape & color) enum validation and persona reset
assert.ok(FRAME_SHAPES.includes('auto') && FRAME_SHAPES.includes('rimless'));
assert.ok(FRAME_COLORS.includes('auto') && FRAME_COLORS.includes('gold'));
const sanitizedFrame = sanitizeVisualSettings({ frameShape: 'rimless', frameColor: 'gold' });
assert.equal(sanitizedFrame.frameShape, 'rimless');
assert.equal(sanitizedFrame.frameColor, 'gold');
const invalidFrame = sanitizeVisualSettings({ frameShape: 'hexagon', frameColor: 'neon_pink' });
assert.equal(invalidFrame.frameShape, 'auto', 'invalid frameShape must fall back to auto');
assert.equal(invalidFrame.frameColor, 'auto', 'invalid frameColor must fall back to auto');

const stFrame = createSimState();
assert.equal(stFrame.settings.frameShape, 'auto');
assert.equal(stFrame.settings.frameColor, 'auto');
assert.equal(updateVisualSetting(stFrame, 'frameShape', 'semi_rimless'), 'semi_rimless');
assert.equal(updateVisualSetting(stFrame, 'frameColor', 'burgundy'), 'burgundy');
assert.equal(stFrame.personaId, 'custom');
applyPersona(stFrame, 'vuarbit_frut');
assert.equal(stFrame.settings.frameShape, 'auto', 'applyPersona must restore auto frameShape');
assert.equal(stFrame.settings.frameColor, 'auto', 'applyPersona must restore auto frameColor');

// Bifocal nearAddD=0 stays distance even when looking down
const stNoAdd = createSimState();
updateVisualSetting(stNoAdd, 'nearAddD', 0);
stNoAdd.pitch = -0.5;
updateSimState(stNoAdd, 0.016);
assert.equal(stNoAdd.activeZone, 'distance', 'zero nearAddD must not enter near bifocal zone');

// Glasses nose-slip: zero forward slip when looking up, slips back on steady up-tilt and faster on sharp upward flick
const stSlideUp = createSimState();
stSlideUp.pitch = 0.45;
for (let i = 0; i < 60; i++) {
  updateSimState(stSlideUp, 0.05);
}
assert.equal(stSlideUp.glassesSlide, 0, 'looking up from 0 must not slide glasses down the nose');

const stSlipBackTilt = createSimState();
stSlipBackTilt.glassesSlide = 0.6;
stSlipBackTilt.pitch = 0.65;
for (let i = 0; i < 40; i++) {
  updateSimState(stSlipBackTilt, 0.05);
}
assert.ok(stSlipBackTilt.glassesSlide < 0.56, `steady upward head tilt should slip glasses back, got ${stSlipBackTilt.glassesSlide}`);

const stSlipBackFlick = createSimState();
stSlipBackFlick.glassesSlide = 0.6;
stSlipBackFlick.pitch = 0.25;
stSlipBackFlick.gazeVelY = 4.5;
for (let i = 0; i < 5; i++) {
  updateSimState(stSlipBackFlick, 0.04);
}
assert.ok(stSlipBackFlick.glassesSlide < 0.48, `sharp upward head flick must slip glasses back noticeably, got ${stSlipBackFlick.glassesSlide}`);

const stFlickLookingDown = createSimState();
stFlickLookingDown.glassesSlide = 0.6;
stFlickLookingDown.pitch = -0.45;
stFlickLookingDown.gazeVelY = 5.5;
for (let i = 0; i < 5; i++) {
  updateSimState(stFlickLookingDown, 0.04);
}
assert.ok(stFlickLookingDown.glassesSlide >= 0.6, `upward flick while head looks down must not move glasses up, got ${stFlickLookingDown.glassesSlide}`);

const stFlickEyeUpHeadDown = createSimState();
stFlickEyeUpHeadDown.glassesSlide = 0.6;
stFlickEyeUpHeadDown.pitch = 0.1;
stFlickEyeUpHeadDown.eyePitch = 0.2;
stFlickEyeUpHeadDown.gazeVelY = 5.5;
for (let i = 0; i < 5; i++) {
  updateSimState(stFlickEyeUpHeadDown, 0.04);
}
assert.ok(stFlickEyeUpHeadDown.glassesSlide >= 0.6, `upward eye glance while head still pitched down must not move glasses up, got ${stFlickEyeUpHeadDown.glassesSlide}`);

const stSlipHoldShift = createSimState();
stSlipHoldShift.glassesSlide = 0.6;
stSlipHoldShift.pitch = 0.65;
stSlipHoldShift.gazeVelY = 4.0;
stSlipHoldShift.glassesSlidingDown = true;
updateSimState(stSlipHoldShift, 0.05);
assert.equal(stSlipHoldShift.glassesSlide, 0.6, 'holding Shift down-slide must not be cancelled by upward slip-back');

const stSlideLevel = createSimState();
stSlideLevel.pitch = 0.0;
for (let i = 0; i < 60; i++) {
  updateSimState(stSlideLevel, 0.05);
}
assert.ok(stSlideLevel.glassesSlide > 0 && stSlideLevel.glassesSlide < 0.01, `upright still creep should stay minimal over 3s, got ${stSlideLevel.glassesSlide}`);

const stSlide = createSimState();
stSlide.pitch = -0.6;
for (let i = 0; i < 60; i++) {
  updateSimState(stSlide, 0.05);
}
assert.ok(stSlide.glassesSlide > 0.04 && stSlide.glassesSlide < 0.12, `aphakic glasses pitched down should slide gently (~55s full), got ${stSlide.glassesSlide}`);
stSlide.glassesOn = false;
updateSimState(stSlide, 0.016);
assert.equal(stSlide.glassesSlide, 0, 'removing glasses must reset glassesSlide');

// Sub-15 cm binocular convergence strain builds fatigue faster than normal distance; ultra-close held triggers stenopeic squint
const stNearBinoc = createSimState();
stNearBinoc.focusDistM = 0.12;
stNearBinoc.holding = 'pencil';
stNearBinoc.heldOffset = { x: 0.029, y: 0, z: 0.10 };
const stFarBinoc = createSimState();
stFarBinoc.focusDistM = 3.8;
for (let i = 0; i < 40; i++) {
  updateSimState(stNearBinoc, 0.05);
  updateSimState(stFarBinoc, 0.05);
}
assert.ok(stNearBinoc.fatigue > stFarBinoc.fatigue + 0.005, 'sub-15 cm binocular viewing must add convergence strain');
assert.ok(stNearBinoc.squint > 0.5, `ultra-close held object must trigger reflex stenopeic squint, got ${stNearBinoc.squint}`);

// Focused MLN produces irregular cycle-to-cycle variation (all finite) with C0 continuity across beat boundaries
const mlnFocC0 = computeMlnAngleDeg({ dxDeg: 0, dyDeg: 0, vxDegS: 0 }, 0.0, 2.5, 0.0, 1.0, 0.0, 1.0, 1, 0.0);
const mlnFocC1 = computeMlnAngleDeg({ dxDeg: 0, dyDeg: 0, vxDegS: 0 }, 1.0 / 2.5, 2.5, 0.0, 1.0, 0.0, 1.0, 1, 0.0);
const mlnBeforeBoundary = computeMlnAngleDeg({ dxDeg: 0, dyDeg: 0, vxDegS: 0 }, 0.9999 / 2.5, 2.5, 0.0, 1.0, 0.0, 1.0, 1, 0.0);
const mlnAfterBoundary = computeMlnAngleDeg({ dxDeg: 0, dyDeg: 0, vxDegS: 0 }, 1.0001 / 2.5, 2.5, 0.0, 1.0, 0.0, 1.0, 1, 0.0);
assertFiniteNumber(mlnFocC0.dxDeg, 'mlnFocC0.dxDeg');
assertFiniteNumber(mlnFocC1.dxDeg, 'mlnFocC1.dxDeg');
assert.notEqual(mlnFocC0.dxDeg, mlnFocC1.dxDeg, 'focused MLN beats should vary irregularly across cycles');
assert.ok(
  Math.abs(mlnBeforeBoundary.dxDeg - mlnAfterBoundary.dxDeg) < 0.02,
  `focused MLN must stay continuous across beat boundary (${mlnBeforeBoundary.dxDeg} -> ${mlnAfterBoundary.dxDeg})`
);

// Resting (eyesClosed) ignores monocular occlusion and keeps Focused-like calm MLN while glasses still obey gravity
const stRest = createSimState();
stRest.eyesClosed = true;
stRest.occlOD = 1.0;
stRest.occlOS = 0.0;
stRest.pitch = -0.6;
for (let i = 0; i < 40; i++) {
  updateSimState(stRest, 0.05);
}
assert.equal(stRest.occlusionLevel, 0, 'closed eyelids must ignore asymmetric monocular occlusion');
assert.ok(stRest.mlnOnlyIntensity < 0.25, `closed-eye MLN must stay Focused-like calm, got ${stRest.mlnOnlyIntensity}`);
assert.ok(stRest.glassesSlide > 0.02, 'glasses pitched down should still obey gravity while resting');

// Pinning glasses (Space hold) prevents gravity slide and raises peripheral hand grip
const stPin = createSimState();
stPin.pitch = -0.6;
stPin.glassesPinned = true;
for (let i = 0; i < 40; i++) {
  updateSimState(stPin, 0.05);
}
assert.equal(stPin.glassesSlide, 0, 'pinned glasses must not slide down while craning');
assert.ok(stPin.glassesHand > 0.95, `pinning glasses must raise peripheral hand grip, got ${stPin.glassesHand}`);
stPin.glassesPinned = false;
for (let i = 0; i < 40; i++) {
  updateSimState(stPin, 0.05);
}
assert.ok(stPin.glassesHand < 0.05, `releasing Space must lower peripheral hand grip, got ${stPin.glassesHand}`);

// Custom profile URL encode/decode + sanitization + applyCustomProfile
assert.equal(sanitizeCustomName('  My\n\tEyes  '), 'My Eyes');
assert.equal(sanitizeCustomName('   '), 'Custom');
assert.equal(sanitizeCustomName('1234567890123456789012345').length, 20);
assert.equal(decodeCustomProfileParams(''), null);
assert.equal(decodeCustomProfileParams('?foo=bar&name=OnlyName'), null, 'URL without any visual setting must return null');

const customSettings = sanitizeVisualSettings({
  ...getPersonaById('normal').settings,
  lensProfile: 'single_vision',
  lensPowerD: -4.5,
  myopiaD: 4.5,
  astigmatismD: 1.75,
  astigmatismAxisDeg: 140,
  lensCylD: 1.75,
  lensAxisDeg: 140,
  frameShape: 'round',
  frameColor: 'gold',
});
const encodedQs = encodeCustomProfileParams(customSettings, {
  name: 'My Prescription',
  sceneId: 'exam_room',
  glassesOn: true,
});
assert.ok(encodedQs.includes('myopiaD=4.5') && !encodedQs.includes('glaucoma='), 'encoded URL must stay compact diff-only');
const decoded = decodeCustomProfileParams(`?${encodedQs}`);
assert.ok(decoded, 'encoded custom profile must decode cleanly');
assert.equal(decoded.name, 'My Prescription');
assert.equal(decoded.sceneId, 'exam_room');
assert.equal(decoded.glassesOn, true);
assert.deepEqual(decoded.settings, customSettings);

// Malicious / out-of-range URL params must clamp safely & drop unknown keys
const dirtyDecoded = decodeCustomProfileParams('?name=<script>&myopiaD=99&glaucoma=-5&lensProfile=hack&scene=evil&glasses=0&injected=1');
assert.ok(dirtyDecoded);
assert.equal(dirtyDecoded.settings.myopiaD, 10, 'URL myopiaD must clamp to max 10');
assert.equal(dirtyDecoded.settings.glaucoma, 0, 'URL glaucoma must clamp to min 0');
assert.equal(dirtyDecoded.sceneId, null, 'invalid URL scene must be ignored');
assert.equal(Object.hasOwn(dirtyDecoded.settings, 'injected'), false);

const stCustom = createSimState();
assert.equal(applyCustomProfile(stCustom, decoded), true);
assert.equal(stCustom.personaId, 'custom');
assert.equal(stCustom.glassesOn, true);
assert.equal(stCustom.settings.myopiaD, 4.5);
assert.equal(stCustom.settings.frameColor, 'gold');

// Built-in preset URL sharing: compact ?preset=<id> + non-default scene/tod/lights/glasses/slot overrides
const rpPreset = getPersonaById('retinitis_pigmentosa');
const rpQs = encodeCustomProfileParams(rpPreset.settings, {
  personaId: 'retinitis_pigmentosa',
  sceneId: 'classroom',
  timeOfDay: 'sunny',
  lightsOn: true,
  glassesOn: false,
});
assert.equal(rpQs, 'preset=retinitis_pigmentosa', 'default built-in preset must encode as single ?preset=<id> param');
const rpDecoded = decodeCustomProfileParams(`?${rpQs}`);
assert.ok(rpDecoded);
assert.equal(rpDecoded.personaId, 'retinitis_pigmentosa');
assert.equal(rpDecoded.sceneId, null);
assert.equal(rpDecoded.timeOfDay, null);
assert.equal(rpDecoded.lightsOn, null);
assert.deepEqual(rpDecoded.settings, rpPreset.settings);

const drNightQs = encodeCustomProfileParams(getPersonaById('diabetic_retinopathy').settings, {
  personaId: 'diabetic_retinopathy',
  sceneId: 'bus_stop',
  timeOfDay: 'night',
  lightsOn: false,
  glassesOn: false,
});
assert.equal(drNightQs, 'preset=diabetic_retinopathy&scene=bus_stop&tod=night&lights=0');
const drNightDecoded = decodeCustomProfileParams(`?${drNightQs}`);
assert.equal(drNightDecoded.personaId, 'diabetic_retinopathy');
assert.equal(drNightDecoded.sceneId, 'bus_stop');
assert.equal(drNightDecoded.timeOfDay, 'night');
assert.equal(drNightDecoded.lightsOn, false);

const grantNearQs = encodeCustomProfileParams(getPersonaById('vuarbit_grant').settings, {
  personaId: 'vuarbit_grant',
  sceneId: 'computer',
  timeOfDay: 'dusk',
  lightsOn: true,
  glassesOn: true,
  glassesSlot: 'near',
});
assert.equal(grantNearQs, 'preset=vuarbit_grant&scene=computer&tod=dusk&slot=near');
const grantNearDecoded = decodeCustomProfileParams(`?${grantNearQs}`);
assert.equal(grantNearDecoded.personaId, 'vuarbit_grant');
assert.equal(grantNearDecoded.glassesOn, true);
assert.equal(grantNearDecoded.glassesSlot, 'near');
assert.equal(grantNearDecoded.sceneId, 'computer');
assert.equal(grantNearDecoded.timeOfDay, 'dusk');

const myopiaOnQs = encodeCustomProfileParams(getPersonaById('myopia').settings, {
  personaId: 'myopia',
  glassesOn: true,
});
assert.equal(myopiaOnQs, 'preset=myopia&glasses=1', 'non-default glasses toggle on built-in preset must encode glasses=1');
assert.equal(decodeCustomProfileParams(`?${myopiaOnQs}`).glassesOn, true);

// Tweaked preset falls back to diff-only custom encoding (never lies about preset id)
const tweakedRp = sanitizeVisualSettings({ ...rpPreset.settings, retinitisPigmentosa: 0.95 });
const tweakedRpQs = encodeCustomProfileParams(tweakedRp, {
  personaId: 'retinitis_pigmentosa',
  sceneId: 'classroom',
  timeOfDay: 'night',
  lightsOn: false,
});
assert.ok(!tweakedRpQs.includes('preset=') && tweakedRpQs.includes('retinitisPigmentosa=0.95') && tweakedRpQs.includes('tod=night') && tweakedRpQs.includes('lights=0'));
const tweakedDecoded = decodeCustomProfileParams(`?${tweakedRpQs}`);
assert.equal(tweakedDecoded.personaId, 'custom');
assert.equal(tweakedDecoded.settings.retinitisPigmentosa, 0.95);
assert.equal(tweakedDecoded.timeOfDay, 'night');
assert.equal(tweakedDecoded.lightsOn, false);

// Unknown/malicious preset & lighting params must be rejected/ignored safely
assert.equal(decodeCustomProfileParams('?preset=evil_xss&tod=midnight&lights=maybe&slot=admin'), null);
const badOverride = decodeCustomProfileParams('?preset=glaucoma&tod=hack&lights=maybe&slot=admin');
assert.equal(badOverride.personaId, 'glaucoma');
assert.equal(badOverride.timeOfDay, null);
assert.equal(badOverride.lightsOn, null);

// Custom IOL profile preserves glassesSlot through encode -> decode -> applyCustomProfile
const customIol = sanitizeVisualSettings({ ...getPersonaById('vuarbit_grant').settings, vodAcuity: 0.85 });
const customIolQs = encodeCustomProfileParams(customIol, { glassesOn: true, glassesSlot: 'intermediate' });
const customIolDecoded = decodeCustomProfileParams(`?${customIolQs}`);
const stCustomIol = createSimState();
assert.equal(applyCustomProfile(stCustomIol, customIolDecoded), true);
assert.equal(stCustomIol.glassesSlot, 'intermediate');

// applyPersona resets glassesSlide, glassesPinned, squint & restores Focused on Vuarbit 1994
stNearBinoc.glassesSlide = 0.8;
stNearBinoc.glassesPinned = true;
applyPersona(stNearBinoc, 'vuarbit_frut');
assert.equal(stNearBinoc.glassesSlide, 0, 'applyPersona must reset glassesSlide');
assert.equal(stNearBinoc.glassesPinned, false, 'applyPersona must reset glassesPinned');
assert.equal(stNearBinoc.squint, 0, 'applyPersona must reset squint');
assert.equal(stNearBinoc.focusing, true, 'applyPersona vuarbit_frut must start Focused');

// Shared toggleCompareNormal (V) and toggleGlasses (Z) helpers keep keyboard & drawer behavior identical
const stToggle = createSimState();
stToggle.fatigue = 0.6;
stToggle.focusing = false;
stToggle.focusStrength = 0;
assert.equal(toggleCompareNormal(stToggle), true, 'toggleCompareNormal enters Normal Compare');
assert.equal(stToggle.fatigue, 0.05, 'toggleCompareNormal resets fatigue');
assert.equal(toggleCompareNormal(stToggle), false, 'toggleCompareNormal exits Normal Compare');
assert.equal(stToggle.focusing, true, 'exiting Normal Compare restores Focused on suppression persona');
assert.equal(stToggle.focusStrength, 1);

stToggle.glassesSlide = 0.7;
assert.equal(toggleGlasses(stToggle), false, 'toggleGlasses turns glasses off');
assert.equal(toggleGlasses(stToggle), true, 'toggleGlasses turns glasses back on');
assert.equal(stToggle.glassesSlide, 0, 'putting glasses on resets slide');
assert.ok(stToggle.glassesBounce < 0, 'putting glasses on sets tactile bounce');

// P5: Vuarbit Grant (Adult Monofocal Pseudophakic IOL) & 3-glasses cycle (Distance -> Computer 65cm -> Reading +2.5 OTC -> Off)
assert.deepEqual(IOL_GLASSES_SLOTS, ['distance', 'intermediate', 'near', 'off']);
const stGrant = createSimState();
assert.equal(applyPersona(stGrant, 'vuarbit_grant'), true);
assert.equal(stGrant.personaId, 'vuarbit_grant');
assert.equal(stGrant.glassesOn, true);
assert.equal(stGrant.glassesSlot, 'distance');
assert.equal(hasSuppressionMechanics(stGrant.settings), true, 'Vuarbit Grant retains MLN & diplopia suppression mechanics');

const iolDist = resolveIolGlassesOptics(stGrant.settings, 'distance', true);
assert.equal(iolDist.lensPowerD, -1.0);
assert.equal(iolDist.lensCylD, 2.0, 'Custom distance pair must apply 2.00 D toric cylinder');
assert.equal(iolDist.osResidualCylD, 0.0, 'Custom distance pair neutralizes OS -1.50 D cylinder');
assert.equal(iolDist.domNetFocusD, 0.0, 'Distance -1.0 D neutralizes OD -1.0 D residual to infinity');
assert.equal(iolDist.osNetFocusD, 0.0, 'Custom distance pair neutralizes OS -1.75 D residual');
assert.equal(iolDist.focalDistM, Infinity);
assert.equal(iolDist.frameShape, 'rounded_rect');
assert.equal(iolDist.frameColor, 'navy');

const iolComp = resolveIolGlassesOptics(stGrant.settings, 'intermediate', true);
assert.equal(iolComp.lensPowerD, 0.0, 'Computer pair (+1.0 D add over -1.0 D) = 0.00 D OD sphere (-0.75 D OS sphere)');
assert.equal(iolComp.lensCylD, 2.0, 'Custom computer pair retains 2.00 D toric cylinder');
assert.equal(iolComp.osResidualCylD, 0.0, 'Custom computer pair neutralizes OS cylinder');
assert.equal(iolComp.domNetFocusD, 1.0, 'Computer pair OD net focus matches bare -1.0 D sphere (1.0 m)');
assert.equal(iolComp.osNetFocusD, 1.0, 'Computer pair OS -0.75 D sphere matches OD focal plane');
assert.equal(iolComp.osExtraMyopiaD, 0.0, 'Custom computer pair matches OS residual');
assert.equal(iolComp.frameShape, 'rect');
assert.equal(iolComp.frameColor, 'charcoal');

const iolNear = resolveIolGlassesOptics(stGrant.settings, 'near', true);
assert.equal(iolNear.lensPowerD, 3.5, 'OTC reading pair uses +3.50 D sphere both eyes');
assert.equal(iolNear.lensCylD, 0.0, 'OTC reading glasses must have zero astigmatism correction');
assert.equal(iolNear.osResidualCylD, 1.5, 'OTC reading glasses leave OS -1.50 D cylinder uncorrected');
assert.ok(Math.abs(iolNear.focalDistM - 0.20) < 1e-4, `OTC +3.50 D optimal Conoid focus must be 20 cm, got ${iolNear.focalDistM}`);
assert.equal(iolNear.osNetFocusD, 5.25, 'OTC equal lenses preserve 0.75 D OD/OS residual difference');
assert.equal(iolNear.frameShape, 'half_eye');
assert.equal(iolNear.frameColor, 'burgundy');

const iolOff = resolveIolGlassesOptics(stGrant.settings, 'off', false);
assert.equal(iolOff.glassesOn, false);
assert.equal(iolOff.lensCylD, 0.0);
assert.equal(iolOff.osResidualCylD, 1.5, 'Bare IOL leaves OS -1.50 D cylinder uncorrected');
assert.equal(iolOff.domNetFocusD, 1.0, 'Bare IOL OD residual sphere is -1.00 D');
assert.equal(iolOff.osNetFocusD, 1.75, 'Bare IOL OS residual sphere is -1.75 D');
assert.ok(Math.abs(iolOff.focalDistM - 2 / 3) < 1e-4, `Bare IOL OD Conoid best focus expected ~67 cm, got ${iolOff.focalDistM}`);
assert.equal(SETTING_SPECS.astigmatismAxisDeg.step, 1, 'Astigmatism axis slider must support 1 deg precision (e.g. 123 deg)');
assert.equal(SETTING_SPECS.lensAxisDeg.step, 1, 'Glasses axis slider must support 1 deg precision');

// Grant optical defocus strain: wearing distance glasses while reading at 25 cm fatigues faster than matching OTC readers
const stGrantWrong = createSimState();
applyPersona(stGrantWrong, 'vuarbit_grant');
stGrantWrong.glassesSlot = 'distance';
stGrantWrong.focusDistM = 0.25;
const stGrantMatch = createSimState();
applyPersona(stGrantMatch, 'vuarbit_grant');
stGrantMatch.glassesSlot = 'near';
stGrantMatch.focusDistM = 0.20;
for (let i = 0; i < 40; i++) {
  updateSimState(stGrantWrong, 0.05);
  updateSimState(stGrantMatch, 0.05);
}
assert.ok(stGrantWrong.fatigue > stGrantMatch.fatigue + 0.002, 'wrong-distance IOL glasses must add defocus fatigue strain');

// Z cycle on Vuarbit Grant: distance -> intermediate -> near -> off -> distance
updateSimState(stGrant, 0.016);
assert.equal(stGrant.activeZone, 'distance');
assert.equal(toggleGlasses(stGrant), true);
assert.equal(stGrant.glassesSlot, 'intermediate');
updateSimState(stGrant, 0.016);
assert.equal(stGrant.activeZone, 'intermediate');
assert.equal(toggleGlasses(stGrant), true);
assert.equal(stGrant.glassesSlot, 'near');
updateSimState(stGrant, 0.016);
assert.equal(stGrant.activeZone, 'near');
assert.equal(toggleGlasses(stGrant), false);
assert.equal(stGrant.glassesSlot, 'off');
updateSimState(stGrant, 0.016);
assert.equal(stGrant.activeZone, 'uncorrected');
assert.equal(toggleGlasses(stGrant), true);
assert.equal(stGrant.glassesSlot, 'distance');

// Switching lensProfile from +13 D aphakia to pseudophakic_iol resets power/myopia/slot cleanly
const stSwitchIol = createSimState();
assert.equal(updateVisualSetting(stSwitchIol, 'lensProfile', 'pseudophakic_iol'), 'pseudophakic_iol');
assert.equal(stSwitchIol.glassesOn, true);
assert.equal(stSwitchIol.glassesSlot, 'distance');
assert.equal(stSwitchIol.settings.lensPowerD, -1.0);
assert.equal(stSwitchIol.settings.myopiaD, 1.0);
assert.equal(stSwitchIol.settings.nearAddD, 4.0);

// Verify GLSL IOL fixed focal plane, over-minus accommodation cap, OD/OS acuity & cylinder invariants
assert.ok(fragSrc.includes('uIolHalo') && fragSrc.includes('uOsExtraMyopiaD') && fragSrc.includes('uOsResidualCylD'), 'vision.frag.glsl must define IOL halo & OS residual sphere/cyl uniforms');
assert.ok(fragSrc.includes('isIol > 0.5 ? 0.0'), 'vision.frag.glsl must enforce zero accommodation on monofocal IOL');
assert.ok(fragSrc.includes('effAccAmp') && fragSrc.includes('min(accAmp, 1.5)'), 'vision.frag.glsl must cap involuntary over-minus accommodation so -12 D on -6 D myopia blurs');
assert.ok(!fragSrc.includes('inNonDomOnly * isAphakic'), 'left-lens non-dominant acuity blur must also apply to Vuarbit Grant IOL');
assert.ok(!fragSrc.includes('mix(0.22, 0.52'), 'non-dominant OS acuity blur must not be slashed to 22%-52%');
assert.ok(fragSrc.includes('binocOsBlur') && fragSrc.includes('mix(binocOsBlur, uAcuityBlurNonDom, max(domBlocked, inNonDomOnly))'), 'diplopia must stay crisp in dominant lens while keeping left-only lens & monocular OS at true VOS 0.15 blur');
assert.ok(fragSrc.includes('max(isoBlurOS, (isoBlurOD + astBlurOD * 0.55) * (1.0 - domBlocked))'), 'binocular fake non-dominant image must never render sharper than dominant eye');
assert.ok(fragSrc.includes('smoothstep(0.010, 0.022, remIsoBlur)'), 'heavyBlurMix must check quadrature remainder remIsoBlur >= 0.010 UV so VOS 0.15 and 20/400 never get swallowed by +13 D tBlurOD fog');
assert.ok(
  fragSrc.includes('uniform sampler2D tAcuityOD;') &&
    fragSrc.includes('uniform float uAcuityRtBlur;') &&
    fragSrc.includes('sqrt(max(0.0, isoBlurOD * isoBlurOD - bakedAcuityOD * bakedAcuityOD))') &&
    fragSrc.includes('float neuralPool = neuralMix * (1.0 - bokehFlat);') &&
    fragSrc.includes('float diskSeed = mix(angleSeed, 0.0, neuralPool);') &&
    !fragSrc.includes('applyNeuralContrast') &&
    !fragSrc.includes('applyLowVisionHorizon') &&
    !fragSrc.includes('flatMacroBg'),
  'vision.frag.glsl must use angularly-invariant MAR-scaled separable tAcuityOD + quadrature remainder (no depth horizon wall or flat-chart-only gradient gate)'
);
{
  // Exact physical Gaussian quadrature MAR scaling (doubling Snellen denominator doubles angular blur uniformly across all scenes)
  const b005 = computeAcuityBlurUV(0.05);
  const b010 = computeAcuityBlurUV(0.10);
  const b015 = computeAcuityBlurUV(0.15);
  const b020 = computeAcuityBlurUV(0.20);
  const b025 = computeAcuityBlurUV(0.25);
  const b050 = computeAcuityBlurUV(0.50);
  const ratio400to200 = b005 / b010;
  const ratio200to100 = b010 / b020;
  assert.ok(ratio400to200 > 1.98 && ratio400to200 < 2.03, `20/400 to 20/200 blur ratio must be ~2.00x (got ${ratio400to200.toFixed(3)})`);
  assert.ok(ratio200to100 > 2.00 && ratio200to100 < 2.06, `20/200 to 20/100 blur ratio must follow quadrature ~2.03x (got ${ratio200to100.toFixed(3)})`);
  // Separable perceptual acuity pass activates for <= 0.25 acuity (Albinism/Achromatopsia/Low Vision/20/400) with 0 extra passes on >= 0.50 presets
  for (const id of ['vuarbit_frut', 'vuarbit_grant', 'normal', 'glaucoma', 'amd', 'cataracts', 'diabetic_retinopathy', 'retinitis_pigmentosa', 'deuteranopia', 'myopia', 'astigmatism', 'presbyopia']) {
    const p = getPersonaById(id);
    assert.ok(computeAcuityBlurUV(p.settings.vodAcuity) < ACUITY_RT_MIN_BLUR, `${id} OD acuity (${p.settings.vodAcuity}) must skip separable acuity pass`);
  }
  assert.ok(b050 < ACUITY_RT_MIN_BLUR && b025 >= ACUITY_RT_MIN_BLUR && b015 >= ACUITY_RT_MIN_BLUR && b010 >= ACUITY_RT_MIN_BLUR && b005 >= ACUITY_RT_MIN_BLUR, 'separable acuity pass threshold must separate >= 0.50 from <= 0.25 presets');
  // Direct behavioral verification of computeAcuityPassParams across mobile, 720p, 1080p, 4K, and Quest 3 WebXR FOV
  for (const [label, w, h, fov] of [
    ['mobile 360p', 740, 360, 1.0],
    ['720p', 1280, 720, 1.0],
    ['1080p', 1920, 1080, 1.0],
    ['4K', 3840, 2160, 1.0],
    ['Quest VR', 1680, 1760, 1.85],
  ]) {
    assert.equal(computeAcuityPassParams(w, h, b050, fov).active, false, `${label}: 0.50 acuity must skip separable pass`);
    for (const [aLabel, blur] of [['0.25', b025], ['0.10', b010], ['0.05', b005]]) {
      const p = computeAcuityPassParams(w, h, blur, fov);
      assert.equal(p.active, true, `${label} @ ${aLabel} must activate separable acuity pass`);
      assert.ok(p.stepUV > 0 && Number.isFinite(p.stepUV), `${label} @ ${aLabel} stepUV must be positive finite`);
      assert.ok(p.stepUV * p.acH <= 1.15, `${label} @ ${aLabel} Nyquist step (${(p.stepUV * p.acH).toFixed(2)} tx) must stay <= 1.15 texels`);
    }
  }
  // VR wide FOV must shrink angular UV step proportionally to 1 / fovScale vs 2D at matched acuity
  const p2d = computeAcuityPassParams(1920, 1080, b010, 1.0);
  const pXr = computeAcuityPassParams(1680, 1760, b010, 1.85);
  assert.ok(Math.abs((p2d.stepUV / pXr.stepUV) - 1.85) < 0.08, 'VR stepUV must scale inversely with fovScale');
  const opticsSrcAcuity = fs.readFileSync(new URL('../src/optics.js', import.meta.url), 'utf8');
  assert.ok(
    opticsSrcAcuity.includes('function bakeAcuityIfNeeded(') &&
      opticsSrcAcuity.includes('computeAcuityPassParams(') &&
      opticsSrcAcuity.includes('ALBINISM_ACUITY_FLOOR = 0.0085') &&
      fragSrc.includes('uAlbinism * uAlbinism * 0.0085') &&
      opticsSrcAcuity.includes('uniform float uPerceptual;') &&
      opticsSrcAcuity.includes('uniform float uDecodeSqrt;') &&
      opticsSrcAcuity.includes('acuityPair.h?.dispose()') &&
      opticsSrcAcuity.includes('xrAcuityPair.h?.dispose()'),
    'optics.js must share bakeAcuityIfNeeded across 2D & WebXR, stay synced on albinism floor, and dispose lazy targets'
  );
}
assert.ok(fragSrc.includes('effAccAmp + residualAstigD * 0.5'), 'minus-cylinder astigmatism must include Conoid of Sturm best-focus band');
assert.ok(fragSrc.includes('fineBlurUV + astBlurUV + motionSmearUV'), 'blurDrive must include astBlurUV so 0.25 D astigmatism is not skipped');
assert.ok(fragSrc.includes('exp(-2.2 * r * r)') && fragSrc.includes('bokehFlat'), 'sampleOD must use Gaussian weights for intrinsic acuity blur and flat CoC for 3D defocus');
assert.ok(fragSrc.includes('achromMix') && fragSrc.includes('dazAdd'), 'achromatopsia must keep photostress dazzle and scotopic tint strictly monochrome');
assert.ok(fragSrc.includes('photoDrive = max(uAlbinism, achromPhoto)'), 'achromatopsia photophobia must decouple from uAlbinism');
assert.ok(fragSrc.includes('applyClosedEyelidConditions(innerLidLin') && fragSrc.includes('applyMachadoCvdLinear(lidLin)'), 'closed eyelids (R) must apply ocular pathologies and Machado CVD/achromatopsia');
assert.ok(fragSrc.includes('smoothstep(0.85, 2.20, linLumaOS)'), 'osGlareBreak must trigger only on true HDR lights, not SDR chalk/faces on dark backgrounds');
assert.ok(fragSrc.includes('domAdv') && fragSrc.includes('nonDomAdv') && fragSrc.includes('samplePlanarVergSlope') && fragSrc.includes('(1.0 - domBlocked) * nonDomOpen'), 'diplopia must use Levelt contour-dominance, 2D planar-vergence foreground step & occlusion-gated overlap confusion');
assert.ok(!fragSrc.includes('tunnelMask * 0.96'), 'RP dead outer retina must reach full 1.0 blackout so HDR lights never bleed through');
assert.ok(fragSrc.includes('rpBorder') && fragSrc.includes('uCvdType < 3.5'), 'shader must include RP border photopsia and achromatopsia CVD');
assert.ok(SETTING_SPECS.cvdType.values.includes('achromatopsia'), 'cvdType must support achromatopsia');
const carSceneSrc = fs.readFileSync(new URL('../src/scene/car_passenger.js', import.meta.url), 'utf8');
const controlsSrc = fs.readFileSync(new URL('../src/controls.js', import.meta.url), 'utf8');
const settingsSrc = fs.readFileSync(new URL('../src/settings.js', import.meta.url), 'utf8');
assert.ok(carSceneSrc.includes('createWetStreakRibbon') && carSceneSrc.includes('polygonOffset: true'), 'car wet reflections must conform to road spline with polygonOffset');
assert.ok(carSceneSrc.includes('normalBias'), 'car sunLight shadow must set normalBias to prevent grazing self-shadow acne');
assert.ok(carSceneSrc.includes('sunTarget') && carSceneSrc.includes('horizonPivot.updateMatrixWorld(true)'), 'car sunLight must target ahead of car and sync horizon matrix before reading sun direction');
assert.ok(carSceneSrc.includes('computeEmbankmentY') && carSceneSrc.includes('worldDirty'), 'car scene must align roadside props to embankment slope and skip ribbon updates while paused');
assert.ok(carSceneSrc.includes('dashBounceLight') && carSceneSrc.includes('cabinSweepColor') && !carSceneSrc.includes('streetLampMat'), 'car scene must provide night cabin fill + dynamic headlight/house sweep without highway streetlights');
const downtownSceneSrc = fs.readFileSync(new URL('../src/scene/downtown.js', import.meta.url), 'utf8');
assert.ok(downtownSceneSrc.includes('closedShopTint') && downtownSceneSrc.includes('sm.color.set(closedShopTint)'), 'Bus Stop must darken recessed portico shopfronts when Shop Lights are OFF at dusk/night');
assert.ok(!fragSrc.includes('+ iolHaloOD * 0.16'), 'pseudophakic IOL halo must not inject directional astigmatic streaks when toric glasses cancel cylinder');
assert.ok(
  fragSrc.includes('vec2 userAstDir = vec2(-cos(netAstigAxisRad), sin(netAstigAxisRad));') &&
    fragSrc.includes('vec2 conoidDir = sturmDelta < 0.0 ? vec2(-userAstDir.y, userAstDir.x) : userAstDir;') &&
    fragSrc.includes('vec2 aphakicAxisDir = vec2(-cos(aphakicAxRad), sin(aphakicAxRad));'),
  'Conoid of Sturm must use patient-view TABO mirror (pi - axis) and minus-cylinder power meridian for both Frut and Grant'
);
assert.ok(
  fragSrc.includes('float hoaOS = (uOsResidualCylD > 0.05 ? osOwnHoa : hoaOD)'),
  'OS HOA must use own Sturm conoid'
);
assert.ok(fragSrc.includes('float opticalDefocusBlur = refBlur') && fragSrc.includes('isIol > 0.5 ? (minFocusD + residualAstigD * 0.25)'), 'shader must keep healthy DoF bokeh out of lowAcuityDrop and lock monofocal IOL to fixed Conoid midpoint');
assert.ok(
  fragSrc.includes('clamp(uAccomVerg, 0.0, 7.5)') &&
    fragSrc.includes('normDefocusD * 0.0022 * pupilNorm') &&
    fragSrc.includes('refDefocusD * 0.0022 * pupilScale') &&
    fragSrc.includes('osRefDefocusD * 0.0022 * pupilScale'),
  'Compare (V) DoF must match Normal Vision OD/OS refractive CoC scale & near-point clamp'
);
assert.ok(
  fragSrc.includes('dot(disk, astDir)') &&
    fragSrc.includes('dot(disk, perpDir)') &&
    fragSrc.includes('length(vec2(baseAcuityBlur, opticalBlurTotal))') &&
    fragSrc.includes('(fineBlurUV + astBlurUV) > 0.0035') &&
    fragSrc.includes('isIol > 0.5 ? (osMinFocusD + uOsResidualCylD * 0.25)'),
  'sampleOD must project astigmatism onto orthonormal (astDir, perpDir) basis, include astBlurUV in 16-tap threshold, combine acuity/defocus in quadrature, and lock OS monofocal IOL focus'
);
assert.ok(fragSrc.includes('wideAlb'), 'albinism glare must use wide blurred bright-scene scatter instead of lifting pitch-black shadows');
const examSceneSrc = fs.readFileSync(new URL('../src/scene/exam_room.js', import.meta.url), 'utf8');
assert.ok(examSceneSrc.includes('glareFlux'), 'exam room glare lamp must contribute to state.eyelidLight');
const onKeyDownSrc = controlsSrc.slice(controlsSrc.indexOf('const onKeyDown ='));
assert.ok(
  onKeyDownSrc.indexOf("e.code === 'KeyM'") > 0 &&
    onKeyDownSrc.indexOf("e.code === 'KeyM'") < onKeyDownSrc.indexOf('if (state.settingsOpen) return;'),
  'M must mute tinnitus even when Pause/Settings drawer is open'
);
assert.ok(
  onKeyDownSrc.indexOf("e.code === 'KeyF'") > 0 &&
    onKeyDownSrc.indexOf("e.code === 'KeyF'") < onKeyDownSrc.indexOf('if (state.settingsOpen) return;'),
  'F must toggle Focus inside and outside Pause/Settings drawer'
);
assert.ok(onKeyDownSrc.includes("case 'KeyG':"), 'G must grab/place back pickable objects');
assert.ok(!controlsSrc.includes('MAX_PICKUP_ANGLE = 0.38'), 'pickup aim fallback must not use wide 22-deg cone');
assert.ok(settingsSrc.includes("e.code === 'KeyM'") && settingsSrc.includes("e.code === 'KeyF'"), 'settings drawer must let KeyM and KeyF bubble to controls');
assert.ok(!settingsSrc.includes("makeEl('details'"), 'Optics & Binocular Details must stay always expanded (no accordion)');
assert.ok(!settingsSrc.includes('sceneDesc'), 'Scene box must omit redundant scene description paragraph');
assert.ok(!settingsSrc.includes('statusBadge') && !settingsSrc.includes('customNameInput'), 'Settings header must omit redundant profile badge and fake multi-profile name input');
assert.ok(settingsSrc.includes('settings-footer') && settingsSrc.includes('custom-bar'), 'settings drawer must include sticky Language footer and Custom Save/Share bar');
const hudSrc = fs.readFileSync(new URL('../src/hud.js', import.meta.url), 'utf8');
assert.ok(
  hudSrc.includes("makeEl('progress'") &&
    hudSrc.includes('hud-fatigue-chip') &&
    hudSrc.includes('hud-fatigue-pct') &&
    hudSrc.includes('hud-focus-btn') &&
    hudSrc.includes('hud-toast') &&
    hudSrc.includes('hud-diegetic-cue') &&
    hudSrc.includes('hud-mute-btn'),
  'HUD must include frosted fatigue chip, focus button, diegetic cue pill, mute pill, and action toast'
);
assert.ok(!hudSrc.includes('panel.classList.toggle(\'is-hidden\''), 'H key must toggle keymap legend only, keeping top-left status HUD visible');
assert.ok(hudSrc.includes('resting') && hudSrc.includes('reticle.classList.toggle'), 'HUD must hide reticle while resting');
assert.ok(fragSrc.includes('uGlassesHand') && fragSrc.includes('smin('), 'vision.frag.glsl must render smooth smin left-hand silhouette while pinning/sliding glasses');
const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.ok(mainSrc.includes('clearUrlQuery'), 'switching preset or saving custom must clear stale URL query so tab reload does not resurrect old link');
assert.ok(mainSrc.includes('createOpticsRenderer(renderer, sceneApi.scene, waveformData, sceneApi.farClip)'), 'initial scene boot must pass sceneApi.farClip to optics renderer');
const audioSrc = fs.readFileSync(new URL('../src/audio.js', import.meta.url), 'utf8');
assert.ok(audioSrc.includes('0.0018'), 'tinnitus rested baseline must stay gentle (~0.0018) before fatigue buildup');
// Strict uniform parity between src/shaders/vision.frag.glsl and src/optics.js
const opticsSrc = fs.readFileSync(new URL('../src/optics.js', import.meta.url), 'utf8');
const fragUniforms = [...fragSrc.matchAll(/^uniform\s+\w+\s+(\w+);/gm)].map((m) => m[1]).sort();
const optUniformBlock = opticsSrc.slice(opticsSrc.indexOf('const uniforms = {'), opticsSrc.indexOf('const quadGeo'));
const optUniforms = [...optUniformBlock.matchAll(/^\s+(\w+):\s*\{/gm)].map((m) => m[1]).sort();
assert.deepEqual(fragUniforms, optUniforms, 'vision.frag.glsl and optics.js uniforms must stay in exact 1:1 parity');
assert.ok(opticsSrc.includes('DOWN_FRAG') && opticsSrc.includes('downMat.dispose()'), 'optics.js must box-downsample rtOD before quarter-res Gaussian blur and dispose downMat');
assert.ok(fragSrc.includes('uFloaterLag') && fragSrc.includes('uFloaterLagSlow') && fragSrc.includes('edgeSoft') && fragSrc.includes('lumaGate') && fragSrc.includes('retinalVis') && fragSrc.includes('kOnset'), 'floaters must use 2-layer vitreous lag, depth/pupil edge softness, luminance gating, retinal masking, and VDM onset');
assert.ok(fragSrc.includes('isSunglasses') && fragSrc.includes('sunFilter') && fragSrc.includes('shapeWrap'), 'shader must support wrap-around tinted sunglasses filter and albinism glare attenuation');
assert.ok(fragSrc.includes('vec3(0.05, 0.62, 0.33)'), 'achromatopsia must use scotopic rod Purkinje luminance weights');
assert.ok(fragSrc.includes('conoidDir') && fragSrc.includes('powerErrorD'), 'shader must include Conoid of Sturm flip and aphakic lens power error');
assert.ok(fragSrc.includes('aphakicAxRad') && !fragSrc.includes('normalize(mix(vec2(cos(uAstigmatismAxisRad)'), 'aphakic axis blend must interpolate angle directly (zero NaN at 180 deg)');
assert.ok(settingsSrc.includes("key === 'myopiaD' || key === 'presbyopiaD'"), 'settings must disable myopia/presbyopia sliders in aphakic_bifocal profile');
const sceneUtilsSrc = fs.readFileSync(new URL('../src/scene/scene_utils.js', import.meta.url), 'utf8');
assert.ok(sceneUtilsSrc.includes('evalHeldRay') && !controlsSrc.includes('target.x - state.heldOffset.x'), 'held occlusion must raycast held mesh for both eyes and Q/E must move strictly along Z without H/V yank');
assert.ok(computeRoadLighting('sunny', true).fogFar < 114, 'car scene fog.far must stay inside mountainRing radius (114 m) to prevent asset pop-in');
assert.ok(computeAmbientLight('night', true, 'car_passenger') < 0.20, 'car night with streetlights must stay genuinely dark (no indoor ceiling-lamp lux lift)');
assert.equal(computeAmbientLight('sunny', true, 'car_passenger'), 1.0, 'car sunny daylight must reach full 1.0 outdoor ambient');
const stCvdAuto = createSimState();
applyPersona(stCvdAuto, 'normal');
assert.equal(updateVisualSetting(stCvdAuto, 'cvdType', 'achromatopsia'), 'achromatopsia');
assert.equal(stCvdAuto.settings.cvdSeverity, 1.0, 'selecting a CVD type from 0% severity must auto-enable 100% severity');
assert.equal(updateVisualSetting(stCvdAuto, 'cvdType', 'none'), 'none');
assert.equal(stCvdAuto.settings.cvdSeverity, 0.0, 'clearing CVD type to none must reset severity to 0%');

// P5: Mobile Observer Mode touch detection (hybrid touchscreen laptops stay desktop), auto DPR cap & look clamp
assert.equal(detectTouchDevice({ maxTouchPoints: 0, coarsePointer: false, finePointer: true }), false);
assert.equal(detectTouchDevice({ maxTouchPoints: 10, coarsePointer: false, finePointer: true }), false, 'hybrid touchscreen laptop with fine mouse must stay desktop');
assert.equal(detectTouchDevice({ maxTouchPoints: 5, coarsePointer: false, finePointer: false }), true);
assert.equal(detectTouchDevice({ maxTouchPoints: 0, coarsePointer: true, finePointer: false }), true);
const stTouch = createSimState({ maxTouchPoints: 5, coarsePointer: true, finePointer: false });
assert.equal(stTouch.isTouchDevice, true);
assert.equal(computeAutoDprCap({ maxTouchPoints: 5, coarsePointer: true, finePointer: false, minScreenDim: 800 }), 1.25, 'touch devices must auto-cap DPR to 1.25x');
assert.equal(computeAutoDprCap({ maxTouchPoints: 0, coarsePointer: false, finePointer: true, minScreenDim: 500 }), 1.25, 'compact viewports <=640px must auto-cap DPR to 1.25x');
assert.equal(computeAutoDprCap({ maxTouchPoints: 10, coarsePointer: false, finePointer: true, minScreenDim: 1080 }), 1.75, 'desktop & hybrid laptops must auto-cap DPR to 1.75x');
// Quest Browser detection & DPR cap (must not match desktop, Pixel/Android phones, or tablets)
assert.equal(
  detectQuestBrowser({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/34.0 Chrome/128.0 VR Safari/537.36' }),
  true,
  'Quest Browser UA must be detected'
);
assert.equal(
  detectQuestBrowser({ userAgent: 'Mozilla/5.0 (Linux; Android 12L; Quest 3) AppleWebKit/537.36' }),
  true,
  'Quest 3 model token must be detected'
);
assert.equal(
  detectQuestBrowser({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9a) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36' }),
  false,
  'Pixel 9a mobile UA must not match Quest'
);
assert.equal(
  detectQuestBrowser({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1' }),
  false,
  'iPad tablet UA must not match Quest'
);
assert.equal(
  detectQuestBrowser({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36' }),
  false,
  'desktop Chrome UA must not match Quest'
);
assert.equal(
  detectQuestBrowser({ userAgent: 'Mozilla/5.0 (Linux; Android 14; QuestionPhone) AppleWebKit/537.36' }),
  false,
  'substring Question must not match Quest'
);
assert.equal(
  computeAutoDprCap({
    maxTouchPoints: 2,
    coarsePointer: false,
    finePointer: true,
    minScreenDim: 720,
    width: 1280,
    height: 720,
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64; Quest 3S) OculusBrowser/34.0',
  }),
  1.0,
  'Quest Browser default window <=1.15 MP must auto-cap DPR to 1.0x'
);
{
  const bigQuestDpr = computeAutoDprCap({
    maxTouchPoints: 2,
    coarsePointer: false,
    finePointer: true,
    width: 1541,
    height: 997,
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64; Quest 3S) OculusBrowser/34.0',
  });
  assert.ok(
    bigQuestDpr > 0.85 && bigQuestDpr < 0.88 && 1541 * 997 * bigQuestDpr * bigQuestDpr <= 1_150_500,
    `enlarged Quest window must scale DPR down to ~1.15 MP budget (got ${bigQuestDpr})`
  );
  const hugeQuestDpr = computeAutoDprCap({
    width: 3000,
    height: 2000,
    userAgent: 'OculusBrowser/34.0',
  });
  assert.equal(hugeQuestDpr, 0.65, 'huge Quest window DPR must clamp at 0.65 floor');
}
assert.equal(
  detectQuestBrowser({}),
  false,
  'explicit env object without userAgent must not leak global navigator'
);
{
  const opticsSrc = fs.readFileSync(new URL('../src/optics.js', import.meta.url), 'utf8');
  const fragSrc = fs.readFileSync(new URL('../src/shaders/vision.frag.glsl', import.meta.url), 'utf8');
  assert.ok(
    opticsSrc.includes('const isQuest = detectQuestBrowser();') &&
      opticsSrc.includes('const odSamples = isQuest ? 0 : 4;') &&
      opticsSrc.includes('const shadowInterval = isQuest ? 6 : 2;') &&
      opticsSrc.includes('uFastOptics: { value: isQuest ? 1.0 : 0.0 }'),
    'optics.js must gate Quest MSAA-off, shadow throttle, and uFastOptics strictly on detectQuestBrowser()'
  );
  assert.ok(
    fragSrc.includes('uniform float uFastOptics;') &&
      fragSrc.includes('uniform float uXrEye;') &&
      fragSrc.includes('uniform vec2 uProjCenter;') &&
      fragSrc.includes('uniform float uFovScale;') &&
      fragSrc.includes('uniform float uEyeSuppression;') &&
      fragSrc.includes('vec3 sampleScatterBlur(') &&
      !/for\s*\(\s*int\s+\w+\s*=\s*0;\s*\w+\s*<\s*(?:iolTaps|tapCount|streakSteps|comaSteps|osTaps|osStreaks)\b/.test(fragSrc),
    'vision.frag.glsl must declare uFastOptics + WebXR stereo uniforms, share sampleScatterBlur, and keep constant GLSL loop bounds'
  );
  // WebXR stereo projection math, cortical suppression, and Quest Touch stick/snap-turn helpers
  const refTan = Math.tan((62 * Math.PI) / 360);
  const symProj = new Float32Array(16);
  symProj[5] = 1 / refTan;
  const pSym = computeXrProjectionParams(symProj, refTan);
  assert.ok(
    Math.abs(pSym.projCenterX - 0.5) < 1e-6 &&
      Math.abs(pSym.projCenterY - 0.5) < 1e-6 &&
      Math.abs(pSym.fovScale - 1.0) < 1e-6,
    'symmetric 62 deg desktop frustum must map to center (0.5, 0.5) and fovScale 1.0'
  );
  // Asymmetric Quest-like right eye (~96 deg VFOV, wider temporally so m8 > 0 shifts optical axis left of 0.5)
  const asymProj = new Float32Array(16);
  asymProj[5] = 1 / Math.tan((96 * Math.PI) / 360);
  asymProj[8] = 0.14;
  asymProj[9] = -0.04;
  const pAsym = computeXrProjectionParams(asymProj, refTan);
  assert.ok(
    pAsym.fovScale > 1.7 && pAsym.fovScale < 2.0 && pAsym.projCenterX < 0.44 && pAsym.projCenterY > 0.51,
    `asymmetric 96 deg right-eye frustum must scale FOV & shift optical axis nasally (got ${JSON.stringify(pAsym)})`
  );
  assert.deepEqual(computeXrProjectionParams(null), { projCenterX: 0.5, projCenterY: 0.5, fovScale: 1.0 });

  assert.equal(computeXrEyeSuppression(1.0, true, true, false), 0, 'dominant eye must never be suppressed in VR');
  assert.equal(computeXrEyeSuppression(1.0, true, false, true), 0, 'Compare Normal must disable VR eye suppression');
  assert.equal(computeXrEyeSuppression(1.0, false, false, false), 0, 'no diplopia must have zero VR eye suppression');
  assert.ok(
    Math.abs(computeXrEyeSuppression(1.0, true, false, false) - 0.62) < 1e-9 &&
      Math.abs(computeXrEyeSuppression(0.5, true, false, false) - 0.31) < 1e-9,
    'non-dominant strabismic VR eye must smoothly suppress up to 0.62 with focusStrength'
  );

  assert.equal(applyStickDeadzone(0.10), 0, 'stick inside deadzone must return 0');
  assert.equal(applyStickDeadzone(-0.18), 0, 'stick at deadzone edge must return 0');
  assert.ok(Math.abs(applyStickDeadzone(1.0) - 1.0) < 1e-9 && Math.abs(applyStickDeadzone(-1.0) + 1.0) < 1e-9);
  assert.ok(applyStickDeadzone(0.59) > 0.49 && applyStickDeadzone(0.59) < 0.51, 'stick deadzone must rescale smoothly');

  const snapR = stepSnapTurn(0.8, false);
  assert.ok(snapR.latched && snapR.deltaYaw < -0.5, 'right stick push must trigger negative yaw snap-turn and latch');
  const snapHold = stepSnapTurn(0.8, snapR.latched);
  assert.ok(snapHold.latched && snapHold.deltaYaw === 0, 'held right stick must not repeat snap-turn while latched');
  const snapRel = stepSnapTurn(0.1, snapHold.latched);
  assert.ok(!snapRel.latched && snapRel.deltaYaw === 0, 'stick returning inside release threshold must unlatch');
  const snapL = stepSnapTurn(-0.8, snapRel.latched);
  assert.ok(snapL.latched && snapL.deltaYaw > 0.5, 'left stick push must trigger positive yaw snap-turn');

  // Contract checks for WebXR session manager, optics stereo pipeline, main loop, and localized VR keys
  const xrSrc = fs.readFileSync(new URL('../src/xr.js', import.meta.url), 'utf8');
  const xrPanelSrc = fs.readFileSync(new URL('../src/xr_panel.js', import.meta.url), 'utf8');
  const mainSrcXr = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const controlsSrcXr = fs.readFileSync(new URL('../src/controls.js', import.meta.url), 'utf8');
  const sceneUtilsSrcXr = fs.readFileSync(new URL('../src/scene/scene_utils.js', import.meta.url), 'utf8');
  assert.ok(
    xrSrc.includes("isSessionSupported('immersive-vr')") &&
      xrSrc.includes('rigCamera') &&
      xrSrc.includes("addEventListener?.('sessionend', onSessionEnd)") &&
      xrSrc.includes('acquiredSession.end()') &&
      xrSrc.includes('prevHmdYaw += snap.deltaYaw') &&
      xrSrc.includes('state.lightsOn = state.lightsOn === false') &&
      xrSrc.includes('hmdZeroOffset') &&
      xrSrc.includes('setFoveation') &&
      xrSrc.includes('setFramebufferScaleFactor') &&
      xrSrc.includes('computeVrClipFade') &&
      xrSrc.includes('createXrQuickPanel') &&
      xrSrc.includes('vuarbit-xr-laser') &&
      xrSrc.includes('xrOverlayScene') &&
      xrSrc.includes('setUnilateralEyeMode') &&
      xrSrc.includes('lGripChordUsed'),
    'xr.js must probe immersive-vr, use isolated rigCamera, hook sessionend, clean up failed sessions, filter snap-turn gaze velocity, bind Left Stick Click to Lights, zero HMD offset, enable foveation + framebuffer scale, run 6-DoF clipping guard, render pathology-immune xrOverlayScene, wire unilateral eye mode, and support Left Grip + X quick-settings panel'
  );
  const shaderSrcXr = fs.readFileSync(new URL('../src/shaders/vision.frag.glsl', import.meta.url), 'utf8');
  const downtownSrcXr = fs.readFileSync(new URL('../src/scene/downtown.js', import.meta.url), 'utf8');
  const classmatesSrcXr = fs.readFileSync(new URL('../src/scene/classmates.js', import.meta.url), 'utf8');
  assert.ok(
    opticsSrc.includes('function renderXr(dt, state, overlayScene = null)') &&
      opticsSrc.includes('const xrInterval = isCarScene ? 2 : state.sceneId === \'classroom\' ? 30 : 0;') &&
      opticsSrc.includes('renderer.shadowMap.needsUpdate = false;') &&
      opticsSrc.includes('renderer.clearDepth()') &&
      opticsSrc.includes('renderer.render(overlayScene, xrEyeCamera)') &&
      !opticsSrc.includes('renderer.render(overlayScene, eyeCam)') &&
      opticsSrc.includes('uVrClipFade') &&
      opticsSrc.includes('applyEyeClinicalUniforms') &&
      opticsSrc.includes('return { odCamera, render, renderXr, resize, setScene, dispose };'),
    'optics.js must export renderXr with single shared shadow pass, static-scene VR shadow throttling, post-shader overlayScene pass via xrEyeCamera, uVrClipFade, and per-eye clinical uniforms'
  );
  assert.ok(
    shaderSrcXr.includes('sampleFxaaOD(') &&
      shaderSrcXr.includes('xrFrameScale') &&
      shaderSrcXr.includes('texture2D(tEyelid,') &&
      shaderSrcXr.includes('applyClosedEyelidConditions(') &&
      shaderSrcXr.includes('computeGlaucomaMasks(') &&
      shaderSrcXr.includes('evalGlaucomaEye(') &&
      shaderSrcXr.includes('uGlaucomaOther') &&
      shaderSrcXr.includes('supRaphe') &&
      shaderSrcXr.includes('infRaphe') &&
      shaderSrcXr.includes('tempCrescent') &&
      shaderSrcXr.includes('capScotomaTap(') &&
      opticsSrc.includes('resolveGlaucomaViewState(') &&
      opticsSrc.includes('uGlaucomaOther') &&
      shaderSrcXr.includes('evalDrCloud(') &&
      shaderSrcXr.includes('computeRpMasks(') &&
      opticsSrc.includes('rtEyelidV') &&
      downtownSrcXr.includes('fClamp') &&
      classmatesSrcXr.includes('BoxGeometry(0.35, 0.11, 0.172)'),
    'vision.frag.glsl, optics.js, downtown.js, and classmates.js must keep Quest/VR FXAA, VR frame scaling, 24x24 Gaussian tEyelid glow + shared closed-lid pathology masks, asymmetric RNFL glaucoma raphe/temporal-crescent/HDR-safe fill-in, bottom-clamped fermata signpole, and recessed shoulderCap'
  );
  assert.ok(
    mainSrcXr.includes('renderer.setAnimationLoop(frame)') &&
      mainSrcXr.includes('optics.renderXr(dt, state, xr.getOverlayScene())') &&
      mainSrcXr.includes('shouldPauseQuestFlatRender(isQuestBrowser, state)') &&
      !mainSrcXr.includes('questFlatSkip'),
    'main.js must drive frame loop via renderer.setAnimationLoop, pass xr.getOverlayScene() into renderXr, pause Quest 2D flat-panel rendering behind welcome card, and remove questFlatSkip'
  );
  assert.ok(
    controlsSrcXr.includes('hitTestRay') &&
      controlsSrcXr.includes('grabWithRay') &&
      controlsSrcXr.includes('triggerActionWithRay') &&
      sceneUtilsSrcXr.includes("hit.side === 'left'") &&
      xrPanelSrc.includes('hitTestVrPanelUv'),
    'controls.js, scene_utils.js, and xr_panel.js must wire VR laser aiming, VR booklet page-flip fallback, and 3D quick panel'
  );

  // P11: Quest 2D flat-panel welcome-card pause helper
  assert.equal(shouldPauseQuestFlatRender(true, { entered: false, xrPresenting: false, settingsOpen: false }), true);
  assert.equal(shouldPauseQuestFlatRender(true, { entered: true, xrPresenting: false, settingsOpen: false }), false);
  assert.equal(shouldPauseQuestFlatRender(true, { entered: false, xrPresenting: true, settingsOpen: false }), false);
  assert.equal(shouldPauseQuestFlatRender(true, { entered: false, xrPresenting: false, settingsOpen: true }), false);
  assert.equal(shouldPauseQuestFlatRender(false, { entered: false, xrPresenting: false, settingsOpen: false }), false);

  // P11: 6-DoF VR clipping guard math & scene clearance verification
  const carBoxes = [
    { minX: 0.12, maxX: 0.60, minY: 0.45, maxY: 1.32, minZ: 0.37, maxZ: 0.52 },
    { minX: -0.75, maxX: 0.75, minY: 0.45, maxY: 0.95, minZ: -0.95, maxZ: -0.26 },
  ];
  const carBounds = { minX: -0.72, maxX: 0.72, minZ: -0.36, maxZ: 1.15 };
  assert.equal(
    computeVrClipFade({ x: 0.36, y: 1.16, z: 0.16 }, carBounds, carBoxes, { maxY: 1.44 }),
    0,
    'Car Passenger VR seated pose must have zero clipping fade'
  );
  assert.equal(
    computeVrClipFade({ x: 0.36, y: 1.20, z: 0.42 }, carBounds, carBoxes, { maxY: 1.44 }),
    1,
    'Head entering car headrest must reach full fade-to-black'
  );
  const nearHeadrestFade = computeVrClipFade({ x: 0.36, y: 1.16, z: 0.33 }, carBounds, carBoxes, { maxY: 1.44 });
  assert.ok(nearHeadrestFade > 0.1 && nearHeadrestFade < 0.95, 'approaching car headrest must ramp fade smoothly');
  assert.equal(
    computeVrClipFade({ x: 0.36, y: 1.46, z: 0.16 }, carBounds, carBoxes, { maxY: 1.44 }),
    1,
    'Head entering car roof ceiling must fade to black'
  );
  assert.equal(computeVrClipFade({ x: NaN, y: 1, z: 0 }, carBounds, carBoxes), 0, 'non-finite head pose must safely return 0');

  // Verify zero clipping fade at VR seated poses across the remaining 4 scenes
  assert.equal(
    computeVrClipFade(
      { x: -1.92, y: 1.08, z: -0.98 },
      { minX: -3.8, maxX: 3.8, minZ: -4.15, maxZ: 4.2 },
      [
        { minX: -2.93, maxX: -1.57, minY: 0, maxY: 0.73, minZ: -1.65, maxZ: -1.09 },
        { minX: -2.93, maxX: -1.57, minY: 0.52, maxY: 0.86, minZ: -0.81, maxZ: -0.73 },
      ],
      { maxY: 3.15 }
    ),
    0,
    'Classroom VR seated pose must have zero clipping fade'
  );
  assert.equal(
    computeVrClipFade(
      { x: 0.0, y: 1.26, z: 1.75 },
      { minX: -2.20, maxX: 2.20, minZ: -2.30, maxZ: 3.30 },
      [
        { minX: -0.26, maxX: 0.26, minY: 0.55, maxY: 1.40, minZ: 2.04, maxZ: 2.19 },
        { minX: -0.72, maxX: -0.40, minY: 0, maxY: 1.85, minZ: 1.61, maxZ: 1.99 },
      ],
      { maxY: 2.85 }
    ),
    0,
    'Exam Room VR seated pose must have zero clipping fade'
  );
  assert.equal(
    computeVrClipFade(
      { x: -1.82, y: 1.38, z: 0.96 },
      { minX: -4.55, maxX: 11.0, minZ: -13.0, maxZ: 8.0 },
      [{ minX: -2.46, maxX: -2.36, minY: 0.14, maxY: 2.52, minZ: -1.42, maxZ: 2.14 }],
      { maxY: Infinity }
    ),
    0,
    'Bus Stop VR seated pose must have zero clipping fade'
  );
  assert.equal(
    computeVrClipFade(
      { x: 0.0, y: 1.20, z: 0.36 },
      { minX: -2.1, maxX: 2.1, minZ: -1.6, maxZ: 2.2 },
      [
        { minX: -0.72, maxX: 0.72, minY: 0, maxY: 0.74, minZ: -0.60, maxZ: 0.16 },
        { minX: -0.22, maxX: 0.22, minY: 0.74, maxY: 1.16, minZ: -0.58, maxZ: -0.25 },
        { minX: -0.23, maxX: 0.23, minY: 0.55, maxY: 1.00, minZ: 0.53, maxZ: 0.62 },
      ],
      { maxY: 2.75 }
    ),
    0,
    'Computer VR seated pose must have zero clipping fade'
  );

  for (const sceneFile of ['../src/scene.js', '../src/scene/exam_room.js', '../src/scene/car_passenger.js', '../src/scene/downtown.js', '../src/scene/computer.js']) {
    const sSrc = fs.readFileSync(new URL(sceneFile, import.meta.url), 'utf8');
    assert.ok(
      sSrc.includes('vrClipBoxes') && sSrc.includes('vrCeilingY'),
      `${sceneFile} must export vrClipBoxes and vrCeilingY for 6-DoF VR clipping guard`
    );
  }

  // P11: Per-eye asymmetric clinical conditions (OD / OS independent) + URL serialization
  assert.ok(PER_EYE_KEYS.includes('glaucoma') && PER_EYE_KEYS.includes('amd') && PER_EYE_KEYS.includes('cataract') && PER_EYE_KEYS.includes('myopiaD'));
  const asymState = createSimState();
  applyPersona(asymState, 'normal');
  assert.equal(hasAsymmetricEyes(asymState.settings), false);
  updateVisualSetting(asymState, 'cataract', 0.75, 'OS');
  assert.equal(getEyeSetting(asymState.settings, 'cataract', 'OD'), 0);
  assert.equal(getEyeSetting(asymState.settings, 'cataract', 'OS'), 0.75);
  assert.equal(hasAsymmetricEyes(asymState.settings), true);
  updateVisualSetting(asymState, 'myopiaD', 3.5, 'OD');
  assert.equal(getEyeSetting(asymState.settings, 'myopiaD', 'OD'), 3.5);
  assert.equal(getEyeSetting(asymState.settings, 'myopiaD', 'OS'), 0);
  const asymQs = encodeCustomProfileParams(asymState.settings, { personaId: asymState.personaId });
  assert.ok(asymQs.includes('os_cataract=0.75') && asymQs.includes('os_myopiaD=0'), 'URL encoder must serialize differing OS overrides');
  const asymDecoded = decodeCustomProfileParams(`?${asymQs}&os_evil=999`);
  assert.ok(asymDecoded, 'decoder must parse asymmetric URL params');
  assert.equal(getEyeSetting(asymDecoded.settings, 'cataract', 'OD'), 0);
  assert.equal(getEyeSetting(asymDecoded.settings, 'cataract', 'OS'), 0.75);
  assert.equal(getEyeSetting(asymDecoded.settings, 'myopiaD', 'OD'), 3.5);
  assert.equal(getEyeSetting(asymDecoded.settings, 'myopiaD', 'OS'), 0);
  assert.equal(Object.hasOwn(asymDecoded.settings.os || {}, 'evil'), false, 'unknown os_* URL params must be rejected');
  // Re-linking in 'both' mode clears OS override
  updateVisualSetting(asymState, 'cataract', 0.3, 'both');
  updateVisualSetting(asymState, 'myopiaD', 1.0, 'both');
  assert.equal(hasAsymmetricEyes(asymState.settings), false);
  assert.equal(asymState.settings.os, undefined, 'empty os map must be pruned when eyes re-link');
  // Matching OS back to OD also cleans up os override
  updateVisualSetting(asymState, 'amd', 0.6, 'OS');
  assert.equal(hasAsymmetricEyes(asymState.settings), true);
  updateVisualSetting(asymState, 'amd', 0.0, 'OS');
  assert.equal(hasAsymmetricEyes(asymState.settings), false);

  // Unilateral 1-click eye mode (VR quick-settings panel) losslessly switches Both <-> OD only <-> OS only
  const uniState = createSimState();
  for (const bilateralId of ['vuarbit_frut', 'vuarbit_grant', 'normal', 'retinitis_pigmentosa', 'albinism', 'deuteranopia', 'achromatopsia', 'low_vision']) {
    applyPersona(uniState, bilateralId);
    assert.equal(canUseUnilateralEyeMode(uniState.settings), false, `${bilateralId} must disable unilateral OD/OS toggle`);
    assert.equal(setUnilateralEyeMode(uniState, 'OD'), false, `${bilateralId} must reject unilateral mutation`);
  }
  for (const lateralId of ['glaucoma', 'amd', 'cataracts', 'diabetic_retinopathy', 'myopia', 'astigmatism', 'presbyopia']) {
    applyPersona(uniState, lateralId);
    assert.equal(canUseUnilateralEyeMode(uniState.settings), true, `${lateralId} must allow unilateral OD/OS toggle`);
  }
  applyPersona(uniState, 'amd');
  assert.equal(getUnilateralEyeMode(uniState.settings), 'both');
  assert.equal(setUnilateralEyeMode(uniState, 'OD'), true);
  assert.equal(getUnilateralEyeMode(uniState.settings), 'OD');
  assert.equal(getEyeSetting(uniState.settings, 'amd', 'OD'), 0.65);
  assert.equal(getEyeSetting(uniState.settings, 'amd', 'OS'), 0);
  assert.equal(setUnilateralEyeMode(uniState, 'OS'), true);
  assert.equal(getUnilateralEyeMode(uniState.settings), 'OS');
  assert.equal(getEyeSetting(uniState.settings, 'amd', 'OD'), 0);
  assert.equal(getEyeSetting(uniState.settings, 'amd', 'OS'), 0.65);
  assert.equal(setUnilateralEyeMode(uniState, 'both'), true);
  assert.equal(getUnilateralEyeMode(uniState.settings), 'both');
  assert.equal(getEyeSetting(uniState.settings, 'amd', 'OD'), 0.65);
  assert.equal(getEyeSetting(uniState.settings, 'amd', 'OS'), 0.65);
  applyPersona(uniState, 'cataracts');
  assert.equal(setUnilateralEyeMode(uniState, 'OS'), true);
  assert.equal(uniState.settings.vodAcuity, 1.0);
  assert.equal(uniState.settings.vosAcuity, 0.50);
  assert.equal(getEyeSetting(uniState.settings, 'cataract', 'OD'), 0);
  assert.equal(getEyeSetting(uniState.settings, 'cataract', 'OS'), 0.68);
  assert.equal(getUnilateralEyeMode(uniState.settings), 'OS');

  // Behavioral check: 2D binocular vs 2D previewEye vs WebXR glaucoma uniform & dark-adaptation routing
  const bilatGlauc = resolveGlaucomaViewState({ dominantEye: 'OD', glaucoma: 0.55 });
  assert.deepEqual(bilatGlauc, { primary: 0.55, other: 0.55, adaptGlaucoma: 0.55, domIsOS: 0 });
  const uniOsBoth = resolveGlaucomaViewState({ dominantEye: 'OD', glaucoma: 0, os: { glaucoma: 0.7 } }, null, null);
  assert.deepEqual(uniOsBoth, { primary: 0, other: 0.7, adaptGlaucoma: 0.35, domIsOS: 0 });
  const prevOs = resolveGlaucomaViewState({ dominantEye: 'OD', glaucoma: 0, os: { glaucoma: 0.7 } }, 'OS', null);
  assert.deepEqual(prevOs, { primary: 0.7, other: -1, adaptGlaucoma: 0.7, domIsOS: 1 });
  const prevOdWhenDomOs = resolveGlaucomaViewState({ dominantEye: 'OS', glaucoma: 0.4, os: { glaucoma: 0.8 } }, 'OD', null);
  assert.deepEqual(prevOdWhenDomOs, { primary: 0.4, other: -1, adaptGlaucoma: 0.4, domIsOS: 0 });
  const xrOs = resolveGlaucomaViewState({ dominantEye: 'OD', glaucoma: 0.2, os: { glaucoma: 0.9 } }, null, 'OS');
  assert.deepEqual(xrOs, { primary: 0.9, other: -1, adaptGlaucoma: 0.9, domIsOS: 1 });

  // Primary VR severity stepper preserves unilateral OD/OS mode and disables on Normal/Frut/Grant
  for (const fixedId of ['normal', 'vuarbit_frut', 'vuarbit_grant']) {
    applyPersona(uniState, fixedId);
    assert.equal(getPrimarySeverityControl(uniState.settings), null, `${fixedId} must disable single severity stepper`);
  }
  applyPersona(uniState, 'amd');
  setUnilateralEyeMode(uniState, 'OS');
  assert.equal(stepPrimarySeverity(uniState, 1), true);
  assert.equal(getEyeSetting(uniState.settings, 'amd', 'OD'), 0);
  assert.equal(getEyeSetting(uniState.settings, 'amd', 'OS'), 0.75);
  assert.equal(stepPrimarySeverity(uniState, -1), true);
  assert.equal(getEyeSetting(uniState.settings, 'amd', 'OS'), 0.65);
  applyPersona(uniState, 'low_vision');
  assert.equal(stepPrimarySeverity(uniState, 1), true);
  assert.equal(uniState.settings.vodAcuity, 0.05);
  assert.equal(stepPrimarySeverity(uniState, -1), true);
  assert.equal(uniState.settings.vodAcuity, 0.10);
  // Stepping severity on custom asymmetric OD/OS preserves both eyes' difference
  applyPersona(uniState, 'normal');
  updateVisualSetting(uniState, 'cataract', 0.30, 'OD');
  updateVisualSetting(uniState, 'cataract', 0.70, 'OS');
  assert.equal(getUnilateralEyeMode(uniState.settings), 'custom');
  assert.equal(stepPrimarySeverity(uniState, 1), true);
  assert.equal(getEyeSetting(uniState.settings, 'cataract', 'OD'), 0.40);
  assert.equal(getEyeSetting(uniState.settings, 'cataract', 'OS'), 0.80);

  // applyPersona / applyCustomProfile always clear 2D previewEye; isMatchingPersona catches VR Severity/Eyes edits on exit
  uniState.previewEye = 'OS';
  applyPersona(uniState, 'glaucoma');
  assert.equal(uniState.previewEye, null, 'applyPersona must clear stale 2D previewEye');
  assert.equal(isMatchingPersona(uniState), true, 'unmodified preset must match its persona');
  stepPrimarySeverity(uniState, 1);
  assert.equal(isMatchingPersona(uniState), false, 'VR severity edit must make isMatchingPersona false');
  applyPersona(uniState, 'glaucoma');
  setUnilateralEyeMode(uniState, 'OD');
  assert.equal(isMatchingPersona(uniState), false, 'VR unilateral eye edit must make isMatchingPersona false');
  uniState.previewEye = 'OD';
  applyCustomProfile(uniState, { settings: createDefaultVisualSettings(), glassesOn: true });
  assert.equal(uniState.previewEye, null, 'applyCustomProfile must clear stale 2D previewEye');

  // VR booklet trigger must fall through to opposite-side flip when forehead ray hits a non-flippable edge
  const controlsSrcVr = fs.readFileSync(new URL('../src/controls.js', import.meta.url), 'utf8');
  assert.ok(
    controlsSrcVr.includes('if (heldItem.onPrimaryClick(hit, state) || !isVr) return true;'),
    'controls.js triggerPrimaryAction must allow VR opposite-side flip fallback on non-flippable edge hit'
  );

  // VR glasses must not auto-slip on nose during head pitch/flicks (prevents VR frame jitter)
  const vrSlideState = createSimState({ maxTouchPoints: 0, coarsePointer: false, finePointer: true });
  vrSlideState.xrPresenting = true;
  vrSlideState.pitch = -0.6;
  vrSlideState.gazeVel = 3.0;
  for (let i = 0; i < 60; i += 1) updateSimState(vrSlideState, 0.05);
  assert.equal(vrSlideState.glassesSlide, 0, 'glassesSlide must stay locked at 0 while presenting in VR');

  // VR centered stereo grab offset avoids 2D OD rightward bias & nose-close strain
  const vrRestNorm = computeVrHeldRestOffset(0.38, false, false);
  assert.equal(vrRestNorm.x, 0);
  assert.equal(vrRestNorm.z, 0.38);
  const vrRestAph = computeVrHeldRestOffset(0.28, true, true);
  assert.equal(vrRestAph.x, 0);
  assert.equal(vrRestAph.z, 0.28);
  assert.ok(vrRestAph.y < vrRestNorm.y, 'aphakic glasses-on VR rest must drop slightly into lower bifocal');

  // P11: In-VR 3D quick-settings panel UV hit-testing (main + help views) & bidirectional scene cycle
  assert.equal(cycleSceneId('classroom', -1), 'exam_room');
  assert.equal(cycleSceneId('car_passenger', -1), 'classroom');
  for (const btn of VR_PANEL_BUTTONS) {
    const cx = btn.x + btn.w * 0.5;
    const cy = 1.0 - (btn.y + btn.h * 0.5);
    assert.equal(hitTestVrPanelUv(cx, cy, 'main'), btn.id, `hitTestVrPanelUv(main) must resolve ${btn.id} at center`);
  }
  for (const btn of VR_HELP_BUTTONS) {
    const cx = btn.x + btn.w * 0.5;
    const cy = 1.0 - (btn.y + btn.h * 0.5);
    assert.equal(hitTestVrPanelUv(cx, cy, 'help'), btn.id, `hitTestVrPanelUv(help) must resolve ${btn.id} at center`);
  }
  assert.equal(VR_LANG_BUTTONS.length, LANGUAGES.length, 'VR_LANG_BUTTONS must expose one pill per language');
  for (const btn of VR_LANG_BUTTONS) {
    const cx = btn.x + btn.w * 0.5;
    const cy = 1.0 - (btn.y + btn.h * 0.5);
    assert.equal(hitTestVrPanelUv(cx, cy, 'main'), btn.id, `hitTestVrPanelUv(main) must resolve ${btn.id}`);
    assert.equal(hitTestVrPanelUv(cx, cy, 'help'), btn.id, `hitTestVrPanelUv(help) must resolve ${btn.id}`);
  }
  assert.equal(hitTestVrPanelUv(0.01, 0.99, 'main'), null, 'corner margin must return null');
  assert.equal(hitTestVrPanelUv(NaN, 0.5, 'main'), null, 'non-finite UV must return null');

  for (const lang of LANGUAGES) {
    assert.ok(TRANSLATIONS[lang]['hud.vr.enter'], `${lang} must define hud.vr.enter`);
    assert.ok(TRANSLATIONS[lang]['hud.vr.exit'], `${lang} must define hud.vr.exit`);
    assert.ok(TRANSLATIONS[lang]['toast.vrError'], `${lang} must define toast.vrError`);
    assert.ok(TRANSLATIONS[lang]['settings.label.eyeScope'], `${lang} must define settings.label.eyeScope`);
    assert.ok(TRANSLATIONS[lang]['vr.panel.title'], `${lang} must define vr.panel.title`);
    assert.ok(TRANSLATIONS[lang]['vr.panel.severity'], `${lang} must define vr.panel.severity`);
    assert.ok(TRANSLATIONS[lang]['vr.panel.controls'], `${lang} must define vr.panel.controls`);
    assert.ok(TRANSLATIONS[lang]['vr.help.title'], `${lang} must define vr.help.title`);
    assert.ok(TRANSLATIONS[lang]['vr.panel.eyes'], `${lang} must define vr.panel.eyes`);
    assert.ok(TRANSLATIONS[lang]['vr.panel.eyesOD'], `${lang} must define vr.panel.eyesOD`);
    assert.ok(TRANSLATIONS[lang]['vr.panel.eyesOS'], `${lang} must define vr.panel.eyesOS`);
    assert.ok(TRANSLATIONS[lang]['vr.panel.hint'], `${lang} must define vr.panel.hint`);
  }
}
const stDesk = createSimState({ maxTouchPoints: 10, coarsePointer: false, finePointer: true });
assert.equal(stDesk.isTouchDevice, false);

stTouch.mode = 'seated';
stTouch.lean = 0;
applyLookDelta(stTouch, -2000, -2000, 0.0042);
assert.ok(stTouch.yaw <= computeMaxYaw('seated', 0) + 1e-9, 'touch look yaw must obey seated anatomical clamp');
assert.equal(stTouch.pitch, 1.15, 'touch look pitch must obey seated upper clamp');
applyLookDelta(stTouch, NaN, Infinity, NaN);
assertFiniteNumber(stTouch.yaw, 'non-finite look delta must keep yaw finite');
assertFiniteNumber(stTouch.pitch, 'non-finite look delta must keep pitch finite');

// Pointer-lock spike filter rejects Chromium/Linux cursor-warp snaps while keeping normal flicks
assert.deepEqual(filterPointerLockDelta(42, -18), { dx: 42, dy: -18, rejected: false });
assert.deepEqual(filterPointerLockDelta(960, 0), { dx: 0, dy: 0, rejected: true });
assert.deepEqual(filterPointerLockDelta(-1200, 10), { dx: 0, dy: 0, rejected: true });
assert.deepEqual(filterPointerLockDelta(230, 230), { dx: 0, dy: 0, rejected: true });
assert.deepEqual(filterPointerLockDelta(NaN, Infinity), { dx: 0, dy: 0, rejected: false });

// 8. Validate P3/P4/P8/P9 Scene Registry & Exam Room Clinical Calibration Math
assert.equal(SCENES.length, 5, 'must register 5 scenes (classroom, car_passenger, bus_stop, computer, exam_room)');
assert.deepEqual(
  SCENES.map((s) => s.id),
  ['classroom', 'car_passenger', 'bus_stop', 'computer', 'exam_room'],
  'real-world scenes first, clinical exam room last'
);
assert.equal(cycleSceneId('classroom'), 'car_passenger');
assert.equal(cycleSceneId('car_passenger'), 'bus_stop');
assert.equal(cycleSceneId('bus_stop'), 'computer');
assert.equal(cycleSceneId('computer'), 'exam_room');
assert.equal(cycleSceneId('exam_room'), 'classroom');
assert.equal(cyclePersonaId(PERSONAS[0].id, 1), PERSONAS[1].id);
assert.equal(cyclePersonaId(PERSONAS[0].id, -1), PERSONAS[PERSONAS.length - 1].id);
assert.equal(cyclePersonaId(PERSONAS[PERSONAS.length - 1].id, 1), PERSONAS[0].id);
assert.equal(cyclePersonaId('custom', 1), PERSONAS[0].id);
assert.equal(t('en', 'scene.bus_stop.label'), 'Bus Stop');
assert.equal(t('it', 'scene.bus_stop.label'), 'Fermata Bus');
assert.equal(t('nl', 'scene.bus_stop.label'), 'Bushalte');
assert.equal(getSceneById('classroom')?.defaultMode, 'seated');
assert.equal(getSceneById('classroom')?.seatedOnly, false);
assert.equal(getSceneById('exam_room')?.defaultMode, 'seated');
assert.equal(getSceneById('car_passenger')?.defaultMode, 'seated');
assert.equal(getSceneById('car_passenger')?.seatedOnly, true);
assert.equal(getSceneById('bus_stop')?.defaultMode, 'standing');
assert.equal(getSceneById('bus_stop')?.seatedOnly, false);
assert.equal(getSceneById('computer')?.defaultMode, 'seated');
assert.equal(getSceneById('computer')?.seatedOnly, false);
assert.equal(getSceneById('nonexistent_scene'), undefined);

const stScene = createSimState();
assert.equal(stScene.sceneId, 'classroom', 'initial scene must be 1994 classroom');
assert.equal(stScene.glareLightOn, true, 'exam glare lamp starts enabled');
stScene.sceneId = 'exam_room';
stScene.glareLightOn = false;
applyPersona(stScene, 'amd');
assert.equal(stScene.sceneId, 'exam_room', 'applyPersona must preserve active sceneId');
assert.equal(stScene.glareLightOn, false, 'applyPersona must preserve glareLightOn');

// ETDRS 4.00 m angular calibration (5 arcmin for 20/20 -> 5.818 mm; 50 arcmin for 20/200 -> 58.18 mm)
assert.equal(EXAM_VIEW_DISTANCE_M, 4.0);
const h20_20 = computeOptotypeHeightM(1.0, 4.0);
const h20_200 = computeOptotypeHeightM(0.10, 4.0);
assert.ok(Math.abs(h20_20 - 0.0058178) < 1e-5, `20/20 @ 4m expected 5.818 mm, got ${h20_20 * 1000} mm`);
assert.ok(Math.abs(h20_200 - 0.05818) < 2e-4, `20/200 @ 4m expected 58.18 mm, got ${h20_200 * 1000} mm`);
assert.equal(ETDRS_ROWS.length, 12, 'ETDRS chart must define 12 logMAR rows (20/200..20/16)');
for (let i = 0; i < ETDRS_ROWS.length; i++) {
  const row = ETDRS_ROWS[i];
  assert.equal(row.letters.length, 5, `ETDRS row ${row.snellen} must have 5 Sloan letters`);
  for (const ch of row.letters) {
    const glyph = SLOAN_GLYPHS[ch];
    assert.ok(glyph && glyph.length === 5 && glyph.every((r) => r.length === 5), `invalid 5x5 Sloan glyph ${ch}`);
  }
  if (i > 0) {
    assert.ok(row.heightM < ETDRS_ROWS[i - 1].heightM, 'ETDRS letter heights must strictly decrease down chart');
  }
}

// Pelli-Robson 16 triplets: 0.00 -> 2.25 logCS in 0.15 steps, strictly decreasing Weber contrast & rising sRGB ink
assert.equal(PELLI_ROBSON_TRIPLETS.length, 16);
assert.equal(PELLI_ROBSON_TRIPLETS[0].logCS, 0.0);
assert.equal(PELLI_ROBSON_TRIPLETS[15].logCS, 2.25);
assert.ok(Math.abs(computeWeberContrast(0) - 1.0) < 1e-9);
assert.ok(Math.abs(computeWeberContrast(1.0) - 0.1) < 1e-9);
assert.equal(computePelliRobsonInkByte(0.0, 242), 0);
for (let i = 1; i < PELLI_ROBSON_TRIPLETS.length; i++) {
  assert.ok(
    PELLI_ROBSON_TRIPLETS[i].weberContrast < PELLI_ROBSON_TRIPLETS[i - 1].weberContrast,
    'Pelli-Robson Weber contrast must strictly decrease'
  );
  assert.ok(
    PELLI_ROBSON_TRIPLETS[i].inkByte >= PELLI_ROBSON_TRIPLETS[i - 1].inkByte && PELLI_ROBSON_TRIPLETS[i].inkByte <= 242,
    'Pelli-Robson sRGB ink byte must rise monotonically toward chart background'
  );
}

// Amsler grid angular calibration (~19-20 deg total field, ~1 deg/square at 30 cm)
const amslerDeg = computeAmslerAngularDeg(AMSLER_SPEC.gridSizeM, AMSLER_SPEC.testDistM);
const amslerWallDeg = computeAmslerAngularDeg(AMSLER_SPEC.wallGridSizeM, AMSLER_SPEC.wallTestDistM);
assert.ok(amslerDeg > 18.5 && amslerDeg < 19.5, `handheld Amsler @ 30cm expected ~18.92 deg, got ${amslerDeg}`);
assert.ok(Math.abs(amslerDeg - amslerWallDeg) < 0.05, 'wall Amsler must match handheld 20-deg angular geometry');

// Jaeger near card M-unit calibration (1 M = 1.454 mm at 1 m)
assert.ok(Math.abs(computeJaegerHeightM(1.0) - 0.0014544) < 1e-5, '1 M print height must equal 1.454 mm');
assert.equal(JAEGER_ROWS.length, 6);
for (let i = 1; i < JAEGER_ROWS.length; i++) {
  assert.ok(JAEGER_ROWS[i].heightM < JAEGER_ROWS[i - 1].heightM, 'Jaeger print rows must strictly decrease J10->J1');
}
for (const lang of ['en', 'it', 'nl']) {
  const copy = getJaegerCopy(lang);
  assert.ok(copy && copy.title && copy.rows.length === JAEGER_ROWS.length, `Jaeger localized copy for ${lang} must cover all 6 rows`);
}
assert.equal(getJaegerCopy('unknown'), JAEGER_COPY.en, 'Unknown Jaeger language must fall back to English');

// Machado (2009) matrix sync with vision.frag.glsl & Ishihara pseudoisochromatic confusion verification
for (const coeff of ['0.367322', '0.152286', '1.255528', '0.691367']) {
  assert.ok(fragSrc.includes(coeff), `vision.frag.glsl missing Machado matrix coefficient ${coeff}`);
}
assert.equal(Object.keys(MACHADO_CVD_MATRICES).length, 3);
assert.equal(ISHIHARA_PLATES.length, 4);

const plateById = Object.fromEntries(ISHIHARA_PLATES.map((p) => [p.id, p]));
// Control "12" stays strongly visible across Normal + all 3 CVD types
for (const mode of ['none', 'deutan', 'protan', 'tritan']) {
  const fg = applyMachadoCvd(plateById.control.fgMeanLin, mode);
  const bg = applyMachadoCvd(plateById.control.bgMeanLin, mode);
  assert.ok(rgbDistance(fg, bg) > 0.30, `Control Ishihara plate must remain legible under ${mode}`);
}
// Deutan "8" pops in Normal, vanishes identically under Machado Deutanopia
assert.ok(rgbDistance(plateById.deutan.fgMeanLin, plateById.deutan.bgMeanLin) > 0.35);
assert.ok(
  rgbDistance(
    applyMachadoCvd(plateById.deutan.fgMeanLin, 'deutan'),
    applyMachadoCvd(plateById.deutan.bgMeanLin, 'deutan')
  ) < 0.002,
  'Deutan Ishihara plate must collapse along Machado deutan confusion axis'
);
// Protan "6" pops in Normal, vanishes identically under Machado Protanopia
assert.ok(rgbDistance(plateById.protan.fgMeanLin, plateById.protan.bgMeanLin) > 0.35);
assert.ok(
  rgbDistance(
    applyMachadoCvd(plateById.protan.fgMeanLin, 'protan'),
    applyMachadoCvd(plateById.protan.bgMeanLin, 'protan')
  ) < 0.002,
  'Protan Ishihara plate must collapse along Machado protan confusion axis'
);
// Tritan "5" pops in Normal, collapses >5x under Machado Tritanopia
const tritanNormDist = rgbDistance(plateById.tritan.fgMeanLin, plateById.tritan.bgMeanLin);
const tritanCvdDist = rgbDistance(
  applyMachadoCvd(plateById.tritan.fgMeanLin, 'tritan'),
  applyMachadoCvd(plateById.tritan.bgMeanLin, 'tritan')
);
assert.ok(tritanNormDist > 0.45 && tritanCvdDist < 0.095 && tritanNormDist / tritanCvdDist > 5.0,
  `Tritan Ishihara plate must collapse >5x under Machado tritan (${tritanNormDist.toFixed(3)} -> ${tritanCvdDist.toFixed(3)})`
);

// 9. Validate P4 Car Passenger road loop, traffic headway, and day/night glare profiles
assert.ok(CAR_CRUISE_SPEED_MPS > 0 && ONCOMING_CLOSING_SPEED_MPS > CAR_CRUISE_SPEED_MPS);
assert.ok(CAR_FAR_CLIP >= 120, 'outdoor car scene must extend camera far clip past indoor 30m');
assert.equal(wrapLoopZ(ROAD_Z_MIN), ROAD_Z_MIN);
assert.equal(wrapLoopZ(ROAD_Z_MAX), ROAD_Z_MIN, 'exact ROAD_Z_MAX wraps seamlessly to ROAD_Z_MIN');
assert.ok(Math.abs(wrapLoopZ(ROAD_Z_MAX + 5.5) - (ROAD_Z_MIN + 5.5)) < 1e-9);
assert.ok(Math.abs(wrapLoopZ(ROAD_Z_MIN - 4.0) - (ROAD_Z_MAX - 4.0)) < 1e-9);
assert.equal(wrapLoopZ(NaN), ROAD_Z_MIN);

for (let t = 0; t < 20; t += 1.3) {
  const lz = computeLeadCarZ(t);
  assert.ok(lz <= -19.9 && lz >= -26.1, `lead car Z must stay in [-26, -20] m, got ${lz}`);
}

// Friuli curving & rolling road spline tangent invariance + sign coherence with actual curvature
for (const s0 of [0, 42, 95, 170, 240, 315]) {
  const atCar = computeRoadRelativeOffset(0, s0);
  assert.ok(Math.abs(atCar.dx) < 1e-9 && Math.abs(atCar.dy) < 1e-9 && Math.abs(atCar.yaw) < 1e-9,
    'road tangent frame must anchor exact dx=dy=yaw=0 under car wheels');
  assertFiniteNumber(computeRoadHeadingRad(s0), 'roadHeadingRad');
  const steer = computeSteeringWheelAngle(s0);
  assert.ok(steer >= -0.55 && steer <= 0.55, 'steering angle must stay within anatomical clamp');
}
// Left bend (~80-110 m) has negative curvature (curves -X left); right bend (~230-260 m) has positive curvature (+X right)
assert.ok(roadGlobalCurvatureX(90) < 0, 'Friuli left bend at s=90m must curve left (curvature < 0)');
assert.ok(roadGlobalCurvatureX(240) > 0, 'Friuli right bend at s=240m must curve right (curvature > 0)');
assert.ok(computeSteeringWheelAngle(90) > 0, 'left bend must steer counterclockwise (+Z)');
assert.ok(computeSteeringWheelAngle(240) < 0, 'right bend must steer clockwise (-Z)');
// Coherent Friuli signage: curve warnings precede their actual bends
const warnLeft = FRIULI_ROUTE_SIGNS.find((s) => s.kind === 'warning_curve_left');
const warnRight = FRIULI_ROUTE_SIGNS.find((s) => s.kind === 'warning_curve_right');
assert.ok(warnLeft && warnLeft.s < 82, 'left-curve warning sign must precede left bend chevrons');
assert.ok(warnRight && warnRight.s < 226, 'right-curve warning sign must precede right bend chevrons');
assert.ok(FRIULI_ROUTE_SIGNS.some((s) => s.kind === 'hamlet_fagagna') && FRIULI_ROUTE_SIGNS.some((s) => s.kind === 'dir_san_daniele'));

const roadSunny = computeRoadLighting('sunny', true);
const roadDuskOn = computeRoadLighting('dusk', true);
const roadNightOn = computeRoadLighting('night', true);
const roadNightOff = computeRoadLighting('night', false);
assert.equal(roadSunny.sunVisible, true);
assert.ok(roadSunny.sunEmissive > 10, 'sunny road sun disk must exceed HDR HOA threshold');
assert.equal(roadSunny.streetlightsOn, false, 'streetlights stay off in bright sun');
assert.ok(roadNightOn.headlightEmissive > 12 && roadNightOn.taillightEmissive > 6, 'night vehicles must emit strong HDR glare');
assert.ok(roadNightOn.roadRoughness < roadSunny.roadRoughness, 'night/dusk wet road must have lower roughness speculars');
assert.equal(roadNightOn.streetlightsOn, false, 'rural Friulian provincial road has no continuous highway streetlights');
assert.equal(roadNightOn.streetlightEmissive, 0);
assert.equal(roadNightOff.streetlightsOn, false);
assert.equal(roadNightOff.streetlightEmissive, 0);
assert.ok(roadNightOff.ownBeamIntensity > 5, 'own car headlights stay ON at night on unlit rural road');
assert.ok(
  roadSunny.ownBeamPoolOpacity === 0 &&
    roadDuskOn.ownBeamPoolOpacity > 0 &&
    roadNightOn.ownBeamPoolOpacity > roadDuskOn.ownBeamPoolOpacity,
  'own headlight ground pool opacity must scale monotonically from sunny (0) through night'
);
assert.ok(roadSunny.wetness === 0 && roadDuskOn.wetness > 0 && roadNightOn.wetness > roadDuskOn.wetness);

// Verify irregular non-metronomic oncoming traffic scheduler (safe headway + clusters + dark lulls)
{
  let seed = 424242;
  const detRng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const slots = createOncomingTrafficState(4, detRng, 8);
  const passTimes = [];
  let simT = 0;
  for (let i = 0; i < 6000; i += 1) {
    const prevZ = slots.map((s) => s.relZ);
    simT += 0.1;
    stepOncomingTraffic(slots, 0.1, detRng, 8);
    const sorted = slots.map((s) => s.relZ).sort((a, b) => b - a);
    for (let k = 1; k < sorted.length; k += 1) {
      assert.ok(
        sorted[k - 1] - sorted[k] >= ONCOMING_MIN_GAP_M - 1e-6,
        `oncoming cars must never clip inside min gap (${(sorted[k - 1] - sorted[k]).toFixed(2)} m)`
      );
    }
    for (let j = 0; j < slots.length; j += 1) {
      if (prevZ[j] < 0 && slots[j].relZ >= 0) passTimes.push(simT);
      if (slots[j].respawned) {
        assert.ok(slots[j].relZ <= ONCOMING_SPAWN_Z, `respawned oncoming car must start behind fog, got ${slots[j].relZ}`);
      }
    }
  }
  assert.ok(passTimes.length >= 80, `expected >=80 oncoming passes over 600 s, got ${passTimes.length}`);
  const gaps = [];
  for (let i = 1; i < passTimes.length; i += 1) gaps.push(passTimes[i] - passTimes[i - 1]);
  const minGap = Math.min(...gaps);
  const maxGap = Math.max(...gaps);
  const meanGap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const stdGap = Math.sqrt(gaps.reduce((a, g) => a + (g - meanGap) * (g - meanGap), 0) / gaps.length);
  assert.ok(minGap < 1.8 && maxGap > 5.0 && stdGap / meanGap > 0.45,
    `oncoming passes must vary naturally (min=${minGap.toFixed(2)}s, max=${maxGap.toFixed(2)}s, cv=${(stdGap / meanGap).toFixed(2)})`
  );
}

// Verify GLSL optics fixes: unwarped outside rim, decoupled eye aphakia, accommodative DoF, PAL progression, rimless bridge, half-eye readers, mature cataract LP, diegetic tired eyelids, MLN 200% range
assert.ok(!fragSrc.includes('vec2 uvOutside'), 'aphakic outside-rim view must use unwarped vUv (no synthetic radial stretch)');
assert.ok(fragSrc.includes('uEyeAphakia') && fragSrc.includes('uAccomVerg'), 'shader must decouple eye aphakia and support accommodative DoF');
assert.ok(fragSrc.includes('smoothstep(-0.03, -0.24, pFrame.y)') && fragSrc.includes('palClearHalfW'), 'progressive lens must start progression below primary gaze with Minkwitz hourglass corridor');
assert.ok(fragSrc.includes('bridgeY = 0.085') && fragSrc.includes('shapeHalfEye'), 'rimless bridge must sit at nose-bridge level and half-eye OTC reader frame must exist');
assert.ok(fragSrc.includes('lpMix') && fragSrc.includes('droopLid'), 'shader must include mature cataract LP scatter and diegetic tired-eyelid droop');
assert.ok(fragSrc.includes('uGlassesSlide * 0.145'), 'aphakic glasses slip must visibly drop frame in FOV');
const mln135 = computeMlnAngleDeg({ dxDeg: 0, dyDeg: 0, vxDegS: 0 }, 0.05, 2.5, 0.0, 1.35, 0.0, 0.0, 1, 0.0);
const mln200 = computeMlnAngleDeg({ dxDeg: 0, dyDeg: 0, vxDegS: 0 }, 0.05, 2.5, 0.0, 2.0, 0.0, 0.0, 1, 0.0);
assert.ok(Math.abs(mln200.dxDeg) > Math.abs(mln135.dxDeg) * 1.3, 'mlnScale 200% must exceed 135% (no dead slider range)');

// Verify GLSL photopic-aware scotopic gating, continuous HOA streaks, bilateral OS glare & pre-pathology spectacle hardware invariants
assert.ok(fragSrc.includes('pixelDarkMask'), 'vision.frag.glsl must gate scotopic rod blur/shift on local pixel luminance');
assert.ok(fragSrc.includes('STREAK_STEPS = 8'), 'vision.frag.glsl must use continuous multi-step HOA streaks (no 3-tap pearls)');
assert.ok(fragSrc.includes('OS_STREAKS = 8'), 'vision.frag.glsl sampleOS must match 8-step OD streak density');
assert.ok(fragSrc.includes('osGlareBreak'), 'vision.frag.glsl must allow bright OS glare to break through dark rivalry');
const applyOdIdx = fragSrc.indexOf('linOD = applyLinearPathologies(');
assert.ok(applyOdIdx > 0, 'vision.frag.glsl must call applyLinearPathologies for OD');
assert.ok(
  fragSrc.includes('linCol = linCol * sunTint * specMult + specAdd;'),
  'applyLinearPathologies must apply spectacle hardware in linear space before ocular pathologies'
);
assert.ok(
  fragSrc.indexOf('rimEmitLin') > 0 && fragSrc.indexOf('rimEmitLin') < applyOdIdx,
  'frame rim must composite before applyLinearPathologies so RP/Glaucoma/Cataracts/DR/AMD/CVD occlude it'
);
assert.ok(
  fragSrc.indexOf('uGlassesHand > 0.005') > 0 && fragSrc.indexOf('uGlassesHand > 0.005') < applyOdIdx,
  'left-hand glasses grip must composite before applyLinearPathologies'
);
assert.ok(
  fragSrc.includes('mix(opticVis, 1.0, step(0.5, uCompareNormal))'),
  'closed eyelids must gate light bleed on opticVis in total blindness while preserving Compare (V)'
);

// 10. Validate EN / IT / NL localization key parity and interpolation
assert.deepEqual(LANGUAGES, ['en', 'it', 'nl']);
assert.equal(LANGUAGE_OPTIONS.length, 3);
assert.equal(normalizeLanguage('it-IT'), 'it');
assert.equal(normalizeLanguage('nl-NL'), 'nl');
assert.equal(normalizeLanguage('fr-FR'), 'en');
assert.equal(detectDefaultLanguage('it-CH'), 'it');
assert.equal(detectDefaultLanguage('nl-BE'), 'nl');
assert.equal(detectDefaultLanguage('de-DE'), 'en');
assert.ok(LANGUAGES.includes(createSimState().language), 'initial state.language must be supported');

const enKeys = Object.keys(TRANSLATIONS.en).sort();
for (const lang of ['it', 'nl']) {
  const keys = Object.keys(TRANSLATIONS[lang]).sort();
  assert.deepEqual(keys, enKeys, `TRANSLATIONS.${lang} keys must exactly match TRANSLATIONS.en`);
  for (const k of enKeys) {
    assert.ok(typeof TRANSLATIONS[lang][k] === 'string' && TRANSLATIONS[lang][k].length > 0, `empty translation ${lang}.${k}`);
  }
}
for (const sc of SCENES) {
  for (const lang of LANGUAGES) {
    assert.notEqual(t(lang, `scene.${sc.id}.label`), `scene.${sc.id}.label`);
    assert.notEqual(t(lang, `scene.${sc.id}.short`), `scene.${sc.id}.short`);
  }
}
for (const p of PERSONAS) {
  for (const lang of LANGUAGES) {
    assert.notEqual(t(lang, `persona.${p.id}.short`), `persona.${p.id}.short`);
    assert.notEqual(t(lang, `persona.${p.id}.desc`), `persona.${p.id}.desc`);
  }
}
assert.equal(t('it', 'toast.compareOff', { preset: 'Frut' }), 'Ritorno a Frut');
assert.equal(t('nl', 'hud.cue.rest'), '[R] Sluit ogen om te rusten');
assert.equal(t('it', 'hud.cue.slideUp'), '[Spazio] Occhiali su · [Shift] Giù');
assert.ok(!t('en', 'hud.help.envNoLights').includes('L Lights'), 'Car Passenger legend must omit disabled L Lights key');
for (const lang of LANGUAGES) {
  for (const key of ['hud.focus.label', 'toast.focusOn', 'toast.focusOff']) {
    assert.notEqual(t(lang, key), key, `missing ${key} translation for ${lang}`);
  }
}

// 11. Validate tinnitus gain curve (desktop whisper floor + mobile speaker lift + unlock hooks)
const gDeskRest = computeTinnitusGain({ isTouchDevice: false, fatigue: 0, muted: false, compareNormal: false, settings: { tinnitus: 1 } });
const gTouchRest = computeTinnitusGain({ isTouchDevice: true, fatigue: 0, muted: false, compareNormal: false, settings: { tinnitus: 1 } });
const gMid = computeTinnitusGain({ isTouchDevice: false, fatigue: 0.5, muted: false, compareNormal: false, settings: { tinnitus: 1 } });
const gHigh = computeTinnitusGain({ isTouchDevice: false, fatigue: 1.0, muted: false, compareNormal: false, settings: { tinnitus: 1 } });
const gMax = computeTinnitusGain({ isTouchDevice: true, fatigue: 1.0, muted: false, compareNormal: false, settings: { tinnitus: 2 } });
assert.ok(Math.abs(gDeskRest - 0.0018) < 1e-6, `desktop rested tinnitus must stay at gentle 0.0018 (got ${gDeskRest})`);
assert.ok(gTouchRest >= 0.003 && gTouchRest <= 0.005, `mobile rested tinnitus must clear phone speaker floor gently (got ${gTouchRest})`);
assert.ok(gMid > gDeskRest && gHigh > gMid, 'tinnitus gain must rise with fatigue & decompensation');
assert.ok(gMax <= 0.028 + 1e-9, `tinnitus gain must stay capped <= 0.028 (got ${gMax})`);
assert.equal(computeTinnitusGain({ fatigue: 0.8, muted: true, compareNormal: false, settings: { tinnitus: 1 } }), 0);
assert.equal(computeTinnitusGain({ fatigue: 0.8, muted: false, compareNormal: true, settings: { tinnitus: 1 } }), 0);
assert.equal(computeTinnitusGain({ fatigue: 0.8, muted: false, compareNormal: false, settings: { tinnitus: 0 } }), 0);
assert.ok(audioSrc.includes('audioSession') && audioSrc.includes("ctx.state !== 'running'"), 'audio.js must configure iOS playback AudioSession and resume suspended/interrupted states');
assert.ok(mainSrc.includes("window.addEventListener('touchend', unlockAudio") && mainSrc.includes('visibilitychange'), 'main.js must unlock audio on capture touchend/click/keydown and visibilitychange');

// 12. Validate reticle grab tag and area-uniform golden-angle vitreous floater disk invariant
assert.ok(hudSrc.includes('hud-reticle-tag') && hudSrc.includes('setKeycapText'), 'HUD must render CSP-safe keycap reticle grab tag');
assert.ok(fragSrc.includes('rNorm = sqrt('), 'vision.frag.glsl must use area-uniform golden-angle floater disk');

// 13. Validate P7 Car Passenger Bonelli-format comic book ("Dilan Cjan — Aganis!")
assert.equal(COMIC_CHARACTER_NAME, 'DILAN CJAN');
assert.equal(COMIC_ISSUE_TITLE, 'AGANIS!');
assert.ok(Math.abs(COMIC_PAGE_WIDTH_M - 0.16) < 1e-6 && Math.abs(COMIC_PAGE_HEIGHT_M - 0.21) < 1e-6, 'comic must use 16x21 cm Bonelli format');
assert.ok(Math.abs(COMIC_SPREAD_WIDTH_M - 0.32) < 1e-6);
assert.equal(clampComicState(-5), COMIC_STATE_FRONT);
assert.equal(clampComicState(99), COMIC_STATE_BACK);
assert.equal(isComicOpen(COMIC_STATE_FRONT), false);
assert.equal(isComicOpen(COMIC_STATE_SPREAD_1), true);
assert.equal(isComicOpen(COMIC_STATE_SPREAD_2), true);
assert.equal(isComicOpen(COMIC_STATE_BACK), false);

// LMB right page = next, left page = prev, clamped cleanly at Front/Back covers
assert.equal(getComicFlipDirection(COMIC_STATE_FRONT, 'left'), null);
assert.equal(getComicFlipDirection(COMIC_STATE_FRONT, 'right'), 'next');
assert.equal(stepComicPage(COMIC_STATE_FRONT, 'left'), COMIC_STATE_FRONT);
assert.equal(stepComicPage(COMIC_STATE_FRONT, 'right'), COMIC_STATE_SPREAD_1);
assert.equal(stepComicPage(COMIC_STATE_SPREAD_1, 'right'), COMIC_STATE_SPREAD_2);
assert.equal(stepComicPage(COMIC_STATE_SPREAD_2, 'right'), COMIC_STATE_BACK);
assert.equal(stepComicPage(COMIC_STATE_BACK, 'right'), COMIC_STATE_BACK);
assert.equal(getComicFlipDirection(COMIC_STATE_BACK, 'right'), null);
assert.equal(getComicFlipDirection(COMIC_STATE_BACK, 'left'), 'prev');
assert.equal(stepComicPage(COMIC_STATE_BACK, 'left'), COMIC_STATE_SPREAD_2);
assert.equal(stepComicPage(COMIC_STATE_SPREAD_2, 'left'), COMIC_STATE_SPREAD_1);
assert.equal(stepComicPage(COMIC_STATE_SPREAD_1, 'left'), COMIC_STATE_FRONT);

assert.deepEqual(Object.keys(COMIC_PAGE_OVERLAYS).map(Number), [1, 2, 3, 4], 'comic must have 4 interior strip pages');
for (const key of COMIC_REQUIRED_I18N_KEYS) {
  for (const lang of LANGUAGES) {
    assert.notEqual(t(lang, key), key, `missing comic i18n key ${lang}.${key}`);
  }
}
for (const key of ['hud.reticle.flipNext', 'hud.reticle.flipPrev']) {
  for (const lang of LANGUAGES) {
    assert.notEqual(t(lang, key), key, `missing flip reticle key ${lang}.${key}`);
  }
}
assert.equal(createSimState().reticleFlipSide, null, 'initial state.reticleFlipSide must be null');
const shadeDay = computeComicCabinShade(1.0, 0, 0);
const shadeNightDark = computeComicCabinShade(0.02, 0, 0);
const shadeNightStreet = computeComicCabinShade(0.02, 1.0, 0);
const shadeNightHeadlight = computeComicCabinShade(0.02, 0, 1.0);
assert.ok(shadeDay >= 0.99, 'daylight comic must be unshaded');
assert.ok(shadeNightDark <= 0.25, `unlit night cabin comic must be dim (got ${shadeNightDark})`);
assert.ok(shadeNightStreet > shadeNightDark + 0.3 && shadeNightHeadlight > shadeNightStreet, 'passing streetlights and oncoming headlights must illuminate night paper');
for (const relPath of Object.values(COMIC_ART_PATHS)) {
  const assetPath = new URL(`../public/${relPath}`, import.meta.url);
  assert.ok(fs.existsSync(assetPath), `missing comic raster asset public/${relPath}`);
  assert.ok(fs.statSync(assetPath).size > 4096, `comic raster asset public/${relPath} appears empty`);
}
assert.equal(t('en', 'comic.masthead.sub'), 'BORDERLAND TALES');
assert.equal(t('it', 'comic.masthead.sub'), 'STORIE DI CONFINE');
assert.equal(t('nl', 'comic.masthead.sub'), 'GRENSVERHALEN');

// 14. Validate Hold-C heavy stenopeic squint & rapid fatigue drain (suppression + refractive personas)
const stSquintMyopia = createSimState();
applyPersona(stSquintMyopia, 'myopia');
stSquintMyopia.glassesOn = false;
stSquintMyopia.squinting = true;
for (let i = 0; i < 60; i++) updateSimState(stSquintMyopia, 0.1);
assert.ok(stSquintMyopia.squint > 0.9, `Hold-C manual squint must ramp near 1.0 (got ${stSquintMyopia.squint})`);
assert.ok(stSquintMyopia.fatigue > 0.22, `Hold-C manual squint must build rapid fatigue even on non-suppression myopia (got ${stSquintMyopia.fatigue})`);
const fatiguedLevel = stSquintMyopia.fatigue;
stSquintMyopia.squinting = false;
for (let i = 0; i < 40; i++) updateSimState(stSquintMyopia, 0.1);
assert.ok(stSquintMyopia.squint < 0.05, 'releasing C must relax squint');
assert.ok(stSquintMyopia.fatigue < fatiguedLevel - 0.05, 'releasing C on myopia must recover fatigue');
const stSquintCrash = createSimState();
stSquintCrash.fatigue = 0.96;
stSquintCrash.squinting = true;
for (let i = 0; i < 40; i++) updateSimState(stSquintCrash, 0.1);
assert.ok(stSquintCrash.squint < 0.85 && stSquintCrash.squint > 0.65, `crashed fatigue must fade Hold-C squint strength (got ${stSquintCrash.squint})`);
applyPersona(stSquintCrash, 'normal');
assert.equal(stSquintCrash.squinting, false, 'applyPersona must clear held squinting flag');
assert.ok(fragSrc.includes('slitAspect') && fragSrc.includes('nearReflex') && fragSrc.includes('slitOpen'), 'vision.frag.glsl must apply anisotropic horizontal-slit squint with near-reflex miosis');

// 15. Validate SoTA comic/card handling invariants (cabin bounds, hinged flip leaf, paper foley, smooth grab/drop, torso-anchored exam cards)
const comicBookSrc = fs.readFileSync(new URL('../src/scene/comic_book.js', import.meta.url), 'utf8');
assert.ok(carSceneSrc.includes('worldBounds') && carSceneSrc.includes('heldSwayFn') && carSceneSrc.includes('seatAnchorPos'), 'Car Passenger must anchor held comic to seatPose with cabin worldBounds and road sway');
assert.ok(sceneUtilsSrc.includes('worldBounds') && sceneUtilsSrc.includes('grabStartPos') && sceneUtilsSrc.includes('droppingEntry'), 'scene_utils must clamp worldBounds and smoothly animate grab/drop transitions');
assert.ok(
  comicBookSrc.includes('flipLeafPivot') &&
    comicBookSrc.includes('createBookletFlipController') &&
    sceneUtilsSrc.includes('pendingAudioCue'),
  'comic_book must animate a 3D hinged turning leaf via shared booklet controller and trigger paper-flip audio cue'
);
assert.ok(audioSrc.includes('playPaperFlip') && audioSrc.includes('pendingAudioCue'), 'audio.js must synthesize procedural paper-flip foley on cue');
assert.ok(!examSceneSrc.includes('anchorToHead: false'), 'Exam Room clinical near cards must stay head-anchored for exact OD/bifocal/Amsler foveal alignment');
assert.equal(createSimState().pendingAudioCue, null);

// 16. Validate P8 Downtown & Bus Stop math, signals, bus/traffic/pedestrians, curb, lighting & privacy
assert.ok(DOWNTOWN_FAR_CLIP >= 120, 'downtown outdoor scene must extend far clip past indoor 30m');
assert.equal(DOWNTOWN_BUS_ROUTES.length, 6, 'downtown bus shelter must serve 6 urban routes');
assert.equal(getDowntownGroundY(-1.5, 0), CURB_HEIGHT_M, 'east portici sidewalk must sit at +14cm curb height');
assert.equal(getDowntownGroundY(9.8, 0), CURB_HEIGHT_M, 'west Giardin Grande promenade must sit at +14cm curb height');
assert.equal(getDowntownGroundY(7.8, -10.8), CURB_HEIGHT_M, 'west crosswalk curb bulb-out must sit at +14cm');
assert.equal(getDowntownGroundY(8.05, 0), 0.0, 'west recessed parallel-parking bay must sit at 0.0m road asphalt');
assert.equal(getDowntownGroundY(3.5, -10.8), 0.0, 'roadway & crosswalk must sit at 0.0m');
assert.equal(isOnCrosswalk(3.5, (CROSSWALK_Z_MIN + CROSSWALK_Z_MAX) * 0.5), true);
assert.equal(isOnCrosswalk(-1.5, 0.0), false);

// Ambient light outdoor urban scaling (streetlights stay ON at night; L toggles shops/porticoes/shelter)
assert.ok(computeAmbientLight('sunny', true, 'bus_stop') >= 0.99);
const udNightOn = computeAmbientLight('night', true, 'bus_stop');
const udNightOff = computeAmbientLight('night', false, 'bus_stop');
assert.ok(udNightOn > udNightOff + 0.04 && udNightOff >= 0.10, 'downtown shops/shelter toggle must dim ambient lux while municipal streetlights remain ON');

// Traffic signal cycle: full 36 s sweep must never allow simultaneous road green & pedestrian green
let sawRoadGreen = false;
let sawRoadAmber = false;
let sawPedGreen = false;
let sawAllRed = false;
for (let sec = 0; sec < SIGNAL_CYCLE_SEC; sec += 0.25) {
  const sig = computeTrafficSignalState(sec);
  assert.ok(!(sig.roadAspect === 'green' && sig.pedAspect === 'green'), `signal conflict at t=${sec}`);
  assert.ok(!(sig.roadAspect === 'amber' && sig.pedAspect === 'green'), `amber/ped-green conflict at t=${sec}`);
  if (sig.roadAspect === 'green') sawRoadGreen = true;
  if (sig.roadAspect === 'amber') sawRoadAmber = true;
  if (sig.pedAspect === 'green') sawPedGreen = true;
  if (sig.roadAspect === 'red' && sig.pedAspect === 'red') sawAllRed = true;
}
assert.ok(sawRoadGreen && sawRoadAmber && sawPedGreen && sawAllRed, 'signal cycle must cover green, amber, ped-green, and all-red clearance');

// Bus kinematics: simulate 120 s verifying stop-line hold, shelter dwell with open doors, departure & route cycling
const testBus = createBusState(-30.0, 0);
let sawDwelling = false;
let maxDoorOpen = 0;
const seenRoutes = new Set([testBus.routeIndex]);
for (let i = 0; i < 2400; i += 1) {
  const sig = computeTrafficSignalState(4.0 + i * 0.05);
  stepBusKinematics(testBus, 0.05, sig, false);
  assertFiniteNumber(testBus.z, 'bus.z');
  assertFiniteNumber(testBus.speed, 'bus.speed');
  if (testBus.state === 'dwelling') {
    sawDwelling = true;
    assert.ok(Math.abs(testBus.z - BUS_STOP_Z) < 0.05, 'dwelling bus must stop at BUS_STOP_Z');
    assert.ok(testBus.z - BUS_HALF_LEN_M > CROSSWALK_Z_MAX, 'dwelling bus rear bumper must stay clear of zebra crosswalk');
  }
  maxDoorOpen = Math.max(maxDoorOpen, testBus.doorOpen);
  seenRoutes.add(testBus.routeIndex);
}
assert.ok(sawDwelling && maxDoorOpen > 0.9, `bus must dwell at shelter and open folding doors (maxDoor=${maxDoorOpen})`);
assert.ok(seenRoutes.size >= 2, 'bus must recycle and advance downtown route numbers');

// Bus yields cleanly before crosswalk when player stands on zebra stripes OR anywhere ahead in near lane
const yieldBus = createBusState(-26.0, 1);
const greenSig = { roadAspect: 'green', pedAspect: 'red', pedFlashing: false };
for (let i = 0; i < 160; i += 1) {
  stepBusKinematics(yieldBus, 0.05, greenSig, true);
}
assert.ok(yieldBus.z + BUS_HALF_LEN_M <= NEAR_STOP_LINE_Z + 0.1, 'bus must yield before stop line when player is on crosswalk');
assert.ok(yieldBus.speed < 0.05, 'yielding bus must come to a full stop');

const inLaneBus = createBusState(-24.0, 2);
for (let i = 0; i < 160; i += 1) {
  stepBusKinematics(inLaneBus, 0.05, greenSig, false, Infinity, -5.0);
}
assert.ok(inLaneBus.z + BUS_HALF_LEN_M < -5.0 - 1.0 && inLaneBus.speed < 0.05, 'bus must stop before a player standing in near lane outside crosswalk');

// Near-lane bus + car 300 s simulation must NEVER overlap even across simultaneous wraps
const simBus = createBusState(-30.0, 0);
const simNearCar = { z: 16.0, dir: 1, speed: 6.5, cruiseSpeed: 9.0, brakeLightOn: false };
for (let i = 0; i < 6000; i += 1) {
  const sig = computeTrafficSignalState(4.0 + i * 0.05);
  const busBlockerZ = simNearCar.z > simBus.z ? simNearCar.z : Infinity;
  stepBusKinematics(simBus, 0.05, sig, false, busBlockerZ, Infinity, simNearCar.z);
  const carBlockerDist = simBus.z > simNearCar.z ? simBus.z - BUS_HALF_LEN_M - (simNearCar.z + 2.08) : Infinity;
  const carRespawnZ = simBus.z - BUS_HALF_LEN_M - 2.08 - 4.5;
  stepTrafficCar(simNearCar, 0.05, sig, carBlockerDist, false, carRespawnZ);
  assert.ok(
    Math.abs(simBus.z - simNearCar.z) >= BUS_HALF_LEN_M + 2.08 + 0.25,
    `near-lane bus (${simBus.z.toFixed(2)}) and car (${simNearCar.z.toFixed(2)}) overlapped at step ${i}`
  );
}

// Traffic car yields on red light & crosswalk pedestrian
const testCar = { z: -26.0, dir: 1, speed: 9.0, cruiseSpeed: 9.0, brakeLightOn: false };
for (let i = 0; i < 120; i += 1) {
  stepTrafficCar(testCar, 0.05, { roadAspect: 'red', pedAspect: 'green' }, Infinity, false);
}
assert.ok(testCar.z + 2.08 <= NEAR_STOP_LINE_Z + 0.1 && testCar.speed < 0.05 && testCar.brakeLightOn, 'near-lane car must brake & hold at red light');

// Crosswalk pedestrian holds at curb on red, crosses on green, and pauses when player blocks path
const cwPed = { kind: 'crosswalk', x: -0.75, z: -10.5, minX: -1.15, maxX: 8.1, dir: 1, speed: 1.3, walking: false, walkPhase: 0, yaw: 0 };
stepPedestrian(cwPed, 0.1, { roadAspect: 'green', pedAspect: 'red' });
assert.equal(cwPed.walking, false, 'crosswalk pedestrian must wait at curb on red');
assert.equal(cwPed.x, -0.75);
stepPedestrian(cwPed, 0.1, { roadAspect: 'red', pedAspect: 'green' });
assert.equal(cwPed.walking, true, 'crosswalk pedestrian must step out on green');
assert.ok(cwPed.x > -0.75);
const swPed = { kind: 'sidewalk', x: -0.92, z: -2.0, minZ: -20, maxZ: 20, dir: 1, speed: 1.2, walking: true, walkPhase: 0, yaw: 0 };
stepPedestrian(swPed, 0.1, { roadAspect: 'green', pedAspect: 'red' }, { x: -0.92, z: -1.4 });
assert.equal(swPed.walking, false, 'sidewalk pedestrian must pause politely instead of walking through player');

// Seated yaw clamp centered on non-zero seatPose.yaw (bench facing diagonally toward street)
const stBench = createSimState();
stBench.mode = 'seated';
stBench.yaw = -0.62;
applyLookDelta(stBench, 5000, 0, 0.004, -0.62);
assert.ok(Math.abs(stBench.yaw - (-0.62 - computeMaxYaw('seated', 0))) < 1e-6, 'seated yaw clamp must center on seatPose.yaw');

// Downtown UI labels must stay universal (no city name in scene dropdown/HUD)
for (const lang of LANGUAGES) {
  assert.equal(/udine/i.test(t(lang, 'scene.bus_stop.label')), false, `${lang} scene label must omit city name`);
  assert.equal(/udine/i.test(t(lang, 'scene.bus_stop.short')), false, `${lang} scene short name must omit city name`);
}

// Bus Stop L toggle label/toasts must name Shop Lights only (shelter canopy light stays on all night)
for (const lang of LANGUAGES) {
  for (const key of ['settings.label.streetLights', 'toast.streetLightsOn', 'toast.streetLightsOff']) {
    assert.equal(/shelter|pensilina|halte/i.test(t(lang, key)), false, `${lang} ${key} must reference Shop Lights only`);
  }
}

// Downtown lighting table monotonicity & RP night unlit switch
const dtSunny = computeDowntownLighting('sunny', true);
const dtDusk = computeDowntownLighting('dusk', true);
const dtNightOn = computeDowntownLighting('night', true);
const dtNightOff = computeDowntownLighting('night', false);
assert.equal(dtSunny.sunVisible, true);
assert.equal(dtSunny.streetlightsOn, false);
assert.ok(dtDusk.sunVisible && dtDusk.sunPos[0] > 0, 'dusk sun must sit west behind Castello hill');
assert.ok(dtNightOn.streetlightsOn && dtNightOn.shopsOn && dtNightOn.streetlightPoolIntensity > 10 && dtNightOn.pharmacyEmissive > 6);
assert.equal(dtNightOff.streetlightsOn, true, 'municipal streetlights must stay ON at night when shop lights are OFF');
assert.equal(dtNightOff.shopsOn, false, 'L OFF at night must turn off shopfronts & portico displays');
assert.ok(dtNightOff.streetlightPoolIntensity > 10 && dtNightOff.shopWindowEmissive < dtNightOn.shopWindowEmissive * 0.2);
assert.ok(dtNightOff.pharmacyEmissive >= 2.5, 'Italian Farmacia cross must stay illuminated even when shops close');
assert.equal(dtSunny.timetableEmissive, 0, '1990s shelter wall timetable must be unlit paper in daylight');
assert.ok(dtNightOff.timetableEmissive <= 0.12 && dtDusk.timetableEmissive <= 0.12, '1990s shelter wall timetable must stay unlit paper illuminated by overhead canopy light (no LED lightbox glow)');
assert.ok(sceneUtilsSrc.includes('u > 0.26 && u < 0.74'), 'booklet reticle flip cue must stay near outer 26% edges matching PC CRT');
assert.ok(dtNightOn.wetness > dtDusk.wetness && dtDusk.wetness > dtSunny.wetness);

// Verify Bus Stop castle backdrop paints 1990s monument uplighting at dusk/night and not in daylight
{
  const { paintCastleVistaCanvas } = await import('../src/scene/downtown_assets.js');
  const runCastlePaint = (light) => {
    let linearGrads = 0;
    let radialGrads = 0;
    const stubGrad = { addColorStop() {} };
    const ctx = {
      save() {},
      restore() {},
      clearRect() {},
      beginPath() {},
      moveTo() {},
      quadraticCurveTo() {},
      bezierCurveTo() {},
      lineTo() {},
      closePath() {},
      fill() {},
      fillRect() {},
      arc() {},
      ellipse() {},
      createLinearGradient() {
        linearGrads += 1;
        return stubGrad;
      },
      createRadialGradient() {
        radialGrads += 1;
        return stubGrad;
      },
    };
    paintCastleVistaCanvas(ctx, 1024, 320, light);
    return { linearGrads, radialGrads };
  };
  const sunnyCastle = runCastlePaint(dtSunny);
  const duskCastle = runCastlePaint(dtDusk);
  const nightCastle = runCastlePaint(dtNightOn);
  assert.equal(sunnyCastle.radialGrads, 0, 'daylight castle vista must not draw night floodlight cones');
  assert.ok(duskCastle.radialGrads >= 3 && duskCastle.linearGrads > sunnyCastle.linearGrads, 'dusk castle vista must draw warm monument uplighting');
  assert.ok(nightCastle.radialGrads >= 3 && nightCastle.linearGrads > sunnyCastle.linearGrads, 'night castle vista must draw warm monument uplighting');
}

// Automated privacy & CSP safety scan across all src/**/*.js (no brittle implementation-detail string greps)
const scanDir = (dirUrl) => {
  for (const entry of fs.readdirSync(dirUrl, { withFileTypes: true })) {
    const child = new URL(`${entry.name}${entry.isDirectory() ? '/' : ''}`, dirUrl);
    if (entry.isDirectory()) {
      scanDir(child);
    } else if (entry.name.endsWith('.js')) {
      const src = fs.readFileSync(child, 'utf8');
      for (const pat of forbiddenPatterns) {
        assert.equal(pat.test(src), false, `${entry.name} matched forbidden privacy pattern ${pat}`);
      }
      assert.equal(
        /\.(innerHTML|outerHTML)\s*=|document\.write\s*\(|\beval\s*\(/.test(src),
        false,
        `${entry.name} must remain strictly CSP-safe`
      );
    }
  }
};
scanDir(new URL('../src/', import.meta.url));
assert.ok(ROAD_WEST_CURB_X > ROAD_EAST_CURB_X && BUS_DWELL_SEC >= 5.0);

// 17. Validate P9 Computer Scene (Sit-only 1994 CRT, MOOD II raycaster, San Daniele 2nd-floor lighting & LMB left/right cycling)
assert.ok(COMPUTER_FAR_CLIP >= 150, 'Computer scene must extend far clip for San Daniele hills & Prealps vista');
assert.equal(CRT_EYE_DISTANCE_M, 0.65, 'CRT eye-to-glass distance must target 65 cm intermediate dead zone');
assert.deepEqual(CRT_MODES, ['mood2', 'dos', 'desktop', 'standby']);
assert.equal(stepCrtMode('mood2', 1), 'dos');
assert.equal(stepCrtMode('standby', 1), 'mood2');
assert.equal(stepCrtMode('mood2', -1), 'standby');
assert.equal(stepCrtMode('dos', -1), 'mood2');
assert.equal(getCrtClickDirection(0.25), 'prev', 'LMB left half of CRT must step to previous screen');
assert.equal(getCrtClickDirection(0.75), 'next', 'LMB right half of CRT must step to next screen');

// Computer ambient light & desk-lamp lighting rig monotonicity
const compSunnyOn = computeAmbientLight('sunny', true, 'computer');
const compNightOn = computeAmbientLight('night', true, 'computer');
const compNightOff = computeAmbientLight('night', false, 'computer');
assert.ok(
  compSunnyOn > compNightOn && compNightOn > compNightOff && compNightOff <= 0.05,
  `Computer night + lamp OFF must enter scotopic contrast (${compSunnyOn}, ${compNightOn}, ${compNightOff})`
);
const clSunny = computeComputerLighting('sunny', true);
const clDusk = computeComputerLighting('dusk', true);
const clNightOn = computeComputerLighting('night', true);
const clNightOff = computeComputerLighting('night', false);
assert.equal(clSunny.streetlightsOn, false);
assert.equal(clDusk.streetlightsOn, true);
assert.equal(clNightOff.lampInt, 0, 'L OFF must turn off desk lamp');
assert.ok(clNightOn.lampInt > 2.0 && clNightOff.crtEmissiveScale > clSunny.crtEmissiveScale);

// MOOD II: Haze on Earth raycaster & 28 s attract-mode path determinism
let sawMuzzle = false;
let sawPain = false;
for (let sec = 0; sec < 28.0; sec += 0.1) {
  const cam = evaluateMood2Camera(sec);
  assertFiniteNumber(cam.x, 'mood2.x');
  assertFiniteNumber(cam.y, 'mood2.y');
  assertFiniteNumber(cam.angle, 'mood2.angle');
  const gx = Math.floor(cam.x);
  const gy = Math.floor(cam.y);
  assert.equal(MOOD2_MAP[gy]?.[gx], '0', `MOOD II attract camera must stay in open tile at t=${sec.toFixed(1)} (${gx},${gy})`);
  if (cam.muzzleFlash > 0.5) sawMuzzle = true;
  if (cam.painFlash > 0.2) sawPain = true;
  const hit = castMood2Ray(cam.x, cam.y, Math.cos(cam.angle), Math.sin(cam.angle));
  assertFiniteNumber(hit.dist, 'ray.dist');
  assert.ok(hit.dist >= 0.08 && hit.texU >= 0 && hit.texU < 1.0 && hit.wallType >= 1);
}
assert.ok(sawMuzzle && sawPain, 'MOOD II attract loop must include scripted shotgun muzzle flashes and enemy graze flash');

// Computer UI labels stay universal and anonymized; floppy carries handwritten cheat note
for (const lang of LANGUAGES) {
  assert.equal(t(lang, 'scene.computer.label'), 'Computer');
  assert.equal(t(lang, 'scene.computer.short'), 'Computer');
  assert.equal(/daniele|udine|friuli/i.test(t(lang, 'scene.computer.label')), false);
}
const computerAssetsSrc = fs.readFileSync(new URL('../src/scene/computer_assets.js', import.meta.url), 'utf8');
const computerSceneSrc = fs.readFileSync(new URL('../src/scene/computer.js', import.meta.url), 'utf8');
assert.ok(computerAssetsSrc.includes('UDDQD - UDKFA - UDBEHOLDL'), '3.5" floppy label must include handwritten cheat-code note');
assert.ok(computerSceneSrc.includes('getWorldClickCue') && computerSceneSrc.includes('onWorldClick'), 'Computer scene must expose CRT left/right LMB world-click handlers');
assert.ok(computerSceneSrc.includes('playerShadow.update(state, camera)'), 'Computer scene must pass (state, camera) to playerShadow.update');
assert.ok(!computerSceneSrc.includes('playerShadow.update(camera, state)'), 'Computer scene must never swap playerShadow.update arguments');
assert.ok(computerSceneSrc.includes('createPalazzoUpperEmissiveTexture') && computerSceneSrc.includes('paintMountainHorizonCanvas'), 'Computer scene must reuse shared Friulian palazzo emissive & Prealps horizon helpers');
assert.ok(computerSceneSrc.includes('new THREE.SpotLight'), 'Desk lamp must use 1-pass SpotLight instead of 6-pass cubemap PointLight shadow');
assert.ok(audioSrc.includes('playCrtSwitch'), 'audio.js must synthesize subtle CRT mode-switch sound');
assert.ok(fragSrc.includes('isNearBifocalOpt') && fragSrc.includes('isModernNearOpt'), 'vision.frag.glsl must use discrete optical bifocal zone steps (no fake intermediate corridor on split line)');
for (const lang of LANGUAGES) {
  assert.equal(/\+13\/\+17|Computer lens|occhiali Computer|Computerbril/i.test(t(lang, 'crt.desktop.p3') + t(lang, 'crt.desktop.p4')), false, `${lang} CRT Write copy must stay universal across all presets`);
}

// Headless lifecycle smoke test: execute createComputerScene(null), updateScene across all T x L, CRT LMB right/left, and dispose
{
  const THREE = await import('three');
  const prevDocument = globalThis.document;
  const noop = () => {};
  const fakeGrad = { addColorStop: noop };
  const fakeCtx = new Proxy(
    {
      createLinearGradient: () => fakeGrad,
      createRadialGradient: () => fakeGrad,
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      measureText: (s) => ({ width: String(s || '').length * 8 }),
    },
    { get(target, key) { return key in target ? target[key] : noop; } }
  );
  globalThis.document = { createElement: () => ({ width: 512, height: 512, getContext: () => fakeCtx }) };
  try {
    const { createComputerScene } = await import('../src/scene/computer.js');
    const compApi = createComputerScene(null);
    const stComp = createSimState();
    stComp.sceneId = 'computer';
    const cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.02, compApi.farClip);
    cam.position.copy(compApi.seatPose.position);
    cam.rotation.set(compApi.seatPose.pitch, compApi.seatPose.yaw, 0, 'YXZ');
    cam.updateMatrixWorld(true);
    for (const tod of ['sunny', 'foggy', 'dusk', 'night']) {
      for (const lightsOn of [true, false]) {
        stComp.timeOfDay = tod;
        stComp.lightsOn = lightsOn;
        compApi.updateScene(0.05, stComp, cam);
      }
    }
    assert.ok(stComp.focusDistM > 0.58 && stComp.focusDistM < 0.72, `seated CRT focus distance expected ~0.65m, got ${stComp.focusDistM}`);
    const rc = new THREE.Raycaster();
    // Center screen keeps view unobstructed (cue=null) while LMB click still cycles modes
    rc.set(cam.position, new THREE.Vector3(0.0, -0.14, -0.65).normalize());
    assert.equal(compApi.getWorldClickCue(rc, stComp), null);
    assert.equal(compApi.onWorldClick(rc, stComp), true);
    // Outer right & left CRT margins surface subtle [LMB] Next / Prev cues
    rc.set(cam.position, new THREE.Vector3(0.10, -0.14, -0.65).normalize());
    assert.equal(compApi.getWorldClickCue(rc, stComp), 'next');
    assert.equal(compApi.onWorldClick(rc, stComp), true);
    assert.equal(stComp.pendingAudioCue, 'crt_next');
    rc.set(cam.position, new THREE.Vector3(-0.10, -0.14, -0.65).normalize());
    assert.equal(compApi.getWorldClickCue(rc, stComp), 'prev');
    assert.equal(compApi.onWorldClick(rc, stComp), true);
    assert.equal(stComp.pendingAudioCue, 'crt_prev');
    assert.equal(compApi.canStand, true, 'Computer scene must support walking');
    assert.ok(
      compApi.seatLeanRange?.fwd >= 0.40 && compApi.seatLeanRange?.drop <= 0.08,
      'Computer seatLeanRange must let mobile pinch-to-lean reach ~23 cm CRT focus without ducking under screen'
    );
    assert.ok(compApi.colliders.length >= 4, 'Computer scene must define furniture colliders');
    // Verify standPose starts strictly clear of walls & all colliders (playerRadius = 0.30)
    const sp = compApi.standPose.position;
    assert.ok(
      sp.x > compApi.bounds.minX + 0.30 && sp.x < compApi.bounds.maxX - 0.30 &&
      sp.z > compApi.bounds.minZ + 0.30 && sp.z < compApi.bounds.maxZ - 0.30,
      'Computer standPose must lie inside walkable room bounds'
    );
    for (const c of compApi.colliders) {
      const overlaps = sp.x + 0.30 > c.minX && sp.x - 0.30 < c.maxX && sp.z + 0.30 > c.minZ && sp.z - 0.30 < c.maxZ;
      assert.equal(overlaps, false, `Computer standPose overlaps collider ${JSON.stringify(c)}`);
    }
    assert.deepEqual(
      compApi.pickables.map((p) => p.id),
      ['floppy_mood2', 'cocoa_mug', 'mood2_manual'],
      'Computer scene must expose floppy, empty cocoa mug, and shelf MOOD II manual'
    );
    // Verify MOOD II shelf manual rests flush on shelf plank (zero clip), is reachable while seated (mobile & desktop), behaves like comic (anchorToHead: false), flips & repaints cleanly
    const manualPick = compApi.pickables.find((p) => p.id === 'mood2_manual');
    assert.equal(manualPick.anchorToHead, false, 'MOOD II manual must behave like comic (anchorToHead: false)');
    const seatedDistToManual = compApi.seatPose.position.distanceTo(manualPick.restPosition);
    assert.ok(seatedDistToManual <= 1.85, `MOOD II manual must be within 1.85 m seated reach, got ${seatedDistToManual.toFixed(2)} m`);
    const manualBox = new THREE.Box3().setFromObject(manualPick.mesh);
    assert.ok(manualBox.min.y >= 0.8735, `MOOD II manual must sit flush on shelf plank (>=0.874), got min.y=${manualBox.min.y}`);
    assert.equal(/campanile|pocket lantern|san daniele/i.test(t('en', 'manual.p1.body2') + t('en', 'manual.p2.tip')), false);
    assert.ok(/silver fir/i.test(t('en', 'manual.p1.body2')) && /AGANE\b/.test(t('en', 'manual.p3.e1')) && /F5 \/ F9/.test(t('en', 'manual.p2.k7')));
    assert.ok(computerAssetsSrc.includes('createDilanCjanMugTexture') && !computerAssetsSrc.includes('createMood2BoxTexture'));
    assert.ok(!computerAssetsSrc.includes('PREALPI · 1994'), 'framed Alps print must have no 1994 caption');
    for (const cableName of ['pc_kb_cable', 'pc_mouse_cable', 'pc_vga_cable']) {
      const cableObj = compApi.scene.getObjectByName(cableName);
      assert.ok(cableObj, `missing ${cableName}`);
      const cBox = new THREE.Box3().setFromObject(cableObj);
      assert.ok(cBox.min.y >= 0.739, `${cableName} must not clip desk top (y>=0.74), got min.y=${cBox.min.y}`);
    }
    const rightPt = manualPick.mesh.localToWorld(new THREE.Vector3(0.05, 0, 0));
    const leftPt = manualPick.mesh.localToWorld(new THREE.Vector3(-0.05, 0, 0));
    assert.equal(manualPick.getFlipSideForHit({ point: rightPt }), 'next');
    assert.equal(manualPick.onPrimaryClick({ point: rightPt }, stComp), true);
    assert.equal(stComp.pendingAudioCue, 'page_next');
    for (const lang of LANGUAGES) {
      stComp.language = lang;
      compApi.updateScene(0.05, stComp, cam);
    }
    stComp.language = 'en';
    assert.equal(manualPick.onPrimaryClick({ point: leftPt }, stComp), true);
    assert.equal(stComp.pendingAudioCue, 'page_prev');
    // Verify swivel-chair seated yaw lets player turn past right bookshelf & activate open manual's right-page hotspot
    assert.ok(compApi.seatMaxYaw >= 2.2, `Computer swivel chair must allow wide seated yaw, got ${compApi.seatMaxYaw}`);
    assert.ok(computeMaxYaw('seated', 0, compApi.seatMaxYaw) >= 2.2, 'computeMaxYaw must honor swivel seatMaxYaw when upright');
    assert.ok(computeMaxYaw('seated', 0, 0.2) >= 0.85, 'computeMaxYaw must never drop below minimum leaned clamp');
    stComp.mode = 'seated';
    stComp.lean = 0;
    stComp.yaw = -1.52;
    applyLookDelta(stComp, 500, 0, 0.0021, compApi.seatPose.yaw, compApi.seatMaxYaw);
    assert.ok(stComp.yaw < -1.90, `Seated swivel chair must turn past -1.90 rad to reach right page hotspot, got ${stComp.yaw}`);
    // Verify manual stays steady in hands when head pitches up/down while standing (comic feel, not glued to face)
    stComp.mode = 'standing';
    stComp.holding = 'mood2_manual';
    stComp.heldOffset = { x: 0, y: -0.09, z: 0.26 };
    cam.position.set(1.05, 1.48, -2.25);
    cam.rotation.set(0, 0, 0, 'YXZ');
    cam.updateMatrixWorld(true);
    for (let i = 0; i < 4; i += 1) compApi.updateScene(0.1, stComp, cam);
    const heldQuatBefore = manualPick.mesh.quaternion.clone();
    cam.rotation.set(0.45, 0.35, 0, 'YXZ');
    cam.updateMatrixWorld(true);
    compApi.updateScene(0.1, stComp, cam);
    assert.ok(manualPick.mesh.quaternion.angleTo(heldQuatBefore) < 1e-4, 'held manual must stay steady when head looks around');
    stComp.holding = null;
    manualPick.onDrop(true);

    // Verify swallows never spawn at (0,0,0) inside the room before updateScene runs
    const compFresh = createComputerScene(null);
    let birdCount = 0;
    compFresh.scene.traverse((obj) => {
      if (obj.name === 'exterior_swallow') {
        birdCount += 1;
        assert.ok(obj.position.x < -15, `exterior swallow must initialize outdoors (-X), got x=${obj.position.x}`);
      }
    });
    assert.equal(birdCount, 2, 'Computer scene must create 2 exterior swallows');
    compFresh.dispose();

    // Verify dynamic indoor <-> left-wall window light adaptation when walking to the 2nd-floor window
    assert.ok(
      computeWindowAmbientLight(0.55, 'sunny', 1.0, 1.0) > 0.95 &&
      computeWindowAmbientLight(0.37, 'night', 1.0, 1.0) < 0.08,
      'window light adaptation must ramp up in daylight and drop at night'
    );
    cam.position.set(-1.30, 1.48, -0.30);
    cam.rotation.set(0, Math.PI * 0.5, 0, 'YXZ');
    cam.updateMatrixWorld(true);
    stComp.timeOfDay = 'sunny';
    stComp.lightsOn = false;
    compApi.updateScene(0.05, stComp, cam);
    assert.ok(stComp.ambientLightOverride > 0.85, `standing at sunlit left window must raise ambient override, got ${stComp.ambientLightOverride}`);
    updateSimState(stComp, 0.05);
    assert.ok(stComp.ambientLight > 0.85 && stComp.ambientLightOverride === null, 'updateSimState must apply & clear ambientLightOverride');
    stComp.timeOfDay = 'night';
    stComp.lightsOn = true;
    compApi.updateScene(0.05, stComp, cam);
    assert.ok(stComp.ambientLightOverride < 0.12, `standing at night left window must drop ambient override, got ${stComp.ambientLightOverride}`);

    // Verify Squint (C) works even in Compare (V) mode and Night+OFF stays genuinely dark
    const stCompareSq = createSimState();
    stCompareSq.compareNormal = true;
    stCompareSq.squinting = true;
    for (let i = 0; i < 20; i += 1) updateSimState(stCompareSq, 0.05);
    assert.ok(stCompareSq.squint > 0.95, `Squint (C) must work in Compare (V) mode, got ${stCompareSq.squint}`);
    assert.ok(fragSrc.includes('float sqNorm = clamp(uSquint, 0.0, 1.0);'), 'vision.frag.glsl must apply squint slit in Compare mode');
assert.ok(fragSrc.includes('float cataractClear = 1.0 - smoothstep(0.35, 0.95, uCataract) * 0.85;'), 'vision.frag.glsl must decouple cataract floater cloudiness from retinalVis dazzle gating');
    const clNightDark = computeComputerLighting('night', false);
    const clNightLit = computeComputerLighting('night', true);
    assert.ok(clNightDark.hemiInt <= 0.02 && clNightDark.winInt <= 0.025 && clNightDark.sunInt <= 0.03, 'Night+OFF computer study must stay genuinely dark');
    assert.equal(clNightLit.hemiInt, clNightDark.hemiInt, 'Computer indoor L toggle must not alter global outdoor hemiInt');

    // Verify subtle outdoor night skyglow, borgo streetlamp & bounded window sky-bounce SpotLight in Computer study
    let compSkyglow = null;
    let compStreetLamp = null;
    let compWindowBounce = null;
    compApi.scene.traverse((o) => {
      if (o.name === 'computer_night_skyglow') compSkyglow = o;
      if (o.name === 'computer_night_streetlamp') compStreetLamp = o;
      if (o.name === 'computer_window_bounce') compWindowBounce = o;
    });
    assert.ok(compWindowBounce?.isSpotLight && compWindowBounce.position.x < -1.6 && compWindowBounce.target.position.x > 0, 'computer_window_bounce must be an inward-facing SpotLight anchored at the left window aperture');
    assert.ok(compSkyglow?.isSpotLight, 'Computer exterior must expose computer_night_skyglow SpotLight');
    assert.ok(compSkyglow.target.position.x < compSkyglow.position.x && compSkyglow.position.x < -2.5, 'computer_night_skyglow must aim strictly -X outside study wall');
    assert.ok(compStreetLamp?.isSpotLight && compStreetLamp.target.position.x < compStreetLamp.position.x && compStreetLamp.target.position.y < compStreetLamp.position.y, 'computer_night_streetlamp must aim downward -X below study');
    const stCompSky = createSimState();
    stCompSky.sceneId = 'computer';
    const compSkyCam = new THREE.PerspectiveCamera(62, 16 / 9, 0.02, compApi.farClip);
    compSkyCam.position.copy(compApi.seatPose.position);
    compApi.scene.environment = {};
    stCompSky.timeOfDay = 'sunny';
    compApi.updateScene(0.05, stCompSky, compSkyCam);
    assert.equal(compSkyglow.intensity, 0, 'computer_night_skyglow must be 0 in daylight');
    assert.equal(compStreetLamp.intensity, 0, 'computer_night_streetlamp must be 0 in daylight');
    assert.ok(compApi.scene.environmentIntensity >= 0.20, 'Computer daylight IBL should stay bright');
    stCompSky.timeOfDay = 'dusk';
    compApi.updateScene(0.05, stCompSky, compSkyCam);
    assert.ok(compApi.scene.environmentIntensity > 0.02 && compApi.scene.environmentIntensity <= 0.06, `Computer Dusk IBL must dim to twilight (~0.042), got ${compApi.scene.environmentIntensity}`);
    stCompSky.timeOfDay = 'night';
    compApi.updateScene(0.05, stCompSky, compSkyCam);
    assert.ok(compSkyglow.intensity > 0 && compStreetLamp.intensity > 0, 'computer exterior night lights must illuminate facades at night');
    assert.ok(compApi.scene.environmentIntensity <= 0.02, 'Computer Night IBL must stay dark');
    compApi.scene.environment = null;

    // Regression: Car Passenger hidden route signs must never hijack focusDistM to ~0.18 m after scene matrix update
    const { createCarPassengerScene } = await import('../src/scene/car_passenger.js');
    const carApi = createCarPassengerScene(null);
    const stCar = createSimState();
    stCar.sceneId = 'car_passenger';
    const carCam = new THREE.PerspectiveCamera(62, 16 / 9, 0.02, carApi.farClip);
    carCam.position.copy(carApi.seatPose.position);
    carCam.rotation.set(carApi.seatPose.pitch, carApi.seatPose.yaw, 0, 'YXZ');
    carCam.updateMatrixWorld(true);
    carApi.updateScene(0.05, stCar, carCam);
    carApi.scene.updateMatrixWorld(true);
    carApi.updateScene(0.05, stCar, carCam);
    assert.ok(stCar.focusDistM >= 15.0, `Car Passenger road gaze must focus at distance (>=15 m), got ${stCar.focusDistM}`);
    // Verify driver has facial geometry and can be focused sharply via DoF when looking left from passenger seat
    let driverHeadObj = null;
    let driverArmsObj = null;
    let driverLegsObj = null;
    carApi.scene.traverse((o) => {
      if (o.name === 'driver_head') driverHeadObj = o;
      if (o.name === 'driver_arms') driverArmsObj = o;
      if (o.name === 'driver_legs') driverLegsObj = o;
    });
    assert.ok(driverHeadObj && driverHeadObj.children.length >= 10, 'Car Passenger driver head must include facial anatomy meshes');
    assert.ok(driverArmsObj && driverArmsObj.children.length === 8, 'Car Passenger driver arms must include shoulders, upper arms, elbows, and forearms');
    assert.ok(driverLegsObj && driverLegsObj.children.length === 4, 'Car Passenger driver must include seated thighs and shins');
    const legsBox = new THREE.Box3().setFromObject(driverLegsObj);
    assert.ok(legsBox.min.y >= 0.33, `Driver shins must stay above cabin floor pan (>=0.33 m), got min.y=${legsBox.min.y.toFixed(3)}`);
    const armBox = new THREE.Box3().setFromObject(driverArmsObj);
    assert.ok(armBox.max.y >= 1.10, `Driver arms must originate at shoulders (>=1.10 m), got max.y=${armBox.max.y.toFixed(3)}`);
    carCam.lookAt(-0.38, 1.22, 0.18);
    carCam.updateMatrixWorld(true);
    carApi.updateScene(0.05, stCar, carCam);
    assert.ok(
      stCar.focusDistM >= 0.45 && stCar.focusDistM <= 1.05,
      `Looking left at driver must snap DoF focus to driver (~0.65 m), got ${stCar.focusDistM}`
    );
    const carStars = carApi.scene.getObjectByName('night_starfield');
    assert.ok(carStars && carStars.visible === false, 'Car Passenger starfield must stay hidden in sunny daylight');
    stCar.timeOfDay = 'night';
    carApi.updateScene(0.05, stCar, carCam);
    assert.equal(carStars.visible, true, 'Car Passenger starfield must appear at night');
    // Verify Car Passenger shadow casters (trees, road signs, delineators, traffic wheels/bumpers) & extended shadow frustum
    let carShadowCasters = 0;
    let carSunLight = null;
    carApi.scene.traverse((o) => {
      if (o.isMesh && o.castShadow) carShadowCasters += 1;
      if (o.isDirectionalLight && o.castShadow) carSunLight = o;
    });
    assert.ok(
      carShadowCasters >= 180,
      `Car Passenger must cast shadows from all tree trunks/crowns, signs, delineators, and vehicle parts (got ${carShadowCasters})`
    );
    assert.ok(
      carSunLight && carSunLight.shadow.camera.far >= 170 && carSunLight.shadow.camera.right - carSunLight.shadow.camera.left >= 100,
      'Car Passenger sun shadow frustum must extend past fog distance to avoid mid-road pop-in'
    );
    carApi.dispose();

    // Verify 1st-floor Classroom exterior courtyard/street, farClip, outdoor init, and window light adaptation
    const { createClassroomScene } = await import('../src/scene.js');
    const classApi = createClassroomScene(null);
    assert.equal(classApi.seatPose.xrYaw, 0.0, 'Classroom seated VR pose must align straight ahead with desk');
    assert.equal(classApi.standPose.xrYaw, 0.0, 'Classroom standing VR pose must align straight ahead');
    assert.ok(classApi.farClip >= 150, `Classroom farClip must cover exterior vista (>=150), got ${classApi.farClip}`);
    let classSwiftCount = 0;
    let classCarObj = null;
    let classSkyglow = null;
    classApi.scene.traverse((o) => {
      if (o.name === 'classroom_swift') {
        classSwiftCount += 1;
        assert.ok(o.position.x < -12, `classroom swift must initialize outdoors (-X), got x=${o.position.x}`);
      }
      if (o.name === 'classroom_street_car') classCarObj = o;
      if (o.name === 'classroom_night_skyglow') classSkyglow = o;
    });
    assert.equal(classSwiftCount, 2, 'Classroom exterior must initialize 2 swifts outdoors');
    assert.ok(classCarObj && classCarObj.position.x < -12, 'Classroom street car must initialize outdoors on residential street');
    assert.ok(classSkyglow?.isSpotLight && classSkyglow.target.position.x < classSkyglow.position.x && classSkyglow.position.x < -5.0, 'classroom_night_skyglow must aim strictly -X outside classroom wall');
    const stClass = createSimState();
    stClass.sceneId = 'classroom';
    const classCam = new THREE.PerspectiveCamera(62, 16 / 9, 0.02, classApi.farClip);
    classCam.position.set(-3.2, 1.40, 0.0);
    classCam.rotation.set(0, Math.PI * 0.5, 0, 'YXZ');
    classCam.updateMatrixWorld(true);
    stClass.timeOfDay = 'sunny';
    stClass.lightsOn = false;
    classApi.updateScene(0.05, stClass, classCam);
    assert.equal(classSkyglow.intensity, 0, 'classroom_night_skyglow must be 0 in daylight');
    assert.ok(stClass.ambientLightOverride > 0.90, `standing at sunlit classroom window must raise ambient override, got ${stClass.ambientLightOverride}`);
    stClass.timeOfDay = 'night';
    stClass.lightsOn = false;
    classApi.updateScene(0.05, stClass, classCam);
    assert.ok(classSkyglow.intensity > 0, 'classroom_night_skyglow must illuminate exterior palazzine at night');
    const snapClassOutdoor = () => {
      const vals = [];
      classApi.scene.traverse((o) => { if (o.isHemisphereLight || o.isDirectionalLight) vals.push(o.intensity); });
      return vals.join(',');
    };
    const classOutdoorOff = snapClassOutdoor();
    stClass.lightsOn = true;
    classApi.updateScene(0.05, stClass, classCam);
    assert.equal(snapClassOutdoor(), classOutdoorOff, 'Classroom indoor L toggle must not alter global outdoor lights');
    assert.ok(stClass.ambientLightOverride < 0.14, `standing at night classroom window must drop ambient override, got ${stClass.ambientLightOverride}`);
    // Verify cruising street car cycles paint color on wrap
    const initCarColor = classCarObj.children[0].material.color.getHex();
    for (let step = 0; step < 150; step += 1) classApi.updateScene(0.1, stClass, classCam);
    assert.notEqual(classCarObj.children[0].material.color.getHex(), initCarColor, 'Classroom cruising car must cycle color after wrapping');
    classApi.dispose();

    // Verify Downtown Bus Stop headless instantiation, null-renderer safety, zero road envMap reflection, and clean dispose
    const { createDowntownScene } = await import('../src/scene/downtown.js');
    const dtApi = createDowntownScene(null);
    assert.equal(dtApi.id, 'bus_stop');
    assert.equal(dtApi.standPose.xrYaw, 0.0, 'Bus Stop standing VR pose must align down sidewalk');
    assert.equal(dtApi.seatPose.xrYaw, -Math.PI * 0.5, 'Bus Stop bench VR pose must face street');
    assert.ok(dtApi.seatPanBounds.maxX >= 0.28, 'Bus Stop bench seatPanBounds.maxX must accommodate full VR forward lean without drift');
    assert.ok(dtApi.farClip >= 120 && dtApi.pickables.length >= 1, 'Downtown scene must expose farClip and pickable timetable');
    const stDt = createSimState();
    stDt.sceneId = 'bus_stop';
    stDt.timeOfDay = 'night';
    const dtCam = new THREE.PerspectiveCamera(62, 16 / 9, 0.02, dtApi.farClip);
    dtCam.position.copy(dtApi.standPose.position);
    dtApi.updateScene(0.05, stDt, dtCam);
    const dtStars = dtApi.scene.getObjectByName('night_starfield');
    assert.ok(dtStars && dtStars.visible === true, 'Downtown starfield must appear at night');
    stDt.timeOfDay = 'sunny';
    dtApi.updateScene(0.05, stDt, dtCam);
    assert.equal(dtStars.visible, false, 'Downtown starfield must hide in daylight');
    dtApi.dispose();

    // Verify Exam Room windowLight is an inward-facing SpotLight and lighting stays fixed across timeOfDay
    const { createExamRoomScene } = await import('../src/scene/exam_room.js');
    const examApi = createExamRoomScene(null);
    assert.equal(examApi.standPose.xrYaw, 0.0, 'Exam Room standing VR pose must align with room axis');
    let examWinLight = null;
    examApi.scene.traverse((o) => { if (o.name === 'exam_window_light') examWinLight = o; });
    assert.ok(examWinLight?.isSpotLight && examWinLight.target.position.x > examWinLight.position.x, 'Exam Room windowLight must be an inward-facing SpotLight aimed +X away from blinds');
    const stExam = createSimState();
    stExam.sceneId = 'exam_room';
    const examCam = new THREE.PerspectiveCamera(62, 16 / 9, 0.02, 30);
    examCam.position.copy(examApi.seatPose.position);
    const snapExamLights = () => {
      const vals = [];
      examApi.scene.traverse((o) => { if (o.isLight) vals.push(o.intensity); });
      return `${vals.join(',')}|${stExam.eyelidLight.toFixed(4)}`;
    };
    stExam.timeOfDay = 'sunny';
    examApi.updateScene(0.05, stExam, examCam);
    const examSunnySnap = snapExamLights();
    stExam.timeOfDay = 'night';
    examApi.updateScene(0.05, stExam, examCam);
    assert.equal(snapExamLights(), examSunnySnap, 'Exam Room lighting and eyelidLight must stay invariant across timeOfDay');
    examApi.dispose();

    assert.equal(compApi.standPose.xrYaw, 0.0, 'Computer standing VR pose must align with room axis');
    compApi.dispose();
  } finally {
    globalThis.document = prevDocument;
  }
}

// 17. Validate Focus & Fatigue HUD prominence, red/amber escalation, mobile Focus button, & toast suppression during Rest
assert.ok(mainSrc.includes('onFocusToggle'), 'main.js must wire onFocusToggle callback to HUD');
for (const key of ['hud.focus.label', 'toast.focusOn', 'toast.focusOff']) {
  for (const lang of LANGUAGES) {
    assert.notEqual(t(lang, key), key, `missing HUD focus i18n key ${lang}.${key}`);
  }
}
{
  const prevDoc = globalThis.document;
  const makeClassList = (el) => {
    const set = new Set(String(el._className || '').split(/\s+/).filter(Boolean));
    const sync = () => { el._className = [...set].join(' '); };
    return {
      add: (...cs) => { cs.forEach((c) => c && set.add(c)); sync(); },
      remove: (...cs) => { cs.forEach((c) => set.delete(c)); sync(); },
      contains: (c) => set.has(c),
      toggle: (c, force) => {
        const next = force === undefined ? !set.has(c) : Boolean(force);
        if (next) set.add(c); else set.delete(c);
        sync();
        return next;
      },
    };
  };
  const makeNode = (tag) => {
    const el = {
      tagName: String(tag).toUpperCase(),
      _className: '',
      children: [],
      attrs: {},
      textContent: '',
      disabled: false,
      value: 0,
      max: 100,
      set className(v) { this._className = v || ''; this.classList = makeClassList(this); },
      get className() { return this._className; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k]; },
      appendChild(c) { this.children.push(c); return c; },
      replaceChildren(...cs) { this.children = cs; },
      listeners: {},
      addEventListener(type, fn) {
        (this.listeners[type] ||= []).push(fn);
      },
      removeEventListener(type, fn) {
        if (!this.listeners[type]) return;
        this.listeners[type] = this.listeners[type].filter((f) => f !== fn);
      },
      click() {
        for (const fn of this.listeners.click || []) fn({ stopPropagation() {} });
      },
    };
    el.classList = makeClassList(el);
    return el;
  };
  globalThis.document = {
    fullscreenEnabled: true,
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
    exitFullscreen: () => Promise.resolve(),
    createElement: makeNode,
    createElementNS: (_ns, tag) => makeNode(tag),
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
    getElementById: () => null,
    addEventListener() {},
    removeEventListener() {},
  };
  try {
    const { createHud } = await import('../src/hud.js');
    const root = makeNode('div');
    const stHud = createSimState();
    applyPersona(stHud, 'vuarbit_frut');
    stHud.pointerLocked = true;
    stHud.fatigue = 0.2;
    let restToggleCount = 0;
    let vrToggleCount = 0;
    const hud = createHud(root, stHud, {
      onRestToggle: () => {
        restToggleCount += 1;
      },
      onVrToggle: () => {
        vrToggleCount += 1;
      },
    });
    const findByClass = (node, cls) => {
      if (node.classList?.contains(cls)) return node;
      for (const ch of node.children || []) {
        const hit = findByClass(ch, cls);
        if (hit) return hit;
      }
      return null;
    };
    const focusPill = findByClass(root, 'hud-focus-btn');
    const fatigueChip = findByClass(root, 'hud-fatigue-chip');
    const fatiguePct = findByClass(root, 'hud-fatigue-pct');
    const cue = findByClass(root, 'hud-diegetic-cue');
    const toast = findByClass(root, 'hud-toast');
    const mobileRest = findByClass(root, 'hud-mobile-rest');
    const fsBtn = findByClass(root, 'hud-fs-btn');
    const vrBtn = findByClass(root, 'hud-vr-btn');
    const rotateTitle = findByClass(root, 'rotate-title');

    hud.update(stHud);
    assert.ok(vrBtn.classList.contains('is-hidden'), 'VR button must stay hidden on non-WebXR browsers');
    stHud.xrSupported = true;
    hud.update(stHud);
    assert.ok(!vrBtn.classList.contains('is-hidden') && vrBtn.textContent === 'Enter VR', 'VR button must show when xrSupported is true');
    vrBtn.click();
    assert.equal(vrToggleCount, 1, 'VR button click must invoke onVrToggle');
    stHud.xrPresenting = true;
    hud.update(stHud);
    assert.ok(vrBtn.classList.contains('is-active') && vrBtn.textContent === 'Exit VR', 'VR button must reflect presenting state');
    stHud.xrPresenting = false;
    stHud.xrSupported = false;
    hud.update(stHud);
    assert.ok(vrBtn.classList.contains('is-hidden'), 'VR button must hide again when xrSupported is false');
    assert.ok(focusPill.classList.contains('is-on') && !focusPill.classList.contains('is-strained'));
    assert.ok(fatigueChip.classList.contains('is-low') && fatiguePct.textContent === '20%');
    assert.ok(cue.classList.contains('is-hidden'));

    stHud.fatigue = 0.5;
    hud.update(stHud);
    assert.ok(fatigueChip.classList.contains('is-mid') && !focusPill.classList.contains('is-strained'));

    stHud.fatigue = 0.62;
    hud.update(stHud);
    assert.ok(focusPill.classList.contains('is-strained') && !focusPill.classList.contains('is-critical'));
    assert.ok(cue.classList.contains('is-urgent') && !cue.classList.contains('is-critical'));

    stHud.fatigue = 0.75;
    hud.update(stHud);
    assert.ok(focusPill.classList.contains('is-critical') && !focusPill.classList.contains('is-strained'));
    assert.ok(fatigueChip.classList.contains('is-high') && fatiguePct.textContent === '75%');
    assert.ok(cue.classList.contains('is-critical') && !cue.classList.contains('is-urgent'));
    assert.ok(!fsBtn.classList.contains('is-hidden'), 'fullscreen button must show when browser supports fullscreen');
    assert.equal(rotateTitle.textContent, 'Rotate your device');

    stHud.focusing = false;
    hud.update(stHud);
    assert.equal(toast.textContent, 'Focus: OFF (Relaxed)');
    assert.ok(!focusPill.classList.contains('is-on') && !focusPill.classList.contains('is-critical'));

    stHud.focusing = true;
    hud.update(stHud);
    assert.equal(toast.textContent, 'Focus: ON');
    stHud.eyesClosed = true;
    stHud.eyelidClose = 1;
    stHud.focusing = false;
    hud.update(stHud);
    assert.equal(focusPill.textContent, 'Resting');
    assert.equal(focusPill.disabled, true);
    assert.equal(toast.textContent, 'Focus: ON', 'closing eyes via R must not emit a Focus OFF toast');

    stHud.eyesClosed = false;
    stHud.eyelidClose = 0;
    stHud.focusing = true;
    stHud.isTouchDevice = true;
    stHud.fatigue = 0.75;
    hud.update(stHud);
    assert.ok(!mobileRest.classList.contains('is-hidden') && !mobileRest.classList.contains('is-active') && mobileRest.classList.contains('is-critical'));
    mobileRest.click();
    assert.equal(restToggleCount, 1, 'mobile Rest button must invoke onRestToggle');

    // Touch devices disable passive glasses slide & suppress diegetic cue overlay
    stHud.glassesSlide = 0.5;
    stHud.pitch = -0.5;
    stHud.lean = 0.8;
    updateSimState(stHud, 0.1);
    assert.equal(stHud.glassesSlide, 0, 'touch devices must reset/disable passive glasses slide');
    hud.update(stHud);
    assert.ok(cue.classList.contains('is-hidden'), 'diegetic cue must remain hidden on touch devices');

    // Fullscreen button hides while settings drawer is open
    stHud.settingsOpen = true;
    hud.update(stHud);
    assert.ok(fsBtn.classList.contains('is-hidden'), 'fullscreen button must hide when Settings drawer is open');
    stHud.settingsOpen = false;

    applyPersona(stHud, 'normal');
    stHud.fatigue = 0;
    hud.update(stHud);
    assert.ok(mobileRest.classList.contains('is-hidden'), 'mobile Rest button must hide when persona lacks suppression & fatigue');

    // Mobile contextual Grab / Put Back button transitions cleanly on aimingPickable & holding (and no Stand/Sit button exists)
    const mobileBarEl = findByClass(root, 'mobile-action-bar');
    assert.equal(mobileBarEl?.children?.length, 5, 'mobile bar must omit Stand/Sit button in all scenes');
    const mobileGrab = mobileBarEl?.children?.[mobileBarEl.children.length - 1];
    assert.ok(mobileGrab && mobileGrab.classList.contains('is-hidden'), 'mobile Grab button must hide when idle');
    stHud.aimingPickable = true;
    hud.update(stHud);
    assert.ok(!mobileGrab.classList.contains('is-hidden') && mobileGrab.textContent === 'Grab' && !mobileGrab.classList.contains('is-active'));
    stHud.aimingPickable = false;
    stHud.holding = 'jaeger_card';
    hud.update(stHud);
    assert.ok(!mobileGrab.classList.contains('is-hidden') && mobileGrab.textContent === 'Put Back' && mobileGrab.classList.contains('is-active'));
    stHud.holding = null;
    hud.update(stHud);
    assert.ok(mobileGrab.classList.contains('is-hidden'), 'mobile Grab button must hide again after putting object back');

    hud.dispose();
  } finally {
    globalThis.document = prevDoc;
  }
}

// 18. Validate mobile touch tap-to-grab, 1-finger move, 2-finger pinch/rotate, touchcancel safety, and Put Back
{
  const THREE = await import('three');
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const domListeners = new Map();
  const winListeners = new Map();
  const noop = () => {};
  const fakeCanvas = {
    clientWidth: 400,
    clientHeight: 800,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 800 }),
    addEventListener: (type, fn) => domListeners.set(type, fn),
    removeEventListener: (type) => domListeners.delete(type),
  };
  globalThis.document = {
    pointerLockElement: null,
    addEventListener: noop,
    removeEventListener: noop,
  };
  globalThis.window = {
    innerHeight: 800,
    addEventListener: (type, fn) => winListeners.set(type, fn),
    removeEventListener: (type) => winListeners.delete(type),
  };
  try {
    const { createControls } = await import('../src/controls.js');
    const stTouch = createSimState();
    stTouch.isTouchDevice = true;
    const cardMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.01));
    cardMesh.position.set(0, 1.15, -0.45);
    cardMesh.updateMatrixWorld(true);
    let grabbedId = null;
    let worldClicks = 0;
    const fakeSceneApi = {
      defaultMode: 'seated',
      deskPos: new THREE.Vector3(0, 0.74, -0.45),
      seatPose: { position: new THREE.Vector3(0, 1.15, 0), yaw: 0, pitch: 0 },
      standPose: { position: new THREE.Vector3(0, 1.4, 0), yaw: 0, pitch: 0 },
      pickables: [
        {
          id: 'jaeger_card',
          mesh: cardMesh,
          restPosition: cardMesh.position.clone(),
          restQuaternion: cardMesh.quaternion.clone(),
          halfDepth: 0.02,
          defaultHoldZ: 0.30,
        },
      ],
      colliders: [],
      onWorldClick: () => {
        worldClicks += 1;
      },
    };
    const cam = new THREE.PerspectiveCamera(62, 0.5, 0.02, 30);
    const controls = createControls(fakeCanvas, stTouch, fakeSceneApi, {
      onTouchGrab: (item) => {
        grabbedId = item.id;
      },
    });
    controls.update(0.016, cam);
    assert.equal(stTouch.aimingPickable, true, 'aiming directly at card must set aimingPickable');

    // touchcancel must NEVER trigger tap-to-grab or world click
    const onStart = domListeners.get('touchstart');
    const onMove = domListeners.get('touchmove');
    const onEnd = domListeners.get('touchend');
    const onCancel = domListeners.get('touchcancel');
    onStart({ touches: [{ identifier: 1, clientX: 200, clientY: 400 }] });
    onCancel({ type: 'touchcancel', touches: [], changedTouches: [{ identifier: 1, clientX: 200, clientY: 400 }] });
    assert.equal(stTouch.holding, null, 'touchcancel must not grab object');
    assert.equal(worldClicks, 0, 'touchcancel must not trigger world click');

    // Direct tap on card grabs it and notifies touch hint callback
    onStart({ touches: [{ identifier: 2, clientX: 200, clientY: 400 }] });
    onEnd({ type: 'touchend', touches: [], changedTouches: [{ identifier: 2, clientX: 200, clientY: 400 }] });
    assert.equal(stTouch.holding, 'jaeger_card', 'direct tap on pickable must grab it');
    assert.equal(grabbedId, 'jaeger_card');

    // Move card mesh to held position & verify 1-finger drag on held item moves heldOffset.x/y (not camera yaw)
    cardMesh.position.set(stTouch.heldOffset.x, 1.15 + stTouch.heldOffset.y, -stTouch.heldOffset.z);
    cardMesh.updateMatrixWorld(true);
    const startX = stTouch.heldOffset.x;
    const startYaw = stTouch.yaw;
    onStart({ touches: [{ identifier: 3, clientX: 200, clientY: 400 }] });
    onMove({
      preventDefault: noop,
      touches: [{ identifier: 3, clientX: 250, clientY: 360 }],
    });
    assert.ok(stTouch.heldOffset.x > startX + 0.01, '1-finger drag on held card must move heldOffset.x right');
    assert.equal(stTouch.yaw, startYaw, '1-finger drag on held card must not pan camera yaw');
    onEnd({ type: 'touchend', touches: [], changedTouches: [{ identifier: 3, clientX: 250, clientY: 360 }] });

    // Asymmetric 2-finger pinch (one thumb anchored) adjusts heldOffset.z without accidental rotation
    const startZ = stTouch.heldOffset.z;
    onStart({
      touches: [
        { identifier: 4, clientX: 150, clientY: 400 },
        { identifier: 5, clientX: 250, clientY: 400 },
      ],
    });
    onMove({
      preventDefault: noop,
      touches: [
        { identifier: 4, clientX: 150, clientY: 400 },
        { identifier: 5, clientX: 330, clientY: 400 },
      ],
    });
    assert.ok(stTouch.heldOffset.z < startZ - 0.01, 'spreading 2 fingers must pull held object closer');
    assert.equal(stTouch.heldRot.yaw, 0, 'asymmetric pinch must not accidentally rotate reading card');

    // Parallel 2-finger drag tilts/rotates held object
    onMove({
      preventDefault: noop,
      touches: [
        { identifier: 4, clientX: 190, clientY: 400 },
        { identifier: 5, clientX: 370, clientY: 400 },
      ],
    });
    assert.notEqual(stTouch.heldRot.yaw, 0, 'parallel 2-finger drag must rotate held object');
    onEnd({ type: 'touchend', touches: [{ identifier: 4, clientX: 190, clientY: 400 }], changedTouches: [] });

    // Mobile Put Back button calls toggleGrab() and clears holding cleanly
    controls.toggleGrab();
    assert.equal(stTouch.holding, null, 'toggleGrab while holding must put object back');

    // 2-finger pinch when NOT holding leans forward/back (blocked when eyes closed)
    stTouch.lean = 0;
    onStart({
      touches: [
        { identifier: 6, clientX: 150, clientY: 400 },
        { identifier: 7, clientX: 250, clientY: 400 },
      ],
    });
    onMove({
      preventDefault: noop,
      touches: [
        { identifier: 6, clientX: 100, clientY: 400 },
        { identifier: 7, clientX: 300, clientY: 400 },
      ],
    });
    assert.ok(stTouch.lean > 0.2, '2-finger spread while not holding must lean forward');
    const leanedVal = stTouch.lean;
    stTouch.eyesClosed = true;
    onMove({
      preventDefault: noop,
      touches: [
        { identifier: 6, clientX: 140, clientY: 400 },
        { identifier: 7, clientX: 260, clientY: 400 },
      ],
    });
    assert.equal(stTouch.lean, leanedVal, '2-finger pinch-to-lean must be ignored while resting');
    stTouch.eyesClosed = false;
    onEnd({ type: 'touchend', touches: [], changedTouches: [] });

    // Canvas stays inert while Settings is open (settings-backdrop owns outside-tap/click dismiss)
    stTouch.settingsOpen = true;
    onStart({ touches: [{ identifier: 8, clientX: 50, clientY: 50 }] });
    onEnd({ type: 'touchend', touches: [], changedTouches: [{ identifier: 8, clientX: 50, clientY: 50 }] });
    assert.equal(stTouch.holding, null, 'canvas touch while settingsOpen must not grab pickable');
    assert.equal(stTouch.settingsOpen, true, 'settings-backdrop owns dismiss rather than canvas');
    stTouch.settingsOpen = false;

    // Mobile devices must never stand up (no virtual joystick) even in walkable scenes
    stTouch.isTouchDevice = true;
    controls.toggleSeatMode();
    assert.equal(stTouch.mode, 'seated', 'touch device must stay seated on toggleSeatMode');
    controls.setScene({ ...fakeSceneApi, defaultMode: 'standing', canStand: true });
    assert.equal(stTouch.mode, 'seated', 'touch device must start seated even when scene defaultMode is standing');

    // Desktop can stand; touching screen sits back down without phantom click/grab; canvas ignores clicks while Settings is open
    stTouch.isTouchDevice = false;
    controls.toggleSeatMode();
    assert.equal(stTouch.mode, 'standing', 'desktop must be able to stand in walkable scenes');
    const clicksBeforeTouchSit = worldClicks;
    onStart({ touches: [{ identifier: 10, clientX: 200, clientY: 400 }] });
    onEnd({ type: 'touchend', touches: [], changedTouches: [{ identifier: 10, clientX: 200, clientY: 400 }] });
    assert.equal(stTouch.isTouchDevice, true);
    assert.equal(stTouch.mode, 'seated', 'touching screen while standing must return to seated mode');
    assert.equal(stTouch.holding, null, 'standing->seated transition touch must not grab pickable');
    assert.equal(worldClicks, clicksBeforeTouchSit, 'standing->seated transition touch must not trigger world click');
    stTouch.isTouchDevice = false;
    stTouch.settingsOpen = true;
    domListeners.get('click')();
    assert.equal(stTouch.pointerLocked, false, 'canvas click while settingsOpen must not lock pointer');
    stTouch.settingsOpen = false;
    stTouch.eyesClosed = true;
    stTouch.focusing = false;
    winListeners.get('keydown')({ code: 'KeyF', repeat: false, target: null, preventDefault() {} });
    assert.equal(stTouch.focusing, false, 'KeyF must not toggle focusing while eyes are closed');

    controls.dispose();
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
}

// 19. Validate Settings drawer backdrop outside-tap/click dismiss (including multi-touch bezel & ghost-click guard) and touch auto-exit
{
  const prevDoc = globalThis.document;
  const makeFakeEl = (tag) => {
    const classes = new Set();
    const listeners = new Map();
    const attrs = new Map();
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      children: [],
      parentNode: null,
      textContent: '',
      value: '',
      disabled: false,
      get className() {
        return [...classes].join(' ');
      },
      set className(v) {
        classes.clear();
        for (const c of String(v || '').split(/\s+/)) if (c) classes.add(c);
      },
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c),
        toggle: (c, force) => {
          const next = force === undefined ? !classes.has(c) : Boolean(force);
          if (next) classes.add(c);
          else classes.delete(c);
          return next;
        },
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => attrs.get(k) ?? null,
      appendChild(child) {
        child.parentNode = el;
        el.children.push(child);
        return child;
      },
      replaceChildren(...nodes) {
        el.children = [];
        for (const n of nodes) el.appendChild(n);
      },
      contains(target) {
        if (target === el) return true;
        return el.children.some((c) => c.contains?.(target));
      },
      remove() {
        if (el.parentNode) {
          el.parentNode.children = el.parentNode.children.filter((c) => c !== el);
          el.parentNode = null;
        }
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        if (!listeners.has(type)) return;
        listeners.set(type, listeners.get(type).filter((f) => f !== fn));
      },
      dispatch(type, ev = {}) {
        const evt = { stopPropagation() {}, preventDefault() {}, cancelable: true, ...ev };
        for (const fn of listeners.get(type) || []) fn(evt);
        return evt;
      },
      blur() {
        if (globalThis.document.activeElement === el) globalThis.document.activeElement = null;
      },
      focus() {
        globalThis.document.activeElement = el;
      },
    };
    return el;
  };
  globalThis.document = {
    activeElement: null,
    createElement: (tag) => makeFakeEl(tag),
  };
  try {
    const { createSettingsDrawer } = await import('../src/settings.js');
    const root = makeFakeEl('div');
    const st = createSimState();
    st.settingsOpen = false;
    let closeCalls = 0;
    let pickedScene = null;
    const drawerApi = createSettingsDrawer(root, st, {
      onSceneChange: (id) => {
        pickedScene = id;
      },
      onClose: () => {
        closeCalls += 1;
        st.settingsOpen = false;
        drawerApi.sync(st);
      },
    });
    assert.equal(root.children.length, 4, 'settings must mount backdrop, drawer, pickerBackdrop, and pickerSheet');
    const [backdrop, drawer, pickerBackdrop, pickerSheet] = root.children;
    assert.ok(backdrop.classList.contains('settings-backdrop') && backdrop.classList.contains('is-hidden'));
    assert.ok(drawer.classList.contains('settings-drawer') && drawer.classList.contains('is-hidden'));
    assert.ok(pickerBackdrop.classList.contains('picker-backdrop') && pickerBackdrop.classList.contains('is-hidden'));
    assert.ok(pickerSheet.classList.contains('picker-sheet') && pickerSheet.classList.contains('is-hidden'));

    st.settingsOpen = true;
    drawerApi.sync(st);
    assert.equal(backdrop.classList.contains('is-hidden'), false, 'backdrop must show when settingsOpen');
    assert.equal(drawer.classList.contains('is-hidden'), false);

    // Custom picker replaces native <select>: open Environment picker, tap outside to cancel, tap option to pick immediately
    const findFirst = (node, pred) => {
      if (pred(node)) return node;
      for (const c of node.children || []) {
        const hit = findFirst(c, pred);
        if (hit) return hit;
      }
      return null;
    };
    assert.equal(findFirst(drawer, (n) => n.tagName === 'SELECT'), null, 'settings drawer must not use native <select>');
    assert.equal(pickerSheet.tabIndex, -1, 'pickerSheet must be focusable so Escape works even after header click');
    const scenePickerBtn = findFirst(drawer, (n) => n.classList?.contains('setting-select'));
    assert.ok(scenePickerBtn, 'Environment picker trigger button must exist');
    scenePickerBtn.dispatch('click');
    assert.equal(pickerBackdrop.classList.contains('is-hidden'), false, 'opening picker must show picker backdrop');
    assert.equal(pickerSheet.classList.contains('is-hidden'), false, 'opening picker must show picker sheet');
    const pickerListEl = pickerSheet.children[1];
    assert.equal(pickerListEl.children.length, SCENES.length, 'Environment picker must list all scenes');

    // Clicking padding inside pickerList (non-option target) must safely no-op without throwing
    pickerListEl.dispatch('click', { target: pickerListEl });
    assert.equal(pickerSheet.classList.contains('is-hidden'), false, 'clicking pickerList padding must keep picker open');

    // Outside tap on pickerBackdrop closes ONLY picker (Settings stays open)
    let pickerPrevented = false;
    pickerBackdrop.dispatch('touchstart', { changedTouches: [{ identifier: 21, clientX: 20, clientY: 20 }] });
    pickerBackdrop.dispatch('touchend', {
      changedTouches: [{ identifier: 21, clientX: 22, clientY: 21 }],
      cancelable: true,
      preventDefault() {
        pickerPrevented = true;
      },
    });
    assert.equal(pickerPrevented, true, 'pickerBackdrop touchend must suppress ghost click');
    assert.equal(pickerSheet.classList.contains('is-hidden'), true, 'outside tap must dismiss picker');
    assert.equal(st.settingsOpen, true, 'dismissing picker must keep Settings open');
    assert.equal(closeCalls, 0);

    // Escape inside pickerSheet stops propagation and closes ONLY picker
    scenePickerBtn.dispatch('click');
    let escStopped = false;
    pickerSheet.dispatch('keydown', {
      code: 'Escape',
      stopPropagation() {
        escStopped = true;
      },
    });
    assert.equal(escStopped, true, 'Escape on open picker must stop propagation');
    assert.equal(pickerSheet.classList.contains('is-hidden'), true);
    assert.equal(st.settingsOpen, true);

    // Tapping an option picks immediately and closes picker without any Done button
    scenePickerBtn.dispatch('click');
    const computerOpt = pickerListEl.children.find((o) => o.getAttribute('data-picker-value') === 'computer');
    assert.ok(computerOpt, 'Computer option must exist in Environment picker');
    pickerListEl.dispatch('click', { target: computerOpt });
    assert.equal(pickedScene, 'computer', 'tapping picker option must fire onSceneChange immediately');
    assert.equal(pickerSheet.classList.contains('is-hidden'), true, 'selecting option must auto-close picker');

    // Closing Settings while a picker is open must also close the picker
    scenePickerBtn.dispatch('click');
    assert.equal(pickerSheet.classList.contains('is-hidden'), false);
    st.settingsOpen = false;
    drawerApi.sync(st);
    assert.equal(pickerSheet.classList.contains('is-hidden'), true, 'closing Settings must auto-close open picker');
    st.settingsOpen = true;
    drawerApi.sync(st);

    // Drag (>28px) on backdrop must not close drawer, even if browser synthesizes a trailing click
    backdrop.dispatch('touchstart', { changedTouches: [{ identifier: 1, clientX: 40, clientY: 80 }] });
    backdrop.dispatch('touchmove', { changedTouches: [{ identifier: 1, clientX: 90, clientY: 80 }] });
    backdrop.dispatch('touchend', { changedTouches: [{ identifier: 1, clientX: 90, clientY: 80 }] });
    backdrop.dispatch('click');
    assert.equal(closeCalls, 0, 'dragging on backdrop and any trailing synthetic click must not dismiss drawer');
    assert.equal(st.settingsOpen, true);

    // Hybrid mouse click right after a suppressed touch drag still closes via pointerdown reset
    backdrop.dispatch('touchstart', { changedTouches: [{ identifier: 11, clientX: 40, clientY: 80 }] });
    backdrop.dispatch('touchmove', { changedTouches: [{ identifier: 11, clientX: 90, clientY: 80 }] });
    backdrop.dispatch('touchend', { changedTouches: [{ identifier: 11, clientX: 90, clientY: 80 }] });
    backdrop.dispatch('pointerdown', { pointerType: 'mouse' });
    backdrop.dispatch('click');
    assert.equal(closeCalls, 1, 'mouse click after touch drag must still close drawer');
    assert.equal(st.settingsOpen, false);

    // Tap on backdrop closes drawer even while a resting bezel thumb (id=2) stays down, and calls preventDefault
    st.settingsOpen = true;
    drawerApi.sync(st);
    let prevented = false;
    backdrop.dispatch('touchstart', { changedTouches: [{ identifier: 2, clientX: 5, clientY: 200 }] });
    backdrop.dispatch('touchstart', { changedTouches: [{ identifier: 3, clientX: 60, clientY: 120 }] });
    backdrop.dispatch('touchend', {
      changedTouches: [{ identifier: 3, clientX: 64, clientY: 123 }],
      cancelable: true,
      preventDefault() {
        prevented = true;
      },
    });
    assert.equal(closeCalls, 2, 'outside tap on backdrop must close drawer even with second resting touch');
    assert.equal(prevented, true, 'backdrop touchend must call preventDefault to suppress ghost click');
    assert.equal(st.settingsOpen, false);
    assert.ok(backdrop.classList.contains('is-hidden') && drawer.classList.contains('is-hidden'));

    // Desktop click on backdrop closes drawer
    st.settingsOpen = true;
    drawerApi.sync(st);
    backdrop.dispatch('click');
    assert.equal(closeCalls, 3, 'desktop click on backdrop must close drawer');
    assert.equal(st.settingsOpen, false);

    drawerApi.dispose();
    assert.equal(root.children.length, 0, 'dispose must remove both backdrop and drawer');
  } finally {
    globalThis.document = prevDoc;
  }

  const styleSrc = fs.readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.ok(
    styleSrc.includes('.settings-backdrop') &&
      styleSrc.includes('z-index: 19;') &&
      !/left:\s*10px;\s*right:\s*10px;/.test(styleSrc),
    'style.css must provide transparent z-index:19 backdrop and keep an outside-tap gutter on compact viewports'
  );
  assert.ok(
    mainSrc.includes('function closeSettings()') &&
      /onSceneChange\(sceneId\)\s*\{[^}]*switchScene\(sceneId\);[^}]*if \(state\.isTouchDevice\) closeSettings\(\);/.test(mainSrc) &&
      /onSelectPersona\(id\)\s*\{[^}]*applyPersona\(state, id\);[^}]*clearUrlQuery\(\);[^}]*if \(state\.isTouchDevice\) closeSettings\(\);/.test(mainSrc) &&
      /onSelectCustom\(\)\s*\{[^}]*applyCustomProfile\(state, state\.customProfile\);[^}]*clearUrlQuery\(\);[^}]*if \(state\.isTouchDevice\) closeSettings\(\);/.test(mainSrc),
    'main.js must clear stale URL query and auto-exit Settings back to sim on touch when picking Scene, Persona, or Custom'
  );

  // XR rig pose preference, Help legend Exam Room copy, and Car Passenger shadow refresh policy
  const xrSrc = fs.readFileSync(new URL('../src/xr.js', import.meta.url), 'utf8');
  const opticsSrc = fs.readFileSync(new URL('../src/optics.js', import.meta.url), 'utf8');
  assert.ok(xrSrc.includes('pose?.xrYaw ?? pose?.yaw ?? 0'), 'XR rig must prefer body-aligned xrYaw over 2D camera yaw');
  assert.ok(xrSrc.includes('getSceneById(state.sceneId)?.fixedTimeOfDay'), 'XR X button must respect fixedTimeOfDay');
  assert.ok(
    opticsSrc.includes('if (!(isCarScene && shadowTod === \'night\'))') &&
      opticsSrc.includes('const interval = isCarScene ? 1 : shadowInterval;'),
    'optics.js must refresh shadows every frame in sunlit Car Passenger and skip idle night pass'
  );
  for (const lang of LANGUAGES) {
    assert.notEqual(t(lang, 'hud.help.envNoTime'), 'hud.help.envNoTime', `missing ${lang}.hud.help.envNoTime`);
  }
}

// 20. Regression checks from whole-repo ponytail audit
{
  // (a) Frut -> pseudophakic_iol must clear aphakia=0 so IOL does not compute -14 D aphakic blur
  const stFrutToIol = createSimState();
  assert.equal(stFrutToIol.settings.aphakia, 1);
  updateVisualSetting(stFrutToIol, 'lensProfile', 'pseudophakic_iol');
  assert.equal(stFrutToIol.settings.aphakia, 0, 'switching from Frut to pseudophakic_iol must clear aphakia');

  // (b) WebXR OS optics: use osResidualCylD directly (not + astigmatismD) and 0 rad axis for OS IOL/aphakia
  const opticsSrcAudit = fs.readFileSync(new URL('../src/optics.js', import.meta.url), 'utf8');
  assert.ok(
    !opticsSrcAudit.includes('(f.s.astigmatismD || 0) + (f.isIol && !isThisEyeDom ? f.iol.osResidualCylD : 0)') &&
      opticsSrcAudit.includes('uniforms.uAstigmatismD.value = f.iol.osResidualCylD;') &&
      opticsSrcAudit.includes('uniforms.uAstigmatismAxisRad.value = 0.0;'),
    'renderXr must set OS IOL residual cylinder directly and 180-deg (0 rad) axis for OS IOL/aphakia'
  );

  // (c) MOOD II raycaster non-finite/zero-dir safety + reusable out scratch + paused CRT skip
  const nanHit = castMood2Ray(1.5, NaN, 1, 0);
  assertFiniteNumber(nanHit.dist, 'castMood2Ray NaN dist');
  assert.equal(nanHit.dist, 0.08);
  const zeroHit = castMood2Ray(1.5, 1.5, 0, 0);
  assert.equal(zeroHit.dist, 0.08, 'zero-length ray dir must return safe finite hit');
  const outHit = { dist: 0, side: 0, wallType: 0, texU: 0 };
  const retHit = castMood2Ray(1.5, 1.5, 1, 0, 28, outHit);
  assert.equal(retHit, outHit, 'castMood2Ray must write into provided out scratch');
  assert.ok(outHit.dist > 0.08 && outHit.wallType >= 1);

  // (d) Car Passenger spline at z < 0 & reusable out scratch
  const carScratch = { dx: 0, dy: 0, yaw: 0, pitch: 0 };
  const leftBendOff = computeRoadRelativeOffset(-20, 60, carScratch);
  assert.equal(leftBendOff, carScratch, 'computeRoadRelativeOffset must reuse out scratch');
  assert.ok(leftBendOff.dx < -0.5, `left bend at s=60m must curve -X ahead, got ${leftBendOff.dx}`);
  const rightBendOff = computeRoadRelativeOffset(-20, 235, carScratch);
  assert.ok(rightBendOff.dx > 0.5, `right bend at s=235m must curve +X ahead, got ${rightBendOff.dx}`);

  // (e) Downtown southbound car, amber stopping distance, sudden yield clamp, waiting_light reset, curb dead-zone
  const southCar = { z: 2.0, dir: -1, speed: 9.0, cruiseSpeed: 9.0, brakeLightOn: false };
  for (let i = 0; i < 120; i += 1) {
    stepTrafficCar(southCar, 0.05, { roadAspect: 'red', pedAspect: 'green' }, Infinity, false);
  }
  assert.ok(southCar.z - 2.08 >= FAR_STOP_LINE_Z - 0.5 && southCar.speed < 0.05, 'southbound car must hold before FAR_STOP_LINE_Z on red');

  const suddenBus = createBusState(-18.5, 0);
  suddenBus.speed = 8.4;
  for (let i = 0; i < 40; i += 1) {
    stepBusKinematics(suddenBus, 0.05, { roadAspect: 'green', pedAspect: 'red' }, false, Infinity, -10.8);
  }
  assert.ok(suddenBus.z + BUS_HALF_LEN_M <= -10.8 - 1.5, `sudden step-in must not clip player (front=${suddenBus.z + BUS_HALF_LEN_M})`);

  const waitBus = createBusState(-19.5, 0);
  waitBus.speed = 0;
  waitBus.state = 'waiting_light';
  stepBusKinematics(waitBus, 0.05, { roadAspect: 'green', pedAspect: 'red' }, false);
  assert.equal(waitBus.state, 'approaching', 'waiting_light must reset to approaching once green');

  const deadZonePed = { kind: 'crosswalk', x: -0.30, z: -10.3, minX: -1.15, maxX: 8.2, dir: 1, speed: 1.3, walking: false, walkPhase: 0, yaw: 0 };
  stepPedestrian(deadZonePed, 0.1, { roadAspect: 'green', pedAspect: 'red' });
  assert.equal(deadZonePed.walking, false, 'pedestrian in (-0.45,-0.15] curb zone must hold on red');
  assert.equal(deadZonePed.x, -0.30);

  // (f) Headless scene_utils (disposeScene light/InstancedMesh, rapid swap-drop, visible=false occlusion),
  //     paused CRT skip, comic_book/mood2_manual 4-state flip & dispose, and CRT occlusion through PC tower
  const THREE = await import('three');
  const { disposeScene, createEyeOcclusionTracker } = await import('../src/scene/scene_utils.js');
  const { createPersonAssets } = await import('../src/scene/classmates.js');
  const { createSharedVehicleAssets } = await import('../src/scene/vehicles.js');

  const dispScene = new THREE.Scene();
  const dispLight = new THREE.DirectionalLight('#ffffff', 1);
  let lightDisposed = false;
  dispLight.dispose = () => { lightDisposed = true; };
  const dispInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 2);
  let instDisposed = false;
  dispInst.dispose = () => { instDisposed = true; };
  dispScene.add(dispLight, dispInst);
  disposeScene(dispScene);
  assert.equal(lightDisposed, true, 'disposeScene must dispose lights (shadow maps)');
  assert.equal(instDisposed, true, 'disposeScene must dispose InstancedMesh VBOs');
  const pAssets = createPersonAssets();
  pAssets.dispose();
  const vAssets = createSharedVehicleAssets({ withFlatShadows: true });
  vAssets.dispose();

  // Rapid swap-drop snaps earlier dropping pickable to rest; hidden visible=false child does not occlude eyes
  const meshA = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05));
  const restA = new THREE.Vector3(1, 0, 0);
  meshA.position.copy(restA);
  const meshB = new THREE.Group();
  const visFront = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.01));
  const hiddenWide = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.40, 0.01));
  hiddenWide.visible = false;
  meshB.add(visFront, hiddenWide);
  const restB = new THREE.Vector3(-1, 0, 0);
  meshB.position.copy(restB);
  const trackerPickables = [
    { id: 'a', mesh: meshA, restPosition: restA.clone(), restQuaternion: new THREE.Quaternion(), occluderRadius: 0.02, halfDepth: 0.02 },
    { id: 'b', mesh: meshB, restPosition: restB.clone(), restQuaternion: new THREE.Quaternion(), occluderRadius: 0.01, halfDepth: 0.01 },
  ];
  const tracker = createEyeOcclusionTracker({ focusTargets: [], pickables: trackerPickables });
  const trCam = new THREE.PerspectiveCamera(62, 16 / 9, 0.02, 30);
  trCam.position.set(0, 1, 0);
  trCam.updateMatrixWorld(true);
  const trFwd = new THREE.Vector3(0, 0, -1);
  const stTr = createSimState();
  stTr.holding = 'a';
  stTr.heldOffset = { x: 0, y: 0, z: 0.20 };
  tracker.update(0.05, stTr, trCam, trFwd);
  stTr.holding = null;
  tracker.update(0.05, stTr, trCam, trFwd); // item A starts dropping
  stTr.holding = 'b';
  stTr.heldOffset = { x: 0.14, y: 0, z: 0.10 }; // off-axis so visible 2cm front misses eyes while hidden 40cm child covers eyes
  tracker.update(0.05, stTr, trCam, trFwd);
  assert.equal(stTr.occlOD, 0, 'visible=false child mesh must not trigger false OD eye occlusion');
  assert.equal(stTr.occlOS, 0, 'visible=false child mesh must not trigger false OS eye occlusion');
  stTr.holding = null;
  tracker.update(0.05, stTr, trCam, trFwd); // item B starts dropping -> item A must snap to rest
  assert.ok(meshA.position.distanceTo(restA) < 1e-6, 'rapid swap-drop must snap previous dropping item to rest');

  // Headless paused CRT skip, comic_book & mood2_manual 4-state flip, and CRT occlusion through PC tower
  const prevDocument = globalThis.document;
  const noop = () => {};
  const fakeGrad = { addColorStop: noop };
  const fakeCtx = new Proxy(
    {
      createLinearGradient: () => fakeGrad,
      createRadialGradient: () => fakeGrad,
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      measureText: (s) => ({ width: String(s || '').length * 8 }),
    },
    { get(target, key) { return key in target ? target[key] : noop; } }
  );
  globalThis.document = { createElement: () => ({ width: 512, height: 512, getContext: () => fakeCtx }) };
  try {
    const crt = createCrtScreenController();
    const stCrt = createSimState();
    assert.equal(crt.update(0.05, stCrt, 'en'), true, 'CRT initial draw must paint');
    stCrt.settingsOpen = true;
    assert.equal(crt.update(0.1, stCrt, 'en'), false, 'paused CRT must skip periodic mood2 redraws');
    assert.equal(crt.update(0.1, stCrt, 'en'), false, 'paused CRT must remain idle across frames');

    const { createComicBookProp } = await import('../src/scene/comic_book.js');
    const comic = createComicBookProp({ restPos: new THREE.Vector3(0, 0, 0), restEuler: new THREE.Euler() });
    comic.update(0.016, 'it', 1.0);
    comic.update(0.016, 'nl', 0.5);
    const stFlip = createSimState();
    const hitRight = { point: new THREE.Vector3(0.07, 0, 0), object: {} };
    const hitLeft = { point: new THREE.Vector3(-0.07, 0, 0), object: {} };
    assert.equal(comic.pickable.onPrimaryClick(hitLeft, stFlip), false, 'front cover left click must no-op');
    assert.equal(comic.pickable.onPrimaryClick(hitRight, stFlip), true, 'front -> spread 1');
    assert.equal(comic.pickable.onPrimaryClick(hitRight, stFlip), true, 'spread 1 -> spread 2');
    assert.equal(comic.pickable.onPrimaryClick(hitRight, stFlip), true, 'spread 2 -> back');
    assert.equal(comic.pickable.onPrimaryClick(hitRight, stFlip), false, 'back cover right click must no-op');
    assert.equal(comic.pickable.onPrimaryClick(hitLeft, stFlip), true, 'back -> spread 2');
    comic.pickable.onDrop(false);
    comic.update(0.4, 'nl', 1.0);
    assert.equal(comic.pickable.getFlipSideForHit(hitLeft), null, 'animated drop must close comic back to front');
    comic.dispose();

    const { createMood2Manual } = await import('../src/scene/mood2_manual.js');
    const manual = createMood2Manual({ restPosition: new THREE.Vector3(0, 0, 0), restQuaternion: new THREE.Quaternion() });
    manual.update(0.016, 'it');
    assert.equal(manual.pickable.onPrimaryClick(hitRight, stFlip), true);
    assert.equal(manual.pickable.onPrimaryClick(hitRight, stFlip), true);
    assert.equal(manual.pickable.onPrimaryClick(hitRight, stFlip), true);
    assert.equal(manual.pickable.onPrimaryClick(hitRight, stFlip), false);
    manual.pickable.onDrop(false);
    manual.update(0.4, 'it');
    assert.equal(manual.pickable.getFlipSideForHit(hitLeft), null);
    manual.dispose();

    // Computer CRT click blocked when opaque 486 PC tower sits between camera and screen
    const { createComputerScene } = await import('../src/scene/computer.js');
    const compOcc = createComputerScene(null);
    const stOcc = createSimState();
    const rcOcc = new THREE.Raycaster();
    // Standing right of desk at (+1.25, 1.05, -0.35) aiming left straight through PC tower (+0.52, 0.99, -0.35) toward CRT (0, 1.07, -0.31)
    rcOcc.set(new THREE.Vector3(1.25, 1.05, -0.35), new THREE.Vector3(-1.25, 0.02, 0.04).normalize());
    assert.equal(compOcc.onWorldClick(rcOcc, stOcc), false, 'CRT click must be blocked when PC tower occludes screen');
    compOcc.dispose();
  } finally {
    globalThis.document = prevDocument;
  }

  // (g) Settings focused slider sync: external preset change must still update focused range input.value
  const prevDocSet = globalThis.document;
  const makeSetEl = (tag) => {
    const classes = new Set();
    const listeners = new Map();
    const attrs = new Map();
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      children: [],
      parentNode: null,
      textContent: '',
      value: '',
      disabled: false,
      get className() { return [...classes].join(' '); },
      set className(v) { classes.clear(); for (const c of String(v || '').split(/\s+/)) if (c) classes.add(c); },
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c),
        toggle: (c, force) => { const n = force === undefined ? !classes.has(c) : Boolean(force); if (n) classes.add(c); else classes.delete(c); return n; },
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => attrs.get(k) ?? null,
      appendChild(child) { child.parentNode = el; el.children.push(child); return child; },
      replaceChildren(...nodes) { el.children = []; for (const n of nodes) el.appendChild(n); },
      contains(target) { return target === el || el.children.some((c) => c.contains?.(target)); },
      remove() { if (el.parentNode) { el.parentNode.children = el.parentNode.children.filter((c) => c !== el); el.parentNode = null; } },
      addEventListener(type, fn) { (listeners.get(type) || listeners.set(type, []).get(type)).push(fn); },
      removeEventListener(type, fn) { if (listeners.has(type)) listeners.set(type, listeners.get(type).filter((f) => f !== fn)); },
      focus() { globalThis.document.activeElement = el; },
      blur() { if (globalThis.document.activeElement === el) globalThis.document.activeElement = null; },
    };
    return el;
  };
  globalThis.document = { activeElement: null, createElement: makeSetEl };
  try {
    const { createSettingsDrawer } = await import('../src/settings.js');
    const root = makeSetEl('div');
    const stSet = createSimState();
    stSet.settingsOpen = true;
    applyPersona(stSet, 'glaucoma');
    const drawerApi = createSettingsDrawer(root, stSet, {});
    const findRange = (node) => {
      if (node.tagName === 'INPUT' && node.type === 'range') return node;
      for (const c of node.children || []) { const h = findRange(c); if (h) return h; }
      return null;
    };
    const glaucomaRange = findRange(root);
    assert.ok(glaucomaRange && Number(glaucomaRange.value) === 0.55);
    glaucomaRange.focus();
    applyPersona(stSet, 'normal');
    drawerApi.sync(stSet);
    assert.equal(Number(glaucomaRange.value), 0, 'focused slider must still sync .value when preset changes externally');
    drawerApi.dispose();
  } finally {
    globalThis.document = prevDocSet;
  }
}

// P12: Foggy (Nebbia) 4th daytime weather preset + Bus Stop pedestrian peer separation
{
  // (a) Foggy ambient lux, window lux, URL roundtrip & localization
  const luxSunnyCar = computeAmbientLight('sunny', true, 'car_passenger');
  const luxFoggyCar = computeAmbientLight('foggy', true, 'car_passenger');
  const luxDuskCar = computeAmbientLight('dusk', true, 'car_passenger');
  assert.ok(
    luxSunnyCar > luxFoggyCar && luxFoggyCar > luxDuskCar && luxFoggyCar > 0.50,
    `Foggy must sit as a diffuse glare-free daytime baseline between Sunny and Dusk (${luxSunnyCar}, ${luxFoggyCar}, ${luxDuskCar})`
  );
  const luxClassSunnyOn = computeAmbientLight('sunny', true, 'classroom');
  const luxClassFoggyOn = computeAmbientLight('foggy', true, 'classroom');
  assert.ok(
    luxClassFoggyOn < luxClassSunnyOn && luxClassFoggyOn > 0.65,
    `Classroom Foggy + Lights ON (${luxClassFoggyOn}) must stay distinctly below Sunny + ON (${luxClassSunnyOn})`
  );
  const winFoggy = computeWindowAmbientLight(0.45, 'foggy', 1.0, 1.0);
  assert.equal(winFoggy, 0.54, `Foggy window ambient must match outdoor foggy lux (0.54), got ${winFoggy}`);
  const foggyQs = encodeCustomProfileParams(getPersonaById('cataracts').settings, {
    personaId: 'cataracts',
    sceneId: 'bus_stop',
    timeOfDay: 'foggy',
    lightsOn: true,
    glassesOn: false,
  });
  assert.ok(foggyQs.includes('tod=foggy'), `Share URL must encode tod=foggy: ${foggyQs}`);
  const foggyDec = decodeCustomProfileParams(foggyQs);
  assert.equal(foggyDec.timeOfDay, 'foggy', 'Share URL decoder must preserve tod=foggy');
  for (const lang of LANGUAGES) {
    assert.ok(t(lang, 'opt.tod.foggy') !== 'opt.tod.foggy', `opt.tod.foggy must be localized in ${lang}`);
  }
  assert.ok(VR_PANEL_BUTTONS.some((b) => b.id === 'tod_foggy'), 'VR panel must expose tod_foggy button');
  const clockLabels = new Set(['foggy', 'sunny', 'dusk', 'night'].map((tod) => getClockTimeForTod(tod).label));
  assert.equal(clockLabels.size, 4, 'all 4 Time-of-Day presets must map to distinct clock times');
  assert.equal(getClockTimeForTod('foggy').label, '06:30', 'Foggy Morning must show 06:30');
  assert.equal(getClockTimeForTod('sunny').label, '11:15', 'Sunny Day must show 11:15');
  assert.ok(getClockTimeForTod('foggy').tempC < getClockTimeForTod('sunny').tempC, 'Foggy Morning must be cooler than Sunny Day');
  assert.ok(Math.abs(getClockTimeForTod('sunny').minuteRad + Math.PI * 0.5) < 1e-6, '15 min must rotate clockwise (-PI/2)');

  // (b) Foggy scene lighting rigs: tightened fogNear/fogFar, sunless sky, daytime headlights & illuminated bus signs
  const roadSunny = computeRoadLighting('sunny');
  const roadFoggy = computeRoadLighting('foggy');
  assert.equal(roadFoggy.sunVisible, false, 'Car Passenger Foggy must hide direct sun disc');
  assert.ok(roadFoggy.fogFar < roadSunny.fogFar * 0.55, `Car Passenger Foggy fogFar (${roadFoggy.fogFar}) must tighten sharply vs Sunny (${roadSunny.fogFar})`);
  assert.ok(roadFoggy.headlightEmissive > 5.0 && roadFoggy.taillightEmissive > 4.0, 'Car Passenger Foggy must illuminate daytime dipped headlights and taillights');

  const dtSunny = computeDowntownLighting('sunny', true);
  const dtFoggy = computeDowntownLighting('foggy', true);
  assert.equal(dtFoggy.sunVisible, false, 'Downtown Foggy must hide direct sun disc');
  assert.equal(dtFoggy.streetlightsOn, false, 'Downtown Foggy daytime must keep night streetlights off');
  assert.ok(dtFoggy.fogFar < dtSunny.fogFar * 0.50, `Downtown Foggy fogFar (${dtFoggy.fogFar}) must tighten sharply vs Sunny (${dtSunny.fogFar})`);
  assert.ok(dtFoggy.headlightEmissive > 5.0 && dtFoggy.busSignEmissive > dtSunny.busSignEmissive, 'Downtown Foggy must boost daytime headlights & bus route sign luminance');

  const compSunny = computeComputerLighting('sunny', true);
  const compFoggy = computeComputerLighting('foggy', true);
  assert.equal(compFoggy.sunVisible, false, 'Computer Foggy must hide direct sun disc');
  assert.ok(compFoggy.fogFar < compSunny.fogFar * 0.45, `Computer Foggy fogFar (${compFoggy.fogFar}) must veil hilltop vista`);
  assert.ok(compFoggy.eyelidWindowFlux < compSunny.eyelidWindowFlux, 'Computer Foggy must lower direct window glare vs Sunny');

  // (c) Downtown pedestrian-to-pedestrian yielding (no clipping through idle/other commuters)
  const pedWalk = { kind: 'sidewalk', x: -1.35, z: 1.0, minZ: -28, maxZ: 22, dir: 1, speed: 1.24, walkPhase: 0 };
  const pedIdle = { kind: 'idle', x: -1.38, z: 1.68, dir: -1, speed: 0, walkPhase: 0 };
  const greenSig = { roadAspect: 'red', pedAspect: 'green' };
  stepPedestrian(pedWalk, 0.1, greenSig, null, [pedWalk, pedIdle]);
  assert.equal(pedWalk.walking, false, 'sidewalk pedestrian must pause instead of clipping through a peer standing ahead');
  assert.equal(pedWalk.z, 1.0, 'blocked pedestrian must not advance into peer');
  const pedClear = { kind: 'sidewalk', x: -2.80, z: 1.0, minZ: -28, maxZ: 22, dir: 1, speed: 1.24, walkPhase: 0 };
  stepPedestrian(pedClear, 0.1, greenSig, null, [pedClear, pedIdle]);
  assert.equal(pedClear.walking, true, 'pedestrian in clear walkway lane must walk smoothly past shelter commuter');
  assert.ok(pedClear.z > 1.05, 'clear pedestrian must advance along Z');
}

// First-entry VR Controls panel auto-open & quick-panel view transitions
{
  const THREE = await import('three');
  const prevDocument = globalThis.document;
  const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const noop = () => {};
  const drawnTexts = [];
  const fakeCtx = new Proxy(
    { fillText: (text) => drawnTexts.push(String(text)) },
    { get: (tObj, k) => (k in tObj ? tObj[k] : noop) }
  );
  globalThis.document = { createElement: () => ({ width: 512, height: 512, getContext: () => fakeCtx }) };
  let sessionEndListener = null;
  const makeFakeSession = () => ({
    inputSources: [],
    async end() {
      sessionEndListener?.();
    },
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      xr: {
        isSessionSupported: async () => true,
        requestSession: async () => makeFakeSession(),
      },
    },
  });
  try {
    const { createXrQuickPanel } = await import('../src/xr_panel.js');
    const { createXrManager } = await import('../src/xr.js');
    const st = createSimState();
    const headCam = new THREE.PerspectiveCamera(62, 1, 0.02, 30);
    headCam.position.set(0, 1.35, 0);
    headCam.updateMatrixWorld(true);

    // 1. createXrQuickPanel initialView='help' opens directly in help view, supports header lang switch, then switches to main
    let langPicked = null;
    const panel = createXrQuickPanel({
      onLanguageChange(next) {
        langPicked = next;
        st.language = next;
      },
    });
    panel.open(headCam, st, 'help');
    assert.equal(panel.isOpen(), true, 'panel.open(..., "help") must open panel');
    const itBtn = VR_LANG_BUTTONS.find((b) => b.lang === 'it');
    assert.equal(
      panel.setHoverUv({ x: itBtn.x + itBtn.w * 0.5, y: 1 - (itBtn.y + itBtn.h * 0.5) }),
      'lang_it',
      'help view header must hit-test lang_it pill'
    );
    assert.equal(panel.triggerHovered(st), true, 'triggering lang_it in help view must invoke onLanguageChange');
    assert.equal(langPicked, 'it', 'VR language pill must switch language to it');
    st.language = 'en';
    const backBtn = VR_HELP_BUTTONS[0];
    assert.equal(
      panel.setHoverUv({ x: backBtn.x + backBtn.w * 0.5, y: 1 - (backBtn.y + backBtn.h * 0.5) }),
      'help_back',
      'help view must hit-test help_back button'
    );
    assert.equal(panel.triggerHovered(st), true, 'triggering help_back must switch to main view');
    const presetNext = VR_PANEL_BUTTONS[1];
    assert.equal(
      panel.setHoverUv({ x: presetNext.x + presetNext.w * 0.5, y: 1 - (presetNext.y + presetNext.h * 0.5) }),
      'preset_next',
      'after help_back, panel must hit-test main view buttons'
    );
    panel.dispose();

    // 2. createXrManager auto-opens VR Controls once on first rendered VR frame, clears eyesClosed,
    // supports controllerless WebXR select dismissal, and skips auto-open on re-entry
    const fakeXrCam = new THREE.PerspectiveCamera(62, 1, 0.02, 30);
    fakeXrCam.position.set(0, 1.35, 0);
    fakeXrCam.updateMatrixWorld(true);
    let currentSession = null;
    const fakeCtrls = [];
    const makeCtrl = () => {
      const g = new THREE.Group();
      const listeners = new Map();
      g.addEventListener = (ev, fn) => listeners.set(ev, [...(listeners.get(ev) || []), fn]);
      g.removeEventListener = (ev, fn) => listeners.set(ev, (listeners.get(ev) || []).filter((f) => f !== fn));
      g.emit = (ev, payload) => {
        for (const fn of listeners.get(ev) || []) fn(payload);
      };
      fakeCtrls.push(g);
      return g;
    };
    const fakeRenderer = {
      xr: {
        setReferenceSpaceType: noop,
        setFramebufferScaleFactor: noop,
        setFoveation: noop,
        addEventListener(ev, fn) {
          if (ev === 'sessionend') sessionEndListener = fn;
        },
        removeEventListener(ev, fn) {
          if (ev === 'sessionend' && sessionEndListener === fn) sessionEndListener = null;
        },
        getController: () => makeCtrl(),
        async setSession(sess) {
          currentSession = sess;
        },
        getSession: () => currentSession,
        updateCamera: noop,
        getCamera: () => fakeXrCam,
      },
    };
    const fakeSceneApi = {
      scene: new THREE.Scene(),
      seatPose: { position: new THREE.Vector3(0, 1.35, 0), yaw: 0 },
      standPose: { position: new THREE.Vector3(0, 1.6, 0), yaw: 0 },
      bounds: { minX: -4, maxX: 4, minZ: -4, maxZ: 4 },
      colliders: [],
    };
    const xr = createXrManager(fakeRenderer, st, fakeSceneApi, {});
    await Promise.resolve();
    assert.equal(xr.isSupported(), true, 'XR support probe must resolve true');

    // Session ending before first rendered frame must NOT consume the one-time initial panel open
    assert.equal(await xr.enterVr(), true, 'first aborted enterVr must succeed');
    assert.equal(xr.getOverlayScene(), null, 'panel must defer open until first rendered XR frame');
    await xr.exitVr();

    // Real first rendered VR entry with eyesClosed=true must wake eyes and open panel in 'help' view
    drawnTexts.length = 0;
    st.eyesClosed = true;
    assert.equal(await xr.enterVr(), true, 'enterVr must succeed');
    xr.update(0.016, {}, headCam);
    assert.equal(st.eyesClosed, false, 'first-entry auto-open must clear eyesClosed so laser works');
    const overlayScene = xr.getOverlayScene();
    assert.ok(overlayScene !== null, 'first rendered VR frame must auto-open quick panel overlay');
    assert.ok(
      drawnTexts.includes(TRANSLATIONS.en['vr.help.title']),
      'first-entry auto-open must render VR Controls help view, not main view'
    );
    assert.ok(
      drawnTexts.includes(TRANSLATIONS.en['vr.help.lChord']),
      'VR Controls help view must draw prominent Menu chord banner'
    );

    // Controllerless/hand-tracking WebXR select (gamepad=null) must click hovered Close button; gamepad select must not
    const panelMesh = overlayScene.getObjectByName('vuarbit-xr-quick-panel');
    const closeBtn = VR_HELP_BUTTONS[1];
    const closeLocal = new THREE.Vector3(
      (closeBtn.x + closeBtn.w * 0.5 - 0.5) * 0.66,
      (0.5 - (closeBtn.y + closeBtn.h * 0.5)) * 0.54,
      0
    );
    const closeWorld = closeLocal.applyMatrix4(panelMesh.matrixWorld);
    fakeXrCam.lookAt(closeWorld);
    fakeXrCam.updateMatrixWorld(true);
    xr.update(0.016, {}, headCam);
    fakeCtrls[0].emit('select', { data: { gamepad: { buttons: [] } } });
    assert.ok(xr.getOverlayScene() !== null, 'gamepad-backed select must not double-trigger panel outside pollControllers');
    fakeCtrls[0].emit('select', { data: { gamepad: null } });
    assert.equal(xr.getOverlayScene(), null, 'controllerless/hand-tracking WebXR select must dismiss hovered Close button');

    // Holding an object: Right Stick X must smoothly rotate heldRot.yaw (no 30 deg snap-turn),
    // and releasing object while stick is still deflected must not misfire a snap-turn
    const xrRigObj = fakeSceneApi.scene.getObjectByName('vuarbit-xr-rig');
    const rightGp = { axes: [0, 0, 0.9, 0], buttons: [] };
    currentSession.inputSources = [{ handedness: 'right', gamepad: rightGp }];
    st.holding = 'mock_item';
    st.heldRot = { yaw: 0, pitch: 0 };
    const rigYawBeforeHold = xrRigObj.rotation.y;
    xr.update(0.05, {}, headCam);
    assert.ok(st.heldRot.yaw > 0.05, 'right stick X while holding must rotate heldRot.yaw smoothly');
    assert.equal(xrRigObj.rotation.y, rigYawBeforeHold, 'right stick X while holding must NOT 30 deg snap-turn rig');
    st.holding = null;
    xr.update(0.05, {}, headCam);
    assert.equal(xrRigObj.rotation.y, rigYawBeforeHold, 'dropping object while stick is still pushed must not misfire snap-turn');
    rightGp.axes[2] = 0;
    xr.update(0.05, {}, headCam);
    rightGp.axes[2] = 0.9;
    xr.update(0.05, {}, headCam);
    assert.ok(
      Math.abs(xrRigObj.rotation.y - (rigYawBeforeHold - Math.PI / 6)) < 1e-5,
      'after re-centering stick with empty hands, right stick X must resume 30 deg snap-turn'
    );
    currentSession.inputSources = [];

    // Exiting and re-entering VR in the same page session must NOT auto-open again
    await xr.exitVr();
    assert.equal(await xr.enterVr(), true, 'second enterVr must succeed');
    xr.update(0.016, {}, headCam);
    assert.equal(xr.getOverlayScene(), null, 're-entering VR must not auto-open quick panel again');
    await xr.exitVr();
    xr.dispose();
  } finally {
    globalThis.document = prevDocument;
    if (prevNavDesc) {
      Object.defineProperty(globalThis, 'navigator', prevNavDesc);
    } else {
      delete globalThis.navigator;
    }
  }
}

console.log(
  `sim_checks.mjs PASSED: waveform=${wf.waveform.samples_x_deg.length} samples @ ${wf.waveform.sample_rate_hz} Hz (MLN p2p=${wf.phases.mln_occluded.peak_to_peak_deg} deg, SPV=${wf.phases.mln_occluded.slow_phase_velocity_deg_s} deg/s, exo=${wf.exotropia_estimate_deg} deg); all state/persona/MLN/diplopia/exam-room/comic/downtown/computer assertions green.`
);
