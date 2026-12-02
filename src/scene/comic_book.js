import * as THREE from 'three';
import { t } from '../i18n.js';
import {
  COMIC_ART_PATHS,
  COMIC_CHARACTER_NAME,
  COMIC_ISSUE_NUMBER,
  COMIC_ISSUE_TITLE,
  COMIC_PAGE_HEIGHT_M,
  COMIC_PAGE_OVERLAYS,
  COMIC_PAGE_WIDTH_M,
  COMIC_STATE_BACK,
  COMIC_STATE_FRONT,
  COMIC_STATE_SPREAD_1,
  COMIC_STATE_SPREAD_2,
  COMIC_TEX_HEIGHT,
  COMIC_TEX_WIDTH,
  COMIC_THICKNESS_M,
  getComicFlipDirection,
  isComicOpen,
  stepComicPage,
} from './comic_data.js';

// shortcut: rigid 3D hinged turning leaf + procedural noise foley (no vertex-deforming cloth page-curl mesh)

function resolveAssetUrl(relPath) {
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || './';
  return `${base.endsWith('/') ? base : `${base}/`}${relPath}`;
}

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

function drawFallbackCoverArt(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0b1829');
  g.addColorStop(0.55, '#1b384a');
  g.addColorStop(1, '#080e16');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(225, 240, 250, 0.85)';
  ctx.beginPath();
  ctx.arc(w * 0.44, h * 0.43, w * 0.09, 0, Math.PI * 2);
  ctx.fill();
}

function drawFallbackPageGrid(ctx, w, h) {
  ctx.strokeStyle = '#181818';
  ctx.lineWidth = 3;
  const mx = w * 0.048;
  const my = h * 0.032;
  const gx = w * 0.02;
  const gy = h * 0.018;
  const pw = (w - mx * 2 - gx) / 2;
  const ph = (h - my * 2 - gy * 2) / 3;
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 2; c += 1) {
      ctx.strokeRect(mx + c * (pw + gx), my + r * (ph + gy), pw, ph);
    }
  }
}

function paintFrontCover(ctx, w, h, lang, coverImg) {
  ctx.clearRect(0, 0, w, h);
  if (coverImg) {
    ctx.drawImage(coverImg, 0, 0, w, h);
  } else {
    drawFallbackCoverArt(ctx, w, h);
  }

  // Subtle top vignette so masthead pops crisply without obscuring bridge arch
  const topShade = ctx.createLinearGradient(0, 0, 0, h * 0.25);
  topShade.addColorStop(0, 'rgba(6, 12, 22, 0.72)');
  topShade.addColorStop(0.75, 'rgba(6, 12, 22, 0.28)');
  topShade.addColorStop(1, 'rgba(6, 12, 22, 0.0)');
  ctx.fillStyle = topShade;
  ctx.fillRect(0, 0, w, h * 0.25);

  // Classic 1990s Bonelli top editorial header band
  const padX = w * 0.055;
  const bandY = h * 0.026;
  const bandW = w - padX * 2;
  ctx.fillStyle = '#f2ead8';
  ctx.fillRect(padX, bandY, bandW, h * 0.030);
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(padX, bandY, bandW, h * 0.030);

  ctx.fillStyle = '#181818';
  ctx.font = 'bold 17px "DejaVu Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(t(lang, 'comic.masthead.meta'), w * 0.5, bandY + h * 0.0155);

  // Bold crimson Bonelli-inspired character masthead ("DARYL CJAN")
  ctx.save();
  ctx.font = '900 84px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const titleY = h * 0.068;
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#090b10';
  ctx.lineJoin = 'round';
  ctx.strokeText(COMIC_CHARACTER_NAME, w * 0.5, titleY);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#f4ecd8';
  ctx.strokeText(COMIC_CHARACTER_NAME, w * 0.5, titleY);
  const mastGrad = ctx.createLinearGradient(0, titleY, 0, titleY + 84);
  mastGrad.addColorStop(0, '#e33b2e');
  mastGrad.addColorStop(0.55, '#c11d18');
  mastGrad.addColorStop(1, '#7a0f0e');
  ctx.fillStyle = mastGrad;
  ctx.fillText(COMIC_CHARACTER_NAME, w * 0.5, titleY);
  ctx.restore();

  // Slim dark subtitle ribbon
  const subY = h * 0.160;
  const subText = t(lang, 'comic.masthead.sub');
  ctx.font = 'bold 18px "DejaVu Sans", Arial, sans-serif';
  const subW = Math.min(w * 0.72, ctx.measureText(subText).width + 44);
  ctx.fillStyle = 'rgba(12, 14, 18, 0.86)';
  ctx.fillRect((w - subW) * 0.5, subY, subW, 30);
  ctx.strokeStyle = '#d4c8ae';
  ctx.lineWidth = 1.5;
  ctx.strokeRect((w - subW) * 0.5, subY, subW, 30);
  ctx.fillStyle = '#f2ead8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(subText, w * 0.5, subY + 15.5);

  // Bottom dramatic issue title ("AGANIS!") in bone-cream gothic serif
  const botShade = ctx.createLinearGradient(0, h * 0.84, 0, h);
  botShade.addColorStop(0, 'rgba(5, 8, 14, 0.0)');
  botShade.addColorStop(0.65, 'rgba(5, 8, 14, 0.65)');
  botShade.addColorStop(1, 'rgba(5, 8, 14, 0.88)');
  ctx.fillStyle = botShade;
  ctx.fillRect(0, h * 0.84, w, h * 0.16);

  ctx.save();
  ctx.font = 'italic 900 72px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#07090e';
  ctx.lineJoin = 'round';
  ctx.strokeText(COMIC_ISSUE_TITLE, w * 0.5, h * 0.968);
  ctx.fillStyle = '#efe5cb';
  ctx.fillText(COMIC_ISSUE_TITLE, w * 0.5, h * 0.968);
  ctx.restore();

  // Subtle left spine crease highlight/shadow
  const crease = ctx.createLinearGradient(0, 0, 26, 0);
  crease.addColorStop(0, 'rgba(0, 0, 0, 0.32)');
  crease.addColorStop(0.45, 'rgba(255, 255, 255, 0.14)');
  crease.addColorStop(0.65, 'rgba(0, 0, 0, 0.16)');
  crease.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = crease;
  ctx.fillRect(0, 0, 26, h);
}

function drawSpeechBalloon(ctx, item, w, h, text) {
  const cx = item.cx * w;
  const cy = item.cy * h;
  const rx = item.rx * w;
  const ry = item.ry * h;
  const tx = item.tx * w;
  const ty = item.ty * h;
  const isWhisper = item.type === 'whisper';

  ctx.save();
  // Tail triangle fused seamlessly behind balloon oval
  const dx = tx - cx;
  const dy = ty - cy;
  const ang = Math.atan2(dy, dx);
  const spread = 0.24;
  const bx1 = cx + Math.cos(ang - spread) * rx * 0.72;
  const by1 = cy + Math.sin(ang - spread) * ry * 0.72;
  const bx2 = cx + Math.cos(ang + spread) * rx * 0.72;
  const by2 = cy + Math.sin(ang + spread) * ry * 0.72;

  ctx.fillStyle = '#fbf7ec';
  ctx.strokeStyle = '#121212';
  ctx.lineWidth = isWhisper ? 1.8 : 2.5;
  ctx.lineJoin = 'round';
  if (isWhisper) ctx.setLineDash([6, 4]);

  // Stroke full silhouette (tail + oval) cleanly by filling twice
  ctx.beginPath();
  ctx.moveTo(bx1, by1);
  ctx.lineTo(tx, ty);
  ctx.lineTo(bx2, by2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cover inner tail seam line inside oval
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(2, rx - 1.8), Math.max(2, ry - 1.8), 0, 0, Math.PI * 2);
  ctx.fill();

  // Authentic compact 1990s comic hand-lettering fitted cleanly inside oval ellipse bounds
  const baseFontPx = isWhisper ? 12.5 : 14.5;
  const maxTextW = rx * 1.48;
  let fontPx = baseFontPx;
  let lines = [];
  while (fontPx >= 9.5) {
    ctx.font = `${isWhisper ? 'italic ' : 'bold '}${fontPx}px "DejaVu Sans", Arial, sans-serif`;
    lines = wrapLines(ctx, text, maxTextW);
    const totalH = lines.length * (fontPx * 1.18);
    if (totalH <= ry * 1.32 && lines.every((ln) => ctx.measureText(ln).width <= maxTextW + 2)) {
      break;
    }
    fontPx -= 0.5;
  }

  ctx.fillStyle = '#141414';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineStep = fontPx * 1.18;
  const startY = cy - ((lines.length - 1) * lineStep) * 0.5;
  for (let i = 0; i < lines.length; i += 1) {
    ctx.fillText(lines[i], cx, startY + i * lineStep);
  }
  ctx.restore();
}

function drawCaptionOrStamp(ctx, item, w, h, text) {
  const x = item.x * w;
  const y = item.y * h;
  const bw = item.w * w;
  const bh = item.h * h;
  const isStamp = item.type === 'stamp';

  ctx.save();
  ctx.fillStyle = isStamp ? '#fbf6e8' : '#f4ecd5';
  ctx.fillRect(x, y, bw, bh);
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = isStamp ? 3 : 2.3;
  ctx.strokeRect(x, y, bw, bh);
  if (isStamp) {
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 4, y + 4, bw - 8, bh - 8);
  }

  let fontPx = isStamp ? 18 : 14;
  const maxTextW = bw - 14;
  let lines = [];
  while (fontPx >= 10) {
    ctx.font = isStamp
      ? `900 ${fontPx}px Georgia, serif`
      : `bold italic ${fontPx}px "DejaVu Sans", Arial, sans-serif`;
    lines = wrapLines(ctx, text, maxTextW);
    if (lines.length * fontPx * 1.18 <= bh - 8 && lines.every((ln) => ctx.measureText(ln).width <= maxTextW + 2)) {
      break;
    }
    fontPx -= 1;
  }

  ctx.fillStyle = '#141414';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineStep = fontPx * 1.16;
  const startY = y + bh * 0.5 - ((lines.length - 1) * lineStep) * 0.5;
  for (let i = 0; i < lines.length; i += 1) {
    ctx.fillText(lines[i], x + bw * 0.5, startY + i * lineStep);
  }
  ctx.restore();
}

function paintInteriorPage(ctx, w, h, pageNum, lang, pageImg) {
  // Warm 1990s Bonelli newsprint paper stock
  ctx.fillStyle = '#efe8d5';
  ctx.fillRect(0, 0, w, h);

  if (pageImg) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(pageImg, 0, 0, w, h);
    ctx.restore();
  } else {
    drawFallbackPageGrid(ctx, w, h);
  }

  const overlays = COMIC_PAGE_OVERLAYS[pageNum] || [];
  for (const item of overlays) {
    const text = t(lang, item.key);
    if (item.type === 'caption' || item.type === 'stamp') {
      drawCaptionOrStamp(ctx, item, w, h, text);
    } else {
      drawSpeechBalloon(ctx, item, w, h, text);
    }
  }

  // Subtle bottom outer Bonelli folio number
  const isLeftPage = pageNum % 2 === 1;
  ctx.fillStyle = '#24221e';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = isLeftPage ? 'left' : 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(String(pageNum), isLeftPage ? w * 0.055 : w * 0.945, h * 0.992);

  // Soft spine valley shadow on the binding edge (right edge for left pages, left edge for right pages)
  const gutterW = 46;
  const g = isLeftPage
    ? ctx.createLinearGradient(w - gutterW, 0, w, 0)
    : ctx.createLinearGradient(0, 0, gutterW, 0);
  if (isLeftPage) {
    g.addColorStop(0, 'rgba(20, 16, 12, 0.0)');
    g.addColorStop(0.7, 'rgba(20, 16, 12, 0.08)');
    g.addColorStop(1, 'rgba(20, 16, 12, 0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(w - gutterW, 0, gutterW, h);
  } else {
    g.addColorStop(0, 'rgba(20, 16, 12, 0.28)');
    g.addColorStop(0.3, 'rgba(20, 16, 12, 0.08)');
    g.addColorStop(1, 'rgba(20, 16, 12, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, gutterW, h);
  }
}

function paintBackCover(ctx, w, h, lang) {
  // Classic 1990s Bonelli red-framed cream editorial back cover
  ctx.fillStyle = '#9c1e1a';
  ctx.fillRect(0, 0, w, h);

  const m = 34;
  ctx.fillStyle = '#efe7d2';
  ctx.fillRect(m, m, w - m * 2, h - m * 2);
  ctx.strokeStyle = '#181818';
  ctx.lineWidth = 3;
  ctx.strokeRect(m + 8, m + 8, w - (m + 8) * 2, h - (m + 8) * 2);

  // Top editorial banner
  ctx.fillStyle = '#9c1e1a';
  ctx.font = '900 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(COMIC_CHARACTER_NAME, w * 0.5, m + 30);

  ctx.fillStyle = '#24221e';
  ctx.font = 'bold 17px "DejaVu Sans", Arial, sans-serif';
  ctx.fillText(`N. ${COMIC_ISSUE_NUMBER} · ${COMIC_ISSUE_TITLE}`, w * 0.5, m + 82);

  ctx.strokeStyle = '#181818';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(m + 42, m + 114);
  ctx.lineTo(w - m - 42, m + 114);
  ctx.stroke();

  // Next issue teaser box
  ctx.fillStyle = '#1a1a1a';
  ctx.font = 'bold 18px "DejaVu Sans", Arial, sans-serif';
  ctx.fillText(t(lang, 'comic.back.nextLabel'), w * 0.5, m + 134);

  ctx.fillStyle = '#9c1e1a';
  ctx.font = 'italic 900 34px Georgia, serif';
  ctx.fillText(`"${t(lang, 'comic.back.nextTitle')}"`, w * 0.5, m + 166);

  // Stark B&W gothic vignette (Cividale Devil's Bridge silhouette in fog)
  const vx = m + 64;
  const vy = m + 224;
  const vw = w - (m + 64) * 2;
  const vh = 290;
  ctx.save();
  ctx.fillStyle = '#12151a';
  ctx.fillRect(vx, vy, vw, vh);
  const mist = ctx.createLinearGradient(0, vy, 0, vy + vh);
  mist.addColorStop(0, '#10141b');
  mist.addColorStop(0.55, '#3b434d');
  mist.addColorStop(0.85, '#dcd8cc');
  mist.addColorStop(1, '#1a1e24');
  ctx.fillStyle = mist;
  ctx.fillRect(vx + 6, vy + 6, vw - 12, vh - 12);

  // Moon disc
  ctx.fillStyle = '#f2ede0';
  ctx.beginPath();
  ctx.arc(vx + vw * 0.5, vy + vh * 0.34, 38, 0, Math.PI * 2);
  ctx.fill();

  // Double stone bridge arches silhouette
  ctx.fillStyle = '#0d0f13';
  ctx.fillRect(vx + 6, vy + vh * 0.56, vw - 12, 22);
  ctx.fillRect(vx + vw * 0.45, vy + vh * 0.56, vw * 0.10, vh * 0.42);
  ctx.beginPath();
  ctx.moveTo(vx + 6, vy + vh * 0.96);
  ctx.lineTo(vx + 6, vy + vh * 0.62);
  ctx.quadraticCurveTo(vx + vw * 0.26, vy + vh * 0.56, vx + vw * 0.45, vy + vh * 0.96);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(vx + vw - 6, vy + vh * 0.96);
  ctx.lineTo(vx + vw - 6, vy + vh * 0.62);
  ctx.quadraticCurveTo(vx + vw * 0.74, vy + vh * 0.56, vx + vw * 0.55, vy + vh * 0.96);
  ctx.closePath();
  ctx.fill();

  // White fog wisps
  ctx.fillStyle = 'rgba(242, 236, 222, 0.42)';
  ctx.fillRect(vx + 6, vy + vh * 0.78, vw - 12, 26);
  ctx.strokeStyle = '#121212';
  ctx.lineWidth = 3;
  ctx.strokeRect(vx, vy, vw, vh);
  ctx.restore();

  // Localized editorial blurb (medium-small near-acuity reading block)
  ctx.fillStyle = '#1b1a18';
  ctx.font = '21px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const blurbLines = wrapLines(ctx, t(lang, 'comic.back.blurb'), w - m * 2 - 96);
  for (let i = 0; i < blurbLines.length; i += 1) {
    ctx.fillText(blurbLines[i], w * 0.5, vy + vh + 30 + i * 30);
  }

  // Authentic 1990s barcode box + Lira price
  const bcW = 240;
  const bcH = 84;
  const bcX = m + 42;
  const bcY = h - m - 160;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bcX, bcY, bcW, bcH);
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(bcX, bcY, bcW, bcH);

  ctx.fillStyle = '#111111';
  let bx = bcX + 16;
  const pattern = [2, 1, 3, 1, 1, 2, 3, 1, 2, 2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 1, 3, 2, 1, 2, 1, 2, 2, 1, 3];
  for (let i = 0; i < pattern.length && bx < bcX + bcW - 18; i += 1) {
    const bw = pattern[i] * 2.2;
    if (i % 2 === 0) ctx.fillRect(bx, bcY + 10, bw, bcH - 28);
    bx += bw + 2.4;
  }
  ctx.font = '13px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('9 771122 340014   00014', bcX + bcW * 0.5, bcY + bcH - 3);

  // Price badge on bottom-right
  ctx.fillStyle = '#181818';
  ctx.font = 'bold 24px "DejaVu Sans", Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('L. 2.500', w - m - 42, bcY + bcH * 0.42);
  ctx.font = '14px "DejaVu Sans", Arial, sans-serif';
  ctx.fillStyle = '#4c463c';
  ctx.fillText('ISSN 1122-3400', w - m - 42, bcY + bcH * 0.78);

  // Fine-print editorial colophon at bottom (authentic 1990s tiny print for fine near-acuity testing)
  ctx.fillStyle = '#2e2b26';
  ctx.font = '12px "DejaVu Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(t(lang, 'comic.back.colophon'), w * 0.5, h - m - 24);
}

function makeCanvasSurface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return { canvas, ctx, tex };
}

function makeSpineTexture() {
  // BoxGeometry -X face maps u along Z (spine length 21 cm) and v along Y (thickness 8.5 mm)
  const { ctx, tex } = makeCanvasSurface(512, 64);
  ctx.fillStyle = '#efe7d2';
  ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = '#b41e19';
  ctx.fillRect(0, 0, 74, 64);
  ctx.fillStyle = '#f4eedc';
  ctx.font = 'bold 28px "DejaVu Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(COMIC_ISSUE_NUMBER), 37, 33);

  ctx.fillStyle = '#9c1e1a';
  ctx.font = '900 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${COMIC_CHARACTER_NAME}  ·  ${COMIC_ISSUE_TITLE}`, 292, 33);

  tex.needsUpdate = true;
  return tex;
}

function makePageEdgeTexture() {
  const { ctx, tex } = makeCanvasSurface(64, 256);
  ctx.fillStyle = '#e5ddc6';
  ctx.fillRect(0, 0, 64, 256);
  ctx.fillStyle = 'rgba(70, 58, 42, 0.22)';
  for (let y = 4; y < 256; y += 6) {
    ctx.fillRect(0, y, 64, 1.5);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Create the interactive 3D Bonelli-format comic book ("Daryl Cjan — Aganis!") for Car Passenger.
 * Supports live EN/IT/NL localization redraw, 4 physical states (Cover, pp. 1-2, pp. 3-4, Back),
 * and left/right page LMB flipping.
 */
export function createComicBookProp({ restPos, restEuler, initialLang = 'en' }) {
  const root = new THREE.Group();
  root.position.copy(restPos);
  if (restEuler) root.rotation.copy(restEuler);
  root.updateMatrixWorld(true);

  const restPosition = root.position.clone();
  const restQuaternion = root.quaternion.clone();

  const coverSurf = makeCanvasSurface(COMIC_TEX_WIDTH, COMIC_TEX_HEIGHT);
  const backSurf = makeCanvasSurface(COMIC_TEX_WIDTH, COMIC_TEX_HEIGHT);
  const pageSurfs = [0, 1, 2, 3].map(() => makeCanvasSurface(COMIC_TEX_WIDTH, COMIC_TEX_HEIGHT));
  const spineTex = makeSpineTexture();
  const edgeTex = makePageEdgeTexture();

  const loadedImages = { cover: null, page1: null, page2: null, page3: null, page4: null };
  let activeLang = initialLang || 'en';
  let pageState = COMIC_STATE_FRONT;
  let flipAnim = null;
  let disposed = false;

  const paintAll = (lang) => {
    paintFrontCover(coverSurf.ctx, COMIC_TEX_WIDTH, COMIC_TEX_HEIGHT, lang, loadedImages.cover);
    coverSurf.tex.needsUpdate = true;
    paintBackCover(backSurf.ctx, COMIC_TEX_WIDTH, COMIC_TEX_HEIGHT, lang);
    backSurf.tex.needsUpdate = true;
    for (let i = 0; i < 4; i += 1) {
      paintInteriorPage(
        pageSurfs[i].ctx,
        COMIC_TEX_WIDTH,
        COMIC_TEX_HEIGHT,
        i + 1,
        lang,
        loadedImages[`page${i + 1}`]
      );
      pageSurfs[i].tex.needsUpdate = true;
    }
  };
  paintAll(activeLang);

  // Lazy-load pre-generated WebP comic artwork asynchronously (safe fallback if offline/headless)
  if (typeof Image !== 'undefined') {
    for (const [key, relPath] of Object.entries(COMIC_ART_PATHS)) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (disposed) return;
        loadedImages[key] = img;
        if (key === 'cover') {
          paintFrontCover(coverSurf.ctx, COMIC_TEX_WIDTH, COMIC_TEX_HEIGHT, activeLang, img);
          coverSurf.tex.needsUpdate = true;
        } else {
          const idx = Number(key.replace('page', '')) - 1;
          if (idx >= 0 && idx < 4) {
            paintInteriorPage(pageSurfs[idx].ctx, COMIC_TEX_WIDTH, COMIC_TEX_HEIGHT, idx + 1, activeLang, img);
            pageSurfs[idx].tex.needsUpdate = true;
          }
        }
      };
      img.src = resolveAssetUrl(relPath);
    }
  }

  // Materials: glossy painted cover vs matte aged Bonelli newsprint interiors
  const coverFrontMat = new THREE.MeshStandardMaterial({
    map: coverSurf.tex,
    roughness: 0.34,
    metalness: 0.04,
  });
  const coverBackMat = new THREE.MeshStandardMaterial({
    map: backSurf.tex,
    roughness: 0.38,
    metalness: 0.03,
  });
  const spineMat = new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.42 });
  const edgeMat = new THREE.MeshStandardMaterial({ map: edgeTex, roughness: 0.90 });
  const innerBackingMat = new THREE.MeshStandardMaterial({ color: '#9c1e1a', roughness: 0.50 });
  const leftPageMat = new THREE.MeshStandardMaterial({
    map: pageSurfs[0].tex,
    roughness: 0.92,
    metalness: 0.0,
  });
  const rightPageMat = new THREE.MeshStandardMaterial({
    map: pageSurfs[1].tex,
    roughness: 0.92,
    metalness: 0.0,
  });

  // 1. Closed Bonelli albo assembly (0.16 x 0.0085 x 0.21 m)
  const closedGroup = new THREE.Group();
  const blockGeo = new THREE.BoxGeometry(COMIC_PAGE_WIDTH_M, COMIC_THICKNESS_M, COMIC_PAGE_HEIGHT_M);
  const blockMesh = new THREE.Mesh(blockGeo, [
    edgeMat, // +X fore-edge
    spineMat, // -X spine
    edgeMat, // +Y covered by frontPlane
    edgeMat, // -Y covered by backPlane
    edgeMat, // +Z bottom edge
    edgeMat, // -Z top edge
  ]);
  blockMesh.castShadow = true;
  blockMesh.receiveShadow = true;

  const frontGeo = new THREE.PlaneGeometry(COMIC_PAGE_WIDTH_M, COMIC_PAGE_HEIGHT_M);
  frontGeo.rotateX(-Math.PI / 2);
  const frontMesh = new THREE.Mesh(frontGeo, coverFrontMat);
  frontMesh.position.y = COMIC_THICKNESS_M * 0.5 + 0.00025;
  frontMesh.receiveShadow = true;

  // Back cover oriented so flipping closedGroup.rotation.z = PI presents back cover upright & unmirrored
  const backGeo = new THREE.PlaneGeometry(COMIC_PAGE_WIDTH_M, COMIC_PAGE_HEIGHT_M);
  backGeo.rotateX(-Math.PI / 2);
  backGeo.rotateZ(Math.PI);
  const backMesh = new THREE.Mesh(backGeo, coverBackMat);
  backMesh.position.y = -COMIC_THICKNESS_M * 0.5 - 0.00025;
  backMesh.receiveShadow = true;

  closedGroup.add(blockMesh, frontMesh, backMesh);

  // 2. Open two-page spread assembly (0.32 x 0.21 m with gentle 5.7 deg spine dihedral)
  const openGroup = new THREE.Group();
  openGroup.visible = false;

  const halfThick = COMIC_THICKNESS_M * 0.52;
  const openAngleRad = 0.10;

  const leftLeaf = new THREE.Group();
  leftLeaf.rotation.z = -openAngleRad;
  const leftBlock = new THREE.Mesh(
    new THREE.BoxGeometry(COMIC_PAGE_WIDTH_M, halfThick, COMIC_PAGE_HEIGHT_M),
    [edgeMat, edgeMat, edgeMat, innerBackingMat, edgeMat, edgeMat]
  );
  leftBlock.position.set(-COMIC_PAGE_WIDTH_M * 0.5, 0, 0);
  leftBlock.castShadow = true;
  leftBlock.receiveShadow = true;
  const leftPageGeo = new THREE.PlaneGeometry(COMIC_PAGE_WIDTH_M, COMIC_PAGE_HEIGHT_M);
  leftPageGeo.rotateX(-Math.PI / 2);
  const leftPageMesh = new THREE.Mesh(leftPageGeo, leftPageMat);
  leftPageMesh.position.set(-COMIC_PAGE_WIDTH_M * 0.5, halfThick * 0.5 + 0.00025, 0);
  leftPageMesh.receiveShadow = true;
  leftPageMesh.userData.comicFlipSide = 'left';
  leftBlock.userData.comicFlipSide = 'left';
  leftLeaf.add(leftBlock, leftPageMesh);

  const rightLeaf = new THREE.Group();
  rightLeaf.rotation.z = openAngleRad;
  const rightBlock = new THREE.Mesh(
    new THREE.BoxGeometry(COMIC_PAGE_WIDTH_M, halfThick, COMIC_PAGE_HEIGHT_M),
    [edgeMat, edgeMat, edgeMat, innerBackingMat, edgeMat, edgeMat]
  );
  rightBlock.position.set(COMIC_PAGE_WIDTH_M * 0.5, 0, 0);
  rightBlock.castShadow = true;
  rightBlock.receiveShadow = true;
  const rightPageGeo = new THREE.PlaneGeometry(COMIC_PAGE_WIDTH_M, COMIC_PAGE_HEIGHT_M);
  rightPageGeo.rotateX(-Math.PI / 2);
  const rightPageMesh = new THREE.Mesh(rightPageGeo, rightPageMat);
  rightPageMesh.position.set(COMIC_PAGE_WIDTH_M * 0.5, halfThick * 0.5 + 0.00025, 0);
  rightPageMesh.receiveShadow = true;
  rightPageMesh.userData.comicFlipSide = 'right';
  rightBlock.userData.comicFlipSide = 'right';
  rightLeaf.add(rightBlock, rightPageMesh);

  const spineBridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.008, halfThick * 0.9, COMIC_PAGE_HEIGHT_M),
    innerBackingMat
  );
  spineBridge.position.y = -0.0012;

  // 3. Hinged 3D turning-page leaf pivoted at spine (sweeps 180 deg across all 4 reading states)
  const flipFrontMat = new THREE.MeshStandardMaterial({
    map: coverSurf.tex,
    roughness: 0.88,
    metalness: 0.0,
  });
  const flipBackMat = new THREE.MeshStandardMaterial({
    map: pageSurfs[0].tex,
    roughness: 0.88,
    metalness: 0.0,
  });
  const flipLeafPivot = new THREE.Group();
  flipLeafPivot.position.set(0, halfThick * 0.5 + 0.0012, 0);
  flipLeafPivot.visible = false;

  const flipFrontGeo = new THREE.PlaneGeometry(COMIC_PAGE_WIDTH_M, COMIC_PAGE_HEIGHT_M);
  flipFrontGeo.rotateX(-Math.PI / 2);
  flipFrontGeo.translate(COMIC_PAGE_WIDTH_M * 0.5, 0.0004, 0);
  const flipFrontMesh = new THREE.Mesh(flipFrontGeo, flipFrontMat);
  flipFrontMesh.receiveShadow = true;

  const flipBackGeo = new THREE.PlaneGeometry(COMIC_PAGE_WIDTH_M, COMIC_PAGE_HEIGHT_M);
  flipBackGeo.rotateX(-Math.PI / 2);
  flipBackGeo.rotateZ(Math.PI);
  flipBackGeo.translate(COMIC_PAGE_WIDTH_M * 0.5, -0.0004, 0);
  const flipBackMesh = new THREE.Mesh(flipBackGeo, flipBackMat);
  flipBackMesh.receiveShadow = true;

  flipLeafPivot.add(flipFrontMesh, flipBackMesh);
  openGroup.add(leftLeaf, rightLeaf, spineBridge, flipLeafPivot);

  const visualPivot = new THREE.Group();
  visualPivot.add(closedGroup, openGroup);
  root.add(visualPivot);

  function setMatTex(mat, tex, glossy = false) {
    mat.map = tex;
    mat.roughness = glossy ? 0.36 : 0.92;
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

  function startFlipTransition(fromState, toState, duration = 0.30) {
    const forward = toState > fromState;
    const halfW = COMIC_PAGE_WIDTH_M * 0.5;
    closedGroup.visible = false;
    openGroup.visible = true;
    flipLeafPivot.visible = true;

    let startX = 0;
    let endX = 0;
    const pairKey = `${Math.min(fromState, toState)}-${Math.max(fromState, toState)}`;
    if (pairKey === '0-1' || (fromState === COMIC_STATE_SPREAD_2 && toState === COMIC_STATE_FRONT)) {
      // Front Cover <-> Open Spread: cover unfolds left or folds smoothly shut on drop
      leftLeaf.visible = false;
      rightLeaf.visible = true;
      setMatTex(rightPageMat, fromState === COMIC_STATE_SPREAD_2 ? pageSurfs[3].tex : pageSurfs[1].tex, false);
      setMatTex(flipFrontMat, coverSurf.tex, true);
      setMatTex(flipBackMat, fromState === COMIC_STATE_SPREAD_2 ? pageSurfs[2].tex : pageSurfs[0].tex, false);
      startX = forward ? -halfW : 0;
      endX = forward ? 0 : -halfW;
    } else if (pairKey === '1-2') {
      // Spread 1 (pp. 1-2) <-> Spread 2 (pp. 3-4)
      leftLeaf.visible = true;
      rightLeaf.visible = true;
      setMatTex(leftPageMat, pageSurfs[0].tex, false);
      setMatTex(rightPageMat, pageSurfs[3].tex, false);
      setMatTex(flipFrontMat, pageSurfs[1].tex, false);
      setMatTex(flipBackMat, pageSurfs[2].tex, false);
    } else {
      // Spread 2 (pp. 3-4) <-> Back Cover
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
    flipAnim = {
      t: 0,
      duration,
      toState,
      startAngle,
      endAngle,
      startX,
      endX,
    };
    openGroup.position.x = startX;
    flipLeafPivot.rotation.z = startAngle;
    flipLeafPivot.position.y = halfThick * 0.5 + 0.0012;
  }

  const localHitScratch = new THREE.Vector3();
  function resolveHitSide(hit) {
    if (!hit) return null;
    if (!flipAnim && hit.object?.userData?.comicFlipSide) {
      return hit.object.userData.comicFlipSide;
    }
    if (hit.point) {
      localHitScratch.copy(hit.point);
      root.worldToLocal(localHitScratch);
      return localHitScratch.x >= 0 ? 'right' : 'left';
    }
    return null;
  }

  function getFlipSideForHit(hit) {
    if (!hit?.point) return null;
    localHitScratch.copy(hit.point);
    root.worldToLocal(localHitScratch);
    const totalW = isComicOpen(pageState) ? COMIC_PAGE_WIDTH_M * 2 : COMIC_PAGE_WIDTH_M;
    const u = localHitScratch.x / totalW + 0.5;
    // Match PC CRT: keep center reading zone clear; show [LMB] cue near outer 26% margins (click still works across full half)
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
    if (flipAnim) {
      applyPageState(flipAnim.toState);
    }
    startFlipTransition(prev, next);
    if (simState) {
      simState.pendingAudioCue = next > prev ? 'page_next' : 'page_prev';
    }
    return true;
  }

  function onDrop(instant = false) {
    visualPivot.rotation.set(0, 0, 0);
    if (!instant && isComicOpen(pageState)) {
      // Fold cover shut smoothly while comic glides back onto the dashboard
      startFlipTransition(pageState, COMIC_STATE_FRONT, 0.24);
    } else if (flipAnim || pageState !== COMIC_STATE_FRONT) {
      applyPageState(COMIC_STATE_FRONT);
    }
  }

  const shadedMats = [
    coverFrontMat,
    coverBackMat,
    spineMat,
    edgeMat,
    leftPageMat,
    rightPageMat,
    flipFrontMat,
    flipBackMat,
  ];
  let lastShade = -1;

  function update(dt, lang, cabinShade = 1.0) {
    const safeLang = lang || 'en';
    if (safeLang !== activeLang) {
      activeLang = safeLang;
      paintAll(activeLang);
    }
    const shade = Math.max(0.08, Math.min(1.0, Number.isFinite(cabinShade) ? cabinShade : 1.0));
    if (Math.abs(shade - lastShade) > 0.002) {
      lastShade = shade;
      for (const m of shadedMats) {
        m.color.setScalar(shade);
      }
    }
    if (flipAnim) {
      const step = Math.min(dt || 0, 0.1);
      flipAnim.t = Math.min(1, flipAnim.t + step / flipAnim.duration);
      const u = flipAnim.t;
      const k = u * u * (3 - 2 * u);
      flipLeafPivot.rotation.z = flipAnim.startAngle + (flipAnim.endAngle - flipAnim.startAngle) * k;
      flipLeafPivot.position.y = halfThick * 0.5 + 0.0012 + Math.sin(u * Math.PI) * 0.007;
      openGroup.position.x = flipAnim.startX + (flipAnim.endX - flipAnim.startX) * k;
      if (flipAnim.t >= 1) {
        applyPageState(flipAnim.toState);
      }
    }
  }

  function dispose() {
    disposed = true;
    coverSurf.tex.dispose();
    backSurf.tex.dispose();
    for (const s of pageSurfs) s.tex.dispose();
    spineTex.dispose();
    edgeTex.dispose();
  }

  const pickable = {
    id: 'comic_book',
    mesh: root,
    restPosition,
    restQuaternion,
    occluderRadius: 0.09,
    halfDepth: 0.036,
    anchorToHead: false,
    defaultHoldX: 0.0,
    defaultHoldY: -0.10,
    defaultHoldZ: 0.26,
    aphakicHoldZ: 0.23,
    maxHoldZ: 0.40,
    getFlipSideForHit,
    onPrimaryClick,
    onDrop,
  };

  return {
    root,
    pickable,
    update,
    dispose,
    getPageState: () => pageState,
  };
}
