// ai.js — the briar-host's brain. Each enemy scores every tile it can reach
// by what it could do from there (kill, wound the weakest, poison, blast a
// clump), what ground it would stand on, and how exposed it would be, then
// takes the best plan. Simple, but it focus-fires, uses skills and cover.

import { manhattan } from './config.js';
import { terrainAt } from './terrain.js';
import { skillOf } from './units.js';
import { alliesOf } from './state.js';
import { blastTiles, canAttackFrom, reachableTiles, tilesInRange } from './pathfinding.js';
import { forecastAttack, shieldOf, strikeNumbers } from './combat.js';

// Expected value of striking `target` with plain numbers: damage weighted by
// hit chance, a fat bonus for a kill, a preference for finishing the weak
// and for threatening the cleric and mage who keep the banner alive.
function strikeValue(state, unit, target, fromX, fromY, opts = {}) {
  const ghost = { ...unit, x: fromX, y: fromY };
  const n = strikeNumbers(state, ghost, target, opts);
  let value = (n.dmg * n.hit) / 100 + (n.crit * n.dmg * 0.6) / 100;
  if (n.dmg >= target.hp + shieldOf(target)) value += 26; // secure the kill
  value += (1 - target.hp / target.maxHp) * 7; // focus the wounded
  if (target.classId === 'cleric') value += 5;
  if (target.classId === 'mage') value += 4;
  if (target.isLord) value += 6;
  // Expected counter damage is a real cost, especially for fragile units.
  const fc = forecastAttack(state, ghost, target, opts);
  if (fc.counter) value -= (fc.counter.dmg * fc.counter.hit) / 100 * 0.55;
  return value;
}

function groundValue(state, unit, x, y) {
  const g = terrainAt(state.map, x, y);
  let v = g.def * 1.6 + g.eva * 0.09 + g.hit * 0.05;
  if (g.id === 'camp') v += 2;
  if (unit.rangeMax >= 2 && g.id === 'hill') v += 3.5;
  return v;
}

// Plan one enemy's whole activation: {path, moveTo, action}
// action: {kind:'attack'|'skill', targetId?, tile?} or {kind:'wait'}.
export function planEnemyActivation(state, unit) {
  const foes = alliesOf(state);
  if (!foes.length) return { path: [], moveTo: null, action: { kind: 'wait' } };
  const skill = skillOf(unit);
  const skillReady = unit.skillCd <= 0;
  const reachable = reachableTiles(state, unit);
  let best = null;

  const consider = (score, entry, action) => {
    if (!best || score > best.score) best = { score, entry, action };
  };

  for (const entry of reachable.values()) {
    const { x, y } = entry;
    const base = groundValue(state, unit, x, y) - entry.cost * 0.12;
    // Plain attacks from here.
    for (const foe of foes) {
      if (!canAttackFrom(state, unit, x, y, foe)) continue;
      consider(base + strikeValue(state, unit, foe, x, y), entry,
        { kind: 'attack', targetId: foe.id });
      // Single-target skills that outrange or out-punch the plain attack.
      if (skillReady && skill.target === 'enemy') {
        const d = manhattan(x, y, foe.x, foe.y);
        if (d >= skill.range[0] && d <= skill.range[1]) {
          const opts = skill.id === 'pierce' ? { pierce: true }
            : skill.id === 'slam' ? { atkBonus: 2 } : {};
          let v = strikeValue(state, unit, foe, x, y, opts) + 3.2;
          if (skill.id === 'slam' && !foe.isLord) v += 4; // stun is precious
          if ((skill.id === 'venom' || skill.id === 'jab' || skill.id === 'hexbolt') &&
              !foe.statuses.poison) v += 4.5;
          consider(base + v, entry, { kind: 'skill', targetId: foe.id });
        }
      }
    }
    // Area skills: fireball-style targeting, or the warlord's nova.
    if (skillReady && skill.target === 'tile') {
      const centres = skill.id === 'nova'
        ? [{ x, y }]
        : tilesInRange(x, y, skill.range[0], skill.range[1]);
      for (const c of centres) {
        let v = 0, hits = 0;
        for (const foe of foes) {
          if (Math.abs(foe.x - c.x) <= 1 && Math.abs(foe.y - c.y) <= 1) {
            hits++;
            v += 8 + (8 >= foe.hp ? 24 : 0) + (1 - foe.hp / foe.maxHp) * 5;
          }
        }
        if (hits >= 2 || (hits === 1 && v > 30)) {
          consider(base + v, entry, { kind: 'skill', tile: { x: c.x, y: c.y } });
        }
      }
    }
    // No shot from here: value closing distance to the nearest foe, with a
    // pull toward wounded targets so the host converges instead of milling.
    const nearest = Math.min(...foes.map((f) => manhattan(x, y, f.x, f.y)));
    const weakest = foes.reduce((a, b) => (a.hp / a.maxHp < b.hp / b.maxHp ? a : b));
    const advance = base - nearest * 1.35 - manhattan(x, y, weakest.x, weakest.y) * 0.35;
    consider(advance, entry, { kind: 'wait' });
  }

  const entry = best.entry;
  return {
    path: entry.path,
    moveTo: entry.x === unit.x && entry.y === unit.y ? null : { x: entry.x, y: entry.y },
    action: best.action,
  };
}

// Tiles an enemy could strike next phase — used for the danger wash when the
// player hovers an enemy, so positioning reads honestly.
export function enemyDangerTiles(state, unit) {
  const reachable = reachableTiles(state, unit);
  const seen = new Map();
  for (const entry of reachable.values()) {
    for (const t of tilesInRange(entry.x, entry.y, unit.rangeMin, unit.rangeMax)) {
      seen.set(t.x + ',' + t.y, t);
    }
  }
  return seen;
}

export { blastTiles };
