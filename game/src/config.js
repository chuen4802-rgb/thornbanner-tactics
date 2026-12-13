// config.js — board geometry, palette, difficulty scaling and tiny pure helpers
// shared by every other module. Nothing here knows about game rules.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 72;
export const BOARD_W = COLS * TILE; // 864
export const BOARD_H = ROWS * TILE; // 648

export const PALETTE = {
  ink: '#171221',
  parchment: '#f3e5c3',
  gold: '#e8b34b',
  rose: '#d94f6a',
  teal: '#37c8a3',
  ally: '#3fa7d6',
  allyDark: '#1d5f82',
  enemy: '#e05252',
  enemyDark: '#7e2626',
  moveFill: 'rgba(63,167,214,0.34)',
  moveEdge: 'rgba(140,220,255,0.95)',
  attackFill: 'rgba(224,82,82,0.24)',
  attackEdge: 'rgba(255,150,150,0.95)',
  aoeFill: 'rgba(255,150,50,0.42)',
  aoeEdge: 'rgba(255,200,110,0.98)',
  healFill: 'rgba(80,230,160,0.34)',
  healEdge: 'rgba(160,255,205,0.95)',
};

export const DIFFICULTIES = {
  easy:   { id: 'easy',   label: 'Easy',   enemyHp: 0.85, enemyAtk: -2, enemyHit: -10 },
  normal: { id: 'normal', label: 'Normal', enemyHp: 1.0,  enemyAtk: 0,  enemyHit: -4 },
  hard:   { id: 'hard',   label: 'Hard',   enemyHp: 1.18, enemyAtk: 2,  enemyHit: 8 },
};

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const tileKey = (x, y) => x + ',' + y;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

// Deterministic per-tile hash so grass tufts, trees and stones never flicker
// between frames and screenshot scenes render identically every load.
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

// Seeded PRNG (mulberry32): combat rolls are reproducible for a given seed,
// which the screenshot scenes and balance checks rely on.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rollPercent = (rng) => Math.floor(rng() * 100) + 1; // 1..100

export function ratingFor(turns, alliesAlive, alliesTotal, objectiveTurns) {
  const par = objectiveTurns ? objectiveTurns + 2 : 8;
  let score = 100 - Math.max(0, turns - par) * 6 - (alliesTotal - alliesAlive) * 14;
  if (score >= 88) return 'S';
  if (score >= 70) return 'A';
  if (score >= 50) return 'B';
  return 'C';
}
