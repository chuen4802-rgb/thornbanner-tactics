// combat.js — the forecast the player reads before committing, the roll
// that resolves it, status effects, and phase-start ticking. Every miss
// carries its reason (forest cover, high ground, plain evasion) so the log
// can always explain itself.

import { clamp, manhattan, rollPercent } from './config.js';
import { terrainAt } from './terrain.js';
import { classOf, skillOf } from './units.js';
import { pushLog, unitAt } from './state.js';
import { effectiveRange } from './pathfinding.js';

function defenceOf(state, unit) {
  let def = unit.def + terrainAt(state.map, unit.x, unit.y).def;
  if (unit.statuses.guard) def += 3;
  if (unit.statuses.aegis) def += 3;
  // Bulwark: standing beside the allied knight hardens a unit.
  if (unit.side === 'ally' && unit.classId !== 'knight') {
    const knight = state.units.find((u) => u.alive && u.classId === 'knight' && u.side === 'ally');
    if (knight && manhattan(knight.x, knight.y, unit.x, unit.y) === 1) def += 2;
  }
  return def;
}

function evasionOf(state, unit) {
  return unit.eva + terrainAt(state.map, unit.x, unit.y).eva;
}

// Backstab geometry: the scout strikes harder when a friendly unit stands
// on the far side of the victim, pinning its attention.
export function isBackstab(state, attacker, defender) {
  if (attacker.classId !== 'scout') return false;
  const dx = Math.sign(defender.x - attacker.x);
  const dy = Math.sign(defender.y - attacker.y);
  const beyond = unitAt(state, defender.x + dx, defender.y + dy);
  return Boolean(beyond && beyond.side === attacker.side);
}

// One strike's numbers, without rolling. opts: {pierce, atkBonus, flat}
export function strikeNumbers(state, attacker, defender, opts = {}) {
  const ground = terrainAt(state.map, attacker.x, attacker.y);
  let hit = attacker.hit + ground.hit - evasionOf(state, defender);
  if (attacker.classId === 'archer' && ground.id === 'hill') hit += 10;
  hit = clamp(hit, 5, 100);
  let def = defenceOf(state, defender);
  if (opts.pierce) def = Math.floor(def / 2);
  let dmg = Math.max(1, attacker.atk + (opts.atkBonus || 0) - def);
  if (attacker.classId === 'mage' && defender.statuses.burn) dmg += 2;
  if (opts.flat) dmg = opts.flat;
  let crit = attacker.crit + (isBackstab(state, attacker, defender) ? 25 : 0);
  crit = clamp(crit, 0, 100);
  return { dmg, hit, crit, defUsed: def };
}

function missReason(state, attacker, defender) {
  const ground = terrainAt(state.map, defender.x, defender.y);
  if (ground.id === 'forest') return 'the thornwood swallowed the blow';
  if (ground.id === 'camp') return 'the camp palisade turned it aside';
  if (defender.eva >= 24) return defender.name + ' slipped aside like smoke';
  if (terrainAt(state.map, attacker.x, attacker.y).id === 'hill') return 'the downhill angle spoiled the aim';
  return 'it whistled past by a finger-width';
}

// Full forecast incl. the counterattack, exactly as the sidebar shows it.
export function forecastAttack(state, attacker, defender, opts = {}) {
  const mine = strikeNumbers(state, attacker, defender, opts);
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const defRange = effectiveRange(state, defender);
  const canCounter = !opts.noCounter && defender.alive &&
    dist >= defRange.min && dist <= defRange.max && !defender.statuses.stun;
  const counter = canCounter ? strikeNumbers(state, defender, attacker) : null;
  return {
    attacker, defender, ...mine,
    lethal: mine.dmg >= defender.hp + shieldOf(defender),
    counter, counterLethal: counter ? counter.dmg >= attacker.hp + shieldOf(attacker) : false,
    backstab: isBackstab(state, attacker, defender),
    defenderTerrain: terrainAt(state.map, defender.x, defender.y),
    attackerTerrain: terrainAt(state.map, attacker.x, attacker.y),
  };
}

export const shieldOf = (unit) => (unit.statuses.shield ? unit.statuses.shield.power : 0);

// Apply raw damage through shield. Returns {dealt, absorbed, died}.
export function damageUnit(state, unit, amount) {
  let left = amount;
  let absorbed = 0;
  if (unit.statuses.shield && left > 0) {
    absorbed = Math.min(unit.statuses.shield.power, left);
    unit.statuses.shield.power -= absorbed;
    left -= absorbed;
    if (unit.statuses.shield.power <= 0) delete unit.statuses.shield;
  }
  unit.hp = Math.max(0, unit.hp - left);
  const died = unit.hp <= 0 && unit.alive;
  if (died) {
    unit.alive = false;
    if (unit.side === 'enemy') state.kills++;
    else state.losses++;
  }
  return { dealt: left, absorbed, died };
}

export function healUnit(unit, amount) {
  const before = unit.hp;
  unit.hp = Math.min(unit.maxHp, unit.hp + amount);
  return unit.hp - before;
}

export function applyStatus(state, unit, kind, turns, power) {
  if (kind === 'stun' && unit.isBoss) {
    pushLog(state, unit.name + ' shrugs off the stun — too vast to daze.', 'gold');
    return false;
  }
  const existing = unit.statuses[kind];
  unit.statuses[kind] = {
    turns: Math.max(turns, existing ? existing.turns : 0),
    power: Math.max(power, existing ? existing.power : 0),
  };
  return true;
}

// Resolve one attack (and its counter). Events are returned for animation:
// {type:'hit'|'miss'|'crit'|'counter'|'death', unit, target, amount, reason}
export function resolveAttack(state, attacker, defender, opts = {}) {
  const events = [];
  const fc = forecastAttack(state, attacker, defender, opts);
  attacker.facing = defender.x >= attacker.x ? 1 : -1;
  const roll = rollPercent(state.rng);
  if (roll > fc.hit) {
    const reason = missReason(state, attacker, defender);
    events.push({ type: 'miss', unit: attacker, target: defender, reason });
    pushLog(state, `${attacker.name} missed ${defender.name} — ${reason}. (${fc.hit}% to hit)`,
      attacker.side === 'ally' ? 'bad' : 'good');
  } else {
    const critRoll = rollPercent(state.rng);
    const isCrit = critRoll <= fc.crit;
    const amount = isCrit ? Math.floor(fc.dmg * 1.6) : fc.dmg;
    const res = damageUnit(state, defender, amount);
    events.push({ type: isCrit ? 'crit' : 'hit', unit: attacker, target: defender, amount: res.dealt, absorbed: res.absorbed });
    pushLog(state,
      `${attacker.name} ${isCrit ? 'CRITS' : 'hits'} ${defender.name} for ${res.dealt}` +
      (res.absorbed ? ` (${res.absorbed} soaked by shield)` : '') +
      (fc.backstab ? ' — backstab!' : '') + '.',
      attacker.side === 'ally' ? 'good' : 'bad');
    if (opts.onHit) opts.onHit(defender);
    if (res.died) {
      events.push({ type: 'death', unit: defender, target: defender });
      pushLog(state, defender.name + ' falls!', defender.side === 'enemy' ? 'gold' : 'bad');
    }
  }
  // Counterattack, if the defender still stands and can reach.
  if (defender.alive && attacker.alive && fc.counter) {
    const c = fc.counter;
    const cRoll = rollPercent(state.rng);
    defender.facing = attacker.x >= defender.x ? 1 : -1;
    if (cRoll > c.hit) {
      const reason = missReason(state, defender, attacker);
      events.push({ type: 'miss', unit: defender, target: attacker, reason, counter: true });
      pushLog(state, `${defender.name}'s counter missed — ${reason}.`, defender.side === 'ally' ? 'bad' : 'good');
    } else {
      const res = damageUnit(state, attacker, c.dmg);
      events.push({ type: 'counter', unit: defender, target: attacker, amount: res.dealt, absorbed: res.absorbed });
      pushLog(state, `${defender.name} counters ${attacker.name} for ${res.dealt}.`,
        defender.side === 'ally' ? 'good' : 'bad');
      if (res.died) {
        events.push({ type: 'death', unit: attacker, target: attacker });
        pushLog(state, attacker.name + ' falls to the counter!', attacker.side === 'enemy' ? 'gold' : 'bad');
      }
    }
  }
  return events;
}

// Skill resolution that is not a plain attack. Returns animation events.
export function resolveSkill(state, unit, targetTile, targetUnit) {
  const skill = skillOf(unit);
  const events = [];
  unit.skillCd = skill.cd;
  if (skill.id === 'aegis') {
    applyStatus(state, unit, 'shield', 2, 10);
    applyStatus(state, unit, 'aegis', 1, 3);
    events.push({ type: 'buff', unit, target: unit, label: 'AEGIS' });
    pushLog(state, unit.name + ' raises the Aegis Wall (+10 shield).', 'good');
  } else if (skill.id === 'mend') {
    const healed = healUnit(targetUnit, 14);
    delete targetUnit.statuses.poison;
    delete targetUnit.statuses.burn;
    delete targetUnit.statuses.stun;
    events.push({ type: 'heal', unit, target: targetUnit, amount: healed });
    pushLog(state, `${unit.name} mends ${targetUnit.name} for ${healed} HP and cleanses status.`, 'good');
  } else if (skill.id === 'pierce') {
    events.push(...resolveAttack(state, unit, targetUnit, { pierce: true }));
  } else if (skill.id === 'venom' || skill.id === 'jab' || skill.id === 'hexbolt') {
    events.push(...resolveAttack(state, unit, targetUnit, {
      onHit: (t) => { if (applyStatus(state, t, 'poison', 3, 4)) pushLog(state, t.name + ' is poisoned.', 'gold'); },
    }));
  } else if (skill.id === 'slam') {
    events.push(...resolveAttack(state, unit, targetUnit, {
      atkBonus: 2,
      onHit: (t) => { if (applyStatus(state, t, 'stun', 1, 0)) pushLog(state, t.name + ' is stunned!', 'bad'); },
    }));
  } else if (skill.id === 'fireball' || skill.id === 'nova') {
    const centre = skill.id === 'nova' ? { x: unit.x, y: unit.y } : targetTile;
    const flat = skill.id === 'nova' ? 8 : 9;
    events.push({ type: 'blast', unit, target: null, tile: centre, radius: skill.radius });
    pushLog(state, skill.id === 'nova'
      ? unit.name + ' unleashes Thorn Nova!'
      : unit.name + ' hurls a fireball!', unit.side === 'ally' ? 'good' : 'bad');
    for (const victim of state.units) {
      if (!victim.alive || victim === unit) continue;
      if (Math.abs(victim.x - centre.x) > 1 || Math.abs(victim.y - centre.y) > 1) continue;
      if (skill.id === 'nova' && victim.side === unit.side) continue;
      const res = damageUnit(state, victim, flat);
      events.push({ type: 'hit', unit, target: victim, amount: res.dealt, absorbed: res.absorbed });
      pushLog(state, `  ${victim.name} takes ${res.dealt} ${skill.id === 'nova' ? 'thorn' : 'fire'} damage.`,
        victim.side === 'enemy' ? 'good' : 'bad');
      if (skill.id === 'fireball' && victim.alive) applyStatus(state, victim, 'burn', 2, 3);
      if (res.died) {
        events.push({ type: 'death', unit: victim, target: victim });
        pushLog(state, victim.name + ' falls!', victim.side === 'enemy' ? 'gold' : 'bad');
      }
    }
  }
  return events;
}

// Start-of-phase upkeep for one side: poison/burn ticks, camp healing,
// cooldowns, guard/aegis expiry, stun consumption. Returns events + the
// set of unit ids that must skip this phase.
export function tickPhaseStart(state, side) {
  const events = [];
  const stunned = new Set();
  for (const unit of state.units) {
    if (!unit.alive || unit.side !== side) continue;
    unit.acted = false;
    unit.moved = false;
    if (unit.skillCd > 0) unit.skillCd--;
    delete unit.statuses.guard;
    delete unit.statuses.aegis;
    for (const kind of ['poison', 'burn']) {
      const st = unit.statuses[kind];
      if (!st) continue;
      const res = damageUnit(state, unit, st.power);
      events.push({ type: 'hit', unit: null, target: unit, amount: res.dealt, status: kind });
      pushLog(state, `${unit.name} suffers ${res.dealt} ${kind} damage.`, unit.side === 'ally' ? 'bad' : 'good');
      st.turns--;
      if (st.turns <= 0) delete unit.statuses[kind];
      if (res.died) {
        events.push({ type: 'death', unit, target: unit });
        pushLog(state, unit.name + ' succumbs to ' + kind + '!', 'gold');
      }
    }
    if (!unit.alive) continue;
    if (unit.statuses.shield) {
      unit.statuses.shield.turns--;
      if (unit.statuses.shield.turns <= 0) delete unit.statuses.shield;
    }
    const ground = terrainAt(state.map, unit.x, unit.y);
    if (ground.heal && unit.hp < unit.maxHp) {
      const healed = healUnit(unit, ground.heal);
      events.push({ type: 'heal', unit: null, target: unit, amount: healed });
      pushLog(state, `${unit.name} rests at the camp and recovers ${healed} HP.`, 'good');
    }
    if (unit.statuses.stun) {
      stunned.add(unit.id);
      unit.acted = true;
      delete unit.statuses.stun;
      pushLog(state, unit.name + ' is stunned and loses the phase.', 'bad');
    }
  }
  return { events, stunned };
}

export const classLabel = (unit) => classOf(unit).name;
