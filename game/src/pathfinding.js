// pathfinding.js — Dijkstra movement ranges over terrain costs, the path
// preview the player sees, and attack-tile geometry. Enemies block movement;
// allies may be passed through but not stopped upon.

import { COLS, ROWS, inBounds, manhattan, tileKey } from './config.js';
import { terrainAt } from './terrain.js';
import { unitAt } from './state.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Every tile `unit` can stop on this phase, with cheapest cost and one
// concrete path (list of [x,y] from just after the start to the tile).
export function reachableTiles(state, unit) {
  const budget = unit.move;
  const best = new Map();
  const startKey = tileKey(unit.x, unit.y);
  best.set(startKey, { x: unit.x, y: unit.y, cost: 0, path: [] });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    let bi = 0;
    for (let i = 1; i < frontier.length; i++) if (frontier[i].cost < frontier[bi].cost) bi = i;
    const cur = frontier.splice(bi, 1)[0];
    const curEntry = best.get(tileKey(cur.x, cur.y));
    if (!curEntry || cur.cost > curEntry.cost) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(state.map, nx, ny).moveCost;
      if (step === Infinity) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // foes block
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const key = tileKey(nx, ny);
      const known = best.get(key);
      if (known && known.cost <= cost) continue;
      best.set(key, { x: nx, y: ny, cost, path: [...curEntry.path, [nx, ny]] });
      frontier.push({ x: nx, y: ny, cost });
    }
  }
  // Cannot stop on a tile another living unit occupies (start tile excepted).
  for (const [key, entry] of [...best]) {
    if (key === startKey) continue;
    if (unitAt(state, entry.x, entry.y)) best.delete(key);
  }
  return best;
}

// Tiles at manhattan distance in [min,max] of (x,y), clipped to the board.
export function tilesInRange(x, y, min, max) {
  const tiles = [];
  for (let ty = Math.max(0, y - max); ty <= Math.min(ROWS - 1, y + max); ty++) {
    for (let tx = Math.max(0, x - max); tx <= Math.min(COLS - 1, x + max); tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d >= min && d <= max) tiles.push({ x: tx, y: ty, dist: d });
    }
  }
  return tiles;
}

// Effective weapon range from a tile: high ground stretches bows and magic.
export function effectiveRange(state, unit, fromX = unit.x, fromY = unit.y) {
  const ranged = unit.rangeMax >= 2;
  const bonus = ranged ? terrainAt(state.map, fromX, fromY).rangeBonus : 0;
  return { min: unit.rangeMin, max: unit.rangeMax + bonus };
}

export function canAttackFrom(state, unit, fromX, fromY, target) {
  const r = effectiveRange(state, unit, fromX, fromY);
  const d = manhattan(fromX, fromY, target.x, target.y);
  return d >= r.min && d <= r.max;
}

// Union of tiles this unit could strike after moving (the red threat wash).
export function threatTiles(state, unit, reachable) {
  const seen = new Map();
  const stops = reachable ? [...reachable.values()] : [{ x: unit.x, y: unit.y }];
  for (const stop of stops) {
    const r = effectiveRange(state, unit, stop.x, stop.y);
    for (const t of tilesInRange(stop.x, stop.y, r.min, r.max)) {
      seen.set(tileKey(t.x, t.y), t);
    }
  }
  return seen;
}

// Enemies this unit could attack right now, from where it stands.
export function attackableEnemies(state, unit) {
  return state.units.filter((u) =>
    u.alive && u.side !== unit.side && canAttackFrom(state, unit, unit.x, unit.y, u));
}

// A 3x3 blast footprint centred on a tile (fireball, thorn nova).
export function blastTiles(cx, cy, radius = 1) {
  const tiles = [];
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (inBounds(x, y)) tiles.push({ x, y });
    }
  }
  return tiles;
}
