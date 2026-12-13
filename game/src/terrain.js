// terrain.js — the six ground types and what each one does to a plan.
// Maps are written as strings of these glyphs; every rule that cares about
// ground (movement cost, cover, high ground, camp healing) reads this table.

export const TERRAIN = {
  '.': {
    id: 'plain', name: 'Meadow', glyph: '.',
    moveCost: 1, def: 0, eva: 0, hit: 0, rangeBonus: 0, heal: 0,
    base: '#7fa653', baseAlt: '#759c4b', swatch: '#7fa653',
    desc: 'Open ground. No cover, no bonus.',
  },
  F: {
    id: 'forest', name: 'Thornwood', glyph: 'F',
    moveCost: 2, def: 2, eva: 20, hit: 0, rangeBonus: 0, heal: 0,
    base: '#4e7d3a', baseAlt: '#466f33', swatch: '#3f6b2e',
    desc: 'Costs 2 to enter. +2 defence, +20 evasion: shots miss into the trees.',
  },
  H: {
    id: 'hill', name: 'High ground', glyph: 'H',
    moveCost: 2, def: 1, eva: 0, hit: 15, rangeBonus: 1, heal: 0,
    base: '#b39a5e', baseAlt: '#a78d54', swatch: '#b39a5e',
    desc: 'Costs 2 to enter. +1 defence, +15 hit, +1 range for bows and magic.',
  },
  '~': {
    id: 'water', name: 'River', glyph: '~',
    moveCost: Infinity, def: 0, eva: 0, hit: 0, rangeBonus: 0, heal: 0,
    base: '#3d7ea6', baseAlt: '#35718f', swatch: '#3d7ea6',
    desc: 'Impassable. Bridges and fords are the only way across.',
  },
  R: {
    id: 'road', name: 'Old road', glyph: 'R',
    moveCost: 0.5, def: 0, eva: 0, hit: 0, rangeBonus: 0, heal: 0,
    base: '#c2a878', baseAlt: '#b89e6c', swatch: '#c2a878',
    desc: 'Costs half movement. Fast, but utterly exposed.',
  },
  C: {
    id: 'camp', name: 'Banner camp', glyph: 'C',
    moveCost: 1, def: 2, eva: 10, hit: 0, rangeBonus: 0, heal: 6,
    base: '#8a9a52', baseAlt: '#7f8f4b', swatch: '#d94f6a',
    desc: '+2 defence, +10 evasion, restores 6 HP at the start of your phase.',
  },
};

export const terrainGlyphAt = (map, x, y) => map.rows[y][x];
export const terrainAt = (map, x, y) => TERRAIN[terrainGlyphAt(map, x, y)] || TERRAIN['.'];
export const isPassable = (map, x, y) => terrainAt(map, x, y).moveCost !== Infinity;

// Legend order shown in the sidebar, most decision-relevant first.
export const LEGEND_ORDER = ['F', 'H', 'C', 'R', '~', '.'];
