import * as THREE from 'three';
import { makeCanvasTexture } from './scene_utils.js';
import { UDINE_BUS_ROUTES } from './downtown_math.js';

/**
 * Procedural CanvasTextures for P8 Downtown Udine (Piazza Primo Maggio, 1990s).
 * 100% deterministic, CSP-safe, zero external image/font fetches.
 */

function makePrng(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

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

export function createWetStreakTexture() {
  return makeCanvasTexture(64, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, h * 0.5);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.92)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    grad.addColorStop(0.72, 'rgba(255,255,255,0.12)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(0.32, 1.0);
    ctx.beginPath();
    ctx.arc(0, 0, h * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

export function createGlowHaloTexture() {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, w * 0.48);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.45)');
    grad.addColorStop(0.68, 'rgba(255,255,255,0.10)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}

/**
 * Compact 1994 ATM Udine printed paper timetable sheet (mounted in a slim 0.30 x 0.42 m plexiglass frame).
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

    // Compact 1994 ATM Udine top header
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
    for (let i = 0; i < UDINE_BUS_ROUTES.length; i += 1) {
      const route = UDINE_BUS_ROUTES[i];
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
  return UDINE_BUS_ROUTES.map((route) =>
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

export function createShopfrontTexture(kind) {
  const specs = {
    tabacchi: {
      title: 'TABACCHERIA',
      sub: 'VALORI BOLLATI · BIGLIETTI ATM',
      fascia: '#1b355c',
      accent: '#f2c14e',
      wall: '#d8b68c',
      windowGlow: '#f6d79b',
    },
    bar: {
      title: 'BAR · CAFFÈ',
      sub: 'ESPRESSO · BRIOCHE · APERITIVI',
      fascia: '#4f281c',
      accent: '#f6d37b',
      wall: '#cca380',
      windowGlow: '#f7dca4',
    },
    gelateria: {
      title: 'GELATERIA',
      sub: 'GELATO ARTIGIANALE · COPPE',
      fascia: '#2a5f6e',
      accent: '#ffe29a',
      wall: '#dfd0b4',
      windowGlow: '#f7ead0',
    },
    farmacia: {
      title: 'FARMACIA',
      sub: 'ORARIO CONTINUATO · TURNO DIURNO',
      fascia: '#175c3a',
      accent: '#d8ffe6',
      wall: '#dfd5c3',
      windowGlow: '#e8f5ee',
    },
    edicola: {
      title: 'EDICOLA · LIBRI',
      sub: 'QUOTIDIANI · RIVISTE · FUMETTI',
      fascia: '#7e2620',
      accent: '#f7d57c',
      wall: '#cfa984',
      windowGlow: '#f4ddb0',
    },
    libreria: {
      title: 'CARTOLIBRERIA',
      sub: 'TESTI SCOLASTICI · CANCELLERIA',
      fascia: '#31493c',
      accent: '#f0dfad',
      wall: '#d9c4a3',
      windowGlow: '#f1d9a6',
    },
    panificio: {
      title: 'PANIFICIO · PASTICCERIA',
      sub: 'PANE FRESCO · DOLCI FRIULANI',
      fascia: '#5e361c',
      accent: '#f5d48e',
      wall: '#dcb78f',
      windowGlow: '#f7dca4',
    },
  };
  const cfg = specs[kind] || specs.bar;

  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = cfg.wall;
    ctx.fillRect(0, 0, w, h);

    // Stone dado base
    ctx.fillStyle = '#7b776f';
    ctx.fillRect(0, h - 68, w, 68);

    // Sign fascia
    ctx.fillStyle = cfg.fascia;
    ctx.fillRect(18, 20, w - 36, 94);
    ctx.strokeStyle = cfg.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 26, w - 48, 82);

    ctx.fillStyle = cfg.accent;
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText(cfg.title, w * 0.5, 68);
    ctx.font = 'bold 16px Arial, Helvetica, sans-serif';
    ctx.fillStyle = '#f2ede2';
    ctx.fillText(cfg.sub, w * 0.5, 96);

    // Display window + entrance door
    ctx.fillStyle = '#2d2722';
    ctx.fillRect(28, 134, 290, 294);
    ctx.fillStyle = cfg.windowGlow;
    ctx.fillRect(38, 144, 270, 274);

    // Interior warm shelves/silhouette depth
    ctx.fillStyle = 'rgba(72, 48, 28, 0.24)';
    ctx.fillRect(38, 144, 270, 56);
    for (let s = 0; s < 3; s += 1) {
      ctx.fillStyle = 'rgba(56, 38, 24, 0.36)';
      ctx.fillRect(54, 224 + s * 62, 238, 10);
    }

    // Window glass specular slash
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(64, 390);
    ctx.lineTo(188, 166);
    ctx.stroke();

    // Door frame on right
    ctx.fillStyle = '#2b241f';
    ctx.fillRect(344, 134, 140, 310);
    ctx.fillStyle = cfg.windowGlow;
    ctx.fillRect(358, 148, 112, 186);
    ctx.fillStyle = '#4b3b2d';
    ctx.fillRect(358, 344, 112, 92);
    ctx.fillStyle = '#d6b669';
    ctx.fillRect(368, 318, 10, 32);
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
 * Paint distant Castello di Udine firmly grounded atop the wooded Colle del Castello,
 * with feathered horizontal alpha edges so the hillside blends seamlessly into sky & fog.
 */
export function paintCastleVistaCanvas(ctx, w, h, light) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  const isNight = light.tod === 'night';
  const isDusk = light.tod === 'dusk';

  const hillFar = isNight ? '#0a1220' : isDusk ? '#312536' : light.tod === 'overcast' ? '#6c7a7c' : '#6f8b7d';
  const hillNear = isNight ? '#0e1819' : isDusk ? '#29302a' : light.tod === 'overcast' ? '#566a58' : '#4a6e46';
  const treeCanopy = isNight ? '#0a1212' : isDusk ? '#1f2822' : light.tod === 'overcast' ? '#435746' : '#355632';
  const palaceBody = isNight ? '#242934' : isDusk ? '#6f5550' : light.tod === 'overcast' ? '#b8b2a6' : '#ddd0ba';
  const palaceShadow = isNight ? '#191d26' : isDusk ? '#523e3b' : '#b7aa94';
  const roofCol = isNight ? '#1c181a' : isDusk ? '#4f2f2b' : '#964b35';
  const winGlow = isNight || isDusk ? (light.streetlightsOn ? '#f5b85c' : '#1b2029') : '#38414d';

  // Far Julian Prealps / misty ridge
  ctx.fillStyle = hillFar;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.72);
  ctx.quadraticCurveTo(w * 0.18, h * 0.56, w * 0.36, h * 0.64);
  ctx.quadraticCurveTo(w * 0.56, h * 0.52, w * 0.78, h * 0.62);
  ctx.lineTo(w, h * 0.66);
  ctx.lineTo(w, h);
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
  ctx.fillStyle = roofCol;
  ctx.beginPath();
  ctx.moveTo(tx - 2, ty - 74);
  ctx.lineTo(tx + 9.5, ty - 96);
  ctx.lineTo(tx + 21, ty - 74);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = winGlow;
  ctx.fillRect(tx + 5, ty - 64, 9, 13);

  // Broad wooded Colle del Castello mound overlapping the castle base cleanly
  ctx.fillStyle = hillNear;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.86);
  ctx.bezierCurveTo(w * 0.24, h * 0.82, w * 0.34, h * 0.50, w * 0.50, crestY + 2);
  ctx.bezierCurveTo(w * 0.66, h * 0.50, w * 0.76, h * 0.82, w, h * 0.86);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Organic hillside cypress & oak tree crowns hugging the slope below the palace
  ctx.fillStyle = treeCanopy;
  const clusters = [
    [0.32, 0.74, 34], [0.36, 0.65, 30], [0.40, 0.58, 26], [0.44, 0.55, 22],
    [0.56, 0.55, 22], [0.60, 0.59, 27], [0.64, 0.66, 32], [0.69, 0.75, 36],
  ];
  for (const [fx, fy, rad] of clusters) {
    ctx.beginPath();
    ctx.arc(w * fx, h * fy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft bottom blend into lawn/fog
  const fade = ctx.createLinearGradient(0, h * 0.82, 0, h);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, light.fogColor);
  ctx.fillStyle = fade;
  ctx.fillRect(0, h * 0.82, w, h * 0.18);

  // Feather left and right edges to transparent so no vertical billboard seam ever shows
  ctx.globalCompositeOperation = 'destination-in';
  const hMask = ctx.createLinearGradient(0, 0, w, 0);
  hMask.addColorStop(0.0, 'rgba(0,0,0,0)');
  hMask.addColorStop(0.14, 'rgba(0,0,0,1)');
  hMask.addColorStop(0.86, 'rgba(0,0,0,1)');
  hMask.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = hMask;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
