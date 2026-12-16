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

/**
 * 1994 AT 486DX2 mini-tower rear steel I/O panel (PSU fan grille, IEC power, AT DIN, serial/parallel/VGA/audio, ISA slots).
 */
export function createPcRearTexture() {
  return makeCanvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b4b2ac';
    ctx.fillRect(0, 0, w, h);
    // Outer beige case lip
    ctx.strokeStyle = '#c8c0ad';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);

    // Top PSU housing + 80mm fan grille
    ctx.fillStyle = '#9b9a95';
    ctx.fillRect(18, 18, w - 36, 138);
    ctx.strokeStyle = '#4c4e52';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, w - 36, 138);
    const fx = 86;
    const fy = 86;
    ctx.fillStyle = '#26282c';
    ctx.beginPath();
    ctx.arc(fx, fy, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b4b6ba';
    ctx.lineWidth = 2;
    for (const r of [14, 26, 38]) {
      ctx.beginPath();
      ctx.arc(fx, fy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(fx - 46, fy);
    ctx.lineTo(fx + 46, fy);
    ctx.moveTo(fx, fy - 46);
    ctx.lineTo(fx, fy + 46);
    ctx.stroke();

    // IEC AC socket + red 230V voltage selector
    ctx.fillStyle = '#1e2024';
    ctx.fillRect(156, 46, 54, 40);
    ctx.fillStyle = '#8b9098';
    ctx.fillRect(166, 62, 7, 14);
    ctx.fillRect(180, 54, 7, 14);
    ctx.fillRect(194, 62, 7, 14);
    ctx.fillStyle = '#a62822';
    ctx.fillRect(168, 102, 32, 18);
    ctx.fillStyle = '#f2eadc';
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('230V', 184, 115);

    // AT 5-pin DIN keyboard port + serial COM1/COM2 + parallel LPT1
    ctx.fillStyle = '#24262b';
    ctx.beginPath();
    ctx.arc(54, 198, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#60646b';
    ctx.stroke();
    ctx.fillStyle = '#33363c';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.fillText('KB', 54, 224);

    // 7 horizontal ISA/VLB expansion slot brackets (VGA blue DE-15, SoundBlaster 16 jacks, gameport)
    for (let i = 0; i < 7; i += 1) {
      const sy = 248 + i * 32;
      ctx.fillStyle = i === 1 || i === 3 || i === 4 ? '#aeb2b8' : '#969a9f';
      ctx.fillRect(36, sy, 184, 24);
      ctx.strokeStyle = '#5c6066';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(36, sy, 184, 24);
      if (i === 1) {
        // Blue VGA DE-15 port
        ctx.fillStyle = '#224a8f';
        ctx.fillRect(62, sy + 5, 42, 14);
        ctx.fillStyle = '#1b1d21';
        ctx.fillRect(67, sy + 8, 32, 8);
      } else if (i === 3) {
        // Parallel DB-25 magenta/beige + COM1 DB-9
        ctx.fillStyle = '#7e3b68';
        ctx.fillRect(54, sy + 5, 64, 14);
        ctx.fillStyle = '#2a6b62';
        ctx.fillRect(136, sy + 5, 36, 14);
      } else if (i === 4) {
        // SoundBlaster 16: 3.5mm line/mic/spk jacks + gold DA-15 gameport
        for (let j = 0; j < 3; j += 1) {
          ctx.fillStyle = '#1d1f22';
          ctx.beginPath();
          ctx.arc(58 + j * 20, sy + 12, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#b48d3a';
        ctx.fillRect(126, sy + 5, 46, 14);
      }
    }

    // Rear lower vent slots
    ctx.fillStyle = '#3c3f44';
    for (let i = 0; i < 6; i += 1) {
      ctx.fillRect(40 + i * 28, h - 34, 18, 12);
    }
  });
}

/**
 * 1024x384 ceramic mug exterior wrap: "DILAN CJAN" character name + stylized Bonelli B&W ink portrait
 * on front (u = 0.25), clean blank handle side (u = 0.50), minimal back mark (u = 0.75).
 */
export function createDilanCjanMugTexture() {
  const cx = 256;
  const py = 46;
  const pw = 290;
  const px = cx - pw * 0.5;
  const portCx = cx;
  const portCy = py + 172;
  const rx = 104;
  const ry = 112;

  const tex = makeCanvasTexture(1024, 384, (ctx, w, h) => {
    // Warm glazed cream porcelain base
    ctx.fillStyle = '#efe9dc';
    ctx.fillRect(0, 0, w, h);

    // Subtle top & bottom crimson-ink rim bands
    ctx.fillStyle = '#9c221d';
    ctx.fillRect(0, 18, w, 9);
    ctx.fillRect(0, h - 27, w, 9);
    ctx.fillStyle = '#16171a';
    ctx.fillRect(0, 30, w, 2.5);
    ctx.fillRect(0, h - 32.5, w, 2.5);

    // Bold crimson "DILAN CJAN" masthead at top (u = 0.25 -> faces +Z front)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#b41f19';
    ctx.font = '900 42px Georgia, "Times New Roman", serif';
    ctx.fillText('DILAN CJAN', cx, py + 24);
    ctx.fillStyle = '#16171a';
    ctx.fillRect(px + 22, py + 48, pw - 44, 3);

    // Fallback Dilan Cjan portrait (upturned dark trench coat, charcoal shirt, glowing amber oil lantern)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(portCx, portCy, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();

    const bgG = ctx.createRadialGradient(portCx + 42, portCy + 28, 10, portCx, portCy, ry * 1.15);
    bgG.addColorStop(0.0, '#f4ba62');
    bgG.addColorStop(0.38, '#385266');
    bgG.addColorStop(1.0, '#0c1622');
    ctx.fillStyle = bgG;
    ctx.fillRect(portCx - rx, portCy - ry, rx * 2, ry * 2);

    // Dark brown/charcoal trench coat with upturned wide collar
    ctx.fillStyle = '#1b1817';
    ctx.beginPath();
    ctx.moveTo(portCx - 110, portCy + 118);
    ctx.quadraticCurveTo(portCx - 80, portCy + 46, portCx - 30, portCy + 34);
    ctx.lineTo(portCx + 28, portCy + 34);
    ctx.quadraticCurveTo(portCx + 76, portCy + 48, portCx + 106, portCy + 118);
    ctx.closePath();
    ctx.fill();
    // Dark charcoal open-collar shirt (matches comic Dilan Cjan)
    ctx.fillStyle = '#333134';
    ctx.beginPath();
    ctx.moveTo(portCx - 24, portCy + 38);
    ctx.lineTo(portCx + 20, portCy + 38);
    ctx.lineTo(portCx - 2, portCy + 102);
    ctx.closePath();
    ctx.fill();
    // Upturned trench lapels catching lantern glow
    ctx.strokeStyle = '#9c7852';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(portCx - 32, portCy + 26);
    ctx.lineTo(portCx - 16, portCy + 64);
    ctx.moveTo(portCx + 26, portCy + 26);
    ctx.lineTo(portCx + 12, portCy + 64);
    ctx.stroke();

    // 3/4 profile head + tousled dark hair
    ctx.fillStyle = '#e5cfb4';
    ctx.beginPath();
    ctx.ellipse(portCx - 8, portCy - 14, 32, 42, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#181414';
    ctx.beginPath();
    ctx.moveTo(portCx - 42, portCy - 16);
    ctx.quadraticCurveTo(portCx - 46, portCy - 60, portCx - 10, portCy - 66);
    ctx.quadraticCurveTo(portCx + 26, portCy - 64, portCx + 32, portCy - 16);
    ctx.lineTo(portCx + 22, portCy - 26);
    ctx.quadraticCurveTo(portCx, portCy - 44, portCx - 30, portCy - 28);
    ctx.closePath();
    ctx.fill();

    // Warm glowing oil lantern at right side of medallion
    ctx.fillStyle = '#ffd67a';
    ctx.beginPath();
    ctx.ellipse(portCx + 54, portCy + 38, 12, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#151518';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(portCx + 40, portCy + 16, 28, 44);
    ctx.restore();

    ctx.strokeStyle = '#141518';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(portCx, portCy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Clean back publisher stamp centered at u = 0.75 (x = 768)
    ctx.fillStyle = '#18181b';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText('FRIÛL COMICS', 768, h * 0.5);
  });

  // Composite actual Dilan Cjan portrait crop from shipped comic cover art in browser runtime
  if (typeof Image !== 'undefined' && tex?.image?.getContext) {
    let disposed = false;
    tex.addEventListener?.('dispose', () => {
      disposed = true;
    });
    const base = (import.meta?.env?.BASE_URL || './').replace(/\/?$/, '/');
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (disposed) return;
      const ctx = tex.image.getContext('2d');
      if (!ctx || !img.naturalWidth || !img.naturalHeight) return;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(portCx, portCy, rx - 1.5, ry - 1.5, 0, 0, Math.PI * 2);
      ctx.clip();
      const sx = img.naturalWidth * 0.54;
      const sy = img.naturalHeight * 0.40;
      const sw = img.naturalWidth * 0.42;
      const sh = img.naturalHeight * 0.36;
      ctx.drawImage(img, sx, sy, sw, sh, portCx - rx, portCy - ry, rx * 2, ry * 2);
      ctx.restore();
      ctx.strokeStyle = '#141518';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(portCx, portCy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      tex.needsUpdate = true;
    };
    img.src = `${base}assets/comic/cover.webp`;
  }
  return tex;
}

/**
 * Empty ceramic mug interior bottom with dried hot-cocoa ring & light cocoa-powder sediment.
 */
export function createCocoaBottomTexture() {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const baseG = ctx.createRadialGradient(cx, cy, 12, cx, cy, 128);
    baseG.addColorStop(0.0, '#efe7d8');
    baseG.addColorStop(0.76, '#e2d7c5');
    baseG.addColorStop(1.0, '#c8b9a3');
    ctx.fillStyle = baseG;
    ctx.fillRect(0, 0, w, h);

    // Faint dried hot-cocoa film & outer meniscus ring
    const cocoaG = ctx.createRadialGradient(cx + 6, cy - 4, 18, cx + 6, cy - 4, 96);
    cocoaG.addColorStop(0.0, 'rgba(116, 74, 46, 0.14)');
    cocoaG.addColorStop(0.68, 'rgba(104, 62, 36, 0.24)');
    cocoaG.addColorStop(0.84, 'rgba(84, 46, 24, 0.58)');
    cocoaG.addColorStop(0.95, 'rgba(96, 56, 32, 0.22)');
    cocoaG.addColorStop(1.0, 'rgba(96, 56, 32, 0.0)');
    ctx.fillStyle = cocoaG;
    ctx.beginPath();
    ctx.arc(cx + 6, cy - 4, 96, 0, Math.PI * 2);
    ctx.fill();

    // Fine dried cocoa-powder speckles settled at the bottom
    const rand = makePrng(9407);
    for (let i = 0; i < 160; i += 1) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * 86;
      const sx = cx + 5 + Math.cos(ang) * rad;
      const sy = cy - 4 + Math.sin(ang) * rad;
      ctx.fillStyle = `rgba(74, 38, 19, ${0.22 + rand() * 0.36})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 0.8 + rand() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/**
 * Empty ceramic mug interior wall with subtle dried hot-cocoa tidemark ring near the lower rim.
 */
export function createCocoaWallTexture() {
  return makeCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ece5d7';
    ctx.fillRect(0, 0, w, h);
    // Faint warm cocoa dried tidemark around lower third (y ~ 72..92)
    for (let x = 0; x < w; x += 2) {
      const wave = Math.sin((x / w) * Math.PI * 4) * 3.5 + Math.cos((x / w) * Math.PI * 6 + 1.1) * 1.8;
      const y = 84 + wave;
      ctx.fillStyle = 'rgba(104, 62, 36, 0.34)';
      ctx.fillRect(x, y, 2, 3.5);
      ctx.fillStyle = 'rgba(122, 78, 48, 0.14)';
      ctx.fillRect(x, y + 3, 2, h - y);
    }
  });
}

/**
 * Framed vintage Friulian Prealps mountain landscape print for the back study wall.
 */
export function createAlpsPrintTexture() {
  return makeCanvasTexture(512, 384, (ctx, w, h) => {
    // Cream gallery mat border
    ctx.fillStyle = '#e5ddcb';
    ctx.fillRect(0, 0, w, h);

    const mx = 34;
    const my = 32;
    const pw = w - mx * 2;
    const ph = h - my * 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(mx, my, pw, ph);
    ctx.clip();

    // Warm autumn alpine sky gradient
    const sky = ctx.createLinearGradient(0, my, 0, my + ph * 0.68);
    sky.addColorStop(0.0, '#2c5478');
    sky.addColorStop(0.55, '#6b9ab8');
    sky.addColorStop(1.0, '#e6c9a2');
    ctx.fillStyle = sky;
    ctx.fillRect(mx, my, pw, ph);

    // Distant sunlit snow-capped Julian/Carnic peaks
    const drawRidge = (pts, fill) => {
      ctx.beginPath();
      ctx.moveTo(mx, my + ph);
      for (const [rx, ry] of pts) {
        ctx.lineTo(mx + rx * pw, my + ry * ph);
      }
      ctx.lineTo(mx + pw, my + ph);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    drawRidge(
      [[0.0, 0.56], [0.14, 0.34], [0.27, 0.44], [0.43, 0.22], [0.58, 0.40], [0.74, 0.26], [0.89, 0.41], [1.0, 0.35]],
      '#6f87a1'
    );
    // Crisp sunlit snow facets on peak ridges
    ctx.fillStyle = '#f2ede3';
    for (const [px, py, sx, sy] of [
      [0.43, 0.22, 0.08, 0.14],
      [0.74, 0.26, 0.07, 0.12],
      [0.14, 0.34, 0.06, 0.10],
    ]) {
      ctx.beginPath();
      ctx.moveTo(mx + px * pw, my + py * ph);
      ctx.lineTo(mx + (px + sx) * pw, my + (py + sy) * ph);
      ctx.lineTo(mx + (px + sx * 0.25) * pw, my + (py + sy * 0.85) * ph);
      ctx.closePath();
      ctx.fill();
    }

    // Mid-distance forested Prealps ridge
    drawRidge(
      [[0.0, 0.68], [0.18, 0.52], [0.36, 0.62], [0.56, 0.48], [0.76, 0.58], [0.92, 0.50], [1.0, 0.58]],
      '#3c5a4b'
    );
    // Foreground sunlit moraine meadow & silver-fir silhouettes
    drawRidge(
      [[0.0, 0.80], [0.25, 0.72], [0.55, 0.78], [0.82, 0.70], [1.0, 0.76]],
      '#526e44'
    );
    ctx.fillStyle = '#243c2c';
    for (const [tx, ty, th] of [
      [0.12, 0.79, 0.15], [0.16, 0.81, 0.12], [0.82, 0.76, 0.17], [0.87, 0.79, 0.13],
    ]) {
      ctx.beginPath();
      ctx.moveTo(mx + tx * pw, my + (ty - th) * ph);
      ctx.lineTo(mx + (tx - 0.025) * pw, my + (ty + 0.05) * ph);
      ctx.lineTo(mx + (tx + 0.025) * pw, my + (ty + 0.05) * ph);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = '#6c5a44';
    ctx.lineWidth = 2;
    ctx.strokeRect(mx, my, pw, ph);
  });
}
