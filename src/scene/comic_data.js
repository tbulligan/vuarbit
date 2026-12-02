/**
 * Pure Bonelli-format comic book data & state machine for P7 ("Daryl Cjan — Aganis!").
 * Zero DOM or Three.js dependencies so Node unit tests verify state transitions & i18n parity.
 */

// Authentic 1990s Italian Bonelli albo dimensions (16 x 21 cm)
export const COMIC_PAGE_WIDTH_M = 0.16;
export const COMIC_PAGE_HEIGHT_M = 0.21;
export const COMIC_THICKNESS_M = 0.0085;
export const COMIC_SPREAD_WIDTH_M = COMIC_PAGE_WIDTH_M * 2;
export const COMIC_TEX_WIDTH = 768;
export const COMIC_TEX_HEIGHT = 1008;

export const COMIC_CHARACTER_NAME = 'DARYL CJAN';
export const COMIC_ISSUE_TITLE = 'AGANIS!';
export const COMIC_ISSUE_NUMBER = 14;

/**
 * 4 physical reading states:
 *   0 = Closed Front Cover
 *   1 = Open Spread 1 (Pages 1 & 2)
 *   2 = Open Spread 2 (Pages 3 & 4)
 *   3 = Closed Back Cover
 */
export const COMIC_STATE_FRONT = 0;
export const COMIC_STATE_SPREAD_1 = 1;
export const COMIC_STATE_SPREAD_2 = 2;
export const COMIC_STATE_BACK = 3;
export const COMIC_MAX_STATE = COMIC_STATE_BACK;

export const COMIC_ART_PATHS = Object.freeze({
  cover: 'assets/comic/cover.webp',
  page1: 'assets/comic/page1.webp',
  page2: 'assets/comic/page2.webp',
  page3: 'assets/comic/page3.webp',
  page4: 'assets/comic/page4.webp',
});

/**
 * Clamp and normalize a comic state index into [0, 3].
 */
export function clampComicState(stateIdx) {
  const n = Number.isFinite(stateIdx) ? Math.round(stateIdx) : 0;
  return Math.max(COMIC_STATE_FRONT, Math.min(COMIC_MAX_STATE, n));
}

/**
 * True when comic is open to a two-page interior spread (pp. 1-2 or pp. 3-4).
 */
export function isComicOpen(stateIdx) {
  const s = clampComicState(stateIdx);
  return s === COMIC_STATE_SPREAD_1 || s === COMIC_STATE_SPREAD_2;
}

/**
 * Determine whether clicking 'left' or 'right' on the current state flips a page.
 * Returns 'next' (right side advances), 'prev' (left side rewinds), or null at bounds.
 */
export function getComicFlipDirection(stateIdx, side) {
  const s = clampComicState(stateIdx);
  if (side === 'right' && s < COMIC_MAX_STATE) return 'next';
  if (side === 'left' && s > COMIC_STATE_FRONT) return 'prev';
  return null;
}

/**
 * Advance or rewind comic state from a left/right page click (clamped physically at Front/Back).
 */
export function stepComicPage(stateIdx, side) {
  const s = clampComicState(stateIdx);
  const dir = getComicFlipDirection(s, side);
  if (dir === 'next') return s + 1;
  if (dir === 'prev') return s - 1;
  return s;
}

/**
 * Compute cabin-roof shading multiplier [0.11, 1.0] for paper inside the car cabin.
 * Car roof blocks overhead sky/streetlights/IBL at night; paper stays dimly readable between lights
 * and brightens briefly as overhead streetlights or oncoming headlights sweep through the windshield.
 */
export function computeComicCabinShade(outdoorLux, streetPulse = 0, headlightPulse = 0) {
  const lux = Math.max(0, Math.min(1, Number.isFinite(outdoorLux) ? outdoorLux : 1));
  const st = Math.max(0, Math.min(1, Number.isFinite(streetPulse) ? streetPulse : 0));
  const hl = Math.max(0, Math.min(1, Number.isFinite(headlightPulse) ? headlightPulse : 0));
  const daylightBase = 0.11 + 0.89 * Math.pow(lux, 0.58);
  const nightSweep = (1 - lux) * (st * 0.44 + hl * 0.62);
  return Math.max(0.11, Math.min(1.0, daylightBase + nightSweep));
}

/**
 * Normalized Canvas 2D speech-balloon, caption, and stamp placements for Pages 1-4.
 * Coordinates are fractions [0..1] of page width (768) and height (1008).
 */
export const COMIC_PAGE_OVERLAYS = Object.freeze({
  1: Object.freeze([
    Object.freeze({
      type: 'caption',
      key: 'comic.p1.c1',
      x: 0.056,
      y: 0.048,
      w: 0.265,
      h: 0.048,
    }),
    Object.freeze({
      type: 'balloon',
      key: 'comic.p1.b1',
      cx: 0.168,
      cy: 0.402,
      rx: 0.106,
      ry: 0.038,
      tx: 0.262,
      ty: 0.452,
    }),
    Object.freeze({
      type: 'whisper',
      key: 'comic.p1.b2',
      cx: 0.174,
      cy: 0.718,
      rx: 0.114,
      ry: 0.036,
      tx: 0.236,
      ty: 0.768,
    }),
  ]),
  2: Object.freeze([
    Object.freeze({
      type: 'balloon',
      key: 'comic.p2.b1',
      cx: 0.614,
      cy: 0.086,
      rx: 0.092,
      ry: 0.032,
      tx: 0.545,
      ty: 0.120,
    }),
    Object.freeze({
      type: 'balloon',
      key: 'comic.p2.b2',
      cx: 0.278,
      cy: 0.404,
      rx: 0.118,
      ry: 0.038,
      tx: 0.234,
      ty: 0.466,
    }),
    Object.freeze({
      type: 'balloon',
      key: 'comic.p2.b3',
      cx: 0.630,
      cy: 0.406,
      rx: 0.110,
      ry: 0.038,
      tx: 0.746,
      ty: 0.446,
    }),
  ]),
  3: Object.freeze([
    Object.freeze({
      type: 'caption',
      key: 'comic.p3.c1',
      x: 0.064,
      y: 0.048,
      w: 0.248,
      h: 0.048,
    }),
    Object.freeze({
      type: 'balloon',
      key: 'comic.p3.b1',
      cx: 0.630,
      cy: 0.098,
      rx: 0.112,
      ry: 0.042,
      tx: 0.758,
      ty: 0.126,
    }),
    Object.freeze({
      type: 'balloon',
      key: 'comic.p3.b2',
      cx: 0.720,
      cy: 0.398,
      rx: 0.124,
      ry: 0.038,
      tx: 0.728,
      ty: 0.442,
    }),
  ]),
  4: Object.freeze([
    Object.freeze({
      type: 'whisper',
      key: 'comic.p4.b1',
      cx: 0.614,
      cy: 0.100,
      rx: 0.098,
      ry: 0.038,
      tx: 0.692,
      ty: 0.146,
    }),
    Object.freeze({
      type: 'balloon',
      key: 'comic.p4.b2',
      cx: 0.270,
      cy: 0.718,
      rx: 0.132,
      ry: 0.038,
      tx: 0.270,
      ty: 0.768,
    }),
    Object.freeze({
      type: 'stamp',
      key: 'comic.p4.end',
      x: 0.798,
      y: 0.902,
      w: 0.130,
      h: 0.042,
    }),
  ]),
});

export const COMIC_REQUIRED_I18N_KEYS = Object.freeze([
  'comic.masthead.sub',
  'comic.masthead.meta',
  'comic.back.nextLabel',
  'comic.back.nextTitle',
  'comic.back.blurb',
  'comic.back.colophon',
  ...Object.values(COMIC_PAGE_OVERLAYS).flatMap((list) => list.map((item) => item.key)),
]);
