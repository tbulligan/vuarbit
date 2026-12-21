import {
  PER_EYE_KEYS,
  PERSONAS,
  SCENES,
  SETTING_SPECS,
  TIME_OF_DAY_PRESETS,
  formatSnellenAcuity,
  getEyeSetting,
  getPersonaById,
  getSceneById,
  hasAsymmetricEyes,
  resolveIolGlassesOptics,
} from './personas.js';
import { CONTACT_DISPLAY, CONTACT_EMAIL, LANGUAGE_OPTIONS, normalizeLanguage, t } from './i18n.js';

const LENS_PROFILE_OPTIONS = [
  { value: 'aphakic_bifocal', key: 'opt.lens.aphakic_bifocal' },
  { value: 'pseudophakic_iol', key: 'opt.lens.pseudophakic_iol' },
  { value: 'single_vision', key: 'opt.lens.single_vision' },
  { value: 'bifocal', key: 'opt.lens.bifocal' },
  { value: 'progressive', key: 'opt.lens.progressive' },
  { value: 'sunglasses', key: 'opt.lens.sunglasses' },
  { value: 'none', key: 'opt.lens.none' },
];

const FRAME_SHAPE_OPTIONS = [
  { value: 'auto', key: 'opt.shape.auto' },
  { value: 'round', key: 'opt.shape.round' },
  { value: 'rect', key: 'opt.shape.rect' },
  { value: 'rounded_rect', key: 'opt.shape.rounded_rect' },
  { value: 'semi_rimless', key: 'opt.shape.semi_rimless' },
  { value: 'rimless', key: 'opt.shape.rimless' },
  { value: 'half_eye', key: 'opt.shape.half_eye' },
  { value: 'wrap', key: 'opt.shape.wrap' },
];

const FRAME_COLOR_OPTIONS = [
  { value: 'auto', key: 'opt.color.auto' },
  { value: 'amber', key: 'opt.color.amber' },
  { value: 'charcoal', key: 'opt.color.charcoal' },
  { value: 'tortoise', key: 'opt.color.tortoise' },
  { value: 'titanium', key: 'opt.color.titanium' },
  { value: 'gold', key: 'opt.color.gold' },
  { value: 'navy', key: 'opt.color.navy' },
  { value: 'burgundy', key: 'opt.color.burgundy' },
];

const DOMINANT_EYE_OPTIONS = [
  { value: 'OD', key: 'opt.eye.OD' },
  { value: 'OS', key: 'opt.eye.OS' },
];

const CVD_TYPE_OPTIONS = [
  { value: 'none', key: 'opt.cvd.none' },
  { value: 'deutan', key: 'opt.cvd.deutan' },
  { value: 'protan', key: 'opt.cvd.protan' },
  { value: 'tritan', key: 'opt.cvd.tritan' },
  { value: 'achromatopsia', key: 'opt.cvd.achromatopsia' },
];

function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function formatPct(value) {
  return `${Math.round(value * 100)}%`;
}

function formatGlaucoma(value, lang) {
  const pct = Math.round(value * 100);
  if (pct <= 0) return '0%';
  if (pct >= 98) return `100% ${t(lang, 'stage.blind')}`;
  if (pct >= 75) return `${pct}% ${t(lang, 'stage.tunnel')}`;
  if (pct >= 45) return `${pct}% ${t(lang, 'stage.mod')}`;
  return `${pct}% ${t(lang, 'stage.early')}`;
}

function formatAmd(value, lang) {
  const pct = Math.round(value * 100);
  if (pct <= 0) return '0%';
  if (pct >= 95) return `${pct}% ${t(lang, 'stage.dense')}`;
  if (pct >= 55) return `${pct}% ${t(lang, 'stage.scotoma')}`;
  return `${pct}% ${t(lang, 'stage.warp')}`;
}

function formatCataract(value, lang) {
  const pct = Math.round(value * 100);
  if (pct <= 0) return '0%';
  if (pct >= 95) return `${pct}% ${t(lang, 'stage.light')}`;
  if (pct >= 55) return `${pct}% ${t(lang, 'stage.glare')}`;
  return `${pct}% ${t(lang, 'stage.haze')}`;
}

function formatDr(value, lang) {
  const pct = Math.round(value * 100);
  if (pct <= 0) return '0%';
  if (pct >= 95) return `${pct}% ${t(lang, 'stage.heme')}`;
  if (pct >= 55) return `${pct}% ${t(lang, 'stage.blotch')}`;
  return `${pct}% ${t(lang, 'stage.mild')}`;
}

function formatRp(value, lang) {
  const pct = Math.round(value * 100);
  if (pct <= 0) return '0%';
  if (pct >= 98) return `100% ${t(lang, 'stage.blind')}`;
  if (pct >= 65) return `${pct}% ${t(lang, 'stage.tunnel')}`;
  return `${pct}% ${t(lang, 'stage.ring')}`;
}

function formatDiopter(value, decimals = 1) {
  const sign = value > 0.001 ? '+' : '';
  return `${sign}${value.toFixed(decimals)} D`;
}

function formatMinusDiopter(value) {
  return value > 0.001 ? `-${value.toFixed(2)} D` : '0.00 D';
}

function formatAxis(value) {
  return `${Math.round(value)}°`;
}

function formatDeg(value) {
  const sign = value > 0.004 ? '+' : '';
  return `${sign}${value.toFixed(2)}°`;
}

const PRIMARY_GROUPS = [
  {
    id: 'conditions',
    titleKey: 'settings.section.conditions',
    controls: [
      { key: 'glaucoma', labelKey: 'param.glaucoma', kind: 'range', format: formatGlaucoma },
      { key: 'amd', labelKey: 'param.amd', kind: 'range', format: formatAmd },
      { key: 'cataract', labelKey: 'param.cataract', kind: 'range', format: formatCataract },
      { key: 'diabeticRetinopathy', labelKey: 'param.diabeticRetinopathy', kind: 'range', format: formatDr },
      { key: 'retinitisPigmentosa', labelKey: 'param.retinitisPigmentosa', kind: 'range', format: formatRp },
      { key: 'albinism', labelKey: 'param.albinism', kind: 'range', format: formatPct },
    ],
  },
  {
    id: 'refraction',
    titleKey: 'settings.section.refraction',
    controls: [
      { key: 'myopiaD', labelKey: 'param.myopiaD', kind: 'range', format: formatMinusDiopter },
      { key: 'presbyopiaD', labelKey: 'param.presbyopiaD', kind: 'range', format: (v) => formatDiopter(v, 2) },
      { key: 'astigmatismD', labelKey: 'param.astigmatismD', kind: 'range', format: (v) => formatDiopter(v, 2) },
      { key: 'cvdType', labelKey: 'param.cvdType', kind: 'select', options: CVD_TYPE_OPTIONS },
      { key: 'cvdSeverity', labelKey: 'param.cvdSeverity', kind: 'range', format: formatPct },
    ],
  },
  {
    id: 'symptoms',
    titleKey: 'settings.section.symptoms',
    controls: [
      { key: '_acuityBoth', labelKey: 'param.acuityBoth', kind: 'acuityBoth', format: formatSnellenAcuity },
      { key: 'mlnScale', labelKey: 'param.mlnScale', kind: 'range', format: formatPct },
      { key: 'floaters', labelKey: 'param.floaters', kind: 'range', format: formatPct },
      { key: 'phosphenes', labelKey: 'param.phosphenes', kind: 'range', format: formatPct },
      { key: 'tinnitus', labelKey: 'param.tinnitus', kind: 'range', format: formatPct },
    ],
  },
];

const PER_EYE_KEY_SET = new Set(PER_EYE_KEYS);
const EYE_SCOPE_OPTIONS = [
  { value: 'both', key: 'settings.eye.both' },
  { value: 'OD', key: 'settings.eye.OD' },
  { value: 'OS', key: 'settings.eye.OS' },
];

const HIGHLIGHT_ZERO_KEYS = new Set([
  'glaucoma',
  'amd',
  'cataract',
  'diabeticRetinopathy',
  'retinitisPigmentosa',
  'albinism',
  'myopiaD',
  'presbyopiaD',
  'astigmatismD',
  'cvdSeverity',
  'mlnScale',
  'floaters',
  'phosphenes',
  'tinnitus',
]);

const ADVANCED_CONTROLS = [
  { key: 'lensProfile', labelKey: 'param.lensProfile', kind: 'select', options: LENS_PROFILE_OPTIONS },
  { key: 'frameShape', labelKey: 'param.frameShape', kind: 'select', options: FRAME_SHAPE_OPTIONS },
  { key: 'frameColor', labelKey: 'param.frameColor', kind: 'select', options: FRAME_COLOR_OPTIONS },
  { key: 'lensPowerD', labelKey: 'param.lensPowerD', kind: 'range', format: (v) => formatDiopter(v, 2) },
  { key: 'nearAddD', labelKey: 'param.nearAddD', kind: 'range', format: (v) => formatDiopter(v, 2) },
  { key: 'lensCylD', labelKey: 'param.lensCylD', kind: 'range', format: (v) => formatDiopter(v, 2) },
  { key: 'lensAxisDeg', labelKey: 'param.lensAxisDeg', kind: 'range', format: formatAxis },
  { key: 'astigmatismAxisDeg', labelKey: 'param.astigmatismAxisDeg', kind: 'range', format: formatAxis },
  { key: 'dominantEye', labelKey: 'param.dominantEye', kind: 'select', options: DOMINANT_EYE_OPTIONS },
  { key: 'vodAcuity', labelKey: 'param.vodAcuity', kind: 'range', format: formatSnellenAcuity },
  { key: 'vosAcuity', labelKey: 'param.vosAcuity', kind: 'range', format: formatSnellenAcuity },
  { key: 'diplopiaH', labelKey: 'param.diplopiaH', kind: 'range', format: formatDeg },
  { key: 'diplopiaV', labelKey: 'param.diplopiaV', kind: 'range', format: formatDeg },
];

/**
 * Strictly CSP-safe visual settings drawer (DOM APIs only, CSS-class styled, live EN/IT/NL i18n).
 */
export function createSettingsDrawer(rootElement, initialState, callbacks = {}) {
  let currentLang = normalizeLanguage(initialState?.language);
  const translatables = [];
  const bindText = (el, key) => {
    translatables.push({ el, key });
    el.textContent = t(currentLang, key);
    return el;
  };

  const backdrop = makeEl('div', 'settings-backdrop is-hidden');
  backdrop.setAttribute('aria-hidden', 'true');

  const drawer = makeEl('aside', 'settings-drawer is-hidden');
  drawer.setAttribute('aria-label', t(currentLang, 'settings.ariaLabel'));

  const pickerBackdrop = makeEl('div', 'picker-backdrop is-hidden');
  pickerBackdrop.setAttribute('aria-hidden', 'true');
  const pickerSheet = makeEl('div', 'picker-sheet is-hidden');
  pickerSheet.tabIndex = -1;
  const pickerHeader = makeEl('div', 'picker-header', '');
  const pickerList = makeEl('div', 'picker-list');
  pickerList.setAttribute('role', 'listbox');
  pickerSheet.replaceChildren(pickerHeader, pickerList);

  // Header
  const header = makeEl('div', 'settings-header');
  const title = bindText(makeEl('h2', 'settings-title'), 'settings.title');

  const headerActions = makeEl('div', 'settings-header-actions');
  const compareBtn = bindText(makeEl('button', 'settings-btn'), 'settings.compareBtn');
  compareBtn.type = 'button';
  compareBtn.setAttribute('aria-pressed', 'false');
  const resetBtn = bindText(makeEl('button', 'settings-btn'), 'settings.resetBtn');
  resetBtn.type = 'button';
  const closeBtn = bindText(makeEl('button', 'settings-btn settings-btn-close'), 'settings.closeBtn');
  closeBtn.type = 'button';
  headerActions.replaceChildren(compareBtn, resetBtn, closeBtn);
  header.replaceChildren(title, headerActions);

  // Scrollable body
  const body = makeEl('div', 'settings-body');
  const listeners = [];

  function listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    listeners.push({ target, type, handler });
  }

  function bindOutsideDismiss(el, onDismiss) {
    const touches = new Map();
    let suppressClick = false;
    listen(
      el,
      'touchstart',
      (e) => {
        e.stopPropagation();
        for (let i = 0; i < (e.changedTouches?.length || 0); i++) {
          const t0 = e.changedTouches[i];
          touches.set(t0.identifier, { x: t0.clientX, y: t0.clientY, moved: false });
        }
      },
      { passive: true }
    );
    listen(
      el,
      'touchmove',
      (e) => {
        if (touches.size === 0) return;
        for (let i = 0; i < (e.changedTouches?.length || 0); i++) {
          const t0 = e.changedTouches[i];
          const rec = touches.get(t0.identifier);
          if (rec && !rec.moved && Math.hypot(t0.clientX - rec.x, t0.clientY - rec.y) > 28) {
            rec.moved = true;
          }
        }
      },
      { passive: true }
    );
    listen(
      el,
      'touchend',
      (e) => {
        e.stopPropagation();
        for (let i = 0; i < (e.changedTouches?.length || 0); i++) {
          const t0 = e.changedTouches[i];
          const rec = touches.get(t0.identifier);
          touches.delete(t0.identifier);
          if (!rec) continue;
          if (!rec.moved) {
            touches.clear();
            if (e.cancelable) e.preventDefault();
            else suppressClick = true;
            onDismiss();
            break;
          }
          suppressClick = true;
        }
      },
      { passive: false }
    );
    listen(
      el,
      'touchcancel',
      (e) => {
        for (let i = 0; i < (e.changedTouches?.length || 0); i++) {
          touches.delete(e.changedTouches[i].identifier);
        }
      },
      { passive: true }
    );
    listen(el, 'pointerdown', (e) => {
      e.stopPropagation();
      if (e.pointerType !== 'touch') suppressClick = false;
    });
    listen(el, 'mousedown', (e) => e.stopPropagation());
    listen(el, 'wheel', (e) => e.stopPropagation(), { passive: true });
    listen(el, 'click', (e) => {
      e.stopPropagation();
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      onDismiss();
    });
    return () => {
      touches.clear();
      suppressClick = false;
    };
  }

  const pickers = [];
  let activePicker = null;
  let resetPickerBackdrop = () => {};

  function getOptionLabel(opt, lang) {
    return opt.key ? t(lang, opt.key) : opt.label;
  }

  function closePicker(restoreFocus = false) {
    const prev = activePicker;
    activePicker = null;
    resetPickerBackdrop();
    pickerBackdrop.classList.add('is-hidden');
    pickerSheet.classList.add('is-hidden');
    pickerList.replaceChildren();
    if (prev) {
      prev.button.setAttribute('aria-expanded', 'false');
      if (restoreFocus && lastOpen) {
        prev.button.focus?.({ preventScroll: true });
      }
    }
  }

  function openPicker(picker) {
    if (picker.button.disabled) return;
    if (activePicker === picker) {
      closePicker(false);
      return;
    }
    if (activePicker) {
      activePicker.button.setAttribute('aria-expanded', 'false');
    }
    activePicker = picker;
    picker.button.setAttribute('aria-expanded', 'true');
    const titleText = t(currentLang, picker.titleKey);
    pickerHeader.textContent = titleText;
    pickerList.setAttribute('aria-label', titleText);
    const nodes = [];
    let selectedBtn = null;
    for (const opt of picker.options) {
      const btn = makeEl('button', 'picker-option', getOptionLabel(opt, currentLang));
      btn.type = 'button';
      btn.setAttribute('role', 'option');
      btn.setAttribute('data-picker-value', opt.value);
      const isSelected = opt.value === picker.value;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      if (isSelected) selectedBtn = btn;
      nodes.push(btn);
    }
    pickerList.replaceChildren(...nodes);
    resetPickerBackdrop();
    pickerBackdrop.classList.remove('is-hidden');
    pickerSheet.classList.remove('is-hidden');
    (selectedBtn || nodes[0])?.focus?.();
  }

  function createPicker(titleKey, options, onChange) {
    const button = makeEl('button', 'setting-select');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    const labelEl = makeEl('span', 'setting-picker-text', '');
    const caretEl = makeEl('span', 'setting-picker-caret', '▾');
    caretEl.setAttribute('aria-hidden', 'true');
    button.replaceChildren(labelEl, caretEl);

    const picker = {
      titleKey,
      options,
      value: options[0]?.value ?? '',
      button,
      onChange,
      refresh(lang) {
        const match = options.find((o) => o.value === picker.value) || options[0];
        labelEl.textContent = match ? getOptionLabel(match, lang) : '';
      },
      setValue(nextVal) {
        picker.value = String(nextVal);
        picker.refresh(currentLang);
      },
    };
    picker.refresh(currentLang);
    listen(button, 'click', () => openPicker(picker));
    pickers.push(picker);
    return picker;
  }

  // Scene section (Environment + Lighting)
  const sceneSection = makeEl('section', 'setting-group');
  const sceneHeading = bindText(makeEl('h3', 'setting-group-title'), 'settings.section.scene');
  const sceneRow = makeEl('label', 'setting-row');
  const sceneLbl = bindText(makeEl('span', 'setting-label'), 'settings.label.environment');
  const sceneSelect = createPicker(
    'settings.label.environment',
    SCENES.map((sc) => ({ value: sc.id, key: `scene.${sc.id}.label` })),
    (val) => {
      callbacks.onSceneChange?.(val);
    }
  );
  sceneRow.replaceChildren(sceneLbl, sceneSelect.button);

  const todRow = makeEl('label', 'setting-row');
  const todLbl = bindText(makeEl('span', 'setting-label'), 'settings.label.timeOfDay');
  const todSelect = createPicker(
    'settings.label.timeOfDay',
    Object.values(TIME_OF_DAY_PRESETS).map((preset) => ({ value: preset.id, key: `opt.tod.${preset.id}` })),
    (val) => {
      lastTimeOfDay = val;
      callbacks.onTimeOfDayChange?.(val);
    }
  );
  todRow.replaceChildren(todLbl, todSelect.button);

  const lightsRow = makeEl('div', 'setting-row');
  const lightsLbl = makeEl('span', 'setting-label', t(currentLang, 'settings.label.ceilingLights'));
  const lightsBtn = makeEl('button', 'settings-btn', t(currentLang, 'settings.on'));
  lightsBtn.type = 'button';
  lightsBtn.setAttribute('aria-pressed', 'true');
  listen(lightsBtn, 'click', () => {
    callbacks.onLightsToggle?.();
  });
  lightsRow.replaceChildren(lightsLbl, lightsBtn);

  const glareRow = makeEl('div', 'setting-row is-hidden');
  const glareLbl = bindText(makeEl('span', 'setting-label'), 'settings.label.glareLamp');
  const glareBtn = makeEl('button', 'settings-btn', t(currentLang, 'settings.on'));
  glareBtn.type = 'button';
  glareBtn.setAttribute('aria-pressed', 'true');
  listen(glareBtn, 'click', () => {
    callbacks.onGlareLightToggle?.();
  });
  glareRow.replaceChildren(glareLbl, glareBtn);

  sceneSection.replaceChildren(sceneHeading, sceneRow, todRow, lightsRow, glareRow);
  body.appendChild(sceneSection);

  // Presets section (Profiles vs Ocular Conditions vs Refraction & Color)
  const presetSection = makeEl('section', 'setting-group');
  const presetHeading = bindText(makeEl('h3', 'setting-group-title'), 'settings.section.presets');
  const vuarbitSub = bindText(makeEl('div', 'persona-sublabel'), 'settings.sub.profiles');
  const vuarbitGrid = makeEl('div', 'persona-grid');
  const condSub = bindText(makeEl('div', 'persona-sublabel'), 'settings.sub.conditions');
  const condGrid = makeEl('div', 'persona-grid');
  const refSub = bindText(makeEl('div', 'persona-sublabel'), 'settings.sub.refraction');
  const refGrid = makeEl('div', 'persona-grid');
  const personaButtons = new Map();

  for (const persona of PERSONAS) {
    const labelKey =
      persona.id === 'vuarbit_frut' || persona.id === 'vuarbit_grant'
        ? `persona.${persona.id}.btn`
        : `persona.${persona.id}.short`;
    const btn = bindText(makeEl('button', 'persona-btn'), labelKey);
    btn.type = 'button';
    btn.setAttribute('data-persona-id', persona.id);
    btn.setAttribute('aria-pressed', 'false');
    const targetGrid =
      persona.group === 'vuarbit' ? vuarbitGrid : persona.group === 'refraction' ? refGrid : condGrid;
    targetGrid.appendChild(btn);
    personaButtons.set(persona.id, btn);
  }

  // 4th slot in Profiles grid (next to Normal Vision) for single saved / URL-shared Custom profile
  const customPersonaBtn = bindText(makeEl('button', 'persona-btn'), 'settings.custom');
  customPersonaBtn.type = 'button';
  customPersonaBtn.setAttribute('aria-pressed', 'false');
  customPersonaBtn.disabled = true;
  listen(customPersonaBtn, 'click', () => {
    callbacks.onSelectCustom?.();
  });
  vuarbitGrid.appendChild(customPersonaBtn);

  const personaDesc = makeEl('p', 'persona-desc', '');

  // Compact Custom save + URL share bar (single Custom slot + clipboard link)
  const customBar = makeEl('div', 'custom-bar');
  const saveCustomBtn = bindText(makeEl('button', 'settings-btn'), 'settings.saveCustomBtn');
  saveCustomBtn.type = 'button';
  listen(saveCustomBtn, 'click', () => {
    callbacks.onSaveCustom?.();
  });
  const shareUrlBtn = bindText(makeEl('button', 'settings-btn'), 'settings.shareUrlBtn');
  shareUrlBtn.type = 'button';
  listen(shareUrlBtn, 'click', () => {
    callbacks.onShareCustom?.();
  });
  customBar.replaceChildren(saveCustomBtn, shareUrlBtn);

  presetSection.replaceChildren(
    presetHeading,
    vuarbitSub,
    vuarbitGrid,
    condSub,
    condGrid,
    refSub,
    refGrid,
    personaDesc,
    customBar
  );
  body.appendChild(presetSection);

  const settingControls = new Map();
  let acuityBothCtrl = null;
  let eyeScope = 'both';
  let latestState = initialState;

  // Compact OD / OS eye-scope selector (enables asymmetric per-eye pathologies & refraction in stereo VR & 2D)
  const eyeScopeRow = makeEl('div', 'eye-scope-row');
  const eyeScopeLabelWrap = makeEl('div', 'eye-scope-label-wrap');
  const eyeScopeLbl = bindText(makeEl('span', 'setting-label'), 'settings.label.eyeScope');
  const eyeAsymBadge = bindText(makeEl('span', 'eye-asym-badge is-hidden'), 'settings.eye.asymBadge');
  eyeScopeLabelWrap.replaceChildren(eyeScopeLbl, eyeAsymBadge);
  const eyeScopeSeg = makeEl('div', 'eye-scope-seg');
  eyeScopeSeg.setAttribute('role', 'group');
  const eyeScopeButtons = new Map();
  for (const opt of EYE_SCOPE_OPTIONS) {
    const btn = bindText(makeEl('button', 'settings-btn eye-scope-btn'), opt.key);
    btn.type = 'button';
    btn.setAttribute('data-eye-scope', opt.value);
    btn.setAttribute('aria-pressed', opt.value === 'both' ? 'true' : 'false');
    btn.classList.toggle('is-active', opt.value === 'both');
    listen(btn, 'click', () => {
      if (eyeScope === opt.value) return;
      eyeScope = opt.value;
      callbacks.onEyeScopeChange?.(eyeScope);
      if (latestState) sync(latestState, true);
    });
    eyeScopeSeg.appendChild(btn);
    eyeScopeButtons.set(opt.value, btn);
  }
  eyeScopeRow.replaceChildren(eyeScopeLabelWrap, eyeScopeSeg);

  function formatCompactPairVal(key, val) {
    if (key === 'myopiaD') return val > 0.001 ? `-${val.toFixed(1)}` : '0';
    if (key === 'presbyopiaD' || key === 'astigmatismD') return val.toFixed(1);
    if (key === 'astigmatismAxisDeg') return `${Math.round(val)}°`;
    return `${Math.round(val * 100)}%`;
  }

  function buildControlRow(cfg) {
    const row = makeEl('label', 'setting-row');
    const lbl = bindText(makeEl('span', 'setting-label'), cfg.labelKey);

    if (cfg.kind === 'select') {
      const spec = SETTING_SPECS[cfg.key];
      const picker = createPicker(cfg.labelKey, cfg.options, (val) => {
        lastValues.set(cfg.key, val);
        callbacks.onSettingChange?.(cfg.key, val, 'both');
      });
      row.replaceChildren(lbl, picker.button);
      settingControls.set(cfg.key, { kind: 'select', row, input: picker.button, picker, spec });
      return row;
    }

    const spec = cfg.kind === 'acuityBoth' ? SETTING_SPECS.vodAcuity : SETTING_SPECS[cfg.key];
    const controlWrap = makeEl('div', 'setting-control');
    const input = makeEl('input', 'setting-range');
    input.type = 'range';
    input.min = String(spec.min);
    input.max = String(spec.max);
    input.step = String(spec.step);
    const readout = makeEl('span', 'setting-value', '');

    listen(input, 'input', () => {
      const val = Number(input.value);
      readout.textContent = cfg.format(val, currentLang);
      if (cfg.kind === 'acuityBoth') {
        readout.classList.toggle('is-nonzero', val < 0.99);
        if (eyeScope === 'OD') {
          callbacks.onSettingChange?.('vodAcuity', val, 'both');
        } else if (eyeScope === 'OS') {
          callbacks.onSettingChange?.('vosAcuity', val, 'both');
        } else {
          callbacks.onSettingChange?.('vodAcuity', val, 'both');
          callbacks.onSettingChange?.('vosAcuity', val, 'both');
        }
      } else {
        if (HIGHLIGHT_ZERO_KEYS.has(cfg.key)) {
          readout.classList.toggle('is-nonzero', val > 0.005);
        }
        const scope = PER_EYE_KEY_SET.has(cfg.key) ? eyeScope : 'both';
        lastValues.delete(cfg.key);
        callbacks.onSettingChange?.(cfg.key, val, scope);
      }
    });

    controlWrap.replaceChildren(input, readout);
    row.replaceChildren(lbl, controlWrap);
    const ctrl = { kind: cfg.kind, row, input, readout, format: cfg.format, spec };
    if (cfg.kind === 'acuityBoth') {
      acuityBothCtrl = ctrl;
    } else {
      settingControls.set(cfg.key, ctrl);
    }
    return row;
  }

  // Top-level Wear Glasses (Z) button (placed at top of Refraction & Color so users immediately find it)
  const glassesRow = makeEl('div', 'setting-row');
  const glassesLbl = bindText(makeEl('span', 'setting-label'), 'settings.label.wearGlasses');
  const glassesToggleBtn = makeEl('button', 'settings-btn', t(currentLang, 'settings.off'));
  glassesToggleBtn.type = 'button';
  glassesToggleBtn.setAttribute('aria-pressed', 'false');
  listen(glassesToggleBtn, 'click', () => {
    callbacks.onGlassesToggle?.();
  });
  glassesRow.replaceChildren(glassesLbl, glassesToggleBtn);

  // Quick Tinnitus Audio Mute (M) button inside Vision & Symptoms
  const muteRow = makeEl('div', 'setting-row');
  const muteLbl = bindText(makeEl('span', 'setting-label'), 'settings.label.muteAudio');
  const muteBtn = makeEl('button', 'settings-btn', t(currentLang, 'settings.on'));
  muteBtn.type = 'button';
  muteBtn.setAttribute('aria-pressed', 'true');
  listen(muteBtn, 'click', () => {
    callbacks.onMuteToggle?.();
  });
  muteRow.replaceChildren(muteLbl, muteBtn);

  for (const group of PRIMARY_GROUPS) {
    const section = makeEl('section', 'setting-group');
    section.appendChild(bindText(makeEl('h3', 'setting-group-title'), group.titleKey));
    if (group.id === 'conditions') {
      section.appendChild(eyeScopeRow);
    }
    if (group.id === 'refraction') {
      section.appendChild(glassesRow);
    }
    for (const cfg of group.controls) {
      section.appendChild(buildControlRow(cfg));
    }
    if (group.id === 'symptoms') {
      section.appendChild(muteRow);
    }
    body.appendChild(section);
  }

  // Optics & Binocular Details (always expanded at bottom of scrollable body)
  const advSection = makeEl('section', 'setting-group');
  const advHeading = bindText(makeEl('h3', 'setting-group-title'), 'settings.section.optics');
  advSection.appendChild(advHeading);
  for (const cfg of ADVANCED_CONTROLS) {
    advSection.appendChild(buildControlRow(cfg));
  }
  body.appendChild(advSection);

  // Sticky Language & Contact footer pinned at drawer bottom
  const footer = makeEl('div', 'settings-footer');
  const langRow = makeEl('label', 'settings-footer-row');
  const langLbl = bindText(makeEl('span', 'setting-group-title settings-footer-label'), 'settings.label.language');
  const langSelect = createPicker(
    'settings.label.language',
    LANGUAGE_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label })),
    (val) => {
      callbacks.onLanguageChange?.(val);
    }
  );
  langRow.replaceChildren(langLbl, langSelect.button);

  const contactRow = makeEl('div', 'settings-footer-row settings-contact-row');
  const contactLbl = bindText(makeEl('span', 'setting-group-title settings-footer-label'), 'settings.label.contact');
  const contactGroup = makeEl('div', 'settings-contact-group');
  const contactLink = makeEl('a', 'settings-contact-link', CONTACT_EMAIL);
  contactLink.href = `mailto:${CONTACT_EMAIL}`;
  contactLink.title = CONTACT_DISPLAY;
  const copyContactBtn = bindText(makeEl('button', 'settings-btn contact-copy-btn'), 'action.copy');
  copyContactBtn.type = 'button';
  listen(copyContactBtn, 'click', () => {
    callbacks.onCopyContact?.();
  });
  contactGroup.replaceChildren(contactLink, copyContactBtn);
  contactRow.replaceChildren(contactLbl, contactGroup);

  footer.replaceChildren(langRow, contactRow);

  drawer.replaceChildren(header, body, footer);
  rootElement.appendChild(backdrop);
  rootElement.appendChild(drawer);
  rootElement.appendChild(pickerBackdrop);
  rootElement.appendChild(pickerSheet);

  const resetBackdrop = bindOutsideDismiss(backdrop, () => callbacks.onClose?.());
  resetPickerBackdrop = bindOutsideDismiss(pickerBackdrop, () => closePicker(false));

  listen(pickerList, 'click', (e) => {
    const btn =
      e.target?.closest?.('[data-picker-value]') ??
      (e.target?.getAttribute?.('data-picker-value') != null ? e.target : null);
    if (!btn || !activePicker) return;
    const picker = activePicker;
    const nextVal = btn.getAttribute('data-picker-value');
    const changed = nextVal !== null && nextVal !== picker.value;
    if (changed) {
      picker.setValue(nextVal);
    }
    closePicker(false);
    if (changed) {
      picker.onChange?.(nextVal);
    }
    if (lastOpen) {
      picker.button.focus?.({ preventScroll: true });
    }
  });
  listen(pickerSheet, 'touchstart', (e) => e.stopPropagation(), { passive: true });
  listen(pickerSheet, 'touchend', (e) => e.stopPropagation(), { passive: true });
  listen(pickerSheet, 'pointerdown', (e) => e.stopPropagation());
  listen(pickerSheet, 'mousedown', (e) => e.stopPropagation());
  listen(pickerSheet, 'click', (e) => e.stopPropagation());
  listen(pickerSheet, 'wheel', (e) => e.stopPropagation(), { passive: true });
  listen(pickerSheet, 'keydown', (e) => {
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closePicker(true);
      return;
    }
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      const opts = pickerList.children;
      if (!opts?.length) return;
      const idx = Array.prototype.indexOf.call(opts, document.activeElement);
      const step = e.code === 'ArrowDown' ? 1 : -1;
      const next = idx < 0 ? 0 : (idx + step + opts.length) % opts.length;
      opts[next]?.focus?.();
      return;
    }
    if (e.code === 'KeyP') return;
    e.stopPropagation();
  });

  listen(compareBtn, 'click', () => callbacks.onCompareToggle?.());
  listen(resetBtn, 'click', () => {
    eyeScope = 'both';
    callbacks.onEyeScopeChange?.('both');
    callbacks.onReset?.();
  });
  listen(closeBtn, 'click', () => callbacks.onClose?.());

  const onPresetClick = (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-persona-id]') : null;
    if (!btn) return;
    const id = btn.getAttribute('data-persona-id');
    if (id) {
      eyeScope = 'both';
      callbacks.onEyeScopeChange?.('both');
      callbacks.onSelectPersona?.(id);
    }
  };
  listen(vuarbitGrid, 'click', onPresetClick);
  listen(condGrid, 'click', onPresetClick);
  listen(refGrid, 'click', onPresetClick);

  listen(drawer, 'touchstart', (e) => e.stopPropagation(), { passive: true });
  listen(drawer, 'touchend', (e) => e.stopPropagation(), { passive: true });
  listen(drawer, 'pointerdown', (e) => e.stopPropagation());
  listen(drawer, 'mousedown', (e) => e.stopPropagation());
  listen(drawer, 'click', (e) => e.stopPropagation());
  listen(drawer, 'wheel', (e) => e.stopPropagation(), { passive: true });
  listen(drawer, 'keydown', (e) => {
    if (
      e.code === 'KeyP' ||
      e.code === 'Escape' ||
      e.code === 'KeyV' ||
      e.code === 'KeyZ' ||
      e.code === 'KeyL' ||
      e.code === 'KeyN' ||
      e.code === 'KeyI' ||
      e.code === 'KeyO' ||
      e.code === 'KeyT' ||
      e.code === 'KeyF' ||
      e.code === 'KeyM'
    ) {
      return;
    }
    e.stopPropagation();
  });

  let lastOpen = null;
  let lastLang = null;
  let lastSceneId = null;
  let lastSceneLoading = null;
  let lastPersonaId = null;
  let lastCustomSig = null;
  let lastCompare = null;
  let lastGlassesOn = null;
  let lastGlassesLabel = null;
  let lastGlassesDisabled = null;
  let lastMuted = null;
  let lastTimeOfDay = null;
  let lastLightsOn = null;
  let lastGlareLightOn = null;
  let lastAcuitySig = null;
  let lastEyeScopeSig = null;
  const lastValues = new Map();
  const lastDisabled = new Map();

  function setDisabled(ctrl, disabled) {
    const prev = lastDisabled.get(ctrl.input);
    if (prev === disabled) return;
    lastDisabled.set(ctrl.input, disabled);
    ctrl.input.disabled = disabled;
    ctrl.row.classList.toggle('is-disabled', disabled);
    if (disabled && ctrl.picker && activePicker === ctrl.picker) {
      closePicker(false);
    }
  }

  function applyStaticTranslations(lang) {
    drawer.setAttribute('aria-label', t(lang, 'settings.ariaLabel'));
    for (const item of translatables) {
      item.el.textContent = t(lang, item.key);
    }
    for (const picker of pickers) {
      picker.refresh(lang);
    }
  }

  function sync(state, force = false) {
    latestState = state;
    const open = Boolean(state.settingsOpen);
    if (force || open !== lastOpen) {
      lastOpen = open;
      backdrop.classList.toggle('is-hidden', !open);
      drawer.classList.toggle('is-hidden', !open);
      if (!open) {
        closePicker(false);
        resetBackdrop();
        if (
          typeof document !== 'undefined' &&
          (drawer.contains(document.activeElement) || pickerSheet.contains(document.activeElement))
        ) {
          document.activeElement.blur?.();
        }
      }
    }
    if (!open && !force) return;

    const lang = normalizeLanguage(state.language);
    const langChanged = lang !== lastLang;
    if (force || langChanged) {
      lastLang = lang;
      currentLang = lang;
      applyStaticTranslations(lang);
      langSelect.setValue(lang);
    }
    const refresh = force || langChanged;

    const sceneId = state.sceneId || 'classroom';
    const sceneLoading = Boolean(state.sceneLoading);
    if (refresh || sceneLoading !== lastSceneLoading) {
      lastSceneLoading = sceneLoading;
      sceneSelect.button.disabled = sceneLoading;
      if (sceneLoading && activePicker === sceneSelect) {
        closePicker(false);
      }
      if (!sceneLoading) {
        sceneSelect.setValue(sceneId);
      }
    }
    if (refresh || sceneId !== lastSceneId) {
      lastSceneId = sceneId;
      sceneSelect.setValue(sceneId);
      const todHidden = Boolean(getSceneById(sceneId)?.fixedTimeOfDay);
      todRow.classList.toggle('is-hidden', todHidden);
      if (todHidden && activePicker === todSelect) {
        closePicker(false);
      }
      glareRow.classList.toggle('is-hidden', sceneId !== 'exam_room');
      lightsRow.classList.toggle('is-hidden', sceneId === 'car_passenger');
      lightsLbl.textContent = t(
        lang,
        sceneId === 'bus_stop'
          ? 'settings.label.streetLights'
          : sceneId === 'computer'
            ? 'settings.label.deskLamp'
            : 'settings.label.ceilingLights'
      );
    }

    const comparing = Boolean(state.compareNormal);
    if (refresh || comparing !== lastCompare) {
      lastCompare = comparing;
      compareBtn.classList.toggle('is-active', comparing);
      compareBtn.setAttribute('aria-pressed', comparing ? 'true' : 'false');
    }

    const personaId = state.personaId || 'vuarbit_frut';
    const hasSavedCustom = Boolean(state.customProfile);
    const customSig = `${hasSavedCustom}|${personaId === 'custom'}`;
    if (refresh || personaId !== lastPersonaId || customSig !== lastCustomSig) {
      lastPersonaId = personaId;
      lastCustomSig = customSig;
      const persona = personaId === 'custom' ? null : getPersonaById(personaId);
      personaDesc.textContent = persona
        ? t(lang, `persona.${persona.id}.desc`)
        : t(lang, 'settings.customDesc');
      for (const [id, btn] of personaButtons) {
        const active = id === personaId;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      const isCustomActive = personaId === 'custom';
      customPersonaBtn.disabled = !hasSavedCustom && !isCustomActive;
      customPersonaBtn.classList.toggle('is-active', isCustomActive);
      customPersonaBtn.setAttribute('aria-pressed', isCustomActive ? 'true' : 'false');
    }

    const s = state.settings || {};
    const expectedScope = state.previewEye === 'OD' || state.previewEye === 'OS' ? state.previewEye : 'both';
    if (expectedScope !== eyeScope) {
      eyeScope = expectedScope;
    }
    const isAsym = hasAsymmetricEyes(s);
    const eyeScopeSig = `${eyeScope}|${isAsym}`;
    if (refresh || eyeScopeSig !== lastEyeScopeSig) {
      lastEyeScopeSig = eyeScopeSig;
      eyeAsymBadge.classList.toggle('is-hidden', !isAsym);
      for (const [val, btn] of eyeScopeButtons) {
        const active = val === eyeScope;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }

    const activeEyeForDisable = eyeScope === 'OS' ? 'OS' : 'OD';
    const lensDisabled = s.lensProfile === 'none';
    const isAphakic = s.lensProfile === 'aphakic_bifocal';
    const eyeAphakic = (s.aphakia || 0) > 0.5;
    const addDisabled =
      s.lensProfile === 'none' || s.lensProfile === 'single_vision' || s.lensProfile === 'sunglasses';
    const cylDisabled = s.lensProfile === 'none' || isAphakic;
    const lensAxisDisabled = cylDisabled || (s.lensCylD || 0) <= 0.05;
    const astigDisabled =
      eyeScope === 'both'
        ? Math.max(getEyeSetting(s, 'astigmatismD', 'OD'), getEyeSetting(s, 'astigmatismD', 'OS')) <= 0.05
        : getEyeSetting(s, 'astigmatismD', activeEyeForDisable) <= 0.05;
    const cvdDisabled = !s.cvdType || s.cvdType === 'none';

    const gOn = Boolean(state.glassesOn) && !lensDisabled;
    const isIol = s.lensProfile === 'pseudophakic_iol';
    let gLabel;
    if (lensDisabled) {
      gLabel = t(lang, 'settings.noLens');
    } else if (isIol) {
      const iol = resolveIolGlassesOptics(s, state.glassesSlot, gOn);
      if (!iol.glassesOn || iol.slot === 'off') {
        gLabel = t(lang, 'settings.off');
      } else {
        const sign = iol.lensPowerD > 0.001 ? '+' : '';
        gLabel = `${t(lang, `hud.glasses.slot.${iol.slot}`)} (${sign}${iol.lensPowerD.toFixed(1)} D)`;
      }
    } else {
      gLabel = gOn ? t(lang, 'settings.on') : t(lang, 'settings.off');
    }
    if (refresh || gOn !== lastGlassesOn || gLabel !== lastGlassesLabel || lensDisabled !== lastGlassesDisabled) {
      lastGlassesOn = gOn;
      lastGlassesLabel = gLabel;
      lastGlassesDisabled = lensDisabled;
      glassesToggleBtn.disabled = lensDisabled;
      glassesToggleBtn.textContent = gLabel;
      glassesToggleBtn.classList.toggle('is-active', gOn);
      glassesToggleBtn.setAttribute('aria-pressed', gOn ? 'true' : 'false');
      glassesRow.classList.toggle('is-disabled', lensDisabled);
    }

    const isMuted = Boolean(state.muted);
    if (refresh || isMuted !== lastMuted) {
      lastMuted = isMuted;
      muteBtn.textContent = isMuted ? t(lang, 'hud.tinnitus.muted') : t(lang, 'settings.on');
      muteBtn.classList.toggle('is-active', !isMuted);
      muteBtn.setAttribute('aria-pressed', !isMuted ? 'true' : 'false');
    }

    if (acuityBothCtrl) {
      const vod = Number.isFinite(s.vodAcuity) ? s.vodAcuity : SETTING_SPECS.vodAcuity.default;
      const vos = Number.isFinite(s.vosAcuity) ? s.vosAcuity : SETTING_SPECS.vosAcuity.default;
      const domAcuity = s.dominantEye === 'OS' ? vos : vod;
      const shownAcuity = eyeScope === 'OD' ? vod : eyeScope === 'OS' ? vos : domAcuity;
      const asym = eyeScope === 'both' && Math.abs(vod - vos) > 0.01;
      const acuitySig = `${eyeScope}|${vod.toFixed(2)}|${vos.toFixed(2)}|${s.dominantEye}`;
      if (refresh || acuitySig !== lastAcuitySig) {
        acuityBothCtrl.readout.textContent = asym
          ? `${vod.toFixed(2)} / ${vos.toFixed(2)}`
          : acuityBothCtrl.format(shownAcuity, lang);
        acuityBothCtrl.readout.classList.toggle(
          'is-nonzero',
          eyeScope === 'both' ? Math.min(vod, vos) < 0.99 : shownAcuity < 0.99
        );
        if (Math.abs(Number(acuityBothCtrl.input.value) - shownAcuity) > 1e-6) {
          acuityBothCtrl.input.value = String(shownAcuity);
        }
        lastAcuitySig = acuitySig;
      }
    }

    for (const [key, ctrl] of settingControls) {
      const isPerEye = PER_EYE_KEY_SET.has(key);
      if (ctrl.kind === 'select') {
        const rawVal = s[key] !== undefined ? s[key] : ctrl.spec.default;
        const prevVal = lastValues.get(key);
        if (refresh || rawVal !== prevVal) {
          ctrl.picker.setValue(rawVal);
          lastValues.set(key, rawVal);
        }
      } else if (isPerEye) {
        const odVal = getEyeSetting(s, key, 'OD');
        const osVal = getEyeSetting(s, key, 'OS');
        const asym = Math.abs(odVal - osVal) > 1e-4;
        const shownVal = eyeScope === 'OS' ? osVal : odVal;
        const sig = `${eyeScope}|${odVal.toFixed(3)}|${osVal.toFixed(3)}`;
        if (refresh || sig !== lastValues.get(key)) {
          ctrl.readout.textContent =
            eyeScope === 'both' && asym
              ? `${formatCompactPairVal(key, odVal)} / ${formatCompactPairVal(key, osVal)}`
              : ctrl.format(shownVal, lang);
          if (HIGHLIGHT_ZERO_KEYS.has(key)) {
            ctrl.readout.classList.toggle(
              'is-nonzero',
              eyeScope === 'both' ? Math.max(odVal, osVal) > 0.005 : shownVal > 0.005
            );
          }
          if (Math.abs(Number(ctrl.input.value) - shownVal) > 1e-6) {
            ctrl.input.value = String(shownVal);
          }
          lastValues.set(key, sig);
        }
      } else {
        const rawVal = s[key] !== undefined ? s[key] : ctrl.spec.default;
        const numVal = Number.isFinite(rawVal) ? rawVal : ctrl.spec.default;
        const prevVal = lastValues.get(key);
        if (refresh || numVal !== prevVal) {
          ctrl.readout.textContent = ctrl.format(numVal, lang);
          if (HIGHLIGHT_ZERO_KEYS.has(key)) {
            ctrl.readout.classList.toggle('is-nonzero', numVal > 0.005);
          }
          if (Math.abs(Number(ctrl.input.value) - numVal) > 1e-6) {
            ctrl.input.value = String(numVal);
          }
          lastValues.set(key, numVal);
        }
      }

      if (key === 'lensPowerD' || key === 'frameShape' || key === 'frameColor') {
        setDisabled(ctrl, lensDisabled);
      } else if (key === 'myopiaD' || key === 'presbyopiaD') {
        setDisabled(ctrl, eyeAphakic);
      } else if (key === 'nearAddD') {
        setDisabled(ctrl, addDisabled);
      } else if (key === 'lensCylD') {
        setDisabled(ctrl, cylDisabled);
      } else if (key === 'lensAxisDeg') {
        setDisabled(ctrl, lensAxisDisabled);
      } else if (key === 'astigmatismAxisDeg') {
        setDisabled(ctrl, astigDisabled);
      } else if (key === 'cvdSeverity') {
        setDisabled(ctrl, cvdDisabled);
      }
    }

    const tod = state.timeOfDay || 'sunny';
    if (refresh || tod !== lastTimeOfDay) {
      lastTimeOfDay = tod;
      todSelect.setValue(tod);
    }

    const lightsOn = state.lightsOn !== false;
    if (refresh || lightsOn !== lastLightsOn) {
      lastLightsOn = lightsOn;
      lightsBtn.textContent = lightsOn ? t(lang, 'settings.on') : t(lang, 'settings.off');
      lightsBtn.classList.toggle('is-active', lightsOn);
      lightsBtn.setAttribute('aria-pressed', lightsOn ? 'true' : 'false');
    }

    const glareOn = state.glareLightOn !== false;
    if (refresh || glareOn !== lastGlareLightOn) {
      lastGlareLightOn = glareOn;
      glareBtn.textContent = glareOn ? t(lang, 'settings.on') : t(lang, 'settings.off');
      glareBtn.classList.toggle('is-active', glareOn);
      glareBtn.setAttribute('aria-pressed', glareOn ? 'true' : 'false');
    }
  }

  function dispose() {
    closePicker(false);
    for (const { target, type, handler } of listeners) {
      target.removeEventListener(type, handler);
    }
    listeners.length = 0;
    pickerBackdrop.remove();
    pickerSheet.remove();
    backdrop.remove();
    drawer.remove();
  }

  sync(initialState, true);
  return { sync, dispose };
}
