import { t } from '../i18n.js';

// shortcut: procedural 2.5D DDA raycaster + Canvas2D CRT phosphor/scanline overlay (no external video/WAD assets)

export const COMPUTER_FAR_CLIP = 180.0;
export const CRT_EYE_DISTANCE_M = 0.65;
export const CRT_WIDTH = 512;
export const CRT_HEIGHT = 384;

export const CRT_MODES = Object.freeze(['mood2', 'dos', 'desktop', 'standby']);

export function stepCrtMode(currentMode, direction = 1) {
  const idx = CRT_MODES.indexOf(currentMode);
  const base = idx >= 0 ? idx : 0;
  const delta = direction < 0 ? -1 : 1;
  return CRT_MODES[(base + delta + CRT_MODES.length) % CRT_MODES.length];
}

export function getCrtClickDirection(uvX) {
  const u = Number.isFinite(uvX) ? uvX : 0.5;
  return u >= 0.5 ? 'next' : 'prev';
}

const WINDOW_OUTDOOR_LUX = Object.freeze({
  sunny: 1.0,
  overcast: 0.62,
  dusk: 0.22,
  night: 0.04,
});

/**
 * Blend indoor study ambient light toward outdoor window luminance as the user walks to the
 * 2nd-floor window and looks out, driving realistic cone light adaptation vs slow rod dark adaptation.
 */
export function computeWindowAmbientLight(baseAmbient, timeOfDay, winProx = 0, winLook = 0) {
  const base = Math.max(0.03, Math.min(1.0, Number.isFinite(baseAmbient) ? baseAmbient : 0.5));
  const prox = Math.max(0, Math.min(1, Number.isFinite(winProx) ? winProx : 0));
  const look = Math.max(0, Math.min(1, Number.isFinite(winLook) ? winLook : 0));
  const outdoorLux = WINDOW_OUTDOOR_LUX[timeOfDay] ?? 1.0;
  const weight = prox * (0.35 + 0.65 * look);
  return Math.max(0.03, Math.min(1.0, base + (outdoorLux - base) * weight));
}

/**
 * Pure lighting profile for 2nd-floor San Daniele del Friuli Computer study across Time-of-Day x Desk Lamp (L).
 * Night + Lamp OFF drops room into scotopic contrast so radiant HDR CRT dominates adaptation.
 */
export function computeComputerLighting(timeOfDay, lightsOn) {
  const tod =
    timeOfDay === 'overcast' || timeOfDay === 'dusk' || timeOfDay === 'night' ? timeOfDay : 'sunny';
  const lampOn = lightsOn !== false;

  if (tod === 'sunny') {
    return {
      tod,
      lampOn,
      skyTop: '#4e93df',
      skyMid: '#98c4ee',
      skyHorizon: '#e9f2fb',
      skyGain: 2.35,
      nearHillHex: '#4f734c',
      farPeakHex: '#7c99ba',
      fogColor: '#c8def2',
      fogNear: 26,
      fogFar: 168,
      sunVisible: true,
      sunColor: '#fff1d6',
      sunInt: 3.1,
      sunPos: [-34, 21, -14],
      winColor: '#d4e8ff',
      winInt: 2.65,
      hemiSky: '#c7ddf6',
      hemiGround: '#8c775c',
      hemiInt: lampOn ? 0.62 : 0.50,
      lampInt: lampOn ? 2.6 : 0.0,
      lampEmissive: lampOn ? 3.2 : 0.0,
      streetlightsOn: false,
      neighborWindowEmissive: 0.0,
      crtEmissiveScale: 0.96,
      eyelidWindowFlux: 0.72,
    };
  }
  if (tod === 'overcast') {
    return {
      tod,
      lampOn,
      skyTop: '#7b8a99',
      skyMid: '#9aa7b4',
      skyHorizon: '#c0cad3',
      skyGain: 1.35,
      nearHillHex: '#55665a',
      farPeakHex: '#7d8a96',
      fogColor: '#a6b2bd',
      fogNear: 20,
      fogFar: 138,
      sunVisible: false,
      sunColor: '#d7e2ec',
      sunInt: 0.45,
      sunPos: [-24, 24, -22],
      winColor: '#bfd0df',
      winInt: 1.65,
      hemiSky: '#a8b7c6',
      hemiGround: '#665d52',
      hemiInt: lampOn ? 0.46 : 0.34,
      lampInt: lampOn ? 3.0 : 0.0,
      lampEmissive: lampOn ? 3.6 : 0.0,
      streetlightsOn: false,
      neighborWindowEmissive: 0.0,
      crtEmissiveScale: 1.02,
      eyelidWindowFlux: 0.44,
    };
  }
  if (tod === 'dusk') {
    return {
      tod,
      lampOn,
      skyTop: '#1c1d3d',
      skyMid: '#56395c',
      skyHorizon: '#de7345',
      skyGain: 1.05,
      nearHillHex: '#2b2732',
      farPeakHex: '#42314e',
      fogColor: '#483449',
      fogNear: 18,
      fogFar: 132,
      sunVisible: true,
      sunColor: '#ff7e42',
      sunInt: 1.15,
      sunPos: [-44, 6.2, -14],
      winColor: '#c97864',
      winInt: 0.58,
      hemiSky: '#68556e',
      hemiGround: '#382a23',
      hemiInt: lampOn ? 0.30 : 0.13,
      lampInt: lampOn ? 3.4 : 0.0,
      lampEmissive: lampOn ? 4.2 : 0.0,
      streetlightsOn: true,
      neighborWindowEmissive: 1.25,
      crtEmissiveScale: 1.08,
      eyelidWindowFlux: 0.18,
    };
  }
  return {
    tod: 'night',
    lampOn,
    skyTop: '#03060f',
    skyMid: '#070e21',
    skyHorizon: '#101d39',
    skyGain: 0.48,
    nearHillHex: '#070e1a',
    farPeakHex: '#0d182e',
    fogColor: '#070d1c',
    fogNear: 16,
    fogFar: 118,
    sunVisible: false,
    sunColor: '#6f92cc',
    sunInt: 0.025,
    sunPos: [-22, 18, -26],
    winColor: '#233b6b',
    winInt: 0.02,
    hemiSky: lampOn ? '#564b3e' : '#131d32',
    hemiGround: lampOn ? '#30251a' : '#080c14',
    hemiInt: lampOn ? 0.11 : 0.014,
    lampInt: lampOn ? 3.6 : 0.0,
    lampEmissive: lampOn ? 4.4 : 0.0,
    streetlightsOn: true,
    neighborWindowEmissive: 1.85,
    crtEmissiveScale: 1.14,
    eyelidWindowFlux: 0.04,
  };
}

// ---------------------------------------------------------------------------
// MOOD II: Haze on Earth — 1994 2.5D DDA Raycaster Attract-Mode Engine
// Map tile legend:
//   0 = open floor, 1 = brown brick, 2 = techbase olive panel, 3 = grey stone pillar,
//   4 = warning hazard door trim, 5 = open courtyard low parapet (fiery sky above!)
// ---------------------------------------------------------------------------
export const MOOD2_MAP = Object.freeze([
  '111111111111',
  '100002000001',
  '103002003001',
  '100000000001',
  '122000000441',
  '100003000001',
  '100000000001',
  '103000003001',
  '100000000001',
  '155550055551',
  '150000000051',
  '155555555551',
]);

const MAP_H = MOOD2_MAP.length;
const MAP_W = MOOD2_MAP[0].length;

function getMapTile(gx, gy) {
  if (gx < 0 || gy < 0 || gx >= MAP_W || gy >= MAP_H) return 1;
  return MOOD2_MAP[gy].charCodeAt(gx) - 48;
}

const WAYPOINTS = Object.freeze([
  { x: 1.5, y: 1.5 },
  { x: 4.2, y: 1.5 },
  { x: 4.2, y: 3.5 },
  { x: 7.6, y: 3.5 },
  { x: 7.6, y: 6.4 },
  { x: 9.5, y: 6.4 },
  { x: 9.5, y: 8.4 },
  { x: 6.3, y: 8.4 },
  { x: 6.1, y: 10.3 },
  { x: 5.3, y: 10.3 },
  { x: 5.3, y: 8.4 },
  { x: 3.6, y: 6.4 },
  { x: 3.6, y: 3.5 },
  { x: 1.5, y: 3.5 },
]);

const DEMO_LOOP_SEC = 28.0;

/**
 * Smooth closed Catmull-Rom attract-mode camera path + scripted weapon fire pulses.
 */
export function evaluateMood2Camera(timeSec) {
  const tWrap = ((Number.isFinite(timeSec) ? timeSec : 0) % DEMO_LOOP_SEC + DEMO_LOOP_SEC) % DEMO_LOOP_SEC;
  const n = WAYPOINTS.length;
  const u = (tWrap / DEMO_LOOP_SEC) * n;
  const idx = Math.floor(u) % n;
  const f = u - Math.floor(u);

  const p0 = WAYPOINTS[(idx - 1 + n) % n];
  const p1 = WAYPOINTS[idx];
  const p2 = WAYPOINTS[(idx + 1) % n];
  const p3 = WAYPOINTS[(idx + 2) % n];

  const f2 = f * f;
  const f3 = f2 * f;
  const cr = (a, b, c, d) =>
    0.5 *
    (2 * b +
      (-a + c) * f +
      (2 * a - 5 * b + 4 * c - d) * f2 +
      (-a + 3 * b - 3 * c + d) * f3);
  const crd = (a, b, c, d) =>
    0.5 *
    ((-a + c) +
      2 * (2 * a - 5 * b + 4 * c - d) * f +
      3 * (-a + 3 * b - 3 * c + d) * f2);

  let x = cr(p0.x, p1.x, p2.x, p3.x);
  let y = cr(p0.y, p1.y, p2.y, p3.y);
  // Keep camera cleanly inside open cells even near tight corners
  if (getMapTile(Math.floor(x), Math.floor(y)) !== 0) {
    x = p1.x + (p2.x - p1.x) * f;
    y = p1.y + (p2.y - p1.y) * f;
  }

  const vx = crd(p0.x, p1.x, p2.x, p3.x);
  const vy = crd(p0.y, p1.y, p2.y, p3.y);
  const baseAngle = Math.atan2(vy, vx);
  // Subtle tactical scan sway as player peeks corners
  const angle = baseAngle + Math.sin(tWrap * 1.15) * 0.24;
  const bob = Math.sin(tWrap * 9.2);

  // Scripted rhythmic shotgun bursts every 2.8 s (muzzle flash lasts 0.16 s)
  const fireCycle = tWrap % 2.8;
  const muzzleFlash = fireCycle < 0.16 ? 1.0 - fireCycle / 0.16 : 0.0;
  const recoil = fireCycle < 0.34 ? Math.sin((fireCycle / 0.34) * Math.PI) : 0.0;
  const shotsFired = Math.floor(tWrap / 2.8);
  const ammo = Math.max(8, 50 - shotsFired * 2);
  // Occasional enemy graze red pain flash at t ~ 11.4 s and 22.8 s
  const painA = Math.abs(tWrap - 11.4);
  const painB = Math.abs(tWrap - 22.8);
  const painFlash = Math.max(
    painA < 0.35 ? (1 - painA / 0.35) * 0.55 : 0,
    painB < 0.35 ? (1 - painB / 0.35) * 0.55 : 0
  );
  const health = tWrap < 11.4 ? 100 : tWrap < 22.8 ? 91 : 84;
  const armor = tWrap < 11.4 ? 100 : tWrap < 22.8 ? 94 : 88;

  return { x, y, angle, bob, muzzleFlash, recoil, painFlash, ammo, health, armor, tWrap };
}

/**
 * Pure 2D DDA grid raycast used by MOOD II renderer and deterministic unit tests.
 */
export function castMood2Ray(px, py, dirX, dirY, maxSteps = 28) {
  let mapX = Math.floor(px);
  let mapY = Math.floor(py);
  const deltaDistX = Math.abs(dirX) < 1e-6 ? 1e30 : Math.abs(1 / dirX);
  const deltaDistY = Math.abs(dirY) < 1e-6 ? 1e30 : Math.abs(1 / dirY);

  let stepX;
  let sideDistX;
  if (dirX < 0) {
    stepX = -1;
    sideDistX = (px - mapX) * deltaDistX;
  } else {
    stepX = 1;
    sideDistX = (mapX + 1.0 - px) * deltaDistX;
  }

  let stepY;
  let sideDistY;
  if (dirY < 0) {
    stepY = -1;
    sideDistY = (py - mapY) * deltaDistY;
  } else {
    stepY = 1;
    sideDistY = (mapY + 1.0 - py) * deltaDistY;
  }

  let side = 0;
  let wallType = 1;
  for (let i = 0; i < maxSteps; i += 1) {
    if (sideDistX < sideDistY) {
      sideDistX += deltaDistX;
      mapX += stepX;
      side = 0;
    } else {
      sideDistY += deltaDistY;
      mapY += stepY;
      side = 1;
    }
    const tile = getMapTile(mapX, mapY);
    if (tile > 0) {
      wallType = tile;
      break;
    }
  }

  const rawDist = side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY;
  const dist = Math.max(0.08, rawDist);
  let hitPos = side === 0 ? py + dist * dirY : px + dist * dirX;
  hitPos -= Math.floor(hitPos);
  return { dist, side, wallType, texU: hitPos };
}

// ---------------------------------------------------------------------------
// Procedural 16x16 wall textures (fast Uint8ClampedArray RGB triplets)
// ---------------------------------------------------------------------------
const TEX_SZ = 16;

function buildWallTextures() {
  const textures = {};
  const fill = (id, fn) => {
    const arr = new Uint8Array(TEX_SZ * TEX_SZ * 3);
    for (let y = 0; y < TEX_SZ; y += 1) {
      for (let x = 0; x < TEX_SZ; x += 1) {
        const [r, g, b] = fn(x, y);
        const o = (y * TEX_SZ + x) * 3;
        arr[o] = r;
        arr[o + 1] = g;
        arr[o + 2] = b;
      }
    }
    textures[id] = arr;
  };

  // 1: Damp Friulian river-stone masonry with mossy mortar seams
  fill(1, (x, y) => {
    const row = Math.floor(y / 4);
    const mortarY = y % 4 === 0;
    const mortarX = (x + (row % 2) * 4) % 8 === 0;
    if (mortarY || mortarX) return [24, 48, 46];
    const h = ((x * 37 + y * 73) ^ (row * 19)) & 15;
    return [56 + (h >> 1), 86 + h, 96 + h];
  });

  // 2: Carved misty sanctuary basalt with bioluminescent turquoise rune slits
  fill(2, (x, y) => {
    if (y === 0 || y === 15 || x === 0 || x === 15) return [28, 42, 52];
    if (y >= 5 && y <= 9 && (x === 5 || x === 10 || (y === 7 && x >= 5 && x <= 10))) {
      return [96, 245, 224];
    }
    const rib = x % 4 === 0 ? -10 : 0;
    const grain = ((x * 17 + y * 29) & 7) - 3;
    return [48 + rib + grain, 78 + rib + grain, 92 + rib + grain];
  });

  // 3: Weathered alpine slate pillar with emerald moss & mineral bands
  fill(3, (x, y) => {
    const edge = x === 0 || x === 15 || y === 0 || y === 15;
    if (edge) return [26, 38, 48];
    if (y >= 12 && ((x + y) & 1) === 0) return [42, 108, 86];
    const v = 64 + (((x * 13 + y * 41) & 15) - 7);
    return [v - 8, v + 14, v + 22];
  });

  // 4: Dark bog-oak & verdigris bronze sluice archway trim
  fill(4, (x, y) => {
    if (y >= 11 && y <= 14) {
      return ((x + y) & 4) === 0 ? [78, 198, 174] : [22, 34, 38];
    }
    const v = 54 + (y & 2 ? 8 : -5);
    return [v - 6, v + 14, v + 12];
  });

  // 5: Low mossy river-bridge parapet (top half opens to misty moonlit alpine haze sky)
  fill(5, (x, y) => {
    if (y < 7) return [0, 0, 0];
    const mortar = y % 4 === 0 || (x + (y >> 2) * 3) % 6 === 0;
    if (mortar) return [24, 46, 48];
    const h = (x * 23 + y * 47) & 15;
    return [52 + (h >> 1), 88 + h, 96 + h];
  });

  return textures;
}

const MOOD2_SPRITES = Object.freeze([
  { id: 'agana_a', kind: 'agana', baseX: 4.5, baseY: 2.3, orbitR: 0.45, phase: 0.0 },
  { id: 'agana_b', kind: 'agana', baseX: 8.6, baseY: 4.9, orbitR: 0.55, phase: 2.1 },
  { id: 'sbilf_a', kind: 'sbilf', baseX: 5.5, baseY: 8.5, orbitR: 0.60, phase: 4.0 },
  { id: 'lantern_a', kind: 'lantern', baseX: 3.1, baseY: 5.1, orbitR: 0, phase: 0 },
  { id: 'lantern_b', kind: 'lantern', baseX: 8.2, baseY: 2.1, orbitR: 0, phase: 1.5 },
  { id: 'phial', kind: 'phial', baseX: 6.4, baseY: 5.5, orbitR: 0, phase: 0 },
  { id: 'wisp_a', kind: 'wisp', baseX: 6.0, baseY: 3.4, orbitR: 1.2, phase: 0.7 },
  { id: 'wisp_b', kind: 'wisp', baseX: 4.8, baseY: 7.4, orbitR: 1.1, phase: 3.4 },
]);

/**
 * Procedural 1994 CRT screen controller rendering 512x384 sRGB canvas for Three.js CanvasTexture.
 */
export function createCrtScreenController() {
  const canvas = document.createElement('canvas');
  canvas.width = CRT_WIDTH;
  canvas.height = CRT_HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false });

  // Low-res VGA 160x100 software framebuffer for MOOD II raycaster (zero-GC ImageData)
  const RAY_W = 160;
  const RAY_H = 100;
  const rayCanvas = document.createElement('canvas');
  rayCanvas.width = RAY_W;
  rayCanvas.height = RAY_H;
  const rayCtx = rayCanvas.getContext('2d', { alpha: false });
  const rayImg = rayCtx.createImageData(RAY_W, RAY_H);
  const rayPix = rayImg.data;
  const zBuffer = new Float32Array(RAY_W);
  const wallTex = buildWallTextures();

  // Pre-rendered static scanline + RGB aperture-grille + curved corner vignette overlay
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = CRT_WIDTH;
  maskCanvas.height = CRT_HEIGHT;
  const mctx = maskCanvas.getContext('2d');
  // Subtle alternating horizontal scanlines
  mctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let y = 0; y < CRT_HEIGHT; y += 2) {
    mctx.fillRect(0, y, CRT_WIDTH, 1);
  }
  // Very fine vertical RGB phosphor aperture pitch
  for (let x = 0; x < CRT_WIDTH; x += 3) {
    mctx.fillStyle = 'rgba(255, 60, 60, 0.032)';
    mctx.fillRect(x, 0, 1, CRT_HEIGHT);
    mctx.fillStyle = 'rgba(60, 255, 90, 0.028)';
    mctx.fillRect(x + 1, 0, 1, CRT_HEIGHT);
    mctx.fillStyle = 'rgba(70, 120, 255, 0.035)';
    mctx.fillRect(x + 2, 0, 1, CRT_HEIGHT);
  }
  // Rounded curved-tube corner overscan mask & subtle edge falloff
  const vig = mctx.createRadialGradient(
    CRT_WIDTH * 0.5,
    CRT_HEIGHT * 0.5,
    CRT_HEIGHT * 0.34,
    CRT_WIDTH * 0.5,
    CRT_HEIGHT * 0.5,
    CRT_WIDTH * 0.64
  );
  vig.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
  vig.addColorStop(0.76, 'rgba(0, 0, 0, 0.10)');
  vig.addColorStop(0.93, 'rgba(0, 0, 0, 0.42)');
  vig.addColorStop(1.0, 'rgba(0, 0, 0, 0.85)');
  mctx.fillStyle = vig;
  mctx.fillRect(0, 0, CRT_WIDTH, CRT_HEIGHT);
  // Authentic rounded 4:3 CRT tube aperture corners (soft glass shadow-mask bezel)
  const cornerR = 26;
  mctx.fillStyle = '#040608';
  const corners = [
    [0, 0, cornerR, cornerR],
    [CRT_WIDTH, 0, CRT_WIDTH - cornerR, cornerR],
    [0, CRT_HEIGHT, cornerR, CRT_HEIGHT - cornerR],
    [CRT_WIDTH, CRT_HEIGHT, CRT_WIDTH - cornerR, CRT_HEIGHT - cornerR],
  ];
  for (const [cx, cy, ix, iy] of corners) {
    mctx.beginPath();
    mctx.moveTo(cx, cy);
    mctx.lineTo(ix, cy);
    mctx.quadraticCurveTo(cx, cy, cx, iy);
    mctx.closePath();
    mctx.fill();
  }

  let mode = 'mood2';
  let prevMode = 'mood2';
  let switchT = 1.0; // 0..1 transition progress (~0.28 s)
  let simTime = 0;
  let frameAccum = 0;
  let dirty = true;
  let lastLang = null;
  let lastTod = null;

  const avgColor = { r: 0.45, g: 0.25, b: 0.18 };
  const spriteOrder = MOOD2_SPRITES.map((s) => ({
    spec: s,
    wx: s.baseX,
    wy: s.baseY,
    distSq: 0,
  }));

  function setMode(nextMode) {
    if (!CRT_MODES.includes(nextMode) || nextMode === mode) return mode;
    prevMode = mode;
    mode = nextMode;
    switchT = 0.0;
    dirty = true;
    return mode;
  }

  function cycleMode(direction = 1) {
    return setMode(stepCrtMode(mode, direction));
  }

  function drawMood2Frame(tSec, lang) {
    const cam = evaluateMood2Camera(tSec);
    const dirX = Math.cos(cam.angle);
    const dirY = Math.sin(cam.angle);
    const fov = 0.68;
    const planeX = -dirY * fov;
    const planeY = dirX * fov;
    const flicker = 0.94 + 0.06 * Math.sin(tSec * 23.0) * Math.cos(tSec * 7.3);
    const flashLift = cam.muzzleFlash * 0.42;

    // 1. Sky/ceiling & floor gradient + raycasted textured walls
    for (let x = 0; x < RAY_W; x += 1) {
      const camX = (2 * x) / RAY_W - 1;
      const rdx = dirX + planeX * camX;
      const rdy = dirY + planeY * camX;
      const hit = castMood2Ray(cam.x, cam.y, rdx, rdy);
      zBuffer[x] = hit.dist;

      const lineH = Math.floor(RAY_H / hit.dist);
      const bobPx = Math.round(cam.bob * 1.4);
      const drawStart = Math.max(0, Math.floor(-lineH * 0.5 + RAY_H * 0.5 + bobPx));
      const drawEnd = Math.min(RAY_H - 1, Math.floor(lineH * 0.5 + RAY_H * 0.5 + bobPx));
      const tx = Math.min(TEX_SZ - 1, Math.floor(hit.texU * TEX_SZ));
      const tex = wallTex[hit.wallType] || wallTex[1];
      const shade = Math.min(1.25, ((hit.side === 1 ? 0.74 : 1.0) / (1.0 + hit.dist * 0.24)) * flicker + flashLift);
      const isCourtyard = hit.wallType === 5;

      // Misty alpine ceiling or twilight blue-green Haze-on-Earth sky above bridge parapet
      for (let y = 0; y < drawStart; y += 1) {
        const o = (y * RAY_W + x) * 4;
        if (isCourtyard) {
          const skyF = y / (RAY_H * 0.55);
          const haze = Math.sin(x * 0.08 + tSec * 0.7) * 14;
          rayPix[o] = Math.min(255, 22 + skyF * 48 + haze * 0.4);
          rayPix[o + 1] = Math.min(255, 58 + skyF * 116 + haze * 0.7);
          rayPix[o + 2] = Math.min(255, 92 + skyF * 110 + haze);
        } else {
          const cShade = Math.max(14, 38 - y * 0.48);
          rayPix[o] = cShade - 4;
          rayPix[o + 1] = cShade + 10;
          rayPix[o + 2] = cShade + 18;
        }
        rayPix[o + 3] = 255;
      }

      // Wall column (blended gently into blue-teal river mist at distance)
      const wallTopUnclamped = -lineH * 0.5 + RAY_H * 0.5 + bobPx;
      const mistMix = Math.min(0.45, hit.dist * 0.055);
      for (let y = drawStart; y <= drawEnd; y += 1) {
        const ty = Math.min(TEX_SZ - 1, Math.max(0, Math.floor(((y - wallTopUnclamped) / Math.max(1, lineH)) * TEX_SZ)));
        const to = (ty * TEX_SZ + tx) * 3;
        const o = (y * RAY_W + x) * 4;
        if (isCourtyard && ty < 7) {
          const skyF = Math.min(1, y / (RAY_H * 0.55));
          rayPix[o] = Math.min(255, 28 + skyF * 58);
          rayPix[o + 1] = Math.min(255, 76 + skyF * 118);
          rayPix[o + 2] = Math.min(255, 108 + skyF * 102);
        } else {
          const wr = tex[to] * shade;
          const wg = tex[to + 1] * shade;
          const wb = tex[to + 2] * shade;
          rayPix[o] = Math.min(255, wr * (1 - mistMix) + 34 * mistMix);
          rayPix[o + 1] = Math.min(255, wg * (1 - mistMix) + 86 * mistMix);
          rayPix[o + 2] = Math.min(255, wb * (1 - mistMix) + 98 * mistMix);
        }
        rayPix[o + 3] = 255;
      }

      // Wet river-slate floor with luminous cyan-emerald enchanted stream winding through mid-room
      for (let y = drawEnd + 1; y < RAY_H; y += 1) {
        const fRatio = (y - RAY_H * 0.5) / (RAY_H * 0.5);
        const rowDist = 0.52 / Math.max(0.05, fRatio);
        const fx = cam.x + rdx * rowDist;
        const fy = cam.y + rdy * rowDist;
        const inStream = fx > 4.2 && fx < 7.2 && fy > 4.6 && fy < 6.4;
        const o = (y * RAY_W + x) * 4;
        if (inStream) {
          const ripple = 0.84 + 0.16 * Math.sin(fx * 5 + tSec * 3.8);
          const fShade = Math.min(1.15, (0.95 / (1 + rowDist * 0.24)) * ripple);
          rayPix[o] = Math.min(255, 42 * fShade);
          rayPix[o + 1] = Math.min(255, 204 * fShade);
          rayPix[o + 2] = Math.min(255, 198 * fShade);
        } else {
          const checker = (Math.floor(fx * 2) + Math.floor(fy * 2)) & 1 ? 1.08 : 0.90;
          const fShade = Math.min(1.1, (0.72 / (1 + rowDist * 0.28)) * checker + flashLift * 0.30);
          rayPix[o] = Math.min(255, 42 * fShade);
          rayPix[o + 1] = Math.min(255, 68 * fShade);
          rayPix[o + 2] = Math.min(255, 76 * fShade);
        }
        rayPix[o + 3] = 255;
      }
    }

    // 2. Depth-sorted Friulian mythic billboard sprites (Aganis water-spirits, Sbilfs, willow-wisps, lanterns, mana phials)
    for (let i = 0; i < spriteOrder.length; i += 1) {
      const s = spriteOrder[i];
      const sp = s.spec;
      if (sp.kind === 'agana' || sp.kind === 'sbilf') {
        s.wx = sp.baseX + Math.cos(tSec * 1.1 + sp.phase) * sp.orbitR;
        s.wy = sp.baseY + Math.sin(tSec * 1.4 + sp.phase) * sp.orbitR;
      } else if (sp.kind === 'wisp') {
        s.wx = sp.baseX + Math.cos(tSec * 2.5 + sp.phase) * sp.orbitR;
        s.wy = sp.baseY + Math.sin(tSec * 2.1 + sp.phase) * sp.orbitR;
      } else {
        s.wx = sp.baseX;
        s.wy = sp.baseY;
      }
      const dx = s.wx - cam.x;
      const dy = s.wy - cam.y;
      s.distSq = dx * dx + dy * dy;
    }
    spriteOrder.sort((a, b) => b.distSq - a.distSq);

    const invDet = 1.0 / (planeX * dirY - dirX * planeY);
    for (let i = 0; i < spriteOrder.length; i += 1) {
      const s = spriteOrder[i];
      const sx = s.wx - cam.x;
      const sy = s.wy - cam.y;
      const transX = invDet * (dirY * sx - dirX * sy);
      const transY = invDet * (-planeY * sx + planeX * sy);
      if (transY <= 0.25 || transY > 11.0) continue;

      const screenX = Math.floor(RAY_W * 0.5 * (1 + transX / transY));
      const kind = s.spec.kind;
      const scaleH = kind === 'wisp' ? 0.34 : kind === 'phial' ? 0.30 : kind === 'lantern' ? 0.54 : kind === 'sbilf' ? 0.64 : 0.84;
      const scaleW = kind === 'wisp' ? 0.34 : kind === 'phial' ? 0.28 : kind === 'lantern' ? 0.34 : kind === 'sbilf' ? 0.54 : 0.62;
      const sprH = Math.max(2, Math.floor((RAY_H / transY) * scaleH));
      const sprW = Math.max(2, Math.floor((RAY_H / transY) * scaleW));
      const hover = kind === 'agana' || kind === 'wisp' ? Math.round(Math.sin(tSec * 4.2 + s.spec.phase) * 3) : 0;
      const vShift =
        kind === 'wisp' ? hover : Math.floor((RAY_H / transY) * (0.5 - scaleH * 0.5)) + (kind === 'agana' ? hover - 2 : 0);
      const y0 = Math.max(0, Math.floor(RAY_H * 0.5 - sprH * 0.5 + vShift));
      const y1 = Math.min(RAY_H - 1, Math.floor(RAY_H * 0.5 + sprH * 0.5 + vShift));
      const x0 = Math.max(0, Math.floor(screenX - sprW * 0.5));
      const x1 = Math.min(RAY_W - 1, Math.floor(screenX + sprW * 0.5));
      const att = Math.min(1.15, 1.0 / (1.0 + transY * 0.22));

      for (let x = x0; x <= x1; x += 1) {
        if (transY >= zBuffer[x]) continue;
        const u = (x - (screenX - sprW * 0.5)) / Math.max(1, sprW);
        for (let y = y0; y <= y1; y += 1) {
          const v = (y - (RAY_H * 0.5 - sprH * 0.5 + vShift)) / Math.max(1, sprH);
          const o = (y * RAY_W + x) * 4;
          if (kind === 'wisp') {
            const r2 = (u - 0.5) * (u - 0.5) + (v - 0.5) * (v - 0.5);
            if (r2 > 0.23) continue;
            const hot = 1.0 - r2 / 0.23;
            rayPix[o] = Math.min(255, hot > 0.55 ? (hot - 0.55) * 440 : 38);
            rayPix[o + 1] = Math.min(255, 140 + hot * 115);
            rayPix[o + 2] = 255;
          } else if (kind === 'lantern') {
            if (u < 0.18 || u > 0.82) continue;
            const isGlow = v > 0.24 && v < 0.68 && u > 0.30 && u < 0.70;
            if (isGlow) {
              rayPix[o] = 115;
              rayPix[o + 1] = 250;
              rayPix[o + 2] = 212;
            } else {
              rayPix[o] = 48 * att;
              rayPix[o + 1] = 74 * att;
              rayPix[o + 2] = 70 * att;
            }
          } else if (kind === 'phial') {
            if (u < 0.22 || u > 0.78 || v < 0.14 || v > 0.94) continue;
            const isNeck = v < 0.34 && Math.abs(u - 0.5) > 0.13;
            if (isNeck) continue;
            if (v > 0.44) {
              rayPix[o] = 74;
              rayPix[o + 1] = 228;
              rayPix[o + 2] = 250;
            } else {
              rayPix[o] = 175 * att;
              rayPix[o + 1] = 215 * att;
              rayPix[o + 2] = 225 * att;
            }
          } else if (kind === 'sbilf') {
            // Mischievous Friulian forest sprite (pointed emerald hood + glowing amber eyes)
            const hoodW = v < 0.38 ? v * 0.75 : 0.30 + (v - 0.38) * 0.22;
            if (Math.abs(u - 0.5) > hoodW) continue;
            const isEye = v > 0.28 && v < 0.35 && (Math.abs(u - 0.43) < 0.05 || Math.abs(u - 0.57) < 0.05);
            if (isEye) {
              rayPix[o] = 255;
              rayPix[o + 1] = 212;
              rayPix[o + 2] = 78;
            } else {
              const shade = (0.72 + 0.35 * (1 - Math.abs(u - 0.5) * 2)) * att;
              rayPix[o] = Math.min(255, 42 * shade);
              rayPix[o + 1] = Math.min(255, 134 * shade);
              rayPix[o + 2] = Math.min(255, 98 * shade);
            }
          } else {
            // Agana (ethereal Friulian water-spirit: flowing sea-green hair, luminous moonlit-blue robes, cyan eyes)
            const inHead = Math.hypot((u - 0.5) * 1.5, (v - 0.19) * 2.1) < 0.22;
            const inHair = v >= 0.10 && v <= 0.48 && Math.abs(u - 0.5) < 0.28 && Math.abs(u - 0.5) > 0.10;
            const robeW = 0.18 + v * 0.24 + Math.sin(v * 14 + tSec * 4) * 0.03;
            const inRobe = v >= 0.28 && v <= 0.94 && Math.abs(u - 0.5) < robeW;
            if (!inHead && !inHair && !inRobe) continue;
            const isEye = v > 0.16 && v < 0.22 && (Math.abs(u - 0.43) < 0.045 || Math.abs(u - 0.57) < 0.045);
            if (isEye) {
              rayPix[o] = 165;
              rayPix[o + 1] = 255;
              rayPix[o + 2] = 255;
            } else if (inHair) {
              rayPix[o] = Math.min(255, 44 * att);
              rayPix[o + 1] = Math.min(255, 152 * att);
              rayPix[o + 2] = Math.min(255, 134 * att);
            } else {
              const glow = 0.82 + 0.26 * (1 - Math.abs(u - 0.5) * 2);
              rayPix[o] = Math.min(255, 124 * glow * att);
              rayPix[o + 1] = Math.min(255, 206 * glow * att);
              rayPix[o + 2] = Math.min(255, 226 * glow * att);
            }
          }
        }
      }
    }

    rayCtx.putImageData(rayImg, 0, 0);

    // Upscale 160x100 VGA viewport crisply onto top 512x320 of CRT
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(rayCanvas, 0, 0, CRT_WIDTH, 320);

    // 3. First-person Friulian alpine ash Magic Wand with pulsing cyan-emerald crystal tip
    const wandX = CRT_WIDTH * 0.5 + cam.bob * 11;
    const wandY = 320 + Math.abs(cam.bob) * 6 + cam.recoil * 18;
    const tipX = wandX - 2;
    const tipY = wandY - 102;
    if (cam.muzzleFlash > 0.01) {
      const fAlpha = Math.min(1, cam.muzzleFlash * 1.25);
      const mg = ctx.createRadialGradient(tipX, tipY, 3, tipX, tipY, 76);
      mg.addColorStop(0.0, `rgba(225, 255, 252, ${fAlpha})`);
      mg.addColorStop(0.32, `rgba(74, 245, 224, ${fAlpha * 0.88})`);
      mg.addColorStop(0.72, `rgba(28, 168, 198, ${fAlpha * 0.42})`);
      mg.addColorStop(1.0, 'rgba(18, 92, 130, 0)');
      ctx.fillStyle = mg;
      ctx.fillRect(tipX - 84, tipY - 84, 168, 168);
    }
    // Carved ash-wood wand shaft (tapered diagonal pixel blocks) + copper rune wraps
    for (let seg = 0; seg < 8; seg += 1) {
      const sw = 18 - seg;
      const sx = wandX + (7 - seg) * 2 - sw * 0.5;
      const sy = wandY - 12 - seg * 10;
      ctx.fillStyle = seg % 2 === 0 ? '#5b4332' : '#4a3628';
      ctx.fillRect(sx, sy, sw, 11);
      ctx.fillStyle = '#7e624c';
      ctx.fillRect(sx + 2, sy, Math.max(2, sw * 0.28), 11);
      if (seg === 3 || seg === 6) {
        ctx.fillStyle = '#48a696'; // verdigris rune band
        ctx.fillRect(sx - 1, sy + 2, sw + 2, 4);
      }
    }
    // Faceted glowing cyan-emerald wand crystal held in silver prongs
    ctx.fillStyle = '#9db4be';
    ctx.fillRect(tipX - 10, tipY + 6, 20, 8);
    ctx.fillStyle = '#38d8c8';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY - 18);
    ctx.lineTo(tipX + 11, tipY - 2);
    ctx.lineTo(tipX + 7, tipY + 9);
    ctx.lineTo(tipX - 7, tipY + 9);
    ctx.lineTo(tipX - 11, tipY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#cbfff8';
    ctx.fillRect(tipX - 3, tipY - 11, 4, 14);

    // Cool misty cyan-indigo ward shimmer when brushed by a wisp
    if (cam.painFlash > 0.01) {
      ctx.fillStyle = `rgba(38, 180, 212, ${cam.painFlash * 0.34})`;
      ctx.fillRect(0, 0, CRT_WIDTH, 320);
    }

    // Subtle top-left title + blinking DEMO badge in moody seafoam/amber
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(6, 16, 22, 0.58)';
    ctx.fillRect(10, 8, 224, 20);
    ctx.fillStyle = '#72f0dc';
    ctx.fillText('MOOD II: HAZE ON EARTH', 16, 11);
    if (Math.floor(tSec * 2.2) % 2 === 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#b4f4e4';
      ctx.fillText(t(lang, 'crt.mood2.demo'), CRT_WIDTH - 14, 11);
    }

    // 4. Carved slate-teal mystic bottom HUD status bar (y: 320..384)
    ctx.fillStyle = '#2b3d44';
    ctx.fillRect(0, 320, CRT_WIDTH, 64);
    ctx.fillStyle = '#53737c';
    ctx.fillRect(0, 320, CRT_WIDTH, 3);
    ctx.fillStyle = '#152026';
    ctx.fillRect(0, 381, CRT_WIDTH, 3);

    const drawHudPanel = (px, pw) => {
      ctx.fillStyle = '#1f2e34';
      ctx.fillRect(px, 325, pw, 54);
      ctx.fillStyle = '#476570';
      ctx.fillRect(px, 325, pw, 2);
      ctx.fillRect(px, 325, 2, 54);
      ctx.fillStyle = '#10181d';
      ctx.fillRect(px, 377, pw, 2);
      ctx.fillRect(px + pw - 2, 325, 2, 54);
    };
    drawHudPanel(6, 86);
    drawHudPanel(96, 102);
    drawHudPanel(202, 56);
    drawHudPanel(262, 58);
    drawHudPanel(324, 102);
    drawHudPanel(430, 76);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 28px "Courier New", monospace';
    ctx.fillStyle = '#6cf2e8';
    ctx.fillText(String(cam.ammo), 49, 330);
    ctx.fillStyle = '#7ef2a6';
    ctx.fillText(`${cam.health}%`, 147, 330);
    ctx.fillStyle = '#8ad4ff';
    ctx.fillText(`${cam.armor}%`, 375, 330);

    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.fillStyle = '#9ec4c8';
    ctx.fillText('MANA', 49, 363);
    ctx.fillText('MOOD', 147, 363);
    ctx.fillText('RUNES', 230, 363);
    ctx.fillText('WARD', 375, 363);
    ctx.fillText('MIST01', 468, 363);

    ctx.font = 'bold 13px "Courier New", monospace';
    const runes = [
      ['1', 214, 331, '#72f0dc'],
      ['2', 230, 331, '#72f0dc'],
      ['3', 246, 331, '#516c74'],
      ['4', 214, 346, '#72f0dc'],
      ['5', 230, 346, '#516c74'],
      ['6', 246, 346, '#516c74'],
    ];
    for (const [digit, ax, ay, col] of runes) {
      ctx.fillStyle = col;
      ctx.fillText(digit, ax, ay);
    }

    // Mystic gem indicators (sapphire, amber, ruby + emerald bar — preserves CVD check)
    ctx.fillStyle = '#3894ff';
    ctx.fillRect(442, 331, 14, 7);
    ctx.fillStyle = '#f2c844';
    ctx.fillRect(462, 331, 14, 7);
    ctx.fillStyle = '#e04850';
    ctx.fillRect(482, 331, 14, 7);
    ctx.fillStyle = '#4ee0b0';
    ctx.fillRect(442, 345, 54, 7);

    // Hooded Friulian wanderer portrait glancing left/right in blue-teal moonlight
    const fx = 291;
    const fy = 352;
    const lookDir = Math.sin(tSec * 1.4) > 0.35 ? 3 : Math.sin(tSec * 1.4) < -0.35 ? -3 : 0;
    ctx.fillStyle = '#254a4d';
    ctx.fillRect(fx - 17, fy - 21, 34, 38);
    ctx.fillStyle = '#c9a68c';
    ctx.fillRect(fx - 11, fy - 12, 22, 24);
    ctx.fillStyle = '#1b3538';
    ctx.fillRect(fx - 14, fy - 19, 28, 9);
    ctx.fillStyle = '#eef8f8';
    ctx.fillRect(fx - 8 + lookDir, fy - 5, 5, 4);
    ctx.fillRect(fx + 3 + lookDir, fy - 5, 5, 4);
    ctx.fillStyle = '#163848';
    ctx.fillRect(fx - 6 + lookDir, fy - 4, 3, 3);
    ctx.fillRect(fx + 5 + lookDir, fy - 4, 3, 3);
    ctx.fillStyle = cam.muzzleFlash > 0.05 ? '#88fff0' : '#6c4d44';
    ctx.fillRect(fx - 5, fy + 5, 10, 3);

    avgColor.r = 0.20 + cam.muzzleFlash * 0.16;
    avgColor.g = 0.46 + cam.muzzleFlash * 0.32;
    avgColor.b = 0.54 + cam.muzzleFlash * 0.34;
  }

  function drawDosFrame(tSec, lang) {
    ctx.fillStyle = '#04070c';
    ctx.fillRect(0, 0, CRT_WIDTH, CRT_HEIGHT);

    // Classic 80x25 VGA glowing phosphor text (high-contrast light-on-dark halation & diplopia target)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 14px "Courier New", monospace';

    const lines = [
      { col: '#82f5ff', text: 'VUARBIT-DOS Version 6.22   [486DX2-66 · 8 MB RAM]' },
      { col: '#9ea8b8', text: 'C:\\>CD MOOD2' },
      { col: '#eef4ff', text: 'C:\\MOOD2>DIR /W' },
      { col: '#c4d2e4', text: ' Volume in drive C is HD_1994   Serial 0432-UD94' },
      { col: '#eef4ff', text: 'MOOD2.EXE    HAZE.WAD     SETUP.EXE    DM.CFG' },
      { col: '#eef4ff', text: 'README.TXT   SAVES.DAT    AUTOEXEC.BAT' },
      { col: '#9ea8b8', text: '      7 file(s)    14,820,352 bytes   4,192 KB free' },
      { col: '#eef4ff', text: '' },
      { col: '#ffcf54', text: 'C:\\MOOD2>TYPE README.TXT' },
      { col: '#58f084', text: '==================================================' },
      { col: '#ffffff', text: t(lang, 'crt.dos.title') },
      { col: '#58f084', text: '==================================================' },
      { col: '#e8f0fc', text: t(lang, 'crt.dos.line1') },
      { col: '#e8f0fc', text: t(lang, 'crt.dos.line2') },
      { col: '#e8f0fc', text: t(lang, 'crt.dos.line3') },
      { col: '#ffcf54', text: t(lang, 'crt.dos.line4') },
      { col: '#e8f0fc', text: '' },
      { col: '#9bc4ff', text: 'VIDEO : 320x200 256-color VGA · 70 Hz CRT' },
      { col: '#9bc4ff', text: 'AUDIO : Sound Blaster 16  IRQ 5  DMA 1  PORT 220' },
      { col: '#c4d2e4', text: '--------------------------------------------------' },
    ];

    let y = 18;
    for (const line of lines) {
      if (line.text) {
        ctx.fillStyle = line.col;
        ctx.fillText(line.text, 22, y);
      }
      y += 16;
    }

    // Prompt + blinking VGA underscore block cursor
    const prompt = 'C:\\MOOD2>MOOD2.EXE';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(prompt, 22, y + 4);
    if (Math.floor(tSec * 2.4) % 2 === 0) {
      const cw = ctx.measureText(prompt).width;
      ctx.fillStyle = '#eef4ff';
      ctx.fillRect(22 + cw + 2, y + 15, 9, 3);
    }

    avgColor.r = 0.22;
    avgColor.g = 0.30;
    avgColor.b = 0.38;
  }

  function drawDesktopFrame(tod, lang) {
    // Windows 3.11-inspired teal desktop with bright white Write document (peak glare washout test)
    ctx.fillStyle = '#0c787a';
    ctx.fillRect(0, 0, CRT_WIDTH, CRT_HEIGHT);

    // Subtle minimized Program Manager icons along bottom
    const icons = ['DOS', 'MOOD II', 'Clock'];
    for (let i = 0; i < icons.length; i += 1) {
      const ix = 26 + i * 74;
      ctx.fillStyle = '#d4d6da';
      ctx.fillRect(ix, 330, 32, 26);
      ctx.strokeStyle = '#1b1d20';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ix, 330, 32, 26);
      ctx.fillStyle = i === 1 ? '#c63228' : '#1b4a9a';
      ctx.fillRect(ix + 4, 334, 24, 16);
      ctx.fillStyle = '#f2f6f8';
      ctx.font = 'bold 11px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(icons[i], ix + 16, 360);
    }

    // Main bright white application window (high photopic luminance)
    const wx = 26;
    const wy = 20;
    const ww = CRT_WIDTH - 52;
    const wh = 296;
    ctx.fillStyle = '#c4c7cc';
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeStyle = '#1c1e22';
    ctx.lineWidth = 2;
    ctx.strokeRect(wx, wy, ww, wh);

    // Classic deep navy title bar
    ctx.fillStyle = '#082670';
    ctx.fillRect(wx + 3, wy + 3, ww - 6, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t(lang, 'crt.desktop.title'), wx + ww * 0.5, wy + 14);

    // Close/min/max square chrome buttons
    ctx.fillStyle = '#d2d5da';
    ctx.fillRect(wx + 5, wy + 5, 18, 18);
    ctx.fillRect(wx + ww - 43, wy + 5, 18, 18);
    ctx.fillRect(wx + ww - 23, wy + 5, 18, 18);
    ctx.fillStyle = '#181a1e';
    ctx.fillRect(wx + 9, wy + 13, 10, 2);

    // Menu bar + 3D beveled formatting toolbar
    ctx.fillStyle = '#eef0f3';
    ctx.fillRect(wx + 3, wy + 25, ww - 6, 20);
    ctx.fillStyle = '#16181c';
    ctx.font = '12px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(t(lang, 'crt.desktop.menu'), wx + 12, wy + 35);

    ctx.fillStyle = '#d4d7dc';
    ctx.fillRect(wx + 3, wy + 45, ww - 6, 22);
    const tbBtns = ['B', 'I', 'U', '≡', '10pt'];
    for (let i = 0; i < tbBtns.length; i += 1) {
      const bx = wx + 10 + i * 32;
      const bw = i === 4 ? 42 : 24;
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(bx, wy + 48, bw, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, wy + 48, bw, 1.5);
      ctx.fillStyle = '#6c727d';
      ctx.fillRect(bx, wy + 62.5, bw, 1.5);
      ctx.fillStyle = '#181b20';
      ctx.font = i === 1 ? 'italic bold 11px Georgia, serif' : 'bold 11px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tbBtns[i], bx + bw * 0.5, wy + 56.5);
    }
    ctx.textAlign = 'left';

    // Crisp CRT white document page (calibrated so dark ink stays high-contrast under ACES Filmic)
    ctx.fillStyle = '#edf1f6';
    ctx.fillRect(wx + 4, wy + 68, ww - 22, wh - 72);

    // Scrollbar right
    ctx.fillStyle = '#d6d8dd';
    ctx.fillRect(wx + ww - 18, wy + 68, 15, wh - 72);
    ctx.fillStyle = '#9aa0aa';
    ctx.fillRect(wx + ww - 16, wy + 88, 11, 56);

    // Ruler ticks
    ctx.strokeStyle = '#8b929e';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(wx + 12, wy + 80);
    ctx.lineTo(wx + ww - 28, wy + 80);
    for (let rx = wx + 12; rx < wx + ww - 28; rx += 16) {
      ctx.moveTo(rx, wy + 75);
      ctx.lineTo(rx, wy + 80);
    }
    ctx.stroke();

    // Dense dark-on-light text lines (tests albinism/cataract glare + AMD distortion + 0.65m blur)
    const clockStr =
      tod === 'night' ? '22:15' : tod === 'dusk' ? '18:40' : tod === 'overcast' ? '14:20' : '09:35';
    ctx.fillStyle = '#080b10';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillText(t(lang, 'crt.desktop.heading'), wx + 18, wy + 88);

    ctx.font = 'bold 12px Arial, sans-serif';
    const bodyLines = [
      t(lang, 'crt.desktop.p1'),
      t(lang, 'crt.desktop.p2'),
      t(lang, 'crt.desktop.p3'),
      t(lang, 'crt.desktop.p4'),
      '',
      t(lang, 'crt.desktop.smallTitle'),
    ];
    let ty = wy + 114;
    for (const line of bodyLines) {
      ctx.fillText(line, wx + 18, ty);
      ty += 18;
    }
    // Fine 10 px line + tabular calibration row for high-acuity intermediate testing
    ctx.font = '10px "Courier New", monospace';
    ctx.fillStyle = '#18202a';
    ctx.fillText('10pt: 65 cm · 1.54 D · 1994-11-18 · ' + clockStr + ' · VGA 70Hz', wx + 18, ty + 2);
    ctx.fillText('0123456789  ABCDEFGHIJKLMNOPQRSTUVWXYZ  abcdefghijklm', wx + 18, ty + 18);

    // Small clock widget bottom-right
    ctx.fillStyle = '#e8eaee';
    ctx.fillRect(CRT_WIDTH - 92, 330, 68, 36);
    ctx.strokeStyle = '#1a1d22';
    ctx.strokeRect(CRT_WIDTH - 92, 330, 68, 36);
    ctx.fillStyle = '#101828';
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clockStr, CRT_WIDTH - 58, 349);

    avgColor.r = 0.82;
    avgColor.g = 0.88;
    avgColor.b = 0.90;
  }

  function drawStandbyFrame() {
    ctx.fillStyle = '#05080a';
    ctx.fillRect(0, 0, CRT_WIDTH, CRT_HEIGHT);
    avgColor.r = 0.01;
    avgColor.g = 0.015;
    avgColor.b = 0.015;
  }

  function drawSwitchTransition(progress) {
    if (progress < 0.34) {
      // Classic CRT horizontal scan-collapse into glowing white phosphor line
      const k = progress / 0.34;
      const bandH = Math.max(2, Math.round((1 - k) * CRT_HEIGHT * 0.25));
      ctx.fillStyle = `rgba(3, 5, 8, ${0.55 + k * 0.44})`;
      ctx.fillRect(0, 0, CRT_WIDTH, CRT_HEIGHT);
      ctx.fillStyle = `rgba(225, 245, 255, ${0.85 - k * 0.25})`;
      ctx.fillRect(0, Math.floor((CRT_HEIGHT - bandH) * 0.5), CRT_WIDTH, bandH);
      return;
    }
    // Brief degauss RGB color-fringe ripple settling onto new image
    const k = (progress - 0.34) / 0.66;
    const damp = (1 - k) * (1 - k);
    const wave = Math.sin(k * Math.PI * 3.0) * damp;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(255, 60, 120, ${0.18 * damp})`;
    ctx.fillRect(0, 0, CRT_WIDTH, 28 + Math.abs(wave) * 26);
    ctx.fillStyle = `rgba(60, 220, 255, ${0.18 * damp})`;
    ctx.fillRect(0, CRT_HEIGHT - (28 + Math.abs(wave) * 26), CRT_WIDTH, 40);
    ctx.restore();
  }

  function getEmissiveGain() {
    if (mode === 'standby') return switchT < 0.4 ? 0.50 * (1 - switchT / 0.4) : 0.02;
    if (mode === 'desktop') return 0.90;
    if (mode === 'dos') return 1.38;
    return 1.34; // mood2
  }

  function update(dt, state, lang) {
    const step = Math.min(Math.max(dt || 0, 0), 0.1);
    const tod = state?.timeOfDay || 'sunny';
    if (!state?.settingsOpen) {
      simTime += step;
    }
    if (switchT < 1.0) {
      switchT = Math.min(1.0, switchT + step / 0.28);
      dirty = true;
    }
    if (lang !== lastLang || tod !== lastTod) {
      lastLang = lang;
      lastTod = tod;
      dirty = true;
    }

    // Throttle MOOD II to crisp 24 Hz (authentic 1994 486 frame cadence), DOS cursor to 4 Hz, static desktop/standby on change
    const interval = mode === 'mood2' ? 1 / 24 : mode === 'dos' ? 0.22 : 1.0;
    frameAccum += step;
    const needDraw = dirty || (switchT < 1.0) || (mode !== 'standby' && mode !== 'desktop' && frameAccum >= interval);
    if (!needDraw) return false;
    frameAccum = 0;
    dirty = false;

    const activeToDraw = switchT < 0.34 ? prevMode : mode;
    if (activeToDraw === 'mood2') {
      drawMood2Frame(simTime, lang);
    } else if (activeToDraw === 'dos') {
      drawDosFrame(simTime, lang);
    } else if (activeToDraw === 'desktop') {
      drawDesktopFrame(tod, lang);
    } else {
      drawStandbyFrame();
    }

    if (switchT < 1.0) {
      drawSwitchTransition(switchT);
    }

    // Subtle 60 Hz phosphor shimmer & persistent aperture-grille/scanline mask
    if (activeToDraw !== 'standby') {
      ctx.drawImage(maskCanvas, 0, 0);
      const shimmer = 0.014 * Math.sin(simTime * 54.0);
      if (shimmer > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${shimmer.toFixed(4)})`;
        ctx.fillRect(0, 0, CRT_WIDTH, CRT_HEIGHT);
      }
    }

    return true;
  }

  return {
    canvas,
    getMode: () => mode,
    setMode,
    cycleMode,
    getAverageColor: () => avgColor,
    getEmissiveGain,
    update,
  };
}
