// units.js — every class on both sides: stats, silhouette colours, the one
// active skill each class carries, and its passive trait. A unit instance is
// built by makeUnit(); combat and AI read these tables, never hard-code them.

// Skill target kinds: 'self' | 'enemy' | 'ally' | 'tile' (area centred there).
export const CLASSES = {
  knight: {
    id: 'knight', name: 'Knight', title: 'Banner Captain', side: 'ally',
    hp: 34, atk: 11, def: 7, hit: 88, eva: 8, crit: 5, move: 4, range: [1, 1],
    color: '#d9dee8', accent: '#3fa7d6', plume: '#d94f6a', glyph: 'K',
    weapon: 'longsword & tower shield',
    trait: 'Bulwark: adjacent allies take 2 less damage.',
    skill: { id: 'aegis', name: 'Aegis Wall', cd: 3, target: 'self', range: [0, 0],
             desc: 'Gain a 10 HP shield and +3 defence until your next phase.' },
  },
  archer: {
    id: 'archer', name: 'Archer', title: 'Thornwood Bow', side: 'ally',
    hp: 24, atk: 10, def: 3, hit: 92, eva: 18, crit: 15, move: 5, range: [2, 3],
    color: '#7fae5a', accent: '#e8b34b', plume: '#4e7d3a', glyph: 'A',
    weapon: 'yew longbow (range 2-3)',
    trait: 'High perch: +10 hit from high ground, on top of its bonus.',
    skill: { id: 'pierce', name: 'Piercing Shot', cd: 3, target: 'enemy', range: [2, 4],
             desc: 'Range 2-4 shot that ignores half the target defence.' },
  },
  mage: {
    id: 'mage', name: 'Mage', title: 'Ember Adept', side: 'ally',
    hp: 22, atk: 13, def: 2, hit: 86, eva: 12, crit: 10, move: 4, range: [1, 2],
    color: '#7a4fa3', accent: '#ff9a4d', plume: '#4a2c6e', glyph: 'M',
    weapon: 'ember staff (range 1-2)',
    trait: 'Kindling: burning foes take +2 from her attacks.',
    skill: { id: 'fireball', name: 'Fireball', cd: 3, target: 'tile', range: [1, 3], radius: 1,
             desc: 'Blast a 3x3 patch: 9 damage and Burn for 2 turns. Friendly fire!' },
  },
  cleric: {
    id: 'cleric', name: 'Cleric', title: 'Dawn Sister', side: 'ally',
    hp: 25, atk: 7, def: 4, hit: 84, eva: 14, crit: 0, move: 5, range: [1, 1],
    color: '#f3e5c3', accent: '#e8b34b', plume: '#ffffff', glyph: 'C',
    weapon: 'dawn mace',
    trait: 'Mercy: healing also cleanses poison, burn and stun.',
    skill: { id: 'mend', name: 'Mend', cd: 2, target: 'ally', range: [0, 2],
             desc: 'Restore 14 HP to an ally within 2 tiles and cleanse status.' },
  },
  scout: {
    id: 'scout', name: 'Scout', title: 'Briar Runner', side: 'ally',
    hp: 26, atk: 9, def: 3, hit: 94, eva: 28, crit: 20, move: 7, range: [1, 1],
    color: '#3d6e63', accent: '#9fe8c9', plume: '#22423b', glyph: 'S',
    weapon: 'paired briar daggers',
    trait: 'Backstab: +25 crit when striking a foe that faces an ally.',
    skill: { id: 'venom', name: 'Venom Fang', cd: 2, target: 'enemy', range: [1, 1],
             desc: 'Strike and poison: 4 damage a turn for 3 turns.' },
  },
  // ---- the briar-host (enemy variants, same stat language) ----
  raider: {
    id: 'raider', name: 'Raider', title: 'Briar Spearman', side: 'enemy',
    hp: 26, atk: 10, def: 3, hit: 86, eva: 12, crit: 8, move: 5, range: [1, 1],
    color: '#8a4a3a', accent: '#d9c8a8', plume: '#5c2e22', glyph: 'R',
    weapon: 'briar spear',
    trait: 'Charges down roads without slowing.',
    skill: { id: 'jab', name: 'Thorn Jab', cd: 3, target: 'enemy', range: [1, 1],
             desc: 'A poisoned jab.' },
  },
  brute: {
    id: 'brute', name: 'Brute', title: 'Hedge Ogre', side: 'enemy',
    hp: 42, atk: 13, def: 5, hit: 78, eva: 2, crit: 10, move: 4, range: [1, 1],
    color: '#6e5a44', accent: '#c94f4f', plume: '#3d2f22', glyph: 'B',
    weapon: 'root maul',
    trait: 'Slow, huge, and very hard to move.',
    skill: { id: 'slam', name: 'Root Slam', cd: 3, target: 'enemy', range: [1, 1],
             desc: 'A stunning slam.' },
  },
  hexer: {
    id: 'hexer', name: 'Hexer', title: 'Briar Witch', side: 'enemy',
    hp: 22, atk: 11, def: 2, hit: 88, eva: 16, crit: 8, move: 4, range: [1, 2],
    color: '#4a2c4e', accent: '#b06ee8', plume: '#2c1830', glyph: 'H',
    weapon: 'hex thorns (range 1-2)',
    trait: 'Her thorns leave poison in the wound.',
    skill: { id: 'hexbolt', name: 'Hex Bolt', cd: 3, target: 'enemy', range: [1, 3],
             desc: 'Long hex that poisons.' },
  },
  bowman: {
    id: 'bowman', name: 'Bowman', title: 'Hedge Archer', side: 'enemy',
    hp: 23, atk: 9, def: 2, hit: 90, eva: 15, crit: 12, move: 5, range: [2, 3],
    color: '#5c4a2e', accent: '#e05252', plume: '#332812', glyph: 'W',
    weapon: 'hedge bow (range 2-3)',
    trait: 'Loves high ground as much as you do.',
    skill: { id: 'pierce', name: 'Piercing Shot', cd: 3, target: 'enemy', range: [2, 4],
             desc: 'Range 2-4 shot that ignores half the target defence.' },
  },
  warlord: {
    id: 'warlord', name: 'Thorn Warlord', title: 'Lord of the Briar', side: 'enemy',
    hp: 58, atk: 15, def: 7, hit: 90, eva: 10, crit: 15, move: 5, range: [1, 1],
    color: '#3a2438', accent: '#ff5a3c', plume: '#170f1e', glyph: 'T',
    weapon: 'greatsword of black thorn',
    trait: 'Boss: shrugs off stun, hits like a falling tree.',
    skill: { id: 'nova', name: 'Thorn Nova', cd: 3, target: 'tile', range: [0, 0], radius: 1,
             desc: 'Thorns erupt in a 3x3 around him: 8 damage to all inside.' },
  },
};

let nextUnitId = 1;

export function makeUnit(classId, side, x, y, name, difficulty) {
  const cls = CLASSES[classId];
  const unit = {
    id: nextUnitId++,
    classId, side, x, y,
    name: name || cls.name,
    hp: cls.hp, maxHp: cls.hp,
    atk: cls.atk, def: cls.def, hit: cls.hit, eva: cls.eva,
    crit: cls.crit, move: cls.move,
    rangeMin: cls.range[0], rangeMax: cls.range[1],
    skillCd: 0, acted: false, moved: false, alive: true,
    isBoss: classId === 'warlord',
    isLord: classId === 'knight' && side === 'ally',
    statuses: {}, // poison/burn/shield/stun/guard -> {turns, power}
    facing: side === 'ally' ? 1 : -1,
    drawX: x, drawY: y, // animated position in tile units
  };
  if (side === 'enemy' && difficulty) {
    unit.maxHp = Math.round(cls.hp * difficulty.enemyHp);
    unit.hp = unit.maxHp;
    unit.atk = Math.max(1, cls.atk + difficulty.enemyAtk);
    unit.hit = cls.hit + difficulty.enemyHit;
  }
  return unit;
}

export const classOf = (unit) => CLASSES[unit.classId];
export const skillOf = (unit) => CLASSES[unit.classId].skill;

export const STATUS_INFO = {
  poison: { label: 'Poison', short: 'PSN', color: '#8ee86e', desc: 'Takes damage each phase.' },
  burn:   { label: 'Burn',   short: 'BRN', color: '#ff9a4d', desc: 'Takes fire damage each phase.' },
  shield: { label: 'Shield', short: 'SHD', color: '#8cd8ff', desc: 'Absorbs damage first.' },
  stun:   { label: 'Stun',   short: 'STN', color: '#ffe28a', desc: 'Skips its next phase.' },
  guard:  { label: 'Guard',  short: 'GRD', color: '#c9b8ff', desc: '+3 defence until next phase.' },
};
