import * as THREE from 'three';
import {
  canUseUnilateralEyeMode,
  formatSnellenAcuity,
  getPersonaById,
  getPrimarySeverityControl,
  getSceneById,
  getUnilateralEyeMode,
  resolveIolGlassesOptics,
} from './personas.js';
import { LANGUAGES, normalizeLanguage, t } from './i18n.js';

const PANEL_W_M = 0.66;
const PANEL_H_M = 0.54;
const TEX_W = 1024;
const TEX_H = 840;

// Normalized [0..1] canvas coordinates (x: left->right, y: top->bottom) shared by renderer & UV hit-test
export const VR_PANEL_BUTTONS = Object.freeze([
  Object.freeze({ id: 'preset_prev', x: 0.24, y: 0.125, w: 0.11, h: 0.092 }),
  Object.freeze({ id: 'preset_next', x: 0.84, y: 0.125, w: 0.11, h: 0.092 }),
  Object.freeze({ id: 'sev_down', x: 0.24, y: 0.238, w: 0.11, h: 0.092 }),
  Object.freeze({ id: 'sev_up', x: 0.84, y: 0.238, w: 0.11, h: 0.092 }),
  Object.freeze({ id: 'scene_prev', x: 0.24, y: 0.351, w: 0.11, h: 0.092 }),
  Object.freeze({ id: 'scene_next', x: 0.84, y: 0.351, w: 0.11, h: 0.092 }),
  Object.freeze({ id: 'eyes_both', x: 0.24, y: 0.464, w: 0.22, h: 0.092 }),
  Object.freeze({ id: 'eyes_od', x: 0.48, y: 0.464, w: 0.22, h: 0.092 }),
  Object.freeze({ id: 'eyes_os', x: 0.72, y: 0.464, w: 0.23, h: 0.092 }),
  Object.freeze({ id: 'tod_foggy', x: 0.24, y: 0.577, w: 0.167, h: 0.092 }),
  Object.freeze({ id: 'tod_sunny', x: 0.421, y: 0.577, w: 0.167, h: 0.092 }),
  Object.freeze({ id: 'tod_dusk', x: 0.602, y: 0.577, w: 0.167, h: 0.092 }),
  Object.freeze({ id: 'tod_night', x: 0.783, y: 0.577, w: 0.167, h: 0.092 }),
  Object.freeze({ id: 'lights', x: 0.05, y: 0.692, w: 0.285, h: 0.092 }),
  Object.freeze({ id: 'glasses', x: 0.357, y: 0.692, w: 0.286, h: 0.092 }),
  Object.freeze({ id: 'compare', x: 0.665, y: 0.692, w: 0.285, h: 0.092 }),
  Object.freeze({ id: 'help', x: 0.05, y: 0.805, w: 0.285, h: 0.092 }),
  Object.freeze({ id: 'close', x: 0.357, y: 0.805, w: 0.286, h: 0.092 }),
  Object.freeze({ id: 'exit_vr', x: 0.665, y: 0.805, w: 0.285, h: 0.092 }),
]);

export const VR_HELP_BUTTONS = Object.freeze([
  Object.freeze({ id: 'help_back', x: 0.05, y: 0.805, w: 0.43, h: 0.092 }),
  Object.freeze({ id: 'close', x: 0.52, y: 0.805, w: 0.43, h: 0.092 }),
]);

// Top-right header language pills shared by both 'main' and 'help' views
export const VR_LANG_BUTTONS = Object.freeze(
  LANGUAGES.map((lang, idx) => {
    const w = 0.084;
    const gap = 0.012;
    const totalW = LANGUAGES.length * w + (LANGUAGES.length - 1) * gap;
    const x = 0.95 - totalW + idx * (w + gap);
    return Object.freeze({ id: `lang_${lang}`, lang, x, y: 0.030, w, h: 0.064 });
  })
);

const LEFT_HELP_KEYS = Object.freeze([
  'vr.help.lStick',
  'vr.help.lStickClick',
  'vr.help.lGrip',
  'vr.help.lTrig',
  'vr.help.xBtn',
  'vr.help.yBtn',
]);

const RIGHT_HELP_KEYS = Object.freeze([
  'vr.help.rStickX',
  'vr.help.rStickY',
  'vr.help.rStickClick',
  'vr.help.rGrip',
  'vr.help.rTrig',
  'vr.help.aBtn',
  'vr.help.bBtn',
]);

/**
 * Pure UV hit-test against VR quick-settings button rectangles (Three.js plane UV has v=1 at top).
 */
export function hitTestVrPanelUv(u, v, view = 'main') {
  if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
  const x = u;
  const y = 1.0 - v;
  for (let i = 0; i < VR_LANG_BUTTONS.length; i += 1) {
    const b = VR_LANG_BUTTONS[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      return b.id;
    }
  }
  const list = view === 'help' ? VR_HELP_BUTTONS : VR_PANEL_BUTTONS;
  for (let i = 0; i < list.length; i += 1) {
    const b = list[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      return b.id;
    }
  }
  return null;
}

function formatSeverityReadout(ctrl) {
  if (!ctrl) return '—';
  if (ctrl.kind === 'minusD') return `-${ctrl.value.toFixed(1)} D`;
  if (ctrl.kind === 'plusD') return `+${ctrl.value.toFixed(1)} D`;
  if (ctrl.kind === 'acuity') return formatSnellenAcuity(ctrl.value);
  return `${Math.round(ctrl.value * 100)}%`;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * Diegetic world-anchored 3D VR quick-settings panel rendered in a post-shader overlay pass
 * (unaffected by ocular pathologies, tone mapping, or nystagmus; signature-cached Canvas2D).
 */
export function createXrQuickPanel(callbacks = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const geo = new THREE.PlaneGeometry(PANEL_W_M, PANEL_H_M);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    toneMapped: false,
    side: THREE.FrontSide,
    depthTest: true,
    depthWrite: true,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'vuarbit-xr-quick-panel';
  mesh.visible = false;
  mesh.renderOrder = 15;

  let open = false;
  let view = 'main';
  let hoveredId = null;
  let lastSig = null;

  const forward = new THREE.Vector3();
  const spawnPos = new THREE.Vector3();

  function getDisabledMap(state) {
    const sceneId = state.sceneId || 'classroom';
    const fixedTod = Boolean(getSceneById(sceneId)?.fixedTimeOfDay);
    const noLights = sceneId === 'car_passenger';
    const noLens = (state.settings?.lensProfile || 'none') === 'none';
    const noUnilateral = !canUseUnilateralEyeMode(state.settings);
    const sevCtrl = getPrimarySeverityControl(state.settings);
    const noSev = !sevCtrl;
    const loading = Boolean(state.sceneLoading);
    return {
      sev_down: noSev || (sevCtrl.kind === 'acuity' ? sevCtrl.value >= sevCtrl.max - 1e-4 : sevCtrl.value <= sevCtrl.min + 1e-4),
      sev_up: noSev || (sevCtrl.kind === 'acuity' ? sevCtrl.value <= sevCtrl.min + 1e-4 : sevCtrl.value >= sevCtrl.max - 1e-4),
      scene_prev: loading,
      scene_next: loading,
      eyes_both: noUnilateral,
      eyes_od: noUnilateral,
      eyes_os: noUnilateral,
      tod_sunny: fixedTod,
      tod_foggy: fixedTod,
      tod_dusk: fixedTod,
      tod_night: fixedTod,
      lights: noLights,
      glasses: noLens,
    };
  }

  function drawButton(b, label, { disabled = false, active = false, hovered = false, danger = false } = {}) {
    const x = b.x * TEX_W;
    const y = b.y * TEX_H;
    const w = b.w * TEX_W;
    const h = b.h * TEX_H;

    drawRoundedRect(ctx, x, y, w, h, 14);
    if (disabled) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    } else if (danger) {
      ctx.fillStyle = hovered ? 'rgba(220, 76, 76, 0.58)' : 'rgba(195, 58, 58, 0.34)';
    } else if (active) {
      ctx.fillStyle = hovered ? 'rgba(98, 174, 255, 0.56)' : 'rgba(88, 166, 255, 0.38)';
    } else {
      ctx.fillStyle = hovered ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.10)';
    }
    ctx.fill();

    ctx.lineWidth = hovered ? 4 : 2;
    ctx.strokeStyle = disabled
      ? 'rgba(255, 255, 255, 0.08)'
      : hovered
        ? '#b8dcff'
        : danger
          ? 'rgba(240, 120, 120, 0.60)'
          : active
            ? 'rgba(130, 194, 255, 0.85)'
            : 'rgba(255, 255, 255, 0.24)';
    ctx.stroke();

    ctx.fillStyle = disabled ? 'rgba(210, 222, 238, 0.35)' : '#f5f9ff';
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w * 0.5, y + h * 0.52, w - 18);
  }

  function drawBackdrop(titleText, lang) {
    ctx.clearRect(0, 0, TEX_W, TEX_H);
    drawRoundedRect(ctx, 8, 8, TEX_W - 16, TEX_H - 16, 28);
    ctx.fillStyle = 'rgba(13, 19, 28, 0.96)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(125, 184, 255, 0.56)';
    ctx.stroke();

    ctx.fillStyle = '#eef5ff';
    ctx.font = '700 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleText, 52, 54, 610);

    for (let i = 0; i < VR_LANG_BUTTONS.length; i += 1) {
      const b = VR_LANG_BUTTONS[i];
      drawButton(b, b.lang.toUpperCase(), {
        active: lang === b.lang,
        hovered: hoveredId === b.id,
      });
    }
  }

  function drawFooterHint(lang) {
    ctx.fillStyle = '#f5d38c';
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t(lang, 'vr.panel.hint'), TEX_W * 0.5, 0.946 * TEX_H, TEX_W - 80);
  }

  function redrawHelp(lang) {
    drawBackdrop(t(lang, 'vr.help.title'), lang);

    // Prominent gold callout banner for the Menu chord (central to switching presets/scenes in VR)
    drawRoundedRect(ctx, 52, 90, TEX_W - 104, 64, 16);
    ctx.fillStyle = 'rgba(245, 211, 140, 0.16)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(245, 211, 140, 0.78)';
    ctx.stroke();
    ctx.fillStyle = '#ffe4a3';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t(lang, 'vr.help.lChord'), TEX_W * 0.5, 123, TEX_W - 140);

    const colW = 442;
    const colY = 170;
    const colH = 484;
    const cols = [
      { x: 52, title: t(lang, 'vr.help.left'), keys: LEFT_HELP_KEYS },
      { x: 530, title: t(lang, 'vr.help.right'), keys: RIGHT_HELP_KEYS },
    ];
    for (let c = 0; c < cols.length; c += 1) {
      const col = cols[c];
      drawRoundedRect(ctx, col.x, colY, colW, colH, 18);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.stroke();

      ctx.fillStyle = '#8ec4ff';
      ctx.font = '700 25px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(col.title, col.x + 24, colY + 34, colW - 48);

      ctx.fillStyle = '#edf4fc';
      ctx.font = '500 22px system-ui, -apple-system, sans-serif';
      for (let r = 0; r < col.keys.length; r += 1) {
        ctx.fillText(t(lang, col.keys[r]), col.x + 24, colY + 86 + r * 58, colW - 44);
      }
    }

    drawButton(VR_HELP_BUTTONS[0], t(lang, 'settings.title'), {
      active: true,
      hovered: hoveredId === 'help_back',
    });
    drawButton(VR_HELP_BUTTONS[1], t(lang, 'vr.panel.close'), {
      hovered: hoveredId === 'close',
    });

    drawFooterHint(lang);

    tex.needsUpdate = true;
  }

  function redrawMain(state, lang) {
    const sceneId = state.sceneId || 'classroom';
    const personaId = state.personaId || 'vuarbit_frut';
    const tod = state.timeOfDay || 'sunny';
    const lightsOn = state.lightsOn !== false;
    const s = state.settings || {};
    const eyeMode = getUnilateralEyeMode(s);
    const sevCtrl = getPrimarySeverityControl(s);
    const glassesOn = Boolean(state.glassesOn) && s.lensProfile !== 'none';
    const compareOn = Boolean(state.compareNormal);
    const disabled = getDisabledMap(state);

    drawBackdrop(t(lang, 'vr.panel.title'), lang);

    // Row labels
    ctx.fillStyle = '#a4bbd6';
    ctx.font = '600 25px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(t(lang, 'vr.panel.preset'), 52, 0.171 * TEX_H);
    ctx.fillText(t(lang, 'vr.panel.severity'), 52, 0.284 * TEX_H);
    ctx.fillText(t(lang, 'vr.panel.scene'), 52, 0.397 * TEX_H);
    ctx.fillText(t(lang, 'vr.panel.eyes'), 52, 0.510 * TEX_H);
    ctx.fillText(t(lang, 'vr.panel.tod'), 52, 0.623 * TEX_H);

    const presetName =
      personaId === 'custom'
        ? t(lang, 'settings.custom')
        : getPersonaById(personaId)
          ? t(lang, `persona.${personaId}.short`)
          : personaId;
    const sceneName = getSceneById(sceneId) ? t(lang, `scene.${sceneId}.short`) : sceneId;
    const sevText = formatSeverityReadout(sevCtrl);

    const drawValueBox = (yNorm, label, dimmed = false) => {
      const bx = 0.365 * TEX_W;
      const by = yNorm * TEX_H;
      const bw = 0.46 * TEX_W;
      const bh = 0.092 * TEX_H;
      drawRoundedRect(ctx, bx, by, bw, bh, 14);
      ctx.fillStyle = dimmed ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 255, 255, 0.07)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = dimmed ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.16)';
      ctx.stroke();
      ctx.fillStyle = dimmed ? 'rgba(210, 222, 238, 0.38)' : '#f5f9ff';
      ctx.font = '600 26px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + bw * 0.5, by + bh * 0.52, bw - 20);
    };
    drawValueBox(0.125, presetName);
    drawValueBox(0.238, sevText, !sevCtrl);
    drawValueBox(0.351, sceneName);

    let glassesText = `${t(lang, 'vr.panel.glasses')}: ${glassesOn ? t(lang, 'settings.on') : t(lang, 'settings.off')}`;
    if (s.lensProfile === 'none') {
      glassesText = `${t(lang, 'vr.panel.glasses')}: —`;
    } else if (s.lensProfile === 'pseudophakic_iol') {
      const iol = resolveIolGlassesOptics(s, state.glassesSlot, state.glassesOn);
      glassesText = iol.glassesOn
        ? t(lang, `hud.glasses.slot.${iol.slot}`)
        : `${t(lang, 'vr.panel.glasses')}: ${t(lang, 'settings.off')}`;
    }

    const labels = {
      preset_prev: '◀',
      preset_next: '▶',
      sev_down: '−',
      sev_up: '+',
      scene_prev: '◀',
      scene_next: '▶',
      eyes_both: t(lang, 'vr.panel.eyesBoth'),
      eyes_od: t(lang, 'vr.panel.eyesOD'),
      eyes_os: t(lang, 'vr.panel.eyesOS'),
      tod_sunny: t(lang, 'opt.tod.sunny'),
      tod_foggy: t(lang, 'opt.tod.foggy'),
      tod_dusk: t(lang, 'opt.tod.dusk'),
      tod_night: t(lang, 'opt.tod.night'),
      lights: `${t(lang, 'vr.panel.lights')}: ${lightsOn ? t(lang, 'settings.on') : t(lang, 'settings.off')}`,
      glasses: glassesText,
      compare: `${t(lang, 'vr.panel.compare')}: ${compareOn ? t(lang, 'settings.on') : t(lang, 'settings.off')}`,
      help: t(lang, 'vr.panel.controls'),
      close: t(lang, 'vr.panel.close'),
      exit_vr: t(lang, 'vr.panel.exit'),
    };
    const activeMap = {
      eyes_both: eyeMode === 'both' && !disabled.eyes_both,
      eyes_od: eyeMode === 'OD' && !disabled.eyes_od,
      eyes_os: eyeMode === 'OS' && !disabled.eyes_os,
      tod_sunny: tod === 'sunny' && !disabled.tod_sunny,
      tod_foggy: tod === 'foggy' && !disabled.tod_foggy,
      tod_dusk: tod === 'dusk' && !disabled.tod_dusk,
      tod_night: tod === 'night' && !disabled.tod_night,
      lights: lightsOn && !disabled.lights,
      glasses: glassesOn && !disabled.glasses,
      compare: compareOn,
    };

    for (let i = 0; i < VR_PANEL_BUTTONS.length; i += 1) {
      const b = VR_PANEL_BUTTONS[i];
      const isDis = Boolean(disabled[b.id]);
      drawButton(b, labels[b.id] || b.id, {
        disabled: isDis,
        active: Boolean(activeMap[b.id]),
        hovered: hoveredId === b.id && !isDis,
        danger: b.id === 'exit_vr',
      });
    }

    drawFooterHint(lang);

    tex.needsUpdate = true;
  }

  function redraw(state) {
    if (!ctx) return;
    const lang = normalizeLanguage(state.language);
    if (view === 'help') {
      redrawHelp(lang);
    } else {
      redrawMain(state, lang);
    }
  }

  function placeInFrontOf(headCamera) {
    if (!headCamera) return;
    headCamera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-5) {
      forward.set(0, 0, -1);
    } else {
      forward.normalize();
    }
    spawnPos.copy(headCamera.position).addScaledVector(forward, 0.88);
    spawnPos.y = Math.max(0.65, headCamera.position.y - 0.05);
    mesh.position.copy(spawnPos);
    mesh.lookAt(headCamera.position.x, headCamera.position.y - 0.03, headCamera.position.z);
    mesh.updateMatrixWorld(true);
  }

  function openPanel(headCamera, state, initialView = 'main') {
    open = true;
    view = initialView === 'help' ? 'help' : 'main';
    hoveredId = null;
    mesh.visible = true;
    placeInFrontOf(headCamera);
    lastSig = null;
    if (state) sync(state);
  }

  function closePanel() {
    open = false;
    view = 'main';
    hoveredId = null;
    mesh.visible = false;
  }

  function setHoverUv(uv) {
    hoveredId = uv ? hitTestVrPanelUv(uv.x, uv.y, view) : null;
    return hoveredId;
  }

  function triggerHovered(state) {
    if (!open || !hoveredId) return false;
    if (hoveredId.startsWith('lang_')) {
      const nextLang = normalizeLanguage(hoveredId.slice(5));
      if (callbacks.onLanguageChange) {
        callbacks.onLanguageChange(nextLang);
      } else if (state) {
        state.language = nextLang;
      }
      lastSig = null;
      return true;
    }
    if (view === 'help') {
      if (hoveredId === 'help_back') {
        view = 'main';
        hoveredId = null;
        lastSig = null;
        return true;
      }
      if (hoveredId === 'close') {
        closePanel();
        return true;
      }
      return false;
    }

    const disabled = getDisabledMap(state);
    if (disabled[hoveredId]) return false;

    if (hoveredId === 'preset_prev') callbacks.onCyclePersona?.(-1);
    else if (hoveredId === 'preset_next') callbacks.onCyclePersona?.(1);
    else if (hoveredId === 'sev_down') callbacks.onStepSeverity?.(-1);
    else if (hoveredId === 'sev_up') callbacks.onStepSeverity?.(1);
    else if (hoveredId === 'scene_prev') callbacks.onCycleScene?.(-1);
    else if (hoveredId === 'scene_next') callbacks.onCycleScene?.(1);
    else if (hoveredId === 'eyes_both') callbacks.onEyeMode?.('both');
    else if (hoveredId === 'eyes_od') callbacks.onEyeMode?.('OD');
    else if (hoveredId === 'eyes_os') callbacks.onEyeMode?.('OS');
    else if (hoveredId === 'tod_sunny') callbacks.onTimeOfDay?.('sunny');
    else if (hoveredId === 'tod_foggy') callbacks.onTimeOfDay?.('foggy');
    else if (hoveredId === 'tod_dusk') callbacks.onTimeOfDay?.('dusk');
    else if (hoveredId === 'tod_night') callbacks.onTimeOfDay?.('night');
    else if (hoveredId === 'lights') callbacks.onLightsToggle?.();
    else if (hoveredId === 'glasses') callbacks.onGlassesToggle?.();
    else if (hoveredId === 'compare') callbacks.onCompareToggle?.();
    else if (hoveredId === 'help') {
      view = 'help';
      hoveredId = null;
    } else if (hoveredId === 'close') closePanel();
    else if (hoveredId === 'exit_vr') callbacks.onExitVr?.();
    else return false;

    lastSig = null;
    return true;
  }

  function sync(state) {
    if (!open || !state) return;
    const s = state.settings || {};
    const canUni = canUseUnilateralEyeMode(s);
    const eyeMode = getUnilateralEyeMode(s);
    const sevCtrl = getPrimarySeverityControl(s);
    const sevSig = sevCtrl ? `${sevCtrl.key}:${sevCtrl.value.toFixed(2)}` : 'none';
    const sig = `${view}|${state.language}|${state.personaId}|${sevSig}|${state.sceneId}|${Boolean(state.sceneLoading)}|${canUni}|${eyeMode}|${state.timeOfDay}|${state.lightsOn !== false}|${Boolean(state.glassesOn)}|${state.glassesSlot}|${s.lensProfile}|${Boolean(state.compareNormal)}|${hoveredId || ''}`;
    if (sig === lastSig) return;
    lastSig = sig;
    redraw(state);
  }

  function dispose() {
    closePanel();
    geo.dispose();
    mat.dispose();
    tex.dispose();
  }

  return {
    mesh,
    isOpen: () => open,
    open: openPanel,
    close: closePanel,
    placeInFrontOf,
    setHoverUv,
    triggerHovered,
    sync,
    dispose,
  };
}
