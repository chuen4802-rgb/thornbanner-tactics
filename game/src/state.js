// state.js — one battle's mutable state and the small queries every other
// module asks of it. Turn flow itself lives in main.js; rules live in
// combat.js and ai.js. This file only builds and inspects.

import { DIFFICULTIES, makeRng } from './config.js';
import { MAPS } from './maps.js';
import { makeUnit } from './units.js';

export function createGame(mapIndex, difficultyId, seed = 20261214) {
  const map = MAPS[mapIndex];
  const difficulty = DIFFICULTIES[difficultyId] || DIFFICULTIES.normal;
  const units = [];
  for (const [cls, x, y, name] of map.allies) units.push(makeUnit(cls, 'ally', x, y, name, null));
  for (const [cls, x, y, name] of map.enemies) units.push(makeUnit(cls, 'enemy', x, y, name, difficulty));
  return {
    mapIndex, map, difficulty,
    units,
    turn: 1,
    phase: 'player', // 'player' | 'enemy' | 'over'
    rng: makeRng(seed),
    log: [],
    kills: 0,
    losses: 0,
    result: null, // {won, rating, reason}
    startedAtTurn: 1,
  };
}

export const livingUnits = (state) => state.units.filter((u) => u.alive);
export const alliesOf = (state) => state.units.filter((u) => u.alive && u.side === 'ally');
export const enemiesOf = (state) => state.units.filter((u) => u.alive && u.side === 'enemy');
export const unitById = (state, id) => state.units.find((u) => u.id === id) || null;
export const unitAt = (state, x, y) =>
  state.units.find((u) => u.alive && u.x === x && u.y === y) || null;

export function pushLog(state, text, kind = '') {
  state.log.push({ text, kind });
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

// Win/lose is checked after every action and at phase boundaries.
// Returns null while the battle continues.
export function checkBattleEnd(state) {
  const allies = alliesOf(state);
  const enemies = enemiesOf(state);
  const lord = state.units.find((u) => u.isLord);
  if (lord && !lord.alive) return { won: false, reason: 'Ser Branna has fallen and the banner with her.' };
  if (allies.length === 0) return { won: false, reason: 'The sworn blades are broken.' };
  const obj = state.map.objective;
  if (obj.type === 'boss') {
    const boss = state.units.find((u) => u.isBoss);
    if (boss && !boss.alive) return { won: true, reason: 'The Thorn Warlord falls; the briar-host scatters.' };
  }
  if (enemies.length === 0) return { won: true, reason: 'The field is yours. Not one briar spear remains standing.' };
  if (obj.type === 'defend' && state.turn > obj.turns) {
    return { won: true, reason: 'Dawn breaks and the banner still flies. Reinforcements crest the hill.' };
  }
  return null;
}
