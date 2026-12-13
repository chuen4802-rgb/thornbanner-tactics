// shots.js — deterministic scenes for the entry screenshots, reached with
// ?shot=cover|title|battle|victory. Each one stages a real mid-battle state
// through the same controller a player uses (selection, hover forecast,
// skill targeting), so what the screenshot shows is what the game does.

function find(G, side, classId, nth = 0) {
  return G.state.units.filter((u) => u.side === side && u.classId === classId)[nth];
}

function place(unit, x, y, hp) {
  unit.x = x; unit.y = y;
  unit.drawX = x; unit.drawY = y;
  if (hp !== undefined) unit.hp = hp;
  unit.acted = false;
  unit.moved = false;
}

function setLog(G, entries) {
  G.state.log.length = 0;
  for (const [text, kind] of entries) G.log(text, kind || '');
}

// Cover: turn 3 on the bridge. Wren the archer is selected — blue move wash,
// red strike wash, path-ready — hovering the burning Hedge Ogre, whose
// forecast (damage, hit, crit, counter) fills the sidebar.
function coverShot(G) {
  G.difficulty = 'normal';
  G.startBattle(0);
  const s = G.state;
  s.turn = 3;
  place(find(G, 'ally', 'knight'), 5, 4, 27);
  place(find(G, 'ally', 'archer'), 4, 4, 24);
  place(find(G, 'ally', 'mage'), 3, 5, 19);
  place(find(G, 'ally', 'cleric'), 3, 3, 25);
  place(find(G, 'ally', 'scout'), 5, 6, 21);
  place(find(G, 'enemy', 'brute'), 7, 4, 31);
  place(find(G, 'enemy', 'raider', 0), 8, 4, 18);
  place(find(G, 'enemy', 'raider', 1), 8, 6, 26);
  place(find(G, 'enemy', 'bowman'), 9, 2, 23);
  place(find(G, 'enemy', 'hexer'), 9, 5, 22);
  place(find(G, 'enemy', 'raider', 2), 7, 1, 26);
  find(G, 'ally', 'knight').statuses.shield = { turns: 2, power: 7 };
  find(G, 'enemy', 'brute').statuses.burn = { turns: 2, power: 3 };
  find(G, 'ally', 'scout').statuses.poison = { turns: 2, power: 4 };
  find(G, 'ally', 'mage').acted = true;
  setLog(G, [
    ['— Turn 3: your phase —', 'gold'],
    ['Isolde hurls a fireball!', 'good'],
    ['  Hedge Ogre takes 9 fire damage.', 'good'],
    ['Raider missed Pip — the thornwood swallowed the blow. (64% to hit)', 'good'],
    ['Ser Branna raises the Aegis Wall (+10 shield).', 'good'],
    ['Hexer poisons Pip. Sister May can cleanse it.', 'bad'],
  ]);
  G.selectUnit(find(G, 'ally', 'archer'), true);
  G.setHover(7, 4); // the ogre: forecast appears
  G.refresh();
}

// Battle: chapter III, Isolde targeting a fireball onto the Warlord's knot
// of guards — orange 3x3 blast preview over boss, ogre and raider.
function battleShot(G) {
  G.difficulty = 'normal';
  G.startBattle(2);
  const s = G.state;
  s.turn = 5;
  place(find(G, 'ally', 'knight'), 6, 5, 22);
  place(find(G, 'ally', 'archer'), 4, 3, 24);
  place(find(G, 'ally', 'mage'), 5, 4, 17);
  place(find(G, 'ally', 'cleric'), 4, 6, 20);
  place(find(G, 'ally', 'scout'), 6, 7, 26);
  place(find(G, 'enemy', 'warlord'), 9, 4, 44);
  place(find(G, 'enemy', 'brute'), 8, 3, 35);
  place(find(G, 'enemy', 'raider', 0), 8, 5, 15);
  place(find(G, 'enemy', 'raider', 1), 10, 6, 26);
  place(find(G, 'enemy', 'bowman'), 10, 1, 23);
  place(find(G, 'enemy', 'hexer'), 10, 4, 13);
  place(find(G, 'enemy', 'raider', 2), 7, 4, 20);
  find(G, 'enemy', 'warlord').statuses.burn = { turns: 1, power: 3 };
  find(G, 'ally', 'knight').statuses.guard = { turns: 1, power: 3 };
  find(G, 'ally', 'scout').acted = true;
  setLog(G, [
    ['— Turn 5: your phase —', 'gold'],
    ['Pip CRITS Raider for 14 — backstab!', 'good'],
    ['Thorn Warlord unleashes Thorn Nova!', 'bad'],
    ['  Ser Branna takes 8 thorn damage.', 'bad'],
    ['Wren hits Hexer for 8 from the high ground.', 'good'],
    ['The Warlord is burning. One more fireball?', 'gold'],
  ]);
  G.selectUnit(find(G, 'ally', 'mage'), true);
  G.armSkill();
  G.setHover(8, 4); // blast centre: ogre, raider, warlord's guard inside
  G.forecastHint = 'Fireball: 9 damage + Burn to everything in the orange 3x3. ' +
    'The Warlord, his ogre and a raider are inside — friendly fire is real, so Pip stays clear.';
  G.refresh();
}

// Victory: chapter I cleared in 6 turns with all five blades standing.
function victoryShot(G) {
  G.difficulty = 'normal';
  G.startBattle(0);
  const s = G.state;
  s.turn = 6;
  s.kills = 6;
  place(find(G, 'ally', 'knight'), 8, 4, 24);
  place(find(G, 'ally', 'archer'), 7, 3, 18);
  place(find(G, 'ally', 'mage'), 6, 5, 15);
  place(find(G, 'ally', 'cleric'), 7, 5, 21);
  place(find(G, 'ally', 'scout'), 9, 4, 12);
  for (const foe of s.units.filter((u) => u.side === 'enemy')) {
    foe.alive = false;
    foe.hp = 0;
  }
  setLog(G, [
    ['Wren CRITS Hexer for 13.', 'good'],
    ['Hexer falls!', 'gold'],
  ]);
  G.selectedId = null;
  G.refresh();
  G.finishBattle(); // overlay rises over the held bridge
}

export function applyShot(G, name) {
  if (name === 'cover') coverShot(G);
  else if (name === 'battle') battleShot(G);
  else if (name === 'victory') victoryShot(G);
  else {
    G.pickedMap = 0;
    G.difficulty = 'normal';
    G.showTitleScreen();
  }
}
