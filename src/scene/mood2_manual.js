import * as THREE from 'three';
import { t } from '../i18n.js';
import {
  COMIC_STATE_BACK,
  COMIC_STATE_FRONT,
  COMIC_STATE_SPREAD_1,
  COMIC_STATE_SPREAD_2,
  getComicFlipDirection,
  isComicOpen,
  stepComicPage,
} from './comic_data.js';

// Authentic 1994 PC big-box saddle-stitched manual dimensions (13.5 x 18 cm)
export const MANUAL_PAGE_WIDTH_M = 0.135;
export const MANUAL_PAGE_HEIGHT_M = 0.18;
export const MANUAL_THICKNESS_M = 0.006;

const TEX_W = 640;
const TEX_H = 854;

function wrapLines(ctx, text, maxWidth) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let line = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${line} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      lines.push(line);
      line = words[i];
    }
  }
  lines.push(line);
  return lines;
}

function drawWrappedBlock(ctx, text, x, y, maxWidth, lineHeight) {
  const lines = wrapLines(ctx, text, maxWidth);
  for (let i = 0; i < lines.length; i += 1) {
    ctx.fillText(lines[i], x, y + i * lineHeight);
  }
  return y + lines.length * lineHeight;
}

function createSurface() {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { canvas, ctx, tex };
}

function paintPaperBase(ctx, w, h, pageNum) {
  ctx.fillStyle = '#f1ead9';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#c5baa4';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Running header & footer
  ctx.fillStyle = '#184b58';
  ctx.fillRect(36, 36, w - 72, 28);
  ctx.fillStyle = '#e8fbf8';
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MOOD II: HAZE ON EARTH  ·  v1.666', w * 0.5, 50);

  ctx.fillStyle = '#5c564a';
  ctx.font = 'bold 16px "Courier New", monospace';
  ctx.fillText(`— ${pageNum} —`, w * 0.5, h - 40);
}

function paintFrontCover(ctx, w, h, lang) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, '#103b48');
  g.addColorStop(0.56, '#1a5966');
  g.addColorStop(1.0, '#091820');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Fog horizon silhouette & glowing campanile spire
  ctx.fillStyle = 'rgba(130, 232, 214, 0.20)';
  ctx.fillRect(0, h * 0.48, w, h * 0.16);
  ctx.fillStyle = '#0a141c';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.66);
  ctx.lineTo(w * 0.18, h * 0.58);
  ctx.lineTo(w * 0.34, h * 0.64);
  ctx.lineTo(w * 0.47, h * 0.60);
  ctx.lineTo(w * 0.50, h * 0.34);
  ctx.lineTo(w * 0.53, h * 0.60);
  ctx.lineTo(w * 0.72, h * 0.56);
  ctx.lineTo(w, h * 0.64);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Inner metallic border
  ctx.strokeStyle = '#7bf2dc';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e9fff9';
  ctx.font = '900 84px Georgia, serif';
  ctx.fillText('MOOD II', w * 0.5, 138);
  ctx.fillStyle = '#7bf2dc';
  ctx.font = 'bold 30px "Courier New", monospace';
  ctx.fillText('HAZE ON EARTH', w * 0.5, 206);

  // Subtitle ribbon
  ctx.fillStyle = '#b42b22';
  ctx.fillRect(72, h * 0.70, w - 144, 48);
  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 2;
  ctx.strokeRect(72, h * 0.70, w - 144, 48);
  ctx.fillStyle = '#f8f2e4';
  ctx.font = 'bold 21px "DejaVu Sans", Arial, sans-serif';
  ctx.fillText(t(lang, 'manual.cover.sub'), w * 0.5, h * 0.70 + 25);

  ctx.fillStyle = '#c8e4df';
  ctx.font = 'bold 18px "Courier New", monospace';
  ctx.fillText(t(lang, 'manual.cover.badge'), w * 0.5, h * 0.85);
  ctx.fillStyle = '#8cb6b0';
  ctx.font = '15px "Courier New", monospace';
  ctx.fillText('FRIÛL SOFTWARE WORKS · 1994', w * 0.5, h * 0.91);
}

function paintPage1(ctx, w, h, lang) {
  paintPaperBase(ctx, w, h, 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#133a45';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText(t(lang, 'manual.p1.title'), 48, 92);

  ctx.fillStyle = '#1e2226';
  ctx.font = '21px Georgia, serif';
  let y = drawWrappedBlock(ctx, t(lang, 'manual.p1.body1'), 48, 146, w - 96, 30);
  y = drawWrappedBlock(ctx, t(lang, 'manual.p1.body2'), 48, y + 20, w - 96, 30);

  // Decorative miniature corridor blueprint sketch
  const bx = 54;
  const by = Math.max(y + 24, 430);
  const bw = w - 108;
  const bh = 156;
  ctx.fillStyle = '#e3dac4';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = '#334c54';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.beginPath();
  ctx.moveTo(bx + 26, by + 26);
  ctx.lineTo(bx + bw * 0.45, by + 26);
  ctx.lineTo(bx + bw * 0.45, by + 76);
  ctx.lineTo(bx + bw - 26, by + 76);
  ctx.stroke();
  ctx.strokeRect(bx + bw * 0.48, by + 22, 120, 44);
  ctx.fillStyle = '#184b58';
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText('MAP E1M1 — HILLTOP KEEP', bx + 20, by + bh - 26);

  // Fine-print system requirements box
  const ry = by + bh + 32;
  ctx.fillStyle = '#163d48';
  ctx.font = 'bold 18px "Courier New", monospace';
  ctx.fillText(t(lang, 'manual.p1.reqTitle'), 48, ry);
  ctx.fillStyle = '#2d3138';
  ctx.font = '15px "Courier New", monospace';
  drawWrappedBlock(ctx, t(lang, 'manual.p1.reqBody'), 48, ry + 28, w - 96, 22);
}

function paintPage2(ctx, w, h, lang) {
  paintPaperBase(ctx, w, h, 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#133a45';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText(t(lang, 'manual.p2.title'), 48, 92);

  const keys = [
    t(lang, 'manual.p2.k1'),
    t(lang, 'manual.p2.k2'),
    t(lang, 'manual.p2.k3'),
    t(lang, 'manual.p2.k4'),
    t(lang, 'manual.p2.k5'),
    t(lang, 'manual.p2.k6'),
    t(lang, 'manual.p2.k7'),
  ];
  let y = 148;
  for (let i = 0; i < keys.length; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#e6decb' : '#f1ead9';
    ctx.fillRect(46, y - 6, w - 92, 48);
    ctx.strokeStyle = '#c9beaa';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(46, y - 6, w - 92, 48);
    ctx.fillStyle = '#181d22';
    ctx.font = 'bold 20px "Courier New", monospace';
    ctx.fillText(keys[i], 60, y + 8);
    y += 58;
  }

  // Lower fine-print gameplay tip
  ctx.fillStyle = '#184b58';
  ctx.fillRect(48, y + 20, w - 96, 4);
  ctx.fillStyle = '#2c2f36';
  ctx.font = 'italic 17px Georgia, serif';
  drawWrappedBlock(ctx, t(lang, 'manual.p2.tip'), 48, y + 40, w - 96, 26);
}

function paintPage3(ctx, w, h, lang) {
  paintPaperBase(ctx, w, h, 3);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#133a45';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText(t(lang, 'manual.p3.title'), 48, 92);

  const entries = [
    { txt: t(lang, 'manual.p3.e1'), badge: 'HP 60', icon: 'agana' },
    { txt: t(lang, 'manual.p3.e2'), badge: 'HP 35', icon: 'sbilf' },
    { txt: t(lang, 'manual.p3.e3'), badge: 'DMG 18', icon: 'wand' },
    { txt: t(lang, 'manual.p3.e4'), badge: 'AREA 6s', icon: 'prism' },
  ];
  let y = 152;
  for (const e of entries) {
    // 1994 B&W ink vignette box
    ctx.fillStyle = '#1a242c';
    ctx.fillRect(48, y, 78, 78);
    ctx.strokeStyle = '#334c54';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, y, 78, 78);
    ctx.fillStyle = '#7bf2dc';
    if (e.icon === 'agana') {
      ctx.beginPath();
      ctx.arc(87, y + 34, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(73, y + 50, 28, 18);
    } else if (e.icon === 'sbilf') {
      ctx.beginPath();
      ctx.moveTo(87, y + 14);
      ctx.lineTo(106, y + 40);
      ctx.lineTo(68, y + 40);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(76, y + 42, 22, 24);
    } else if (e.icon === 'wand') {
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#e7d5a8';
      ctx.beginPath();
      ctx.moveTo(62, y + 64);
      ctx.lineTo(112, y + 16);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(87, y + 14);
      ctx.lineTo(112, y + 62);
      ctx.lineTo(62, y + 62);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#9c221d';
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.fillText(e.badge, 144, y + 2);
    ctx.fillStyle = '#1e2226';
    ctx.font = '18px Georgia, serif';
    drawWrappedBlock(ctx, e.txt, 144, y + 24, w - 192, 25);
    y += 146;
  }
}

function paintPage4(ctx, w, h, lang) {
  paintPaperBase(ctx, w, h, 4);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#133a45';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText(t(lang, 'manual.p4.title'), 48, 92);

  ctx.fillStyle = '#1c2026';
  ctx.font = '18px "Courier New", monospace';
  let y = drawWrappedBlock(ctx, `1) ${t(lang, 'manual.p4.step1')}`, 48, 152, w - 96, 28);
  y = drawWrappedBlock(ctx, `2) ${t(lang, 'manual.p4.step2')}`, 48, y + 24, w - 96, 28);
  y = drawWrappedBlock(ctx, `3) ${t(lang, 'manual.p4.step3')}`, 48, y + 24, w - 96, 28);

  // Tiny authentic DOS CONFIG.SYS snippet (fine-print acuity test)
  const cy = y + 36;
  ctx.fillStyle = '#101418';
  ctx.fillRect(48, cy, w - 96, 152);
  ctx.fillStyle = '#8ef0c8';
  ctx.font = '15px "Courier New", monospace';
  ctx.fillText('DEVICE=C:\\DOS\\HIMEM.SYS', 66, cy + 22);
  ctx.fillText('DOS=HIGH,UMB', 66, cy + 48);
  ctx.fillText('FILES=40', 66, cy + 74);
  ctx.fillText('BUFFERS=20', 66, cy + 100);
  ctx.fillText('SET BLASTER=A220 I5 D1 T4', 66, cy + 126);
}

function paintBackCover(ctx, w, h, lang) {
  ctx.fillStyle = '#0f2f3b';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#7bf2dc';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#e8fbf8';
  ctx.font = 'bold 26px "Courier New", monospace';
  ctx.fillText(t(lang, 'manual.back.title'), w * 0.5, 110);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#c8e4df';
  ctx.font = '18px Georgia, serif';
  drawWrappedBlock(ctx, t(lang, 'manual.back.body'), 72, 180, w - 144, 28);

  // Retro barcode box at lower right
  const bx = w - 230;
  const by = h - 165;
  ctx.fillStyle = '#f5f0e2';
  ctx.fillRect(bx, by, 172, 92);
  ctx.fillStyle = '#111214';
  for (let i = 0; i < 34; i += 1) {
    const bw = (i * 7 + 3) % 4 === 0 ? 4 : 2;
    ctx.fillRect(bx + 14 + i * 4.2, by + 12, bw, 56);
  }
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillText('8 019940 016664', bx + 86, by + 74);
}

/**
 * Create flippable 1994 "MOOD II: Haze on Earth" saddle-stitched manual for the Computer bookshelf.
 * Reuses comic_data.js 4-state page machine (Cover -> Spread 1 -> Spread 2 -> Back Cover).
 */
export function createMood2Manual({ restPosition, restQuaternion, initialLang = 'en' }) {
  const coverSurf = createSurface();
  const backSurf = createSurface();
  const pageSurfs = [createSurface(), createSurface(), createSurface(), createSurface()];

  let activeLang = initialLang;
  let pageState = COMIC_STATE_FRONT;
  let flipAnim = null;

  function paintAll(lang) {
    paintFrontCover(coverSurf.ctx, TEX_W, TEX_H, lang);
    coverSurf.tex.needsUpdate = true;
    paintPage1(pageSurfs[0].ctx, TEX_W, TEX_H, lang);
    pageSurfs[0].tex.needsUpdate = true;
    paintPage2(pageSurfs[1].ctx, TEX_W, TEX_H, lang);
    pageSurfs[1].tex.needsUpdate = true;
    paintPage3(pageSurfs[2].ctx, TEX_W, TEX_H, lang);
    pageSurfs[2].tex.needsUpdate = true;
    paintPage4(pageSurfs[3].ctx, TEX_W, TEX_H, lang);
    pageSurfs[3].tex.needsUpdate = true;
    paintBackCover(backSurf.ctx, TEX_W, TEX_H, lang);
    backSurf.tex.needsUpdate = true;
  }
  paintAll(activeLang);

  const root = new THREE.Group();
  root.position.copy(restPosition);
  root.quaternion.copy(restQuaternion);

  const edgeMat = new THREE.MeshStandardMaterial({ color: '#dcd2be', roughness: 0.92 });
  const spineMat = new THREE.MeshStandardMaterial({ color: '#103b48', roughness: 0.60 });
  const coverFrontMat = new THREE.MeshStandardMaterial({ map: coverSurf.tex, roughness: 0.42 });
  const coverBackMat = new THREE.MeshStandardMaterial({ map: backSurf.tex, roughness: 0.48 });

  // Closed booklet (+Y front cover, -Y upright back cover, -X spine)
  const closedGroup = new THREE.Group();
  const closedBlock = new THREE.Mesh(
    new THREE.BoxGeometry(MANUAL_PAGE_WIDTH_M, MANUAL_THICKNESS_M, MANUAL_PAGE_HEIGHT_M),
    [edgeMat, spineMat, edgeMat, edgeMat, edgeMat, edgeMat]
  );
  closedBlock.castShadow = true;
  closedBlock.receiveShadow = true;
  const frontCoverGeo = new THREE.PlaneGeometry(MANUAL_PAGE_WIDTH_M, MANUAL_PAGE_HEIGHT_M);
  frontCoverGeo.rotateX(-Math.PI * 0.5);
  const frontCoverMesh = new THREE.Mesh(frontCoverGeo, coverFrontMat);
  frontCoverMesh.position.y = MANUAL_THICKNESS_M * 0.5 + 0.00025;
  const backCoverGeo = new THREE.PlaneGeometry(MANUAL_PAGE_WIDTH_M, MANUAL_PAGE_HEIGHT_M);
  backCoverGeo.rotateX(-Math.PI * 0.5);
  backCoverGeo.rotateZ(Math.PI);
  const backCoverMesh = new THREE.Mesh(backCoverGeo, coverBackMat);
  backCoverMesh.position.y = -MANUAL_THICKNESS_M * 0.5 - 0.00025;
  closedGroup.add(closedBlock, frontCoverMesh, backCoverMesh);

  // Open two-page spread with gentle spine V-angle & animated turning leaf
  const openGroup = new THREE.Group();
  openGroup.visible = false;
  const openAngleRad = 0.09;
  const halfThick = MANUAL_THICKNESS_M * 0.5;
  const leafGeo = new THREE.BoxGeometry(MANUAL_PAGE_WIDTH_M, halfThick, MANUAL_PAGE_HEIGHT_M);
  const leftPageMat = new THREE.MeshStandardMaterial({ map: pageSurfs[0].tex, roughness: 0.90 });
  const rightPageMat = new THREE.MeshStandardMaterial({ map: pageSurfs[1].tex, roughness: 0.90 });

  const leftLeaf = new THREE.Group();
  leftLeaf.rotation.z = -openAngleRad;
  const leftMesh = new THREE.Mesh(leafGeo, [spineMat, edgeMat, leftPageMat, spineMat, edgeMat, edgeMat]);
  leftMesh.position.set(-MANUAL_PAGE_WIDTH_M * 0.5, 0, 0);
  leftMesh.userData.manualFlipSide = 'left';
  leftLeaf.add(leftMesh);

  const rightLeaf = new THREE.Group();
  rightLeaf.rotation.z = openAngleRad;
  const rightMesh = new THREE.Mesh(leafGeo, [edgeMat, spineMat, rightPageMat, spineMat, edgeMat, edgeMat]);
  rightMesh.position.set(MANUAL_PAGE_WIDTH_M * 0.5, 0, 0);
  rightMesh.userData.manualFlipSide = 'right';
  rightLeaf.add(rightMesh);

  const flipFrontMat = new THREE.MeshStandardMaterial({ map: coverSurf.tex, roughness: 0.45 });
  const flipBackMat = new THREE.MeshStandardMaterial({ map: pageSurfs[0].tex, roughness: 0.90 });
  const flipLeafPivot = new THREE.Group();
  flipLeafPivot.visible = false;
  const flipFrontGeo = new THREE.PlaneGeometry(MANUAL_PAGE_WIDTH_M, MANUAL_PAGE_HEIGHT_M);
  flipFrontGeo.rotateX(-Math.PI * 0.5);
  flipFrontGeo.translate(MANUAL_PAGE_WIDTH_M * 0.5, 0.0004, 0);
  const flipBackGeo = new THREE.PlaneGeometry(MANUAL_PAGE_WIDTH_M, MANUAL_PAGE_HEIGHT_M);
  flipBackGeo.rotateX(-Math.PI * 0.5);
  flipBackGeo.rotateZ(Math.PI);
  flipBackGeo.translate(MANUAL_PAGE_WIDTH_M * 0.5, -0.0004, 0);
  flipLeafPivot.add(new THREE.Mesh(flipFrontGeo, flipFrontMat), new THREE.Mesh(flipBackGeo, flipBackMat));

  openGroup.add(leftLeaf, rightLeaf, flipLeafPivot);
  root.add(closedGroup, openGroup);

  function setMatTex(mat, tex, glossy = false) {
    mat.map = tex;
    mat.roughness = glossy ? 0.42 : 0.90;
    mat.needsUpdate = true;
  }

  function applyPageState(nextState) {
    pageState = nextState;
    flipAnim = null;
    flipLeafPivot.visible = false;
    openGroup.position.set(0, 0, 0);
    leftLeaf.visible = true;
    rightLeaf.visible = true;
    const open = isComicOpen(pageState);
    closedGroup.visible = !open;
    openGroup.visible = open;
    if (!open) {
      closedGroup.rotation.z = pageState === COMIC_STATE_BACK ? Math.PI : 0;
    } else if (pageState === COMIC_STATE_SPREAD_1) {
      setMatTex(leftPageMat, pageSurfs[0].tex, false);
      setMatTex(rightPageMat, pageSurfs[1].tex, false);
    } else if (pageState === COMIC_STATE_SPREAD_2) {
      setMatTex(leftPageMat, pageSurfs[2].tex, false);
      setMatTex(rightPageMat, pageSurfs[3].tex, false);
    }
  }

  function startFlipTransition(fromState, toState, duration = 0.28) {
    const forward = toState > fromState;
    const halfW = MANUAL_PAGE_WIDTH_M * 0.5;
    closedGroup.visible = false;
    openGroup.visible = true;
    flipLeafPivot.visible = true;

    let startX = 0;
    let endX = 0;
    const pairKey = `${Math.min(fromState, toState)}-${Math.max(fromState, toState)}`;
    if (pairKey === '0-1' || (fromState === COMIC_STATE_SPREAD_2 && toState === COMIC_STATE_FRONT)) {
      leftLeaf.visible = false;
      rightLeaf.visible = true;
      setMatTex(rightPageMat, fromState === COMIC_STATE_SPREAD_2 ? pageSurfs[3].tex : pageSurfs[1].tex, false);
      setMatTex(flipFrontMat, coverSurf.tex, true);
      setMatTex(flipBackMat, fromState === COMIC_STATE_SPREAD_2 ? pageSurfs[2].tex : pageSurfs[0].tex, false);
      startX = forward ? -halfW : 0;
      endX = forward ? 0 : -halfW;
    } else if (pairKey === '1-2') {
      leftLeaf.visible = true;
      rightLeaf.visible = true;
      setMatTex(leftPageMat, pageSurfs[0].tex, false);
      setMatTex(rightPageMat, pageSurfs[3].tex, false);
      setMatTex(flipFrontMat, pageSurfs[1].tex, false);
      setMatTex(flipBackMat, pageSurfs[2].tex, false);
    } else {
      leftLeaf.visible = true;
      rightLeaf.visible = false;
      setMatTex(leftPageMat, pageSurfs[2].tex, false);
      setMatTex(flipFrontMat, pageSurfs[3].tex, false);
      setMatTex(flipBackMat, backSurf.tex, true);
      startX = forward ? 0 : halfW;
      endX = forward ? halfW : 0;
    }

    const startAngle = forward ? openAngleRad : Math.PI - openAngleRad;
    const endAngle = forward ? Math.PI - openAngleRad : openAngleRad;
    pageState = toState;
    flipAnim = { t: 0, duration, toState, startAngle, endAngle, startX, endX };
    openGroup.position.x = startX;
    flipLeafPivot.rotation.z = startAngle;
    flipLeafPivot.position.y = halfThick * 0.5 + 0.0012;
  }

  const localHit = new THREE.Vector3();
  function resolveHitSide(hit) {
    if (!hit) return null;
    if (!flipAnim && hit.object?.userData?.manualFlipSide) {
      return hit.object.userData.manualFlipSide;
    }
    if (hit.point) {
      localHit.copy(hit.point);
      root.worldToLocal(localHit);
      return localHit.x >= 0 ? 'right' : 'left';
    }
    return null;
  }

  function getFlipSideForHit(hit) {
    if (!hit?.point) return null;
    localHit.copy(hit.point);
    root.worldToLocal(localHit);
    const totalW = isComicOpen(pageState) ? MANUAL_PAGE_WIDTH_M * 2 : MANUAL_PAGE_WIDTH_M;
    const u = localHit.x / totalW + 0.5;
    if (u > 0.26 && u < 0.74) return null;
    const side = resolveHitSide(hit);
    return side ? getComicFlipDirection(pageState, side) : null;
  }

  function onPrimaryClick(hit, simState) {
    const side = resolveHitSide(hit);
    if (!side) return false;
    const prev = pageState;
    const next = stepComicPage(prev, side);
    if (next === prev) return false;
    if (flipAnim) applyPageState(flipAnim.toState);
    startFlipTransition(prev, next);
    if (simState) {
      simState.pendingAudioCue = next > prev ? 'page_next' : 'page_prev';
    }
    return true;
  }

  function onDrop(instant = false) {
    if (!instant && isComicOpen(pageState)) {
      startFlipTransition(pageState, COMIC_STATE_FRONT, 0.22);
    } else if (flipAnim || pageState !== COMIC_STATE_FRONT) {
      applyPageState(COMIC_STATE_FRONT);
    }
  }

  function update(dt, lang) {
    const safeLang = lang || 'en';
    if (safeLang !== activeLang) {
      activeLang = safeLang;
      paintAll(activeLang);
    }
    if (flipAnim) {
      const step = Math.min(dt || 0, 0.1);
      flipAnim.t = Math.min(1, flipAnim.t + step / flipAnim.duration);
      const u = flipAnim.t;
      const k = u * u * (3 - 2 * u);
      flipLeafPivot.rotation.z = flipAnim.startAngle + (flipAnim.endAngle - flipAnim.startAngle) * k;
      flipLeafPivot.position.y = halfThick * 0.5 + 0.0012 + Math.sin(u * Math.PI) * 0.006;
      openGroup.position.x = flipAnim.startX + (flipAnim.endX - flipAnim.startX) * k;
      if (flipAnim.t >= 1) applyPageState(flipAnim.toState);
    }
  }

  function dispose() {
    coverSurf.tex.dispose();
    backSurf.tex.dispose();
    for (const s of pageSurfs) s.tex.dispose();
  }

  const pickable = {
    id: 'mood2_manual',
    mesh: root,
    restPosition,
    restQuaternion,
    occluderRadius: 0.08,
    halfDepth: 0.032,
    anchorToHead: false,
    defaultHoldX: 0.0,
    defaultHoldY: -0.09,
    defaultHoldZ: 0.26,
    aphakicHoldZ: 0.23,
    maxHoldZ: 0.42,
    getFlipSideForHit,
    onPrimaryClick,
    onDrop,
  };

  return { root, pickable, update, dispose, getPageState: () => pageState };
}
