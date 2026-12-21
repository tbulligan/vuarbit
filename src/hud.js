import { getPersonaById, getSceneById, hasSuppressionMechanics, resolveIolGlassesOptics } from './personas.js';
import { CONTACT_DISPLAY, CONTACT_EMAIL, LANGUAGE_OPTIONS, normalizeLanguage, t } from './i18n.js';

function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/**
 * Safely populate an element with plain text and <kbd> keycaps parsed from [Key] tokens (zero innerHTML, CSP-safe).
 */
function setKeycapText(target, rawText) {
  const parts = String(rawText || '').split(/(\[[^\]]+\])/g);
  const nodes = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('[') && part.endsWith(']') && part.length > 2) {
      nodes.push(makeEl('kbd', 'hud-kbd', part.slice(1, -1)));
    } else {
      nodes.push(document.createTextNode(part));
    }
  }
  target.replaceChildren(...nodes);
}

function fmtD(v) {
  return `${v > 0.001 ? '+' : ''}${v.toFixed(1)} D`;
}

function personaLabel(state, lang) {
  if (state.personaId === 'custom') return t(lang, 'settings.custom');
  const persona = getPersonaById?.(state.personaId);
  return persona ? t(lang, `persona.${persona.id}.short`) : 'Frut';
}

function sceneLabel(state, lang) {
  const sc = getSceneById?.(state.sceneId || 'classroom');
  return sc ? t(lang, `scene.${sc.id}.short`) : t(lang, 'scene.classroom.short');
}

function formatGlassesToast(state, lang) {
  const s = state.settings || {};
  if (s.lensProfile === 'pseudophakic_iol') {
    const iol = resolveIolGlassesOptics(s, state.glassesSlot, state.glassesOn);
    if (!iol.glassesOn || iol.slot === 'off') {
      return t(lang, 'toast.glassesIolOff');
    }
    const slotName = t(lang, `hud.glasses.slot.${iol.slot}`);
    return `${t(lang, 'toast.glassesPrefix')}: ${slotName} (${fmtD(iol.lensPowerD)})`;
  }
  return state.glassesOn ? t(lang, 'toast.glassesOn') : t(lang, 'toast.glassesOff');
}

/**
 * Strictly safe DOM HUD telemetry, fatigue meter, transient action toast, mobile bar & keybind overlay
 * (DOM APIs only, zero inline styles, live EN/IT/NL i18n).
 */
export function createHud(rootElement, initialState, callbacks = {}) {
  let entered = false;
  let overlayBlocked = false;
  let lastOverlayMode = null;
  let lastLang = null;
  let lastLegendKey = null;
  let lastReticleTagKey = null;
  let lastDiegeticCueKey = null;
  let lastTouchMode = null;
  let lastMobileBarSig = null;
  let lastVrSig = null;
  let lastHudSig = null;
  let isTouch = Boolean(initialState?.isTouchDevice);

  // Toast transition tracking (seeded on first update so initial load stays silent)
  let toastSeeded = false;
  let toastTimer = null;
  let prevPersonaId = null;
  let prevSceneId = null;
  let prevLensProfile = null;
  let prevGlassesOn = null;
  let prevGlassesSlot = null;
  let prevCompare = null;
  let prevTimeOfDay = null;
  let prevLightsOn = null;
  let prevMuted = null;
  let prevFocusing = null;
  let prevEyesClosed = null;

  // Compact translucent top-left strip: Persona · Scene + Mute/Compare pills, paired below with Focus + Fatigue pill
  const topStack = makeEl('div', 'hud-top-stack');
  const panel = makeEl('div', 'hud-panel');
  const headerRow = makeEl('div', 'hud-header');
  const titleGroup = makeEl('div', 'hud-title-group');
  const presetEl = makeEl('span', 'hud-preset', '');
  const sepEl = makeEl('span', 'hud-sep', '·');
  const sceneEl = makeEl('span', 'hud-scene', '');
  titleGroup.replaceChildren(presetEl, sepEl, sceneEl);
  const headerPills = makeEl('div', 'hud-header-pills');
  const mutePill = makeEl('button', 'hud-mute-btn is-hidden', '🔊 M');
  mutePill.type = 'button';
  mutePill.setAttribute('aria-pressed', 'false');
  const eyePill = makeEl('span', 'hud-pill hud-pill-eye is-hidden', '');
  const comparePill = makeEl('span', 'hud-pill hud-pill-compare is-hidden', '');
  headerPills.replaceChildren(mutePill, eyePill, comparePill);
  headerRow.replaceChildren(titleGroup, headerPills);
  panel.replaceChildren(headerRow);

  // Paired Focus + Fatigue pill (Focus toggle + Fatigue label, <progress> bar, and % readout; zero inline styles)
  const fatigueChip = makeEl('div', 'hud-fatigue-chip is-low is-hidden');
  const focusPill = makeEl('button', 'hud-pill hud-focus-btn is-hidden', '');
  focusPill.type = 'button';
  focusPill.setAttribute('aria-pressed', 'false');
  const fatigueGroup = makeEl('div', 'hud-fatigue-group');
  const fatigueLabel = makeEl('span', 'hud-fatigue-label', '');
  const fatigueMeter = makeEl('progress', 'hud-fatigue-bar is-low');
  fatigueMeter.max = 100;
  fatigueMeter.value = 0;
  const fatiguePctEl = makeEl('span', 'hud-fatigue-pct', '0%');
  fatigueGroup.replaceChildren(fatigueLabel, fatigueMeter, fatiguePctEl);
  fatigueChip.replaceChildren(focusPill, fatigueGroup);

  topStack.replaceChildren(panel, fatigueChip);

  // Bottom-center diegetic contextual keycap cue (Rest R / Glasses Space-Shift)
  const diegeticCue = makeEl('div', 'hud-diegetic-cue is-hidden', '');
  diegeticCue.setAttribute('role', 'status');
  diegeticCue.setAttribute('aria-live', 'polite');

  // Top-right action strip: WebXR Enter VR pill (shown only on supported headsets) + Fullscreen pill
  const topRightActions = makeEl('div', 'hud-top-right');
  const vrBtn = makeEl('button', 'hud-vr-btn is-hidden', 'VR');
  vrBtn.type = 'button';
  vrBtn.setAttribute('aria-pressed', 'false');

  const canFullscreen = Boolean(
    typeof document !== 'undefined' &&
      (document.fullscreenEnabled || document.webkitFullscreenEnabled)
  );
  const fullscreenBtn = makeEl('button', 'hud-fs-btn is-hidden', '⛶');
  fullscreenBtn.type = 'button';
  fullscreenBtn.setAttribute('aria-pressed', 'false');
  topRightActions.replaceChildren(vrBtn, fullscreenBtn);

  const isDocFullscreen = () =>
    Boolean(typeof document !== 'undefined' && (document.fullscreenElement || document.webkitFullscreenElement));

  function requestFullscreenWithLandscape(lockLandscape = false) {
    try {
      const elem = document.documentElement;
      const reqFs = elem?.requestFullscreen || elem?.webkitRequestFullscreen;
      if (!reqFs) return;
      const p = reqFs.call(elem);
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (lockLandscape) {
            screen?.orientation?.lock?.('landscape')?.catch?.(() => {});
          }
        }).catch(() => {});
      } else if (lockLandscape) {
        screen?.orientation?.lock?.('landscape')?.catch?.(() => {});
      }
    } catch {
      // Ignore fullscreen/orientation blocks
    }
  }

  function exitFullscreenCleanly() {
    try {
      const exitFs = document.exitFullscreen || document.webkitExitFullscreen;
      if (exitFs) {
        Promise.resolve(exitFs.call(document)).catch(() => {});
      }
      screen?.orientation?.unlock?.();
    } catch {
      // Ignore fullscreen exit errors
    }
  }

  function syncFullscreenBtn(lang) {
    const active = isDocFullscreen();
    fullscreenBtn.textContent = active ? '✕' : '⛶';
    fullscreenBtn.classList.toggle('is-active', active);
    fullscreenBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    const label = t(lang, active ? 'hud.fullscreen.exit' : 'hud.fullscreen.enter');
    fullscreenBtn.setAttribute('aria-label', label);
    fullscreenBtn.title = label;
  }

  // Mobile portrait orientation guard (ScubaFlow dynamic — CSS-shown on coarse portrait phones, effortless on rotate)
  const rotateOverlay = makeEl('div', 'rotate-device-overlay');
  rotateOverlay.setAttribute('role', 'dialog');
  const rotateCard = makeEl('div', 'rotate-card');
  const rotateIconWrap = makeEl('div', 'rotate-icon-wrapper');
  if (typeof document.createElementNS === 'function') {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'rotate-phone-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const rect = document.createElementNS(svgNS, 'rect');
    rect.setAttribute('x', '5');
    rect.setAttribute('y', '2');
    rect.setAttribute('width', '14');
    rect.setAttribute('height', '20');
    rect.setAttribute('rx', '3');
    const line = document.createElementNS(svgNS, 'line');
    line.setAttribute('x1', '11');
    line.setAttribute('y1', '18');
    line.setAttribute('x2', '13');
    line.setAttribute('y2', '18');
    svg.appendChild(rect);
    svg.appendChild(line);
    rotateIconWrap.appendChild(svg);
  }
  const rotateTitle = makeEl('h3', 'rotate-title', '');
  const rotateDesc = makeEl('p', 'rotate-desc', '');
  rotateCard.replaceChildren(rotateIconWrap, rotateTitle, rotateDesc);
  rotateOverlay.replaceChildren(rotateCard);

  // Transient action toast (Z / V / T / L / M)
  const toast = makeEl('div', 'hud-toast', '');
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');

  function showToast(message) {
    if (!message) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
    }
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
      toastTimer = null;
    }, 2400);
  }

  const controlsLegend = makeEl('div', 'hud-controls');
  const helpMoveLine = makeEl('div', 'hud-controls-line', '');
  const helpOpticsLine = makeEl('div', 'hud-controls-line', '');
  const helpEnvLine = makeEl('div', 'hud-controls-line', '');
  const helpAppLine = makeEl('div', 'hud-controls-line', '');
  controlsLegend.replaceChildren(helpMoveLine, helpOpticsLine, helpEnvLine, helpAppLine);

  const mobileBar = makeEl('div', 'mobile-action-bar is-hidden');
  mobileBar.setAttribute('role', 'toolbar');
  const makeActionBtn = () => {
    const btn = makeEl('button', 'mobile-action-btn', '');
    btn.type = 'button';
    btn.setAttribute('aria-pressed', 'false');
    return btn;
  };
  const mobileSettingsBtn = makeActionBtn();
  const mobileCompareBtn = makeActionBtn();
  const mobileRestBtn = makeActionBtn();
  mobileRestBtn.classList.add('hud-mobile-rest');
  const mobileGlassesBtn = makeActionBtn();
  const mobileGrabBtn = makeActionBtn();
  mobileGrabBtn.classList.add('is-hidden');
  mobileBar.replaceChildren(
    mobileSettingsBtn,
    mobileCompareBtn,
    mobileRestBtn,
    mobileGlassesBtn,
    mobileGrabBtn
  );

  const stopBarEvent = (e) => e.stopPropagation();
  const onMobileSettings = () => callbacks.onSettingsToggle?.();
  const onMobileCompare = () => callbacks.onCompareToggle?.();
  const onMobileRest = () => callbacks.onRestToggle?.();
  const onMobileGlasses = () => callbacks.onGlassesToggle?.();
  const onMobileGrab = () => callbacks.onGrabToggle?.();
  const onVrClick = (e) => {
    e.stopPropagation();
    entered = true;
    callbacks.onEnter?.();
    callbacks.onVrToggle?.();
  };
  const onFullscreenClick = (e) => {
    e.stopPropagation();
    if (isDocFullscreen()) {
      exitFullscreenCleanly();
    } else {
      requestFullscreenWithLandscape(isTouch);
    }
  };
  const onFullscreenChange = () => {
    syncFullscreenBtn(lastLang || 'en');
  };
  const onFocusClick = (e) => {
    e.stopPropagation();
    callbacks.onFocusToggle?.();
  };
  const onMuteClick = (e) => {
    e.stopPropagation();
    callbacks.onMuteToggle?.();
  };
  focusPill.addEventListener('touchstart', stopBarEvent, { passive: true });
  focusPill.addEventListener('pointerdown', stopBarEvent);
  focusPill.addEventListener('mousedown', stopBarEvent);
  focusPill.addEventListener('click', onFocusClick);
  mutePill.addEventListener('touchstart', stopBarEvent, { passive: true });
  mutePill.addEventListener('pointerdown', stopBarEvent);
  mutePill.addEventListener('mousedown', stopBarEvent);
  mutePill.addEventListener('click', onMuteClick);
  vrBtn.addEventListener('touchstart', stopBarEvent, { passive: true });
  vrBtn.addEventListener('pointerdown', stopBarEvent);
  vrBtn.addEventListener('mousedown', stopBarEvent);
  vrBtn.addEventListener('click', onVrClick);
  fullscreenBtn.addEventListener('touchstart', stopBarEvent, { passive: true });
  fullscreenBtn.addEventListener('pointerdown', stopBarEvent);
  fullscreenBtn.addEventListener('mousedown', stopBarEvent);
  fullscreenBtn.addEventListener('click', onFullscreenClick);
  mobileBar.addEventListener('touchstart', stopBarEvent, { passive: true });
  mobileBar.addEventListener('pointerdown', stopBarEvent);
  mobileBar.addEventListener('mousedown', stopBarEvent);
  mobileBar.addEventListener('click', stopBarEvent);
  mobileSettingsBtn.addEventListener('click', onMobileSettings);
  mobileCompareBtn.addEventListener('click', onMobileCompare);
  mobileRestBtn.addEventListener('click', onMobileRest);
  mobileGlassesBtn.addEventListener('click', onMobileGlasses);
  mobileGrabBtn.addEventListener('click', onMobileGrab);
  if (canFullscreen) {
    document.addEventListener?.('fullscreenchange', onFullscreenChange);
    document.addEventListener?.('webkitfullscreenchange', onFullscreenChange);
  }

  const reticle = makeEl('div', 'hud-reticle');
  const reticleTag = makeEl('div', 'hud-reticle-tag is-hidden', '');

  const overlay = makeEl('div', 'hud-overlay');
  const card = makeEl('div', 'hud-card');
  const cardHeader = makeEl('div', 'hud-card-header');
  const cardTitle = makeEl('h1', null, 'Vuarbit');
  const langBar = makeEl('div', 'hud-lang-bar');
  langBar.setAttribute('role', 'group');
  const langButtons = new Map();
  for (const opt of LANGUAGE_OPTIONS) {
    const btn = makeEl('button', 'hud-lang-btn', opt.value.toUpperCase());
    btn.type = 'button';
    btn.title = opt.label;
    btn.setAttribute('data-lang', opt.value);
    btn.setAttribute('aria-pressed', 'false');
    langButtons.set(opt.value, btn);
    langBar.appendChild(btn);
  }
  cardHeader.replaceChildren(cardTitle, langBar);
  const line1 = makeEl('p', null, '');
  const line2 = makeEl('p', null, '');
  const cta = makeEl('p', 'hud-cta', '');
  const cardFooter = makeEl('div', 'hud-card-footer');
  const contactLabel = makeEl('span', 'hud-contact-label', '');
  const contactLink = makeEl('a', 'hud-contact-link', CONTACT_EMAIL);
  contactLink.href = `mailto:${CONTACT_EMAIL}`;
  contactLink.title = CONTACT_DISPLAY;
  const copyContactBtn = makeEl('button', 'settings-btn contact-copy-btn', '');
  copyContactBtn.type = 'button';
  cardFooter.replaceChildren(contactLabel, contactLink, copyContactBtn);
  card.replaceChildren(cardHeader, line1, line2, cta, cardFooter);
  overlay.replaceChildren(card);

  const onLangBarClick = (e) => {
    e.stopPropagation();
    const btn = e.target instanceof Element ? e.target.closest('[data-lang]') : null;
    if (!btn) return;
    const code = btn.getAttribute('data-lang');
    if (code) callbacks.onLanguageChange?.(code);
  };
  const onCopyContactClick = (e) => {
    e.stopPropagation();
    callbacks.onCopyContact?.();
  };
  langBar.addEventListener('touchstart', stopBarEvent, { passive: true });
  langBar.addEventListener('pointerdown', stopBarEvent);
  langBar.addEventListener('mousedown', stopBarEvent);
  langBar.addEventListener('click', onLangBarClick);
  cardFooter.addEventListener('touchstart', stopBarEvent, { passive: true });
  cardFooter.addEventListener('pointerdown', stopBarEvent);
  cardFooter.addEventListener('mousedown', stopBarEvent);
  cardFooter.addEventListener('click', stopBarEvent);
  copyContactBtn.addEventListener('click', onCopyContactClick);

  const onOverlayClick = () => {
    if (overlayBlocked) return;
    entered = true;
    callbacks.onEnter?.();
    overlay.classList.add('is-hidden');
    if (isTouch) {
      if (canFullscreen) {
        requestFullscreenWithLandscape(true);
      }
      return;
    }
    const canvas = document.getElementById('sim-canvas');
    if (canvas && canvas.requestPointerLock) {
      try {
        const res = canvas.requestPointerLock({ unadjustedMovement: true });
        if (res && typeof res.catch === 'function') {
          res.catch((err) => {
            if (err?.name === 'NotSupportedError') {
              Promise.resolve(canvas.requestPointerLock()).catch(() => {});
            }
          });
        }
      } catch {
        Promise.resolve(canvas.requestPointerLock()).catch(() => {});
      }
    }
  };
  overlay.addEventListener('click', onOverlayClick);

  rootElement.replaceChildren(
    topStack,
    topRightActions,
    toast,
    diegeticCue,
    controlsLegend,
    mobileBar,
    reticle,
    reticleTag,
    overlay,
    rotateOverlay
  );

  function updateStaticCopy(lang, touchMode) {
    fatigueLabel.textContent = t(lang, 'hud.row.fatigue');
    fatigueMeter.setAttribute('aria-label', t(lang, 'hud.row.fatigue'));
    focusPill.title = t(lang, 'hud.focus.label');
    mutePill.setAttribute('aria-label', t(lang, 'settings.label.muteAudio'));
    mutePill.title = t(lang, 'settings.label.muteAudio');
    comparePill.textContent = t(lang, 'hud.badge.compare');
    helpOpticsLine.textContent = t(lang, 'hud.help.optics');
    helpAppLine.textContent = t(lang, 'hud.help.app');
    langBar.setAttribute('aria-label', t(lang, 'settings.label.language'));
    for (const [code, btn] of langButtons) {
      const active = code === lang;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    line1.textContent = t(lang, 'hud.overlay.line1');
    line2.textContent = t(lang, touchMode ? 'hud.overlay.line2Touch' : 'hud.overlay.line2');
    contactLabel.textContent = t(lang, 'hud.overlay.contact');
    copyContactBtn.textContent = t(lang, 'action.copy');
    mobileSettingsBtn.textContent = t(lang, 'hud.mobile.settings');
    mobileCompareBtn.textContent = t(lang, 'hud.mobile.compare');
    mobileRestBtn.textContent = t(lang, 'hud.mobile.rest');
    rotateTitle.textContent = t(lang, 'hud.rotate.title');
    rotateDesc.textContent = t(lang, 'hud.rotate.desc');
    rotateOverlay.setAttribute('aria-label', t(lang, 'hud.rotate.title'));
    syncFullscreenBtn(lang);
  }

  function update(state) {
    isTouch = Boolean(state.isTouchDevice);
    const lang = normalizeLanguage(state.language);
    const initError = Boolean(state.initError);
    const initLoading = !entered && Boolean(state.sceneLoading);
    overlayBlocked = initError || initLoading;
    const overlayMode = initError ? 'error' : initLoading ? 'loading' : isTouch ? 'readyTouch' : 'ready';
    if (lang !== lastLang || isTouch !== lastTouchMode) {
      lastLang = lang;
      lastTouchMode = isTouch;
      lastLegendKey = null;
      lastReticleTagKey = null;
      lastDiegeticCueKey = null;
      lastOverlayMode = null;
      updateStaticCopy(lang, isTouch);
      rootElement.classList.toggle('is-touch', isTouch);
    }
    if (overlayMode !== lastOverlayMode) {
      lastOverlayMode = overlayMode;
      const ctaKey =
        overlayMode === 'error'
          ? 'hud.overlay.loadError'
          : overlayMode === 'loading'
            ? 'hud.overlay.loading'
            : overlayMode === 'readyTouch'
              ? 'hud.overlay.ctaTouch'
              : 'hud.overlay.cta';
      cta.textContent = t(lang, ctaKey);
      cta.classList.toggle('is-loading', overlayMode === 'loading');
      cta.classList.toggle('is-error', overlayMode === 'error');
      overlay.classList.toggle('is-loading', initLoading);
      overlay.classList.toggle('is-error', initError);
    }

    if (state.pointerLocked || state.entered) {
      entered = true;
      if (!state.entered) state.entered = true;
    }

    const sceneId = state.sceneId || 'classroom';
    const sc = getSceneById?.(sceneId);
    const s = state.settings || {};
    const hasLens = s.lensProfile !== 'none';
    const resting = Boolean(state.eyesClosed) || (state.eyelidClose || 0) > 0.15;

    // Detect user-triggered live toggles for transient toast feedback
    const lensProfileNow = s.lensProfile || 'none';
    const glassesOnNow = Boolean(state.glassesOn);
    const glassesSlotNow = state.glassesSlot || 'distance';
    const compareNow = Boolean(state.compareNormal);
    const hasSuppression = hasSuppressionMechanics(s);
    const showSuppression = hasSuppression && !compareNow;
    const todNow = state.timeOfDay || 'sunny';
    const lightsNow = state.lightsOn !== false;
    const mutedNow = Boolean(state.muted);
    const focusingNow = Boolean(state.focusing);
    const eyesClosedNow = Boolean(state.eyesClosed);
    if (!toastSeeded) {
      toastSeeded = true;
    } else if (entered) {
      const personaOrSceneChanged = state.personaId !== prevPersonaId || sceneId !== prevSceneId;
      if (sceneId !== prevSceneId) {
        showToast(`${t(lang, 'settings.section.scene')}: ${t(lang, `scene.${sceneId}.label`)}`);
      } else if (state.personaId !== prevPersonaId && state.personaId !== 'custom') {
        showToast(personaLabel(state, lang));
      } else if (compareNow !== prevCompare && !personaOrSceneChanged) {
        showToast(
          compareNow
            ? t(lang, 'toast.compareOn')
            : t(lang, 'toast.compareOff', { preset: personaLabel(state, lang) })
        );
      } else if (
        !personaOrSceneChanged &&
        !compareNow &&
        hasLens &&
        lensProfileNow === prevLensProfile &&
        (glassesOnNow !== prevGlassesOn || glassesSlotNow !== prevGlassesSlot)
      ) {
        showToast(formatGlassesToast(state, lang));
      } else if (
        !personaOrSceneChanged &&
        !compareNow &&
        showSuppression &&
        !eyesClosedNow &&
        !prevEyesClosed &&
        focusingNow !== prevFocusing
      ) {
        showToast(t(lang, focusingNow ? 'toast.focusOn' : 'toast.focusOff'));
      } else if (todNow !== prevTimeOfDay && !sc?.fixedTimeOfDay) {
        showToast(t(lang, `opt.tod.${todNow}`));
      } else if (lightsNow !== prevLightsOn && sceneId !== 'car_passenger') {
        const key =
          sceneId === 'bus_stop'
            ? lightsNow
              ? 'toast.streetLightsOn'
              : 'toast.streetLightsOff'
            : sceneId === 'computer'
              ? lightsNow
                ? 'toast.deskLampOn'
                : 'toast.deskLampOff'
              : lightsNow
                ? 'toast.lightsOn'
                : 'toast.lightsOff';
        showToast(t(lang, key));
      } else if (mutedNow !== prevMuted) {
        showToast(mutedNow ? t(lang, 'toast.audioMuted') : t(lang, 'toast.audioOn'));
      }
    }
    prevPersonaId = state.personaId;
    prevSceneId = sceneId;
    prevLensProfile = lensProfileNow;
    prevGlassesOn = glassesOnNow;
    prevGlassesSlot = glassesSlotNow;
    prevCompare = compareNow;
    prevTimeOfDay = todNow;
    prevLightsOn = lightsNow;
    prevMuted = mutedNow;
    prevFocusing = focusingNow;
    prevEyesClosed = eyesClosedNow;

    // H toggles bottom-left keymap legend only; top-left status HUD stays visible
    controlsLegend.classList.toggle('is-hidden', !state.hudVisible || isTouch);
    mobileBar.classList.toggle('is-hidden', !isTouch || !entered);
    fullscreenBtn.classList.toggle('is-hidden', !canFullscreen || !entered || Boolean(state.settingsOpen));
    const showVrBtn = Boolean(state.xrSupported) && !state.sceneLoading && !state.initError && !state.settingsOpen;
    const vrActive = Boolean(state.xrPresenting);
    const vrSig = `${lang}|${showVrBtn}|${vrActive}`;
    if (vrSig !== lastVrSig) {
      lastVrSig = vrSig;
      vrBtn.classList.toggle('is-hidden', !showVrBtn);
      const vrLabel = t(lang, vrActive ? 'hud.vr.exit' : 'hud.vr.enter');
      vrBtn.textContent = vrLabel;
      vrBtn.setAttribute('aria-label', vrLabel);
      vrBtn.title = vrLabel;
      vrBtn.classList.toggle('is-active', vrActive);
      vrBtn.setAttribute('aria-pressed', vrActive ? 'true' : 'false');
    }
    const showReticle = !isTouch && Boolean(state.pointerLocked) && !Boolean(state.settingsOpen) && !resting;
    const aimingGrab = !resting && !state.holding && Boolean(state.aimingPickable);
    const flipSide = !resting ? state.reticleFlipSide || null : null;
    const reticleTagKey = aimingGrab
      ? 'hud.reticle.grab'
      : flipSide === 'next'
        ? 'hud.reticle.flipNext'
        : flipSide === 'prev'
          ? 'hud.reticle.flipPrev'
          : null;
    if (reticleTagKey && reticleTagKey !== lastReticleTagKey) {
      lastReticleTagKey = reticleTagKey;
      setKeycapText(reticleTag, t(lang, reticleTagKey));
    }
    reticle.classList.toggle('is-hidden', !showReticle);
    reticle.classList.toggle('is-target', Boolean(reticleTagKey));
    reticleTag.classList.toggle('is-hidden', !showReticle || !reticleTagKey);
    overlay.classList.toggle('is-hidden', entered);

    const isClosed = state.eyelidClose > 0.8 || state.activeZone === 'closed';
    const focusActive = Boolean(state.focusing) && !isClosed;
    const fatiguePct = Math.round(Math.min(100, Math.max(0, (state.fatigue || 0) * 100)));
    const focusCritical = focusActive && fatiguePct >= 70;
    const focusStrained = focusActive && fatiguePct >= 58 && !focusCritical;

    if (isTouch && entered) {
      const settingsOpen = Boolean(state.settingsOpen);
      const glassesActive = hasLens && Boolean(state.glassesOn);
      const holdingNow = Boolean(state.holding);
      const showGrabBtn = holdingNow || (!resting && !settingsOpen && Boolean(state.aimingPickable));
      const showRestBtn = !compareNow && (hasSuppression || fatiguePct >= 12 || resting);
      const restCritical = !resting && fatiguePct >= 70;
      const restStrained = !resting && fatiguePct >= 60 && !restCritical;
      const mobileBarSig = `${lang}|${settingsOpen}|${compareNow}|${showRestBtn}|${resting}|${restStrained}|${restCritical}|${hasLens}|${glassesActive}|${s.lensProfile}|${state.glassesSlot}|${holdingNow}|${showGrabBtn}`;
      if (mobileBarSig !== lastMobileBarSig) {
        lastMobileBarSig = mobileBarSig;
        mobileSettingsBtn.classList.toggle('is-active', settingsOpen);
        mobileSettingsBtn.setAttribute('aria-pressed', settingsOpen ? 'true' : 'false');
        mobileCompareBtn.classList.toggle('is-active', compareNow);
        mobileCompareBtn.setAttribute('aria-pressed', compareNow ? 'true' : 'false');
        mobileRestBtn.classList.toggle('is-hidden', !showRestBtn);
        mobileRestBtn.classList.toggle('is-active', resting);
        mobileRestBtn.classList.toggle('is-strained', restStrained);
        mobileRestBtn.classList.toggle('is-critical', restCritical);
        mobileRestBtn.setAttribute('aria-pressed', resting ? 'true' : 'false');
        mobileGlassesBtn.disabled = !hasLens;
        mobileGlassesBtn.classList.toggle('is-active', glassesActive);
        mobileGlassesBtn.setAttribute('aria-pressed', glassesActive ? 'true' : 'false');
        if (s.lensProfile === 'pseudophakic_iol') {
          const iol = resolveIolGlassesOptics(s, state.glassesSlot, state.glassesOn);
          mobileGlassesBtn.textContent = iol.glassesOn
            ? t(lang, `hud.glasses.slot.${iol.slot}`)
            : `${t(lang, 'hud.mobile.glasses')}: ${t(lang, 'settings.off')}`;
        } else {
          mobileGlassesBtn.textContent = t(lang, 'hud.mobile.glasses');
        }
        mobileGrabBtn.classList.toggle('is-hidden', !showGrabBtn);
        if (showGrabBtn) {
          mobileGrabBtn.textContent = t(lang, holdingNow ? 'hud.mobile.putBack' : 'hud.mobile.grab');
          mobileGrabBtn.classList.toggle('is-active', holdingNow);
          mobileGrabBtn.setAttribute('aria-pressed', holdingNow ? 'true' : 'false');
        }
      }
    }

    if (state.hudVisible) {
      const moveKey =
        sceneId === 'computer'
          ? 'hud.help.moveDesk'
          : sc?.seatedOnly
            ? 'hud.help.moveSeated'
            : 'hud.help.moveFull';
      const envKey =
        sceneId === 'car_passenger'
          ? 'hud.help.envNoLights'
          : sc?.fixedTimeOfDay
            ? 'hud.help.envNoTime'
            : 'hud.help.env';
      const legendSig = `${moveKey}|${envKey}`;
      if (legendSig !== lastLegendKey) {
        lastLegendKey = legendSig;
        helpMoveLine.textContent = t(lang, moveKey);
        helpEnvLine.textContent = t(lang, envKey);
      }
    }

    const hasTinnitus = (s.tinnitus ?? 1) > 0.005;
    const showMutePill = hasTinnitus && !compareNow;
    const previewEyeNow = !compareNow && (state.previewEye === 'OD' || state.previewEye === 'OS') ? state.previewEye : null;
    const showFatigue = !compareNow && (showSuppression || Boolean(state.squinting) || fatiguePct >= 12);
    const slideMm = Math.round(Math.min(14, Math.max(0, (state.glassesSlide || 0) * 14)));
    const pinnedNow = Boolean(state.glassesPinned);
    const slidingNow = Boolean(state.glassesSlidingDown);
    const canCue = entered && !isTouch && !Boolean(state.settingsOpen) && !compareNow && !isClosed;
    const nearLoupeReady =
      hasLens &&
      glassesOnNow &&
      (s.aphakia || 0) > 0.5 &&
      Boolean(state.holding) &&
      state.heldOffset &&
      state.heldOffset.z < 0.17 &&
      slideMm < 3 &&
      !pinnedNow &&
      !slidingNow;
    const cueKey = !canCue
      ? null
      : fatiguePct >= 60
        ? 'hud.cue.rest'
        : hasLens && glassesOnNow && slideMm >= 3 && !pinnedNow && !slidingNow
          ? 'hud.cue.slideUp'
          : nearLoupeReady
            ? 'hud.cue.slideLoupe'
            : null;
    const hudSig = `${lang}|${isTouch}|${state.personaId}|${sceneId}|${compareNow}|${showMutePill}|${mutedNow}|${previewEyeNow || ''}|${showSuppression}|${showFatigue}|${isClosed}|${focusActive}|${fatiguePct}|${cueKey || ''}`;
    if (hudSig === lastHudSig) return;
    lastHudSig = hudSig;

    presetEl.textContent = personaLabel(state, lang);
    sceneEl.textContent = sceneLabel(state, lang);
    eyePill.classList.toggle('is-hidden', !previewEyeNow);
    if (previewEyeNow) {
      eyePill.textContent = t(lang, `settings.eye.${previewEyeNow}`);
    }
    comparePill.classList.toggle('is-hidden', !compareNow);
    headerPills.classList.toggle('is-hidden', !showMutePill && !compareNow && !previewEyeNow);
    mutePill.classList.toggle('is-hidden', !showMutePill);
    if (showMutePill) {
      mutePill.textContent = mutedNow ? '🔇 M' : '🔊 M';
      mutePill.classList.toggle('is-muted', mutedNow);
      mutePill.setAttribute('aria-pressed', mutedNow ? 'true' : 'false');
    }

    fatigueChip.classList.toggle('is-hidden', !showFatigue);
    focusPill.classList.toggle('is-hidden', !showSuppression);
    if (showSuppression) {
      focusPill.disabled = isClosed;
      focusPill.textContent = isClosed
        ? t(lang, 'hud.focus.resting')
        : `${t(lang, 'hud.focus.label')}${isTouch ? '' : ' [F]'}: ${focusActive ? t(lang, 'settings.on') : t(lang, 'settings.off')}`;
      focusPill.classList.toggle('is-on', focusActive);
      focusPill.classList.toggle('is-strained', focusStrained);
      focusPill.classList.toggle('is-critical', focusCritical);
      focusPill.classList.toggle('is-resting', isClosed);
      focusPill.setAttribute('aria-pressed', focusActive ? 'true' : 'false');
    }

    const isHigh = fatiguePct >= 70;
    const isMid = fatiguePct >= 45 && !isHigh;
    if (showFatigue) {
      fatigueMeter.value = fatiguePct;
      fatiguePctEl.textContent = `${fatiguePct}%`;
      for (const el of [fatigueChip, fatigueMeter]) {
        el.classList.toggle('is-low', !isMid && !isHigh);
        el.classList.toggle('is-mid', isMid);
        el.classList.toggle('is-high', isHigh);
      }
    }

    const restCueCritical = cueKey === 'hud.cue.rest' && isHigh;
    diegeticCue.classList.toggle('is-hidden', !cueKey);
    diegeticCue.classList.toggle('is-urgent', cueKey === 'hud.cue.rest' && !restCueCritical);
    diegeticCue.classList.toggle('is-critical', restCueCritical);
    if (cueKey && cueKey !== lastDiegeticCueKey) {
      lastDiegeticCueKey = cueKey;
      setKeycapText(diegeticCue, t(lang, cueKey));
    }
  }

  function dispose() {
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    overlay.removeEventListener('click', onOverlayClick);
    langBar.removeEventListener('touchstart', stopBarEvent);
    langBar.removeEventListener('pointerdown', stopBarEvent);
    langBar.removeEventListener('mousedown', stopBarEvent);
    langBar.removeEventListener('click', onLangBarClick);
    cardFooter.removeEventListener('touchstart', stopBarEvent);
    cardFooter.removeEventListener('pointerdown', stopBarEvent);
    cardFooter.removeEventListener('mousedown', stopBarEvent);
    cardFooter.removeEventListener('click', stopBarEvent);
    copyContactBtn.removeEventListener('click', onCopyContactClick);
    focusPill.removeEventListener('touchstart', stopBarEvent);
    focusPill.removeEventListener('pointerdown', stopBarEvent);
    focusPill.removeEventListener('mousedown', stopBarEvent);
    focusPill.removeEventListener('click', onFocusClick);
    mutePill.removeEventListener('touchstart', stopBarEvent);
    mutePill.removeEventListener('pointerdown', stopBarEvent);
    mutePill.removeEventListener('mousedown', stopBarEvent);
    mutePill.removeEventListener('click', onMuteClick);
    vrBtn.removeEventListener('touchstart', stopBarEvent);
    vrBtn.removeEventListener('pointerdown', stopBarEvent);
    vrBtn.removeEventListener('mousedown', stopBarEvent);
    vrBtn.removeEventListener('click', onVrClick);
    fullscreenBtn.removeEventListener('touchstart', stopBarEvent);
    fullscreenBtn.removeEventListener('pointerdown', stopBarEvent);
    fullscreenBtn.removeEventListener('mousedown', stopBarEvent);
    fullscreenBtn.removeEventListener('click', onFullscreenClick);
    if (canFullscreen) {
      document.removeEventListener?.('fullscreenchange', onFullscreenChange);
      document.removeEventListener?.('webkitfullscreenchange', onFullscreenChange);
    }
    mobileBar.removeEventListener('touchstart', stopBarEvent);
    mobileBar.removeEventListener('pointerdown', stopBarEvent);
    mobileBar.removeEventListener('mousedown', stopBarEvent);
    mobileBar.removeEventListener('click', stopBarEvent);
    mobileSettingsBtn.removeEventListener('click', onMobileSettings);
    mobileCompareBtn.removeEventListener('click', onMobileCompare);
    mobileRestBtn.removeEventListener('click', onMobileRest);
    mobileGlassesBtn.removeEventListener('click', onMobileGlasses);
    mobileGrabBtn.removeEventListener('click', onMobileGrab);
    rootElement.classList.remove('is-touch');
    rootElement.replaceChildren();
  }

  update(initialState);
  return { update, notify: showToast, dispose };
}
