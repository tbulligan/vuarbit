import { makeCanvasTexture } from './scene_utils.js';

function makePrng(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawBallpointText(ctx, text, cx, cy, seedInit = 1994) {
  const rand = makePrng(seedInit);
  ctx.save();
  ctx.font = 'italic bold 36px "Segoe Print", "Bradley Hand", Georgia, serif';
  ctx.fillStyle = '#193b92';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const totalW = ctx.measureText(text).width;
  let x = cx - totalW * 0.5;
  let dy = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const cw = ctx.measureText(ch).width;
    if (ch !== ' ') {
      dy = dy * 0.55 + (rand() - 0.5) * 3.2;
      ctx.save();
      ctx.translate(x, cy + dy);
      ctx.rotate(-0.045 + (rand() - 0.5) * 0.065);
      ctx.globalAlpha = 0.88 + rand() * 0.12;
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
    x += cw * (0.98 + (rand() - 0.5) * 0.04);
  }
  ctx.restore();
}

/**
 * 1024x1024 high-res 3.5" 1.44 MB HD floppy disk front face (+Y) with handwritten cheat codes.
 */
export function createFloppyFrontTexture() {
  return makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#1b3e7c';
    ctx.fillRect(0, 0, w, h);

    // Subtle injection-molded matte plastic micro-grain
    const rand = makePrng(1440);
    for (let i = 0; i < 2400; i += 1) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(6,14,32,0.045)';
      ctx.fillRect(rand() * w, rand() * h, 3, 3);
    }

    // Molded shell bevels & recessed label pocket
    ctx.strokeStyle = '#10264e';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    // Top-right corner chamfer & top-left insertion arrow emboss
    ctx.fillStyle = '#102448';
    ctx.beginPath();
    ctx.moveTo(w - 76, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, 76);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2d5aa8';
    ctx.beginPath();
    ctx.moveTo(92, 42);
    ctx.lineTo(62, 102);
    ctx.lineTo(122, 102);
    ctx.closePath();
    ctx.fill();

    // Recessed shutter track (3D metal shutter mesh sits proud on top of this track)
    ctx.fillStyle = '#132b57';
    ctx.fillRect(210, 0, 560, 344);
    ctx.fillStyle = '#1f232c';
    ctx.fillRect(528, 52, 108, 240);

    // Embossed HD mark & bottom corner notches
    ctx.fillStyle = '#c8dbf5';
    ctx.font = 'bold 40px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HD', 102, h - 110);
    ctx.fillStyle = '#0c1934';
    ctx.fillRect(72, h - 68, 54, 42);
    ctx.fillRect(w - 126, h - 68, 54, 42);

    // Cream adhesive paper label
    const lx = 152;
    const ly = 388;
    const lw = 720;
    const lh = 592;
    ctx.fillStyle = '#f6f1e3';
    ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = '#bcb39f';
    ctx.lineWidth = 5;
    ctx.strokeRect(lx, ly, lw, lh);

    // 1994 misty teal-indigo game header band matching MOOD II: Haze on Earth
    const hdrGrad = ctx.createLinearGradient(lx, ly, lx, ly + 114);
    hdrGrad.addColorStop(0.0, '#164d5c');
    hdrGrad.addColorStop(1.0, '#0d2e3a');
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(lx, ly, lw, 114);
    ctx.fillStyle = '#e8fbf8';
    ctx.font = '900 58px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MOOD II', lx + lw * 0.5, ly + 44);
    ctx.font = 'bold 26px "Courier New", monospace';
    ctx.fillStyle = '#7bf2dc';
    ctx.fillText('HAZE ON EARTH  ·  v1.666', lx + lw * 0.5, ly + 88);

    // Printed diskette metadata
    ctx.fillStyle = '#22262c';
    ctx.font = 'bold 31px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('DISK 1 OF 5   [INSTALL]', lx + 36, ly + 162);
    ctx.font = '25px "Courier New", monospace';
    ctx.fillStyle = '#4a505a';
    ctx.fillText('3.5" HIGH DENSITY · 1.44 MB · DOS 6.2', lx + 36, ly + 208);

    // Faint blue-grey ruled label lines
    ctx.strokeStyle = '#cbc3af';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      const ry = ly + 292 + i * 72;
      ctx.beginPath();
      ctx.moveTo(lx + 30, ry);
      ctx.lineTo(lx + lw - 30, ry);
      ctx.stroke();
    }

    // Authentic blue ballpoint handwritten cheat-code note
    drawBallpointText(ctx, 'UDDQD - UDKFA - UDBEHOLDL', lx + lw * 0.5, ly + 372, 199411);

    ctx.fillStyle = '#6c685e';
    ctx.font = '21px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DOUBLE-SIDED · FORMATTED IBM · 1994', lx + lw * 0.5, ly + lh - 30);
  });
}

/**
 * 3.5" floppy disk rear face (-Y) with stainless-steel hub ring & spindle drive slots.
 */
export function createFloppyBackTexture() {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#19376d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#10244a';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Shutter track rear
    ctx.fillStyle = '#132a54';
    ctx.fillRect(104, 0, 280, 172);
    ctx.fillStyle = '#1c2128';
    ctx.fillRect(194, 30, 52, 118);

    const cx = w * 0.5;
    const cy = h * 0.57;
    ctx.fillStyle = '#102346';
    ctx.beginPath();
    ctx.arc(cx, cy, 88, 0, Math.PI * 2);
    ctx.fill();

    const hubGrad = ctx.createRadialGradient(cx - 20, cy - 20, 8, cx, cy, 78);
    hubGrad.addColorStop(0.0, '#f0f4f7');
    hubGrad.addColorStop(0.55, '#b6bec8');
    hubGrad.addColorStop(1.0, '#7d8692');
    ctx.fillStyle = hubGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 75, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#616a75';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#1f252e';
    ctx.fillRect(cx - 18, cy - 18, 36, 36);
    ctx.fillRect(cx + 26, cy - 10, 22, 20);

    ctx.fillStyle = '#0c1a34';
    ctx.fillRect(36, h - 34, 28, 22);
    ctx.fillStyle = '#132444';
    ctx.fillRect(w - 64, h - 34, 28, 22);
  });
}

/**
 * Brushed-aluminum sliding shutter plate texture for 3D floppy shutter sleeve.
 */
export function createFloppyShutterTexture() {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0.0, '#c6cdd4');
    g.addColorStop(0.35, '#edf1f5');
    g.addColorStop(0.68, '#aeb7c1');
    g.addColorStop(1.0, '#dbe1e7');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    for (let y = 4; y < h; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Magnetic read window cutout illusion
    ctx.fillStyle = '#1a1f28';
    ctx.fillRect(156, 32, 54, 192);
    ctx.strokeStyle = '#67707a';
    ctx.lineWidth = 3;
    ctx.strokeRect(156, 32, 54, 192);
    ctx.strokeRect(2, 2, w - 4, h - 4);
  });
}

/**
 * Printed 1994 CRT bottom chin strip texture (VUARBIT 15M logo badge + control dial icons).
 */
export function createCrtChinTexture() {
  return makeCanvasTexture(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = '#d5cebc';
    ctx.fillRect(0, 0, w, h);
    // Subtle molded upper shadow & lower ridge
    ctx.fillStyle = 'rgba(70, 62, 50, 0.16)';
    ctx.fillRect(0, 0, w, 10);
    ctx.fillStyle = 'rgba(255, 252, 245, 0.25)';
    ctx.fillRect(0, h - 10, w, 10);

    // Anonymized 1994 CRT manufacturer badge left
    ctx.fillStyle = '#1e2430';
    ctx.fillRect(72, 48, 224, 58);
    ctx.strokeStyle = '#9e9788';
    ctx.lineWidth = 3;
    ctx.strokeRect(72, 48, 224, 58);
    ctx.fillStyle = '#e7edf8';
    ctx.font = 'bold 24px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('VUARBIT', 90, 72);
    ctx.fillStyle = '#69b4ff';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText('15M  TRISCAN', 90, 94);

    // Subtle technical markings above thumbwheels (Brightness, Contrast, Degauss, Power)
    ctx.fillStyle = '#4a463d';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('☀', 610, 42);
    ctx.fillText('◐', 668, 42);
    ctx.fillText('DEG', 726, 42);
    ctx.fillText('POWER', 892, 42);
  });
}

/**
 * 1994 beige AT mechanical keyboard top texture with Italian keycaps & NumLock LED.
 */
export function createKeyboardTexture() {
  return makeCanvasTexture(1024, 384, (ctx, w, h) => {
    ctx.fillStyle = '#cfc7b5';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#9e9584';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    ctx.fillStyle = '#6c665a';
    ctx.fillRect(24, 26, 650, 50);
    ctx.fillRect(24, 98, 650, 256);
    ctx.fillRect(692, 98, 120, 256);
    ctx.fillRect(828, 98, 172, 256);

    const drawKey = (x, y, kw, kh, label = '', dark = false) => {
      ctx.fillStyle = dark ? '#b8b09d' : '#e6dfd0';
      ctx.fillRect(x, y, kw, kh);
      ctx.strokeStyle = '#8b8373';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, kw, kh);
      ctx.fillStyle = dark ? '#c7bfae' : '#f2ece0';
      ctx.fillRect(x + 4, y + 3, kw - 8, kh - 10);
      if (label) {
        ctx.fillStyle = '#2b2a27';
        ctx.font = `bold ${kw < 36 ? 11 : 12}px Arial, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(label, x + 6, y + 6);
      }
    };

    drawKey(28, 30, 42, 42, 'Esc', true);
    for (let i = 0; i < 12; i += 1) {
      const gap = Math.floor(i / 4) * 16;
      drawKey(94 + i * 44 + gap, 30, 40, 42, `F${i + 1}`, i >= 4 && i < 8);
    }

    const row1 = ['\\', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', "'", 'ì'];
    row1.forEach((k, i) => drawKey(28 + i * 43, 102, 39, 44, k));
    drawKey(587, 102, 83, 44, 'Bksp', true);

    const row2 = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', 'è', '+'];
    drawKey(28, 152, 60, 44, 'Tab', true);
    row2.forEach((k, i) => drawKey(92 + i * 43, 152, 39, 44, k));
    drawKey(608, 152, 62, 94, 'Enter', true);

    const row3 = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'ò', 'à', 'ù'];
    drawKey(28, 202, 72, 44, 'Caps', true);
    row3.forEach((k, i) => drawKey(104 + i * 42, 202, 38, 44, k));

    const row4 = ['<', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '-'];
    drawKey(28, 252, 54, 44, 'Shift', true);
    row4.forEach((k, i) => drawKey(86 + i * 43, 252, 39, 44, k));
    drawKey(559, 252, 111, 44, 'Shift', true);

    drawKey(28, 302, 68, 46, 'Ctrl', true);
    drawKey(104, 302, 64, 46, 'Alt', true);
    drawKey(174, 302, 320, 46, '');
    drawKey(500, 302, 74, 46, 'AltGr', true);
    drawKey(582, 302, 88, 46, 'Ctrl', true);

    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        drawKey(696 + c * 38, 102 + r * 48, 34, 42, '', true);
      }
    }
    drawKey(734, 252, 34, 44, '↑', true);
    drawKey(696, 302, 34, 46, '←', true);
    drawKey(734, 302, 34, 46, '↓', true);
    drawKey(772, 302, 34, 46, '→', true);

    const numRows = [
      ['Num', '/', '*', '-'],
      ['7', '8', '9', '+'],
      ['4', '5', '6', ''],
      ['1', '2', '3', 'Ent'],
    ];
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        if (r === 2 && c === 3) continue;
        const kh = (r === 1 && c === 3) || (r === 3 && c === 3) ? 94 : 44;
        drawKey(832 + c * 41, 102 + r * 50, 37, kh, numRows[r][c], r === 0 || c === 3);
      }
    }
    drawKey(832, 302, 78, 46, '0');
    drawKey(914, 302, 37, 46, '.');

    ctx.fillStyle = '#4e4c46';
    ctx.fillRect(834, 28, 162, 44);
    ctx.fillStyle = '#5eff72';
    ctx.fillRect(854, 40, 14, 8);
    ctx.fillStyle = '#2d3b2f';
    ctx.fillRect(906, 40, 14, 8);
    ctx.fillRect(958, 40, 14, 8);
    ctx.fillStyle = '#dcd6c8';
    ctx.font = 'bold 10px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NUM', 861, 56);
    ctx.fillText('CAPS', 913, 56);
    ctx.fillText('SCRL', 965, 56);
  });
}

/**
 * 1994 486DX2-66 beige mini-tower PC front faceplate texture.
 */
export function createPcFrontTexture() {
  return makeCanvasTexture(384, 768, (ctx, w, h) => {
    ctx.fillStyle = '#d3cbb9';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#9c9482';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    for (let i = 0; i < 2; i += 1) {
      const y = 34 + i * 94;
      ctx.fillStyle = '#c5bdab';
      ctx.fillRect(28, y, w - 56, 78);
      ctx.strokeStyle = '#8b8372';
      ctx.lineWidth = 3;
      ctx.strokeRect(28, y, w - 56, 78);
      if (i === 0) {
        ctx.fillStyle = '#dad3c4';
        ctx.fillRect(42, y + 18, w - 84, 34);
        ctx.strokeRect(42, y + 18, w - 84, 34);
        ctx.fillStyle = '#52565c';
        ctx.font = 'bold 13px Arial, sans-serif';
        ctx.fillText('CD-ROM 2X', 52, y + 40);
        ctx.fillStyle = '#75787e';
        ctx.fillRect(w - 92, y + 58, 34, 10);
      } else {
        ctx.fillStyle = '#2d2b28';
        ctx.fillRect(46, y + 32, w - 92, 12);
        ctx.fillStyle = '#242320';
        ctx.fillRect(w * 0.5 - 24, y + 26, 48, 24);
      }
    }

    const fy = 244;
    ctx.fillStyle = '#c4bcab';
    ctx.fillRect(72, fy, w - 144, 58);
    ctx.strokeStyle = '#837b6b';
    ctx.strokeRect(72, fy, w - 144, 58);
    ctx.fillStyle = '#272624';
    ctx.fillRect(92, fy + 22, w - 184, 10);
    ctx.fillStyle = '#e5ded0';
    ctx.fillRect(w - 122, fy + 38, 28, 12);
    ctx.fillStyle = '#5d8a4b';
    ctx.fillRect(102, fy + 40, 14, 7);

    const py = 336;
    ctx.fillStyle = '#bfb7a5';
    ctx.fillRect(32, py, w - 64, 134);
    ctx.strokeStyle = '#8b8372';
    ctx.strokeRect(32, py, w - 64, 134);

    ctx.fillStyle = '#121612';
    ctx.fillRect(52, py + 24, 96, 54);
    ctx.strokeStyle = '#4f4c44';
    ctx.strokeRect(52, py + 24, 96, 54);

    ctx.fillStyle = '#e2dbd0';
    ctx.fillRect(256, py + 22, 62, 34);
    ctx.strokeRect(256, py + 22, 62, 34);
    ctx.fillStyle = '#b93628';
    ctx.fillRect(262, py + 28, 12, 22);

    ctx.fillStyle = '#d8d1c2';
    ctx.fillRect(184, py + 76, 44, 24);
    ctx.fillRect(246, py + 76, 44, 24);
    ctx.strokeRect(184, py + 76, 44, 24);
    ctx.strokeRect(246, py + 76, 44, 24);
    ctx.fillStyle = '#383630';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.fillText('TURBO', 186, py + 116);
    ctx.fillText('RESET', 248, py + 116);
    ctx.fillText('POWER', 266, py + 70);

    for (let y = 514; y < h - 42; y += 16) {
      ctx.fillStyle = '#756f62';
      ctx.fillRect(40, y, w - 80, 6);
      ctx.fillStyle = '#e2dac9';
      ctx.fillRect(40, y + 6, w - 80, 2);
    }

    ctx.fillStyle = '#253c6e';
    ctx.fillRect(52, 482, 134, 22);
    ctx.fillStyle = '#f2f6ff';
    ctx.font = 'bold 12px "Courier New", monospace';
    ctx.fillText('486DX2 · 66MHz', 60, 497);
  });
}

export function createTurboLedTexture() {
  return makeCanvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#061208';
    ctx.fillRect(0, 0, w, h);
    ctx.font = 'bold 48px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#48ff64';
    ctx.fillText('66', w * 0.5, h * 0.54);
  });
}

export function createStudyWoodTexture() {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#a4774c';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i += 1) {
      const y = (i / 240) * h;
      const tone = ((i * 19) % 24) - 12;
      ctx.strokeStyle = `rgba(${115 + tone}, ${74 + tone}, ${40 + (tone >> 1)}, 0.24)`;
      ctx.lineWidth = 1.5 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.33, y + Math.sin(i * 0.3) * 6, w * 0.66, y - Math.cos(i * 0.25) * 6, w, y);
      ctx.stroke();
    }
  });
}

/**
 * Warm Italian walnut/oak strip-parquet bedroom floor texture.
 */
export function createParquetFloorTexture() {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#875c3c';
      ctx.fillRect(0, 0, w, h);
      const rand = makePrng(33038);
      const rows = 8;
      const rh = h / rows;
      for (let r = 0; r < rows; r += 1) {
        const y = r * rh;
        const offset = (r % 2) * 128 + (r % 3) * 42;
        for (let c = -1; c < 4; c += 1) {
          const x = c * 170 + (offset % 170);
          const d = Math.floor((rand() - 0.5) * 24);
          ctx.fillStyle = `rgb(${138 + d}, ${94 + Math.floor(d * 0.7)}, ${62 + Math.floor(d * 0.5)})`;
          ctx.fillRect(x + 1, y + 1, 168, rh - 2);
          ctx.strokeStyle = 'rgba(42, 24, 14, 0.35)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, 168, rh - 2);
        }
      }
      for (let i = 0; i < 420; i += 1) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,220,180,0.05)' : 'rgba(35,18,8,0.08)';
        ctx.fillRect(rand() * w, rand() * h, 24 + rand() * 52, 2);
      }
    },
    4,
    5
  );
}

/**
 * Clean warm off-white eggshell interior bedroom wall paint (ultra-fine roller stipple, zero outdoor stucco look).
 */
export function createStudyPlasterTexture() {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#f4f1ea';
      ctx.fillRect(0, 0, w, h);
      const rand = makePrng(199402);
      for (let i = 0; i < 600; i += 1) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,252,0.03)' : 'rgba(170,162,148,0.022)';
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
    },
    3,
    3
  );
}

export function createMood2BoxTexture() {
  return makeCanvasTexture(256, 340, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, '#07141e');
    g.addColorStop(0.45, '#134658');
    g.addColorStop(0.76, '#2b8a84');
    g.addColorStop(1.0, '#091820');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Misty Friulian alpine peaks & bridge silhouette
    ctx.fillStyle = '#0c202a';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, 210);
    ctx.lineTo(54, 158);
    ctx.lineTo(118, 194);
    ctx.lineTo(184, 148);
    ctx.lineTo(256, 198);
    ctx.lineTo(256, h);
    ctx.closePath();
    ctx.fill();

    // Glowing cyan mist moon & Agana silhouette
    const mg = ctx.createRadialGradient(w * 0.5, 168, 6, w * 0.5, 168, 56);
    mg.addColorStop(0, 'rgba(165, 255, 245, 0.85)');
    mg.addColorStop(1, 'rgba(40, 180, 190, 0)');
    ctx.fillStyle = mg;
    ctx.fillRect(w * 0.5 - 60, 108, 120, 120);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '900 50px Georgia, serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#06131a';
    ctx.strokeText('MOOD II', w * 0.5, 28);
    const lg = ctx.createLinearGradient(0, 28, 0, 86);
    lg.addColorStop(0.0, '#d6fff8');
    lg.addColorStop(0.5, '#54d8c8');
    lg.addColorStop(1.0, '#1c6d78');
    ctx.fillStyle = lg;
    ctx.fillText('MOOD II', w * 0.5, 28);

    ctx.font = 'bold 17px "Courier New", monospace';
    ctx.fillStyle = '#a4f8ea';
    ctx.fillText('HAZE ON EARTH', w * 0.5, 90);

    ctx.fillStyle = 'rgba(4, 14, 20, 0.78)';
    ctx.fillRect(16, h - 46, w - 32, 30);
    ctx.fillStyle = '#d4f2f0';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText('IBM PC · 3.5" HD · VGA', w * 0.5, h - 38);
  });
}

export function createCalendar1994Texture() {
  return makeCanvasTexture(384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f5f1e6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c4bca9';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    const sky = ctx.createLinearGradient(0, 18, 0, 170);
    sky.addColorStop(0, '#467ec4');
    sky.addColorStop(1, '#c8dff4');
    ctx.fillStyle = sky;
    ctx.fillRect(18, 18, w - 36, 152);
    ctx.fillStyle = '#536c8a';
    ctx.beginPath();
    ctx.moveTo(18, 170);
    ctx.lineTo(94, 92);
    ctx.lineTo(176, 134);
    ctx.lineTo(256, 78);
    ctx.lineTo(366, 146);
    ctx.lineTo(366, 170);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#385c42';
    ctx.fillRect(18, 148, w - 36, 22);

    ctx.fillStyle = '#9c241c';
    ctx.fillRect(18, 182, w - 36, 44);
    ctx.fillStyle = '#fff9f0';
    ctx.font = 'bold 24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NOVEMBRE 1994', w * 0.5, 205);

    const days = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
    ctx.font = 'bold 16px Arial, sans-serif';
    for (let c = 0; c < 7; c += 1) {
      ctx.fillStyle = c === 6 ? '#b4261e' : '#2a2d33';
      ctx.fillText(days[c], 44 + c * 49, 250);
    }

    ctx.font = 'bold 22px Arial, sans-serif';
    for (let d = 1; d <= 30; d += 1) {
      const idx = d;
      const col = idx % 7;
      const row = Math.floor(idx / 7);
      ctx.fillStyle = col === 6 || d === 1 ? '#b4261e' : '#1f2329';
      ctx.fillText(String(d), 44 + col * 49, 290 + row * 42);
    }
  });
}

/**
 * Terracotta coppi roof tile texture for San Daniele rooftops seen from 2nd floor.
 */
export function createTerracottaRoofTexture() {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#9c4c33';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 16; r += 1) {
        const y = r * 16;
        for (let c = 0; c < 12; c += 1) {
          const x = c * 22 + (r % 2) * 5;
          const v = ((r * 23 + c * 41) & 15) - 7;
          ctx.fillStyle = `rgb(${158 + v}, ${78 + (v >> 1)}, ${52 + (v >> 1)})`;
          ctx.fillRect(x, y, 18, 15);
          ctx.fillStyle = 'rgba(42, 16, 10, 0.35)';
          ctx.fillRect(x + 17, y, 4, 16);
        }
        ctx.fillStyle = 'rgba(35, 14, 10, 0.28)';
        ctx.fillRect(0, y + 14, w, 2);
      }
    },
    4,
    3
  );
}

/**
 * Clock face texture for San Daniele del Friuli stone Campanile.
 */
export function createCampanileClockTexture() {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.fillStyle = '#ece5d4';
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#36322b';
    ctx.lineWidth = 10;
    ctx.stroke();

    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
      ctx.strokeStyle = '#24211c';
      ctx.lineWidth = i % 3 === 0 ? 7 : 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 84, cy + Math.sin(a) * 84);
      ctx.lineTo(cx + Math.cos(a) * 108, cy + Math.sin(a) * 108);
      ctx.stroke();
    }
    // Clock hands at ~10:10
    ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - 48, cy - 30);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 68, cy - 42);
    ctx.stroke();
    ctx.fillStyle = '#24211c';
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
  });
}
