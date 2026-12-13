// ui.js — the DOM HUD around the canvas: top bar, turn-order chips, unit
// card, combat forecast, action buttons, terrain legend, battle log and the
// title / victory / help sheets. It renders state; main.js owns decisions.

import { DIFFICULTIES } from './config.js';
import { LEGEND_ORDER, TERRAIN, terrainAt } from './terrain.js';
import { CLASSES, STATUS_INFO, classOf, skillOf } from './units.js';
import { MAPS } from './maps.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createUi(handlers) {
  const el = {
    mapname: $('mapname'), objective: $('objective'), turnno: $('turnno'),
    phasepill: $('phasepill'), endturn: $('endturn'), turnorder: $('turnorder'),
    unitbody: $('unitbody'), forecastbody: $('forecastbody'), actions: $('actions'),
    legend: $('legend'), log: $('log'), status: $('status'),
    title: $('titleoverlay'), victory: $('victoryoverlay'), help: $('helpoverlay'),
    banner: $('bannerflash'), bannertext: $('bannertext'),
  };

  const legendBits = {
    F: '+2 def · +20 eva', H: '+15 hit · +1 rng', C: 'heal 6 · +2 def',
    R: 'fast', '~': 'blocked', '.': '',
  };
  el.legend.innerHTML = LEGEND_ORDER.map((g) => {
    const t = TERRAIN[g];
    const bits = legendBits[g];
    return `<span title="${esc(t.desc)}"><i style="background:${t.swatch}"></i>${t.name}` +
      (bits ? ' <span style="color:#8f7fb5">' + bits + '</span>' : '') + '</span>';
  }).join('');

  el.endturn.addEventListener('click', () => handlers.onEndTurn());
  $('helpbtn').addEventListener('click', () => handlers.onHelp(true));
  $('helpclose').addEventListener('click', () => handlers.onHelp(false));
  $('mutebtn').addEventListener('click', (e) => {
    e.currentTarget.innerHTML = handlers.onMute() ? '&#128263;' : '&#128266;';
  });
  $('startbtn').addEventListener('click', () => handlers.onStart());
  $('nextmapbtn').addEventListener('click', () => handlers.onNextMap());
  $('replaybtn').addEventListener('click', () => handlers.onReplay());
  $('titlebtn').addEventListener('click', () => handlers.onTitle());

  // Title sheet: chapter cards, difficulty, roster.
  $('mapcards').innerHTML = MAPS.map((m, i) => `
    <div class="mapcard" data-map="${i}">
      <div class="no">${esc(m.chapter).toUpperCase()}</div>
      <h3>${esc(m.name)}</h3>
      <p>${esc(m.blurb)}</p>
      <div class="obj">&#9873; ${esc(m.objective.text)}</div>
    </div>`).join('');
  $('mapcards').addEventListener('click', (e) => {
    const card = e.target.closest('.mapcard');
    if (card) handlers.onPickMap(Number(card.dataset.map));
  });
  $('diffbtns').innerHTML = Object.values(DIFFICULTIES).map((d) =>
    `<button type="button" data-diff="${d.id}">${d.label}</button>`).join(' ');
  $('diffbtns').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (btn) handlers.onPickDifficulty(btn.dataset.diff);
  });
  $('roster').innerHTML = ['knight', 'archer', 'mage', 'cleric', 'scout'].map((id) => {
    const c = CLASSES[id];
    return `<span><b style="color:${c.accent}">${c.name}</b>${esc(c.weapon)}</span>`;
  }).join('');

  let bannerTimer = null;
  function flashBanner(text) {
    el.bannertext.textContent = text;
    el.banner.style.display = 'flex';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { el.banner.style.display = 'none'; }, 1150);
  }

  function renderTopBar(state) {
    el.mapname.textContent = state.map.chapter + ' — ' + state.map.name;
    const obj = state.map.objective;
    let extra = '';
    if (obj.type === 'defend') extra = ` · dawn in ${Math.max(0, obj.turns - state.turn + 1)} turns`;
    el.objective.innerHTML = 'Objective: <b>' + esc(obj.text) + '</b>' + esc(extra) +
      ` · foes left ${state.units.filter((u) => u.alive && u.side === 'enemy').length}`;
    el.turnno.textContent = state.turn;
    const player = state.phase === 'player';
    el.phasepill.textContent = state.phase === 'over' ? 'Battle over'
      : player ? 'Your phase' : 'Enemy phase';
    el.phasepill.className = 'pill ' + (player ? 'player' : 'enemy');
    el.endturn.disabled = !player;
  }

  function renderTurnOrder(state, selectedId) {
    const order = [...state.units].sort((a, b) =>
      (a.side === b.side ? a.id - b.id : a.side === 'ally' ? -1 : 1));
    el.turnorder.innerHTML = order.map((u) => {
      const cls = classOf(u);
      const classes = ['chip', u.side, u.alive ? '' : 'dead',
        u.acted && u.side === 'ally' ? 'acted' : '',
        u.id === selectedId ? 'selected' : ''].join(' ');
      return `<span class="${classes}" data-unit="${u.id}" title="${esc(u.name)} — ${esc(cls.name)}">
        <span class="dot" style="background:${cls.accent}">${cls.glyph}</span>
        ${esc(u.name.split(' ').pop())} <span class="hp">${u.hp}/${u.maxHp}</span></span>`;
    }).join('');
  }
  el.turnorder.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (chip) handlers.onChip(Number(chip.dataset.unit));
  });

  function statusText(unit) {
    return Object.entries(unit.statuses)
      .filter(([k]) => STATUS_INFO[k])
      .map(([k, st]) => STATUS_INFO[k].label + (k === 'shield' ? ' ' + st.power : ' ' + st.turns + 't'))
      .join(' · ');
  }

  function renderUnitCard(state, unit) {
    if (!unit) {
      el.unitbody.innerHTML = '<div style="color:#b9a8d9;font-size:14px;line-height:1.5">' +
        'Click a blue unit to move and strike. Hover any unit to inspect it; ' +
        'hover a foe with a unit selected to read the forecast.</div>';
      return;
    }
    const cls = classOf(unit);
    const skill = skillOf(unit);
    const ground = terrainAt(state.map, unit.x, unit.y);
    const frac = Math.max(0, Math.round((unit.hp / unit.maxHp) * 100));
    el.unitbody.innerHTML = `
      <div id="unithead">
        <span id="unitname">${esc(unit.name)}</span>
        <span id="unitclass">${esc(cls.name)} · ${esc(cls.title)}</span>
        <span id="unitstatus">${esc(statusText(unit))}</span>
      </div>
      <div class="hpbar ${unit.side === 'enemy' ? 'enemy' : ''}">
        <i style="width:${frac}%"></i><span>HP ${unit.hp} / ${unit.maxHp}</span>
      </div>
      <div class="statgrid">
        <span><span class="lab">ATK</span> <b>${unit.atk}</b></span>
        <span><span class="lab">DEF</span> <b>${unit.def}</b></span>
        <span><span class="lab">HIT</span> <b>${unit.hit}</b></span>
        <span><span class="lab">EVA</span> <b>${unit.eva}</b></span>
        <span><span class="lab">CRIT</span> <b>${unit.crit}%</b></span>
        <span><span class="lab">MOVE</span> <b>${unit.move}</b></span>
        <span><span class="lab">RNG</span> <b>${unit.rangeMin}-${unit.rangeMax}</b></span>
        <span><span class="lab">TILE</span> <b>${esc(ground.name.replace('Old road', 'Road').replace('High ground', 'High').replace('Banner camp', 'Camp').replace('Thornwood', 'Wood'))}</b></span>
      </div>
      <div id="unitskill"><b>${esc(skill.name)}</b>${unit.skillCd > 0
        ? ' (ready in ' + unit.skillCd + ')' : ' (ready)'} — ${esc(skill.desc)}</div>`;
  }

  function forecastRow(label, value, cls = '') {
    return `<div class="frow"><span class="lab">${label}</span><b class="${cls}">${value}</b></div>`;
  }

  function renderForecast(fc, hint) {
    if (!fc) {
      el.forecastbody.innerHTML = `<div class="hint">${esc(hint ||
        'Select a unit, then hover a foe in range: damage, hit chance, crit and the counter are all shown before you commit.')}</div>`;
      return;
    }
    const a = fc.attacker, d = fc.defender;
    let html = `<div class="vs"><span style="color:#8cd8ff">${esc(a.name)}</span>
      <span class="arrow">&#9876;</span>
      <span style="color:#ffa4a4">${esc(d.name)}</span></div>`;
    html += forecastRow('Damage', fc.dmg + (fc.lethal ? ' — LETHAL' : ''), fc.lethal ? 'killmark' : '');
    html += forecastRow('Hit chance', fc.hit + '%' +
      (fc.defenderTerrain.eva ? ` (${fc.defenderTerrain.name} +${fc.defenderTerrain.eva} eva)` : ''));
    html += forecastRow('Crit chance', fc.crit + '%' + (fc.backstab ? ' — backstab!' : ''));
    html += fc.counter
      ? forecastRow('Counter', fc.counter.dmg + ' dmg · ' + fc.counter.hit + '% hit' +
          (fc.counterLethal ? ' — YOU DIE' : ''), fc.counterLethal ? 'killmark' : '')
      : forecastRow('Counter', 'none — out of reach');
    el.forecastbody.innerHTML = html;
  }

  // buttons: [{id,label,sub,disabled,armed}]
  function renderActions(buttons) {
    el.actions.innerHTML = buttons.map((b) =>
      `<button type="button" data-action="${b.id}" ${b.disabled ? 'disabled' : ''}
        class="${b.armed ? 'armed' : ''}">${esc(b.label)}${b.sub ? `<small>${esc(b.sub)}</small>` : ''}</button>`
    ).join('');
  }
  el.actions.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (btn && !btn.disabled) handlers.onAction(btn.dataset.action);
  });

  function renderLog(state) {
    const tail = state.log.slice(-3);
    el.log.innerHTML = tail.map((entry) =>
      `<div class="${entry.kind}">${esc(entry.text)}</div>`).join('');
    const last = tail[tail.length - 1];
    if (last) el.status.textContent = last.text;
  }

  function showTitle(pickedMap, difficultyId, unlocked) {
    document.querySelectorAll('.mapcard').forEach((card, i) => {
      card.classList.toggle('picked', i === pickedMap);
      card.style.opacity = i <= unlocked ? '1' : '0.55';
    });
    document.querySelectorAll('#diffbtns button').forEach((btn) => {
      btn.classList.toggle('picked', btn.dataset.diff === difficultyId);
    });
    el.title.classList.add('open');
  }
  const hideTitle = () => el.title.classList.remove('open');

  function showVictory(state, result) {
    $('victorykicker').textContent = result.won ? 'CHAPTER COMPLETE' : 'THE BANNER FALLS';
    $('victorytitle').textContent = result.won ? 'VICTORY' : 'DEFEAT';
    $('victoryrating').textContent = result.won ? result.rating : '—';
    const alive = state.units.filter((u) => u.alive && u.side === 'ally').length;
    $('victorystats').innerHTML =
      `<span><b>${state.turn}</b>turns</span>` +
      `<span><b>${alive}/5</b>blades standing</span>` +
      `<span><b>${state.kills}</b>foes felled</span>` +
      `<span style="max-width:230px;text-align:left;font-size:14px">${esc(result.reason)}</span>`;
    $('nextmapbtn').style.display = result.won && state.mapIndex < MAPS.length - 1 ? '' : 'none';
    el.victory.classList.add('open');
  }
  const hideVictory = () => el.victory.classList.remove('open');
  const showHelp = (open) => el.help.classList.toggle('open', open);

  return {
    flashBanner, renderTopBar, renderTurnOrder, renderUnitCard,
    renderForecast, renderActions, renderLog,
    showTitle, hideTitle, showVictory, hideVictory, showHelp,
  };
}
