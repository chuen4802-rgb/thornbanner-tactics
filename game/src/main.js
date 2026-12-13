// main.js — the conductor. Owns the battle state, selection and targeting
// modes, turn flow (player phase, enemy AI phase, upkeep), animation timing
// and the render loop. Rules live in combat.js/ai.js, drawing in render.js,
// HUD in ui.js; this file only sequences them.

import { TILE, manhattan, ratingFor, tileKey } from './config.js';
import { MAPS } from './maps.js';
import { skillOf } from './units.js';
import { alliesOf, checkBattleEnd, createGame, enemiesOf, pushLog, unitAt, unitById } from './state.js';
import { attackableEnemies, blastTiles, canAttackFrom, reachableTiles, tilesInRange } from './pathfinding.js';
import { forecastAttack, resolveAttack, resolveSkill, tickPhaseStart } from './combat.js';
import { enemyDangerTiles, planEnemyActivation } from './ai.js';
import { createEffects } from './effects.js';
import { createAudio } from './audio.js';
import { drawScene } from './render.js';
import { createUi } from './ui.js';
import { attachInput } from './input.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const fx = createEffects();
const audio = createAudio();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Fit the fixed 1280x720 stage into any window without distorting it.
function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  document.getElementById('stage').style.transform =
    `translate(-50%, -50%) scale(${scale})`;
}
window.addEventListener('resize', fitStage);
fitStage();

const G = {
  state: createGame(0, 'normal'),
  pickedMap: 0,
  difficulty: 'normal',
  selectedId: null,
  hover: null,
  mode: 'idle', // idle | attack | skill
  busy: false,
  preMove: null, // {unitId, x, y} for Undo
  forecast: null,
  forecastHint: null,
  onTitle: true,
};

const selected = () => (G.selectedId ? unitById(G.state, G.selectedId) : null);
const log = (text, kind) => pushLog(G.state, text, kind);

const ui = createUi({
  onEndTurn: () => endPlayerPhase(),
  onHelp: (open) => ui.showHelp(open),
  onMute: () => audio.toggleMute(),
  onStart: () => { audio.startMusic(); startBattle(G.pickedMap); },
  onPickMap: (i) => { G.pickedMap = i; audio.play('select'); ui.showTitle(i, G.difficulty, 2); previewMap(i); },
  onPickDifficulty: (d) => { G.difficulty = d; audio.play('select'); ui.showTitle(G.pickedMap, d, 2); },
  onNextMap: () => startBattle(Math.min(MAPS.length - 1, G.state.mapIndex + 1)),
  onReplay: () => startBattle(G.state.mapIndex),
  onTitle: () => showTitleScreen(),
  onChip: (id) => {
    const unit = unitById(G.state, id);
    if (!unit || !unit.alive) return;
    if (unit.side === 'ally' && !unit.acted && G.state.phase === 'player') selectUnit(unit);
    else { G.hover = { x: unit.x, y: unit.y }; refresh(); }
  },
  onAction: (id) => handleAction(id),
});

function previewMap(i) {
  G.state = createGame(i, G.difficulty);
  G.selectedId = null;
  G.mode = 'idle';
  refresh();
}

function showTitleScreen() {
  G.onTitle = true;
  ui.hideVictory();
  previewMap(G.pickedMap);
  ui.showTitle(G.pickedMap, G.difficulty, 2);
}

function startBattle(mapIndex) {
  G.onTitle = false;
  G.pickedMap = mapIndex;
  G.state = createGame(mapIndex, G.difficulty);
  G.selectedId = null;
  G.mode = 'idle';
  G.preMove = null;
  G.forecast = null;
  ui.hideTitle();
  ui.hideVictory();
  log(G.state.map.chapter + ' — ' + G.state.map.name, 'gold');
  log(G.state.map.intro);
  log('Objective: ' + G.state.map.objective.text + '.', 'gold');
  ui.flashBanner('YOUR PHASE');
  audio.play('turn');
  const first = alliesOf(G.state).find((u) => !u.acted);
  if (first) selectUnit(first, true);
  refresh();
}

// ---------- selection & view ----------
function selectUnit(unit, quiet = false) {
  G.selectedId = unit.id;
  G.mode = 'idle';
  G.forecast = null;
  if (!quiet) audio.play('select');
  refresh();
}

function deselect() {
  G.selectedId = null;
  G.mode = 'idle';
  G.forecast = null;
  refresh();
}

function currentView() {
  const state = G.state;
  const unit = selected();
  const view = {
    hover: G.hover, selectedId: G.selectedId,
    reachable: null, attackTiles: null, healTiles: null,
    aoeTiles: [], path: null, targetIds: new Set(), dangerTiles: null,
  };
  if (G.hover) {
    const hovered = unitAt(state, G.hover.x, G.hover.y);
    if (hovered && hovered.side === 'enemy' && state.phase === 'player' && !unit) {
      view.dangerTiles = enemyDangerTiles(state, hovered);
    }
  }
  if (!unit || !unit.alive || unit.acted || state.phase !== 'player') return view;
  const skill = skillOf(unit);
  if (G.mode === 'skill' && skill.target === 'tile' && G.hover) {
    view.aoeTiles = blastTiles(G.hover.x, G.hover.y, skill.radius || 1);
  }
  if (G.mode === 'skill' && skill.target !== 'self') {
    const tiles = tilesInRange(unit.x, unit.y, skill.range[0], skill.range[1]);
    const wash = new Map(tiles.map((t) => [tileKey(t.x, t.y), t]));
    if (skill.target === 'ally') view.healTiles = wash;
    else view.attackTiles = wash;
    for (const u of state.units) {
      if (!u.alive) continue;
      const d = manhattan(unit.x, unit.y, u.x, u.y);
      if (d < skill.range[0] || d > skill.range[1]) continue;
      if (skill.target === 'enemy' && u.side === 'enemy') view.targetIds.add(u.id);
      if (skill.target === 'ally' && u.side === 'ally') view.targetIds.add(u.id);
    }
    return view;
  }
  if (!unit.moved) {
    view.reachable = reachableTiles(state, unit);
    if (G.hover) {
      const entry = view.reachable.get(tileKey(G.hover.x, G.hover.y));
      if (entry && entry.path.length) view.path = entry.path;
    }
  }
  const attackWash = new Map();
  for (const t of tilesInRange(unit.x, unit.y, unit.rangeMin, unit.rangeMax)) {
    attackWash.set(tileKey(t.x, t.y), t);
  }
  view.attackTiles = attackWash;
  for (const foe of attackableEnemies(state, unit)) view.targetIds.add(foe.id);
  return view;
}

function actionButtons() {
  const unit = selected();
  const playerPhase = G.state.phase === 'player' && !G.busy;
  if (!unit || unit.side !== 'ally' || unit.acted) {
    return [
      { id: 'next', label: 'Next unit', sub: 'Tab', disabled: !playerPhase },
      { id: 'end', label: 'End turn', sub: 'E', disabled: !playerPhase },
    ];
  }
  const skill = skillOf(unit);
  const foes = attackableEnemies(G.state, unit);
  return [
    { id: 'attack', label: 'Attack', sub: foes.length ? foes.length + ' in range' : 'none in range',
      disabled: !playerPhase || !foes.length, armed: G.mode === 'attack' },
    { id: 'skill', label: skill.name,
      sub: unit.skillCd > 0 ? 'ready in ' + unit.skillCd + ' turns' : 'skill ready',
      disabled: !playerPhase || unit.skillCd > 0, armed: G.mode === 'skill' },
    { id: 'wait', label: 'Wait · Guard', sub: '+3 defence', disabled: !playerPhase },
    { id: 'undo', label: 'Undo move', sub: G.preMove && G.preMove.unitId === unit.id ? 'take it back' : 'no move yet',
      disabled: !playerPhase || !G.preMove || G.preMove.unitId !== unit.id },
  ];
}

function refresh() {
  const state = G.state;
  ui.renderTopBar(state);
  ui.renderTurnOrder(state, G.selectedId);
  const hovered = G.hover ? unitAt(state, G.hover.x, G.hover.y) : null;
  ui.renderUnitCard(state, hovered || selected());
  ui.renderForecast(G.forecast, G.forecastHint);
  ui.renderActions(actionButtons());
  ui.renderLog(state);
}

// ---------- actions ----------
async function animateMove(unit, path) {
  G.busy = true;
  audio.play('move');
  for (const [x, y] of path) {
    unit.x = x; unit.y = y;
    const t0 = performance.now();
    await new Promise((resolve) => {
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / 110);
        unit.drawX += (x - unit.drawX) * Math.min(1, k + 0.35);
        unit.drawY += (y - unit.drawY) * Math.min(1, k + 0.35);
        if (k >= 1) { unit.drawX = x; unit.drawY = y; resolve(); }
        else requestAnimationFrame(step);
      };
      step();
    });
  }
  G.busy = false;
}

async function moveSelectedTo(entry) {
  const unit = selected();
  G.preMove = { unitId: unit.id, x: unit.x, y: unit.y };
  unit.moved = true;
  unit.facing = entry.x >= unit.x ? 1 : -1;
  refresh();
  await animateMove(unit, entry.path);
  log(unit.name + ' moves up. Attack, skill, or wait — Undo takes it back.');
  refresh();
}

function afterUnitActs(unit) {
  unit.acted = true;
  G.preMove = null;
  G.mode = 'idle';
  G.forecast = null;
  refresh();
  if (maybeFinishBattle()) return;
  const next = alliesOf(G.state).find((u) => !u.acted);
  if (next) selectUnit(next, true);
  else {
    G.selectedId = null;
    log('All blades have acted. End the turn when ready.', 'gold');
    refresh();
  }
}

function playCombatAudio(events, actor) {
  const types = events.map((e) => e.type);
  if (types.includes('blast')) audio.play('blast');
  else if (actor && (actor.classId === 'archer' || actor.classId === 'bowman')) audio.play('bow');
  else if (actor && (actor.classId === 'mage' || actor.classId === 'hexer')) audio.play('magic');
  else if (actor) audio.play('sword');
  if (types.includes('crit')) setTimeout(() => audio.play('crit'), 160);
  else if (types.includes('hit') || types.includes('counter')) setTimeout(() => audio.play('hit'), 160);
  if (types.includes('miss')) setTimeout(() => audio.play('miss'), 160);
  if (types.includes('heal')) audio.play('heal');
  if (types.includes('buff')) audio.play('buff');
  if (types.includes('death')) setTimeout(() => audio.play('death'), 300);
}

async function doAttack(target) {
  const unit = selected();
  if (!unit || G.busy) return;
  G.busy = true;
  const events = resolveAttack(G.state, unit, target);
  fx.playEvents(events, performance.now());
  playCombatAudio(events, unit);
  refresh();
  await sleep(620);
  G.busy = false;
  afterUnitActs(unit);
}

async function doSkill(targetTile, targetUnit) {
  const unit = selected();
  if (!unit || G.busy) return;
  G.busy = true;
  const events = resolveSkill(G.state, unit, targetTile, targetUnit);
  fx.playEvents(events, performance.now());
  playCombatAudio(events, unit);
  refresh();
  await sleep(720);
  G.busy = false;
  afterUnitActs(unit);
}

function handleAction(id) {
  const unit = selected();
  if (id === 'end') { endPlayerPhase(); return; }
  if (id === 'next') { cycleUnit(); return; }
  if (!unit || G.busy || G.state.phase !== 'player') return;
  if (id === 'attack') {
    G.mode = G.mode === 'attack' ? 'idle' : 'attack';
    G.forecastHint = 'Choose a foe ringed in gold — the forecast updates as you hover.';
    audio.play('select');
    refresh();
  } else if (id === 'skill') {
    const skill = skillOf(unit);
    if (skill.target === 'self') { doSkill(null, unit); return; }
    G.mode = G.mode === 'skill' ? 'idle' : 'skill';
    G.forecastHint = skill.target === 'tile'
      ? skill.name + ': hover to preview the blast, click to loose it. Friendly fire is real.'
      : skill.name + ': ' + skill.desc;
    audio.play('select');
    refresh();
  } else if (id === 'wait') {
    unit.statuses.guard = { turns: 1, power: 3 };
    log(unit.name + ' waits on guard (+3 defence).');
    audio.play('buff');
    afterUnitActs(unit);
  } else if (id === 'undo' && G.preMove && G.preMove.unitId === unit.id) {
    unit.x = G.preMove.x; unit.y = G.preMove.y;
    unit.drawX = unit.x; unit.drawY = unit.y;
    unit.moved = false;
    G.preMove = null;
    log(unit.name + ' steps back. Move undone.');
    audio.play('select');
    refresh();
  }
}

function cycleUnit() {
  const ready = alliesOf(G.state).filter((u) => !u.acted);
  if (!ready.length) { audio.play('denied'); return; }
  const idx = ready.findIndex((u) => u.id === G.selectedId);
  selectUnit(ready[(idx + 1) % ready.length]);
}

// ---------- input ----------
function updateForecastForHover() {
  G.forecast = null;
  const unit = selected();
  if (!unit || !G.hover || unit.acted || G.state.phase !== 'player') return;
  const target = unitAt(G.state, G.hover.x, G.hover.y);
  if (!target || target.side !== 'enemy') return;
  const skill = skillOf(unit);
  if (G.mode === 'skill' && skill.target === 'enemy') {
    const d = manhattan(unit.x, unit.y, target.x, target.y);
    if (d >= skill.range[0] && d <= skill.range[1]) {
      G.forecast = forecastAttack(G.state, unit, target,
        skill.id === 'pierce' ? { pierce: true } : {});
    }
    return;
  }
  if (canAttackFrom(G.state, unit, unit.x, unit.y, target)) {
    G.forecast = forecastAttack(G.state, unit, target);
  }
}

attachInput(canvas, {
  onHover(x, y) {
    if (!G.hover || G.hover.x !== x || G.hover.y !== y) {
      G.hover = { x, y };
      updateForecastForHover();
      refresh();
    }
  },
  onHoverLeave() {
    G.hover = null;
    G.forecast = null;
    refresh();
  },
  async onTileClick(x, y) {
    audio.startMusic();
    if (G.busy || G.onTitle || G.state.phase !== 'player') return;
    const clicked = unitAt(G.state, x, y);
    const unit = selected();
    if (unit && !unit.acted) {
      const skill = skillOf(unit);
      if (G.mode === 'skill') {
        if (skill.target === 'tile') {
          const d = manhattan(unit.x, unit.y, x, y);
          if (d >= skill.range[0] && d <= skill.range[1]) { doSkill({ x, y }, null); return; }
        } else if (clicked && skill.target === 'enemy' && clicked.side === 'enemy') {
          const d = manhattan(unit.x, unit.y, x, y);
          if (d >= skill.range[0] && d <= skill.range[1]) { doSkill(null, clicked); return; }
        } else if (clicked && skill.target === 'ally' && clicked.side === 'ally') {
          const d = manhattan(unit.x, unit.y, x, y);
          if (d >= skill.range[0] && d <= skill.range[1]) { doSkill(null, clicked); return; }
        }
        audio.play('denied');
        return;
      }
      if (clicked && clicked.side === 'enemy' &&
          canAttackFrom(G.state, unit, unit.x, unit.y, clicked)) {
        doAttack(clicked);
        return;
      }
      if (!unit.moved && !clicked) {
        const entry = reachableTiles(G.state, unit).get(tileKey(x, y));
        if (entry && entry.path.length) { await moveSelectedTo(entry); return; }
      }
    }
    if (clicked && clicked.side === 'ally' && !clicked.acted) { selectUnit(clicked); return; }
    if (clicked && clicked.side === 'enemy') {
      G.forecastHint = clicked.name + ': red wash is everywhere it can strike next phase. ' +
        'Select a blade, then hover it in range for the forecast.';
      refresh();
      return;
    }
    deselect();
  },
  onCancel() {
    if (G.mode !== 'idle') { G.mode = 'idle'; refresh(); }
    else deselect();
  },
  onKey(intent) {
    audio.startMusic();
    if (intent === 'help') { ui.showHelp(true); return; }
    if (intent === 'mute') { audio.toggleMute(); return; }
    if (G.onTitle || G.busy) return;
    if (intent === 'nextUnit') cycleUnit();
    else if (intent === 'wait') handleAction('wait');
    else if (intent === 'endTurn') endPlayerPhase();
    else if (intent === 'undo') handleAction('undo');
    else if (intent === 'attackMode') handleAction('attack');
    else if (intent === 'skillMode') handleAction('skill');
    else if (intent === 'cancel') { G.mode = 'idle'; refresh(); }
    else if (intent === 'confirm' && G.hover) {
      const target = unitAt(G.state, G.hover.x, G.hover.y);
      const unit = selected();
      if (unit && target && target.side === 'enemy' &&
          canAttackFrom(G.state, unit, unit.x, unit.y, target)) doAttack(target);
    }
  },
});

// ---------- turn flow ----------
async function endPlayerPhase() {
  if (G.busy || G.onTitle || G.state.phase !== 'player') return;
  G.busy = true;
  G.selectedId = null;
  G.mode = 'idle';
  G.forecast = null;
  G.state.phase = 'enemy';
  log('— Enemy phase —', 'bad');
  ui.flashBanner('ENEMY PHASE');
  audio.play('turn');
  refresh();
  await sleep(650);

  const upkeep = tickPhaseStart(G.state, 'enemy');
  fx.playEvents(upkeep.events, performance.now());
  refresh();
  if (maybeFinishBattle()) { G.busy = false; return; }
  await sleep(420);

  for (const enemy of enemiesOf(G.state)) {
    if (!enemy.alive || enemy.acted) continue;
    if (checkBattleEnd(G.state)) break;
    const plan = planEnemyActivation(G.state, enemy);
    if (plan.moveTo) {
      const path = plan.path;
      enemy.facing = plan.moveTo.x >= enemy.x ? 1 : -1;
      await animateMove(enemy, path);
    }
    if (plan.action.kind === 'attack') {
      const target = unitById(G.state, plan.action.targetId);
      if (target && target.alive) {
        const events = resolveAttack(G.state, enemy, target);
        fx.playEvents(events, performance.now());
        playCombatAudio(events, enemy);
        refresh();
        await sleep(640);
      }
    } else if (plan.action.kind === 'skill') {
      const target = plan.action.targetId ? unitById(G.state, plan.action.targetId) : null;
      const events = resolveSkill(G.state, enemy, plan.action.tile || null, target);
      fx.playEvents(events, performance.now());
      playCombatAudio(events, enemy);
      refresh();
      await sleep(720);
    } else {
      enemy.statuses.guard = { turns: 1, power: 3 };
    }
    enemy.acted = true;
    refresh();
    if (maybeFinishBattle()) { G.busy = false; return; }
    await sleep(180);
  }

  G.state.turn++;
  G.state.phase = 'player';
  const playerUpkeep = tickPhaseStart(G.state, 'player');
  fx.playEvents(playerUpkeep.events, performance.now());
  log('— Turn ' + G.state.turn + ': your phase —', 'gold');
  ui.flashBanner('YOUR PHASE');
  audio.play('turn');
  G.busy = false;
  refresh();
  if (maybeFinishBattle()) return;
  const first = alliesOf(G.state).find((u) => !u.acted);
  if (first) selectUnit(first, true);
}

function maybeFinishBattle() {
  const end = checkBattleEnd(G.state);
  if (!end || G.state.phase === 'over') return Boolean(end);
  G.state.phase = 'over';
  const allies = alliesOf(G.state).length;
  const rating = ratingFor(G.state.turn, allies, 5, G.state.map.objective.turns);
  G.state.result = { ...end, rating };
  log(end.won ? 'VICTORY — ' + end.reason : 'DEFEAT — ' + end.reason, end.won ? 'gold' : 'bad');
  audio.play(end.won ? 'victory' : 'defeat');
  refresh();
  setTimeout(() => ui.showVictory(G.state, G.state.result), 900);
  return true;
}

// ---------- render loop ----------
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  for (const unit of G.state.units) {
    unit.drawX += (unit.x - unit.drawX) * Math.min(1, dt * 14);
    unit.drawY += (unit.y - unit.drawY) * Math.min(1, dt * 14);
  }
  fx.update(dt);
  drawScene(ctx, G.state, currentView(), fx, now);
  requestAnimationFrame(frame);
}

// Exposed for shots.js deterministic scenes.
Object.assign(G, {
  ui, audio, fx, log, refresh, selectUnit, startBattle, showTitleScreen,
  setHover(x, y) { G.hover = { x, y }; updateForecastForHover(); refresh(); },
  armSkill() { handleAction('skill'); },
  finishBattle() { return maybeFinishBattle(); },
  tileSize: TILE,
});

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  applyShot(G, shot);
} else {
  showTitleScreen();
}
requestAnimationFrame(frame);
