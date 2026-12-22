import * as THREE from 'three';
import {
  computeDecompensation,
  computeDiplopiaOffsetDeg,
  computeEffectiveLensPower,
  computeMlnAngleDeg,
  computeMlnFreqScale,
  computeXrEyeSuppression,
  computeXrProjectionParams,
  detectQuestBrowser,
} from './state.js';
import {
  createDefaultVisualSettings,
  computeAcuityBlurUV,
  computeAcuityPassParams,
  computePhotophobiaDrive,
  computeAdaptedExposure,
  stepRetinalAdaptation,
  computeTransientAdaptationGain,
  computeDazzleFactor,
  getEyeSetting,
  resolveGlaucomaViewState,
  resolveIolGlassesOptics,
} from './personas.js';
import visionFrag from './shaders/vision.frag.glsl?raw';

const EYE_HALF_IPD_M = 0.029;
const NEAR_CLIP = 0.02;
const FAR_CLIP = 30.0;
const OD_FOV_DEG = 62;
const TAN_HALF_Y = Math.tan(THREE.MathUtils.degToRad(OD_FOV_DEG * 0.5));
const ALBINISM_ACUITY_FLOOR = 0.0085; // Keep in sync with acuityFloorAlb in vision.frag.glsl
const TARGET_MLN_FREQ_HZ = 2.5; // Calibrated relaxed MLN beat rate (~20 beats / 8 s; ~1.125 Hz calmly focused)
const CVD_TYPE_MAP = { none: 0, deutan: 1, protan: 2, tritan: 3, achromatopsia: 4 };
const LENS_PROFILE_MAP = { none: 0, aphakic_bifocal: 1, single_vision: 2, bifocal: 3, progressive: 4, pseudophakic_iol: 5, sunglasses: 6 };
const FRAME_SHAPE_MAP = { auto: 0, round: 1, rect: 2, rounded_rect: 3, semi_rimless: 4, rimless: 5, half_eye: 6, wrap: 7 };
const FRAME_COLOR_MAP = { auto: 0, amber: 1, charcoal: 2, tortoise: 3, titanium: 4, gold: 5, navy: 6, burgundy: 7 };
const DEFAULT_SETTINGS = createDefaultVisualSettings();

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Exact 4x4 box pre-downsample (4 bilinear taps on full-res OD -> quarter-res) eliminates 2D plaid aliasing on tiny HDR lights
const DOWN_FRAG = /* glsl */ `
  uniform sampler2D tSource;
  uniform vec2 uTexel;
  uniform float uPerceptual;
  varying vec2 vUv;

  vec3 fetchSrc(vec2 uv) {
    vec3 c = texture2D(tSource, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
    return uPerceptual > 0.5 ? sqrt(max(c, vec3(0.0))) : c;
  }

  void main() {
    vec2 d = uTexel;
    vec3 c = fetchSrc(vUv + vec2(-d.x, -d.y))
           + fetchSrc(vUv + vec2( d.x, -d.y))
           + fetchSrc(vUv + vec2(-d.x,  d.y))
           + fetchSrc(vUv + vec2( d.x,  d.y));
    gl_FragColor = vec4(c * 0.25, 1.0);
  }
`;

// Fast 15-tap separable Gaussian for quarter-res +13 D blur, closed eyelids, and MAR-calibrated perceptual acuity
const BLUR_FRAG = /* glsl */ `
  uniform sampler2D tSource;
  uniform vec2 uStep;
  uniform float uHdrBoost;
  uniform float uDecodeSqrt;
  varying vec2 vUv;

  void main() {
    vec3 acc = vec3(0.0);
    float wSum = 0.0;
    for (int i = -7; i <= 7; i++) {
      float fi = float(i);
      float w = exp(-0.5 * (fi * fi) / (3.3 * 3.3));
      vec3 c = texture2D(tSource, clamp(vUv + uStep * fi, vec2(0.002), vec2(0.998))).rgb;
      if (uHdrBoost > 0.5) {
        // Weight true HDR emitters (sun, headlights, lamps > 1.6) above wide PBR specular reflections (car hood <= 1.6)
        float y = max(0.0, dot(c, vec3(0.2126, 0.7152, 0.0722)));
        float ex = max(0.0, y - 1.6);
        c *= 1.0 + ex * 0.85 + ex * ex * 0.22;
      }
      acc += c * w;
      wSum += w;
    }
    vec3 outCol = acc / wSum;
    if (uDecodeSqrt > 0.5) outCol *= outCol;
    gl_FragColor = vec4(outCol, 1.0);
  }
`;

function createEyeRenderTarget(w, h, samples = 0, type = THREE.UnsignedByteType) {
  const depthTexture = new THREE.DepthTexture(w, h);
  depthTexture.type = THREE.UnsignedIntType;
  depthTexture.format = THREE.DepthFormat;

  return new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type,
    depthBuffer: true,
    depthTexture,
    samples,
  });
}

function createBlurRenderTarget(w, h, type = THREE.UnsignedByteType) {
  return new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type,
    depthBuffer: false,
    stencilBuffer: false,
  });
}

function sampleVerticalCoupling(waveform, timeSec) {
  const wf = waveform?.waveform;
  const ys = wf?.samples_y_deg;
  const rate = wf?.sample_rate_hz || 60;
  if (!ys || ys.length === 0) {
    const phase = (timeSec * TARGET_MLN_FREQ_HZ) % 1.0;
    const jerk = (phase < 0.8 ? phase / 0.8 : 1.0 - (phase - 0.8) / 0.2) * 2.2 - 1.1;
    return { dyDeg: jerk * 0.15 };
  }

  const n = ys.length;
  const fIdx = (((timeSec * rate) % n) + n) % n;
  const i0 = Math.floor(fIdx);
  const i1 = (i0 + 1) % n;
  const t = fIdx - i0;
  return { dyDeg: ys[i0] + (ys[i1] - ys[i0]) * t };
}

/**
 * WebGL2 optics pipeline: 4x MSAA OD target + quarter-res separable Gaussian blur,
 * 2.5 Hz MLN oscillopsia, constant-angle VOS 0.15 diplopia, and straight-cut executive aphakic bifocal.
 */
export function createOpticsRenderer(renderer, scene, waveformData, initFarClip = FAR_CLIP) {
  let activeScene = scene;
  const size = new THREE.Vector2();
  renderer.getDrawingBufferSize(size);
  const initW = Math.max(1, size.x);
  const initH = Math.max(1, size.y);
  const aspect = initW / initH;
  const initFar = Number.isFinite(initFarClip) && initFarClip > NEAR_CLIP ? initFarClip : FAR_CLIP;

  const odCamera = new THREE.PerspectiveCamera(OD_FOV_DEG, aspect, NEAR_CLIP, initFar);
  const nonDomCamera = new THREE.PerspectiveCamera(OD_FOV_DEG, aspect, NEAR_CLIP, initFar);

  // Half-float linear HDR targets (with safe 8-bit fallback) so optical defocus/HOAs run in linear light before ACES + sRGB
  const useHalfFloat =
    Boolean(renderer.capabilities?.isWebGL2) &&
    Boolean(renderer.extensions?.has('EXT_color_buffer_float'));
  const rtType = useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

  // 4x WebGL2 MSAA on desktop/mobile OD target; Quest Browser / Adreno 740 disables MSAA (corrupts DepthTexture resolve + stalls XR compositor)
  const isQuest = detectQuestBrowser();
  const odSamples = isQuest ? 0 : 4;
  const shadowInterval = isQuest ? 6 : 2;
  const rtOD = createEyeRenderTarget(initW, initH, odSamples, rtType);
  const blurW = Math.max(1, Math.floor(initW * 0.25));
  const blurH = Math.max(1, Math.floor(initH * 0.25));
  const rtBlurH = createBlurRenderTarget(blurW, blurH, rtType);
  const rtBlurV = createBlurRenderTarget(blurW, blurH, rtType);
  const rtNonDom = createEyeRenderTarget(blurW, blurH, 0, rtType);
  // Compact 96x64 Nyquist-safe separable Gaussian pyramid targets for closed eyelids (zero slicing/diamond/kaleidoscope)
  const rtEyelidH = createBlurRenderTarget(96, 64, rtType);
  const rtEyelidV = createBlurRenderTarget(96, 64, rtType);

  const blurStepUV = 0.0042;
  const blurStepH = new THREE.Vector2(blurStepUV / aspect, 0);
  const blurStepV = new THREE.Vector2(0, blurStepUV);
  const eyelidStepH = new THREE.Vector2(0.030, 0);
  const eyelidStepV = new THREE.Vector2(0, 0.030);
  const acuityStepH = new THREE.Vector2(0, 0);
  const acuityStepV = new THREE.Vector2(0, 0);
  const xrBlurStepH = new THREE.Vector2(blurStepUV, 0);
  const xrBlurStepV = new THREE.Vector2(0, blurStepUV);
  const acuityPair = { h: null, v: null, w: 0, hPx: 0 };
  const xrAcuityPair = { h: null, v: null, w: 0, hPx: 0 };
  let rtXrEye = null;
  let rtXrBlurH = null;
  let rtXrBlurV = null;
  let xrEyeW = 0;
  let xrEyeH = 0;
  const xrEyeCamera = new THREE.PerspectiveCamera();
  xrEyeCamera.matrixAutoUpdate = false;
  xrEyeCamera.matrixWorldAutoUpdate = false;
  const xrOffsetQuat = new THREE.Quaternion();
  const xrOffsetMat = new THREE.Matrix4();
  const xrDipEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const xrDipQuat = new THREE.Quaternion();
  const savedXrViewport = new THREE.Vector4();
  const savedXrScissor = new THREE.Vector4();

  function ensureAcuityPair(pair, acW, acH) {
    if (pair.h && pair.w === acW && pair.hPx === acH) return;
    pair.w = acW;
    pair.hPx = acH;
    if (!pair.h) {
      pair.h = createBlurRenderTarget(acW, acH, rtType);
      pair.v = createBlurRenderTarget(acW, acH, rtType);
    } else {
      pair.h.setSize(acW, acH);
      pair.v.setSize(acW, acH);
    }
  }

  function ensureXrTargets(w, h) {
    const bw = Math.max(1, Math.floor(w));
    const bh = Math.max(1, Math.floor(h));
    if (rtXrEye && xrEyeW === bw && xrEyeH === bh) return;
    xrEyeW = bw;
    xrEyeH = bh;
    const xBlurW = Math.max(1, Math.floor(bw * 0.25));
    const xBlurH = Math.max(1, Math.floor(bh * 0.25));
    if (!rtXrEye) {
      rtXrEye = createEyeRenderTarget(bw, bh, 0, rtType);
      rtXrBlurH = createBlurRenderTarget(xBlurW, xBlurH, rtType);
      rtXrBlurV = createBlurRenderTarget(xBlurW, xBlurH, rtType);
    } else {
      rtXrEye.setSize(bw, bh);
      rtXrBlurH.setSize(xBlurW, xBlurH);
      rtXrBlurV.setSize(xBlurW, xBlurH);
    }
  }
  const downUniforms = {
    tSource: { value: rtOD.texture },
    uTexel: { value: new THREE.Vector2(1 / initW, 1 / initH) },
    uPerceptual: { value: 0.0 },
  };
  const blurUniforms = {
    tSource: { value: rtBlurV.texture },
    uStep: { value: blurStepH },
    uHdrBoost: { value: 0.0 },
    uDecodeSqrt: { value: 0.0 },
  };

  const uniforms = {
    tColorOD: { value: rtOD.texture },
    tAcuityOD: { value: rtOD.texture },
    tBlurOD: { value: rtBlurV.texture },
    tEyelid: { value: rtEyelidV.texture },
    tDepthOD: { value: rtOD.depthTexture },
    tColorNonDom: { value: rtNonDom.texture },
    tDepthNonDom: { value: rtNonDom.depthTexture },
    uHasNonDomRT: { value: 0.0 },
    uAcuityRtBlur: { value: 0.0 },
    uNear: { value: NEAR_CLIP },
    uFar: { value: initFar },
    uAspect: { value: aspect },
    uTime: { value: 0 },
    uGlassesOn: { value: 1 },
    uGlassesSlide: { value: 0 },
    uGlassesHand: { value: 0 },
    uGlassesBounce: { value: 0 },
    uSquint: { value: 0 },
    uEyelidClose: { value: 0 },
    uEyelidLight: { value: 0.35 },
    uAmbientLight: { value: 1.0 },
    uFatigue: { value: 0.08 },
    uOcclOD: { value: 0 },
    uOcclNonDom: { value: 0 },
    uFocusEffort: { value: 0 },
    uCompareNormal: { value: 0 },
    uMlnOffsetUV: { value: new THREE.Vector2(0, 0) },
    uMlnVelUV: { value: 0 },
    uEyeOffset: { value: new THREE.Vector2(0, 0) },
    uExposure: { value: renderer.toneMappingExposure || 1.0 },
    uResolution: { value: new THREE.Vector2(initW, initH) },
    uLensProfile: { value: 1.0 },
    uEyeAphakia: { value: 1.0 },
    uAccomVerg: { value: 1.0 / 3.8 },
    uFrameShape: { value: 0.0 },
    uFrameColor: { value: 0.0 },
    uLensPowerD: { value: 13.0 },
    uEffLensPowerD: { value: 13.0 },
    uNearAddD: { value: 4.0 },
    uLensCylD: { value: 0.0 },
    uLensAxisRad: { value: Math.PI * 0.5 },
    uMyopiaD: { value: 0.0 },
    uPresbyopiaD: { value: 0.0 },
    uAstigmatismD: { value: 0.0 },
    uAstigmatismAxisRad: { value: Math.PI * 0.5 },
    uDomIsOS: { value: 0.0 },
    uAcuityBlurDom: { value: computeAcuityBlurUV(0.70) },
    uAcuityBlurNonDom: { value: computeAcuityBlurUV(0.15) },
    uDiplopiaTan: {
      value: new THREE.Vector2(
        Math.tan(THREE.MathUtils.degToRad(-2.8)),
        Math.tan(THREE.MathUtils.degToRad(0.3)),
      ),
    },
    uPhospheneScale: { value: 1.0 },
    uFloaterScale: { value: 1.0 },
    uFloaterLag: { value: new THREE.Vector2(0, 0) },
    uFloaterLagSlow: { value: new THREE.Vector2(0, 0) },
    uGlaucoma: { value: 0.0 },
    uGlaucomaOther: { value: -1.0 },
    uAmd: { value: 0.0 },
    uAlbinism: { value: 0.0 },
    uCataract: { value: 0.0 },
    uDiabeticRetinopathy: { value: 0.0 },
    uRetinitisPigmentosa: { value: 0.0 },
    uCvdType: { value: 0.0 },
    uCvdSeverity: { value: 0.0 },
    uOsExtraMyopiaD: { value: 0.0 },
    uOsResidualCylD: { value: 0.0 },
    uIolHalo: { value: 0.0 },
    uDazzle: { value: 0.0 },
    uFastOptics: { value: isQuest ? 1.0 : 0.0 },
    uXrEye: { value: 0.0 },
    uProjCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uFovScale: { value: 1.0 },
    uEyeSuppression: { value: 0.0 },
    uVrClipFade: { value: 0.0 },
  };

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const downMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: DOWN_FRAG,
    uniforms: downUniforms,
    depthTest: false,
    depthWrite: false,
  });
  const downScene = new THREE.Scene();
  downScene.add(new THREE.Mesh(quadGeo, downMat));

  const blurMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BLUR_FRAG,
    uniforms: blurUniforms,
    depthTest: false,
    depthWrite: false,
  });
  const blurScene = new THREE.Scene();
  blurScene.add(new THREE.Mesh(quadGeo, blurMat));

  const quadMaterial = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: visionFrag,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });
  const quadScene = new THREE.Scene();
  quadScene.add(new THREE.Mesh(quadGeo, quadMaterial));

  const savedPos = new THREE.Vector3();
  const savedQuat = new THREE.Quaternion();
  const rightVec = new THREE.Vector3();
  const mlnEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const mlnQuat = new THREE.Quaternion();
  const nonDomEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const nonDomQuat = new THREE.Quaternion();

  let elapsed = 0;
  let mlnElapsed = 0;
  let shadowFrame = 0;
  let lastShadowTod = null;
  let lastShadowLights = null;
  let adaptedAmbient = 1.0;
  let smoothConvVergence = 1.0 / 3.8; // Smooth physiological vergence (diopters) prevents 1-frame ghost teleport across edges
  let smoothAccomVerg = 1.0 / 3.8; // Physiological crystalline-lens accommodation vergence (~0.3 s smooth pull)
  let snapScene = true;
  const domAdaptConds = {
    retinitisPigmentosa: 0,
    amd: 0,
    diabeticRetinopathy: 0,
    glaucoma: 0,
    albinism: 0,
    cataract: 0,
    aphakia: 0,
    cvdType: 'none',
    cvdSeverity: 0,
  };
  let floaterLagX = 0;
  let floaterLagY = 0;
  let floaterVelX = 0;
  let floaterVelY = 0;
  let floaterSlowX = 0;
  let floaterSlowY = 0;
  let floaterSlowVelX = 0;
  let floaterSlowVelY = 0;
  let floaterGravityY = 0;

  function stepOpticalFrame(dt, state) {
    elapsed += dt;

    const s = state.settings || DEFAULT_SETTINGS;
    const domIsOS = (s.dominantEye ?? 'OD') === 'OS';
    const lensProfile = s.lensProfile ?? 'aphakic_bifocal';
    const lensProfileCode = LENS_PROFILE_MAP[lensProfile] ?? 1;
    const vodAcuity = s.vodAcuity ?? 0.70;
    const vosAcuity = s.vosAcuity ?? 0.15;
    const rawDomBlur = computeAcuityBlurUV(domIsOS ? vosAcuity : vodAcuity);
    const acuityBlurNonDom = computeAcuityBlurUV(domIsOS ? vodAcuity : vosAcuity);
    const dipDeg = computeDiplopiaOffsetDeg(state.focusDistM, s);
    const hasDiplopia = Math.abs(dipDeg.dxDeg) >= 0.01 || Math.abs(dipDeg.dyDeg) >= 0.01;
    // In phakic binocular viewing without diplopia, blend non-dominant acuity via binocular summation so OS acuity stays active
    const acuityBlurDom =
      (s.aphakia || 0) <= 0.5 && !hasDiplopia
        ? rawDomBlur * 0.75 + acuityBlurNonDom * 0.25
        : rawDomBlur;
    const mlnUserScale = s.mlnScale ?? 1.0;

    // Calibrated MLN (2.5 Hz relaxed, ~1.125 Hz calmly focused) + Alexander's law directional gaze asymmetry:
    // Closed eyelids behave like open + Focused (unaffected by monocular occlusion or gaze pan).
    const domSign = domIsOS ? -1 : 1;
    const isClosed = Boolean(state.eyesClosed);
    const effOccl = isClosed ? 0 : (state.occlusionLevel || 0);
    const effFocus = isClosed ? 1.0 : (state.focusStrength || 0);
    const beatDir =
      effOccl > 0.08
        ? (state.occlOD || 0) > (state.occlOS || 0)
          ? -1
          : 1
        : domSign;
    const gazeSpike = isClosed ? 0 : Math.min(1.0, (state.gazeVel || 0) * 1.10);
    const fastPanSpike = isClosed ? 0 : Math.min(1.0, Math.max(0, beatDir * (state.gazeVelX || 0)) * 1.15);

    const isNormal = Boolean(state.compareNormal);
    const beatIdx = Math.floor(mlnElapsed * TARGET_MLN_FREQ_HZ);
    const freqScale = isNormal
      ? 1.0
      : computeMlnFreqScale(effFocus, state.fatigue || 0, effOccl, fastPanSpike, beatIdx);
    mlnElapsed += dt * freqScale;

    const wave = sampleVerticalCoupling(waveformData, elapsed);
    const decomp = computeDecompensation(state.fatigue || 0);
    const decompBoost = 1.0 + 0.25 * decomp;
    const mlnScale =
      isNormal || mlnUserScale <= 0.005
        ? 0
        : THREE.MathUtils.clamp(mlnUserScale * decompBoost, 0, 2.2);
    const mln =
      isNormal || mlnUserScale <= 0.005
        ? { dxDeg: 0, dyDeg: 0, velDegS: 0 }
        : computeMlnAngleDeg(
            wave,
            mlnElapsed,
            TARGET_MLN_FREQ_HZ,
            effOccl,
            mlnScale,
            gazeSpike,
            effFocus,
            beatDir,
            fastPanSpike,
          );
    let effVelDegS = mln.velDegS * freqScale;

    // Continuous ~3.8 Hz infantile horizontal pendular/jerk nystagmus for ocular albinism & achromatopsia (independent of MLN; Focus steadies at fatigue cost)
    const photoDrive = computePhotophobiaDrive(s);
    if (!isNormal && photoDrive > 0.005) {
      const albAmp =
        photoDrive *
        1.45 *
        (1.0 + 0.30 * decomp) *
        (1.0 - 0.55 * (state.focusStrength || 0)) *
        (1.0 - 0.65 * (state.eyelidClose || 0));
      const albOmega = 2.0 * Math.PI * 3.8;
      const albPhase = elapsed * albOmega;
      mln.dxDeg += albAmp * (Math.sin(albPhase) + 0.22 * Math.sin(2.0 * albPhase + 0.4));
      effVelDegS += albAmp * albOmega * (Math.cos(albPhase) + 0.44 * Math.cos(2.0 * albPhase + 0.4));
    }

    mlnEuler.set(
      THREE.MathUtils.degToRad(mln.dyDeg),
      THREE.MathUtils.degToRad(-mln.dxDeg),
      0,
      'YXZ',
    );
    mlnQuat.setFromEuler(mlnEuler);

    // Refresh shadow map periodically when active, or immediately when lighting changes while paused.
    // In VR, skip periodic 2048x2048 shadow spikes on static-shadow scenes & closed eyelids to hold locked 90 Hz (prevents ATW glasses wobble).
    const shadowTod = state.timeOfDay || 'sunny';
    const shadowLights = state.lightsOn !== false;
    const lightingDirty = shadowTod !== lastShadowTod || shadowLights !== lastShadowLights;
    if (lightingDirty) {
      lastShadowTod = shadowTod;
      lastShadowLights = shadowLights;
      renderer.shadowMap.needsUpdate = true;
    } else if (!state.settingsOpen && (state.eyelidClose || 0) < 0.995) {
      const isCarScene = state.sceneId === 'car_passenger';
      if (!(isCarScene && shadowTod === 'night')) {
        if (state.xrPresenting) {
          const xrInterval = isCarScene ? 2 : state.sceneId === 'classroom' ? 30 : 0;
          if (xrInterval > 0 && shadowFrame % xrInterval === 0) {
            renderer.shadowMap.needsUpdate = true;
          }
        } else {
          const interval = isCarScene ? 1 : shadowInterval;
          if (shadowFrame % interval === 0) {
            renderer.shadowMap.needsUpdate = true;
          }
        }
      }
      shadowFrame += 1;
    }

    // Keep physiological vergence smoothly tracked down to 6 cm (no 22 cm wall that flips OS to the right!)
    const stepDtConv = Math.min(dt || 0, 0.1);
    const targetVerg = 1.0 / THREE.MathUtils.clamp(state.focusDistM || 3.8, 0.06, 20.0);
    smoothConvVergence += (targetVerg - smoothConvVergence) * (1 - Math.exp(-8.5 * stepDtConv));
    // Natural human accommodation tracks gaze distance (~0.25-0.35 s smooth pull, clamped to physiological [0..8 D])
    const snapNow = snapScene;
    snapScene = false;
    const targetAccom = THREE.MathUtils.clamp(1.0 / THREE.MathUtils.clamp(state.focusDistM || 3.8, 0.12, 30.0), 0.0, 8.0);
    if (snapNow) {
      smoothAccomVerg = targetAccom;
      smoothConvVergence = targetVerg;
    } else {
      smoothAccomVerg += (targetAccom - smoothAccomVerg) * (1 - Math.exp(-5.5 * stepDtConv));
    }

    // Single-state logarithmic (Weber-Fechner) retinal adaptation modulated by clinical pathology (dominant eye):
    const domEyeKey = state.previewEye === 'OD' || state.previewEye === 'OS'
      ? state.previewEye
      : domIsOS
        ? 'OS'
        : 'OD';
    domAdaptConds.retinitisPigmentosa = getEyeSetting(s, 'retinitisPigmentosa', domEyeKey);
    domAdaptConds.amd = getEyeSetting(s, 'amd', domEyeKey);
    domAdaptConds.diabeticRetinopathy = getEyeSetting(s, 'diabeticRetinopathy', domEyeKey);
    domAdaptConds.glaucoma = resolveGlaucomaViewState(s, state.previewEye).adaptGlaucoma;
    domAdaptConds.cataract = getEyeSetting(s, 'cataract', domEyeKey);
    domAdaptConds.albinism = s.albinism || 0;
    domAdaptConds.aphakia = s.aphakia || 0;
    domAdaptConds.cvdType = s.cvdType || 'none';
    domAdaptConds.cvdSeverity = s.cvdSeverity || 0;
    const sunglassesOn = !isNormal && Boolean(state.glassesOn) && lensProfile === 'sunglasses';
    const sceneAmbient = THREE.MathUtils.clamp((state.ambientLight ?? 1.0) * (sunglassesOn ? 0.55 : 1.0), 0.03, 1.0);
    const liveAmbient = THREE.MathUtils.lerp(sceneAmbient, 0.04, THREE.MathUtils.clamp(state.eyelidClose || 0, 0, 1));
    if (isNormal || snapNow) {
      adaptedAmbient = liveAmbient;
    } else {
      adaptedAmbient = stepRetinalAdaptation(adaptedAmbient, liveAmbient, Math.min(dt || 0, 0.1), domAdaptConds, sunglassesOn);
    }
    const adaptedExposure = computeAdaptedExposure(adaptedAmbient);
    const transientGain = isNormal ? 1.0 : computeTransientAdaptationGain(liveAmbient, adaptedAmbient);
    const dazzle = isNormal ? 0.0 : computeDazzleFactor(transientGain, domAdaptConds, sunglassesOn);

    // Two-layer overdamped viscoelastic vitreous fluid model (posterior near-retina gel + slow liquefied core + gravity settle)
    const lagDt = Math.min(dt || 0, 0.1);
    const gx = state.settingsOpen ? 0 : (state.gazeVelX || 0);
    const gy = state.settingsOpen ? 0 : (state.gazeVelY || 0);
    floaterVelX += (-gx * 0.42 - floaterLagX * 3.2 - floaterVelX * 4.0) * lagDt;
    floaterVelY += (-gy * 0.42 - floaterLagY * 3.2 - floaterVelY * 4.0) * lagDt;
    floaterVelX = THREE.MathUtils.clamp(floaterVelX, -1.0, 1.0);
    floaterVelY = THREE.MathUtils.clamp(floaterVelY, -0.8, 0.8);
    floaterLagX = THREE.MathUtils.clamp(floaterLagX + floaterVelX * lagDt, -0.18, 0.18);
    floaterLagY = THREE.MathUtils.clamp(floaterLagY + floaterVelY * lagDt, -0.14, 0.14);
    floaterSlowVelX += (-gx * 0.68 - floaterSlowX * 1.1 - floaterSlowVelX * 2.3) * lagDt;
    floaterSlowVelY += (-gy * 0.68 - floaterSlowY * 1.1 - floaterSlowVelY * 2.3) * lagDt;
    floaterSlowVelX = THREE.MathUtils.clamp(floaterSlowVelX, -1.2, 1.2);
    floaterSlowVelY = THREE.MathUtils.clamp(floaterSlowVelY, -0.95, 0.95);
    floaterSlowX = THREE.MathUtils.clamp(floaterSlowX + floaterSlowVelX * lagDt, -0.34, 0.34);
    floaterSlowY = THREE.MathUtils.clamp(floaterSlowY + floaterSlowVelY * lagDt, -0.26, 0.26);
    if (!state.settingsOpen) {
      const gazeMag = Math.hypot(gx, gy);
      if (gazeMag < 0.35) {
        floaterGravityY = THREE.MathUtils.clamp(floaterGravityY - 0.014 * lagDt, -0.085, 0.04);
      } else {
        floaterGravityY = THREE.MathUtils.clamp(floaterGravityY + Math.min(0.18, Math.abs(gy) * 0.045 + gazeMag * 0.015) * lagDt, -0.085, 0.04);
      }
    }

    const isIol = lensProfile === 'pseudophakic_iol';
    const iol = isIol ? resolveIolGlassesOptics(s, state.glassesSlot, state.glassesOn) : null;
    const activeLensPowerD = isIol ? iol.lensPowerD : (s.lensPowerD ?? 13.0);
    const activeLensCylD = isIol ? iol.lensCylD : (s.lensCylD || 0);
    const effFrameShape = isIol && (!s.frameShape || s.frameShape === 'auto') ? iol.frameShape : s.frameShape;
    const effFrameColor = isIol && (!s.frameColor || s.frameColor === 'auto') ? iol.frameColor : s.frameColor;

    return {
      s,
      domIsOS,
      domSign,
      isNormal,
      lensProfile,
      lensProfileCode,
      vodAcuity,
      vosAcuity,
      acuityBlurDom,
      acuityBlurNonDom,
      dipDeg,
      hasDiplopia,
      mln,
      effVelDegS,
      adaptedExposure,
      transientGain,
      dazzle,
      isIol,
      iol,
      activeLensPowerD,
      activeLensCylD,
      effFrameShape,
      effFrameColor,
    };
  }

  function applyEyeClinicalUniforms(f, eye, isThisEyeDom = true) {
    const { s } = f;
    const isOs = eye === 'OS';
    const hasExplicitOsMyopia = isOs && Boolean(s.os && Object.hasOwn(s.os, 'myopiaD'));
    const hasExplicitOsAstig = isOs && Boolean(s.os && Object.hasOwn(s.os, 'astigmatismD'));
    const hasExplicitOsAxis = isOs && Boolean(s.os && Object.hasOwn(s.os, 'astigmatismAxisDeg'));

    uniforms.uGlaucoma.value = getEyeSetting(s, 'glaucoma', eye);
    uniforms.uAmd.value = getEyeSetting(s, 'amd', eye);
    uniforms.uCataract.value = getEyeSetting(s, 'cataract', eye);
    uniforms.uDiabeticRetinopathy.value = getEyeSetting(s, 'diabeticRetinopathy', eye);
    uniforms.uRetinitisPigmentosa.value = getEyeSetting(s, 'retinitisPigmentosa', eye);
    uniforms.uPresbyopiaD.value = getEyeSetting(s, 'presbyopiaD', eye);

    const baseMyopiaD = getEyeSetting(s, 'myopiaD', eye);
    uniforms.uMyopiaD.value =
      baseMyopiaD + (!isThisEyeDom && f.isIol && !hasExplicitOsMyopia ? f.iol.osExtraMyopiaD : 0);

    const eyeAstigD = getEyeSetting(s, 'astigmatismD', eye);
    const eyeAxisRad = THREE.MathUtils.degToRad(getEyeSetting(s, 'astigmatismAxisDeg', eye));
    if (!isThisEyeDom && f.isIol && f.iol.osResidualCylD > 0.005 && !hasExplicitOsAstig) {
      uniforms.uAstigmatismD.value = f.iol.osResidualCylD;
      uniforms.uAstigmatismAxisRad.value = hasExplicitOsAxis ? eyeAxisRad : 0.0;
    } else if (!isThisEyeDom && (s.aphakia || 0) > 0.5 && !hasExplicitOsAxis) {
      uniforms.uAstigmatismD.value = eyeAstigD;
      uniforms.uAstigmatismAxisRad.value = 0.0;
    } else {
      uniforms.uAstigmatismD.value = eyeAstigD;
      uniforms.uAstigmatismAxisRad.value = eyeAxisRad;
    }
  }

  function applyCommonUniforms(state, f) {
    const { s } = f;
    uniforms.uTime.value = elapsed;
    uniforms.uGlassesOn.value = state.glassesOn ? 1.0 : 0.0;
    uniforms.uGlassesSlide.value = state.glassesSlide || 0.0;
    uniforms.uGlassesHand.value = state.glassesHand || 0.0;
    uniforms.uGlassesBounce.value = state.glassesBounce || 0.0;
    uniforms.uSquint.value = state.squint || 0.0;
    uniforms.uEyelidClose.value = state.eyelidClose || 0.0;
    uniforms.uEyelidLight.value = state.eyelidLight ?? 0.35;
    uniforms.uAmbientLight.value = state.ambientLight ?? 1.0;
    uniforms.uFatigue.value = state.fatigue || 0.0;
    uniforms.uFocusEffort.value = state.focusStrength || 0.0;
    uniforms.uCompareNormal.value = f.isNormal ? 1.0 : 0.0;
    uniforms.uExposure.value = (renderer.toneMappingExposure || 1.0) * f.adaptedExposure * f.transientGain;
    uniforms.uDazzle.value = f.dazzle;
    uniforms.uMlnOffsetUV.value.set(f.mln.dxDeg / 62.0, f.mln.dyDeg / 62.0);
    uniforms.uMlnVelUV.value = THREE.MathUtils.clamp(Math.abs(f.effVelDegS) / 1350.0, 0.0, 0.011);
    uniforms.uEyeOffset.value.set(
      -Math.tan(state.eyeYaw || 0) / (2.0 * TAN_HALF_Y),
      Math.tan(state.eyePitch || 0) / (2.0 * TAN_HALF_Y),
    );
    uniforms.uLensProfile.value = f.lensProfileCode;
    uniforms.uEyeAphakia.value = (s.aphakia || 0) > 0.5 ? 1.0 : 0.0;
    uniforms.uAccomVerg.value = smoothAccomVerg;
    uniforms.uFrameShape.value = FRAME_SHAPE_MAP[f.effFrameShape] ?? 0;
    uniforms.uFrameColor.value = FRAME_COLOR_MAP[f.effFrameColor] ?? 0;
    uniforms.uLensPowerD.value = f.activeLensPowerD;
    uniforms.uEffLensPowerD.value = computeEffectiveLensPower(f.activeLensPowerD, state.glassesSlide || 0);
    uniforms.uNearAddD.value = s.nearAddD ?? 4.0;
    uniforms.uLensCylD.value = f.activeLensCylD;
    uniforms.uLensAxisRad.value = THREE.MathUtils.degToRad(s.lensAxisDeg ?? 90);
    uniforms.uDomIsOS.value = f.domIsOS ? 1.0 : 0.0;
    // Slider 100% = 2x raw flash gain (matches clinical reference)
    uniforms.uPhospheneScale.value = (s.phosphenes ?? 1.0) * 2.0;
    uniforms.uFloaterScale.value = s.floaters ?? 1.0;
    uniforms.uFloaterLag.value.set(floaterLagX, floaterLagY);
    uniforms.uFloaterLagSlow.value.set(floaterSlowX, THREE.MathUtils.clamp(floaterSlowY + floaterGravityY, -0.30, 0.28));
    uniforms.uAlbinism.value = s.albinism || 0;
    uniforms.uCvdType.value = CVD_TYPE_MAP[s.cvdType] ?? 0;
    uniforms.uCvdSeverity.value = s.cvdSeverity || 0.0;
    uniforms.uOsExtraMyopiaD.value = f.isIol ? f.iol.osExtraMyopiaD : 0.0;
    uniforms.uOsResidualCylD.value = f.isIol ? f.iol.osResidualCylD : 0.0;
    uniforms.uIolHalo.value = f.isIol ? 1.0 : 0.0;
    applyEyeClinicalUniforms(f, f.domIsOS ? 'OS' : 'OD', true);
  }

  function renderEyelidLightField(sourceTex, aspectVal, fovScaleVal = 1.0) {
    const safeAspect = Math.max(0.5, aspectVal);
    const invFov = 1.0 / Math.max(0.5, fovScaleVal);
    // 2-stage cascaded separable Gaussian (each step <= input sigma -> zero slicing on point sun/lamps, zero bilinear diamonds)
    const s1 = 0.014 * invFov;
    eyelidStepH.set(s1 / safeAspect, 0);
    eyelidStepV.set(0, s1);
    blurUniforms.tSource.value = sourceTex;
    blurUniforms.uStep.value = eyelidStepH;
    blurUniforms.uHdrBoost.value = 1.0;
    renderer.setRenderTarget(rtEyelidH);
    renderer.render(blurScene, quadCamera);
    blurUniforms.uHdrBoost.value = 0.0;

    blurUniforms.tSource.value = rtEyelidH.texture;
    blurUniforms.uStep.value = eyelidStepV;
    renderer.setRenderTarget(rtEyelidV);
    renderer.render(blurScene, quadCamera);

    const s2 = 0.024 * invFov;
    eyelidStepH.set(s2 / safeAspect, 0);
    eyelidStepV.set(0, s2);
    blurUniforms.tSource.value = rtEyelidV.texture;
    blurUniforms.uStep.value = eyelidStepH;
    renderer.setRenderTarget(rtEyelidH);
    renderer.render(blurScene, quadCamera);

    blurUniforms.tSource.value = rtEyelidH.texture;
    blurUniforms.uStep.value = eyelidStepV;
    renderer.setRenderTarget(rtEyelidV);
    renderer.render(blurScene, quadCamera);
  }

  /**
   * True 15x15 separable perceptual-domain (sqrt) Gaussian calibrated to MAR acuity blur radius (shared by 2D & WebXR).
   * Returns baked radius UV when rendered into pair.v, or 0 when skipped.
   */
  function bakeAcuityIfNeeded(pair, srcTex, srcW, srcH, domBlur, f, state, fovScaleVal = 1.0) {
    if (f.isNormal || (state.eyelidClose || 0) >= 0.995 || (!state.glassesOn && (f.s.aphakia || 0) > 0.5)) {
      return 0.0;
    }
    const alb = f.s.albinism || 0;
    const targetBlur = Math.max(domBlur, alb * alb * ALBINISM_ACUITY_FLOOR);
    const p = computeAcuityPassParams(srcW, srcH, targetBlur, fovScaleVal);
    if (!p.active) return 0.0;
    ensureAcuityPair(pair, p.acW, p.acH);

    downUniforms.tSource.value = srcTex;
    downUniforms.uTexel.value.set(p.downTexelX, p.downTexelY);
    downUniforms.uPerceptual.value = 1.0;
    renderer.setRenderTarget(pair.v);
    renderer.render(downScene, quadCamera);
    downUniforms.uPerceptual.value = 0.0;

    acuityStepH.set(p.stepUV / p.eyeAspect, 0);
    acuityStepV.set(0, p.stepUV);
    blurUniforms.tSource.value = pair.v.texture;
    blurUniforms.uStep.value = acuityStepH;
    blurUniforms.uHdrBoost.value = 0.0;
    blurUniforms.uDecodeSqrt.value = 0.0;
    renderer.setRenderTarget(pair.h);
    renderer.render(blurScene, quadCamera);

    blurUniforms.tSource.value = pair.h.texture;
    blurUniforms.uStep.value = acuityStepV;
    blurUniforms.uDecodeSqrt.value = 1.0;
    renderer.setRenderTarget(pair.v);
    renderer.render(blurScene, quadCamera);
    blurUniforms.uDecodeSqrt.value = 0.0;
    return targetBlur;
  }

  function render(dt, state) {
    const f = stepOpticalFrame(dt, state);

    savedPos.copy(odCamera.position);
    savedQuat.copy(odCamera.quaternion);
    rightVec.set(1, 0, 0).applyQuaternion(savedQuat);

    odCamera.position.copy(savedPos).addScaledVector(rightVec, f.isNormal ? 0 : EYE_HALF_IPD_M * f.domSign);
    odCamera.quaternion.copy(savedQuat).multiply(mlnQuat);
    odCamera.updateMatrixWorld(true);

    const prevTarget = renderer.getRenderTarget();

    renderer.setRenderTarget(rtOD);
    renderer.clear();
    renderer.render(activeScene, odCamera);
    renderer.shadowMap.needsUpdate = false;

    // Render quarter-res stereo 2nd camera ONLY when dominant eye is genuinely covered by an obstacle while non-dom is open
    // (keeps workbook reading & held-item inspection at 100% single-pass 60 FPS with OS strictly left!)
    const occlDom = f.domIsOS ? (state.occlOS || 0) : (state.occlOD || 0);
    const occlNonDom = f.domIsOS ? (state.occlOD || 0) : (state.occlOS || 0);
    const domCoveredByObstacle = !state.holding && occlDom > 0.45 && occlNonDom < 0.55;
    const renderNonDom = !f.isNormal && (state.eyelidClose || 0) < 0.995 && f.hasDiplopia && domCoveredByObstacle;
    if (renderNonDom) {
      const convYaw = Math.atan((EYE_HALF_IPD_M * 2.0) * smoothConvVergence) * -f.domSign;
      nonDomEuler.set(
        THREE.MathUtils.degToRad(-f.dipDeg.dyDeg),
        convYaw + THREE.MathUtils.degToRad(f.dipDeg.dxDeg),
        0,
        'YXZ',
      );
      nonDomQuat.setFromEuler(nonDomEuler);
      nonDomCamera.position.copy(savedPos).addScaledVector(rightVec, -EYE_HALF_IPD_M * f.domSign);
      nonDomCamera.quaternion.copy(odCamera.quaternion).multiply(nonDomQuat);
      nonDomCamera.updateMatrixWorld(true);

      renderer.setRenderTarget(rtNonDom);
      renderer.clear();
      renderer.render(activeScene, nonDomCamera);
    }

    // Quarter-res Gaussian blur feeds open-eye DoF/bokeh and band-limits closed-eyelid light field (prevents point-source slicing)
    downUniforms.tSource.value = rtOD.texture;
    downUniforms.uTexel.value.set(1 / rtOD.width, 1 / rtOD.height);
    downUniforms.uPerceptual.value = 0.0;
    renderer.setRenderTarget(rtBlurV);
    renderer.render(downScene, quadCamera);

    blurUniforms.tSource.value = rtBlurV.texture;
    blurUniforms.uStep.value = blurStepH;
    blurUniforms.uHdrBoost.value = 0.0;
    blurUniforms.uDecodeSqrt.value = 0.0;
    renderer.setRenderTarget(rtBlurH);
    renderer.render(blurScene, quadCamera);

    blurUniforms.tSource.value = rtBlurH.texture;
    blurUniforms.uStep.value = blurStepV;
    renderer.setRenderTarget(rtBlurV);
    renderer.render(blurScene, quadCamera);

    const previewEye = state.previewEye === 'OD' || state.previewEye === 'OS' ? state.previewEye : null;
    const activeDomBlur = previewEye
      ? computeAcuityBlurUV(previewEye === 'OS' ? f.vosAcuity : f.vodAcuity)
      : f.acuityBlurDom;
    const bakedAcuityBlur = bakeAcuityIfNeeded(acuityPair, rtOD.texture, rtOD.width, rtOD.height, activeDomBlur, f, state, 1.0);

    if ((state.eyelidClose || 0) > 0.005) {
      renderEyelidLightField(rtBlurV.texture, odCamera.aspect, 1.0);
    }

    odCamera.position.copy(savedPos);
    odCamera.quaternion.copy(savedQuat);
    odCamera.updateMatrixWorld(true);

    applyCommonUniforms(state, f);
    uniforms.tAcuityOD.value = bakedAcuityBlur > 0 ? acuityPair.v.texture : rtOD.texture;
    uniforms.uAcuityRtBlur.value = bakedAcuityBlur;
    const glaucView = resolveGlaucomaViewState(f.s, previewEye);
    if (previewEye) {
      applyEyeClinicalUniforms(f, previewEye, previewEye === (f.domIsOS ? 'OS' : 'OD'));
      uniforms.uDomIsOS.value = glaucView.domIsOS;
      uniforms.uGlaucomaOther.value = glaucView.other;
      uniforms.uHasNonDomRT.value = 0.0;
      uniforms.uOcclOD.value = previewEye === 'OS' ? (state.occlOS || 0) : (state.occlOD || 0);
      uniforms.uOcclNonDom.value = 0.0;
      uniforms.uAcuityBlurDom.value = activeDomBlur;
      uniforms.uAcuityBlurNonDom.value = activeDomBlur;
      uniforms.uDiplopiaTan.value.set(0, 0);
    } else {
      uniforms.uGlaucomaOther.value = glaucView.other;
      uniforms.uHasNonDomRT.value = renderNonDom ? 1.0 : 0.0;
      uniforms.uOcclOD.value = occlDom;
      uniforms.uOcclNonDom.value = occlNonDom;
      uniforms.uAcuityBlurDom.value = f.acuityBlurDom;
      uniforms.uAcuityBlurNonDom.value = f.acuityBlurNonDom;
      uniforms.uDiplopiaTan.value.set(
        Math.tan(THREE.MathUtils.degToRad(f.dipDeg.dxDeg)),
        Math.tan(THREE.MathUtils.degToRad(f.dipDeg.dyDeg)),
      );
    }
    uniforms.uXrEye.value = 0.0;
    uniforms.uProjCenter.value.set(0.5, 0.5);
    uniforms.uFovScale.value = 1.0;
    uniforms.uEyeSuppression.value = 0.0;
    uniforms.uVrClipFade.value = 0.0;

    renderer.setRenderTarget(prevTarget);
    renderer.render(quadScene, quadCamera);
  }

  /**
   * Dual-eye stereo WebXR rendering: renders each physical eye (0 = OS Left, 1 = OD Right) through
   * the full clinical optics shader into the XR swapchain viewports, sharing one shadow map per frame.
   */
  function renderXr(dt, state, overlayScene = null) {
    const xrCam = renderer.xr?.getCamera?.();
    const eyeCameras = xrCam?.cameras;
    if (!eyeCameras || eyeCameras.length === 0) return;

    const xrTarget = renderer.getRenderTarget();
    const prevXrEnabled = renderer.xr.enabled;
    const f = stepOpticalFrame(dt, state);
    applyCommonUniforms(state, f);

    if (xrTarget) {
      savedXrViewport.copy(xrTarget.viewport);
      savedXrScissor.copy(xrTarget.scissor);
    }
    const savedXrScissorTest = xrTarget ? xrTarget.scissorTest : false;

    try {
      renderer.xr.enabled = false;
      uniforms.uFastOptics.value = 1.0;
      uniforms.uHasNonDomRT.value = 0.0;
      uniforms.uDiplopiaTan.value.set(0, 0);
      uniforms.uEyeOffset.value.set(0, 0);
      uniforms.uGlaucomaOther.value = -1.0;
      uniforms.uVrClipFade.value = THREE.MathUtils.clamp(state.vrClipFade || 0, 0, 1);

      for (let i = 0; i < eyeCameras.length; i++) {
        const eyeCam = eyeCameras[i];
        const vp = eyeCam.viewport;
        if (!vp || vp.z <= 0 || vp.w <= 0) continue;

        ensureXrTargets(vp.z, vp.w);
        const eyeAspect = xrEyeW / xrEyeH;
        const proj = computeXrProjectionParams(eyeCam.projectionMatrix.elements, TAN_HALF_Y);
        const isRightEye = eyeCameras.length === 1 ? !f.domIsOS : i === 1;
        const xrEyeSign = isRightEye ? 1.0 : -1.0;
        const isThisEyeDom = isRightEye ? !f.domIsOS : f.domIsOS;

        // Conjugate MLN/albinism rotation on both eyes + physical strabismus rotation on non-dominant eye
        xrOffsetQuat.copy(mlnQuat);
        if (!isThisEyeDom && !f.isNormal && f.hasDiplopia) {
          xrDipEuler.set(
            THREE.MathUtils.degToRad(-f.dipDeg.dyDeg),
            THREE.MathUtils.degToRad(f.dipDeg.dxDeg),
            0,
            'YXZ',
          );
          xrDipQuat.setFromEuler(xrDipEuler);
          xrOffsetQuat.multiply(xrDipQuat);
        }
        xrOffsetMat.makeRotationFromQuaternion(xrOffsetQuat);

        xrEyeCamera.matrixWorld.copy(eyeCam.matrixWorld).multiply(xrOffsetMat);
        xrEyeCamera.matrixWorldInverse.copy(xrEyeCamera.matrixWorld).invert();
        xrEyeCamera.projectionMatrix.copy(eyeCam.projectionMatrix);
        xrEyeCamera.projectionMatrixInverse.copy(eyeCam.projectionMatrixInverse);
        xrEyeCamera.near = eyeCam.near;
        xrEyeCamera.far = eyeCam.far;
        xrEyeCamera.layers.mask = eyeCam.layers.mask;

        renderer.setRenderTarget(rtXrEye);
        renderer.clear();
        renderer.render(activeScene, xrEyeCamera);
        // Share single shadow-map pass across both eyes
        renderer.shadowMap.needsUpdate = false;

        downUniforms.tSource.value = rtXrEye.texture;
        downUniforms.uTexel.value.set(1 / xrEyeW, 1 / xrEyeH);
        downUniforms.uPerceptual.value = 0.0;
        renderer.setRenderTarget(rtXrBlurV);
        renderer.render(downScene, quadCamera);

        const scaledBlurStep = blurStepUV / proj.fovScale;
        xrBlurStepH.set(scaledBlurStep / eyeAspect, 0);
        xrBlurStepV.set(0, scaledBlurStep);
        blurUniforms.tSource.value = rtXrBlurV.texture;
        blurUniforms.uStep.value = xrBlurStepH;
        blurUniforms.uHdrBoost.value = 0.0;
        blurUniforms.uDecodeSqrt.value = 0.0;
        renderer.setRenderTarget(rtXrBlurH);
        renderer.render(blurScene, quadCamera);

        blurUniforms.tSource.value = rtXrBlurH.texture;
        blurUniforms.uStep.value = xrBlurStepV;
        renderer.setRenderTarget(rtXrBlurV);
        renderer.render(blurScene, quadCamera);

        const eyeAcuityBlur = computeAcuityBlurUV(isRightEye ? f.vodAcuity : f.vosAcuity);
        const xrBakedAcuityBlur = bakeAcuityIfNeeded(xrAcuityPair, rtXrEye.texture, xrEyeW, xrEyeH, eyeAcuityBlur, f, state, proj.fovScale);

        if ((state.eyelidClose || 0) > 0.005) {
          renderEyelidLightField(rtXrBlurV.texture, eyeAspect, proj.fovScale);
        }

        uniforms.tColorOD.value = rtXrEye.texture;
        uniforms.tAcuityOD.value = xrBakedAcuityBlur > 0 ? xrAcuityPair.v.texture : rtXrEye.texture;
        uniforms.uAcuityRtBlur.value = xrBakedAcuityBlur;
        uniforms.tBlurOD.value = rtXrBlurV.texture;
        uniforms.tDepthOD.value = rtXrEye.depthTexture;
        uniforms.uNear.value = eyeCam.near;
        uniforms.uFar.value = eyeCam.far;
        uniforms.uAspect.value = eyeAspect;
        uniforms.uResolution.value.set(xrEyeW, xrEyeH);
        uniforms.uXrEye.value = xrEyeSign;
        uniforms.uProjCenter.value.set(proj.projCenterX, proj.projCenterY);
        uniforms.uFovScale.value = proj.fovScale;
        uniforms.uAcuityBlurDom.value = eyeAcuityBlur;
        uniforms.uAcuityBlurNonDom.value = eyeAcuityBlur;
        uniforms.uOcclOD.value = isRightEye ? (state.occlOD || 0) : (state.occlOS || 0);
        uniforms.uOcclNonDom.value = isRightEye ? (state.occlOS || 0) : (state.occlOD || 0);
        applyEyeClinicalUniforms(f, isRightEye ? 'OD' : 'OS', isThisEyeDom);
        uniforms.uEyeSuppression.value = computeXrEyeSuppression(
          state.focusStrength || 0,
          f.hasDiplopia,
          isThisEyeDom,
          f.isNormal,
        );

        if (xrTarget) {
          xrTarget.viewport.copy(vp);
          xrTarget.scissor.copy(vp);
          xrTarget.scissorTest = true;
          renderer.setRenderTarget(xrTarget);
        } else {
          renderer.setRenderTarget(null);
          renderer.setViewport(vp.x, vp.y, vp.z, vp.w);
          renderer.setScissor(vp.x, vp.y, vp.z, vp.w);
          renderer.setScissorTest(true);
        }
        renderer.render(quadScene, quadCamera);
        // Post-shader pathology-immune overlay pass (VR quick-settings panel + laser): raw steady world eye pose (zero MLN/strabismus/blur)
        if (overlayScene) {
          xrEyeCamera.matrixWorld.copy(eyeCam.matrixWorld);
          xrEyeCamera.matrixWorldInverse.copy(xrEyeCamera.matrixWorld).invert();
          const prevAutoClear = renderer.autoClear;
          renderer.autoClear = false;
          renderer.clearDepth();
          renderer.render(overlayScene, xrEyeCamera);
          renderer.autoClear = prevAutoClear;
        }
      }
    } finally {
      renderer.xr.enabled = prevXrEnabled;
      downUniforms.tSource.value = rtOD.texture;
      downUniforms.uTexel.value.set(1 / rtOD.width, 1 / rtOD.height);
      downUniforms.uPerceptual.value = 0.0;
      uniforms.tColorOD.value = rtOD.texture;
      uniforms.tAcuityOD.value = acuityPair.v ? acuityPair.v.texture : rtOD.texture;
      uniforms.uAcuityRtBlur.value = 0.0;
      uniforms.tBlurOD.value = rtBlurV.texture;
      uniforms.tDepthOD.value = rtOD.depthTexture;
      uniforms.uNear.value = NEAR_CLIP;
      uniforms.uFar.value = odCamera.far;
      uniforms.uAspect.value = rtOD.width / rtOD.height;
      uniforms.uResolution.value.set(rtOD.width, rtOD.height);
      uniforms.uXrEye.value = 0.0;
      uniforms.uProjCenter.value.set(0.5, 0.5);
      uniforms.uFovScale.value = 1.0;
      uniforms.uEyeSuppression.value = 0.0;
      uniforms.uVrClipFade.value = 0.0;
      applyEyeClinicalUniforms(f, f.domIsOS ? 'OS' : 'OD', true);
      uniforms.uFastOptics.value = isQuest ? 1.0 : 0.0;
      if (xrTarget) {
        xrTarget.viewport.copy(savedXrViewport);
        xrTarget.scissor.copy(savedXrScissor);
        xrTarget.scissorTest = savedXrScissorTest;
        renderer.setRenderTarget(xrTarget);
      } else {
        renderer.setScissorTest(false);
      }
    }
  }

  function setScene(nextScene, farClip = FAR_CLIP) {
    if (!nextScene) return;
    activeScene = nextScene;
    const nextFar = Number.isFinite(farClip) && farClip > NEAR_CLIP ? farClip : FAR_CLIP;
    if (odCamera.far !== nextFar) {
      odCamera.far = nextFar;
      odCamera.updateProjectionMatrix();
      nonDomCamera.far = nextFar;
      nonDomCamera.updateProjectionMatrix();
      uniforms.uFar.value = nextFar;
    }
    shadowFrame = 0;
    snapScene = true;
    renderer.shadowMap.needsUpdate = true;
  }

  function resize(w, h) {
    const dpr = renderer.getPixelRatio();
    const bw = Math.max(1, Math.floor(w * dpr));
    const bh = Math.max(1, Math.floor(h * dpr));
    const newAspect = bw / bh;

    odCamera.aspect = newAspect;
    odCamera.updateProjectionMatrix();
    nonDomCamera.aspect = newAspect;
    nonDomCamera.updateProjectionMatrix();

    rtOD.setSize(bw, bh);
    const nextBlurW = Math.max(1, Math.floor(bw * 0.25));
    const nextBlurH = Math.max(1, Math.floor(bh * 0.25));
    rtBlurH.setSize(nextBlurW, nextBlurH);
    rtBlurV.setSize(nextBlurW, nextBlurH);
    rtNonDom.setSize(nextBlurW, nextBlurH);
    if (acuityPair.h) {
      const { acW, acH } = computeAcuityPassParams(bw, bh, 0, 1.0);
      ensureAcuityPair(acuityPair, acW, acH);
    }
    blurStepH.set(blurStepUV / newAspect, 0);
    downUniforms.uTexel.value.set(1 / bw, 1 / bh);
    uniforms.uAspect.value = newAspect;
    uniforms.uResolution.value.set(bw, bh);
  }

  function dispose() {
    rtOD.dispose();
    rtBlurH.dispose();
    rtBlurV.dispose();
    rtNonDom.dispose();
    rtEyelidH.dispose();
    rtEyelidV.dispose();
    acuityPair.h?.dispose();
    acuityPair.v?.dispose();
    rtXrEye?.dispose();
    rtXrBlurH?.dispose();
    rtXrBlurV?.dispose();
    xrAcuityPair.h?.dispose();
    xrAcuityPair.v?.dispose();
    quadGeo.dispose();
    downMat.dispose();
    blurMat.dispose();
    quadMaterial.dispose();
  }

  return { odCamera, render, renderXr, resize, setScene, dispose };
}
