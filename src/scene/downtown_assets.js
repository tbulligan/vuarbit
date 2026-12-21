import * as THREE from 'three';
import { createPrng, makeCanvasTexture } from './scene_utils.js';
import { DOWNTOWN_BUS_ROUTES } from './downtown_math.js';

/**
 * Procedural CanvasTextures for P8 Downtown & Bus Stop (1990s Italian street).
 * 100% deterministic, CSP-safe, zero external image/font fetches.
 */

const makePrng = createPrng;

export function createPiasentinaSidewalkTexture() {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#8b8a85';
      ctx.fillRect(0, 0, w, h);
      const rand = makePrng(19950501);

      const cols = 4;
      const rows = 4;
      const cw = w / cols;
      const ch = h / rows;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const offsetX = (r % 2) * (cw * 0.5);
          const x = (c * cw + offsetX) % w;
          const y = r * ch;
          const shade = 128 + Math.floor(rand() * 24);
          ctx.fillStyle = `rgb(${shade}, ${shade - 1}, ${shade - 4})`;
          ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
          if (x + cw > w) {
            ctx.fillRect(0, y + 2, x + cw - w - 2, ch - 4);
          }
        }
      }

      // Subtle Friulian Piasentina calcite flecks & veins
      for (let i = 0; i < 1600; i += 1) {
        const light = rand() > 0.45;
        ctx.fillStyle = light ? 'rgba(222,218,208,0.16)' : 'rgba(62,60,58,0.18)';
        ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1 + rand() * 2);
      }
      ctx.strokeStyle = 'rgba(218,214,205,0.18)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 24; i += 1) {
        const x0 = rand() * w;
        const y0 = rand() * h;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + (rand() - 0.5) * 60, y0 + (rand() - 0.5) * 35);
        ctx.stroke();
      }
    },
    3,
    18
  );
}

export function createUrbanAsphaltTexture() {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#36393f';
      ctx.fillRect(0, 0, w, h);
      const rand = makePrng(33100);

      for (let i = 0; i < 6500; i += 1) {
        const g = 38 + Math.floor(rand() * 34);
        ctx.fillStyle = `rgb(${g}, ${g + 1}, ${g + 3})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }

      // Subtle longitudinal tire wear bands in both lanes
      const wearGrad = ctx.createLinearGradient(0, 0, w, 0);
      wearGrad.addColorStop(0.0, 'rgba(0,0,0,0.12)');
      wearGrad.addColorStop(0.24, 'rgba(255,255,255,0.03)');
      wearGrad.addColorStop(0.5, 'rgba(0,0,0,0.04)');
      wearGrad.addColorStop(0.76, 'rgba(255,255,255,0.03)');
      wearGrad.addColorStop(1.0, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = wearGrad;
      ctx.fillRect(0, 0, w, h);

      // Curbside edge gutters
      ctx.fillStyle = '#292c31';
      ctx.fillRect(0, 0, 14, h);
      ctx.fillRect(w - 14, 0, 14, h);

      // Dashed white Italian center lane divider
      ctx.fillStyle = '#d7dad2';
      ctx.fillRect(w * 0.5 - 5, 36, 10, 170);
      ctx.fillRect(w * 0.5 - 5, 292, 10, 170);
    },
    1,
    18
  );
}

/**
 * Compact 1994 downtown ATM printed paper timetable sheet (mounted in a slim 0.30 x 0.42 m plexiglass frame).
 * Realistic small tabular print (~2.5-3.5 mm digits) requiring 0.20-0.35 m close-up focus.
 */
export function createTimetableTexture() {
  return makeCanvasTexture(1024, 1440, (ctx, w, h) => {
    ctx.fillStyle = '#f0ece1';
    ctx.fillRect(0, 0, w, h);

    // Subtle paper grain border
    ctx.strokeStyle = '#c8c1b0';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    // Compact 1994 downtown ATM top header
    ctx.fillStyle = '#183d73';
    ctx.fillRect(22, 22, w - 44, 108);
    ctx.fillStyle = '#de6614';
    ctx.fillRect(22, 122, w - 44, 10);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px Arial, Helvetica, sans-serif';
    ctx.fillText('ATM UDINE · ORARIO FERMATA', 40, 68);
    ctx.font = 'bold 26px Arial, Helvetica, sans-serif';
    ctx.fillStyle = '#ffd17a';
    ctx.fillText('PIAZZA I° MAGGIO (PORTICI) — INVERNALE 1994/95', 40, 108);

    const rows = [
      ['06: 20 40 | 07: 05 17 29 41 53 | 08: 05 17 29 41 53', '12: 12 24 36 48 | 13: 00 12 24 36 48 | 18: 04 16 28 40 52'],
      ['06: 30 50 | 07: 10 25 40 55 | 08: 10 25 40 55', '12: 10 25 40 55 | 13: 10 25 40 55 | 18: 10 25 40 55'],
      ['06: 28 48 | 07: 08 28 48 | 08: 08 28 48', '12: 12 32 52 | 13: 12 32 52 | 18: 06 26 46'],
      ['06: 34 54 | 07: 14 34 54 | 08: 14 34 54', '12: 18 38 58 | 13: 18 38 58 | 18: 15 35 55'],
      ['06: 33 48 | 07: 03 18 33 48 | 08: 03 18 33 48', '12: 03 18 33 48 | 13: 03 18 33 48 | 18: 03 18 33 48'],
      ['06: 27 42 | 07: 12 27 42 57 | 08: 12 27 42 57', '12: 10 25 40 55 | 13: 10 25 40 55 | 18: 12 27 42 57'],
    ];
    const badgeColors = ['#d95c14', '#1d5fa7', '#2b7a4b', '#8d3b72', '#c0392b', '#2e597a'];

    let y = 154;
    const rowH = 196;
    for (let i = 0; i < DOWNTOWN_BUS_ROUTES.length; i += 1) {
      const route = DOWNTOWN_BUS_ROUTES[i];
      ctx.fillStyle = i % 2 === 0 ? '#faf7ef' : '#eae5d8';
      ctx.fillRect(24, y, w - 48, rowH - 10);
      ctx.strokeStyle = '#bcb5a4';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, y, w - 48, rowH - 10);

      // Compact route badge
      ctx.fillStyle = badgeColors[i % badgeColors.length];
      ctx.fillRect(36, y + 14, 68, 68);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 48px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(route.line, 70, y + 65);
      ctx.textAlign = 'left';

      // Destination & via line
      ctx.fillStyle = '#141a24';
      ctx.font = 'bold 28px Arial, Helvetica, sans-serif';
      ctx.fillText(route.dest, 118, y + 42);
      ctx.fillStyle = '#485264';
      ctx.font = '20px Arial, Helvetica, sans-serif';
      ctx.fillText(route.via, 118, y + 72);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#8b3e12';
      ctx.font = 'bold 20px Arial, Helvetica, sans-serif';
      ctx.fillText(`FERIALE: OGNI ${route.freqMin}'`, w - 40, y + 42);
      ctx.fillStyle = '#4f5a6b';
      ctx.font = '18px Arial, Helvetica, sans-serif';
      ctx.fillText('FESTIVO: 30\' · ULT. 20:45', w - 40, y + 70);
      ctx.textAlign = 'left';

      // Dense small-print tabular departures
      ctx.strokeStyle = '#d4cebe';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(36, y + 92);
      ctx.lineTo(w - 36, y + 92);
      ctx.stroke();

      ctx.fillStyle = '#181e28';
      ctx.font = '600 22px "Courier New", monospace';
      ctx.fillText(rows[i][0], 38, y + 128);
      ctx.fillText(rows[i][1], 38, y + 162);

      y += rowH;
    }

    // Fine-print fare & notice footer
    ctx.fillStyle = '#183d73';
    ctx.fillRect(24, h - 98, w - 48, 74);
    ctx.fillStyle = '#f6f3e8';
    ctx.font = 'bold 21px Arial, Helvetica, sans-serif';
    ctx.fillText('BIGLIETTO URBANO 60 MIN: L. 1.200 — RIVENDITE: TABACCHERIA / EDICOLA', 40, h - 66);
    ctx.font = '18px Arial, Helvetica, sans-serif';
    ctx.fillStyle = '#d0ddf0';
    ctx.fillText('OBLITERARE ALLA SALITA · CORSA SEMPLICE VALIDA SU TUTTE LE LINEE URBANE', 40, h - 38);
  });
}

/**
 * Pickable folded pocket timetable + 1990s yellow-orange ATM paper bus ticket resting on the bench.
 */
export function createPocketTimetableTexture() {
  return makeCanvasTexture(768, 512, (ctx, w, h) => {
    ctx.fillStyle = '#efe9d8';
    ctx.fillRect(0, 0, w, h);

    // Center fold shadow
    const fold = ctx.createLinearGradient(w * 0.47, 0, w * 0.53, 0);
    fold.addColorStop(0, 'rgba(0,0,0,0)');
    fold.addColorStop(0.5, 'rgba(40,34,26,0.22)');
    fold.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fold;
    ctx.fillRect(w * 0.47, 0, w * 0.06, h);

    // Left panel: Pocket guide cover
    ctx.fillStyle = '#1a427c';
    ctx.fillRect(18, 18, w * 0.5 - 32, 92);
    ctx.fillStyle = '#e56c18';
    ctx.fillRect(18, 102, w * 0.5 - 32, 10);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px Arial, Helvetica, sans-serif';
    ctx.fillText('ATM UDINE', 34, 58);
    ctx.font = 'bold 20px Arial, Helvetica, sans-serif';
    ctx.fillStyle = '#ffd07a';
    ctx.fillText('ORARIO TASCABILE', 34, 88);

    ctx.fillStyle = '#1d2430';
    ctx.font = 'bold 20px Arial, Helvetica, sans-serif';
    ctx.fillText('PIAZZA I° MAGGIO', 34, 152);
    ctx.font = '17px "Courier New", monospace';
    const lines = [
      '1  STAZIONE FS   12\'',
      '2  FELETTO U.    15\'',
      '3  PADERNO       15\'',
      '7  GODIA         20\'',
      '8  LUMIGNACCO    20\'',
      '9  RIZZI FIERA   15\'',
    ];
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], 34, 194 + i * 34);
    }

    // Fine-print footnote on left panel
    ctx.fillStyle = '#4f5866';
    ctx.font = '14px Arial, Helvetica, sans-serif';
    ctx.fillText('VALIDO LUN-SAB 06:15 - 20:45', 34, 434);
    ctx.fillText('INFORMAZIONI: PORTICI I MAGGIO', 34, 458);

    // Right panel: Tucked 1990s yellow-orange paper bus ticket
    ctx.fillStyle = '#f6cb52';
    ctx.fillRect(w * 0.5 + 26, 36, w * 0.5 - 52, 236);
    ctx.strokeStyle = '#c45b18';
    ctx.lineWidth = 4;
    ctx.strokeRect(w * 0.5 + 32, 42, w * 0.5 - 64, 224);

    ctx.fillStyle = '#b94412';
    ctx.font = 'bold 24px Arial, Helvetica, sans-serif';
    ctx.fillText('BIGLIETTO URBANO', w * 0.5 + 52, 84);
    ctx.fillStyle = '#1a1e24';
    ctx.font = 'bold 34px Arial, Helvetica, sans-serif';
    ctx.fillText('L. 1.200', w * 0.5 + 52, 134);
    ctx.font = '18px Arial, Helvetica, sans-serif';
    ctx.fillText('VALIDO 60 MINUTI', w * 0.5 + 52, 170);
    ctx.font = '16px "Courier New", monospace';
    ctx.fillStyle = '#403428';
    ctx.fillText('SERIE UD-94  N. 418207', w * 0.5 + 52, 208);
    ctx.fillText('CONVALIDARE A BORDO', w * 0.5 + 52, 240);

    // Lower right panel: mini schematic route strip
    ctx.strokeStyle = '#183f78';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + 42, 344);
    ctx.lineTo(w - 42, 344);
    ctx.stroke();
    const stops = ['STAZ. FS', 'I MAGGIO', 'CHIAVRIS', 'RIZZI'];
    for (let i = 0; i < stops.length; i += 1) {
      const sx = w * 0.5 + 54 + i * 84;
      ctx.fillStyle = i === 1 ? '#e06716' : '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, 344, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1c2430';
      ctx.font = i === 1 ? 'bold 14px Arial, sans-serif' : '13px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(stops[i], sx, 374);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4a5260';
    ctx.font = '15px Arial, Helvetica, sans-serif';
    ctx.fillText('FERMATA CORRENTE: PIAZZA I° MAGGIO', w * 0.5 + 36, 434);
    ctx.fillText('LINEE IN TRANSITO: 1 · 2 · 3 · 7 · 8 · 9', w * 0.5 + 36, 460);
  });
}

/**
 * Pre-baked warm-amber flip-dot / illuminated route matrix textures calibrated to authentic 1994 proportions.
 */
export function createBusRouteDisplayTextures() {
  return DOWNTOWN_BUS_ROUTES.map((route) =>
    makeCanvasTexture(512, 128, (ctx, w, h) => {
      ctx.fillStyle = '#0d0e11';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#2a2b30';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, w - 8, h - 8);

      // Left route number box (calibrated ~21 cm tall on 1.38x0.32 m bus fascia)
      ctx.fillStyle = '#19140a';
      ctx.fillRect(14, 14, 108, h - 28);
      ctx.fillStyle = '#ffbc38';
      ctx.font = 'bold 82px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(route.line, 68, h * 0.54);

      ctx.fillStyle = '#332b18';
      ctx.fillRect(128, 16, 4, h - 32);

      // Destination text (~8.5 cm tall — authentic 1994 Ameli/Cavisedo flip-dot legibility)
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffc754';
      ctx.font = 'bold 34px Arial, Helvetica, sans-serif';
      ctx.fillText(route.dest, 146, 52);

      ctx.fillStyle = '#dda038';
      ctx.font = 'bold 18px Arial, Helvetica, sans-serif';
      ctx.fillText('PIAZZA I MAGGIO', 146, 92);

      // Authentic flip-dot grid mask
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      for (let gx = 10; gx < w - 10; gx += 5) {
        ctx.fillRect(gx, 10, 1, h - 20);
      }
      for (let gy = 10; gy < h - 10; gy += 5) {
        ctx.fillRect(10, gy, w - 20, 1);
      }
    })
  );
}

export function createFermataSignTexture() {
  return makeCanvasTexture(256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#e7a922';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1c3e75';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = '#1c3e75';
    ctx.fillRect(14, 14, w - 28, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FERMATA', w * 0.5, 62);

    // Bus pictogram box
    ctx.fillStyle = '#1c3e75';
    ctx.fillRect(72, 104, 112, 82);
    ctx.fillStyle = '#f2ede0';
    ctx.fillRect(84, 116, 88, 34);
    ctx.fillStyle = '#ffd25a';
    ctx.fillRect(86, 162, 16, 12);
    ctx.fillRect(154, 162, 16, 12);

    ctx.fillStyle = '#141a24';
    ctx.font = 'bold 24px Arial, Helvetica, sans-serif';
    ctx.fillText('PIAZZA I° MAGGIO', w * 0.5, 224);

    ctx.fillStyle = '#1c3e75';
    ctx.fillRect(28, 246, w - 56, 3);

    ctx.fillStyle = '#141a24';
    ctx.font = 'bold 38px Arial, Helvetica, sans-serif';
    ctx.fillText('1 · 2 · 3', w * 0.5, 298);
    ctx.fillText('7 · 8 · 9', w * 0.5, 346);
  });
}

export function createStreetPlaqueTexture() {
  return makeCanvasTexture(512, 192, (ctx, w, h) => {
    ctx.fillStyle = '#ebe6da';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3c3a35';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 22, w - 44, h - 44);

    ctx.fillStyle = '#252420';
    ctx.textAlign = 'center';
    ctx.font = '600 22px Georgia, serif';
    ctx.fillText('COMUNE DI UDINE', w * 0.5, 62);
    ctx.font = 'bold 48px Georgia, serif';
    ctx.fillText('PIAZZA I° MAGGIO', w * 0.5, 128);
  });
}

export function createTabacchiSignTexture() {
  return makeCanvasTexture(128, 192, (ctx, w, h) => {
    ctx.fillStyle = '#153a7a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 118px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('T', w * 0.5, 134);
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('TABACCHI', w * 0.5, 168);
  });
}

export function createGraniteCurbTexture(repeatX = 64, repeatY = 1) {
  return makeCanvasTexture(
    256,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#a49f95';
      ctx.fillRect(0, 0, w, h);
      const rand = makePrng(441994);
      for (let i = 0; i < 420; i += 1) {
        const light = rand() > 0.45;
        ctx.fillStyle = light ? 'rgba(232,228,218,0.20)' : 'rgba(58,55,50,0.22)';
        ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2);
      }
      // Stone curb block joints + top bevel wear
      ctx.fillStyle = 'rgba(240,236,226,0.22)';
      ctx.fillRect(0, 0, w, 6);
      ctx.fillStyle = 'rgba(42,40,36,0.45)';
      ctx.fillRect(0, 0, 3, h);
      ctx.fillRect(w * 0.5, 0, 3, h);
    },
    repeatX,
    repeatY
  );
}

export function createBusBayMarkingTexture() {
  return makeCanvasTexture(256, 768, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // Clean authentic Italian Codice della Strada Art. 151 yellow BUS stop bay:
    // crisp outer bay outline, 2-tooth entry/exit zig-zags strictly inside margins, centered BUS stencil
    const paint = 'rgba(214, 162, 34, 0.80)';
    ctx.strokeStyle = paint;
    ctx.fillStyle = paint;
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'butt';

    // Outer perimeter line (open along East curb x=16, crisp 90-deg returns at ends)
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(16, 22);
    ctx.lineTo(w - 22, 22);
    ctx.lineTo(w - 22, h - 22);
    ctx.lineTo(16, h - 22);
    ctx.stroke();

    // Clean spaced diagonal zig-zag end zones (2 bold teeth, inset cleanly clear of border lines)
    ctx.lineWidth = 11;
    const drawZigZag = (yStart, yEnd) => {
      const xIn = 42;
      const xOut = w - 48;
      const dy = (yEnd - yStart) / 4;
      ctx.beginPath();
      ctx.moveTo(xIn, yStart);
      ctx.lineTo(xOut, yStart + dy);
      ctx.lineTo(xIn, yStart + dy * 2);
      ctx.lineTo(xOut, yStart + dy * 3);
      ctx.lineTo(xIn, yEnd);
      ctx.stroke();
    };
    drawZigZag(52, 228);
    drawZigZag(h - 228, h - 52);

    // Divider hairlines framing the central BUS stencil zone
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(22, 254);
    ctx.lineTo(w - 24, 254);
    ctx.moveTo(22, h - 254);
    ctx.lineTo(w - 24, h - 254);
    ctx.stroke();

    // Center "BUS" road stencil (read vertically along roadway)
    ctx.save();
    ctx.translate(w * 0.50, h * 0.50);
    ctx.rotate(-Math.PI * 0.5);
    ctx.font = 'bold 96px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BUS', 0, 0);
    ctx.restore();
  });
}

export function createPedCrossingSignTexture() {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#184b96';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#eef2f6';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    // White triangle
    ctx.fillStyle = '#f4f6f8';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 18);
    ctx.lineTo(w - 18, h - 18);
    ctx.lineTo(18, h - 18);
    ctx.closePath();
    ctx.fill();

    // Zebra bars & walking figure silhouette
    ctx.fillStyle = '#171b22';
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(34 + i * 16, h - 30, 10, 8);
    }
    ctx.beginPath();
    ctx.arc(64, 48, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#171b22';
    ctx.beginPath();
    ctx.moveTo(64, 56);
    ctx.lineTo(61, 76);
    ctx.lineTo(52, 92);
    ctx.moveTo(61, 76);
    ctx.lineTo(74, 92);
    ctx.moveTo(63, 62);
    ctx.lineTo(51, 72);
    ctx.moveTo(63, 62);
    ctx.lineTo(76, 70);
    ctx.stroke();
  });
}

export function createShopfrontTextures(kind) {
  const map = createShopfrontTexture(kind);
  const srcCanvas = map.image;
  // Color-preserving masked emissiveMap: ONLY vitrine glass, door glass, and dim sign fascia glow (zero white washout!)
  const emissiveMap = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    if (srcCanvas) {
      // Dim fascia sign illumination (keeps dark border & plaster wall completely unlit)
      ctx.save();
      ctx.globalAlpha = 0.30;
      ctx.drawImage(srcCanvas, 20, 22, 472, 90, 10, 11, 236, 45);
      ctx.restore();
      // Full-color backlit display vitrine interior
      ctx.drawImage(srcCanvas, 38, 144, 270, 274, 19, 72, 135, 137);
      // Full-color backlit entrance door upper glass & transom (keeps wooden lower door panel & threshold unlit!)
      ctx.drawImage(srcCanvas, 360, 148, 108, 200, 180, 74, 54, 100);
    }
  });
  return { map, emissiveMap };
}

function createShopfrontTexture(kind) {
  const specs = {
    tabacchi: {
      title: 'TABACCHERIA',
      sub: 'VALORI BOLLATI · BIGLIETTI ATM',
      fascia: '#1b355c',
      accent: '#f2c14e',
      wall: '#d8b68c',
      windowGlow: '#f6dca6',
    },
    bar: {
      title: 'BAR · CAFFÈ',
      sub: 'ESPRESSO · BRIOCHE · APERITIVI',
      fascia: '#4f281c',
      accent: '#f6d37b',
      wall: '#cca380',
      windowGlow: '#f8dca2',
    },
    gelateria: {
      title: 'GELATERIA',
      sub: 'GELATO ARTIGIANALE · COPPE',
      fascia: '#2a5f6e',
      accent: '#ffe29a',
      wall: '#dfd0b4',
      windowGlow: '#f9eed4',
    },
    farmacia: {
      title: 'FARMACIA',
      sub: 'ORARIO CONTINUATO · TURNO DIURNO',
      fascia: '#175c3a',
      accent: '#d8ffe6',
      wall: '#dfd5c3',
      windowGlow: '#ebf7f0',
    },
    edicola: {
      title: 'EDICOLA · LIBRI',
      sub: 'QUOTIDIANI · RIVISTE · FUMETTI',
      fascia: '#7e2620',
      accent: '#f7d57c',
      wall: '#cfa984',
      windowGlow: '#f6e2b8',
    },
    libreria: {
      title: 'CARTOLIBRERIA',
      sub: 'TESTI SCOLASTICI · CANCELLERIA',
      fascia: '#31493c',
      accent: '#f0dfad',
      wall: '#d9c4a3',
      windowGlow: '#f4dfaf',
    },
    panificio: {
      title: 'PANIFICIO · PASTICCERIA',
      sub: 'PANE FRESCO · DOLCI FRIULANI',
      fascia: '#5e361c',
      accent: '#f5d48e',
      wall: '#dcb78f',
      windowGlow: '#f8deb0',
    },
  };
  const cfg = specs[kind] || specs.bar;

  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = cfg.wall;
    ctx.fillRect(0, 0, w, h);

    // Subtle Venetian plaster texture
    const rand = makePrng(kind.charCodeAt(0) * 911 + kind.charCodeAt(1) * 37);
    for (let i = 0; i < 420; i += 1) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.06)' : 'rgba(64,48,32,0.06)';
      ctx.fillRect(rand() * w, rand() * h, 6 + rand() * 14, 4 + rand() * 10);
    }

    // Stone dado base
    ctx.fillStyle = '#7e7970';
    ctx.fillRect(0, h - 68, w, 68);
    ctx.fillStyle = '#979186';
    ctx.fillRect(0, h - 68, w, 6);

    // Sign fascia
    ctx.fillStyle = cfg.fascia;
    ctx.fillRect(18, 20, w - 36, 94);
    ctx.strokeStyle = cfg.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 26, w - 48, 82);

    ctx.fillStyle = cfg.accent;
    ctx.textAlign = 'center';
    ctx.font = 'bold 33px Georgia, serif';
    ctx.fillText(cfg.title, w * 0.5, 68);
    ctx.font = 'bold 16px Arial, Helvetica, sans-serif';
    ctx.fillStyle = '#f2ede2';
    ctx.fillText(cfg.sub, w * 0.5, 96);
    ctx.textAlign = 'left';

    // Display vitrine frame
    ctx.fillStyle = '#2d2620';
    ctx.fillRect(28, 134, 290, 294);
    const vitGrad = ctx.createLinearGradient(38, 144, 38, 418);
    vitGrad.addColorStop(0.0, '#3a2d22');
    vitGrad.addColorStop(0.24, cfg.windowGlow);
    vitGrad.addColorStop(1.0, '#d8c298');
    ctx.fillStyle = vitGrad;
    ctx.fillRect(38, 144, 270, 274);

    // Bespoke 1990s Italian shop vitrine displays (no repeating horizontal bars!)
    if (kind === 'panificio') {
      // Warm pastry shelves & woven bread baskets
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(46, 336, 254, 72);
      for (let i = 0; i < 4; i += 1) {
        const bx = 56 + i * 60;
        ctx.fillStyle = '#c4863c';
        ctx.beginPath();
        ctx.ellipse(bx + 24, 332, 24, 15, 0, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#a46428';
        ctx.fillRect(bx + 2, 332, 44, 18);
      }
      ctx.fillStyle = '#8b5732';
      ctx.fillRect(52, 258, 242, 8);
      for (let i = 0; i < 6; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#e3b26a' : '#d68f49';
        ctx.beginPath();
        ctx.arc(72 + i * 39, 248, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'edicola') {
      // Colorful magazine & comic book display grid
      const covers = ['#c93b2e', '#265c9c', '#e0a224', '#2e7d52', '#7d3a78', '#d96926'];
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 5; col += 1) {
          ctx.fillStyle = covers[(row * 5 + col) % covers.length];
          ctx.fillRect(48 + col * 51, 188 + row * 72, 42, 58);
          ctx.fillStyle = '#f6f2e8';
          ctx.fillRect(52 + col * 51, 194 + row * 72, 34, 12);
        }
      }
    } else if (kind === 'farmacia') {
      // Crisp apothecary shelving + green window cross
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(46, 176, 254, 232);
      ctx.fillStyle = '#1b8a4c';
      ctx.fillRect(158, 198, 30, 88);
      ctx.fillRect(129, 227, 88, 30);
      ctx.fillStyle = '#c6d8ce';
      ctx.fillRect(54, 324, 238, 8);
      ctx.fillRect(54, 372, 238, 8);
      const boxCols = ['#2a8858', '#3c78a8', '#d45848', '#e0b238'];
      for (let i = 0; i < 7; i += 1) {
        ctx.fillStyle = boxCols[i % boxCols.length];
        ctx.fillRect(62 + i * 32, 302, 22, 22);
        ctx.fillRect(68 + i * 31, 352, 20, 20);
      }
    } else if (kind === 'gelateria') {
      // Pastel gelato freezer counter & decorative cone poster
      ctx.fillStyle = '#e7eff2';
      ctx.fillRect(46, 314, 254, 96);
      const flavors = ['#f7d6dc', '#f4ebb0', '#b8e0ba', '#8a5c3c', '#f5c490', '#e8a8c4'];
      for (let i = 0; i < 6; i += 1) {
        ctx.fillStyle = flavors[i];
        ctx.beginPath();
        ctx.arc(70 + i * 41, 314, 18, Math.PI, 0);
        ctx.fill();
      }
      ctx.fillStyle = '#d99a56';
      ctx.beginPath();
      ctx.moveTo(154, 266);
      ctx.lineTo(192, 266);
      ctx.lineTo(173, 302);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f28aa2';
      ctx.beginPath();
      ctx.arc(173, 254, 20, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'bar') {
      // Warm espresso counter, chrome machine & hanging pendant
      ctx.fillStyle = '#5e3824';
      ctx.fillRect(44, 320, 258, 92);
      ctx.fillStyle = '#b9c2c9';
      ctx.fillRect(64, 266, 76, 54);
      ctx.fillStyle = '#333840';
      ctx.fillRect(72, 274, 60, 14);
      // Coffee cups & pastry dome
      ctx.fillStyle = '#f6f2e8';
      for (let i = 0; i < 4; i += 1) {
        ctx.fillRect(156 + i * 24, 304, 14, 16);
      }
      ctx.fillStyle = 'rgba(255,244,210,0.45)';
      ctx.beginPath();
      ctx.arc(254, 318, 28, Math.PI, 0);
      ctx.fill();
      // Warm interior pendant glow
      ctx.fillStyle = '#ffe5a0';
      ctx.beginPath();
      ctx.arc(174, 198, 16, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'tabacchi') {
      // Blue ATM ticket decal + postcard rack + neat shelves
      ctx.fillStyle = '#19407c';
      ctx.fillRect(54, 182, 92, 58);
      ctx.fillStyle = '#ffd262';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.fillText('ATM', 76, 208);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px Arial, sans-serif';
      ctx.fillText('BIGLIETTI', 62, 228);
      const packs = ['#c93b2e', '#e5b832', '#265c9c', '#2e7d52', '#dcd8cc'];
      for (let r = 0; r < 2; r += 1) {
        ctx.fillStyle = '#5d4734';
        ctx.fillRect(48, 294 + r * 58, 250, 7);
        for (let c = 0; c < 8; c += 1) {
          ctx.fillStyle = packs[(r * 3 + c) % packs.length];
          ctx.fillRect(54 + c * 30, 268 + r * 58, 22, 26);
        }
      }
    } else {
      // Cartolibreria: vertical book spines + colorful school notebooks
      const spines = ['#2e5b88', '#a83c36', '#3a7554', '#c99332', '#6e4575', '#b86234'];
      for (let r = 0; r < 2; r += 1) {
        ctx.fillStyle = '#5c4532';
        ctx.fillRect(48, 266 + r * 86, 250, 8);
        for (let b = 0; b < 11; b += 1) {
          ctx.fillStyle = spines[(r * 4 + b) % spines.length];
          const bh = 46 + ((b * 7) % 16);
          ctx.fillRect(54 + b * 22, 266 + r * 86 - bh, 17, bh);
        }
      }
    }

    // Crisp glass window mullions + diagonal reflection sheen
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(64, 396);
    ctx.lineTo(192, 162);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(106, 404);
    ctx.lineTo(222, 192);
    ctx.stroke();

    // Authentic 1990s Italian shop entrance door reaching ALL THE WAY down to the sidewalk (cuts cleanly through dado!)
    ctx.fillStyle = '#241e19';
    ctx.fillRect(342, 134, 144, h - 134);
    // Stone/marble ground threshold step flush with sidewalk
    ctx.fillStyle = '#9c968b';
    ctx.fillRect(338, h - 14, 152, 14);
    ctx.fillStyle = '#bab4a8';
    ctx.fillRect(338, h - 14, 152, 4);

    // Timber door leaf inside casing
    ctx.fillStyle = '#473628';
    ctx.fillRect(352, 144, 124, h - 158);

    // Upper glass transom + main entrance glass pane
    const doorGlassGrad = ctx.createLinearGradient(360, 148, 360, 348);
    doorGlassGrad.addColorStop(0.0, '#46382b');
    doorGlassGrad.addColorStop(0.28, cfg.windowGlow);
    doorGlassGrad.addColorStop(1.0, '#d8c39b');
    ctx.fillStyle = doorGlassGrad;
    ctx.fillRect(360, 150, 108, 34); // Transom light
    ctx.fillRect(360, 194, 108, 154); // Main door glass

    // Slim horizontal wooden door mullion & glass reflection slash (time-of-day neutral, no fixed APERTO sign)
    ctx.fillStyle = '#473628';
    ctx.fillRect(360, 266, 108, 6);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(372, 336);
    ctx.lineTo(448, 204);
    ctx.stroke();

    // Recessed molded lower wooden door panel + brass kickplate
    ctx.fillStyle = '#382a1e';
    ctx.fillRect(366, 366, 96, 104);
    ctx.strokeStyle = '#5c4736';
    ctx.lineWidth = 3;
    ctx.strokeRect(370, 370, 88, 96);
    ctx.fillStyle = '#9e844a';
    ctx.fillRect(356, h - 28, 116, 12);

    // Brass lever door handle & lock escutcheon on left stile
    ctx.fillStyle = '#c8a654';
    ctx.fillRect(355, 338, 10, 36);
    ctx.fillStyle = '#e2c26e';
    ctx.fillRect(358, 348, 24, 6);
    ctx.fillStyle = '#241e19';
    ctx.fillRect(359, 363, 3, 7);
  });
}

export function createPalazzoUpperEmissiveTexture(seed = 1) {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    const rand = makePrng(seed * 7919 + 31);
    const coords = [
      [37, 29],
      [164, 29],
      [37, 153],
      [164, 153],
    ];
    for (const [wx, wy] of coords) {
      if (rand() > 0.45) {
        const warm = rand() > 0.4 ? '#ffcf86' : '#ffe4b4';
        ctx.fillStyle = warm;
        ctx.fillRect(wx + 7, wy + 3, 38, 63);
        // Window muntin cross silhouette
        ctx.fillStyle = '#181410';
        ctx.fillRect(wx + 25, wy + 3, 2, 63);
        ctx.fillRect(wx + 7, wy + 33, 38, 2);
      }
    }
  });
}

export function createPalazzoUpperTexture(baseHex, shutterHex) {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    // Subtle plaster mottling
    const rand = makePrng(baseHex.charCodeAt(1) * 997 + 17);
    for (let i = 0; i < 900; i += 1) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.06)' : 'rgba(55,42,30,0.07)';
      ctx.fillRect(rand() * w, rand() * h, 4 + rand() * 14, 3 + rand() * 10);
    }

    // Horizontal stone stringcourses & cornice
    ctx.fillStyle = '#d8d0c0';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillRect(0, h * 0.5 - 8, w, 16);

    // Two rows × two tall Friulian shuttered windows
    const drawWindow = (wx, wy) => {
      // Stone surround & sill
      ctx.fillStyle = '#d6cec0';
      ctx.fillRect(wx - 10, wy - 10, 124, 152);
      ctx.fillRect(wx - 16, wy + 138, 136, 16);

      // Recessed dark window glass + warm wood muntins
      ctx.fillStyle = '#28303b';
      ctx.fillRect(wx + 12, wy + 4, 80, 130);
      ctx.strokeStyle = '#efe9dc';
      ctx.lineWidth = 4;
      ctx.strokeRect(wx + 14, wy + 6, 76, 126);
      ctx.beginPath();
      ctx.moveTo(wx + 52, wy + 6);
      ctx.lineTo(wx + 52, wy + 132);
      ctx.moveTo(wx + 14, wy + 68);
      ctx.lineTo(wx + 90, wy + 68);
      ctx.stroke();

      // Open Venetian wooden shutters flanking left & right
      ctx.fillStyle = shutterHex;
      ctx.fillRect(wx - 30, wy + 4, 40, 130);
      ctx.fillRect(wx + 94, wy + 4, 40, 130);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let sy = wy + 12; sy < wy + 128; sy += 10) {
        ctx.fillRect(wx - 26, sy, 32, 3);
        ctx.fillRect(wx + 98, sy, 32, 3);
      }
    };

    drawWindow(74, 58);
    drawWindow(328, 58);
    drawWindow(74, 306);
    drawWindow(328, 306);
  });
}

/**
 * Paint distant hilltop castle firmly grounded atop wooded hill,
 * with feathered horizontal alpha edges so the hillside blends seamlessly into sky & fog.
 */
export function paintCastleVistaCanvas(ctx, w, h, light) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  const isNight = light.tod === 'night';
  const isDusk = light.tod === 'dusk';

  const hillFar = isNight ? '#0a1220' : isDusk ? '#312536' : '#6f8b7d';
  const hillNear = isNight ? '#0e1819' : isDusk ? '#29302a' : '#4a6e46';
  const treeCanopy = isNight ? '#0a1212' : isDusk ? '#1f2822' : '#355632';
  const palaceBody = isNight ? '#242934' : isDusk ? '#6f5550' : '#ddd0ba';
  const palaceShadow = isNight ? '#191d26' : isDusk ? '#523e3b' : '#b7aa94';
  const roofCol = isNight ? '#1c181a' : isDusk ? '#4f2f2b' : '#964b35';
  const winGlow = isNight || isDusk ? '#f5b85c' : '#38414d';

  // Far Julian Prealps / misty ridge tapering cleanly down to plain level before plane edges (zero ghostly mid-slope alpha cut)
  ctx.fillStyle = hillFar;
  ctx.beginPath();
  ctx.moveTo(w * 0.05, h);
  ctx.quadraticCurveTo(w * 0.16, h * 0.62, w * 0.34, h * 0.64);
  ctx.quadraticCurveTo(w * 0.54, h * 0.52, w * 0.76, h * 0.64);
  ctx.quadraticCurveTo(w * 0.88, h * 0.72, w * 0.95, h);
  ctx.closePath();
  ctx.fill();

  // Palazzo del Castello & Santa Maria di Castello campanile drawn BEFORE foreground crest trees
  // so their stone foundations embed firmly into the hilltop (zero floating gap!)
  const cx = w * 0.50;
  const crestY = h * 0.49;
  const pw = 178;
  const ph = 58;

  // Stone retaining terrace wall under palace
  ctx.fillStyle = palaceShadow;
  ctx.fillRect(cx - pw * 0.56, crestY - 4, pw * 1.12, 34);

  // Symmetrical Renaissance Palazzo del Castello
  ctx.fillStyle = palaceBody;
  ctx.fillRect(cx - pw * 0.5, crestY - ph, pw, ph + 8);

  // 1990s evening/night municipal monument uplighting (warm halogen/sodium fari monumentali on facade & terrace)
  if (isNight || isDusk) {
    const upAlpha = isNight ? 0.62 : 0.34;
    const facadeWash = ctx.createLinearGradient(0, crestY + 6, 0, crestY - ph - 4);
    facadeWash.addColorStop(0.0, `rgba(255, 198, 118, ${upAlpha})`);
    facadeWash.addColorStop(0.55, `rgba(246, 178, 92, ${upAlpha * 0.55})`);
    facadeWash.addColorStop(1.0, 'rgba(230, 152, 74, 0.0)');
    ctx.fillStyle = facadeWash;
    ctx.fillRect(cx - pw * 0.5, crestY - ph, pw, ph + 8);

    // Three ground-mounted floodlight cones grazing the Renaissance facade arches
    for (const fxOff of [-0.34, 0.0, 0.34]) {
      const lx = cx + pw * fxOff;
      const cone = ctx.createRadialGradient(lx, crestY + 2, 2, lx, crestY - ph * 0.36, pw * 0.28);
      cone.addColorStop(0.0, `rgba(255, 224, 156, ${upAlpha * 0.72})`);
      cone.addColorStop(0.55, `rgba(248, 184, 96, ${upAlpha * 0.24})`);
      cone.addColorStop(1.0, 'rgba(240, 160, 74, 0.0)');
      ctx.fillStyle = cone;
      ctx.fillRect(cx - pw * 0.5, crestY - ph, pw, ph + 8);
    }

    // Warm rim wash across retaining terrace parapet
    const wallWash = ctx.createLinearGradient(0, crestY + 18, 0, crestY - 4);
    wallWash.addColorStop(0.0, 'rgba(230, 152, 74, 0.0)');
    wallWash.addColorStop(1.0, `rgba(255, 192, 108, ${upAlpha * 0.45})`);
    ctx.fillStyle = wallWash;
    ctx.fillRect(cx - pw * 0.56, crestY - 4, pw * 1.12, 22);
  }

  ctx.fillStyle = roofCol;
  ctx.beginPath();
  ctx.moveTo(cx - pw * 0.54, crestY - ph);
  ctx.lineTo(cx - pw * 0.44, crestY - ph - 18);
  ctx.lineTo(cx + pw * 0.44, crestY - ph - 18);
  ctx.lineTo(cx + pw * 0.54, crestY - ph);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = winGlow;
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 7; col += 1) {
      const wx = cx - pw * 0.42 + col * 24;
      const wy = crestY - ph + 10 + row * 21;
      ctx.fillRect(wx, wy, 10, 13);
    }
  }

  // Santa Maria di Castello bell tower grounded into left slope
  const tx = cx - 122;
  const ty = crestY + 26;
  ctx.fillStyle = palaceBody;
  ctx.fillRect(tx, ty - 74, 19, 86);
  if (isNight || isDusk) {
    const towerAlpha = isNight ? 0.58 : 0.30;
    const towerWash = ctx.createLinearGradient(0, ty, 0, ty - 76);
    towerWash.addColorStop(0.0, `rgba(255, 198, 118, ${towerAlpha})`);
    towerWash.addColorStop(0.65, `rgba(246, 176, 90, ${towerAlpha * 0.48})`);
    towerWash.addColorStop(1.0, 'rgba(232, 154, 76, 0.0)');
    ctx.fillStyle = towerWash;
    ctx.fillRect(tx, ty - 74, 19, 86);
  }
  ctx.fillStyle = roofCol;
  ctx.beginPath();
  ctx.moveTo(tx - 2, ty - 74);
  ctx.lineTo(tx + 9.5, ty - 96);
  ctx.lineTo(tx + 21, ty - 74);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = winGlow;
  ctx.fillRect(tx + 5, ty - 64, 9, 13);

  // Broad wooded castle hill rising organically out of plain (tapers flush to y=h on both sides)
  ctx.fillStyle = hillNear;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h);
  ctx.bezierCurveTo(w * 0.22, h * 0.88, w * 0.34, h * 0.50, w * 0.50, crestY + 2);
  ctx.bezierCurveTo(w * 0.66, h * 0.50, w * 0.78, h * 0.88, w * 0.92, h);
  ctx.closePath();
  ctx.fill();

  // Organic hillside cypress & oak tree crowns hugging the slope below the palace
  ctx.fillStyle = treeCanopy;
  const clusters = [
    [0.24, 0.80, 36], [0.29, 0.77, 34], [0.34, 0.71, 32], [0.38, 0.63, 28], [0.42, 0.57, 24],
    [0.46, 0.54, 20], [0.54, 0.54, 20], [0.58, 0.57, 25], [0.62, 0.64, 30], [0.67, 0.72, 34],
    [0.72, 0.78, 36], [0.77, 0.82, 34],
  ];
  for (const [fx, fy, rad] of clusters) {
    ctx.beginPath();
    ctx.arc(w * fx, h * fy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slender Friulian cypress spires flanking the castle approach
  const cypresses = [
    [0.37, 0.64, 10, 42],
    [0.41, 0.58, 9, 38],
    [0.59, 0.58, 9, 40],
    [0.64, 0.65, 11, 44],
  ];
  for (const [fx, fy, rw, rh] of cypresses) {
    ctx.beginPath();
    ctx.ellipse(w * fx, h * fy - rh * 0.4, rw, rh * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Feather only the very bottom skirt into lawn so isolated Colle del Castello hill stays crisp & solid
  ctx.globalCompositeOperation = 'destination-in';
  const vMask = ctx.createLinearGradient(0, 0, 0, h);
  vMask.addColorStop(0.0, 'rgba(0,0,0,1)');
  vMask.addColorStop(0.90, 'rgba(0,0,0,1)');
  vMask.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
