import * as THREE from 'three';
import {
  computeAutoDprCap,
  createSimState,
  detectQuestBrowser,
  normalizeLanguage,
  shouldPauseQuestFlatRender,
  t,
  toggleCompareNormal,
  toggleGlasses,
  updateSimState,
} from './state.js';
import { CONTACT_EMAIL } from './i18n.js';
import {
  IOL_GLASSES_SLOTS,
  TIME_OF_DAY_PRESETS,
  applyCustomProfile,
  applyPersona,
  cyclePersonaId,
  cycleSceneId,
  decodeCustomProfileParams,
  encodeCustomProfileParams,
  getSceneById,
  hasSuppressionMechanics,
  isMatchingPersona,
  sanitizeCustomName,
  sanitizeVisualSettings,
  updateVisualSetting,
} from './personas.js';

const CUSTOM_PROFILE_STORAGE_KEY = 'vuarbit.customProfile.v1';
const LANGUAGE_STORAGE_KEY = 'vuarbit.language.v1';

function loadSavedLanguage() {
  try {
    const raw = window.localStorage?.getItem(LANGUAGE_STORAGE_KEY);
    return raw ? normalizeLanguage(raw) : null;
  } catch {
    return null;
  }
}

function saveLanguageToStorage(lang) {
  try {
    window.localStorage?.setItem(LANGUAGE_STORAGE_KEY, normalizeLanguage(lang));
  } catch {
    // Ignore storage quota or private-browsing blocks
  }
}

function loadSavedCustomProfile() {
  try {
    const raw = window.localStorage?.getItem(CUSTOM_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.settings) return null;
    const rawSlot = parsed.glassesSlot;
    const glassesSlot =
      rawSlot === 'off' || (typeof rawSlot === 'string' && IOL_GLASSES_SLOTS.includes(rawSlot))
        ? rawSlot
        : undefined;
    return {
      name: sanitizeCustomName(parsed.name),
      settings: sanitizeVisualSettings(parsed.settings),
      glassesOn: typeof parsed.glassesOn === 'boolean' ? parsed.glassesOn : true,
      glassesSlot,
    };
  } catch {
    return null;
  }
}

function saveCustomProfileToStorage(profile) {
  try {
    window.localStorage?.setItem(CUSTOM_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota or private-browsing blocks
  }
}

function clearUrlQuery() {
  if (!window.location.search) return;
  try {
    window.history?.replaceState?.(null, '', `${window.location.pathname}${window.location.hash || ''}`);
  } catch {
    // Ignore history restrictions on file:// or sandboxed frames
  }
}
import { createControls } from './controls.js';
import { createOpticsRenderer } from './optics.js';
import { createTinnitusAudio } from './audio.js';
import { createHud } from './hud.js';
import { createSettingsDrawer } from './settings.js';
import { createXrManager } from './xr.js';

// Explicit allow-list dynamic scene loaders (ES import() natively caches resolved modules)
const SCENE_LOADERS = {
  classroom: () => import('./scene.js').then((m) => m.createClassroomScene),
  exam_room: () => import('./scene/exam_room.js').then((m) => m.createExamRoomScene),
  car_passenger: () => import('./scene/car_passenger.js').then((m) => m.createCarPassengerScene),
  bus_stop: () => import('./scene/downtown.js').then((m) => m.createDowntownScene),
  computer: () => import('./scene/computer.js').then((m) => m.createComputerScene),
};

async function loadSceneFactory(sceneId) {
  if (!Object.hasOwn(SCENE_LOADERS, sceneId)) return null;
  return SCENE_LOADERS[sceneId]();
}

// shortcut: 180-sample synthetic vertical-coupling fallback when JSON unavailable, upgrade by bundling default waveform
function buildFallbackWaveform() {
  const rate = 60;
  const n = 180;
  const samplesY = [];
  for (let i = 0; i < n; i++) {
    const phase = ((i / rate) * 3.4) % 1.0;
    const saw = (phase < 0.8 ? phase / 0.8 : 1.0 - (phase - 0.8) / 0.2) * 2.4 - 1.2;
    samplesY.push(saw * 0.14);
  }
  return {
    waveform: {
      sample_rate_hz: rate,
      samples_y_deg: samplesY,
    },
  };
}

async function loadWaveform() {
  try {
    const res = await fetch('./data/nystagmus_waveform.json');
    if (!res.ok) return buildFallbackWaveform();
    const data = await res.json();
    if (!data?.waveform?.samples_y_deg?.length) return buildFallbackWaveform();
    return data;
  } catch {
    return buildFallbackWaveform();
  }
}

function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

async function init() {
  const canvas = document.getElementById('sim-canvas');
  const hudRoot = document.getElementById('hud-root');
  if (!canvas || !hudRoot) return;

  const state = createSimState();
  state.sceneLoading = true;
  const savedLang = loadSavedLanguage();
  if (savedLang) {
    state.language = savedLang;
  }
  const savedCustom = loadSavedCustomProfile();
  if (savedCustom) {
    state.customProfile = savedCustom;
  }
  const urlProfile = decodeCustomProfileParams(window.location.search);
  if (urlProfile) {
    if (urlProfile.personaId && urlProfile.personaId !== 'custom') {
      applyPersona(state, urlProfile.personaId);
      state.glassesOn = urlProfile.glassesOn;
      state.glassesSlot = urlProfile.glassesSlot;
    } else {
      state.customProfile = {
        name: urlProfile.name,
        settings: urlProfile.settings,
        glassesOn: urlProfile.glassesOn,
        glassesSlot: urlProfile.glassesSlot,
      };
      applyCustomProfile(state, state.customProfile);
    }
    if (urlProfile.sceneId) {
      state.sceneId = urlProfile.sceneId;
    }
    if (urlProfile.timeOfDay) {
      state.timeOfDay = urlProfile.timeOfDay;
    }
    if (typeof urlProfile.lightsOn === 'boolean') {
      state.lightsOn = urlProfile.lightsOn;
    }
  }

  let renderer = null;
  let sceneApi = null;
  let optics = null;
  let controls = null;
  let xr = null;
  let audio = null;
  let settings = null;
  let hud = null;
  let disposed = false;

  function applyLanguage(lang, persist = true) {
    state.language = normalizeLanguage(lang);
    document.documentElement.lang = state.language;
    document.title = t(state.language, 'app.title');
    if (persist) saveLanguageToStorage(state.language);
    hud?.update(state);
    settings?.sync(state);
  }

  function copyContactEmail() {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(CONTACT_EMAIL)
        .then(() => hud.notify(t(state.language, 'toast.emailCopied')))
        .catch(() => hud.notify(CONTACT_EMAIL));
    } else {
      hud.notify(CONTACT_EMAIL);
    }
  }

  applyLanguage(state.language, false);
  hud = createHud(hudRoot, state, {
    onEnter() {
      state.entered = true;
    },
    onLanguageChange(lang) {
      applyLanguage(lang);
    },
    onCopyContact() {
      copyContactEmail();
    },
    onSettingsToggle() {
      state.settingsOpen = !state.settingsOpen;
      if (state.settingsOpen) {
        document.exitPointerLock?.();
        state.glassesPinned = false;
        state.glassesSlidingDown = false;
      }
      settings?.sync(state);
    },
    onCompareToggle() {
      toggleCompareNormal(state);
    },
    onGlassesToggle() {
      toggleGlasses(state);
    },
    onGrabToggle() {
      controls?.toggleGrab(null, true);
    },
    onMuteToggle() {
      state.muted = !state.muted;
    },
    onFocusToggle() {
      if (state.eyesClosed) return;
      state.focusing = !state.focusing;
    },
    onRestToggle() {
      state.eyesClosed = !state.eyesClosed;
      if (state.eyesClosed) {
        state.focusing = false;
      } else {
        state.focusing = hasSuppressionMechanics(state.settings);
      }
    },
    onVrToggle() {
      if (!xr) return;
      unlockAudio();
      if (xr.isPresenting()) {
        xr.exitVr();
      } else {
        xr.enterVr();
      }
    },
  });

  const unlockAudio = () => {
    if (audio && !audio.isRunning()) {
      audio.start();
    }
  };
  const onVisibilityChange = () => {
    if (!document.hidden) {
      unlockAudio();
    }
  };

  const isQuestBrowser = detectQuestBrowser();
  let questResizeTimer = null;

  const applyResize = () => {
    if (!renderer || !optics || xr?.isPresenting()) return;
    const dprCap = computeAutoDprCap();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(window.innerWidth, window.innerHeight);
    optics.resize(window.innerWidth, window.innerHeight);
  };

  const onResize = () => {
    if (!renderer || !optics || xr?.isPresenting()) return;
    if (shouldPauseQuestFlatRender(isQuestBrowser, state)) {
      if (questResizeTimer !== null) clearTimeout(questResizeTimer);
      questResizeTimer = setTimeout(() => {
        questResizeTimer = null;
        if (disposed || !renderer || !optics || xr?.isPresenting()) return;
        applyResize();
        controls?.update(0.016, optics.odCamera);
        sceneApi?.updateScene(0.016, state, optics.odCamera);
        optics.render(0.016, state);
      }, 180);
      return;
    }
    applyResize();
  };

  window.addEventListener('pagehide', (e) => {
    if (e.persisted) return;
    disposed = true;
    if (questResizeTimer !== null) {
      clearTimeout(questResizeTimer);
      questResizeTimer = null;
    }
    renderer?.setAnimationLoop(null);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('touchend', unlockAudio, true);
    window.removeEventListener('click', unlockAudio, true);
    window.removeEventListener('keydown', unlockAudio, true);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    xr?.dispose();
    controls?.dispose();
    optics?.dispose();
    sceneApi?.dispose?.();
    audio?.dispose();
    settings?.dispose();
    hud?.dispose();
    renderer?.dispose();
  });

  let waveformData;
  let initialSceneFactory;
  try {
    [waveformData, initialSceneFactory] = await Promise.all([
      loadWaveform(),
      loadSceneFactory(state.sceneId),
      nextPaint(),
    ]);
  } catch {
    state.initError = true;
    state.sceneLoading = false;
    hud.update(state);
    return;
  }
  if (disposed) return;
  if (!initialSceneFactory) {
    state.initError = true;
    state.sceneLoading = false;
    hud.update(state);
    return;
  }

  let pendingSceneId = state.sceneId;

  try {
    // High-DPI realism rendering (auto DPR cap + 4x MSAA on OD render target)
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, computeAutoDprCap()));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;

    sceneApi = initialSceneFactory(renderer);
    optics = createOpticsRenderer(renderer, sceneApi.scene, waveformData, sceneApi.farClip);
    controls = createControls(canvas, state, sceneApi, {
      onCycleScene() {
        switchScene(cycleSceneId(pendingSceneId));
      },
      onCyclePersona(dir) {
        applyPersona(state, cyclePersonaId(state.personaId, dir));
        clearUrlQuery();
      },
      onTouchGrab(item) {
        hud.notify(t(state.language, item?.onPrimaryClick ? 'toast.touchHoldComic' : 'toast.touchHoldObject'));
      },
    });
    audio = createTinnitusAudio();
    xr = createXrManager(renderer, state, sceneApi, controls, {
      onSupportChange(ok) {
        state.xrSupported = Boolean(ok);
        hud?.update(state);
      },
      onCycleScene(dir) {
        switchScene(cycleSceneId(pendingSceneId, dir));
      },
      onCyclePersona(dir) {
        applyPersona(state, cyclePersonaId(state.personaId, dir));
        clearUrlQuery();
      },
      onLanguageChange(lang) {
        applyLanguage(lang);
      },
      onSessionStart() {
        state.settingsOpen = false;
        state.previewEye = null;
        document.exitPointerLock?.();
        settings?.sync(state);
        hud?.update(state);
        unlockAudio();
      },
      onSessionEnd() {
        onResize();
        if (!isMatchingPersona(state)) {
          state.personaId = 'custom';
        }
        state.settingsOpen = true;
        settings?.sync(state, true);
        hud?.update(state);
      },
      onSessionError() {
        hud?.notify(t(state.language, 'toast.vrError'));
      },
    });
    // Warm-compile shaders and render initial 3D frame behind welcome card before enabling start click
    controls.update(0.016, optics.odCamera);
    sceneApi.updateScene(0.016, state, optics.odCamera);
    optics.render(0.016, state);
  } catch {
    xr?.dispose();
    controls?.dispose();
    optics?.dispose();
    sceneApi?.dispose?.();
    audio?.dispose();
    renderer?.dispose();
    xr = null;
    controls = null;
    optics = null;
    sceneApi = null;
    audio = null;
    renderer = null;
    state.initError = true;
    state.sceneLoading = false;
    hud.update(state);
    return;
  }

  let sceneLoadSeq = 0;

  async function switchScene(nextSceneId) {
    if (!getSceneById(nextSceneId) || !Object.hasOwn(SCENE_LOADERS, nextSceneId) || nextSceneId === pendingSceneId) {
      return;
    }
    const loadToken = ++sceneLoadSeq;
    pendingSceneId = nextSceneId;
    state.sceneLoading = true;
    try {
      const factory = await loadSceneFactory(nextSceneId);
      if (disposed || !factory || loadToken !== sceneLoadSeq || nextSceneId === state.sceneId) {
        return;
      }
      const prevSceneApi = sceneApi;
      const nextSceneApi = factory(renderer);
      sceneApi = nextSceneApi;
      state.sceneId = nextSceneId;
      state.occlOD = 0;
      state.occlOS = 0;
      state.occlusionLevel = 0;
      state.squint = 0;
      controls.setScene(nextSceneApi);
      optics.setScene(nextSceneApi.scene, nextSceneApi.farClip);
      xr?.setScene(nextSceneApi);
      prevSceneApi.dispose?.();
    } catch {
      if (loadToken === sceneLoadSeq) {
        pendingSceneId = state.sceneId;
        hud?.notify(t(state.language, 'hud.overlay.loadError'));
      }
    } finally {
      if (loadToken === sceneLoadSeq) {
        state.sceneLoading = false;
        settings?.sync(state, true);
      }
    }
  }

  function closeSettings() {
    if (!state.settingsOpen) return;
    state.settingsOpen = false;
    settings?.sync(state);
  }

  settings = createSettingsDrawer(hudRoot, state, {
    onSceneChange(sceneId) {
      switchScene(sceneId);
      if (state.isTouchDevice) closeSettings();
    },
    onLanguageChange(lang) {
      applyLanguage(lang);
    },
    onCopyContact() {
      copyContactEmail();
    },
    onSelectPersona(id) {
      applyPersona(state, id);
      clearUrlQuery();
      if (state.isTouchDevice) closeSettings();
    },
    onSelectCustom() {
      if (state.customProfile) {
        applyCustomProfile(state, state.customProfile);
        clearUrlQuery();
        hud.notify(t(state.language, 'settings.custom'));
        if (state.isTouchDevice) closeSettings();
      }
    },
    onSaveCustom() {
      const profile = {
        name: 'Custom',
        settings: sanitizeVisualSettings(state.settings),
        glassesOn: state.settings.lensProfile !== 'none' && Boolean(state.glassesOn),
        glassesSlot: state.glassesSlot,
      };
      state.customProfile = profile;
      state.personaId = 'custom';
      saveCustomProfileToStorage(profile);
      clearUrlQuery();
      hud.notify(t(state.language, 'toast.customSaved'));
    },
    onShareCustom() {
      const qs = encodeCustomProfileParams(state.settings, {
        personaId: state.personaId,
        sceneId: state.sceneId,
        glassesOn: Boolean(state.glassesOn),
        glassesSlot: state.glassesSlot,
        timeOfDay: state.timeOfDay,
        lightsOn: state.lightsOn !== false,
      });
      const baseUrl = window.location.href.split(/[?#]/)[0];
      const shareUrl = `${baseUrl}?${qs}`;
      const fallbackUrlBar = () => {
        try {
          window.history?.replaceState?.(null, '', `?${qs}`);
        } catch {
          // Ignore history restrictions on file:// or sandboxed frames
        }
        hud.notify(t(state.language, 'toast.urlUpdated'));
      };
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(shareUrl)
          .then(() => hud.notify(t(state.language, 'toast.linkCopied')))
          .catch(fallbackUrlBar);
      } else {
        fallbackUrlBar();
      }
    },
    onEyeScopeChange(scope) {
      state.previewEye = scope === 'OD' || scope === 'OS' ? scope : null;
    },
    onSettingChange(key, value, eyeScope = 'both') {
      updateVisualSetting(state, key, value, eyeScope);
    },
    onReset() {
      applyPersona(state, 'vuarbit_frut');
      clearUrlQuery();
    },
    onCompareToggle() {
      toggleCompareNormal(state);
    },
    onGlassesToggle() {
      toggleGlasses(state);
    },
    onMuteToggle() {
      state.muted = !state.muted;
    },
    onTimeOfDayChange(todId) {
      if (getSceneById(state.sceneId)?.fixedTimeOfDay || !TIME_OF_DAY_PRESETS[todId]) return;
      state.timeOfDay = todId;
    },
    onLightsToggle() {
      state.lightsOn = state.lightsOn === false;
    },
    onGlareLightToggle() {
      state.glareLightOn = state.glareLightOn === false;
    },
    onClose() {
      closeSettings();
    },
  });

  state.sceneLoading = false;
  hud.update(state);
  settings.sync(state);

  // Capture-phase mobile/desktop audio unlock (handles iOS touchend/click requirement, stopPropagation, and interruption recovery)
  window.addEventListener('touchend', unlockAudio, { capture: true, passive: true });
  window.addEventListener('click', unlockAudio, { capture: true, passive: true });
  window.addEventListener('keydown', unlockAudio, { capture: true, passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);

  window.addEventListener('resize', onResize);

  let lastTime = performance.now();

  function frame(now, xrFrame) {
    if (disposed) return;
    if (xr?.isPresenting()) {
      if (questResizeTimer !== null) {
        clearTimeout(questResizeTimer);
        questResizeTimer = null;
      }
      const tNow = Number.isFinite(now) ? now : performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (tNow - lastTime) / 1000));
      lastTime = tNow;
      xr.update(dt, xrFrame, optics.odCamera);
      sceneApi.updateScene(dt, state, optics.odCamera);
      updateSimState(state, dt);
      optics.renderXr(dt, state, xr.getOverlayScene());
      audio.update(state);
      return;
    }

    // Pause continuous 2D WebGL rendering on Quest Browser behind the welcome card so resizing
    // the flat panel never causes >11 ms Adreno stalls that shake Passthrough/Loft/Focus Mode.
    if (shouldPauseQuestFlatRender(isQuestBrowser, state)) {
      lastTime = Number.isFinite(now) ? now : performance.now();
      return;
    }

    if (questResizeTimer !== null) {
      clearTimeout(questResizeTimer);
      questResizeTimer = null;
      applyResize();
    }

    const tNow = Number.isFinite(now) ? now : performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (tNow - lastTime) / 1000));
    lastTime = tNow;

    controls.update(dt, optics.odCamera);
    sceneApi.updateScene(dt, state, optics.odCamera);
    updateSimState(state, dt);
    optics.render(dt, state);
    audio.update(state);
    hud.update(state);
    settings.sync(state);
  }

  renderer.setAnimationLoop(frame);
}

init();
