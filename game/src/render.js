// render.js — all canvas drawing: terrain with readable texture, range
// washes that never hide the board, and hand-drawn unit silhouettes (each
// class unmistakable by shape, weapon and colour at screenshot size).

import { BOARD_H, BOARD_W, COLS, PALETTE, ROWS, TILE, tileHash, tileKey } from './config.js';
import { terrainAt } from './terrain.js';
import { STATUS_INFO, classOf } from './units.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------- terrain ----------
function drawTree(ctx, cx, cy, s, dark) {
  ctx.fillStyle = '#4a3520';
  ctx.fillRect(cx - 2 * s, cy + 8 * s, 4 * s, 9 * s);
  const layers = dark ? ['#2c5226', '#356331', '#3f7439'] : ['#356331', '#3f7439', '#4c8a42'];
  for (let i = 0; i < 3; i++) {
    const w = (17 - i * 4) * s;
    const top = cy - (20 - i * 9) * s;
    ctx.fillStyle = layers[i];
    ctx.beginPath();
    ctx.moveTo(cx - w, top + 16 * s);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + w, top + 16 * s);
    ctx.closePath();
    ctx.fill();
  }
  // Thorn berries: the briar-host's trees fruit red.
  ctx.fillStyle = '#d94f6a';
  ctx.beginPath(); ctx.arc(cx - 6 * s, cy - 2 * s, 2.2 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 7 * s, cy + 3 * s, 2 * s, 0, Math.PI * 2); ctx.fill();
}

function drawTerrainTile(ctx, map, x, y, now) {
  const t = terrainAt(map, x, y);
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = (x + y) % 2 === 0 ? t.base : t.baseAlt;
  ctx.fillRect(px, py, TILE, TILE);
  const h1 = tileHash(x, y, 1), h2 = tileHash(x, y, 2), h3 = tileHash(x, y, 3);

  if (t.id === 'plain' || t.id === 'camp') {
    ctx.strokeStyle = 'rgba(40,70,30,0.5)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const gx = px + 10 + tileHash(x, y, 10 + i) * (TILE - 20);
      const gy = py + 14 + tileHash(x, y, 20 + i) * (TILE - 24);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 2.5, gy - 6);
      ctx.moveTo(gx + 3, gy);
      ctx.lineTo(gx + 5, gy - 7);
      ctx.stroke();
    }
    if (h3 > 0.78) { // a lone wildflower
      ctx.fillStyle = h3 > 0.9 ? '#ffd28a' : '#f2a7c3';
      ctx.beginPath(); ctx.arc(px + 14 + h1 * 44, py + 14 + h2 * 44, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (t.id === 'forest') {
    drawTree(ctx, px + 20 + h1 * 8, py + 34, 1.05, true);
    drawTree(ctx, px + 48 - h2 * 6, py + 40, 0.9, false);
    drawTree(ctx, px + 35, py + 24 + h3 * 6, 0.72, false);
  }
  if (t.id === 'hill') {
    ctx.fillStyle = 'rgba(120,92,48,0.55)';
    ctx.beginPath();
    ctx.moveTo(px + 4, py + TILE - 6);
    ctx.lineTo(px + TILE / 2, py + 14);
    ctx.lineTo(px + TILE - 4, py + TILE - 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(226,204,150,0.8)';
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2 - 11, py + 30);
    ctx.lineTo(px + TILE / 2, py + 14);
    ctx.lineTo(px + TILE / 2 + 11, py + 30);
    ctx.lineTo(px + TILE / 2 + 4, py + 26);
    ctx.lineTo(px + TILE / 2, py + 31);
    ctx.lineTo(px + TILE / 2 - 5, py + 25);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,68,34,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 14, py + TILE - 14);
    ctx.lineTo(px + TILE - 14, py + TILE - 14);
    ctx.stroke();
  }
  if (t.id === 'water') {
    const drift = Math.sin(now / 700 + x * 1.3 + y) * 4;
    ctx.strokeStyle = 'rgba(190,230,250,0.65)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 20;
      ctx.beginPath();
      ctx.moveTo(px + 8 + drift, wy);
      ctx.quadraticCurveTo(px + 22 + drift, wy - 5, px + 36 + drift, wy);
      ctx.quadraticCurveTo(px + 50 + drift, wy + 5, px + 64 + drift, wy);
      ctx.stroke();
    }
  }
  if (t.id === 'road') {
    ctx.fillStyle = 'rgba(150,124,84,0.5)';
    for (let i = 0; i < 5; i++) {
      const sx = px + 8 + tileHash(x, y, 30 + i) * (TILE - 16);
      const sy = py + 10 + tileHash(x, y, 40 + i) * (TILE - 20);
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6 + tileHash(x, y, 50 + i) * 5, 4, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(120,96,58,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px, py + 18); ctx.lineTo(px + TILE, py + 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px, py + TILE - 18); ctx.lineTo(px + TILE, py + TILE - 18); ctx.stroke();
  }
  if (t.id === 'camp') {
    // Tent + the thorn banner itself.
    ctx.fillStyle = '#a86a4a';
    ctx.beginPath();
    ctx.moveTo(px + 12, py + 52); ctx.lineTo(px + 30, py + 26); ctx.lineTo(px + 48, py + 52);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7e4c30';
    ctx.beginPath();
    ctx.moveTo(px + 24, py + 52); ctx.lineTo(px + 30, py + 38); ctx.lineTo(px + 36, py + 52);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5c4326';
    ctx.fillRect(px + 54, py + 10, 3.5, 44);
    ctx.fillStyle = PALETTE.rose;
    ctx.beginPath();
    ctx.moveTo(px + 57, py + 11); ctx.lineTo(px + 70, py + 15);
    ctx.lineTo(px + 64, py + 20); ctx.lineTo(px + 70, py + 25); ctx.lineTo(px + 57, py + 28);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(243,229,195,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.setLineDash([]);
  }
}

// ---------- unit silhouettes ----------
function drawUnitBody(ctx, unit, cx, cy, s, now) {
  const cls = classOf(unit);
  const f = unit.facing || 1;
  const bob = Math.sin(now / 480 + unit.id * 1.7) * 1.6;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(f * s, s);
  const C = cls.color, A = cls.accent, P = cls.plume;

  const robe = (wTop, wBot, h, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-wTop, -h);
    ctx.lineTo(wTop, -h);
    ctx.lineTo(wBot, 14);
    ctx.lineTo(-wBot, 14);
    ctx.closePath(); ctx.fill();
  };
  const head = (skin = '#f0c8a0') => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, -24, 8.5, 0, Math.PI * 2); ctx.fill();
  };
  const sword = (x, y, ang, len, color = '#dfe6f2') => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-2.2, 0); ctx.lineTo(2.2, 0); ctx.lineTo(1.2, -len); ctx.lineTo(0, -len - 5); ctx.lineTo(-1.2, -len);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a6a3b'; ctx.fillRect(-5, 0, 10, 3);
    ctx.fillRect(-1.6, 3, 3.2, 6);
    ctx.restore();
  };

  switch (unit.classId) {
    case 'knight': {
      robe(11, 14, 14, '#9fb2c8');
      ctx.fillStyle = A; ctx.fillRect(-11, -14, 22, 6); // tabard band
      head();
      ctx.fillStyle = '#c8d2e0'; // helm
      ctx.beginPath(); ctx.arc(0, -26, 9.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(-9.5, -26, 19, 4);
      ctx.fillStyle = P; // plume
      ctx.beginPath();
      ctx.moveTo(-2, -35); ctx.quadraticCurveTo(-14, -34, -16, -22);
      ctx.quadraticCurveTo(-8, -27, -2, -27); ctx.closePath(); ctx.fill();
      // Tower shield with thorn crest.
      ctx.fillStyle = '#2c5f82';
      roundRect(ctx, 4, -18, 17, 30, 4); ctx.fill();
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = '#f3e5c3'; ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(9, -12); ctx.lineTo(12.5, -4); ctx.lineTo(9, 4);
      ctx.moveTo(16, -12); ctx.lineTo(12.5, -4); ctx.lineTo(16, 4);
      ctx.stroke();
      sword(-13, -6, -0.5, 24);
      break;
    }
    case 'archer': case 'bowman': {
      robe(9, 13, 13, C);
      head();
      ctx.fillStyle = P; // hood
      ctx.beginPath();
      ctx.moveTo(-10, -18); ctx.quadraticCurveTo(-9, -36, 2, -37);
      ctx.quadraticCurveTo(11, -34, 9, -18); ctx.quadraticCurveTo(0, -24, -10, -18);
      ctx.fill();
      ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3.4; // bow
      ctx.beginPath(); ctx.arc(13, -10, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(243,229,195,0.9)'; ctx.lineWidth = 1.2;
      const bx = 13 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
      ctx.beginPath(); ctx.moveTo(bx, -10 - by); ctx.lineTo(bx, -10 + by); ctx.stroke();
      ctx.fillStyle = A; ctx.fillRect(-9, -6, 18, 4); // belt sash
      break;
    }
    case 'mage': case 'hexer': {
      robe(9, 16, 13, C);
      ctx.fillStyle = A;
      ctx.beginPath(); ctx.moveTo(-4, -13); ctx.lineTo(4, -13); ctx.lineTo(0, 2); ctx.closePath(); ctx.fill();
      head(unit.classId === 'hexer' ? '#d8b8d8' : '#f0c8a0');
      ctx.fillStyle = P; // pointed hat / horned hood
      if (unit.classId === 'mage') {
        ctx.beginPath();
        ctx.moveTo(-12, -27); ctx.lineTo(13, -27); ctx.lineTo(3, -48);
        ctx.quadraticCurveTo(-2, -38, -12, -27); ctx.fill();
        ctx.fillStyle = A; ctx.fillRect(-9, -30, 19, 4);
      } else {
        ctx.beginPath();
        ctx.moveTo(-10, -20); ctx.quadraticCurveTo(-12, -38, 0, -38);
        ctx.quadraticCurveTo(12, -38, 10, -20); ctx.quadraticCurveTo(0, -27, -10, -20); ctx.fill();
        ctx.strokeStyle = '#d9c8ff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-8, -34); ctx.quadraticCurveTo(-16, -42, -13, -48); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(8, -34); ctx.quadraticCurveTo(16, -42, 13, -48); ctx.stroke();
      }
      // Staff with glowing orb.
      ctx.strokeStyle = '#5c4326'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(14, 12); ctx.lineTo(11, -26); ctx.stroke();
      const glow = 0.75 + Math.sin(now / 260 + unit.id) * 0.25;
      ctx.fillStyle = A; ctx.globalAlpha = glow;
      ctx.beginPath(); ctx.arc(11, -31, 6, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.3 * glow;
      ctx.beginPath(); ctx.arc(11, -31, 11, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }
    case 'cleric': {
      robe(9, 15, 13, C);
      ctx.fillStyle = A; ctx.fillRect(-3, -13, 6, 22); // stole
      head();
      ctx.fillStyle = '#e8dcc0'; // veil
      ctx.beginPath();
      ctx.moveTo(-10, -16); ctx.quadraticCurveTo(-11, -36, 0, -36);
      ctx.quadraticCurveTo(11, -36, 10, -16); ctx.quadraticCurveTo(0, -23, -10, -16); ctx.fill();
      ctx.fillStyle = PALETTE.gold; // circlet gem
      ctx.beginPath(); ctx.arc(0, -31, 3, 0, Math.PI * 2); ctx.fill();
      // Dawn mace: cross head.
      ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(13, 10); ctx.lineTo(13, -16); ctx.stroke();
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(13, -30); ctx.lineTo(13, -14);
      ctx.moveTo(6, -24); ctx.lineTo(20, -24);
      ctx.stroke();
      break;
    }
    case 'scout': {
      robe(9, 12, 10, C); // crouched, lower than the rest
      ctx.fillStyle = P; // cloak sweep
      ctx.beginPath();
      ctx.moveTo(-6, -16); ctx.quadraticCurveTo(-24, -8, -20, 13);
      ctx.lineTo(-8, 13); ctx.quadraticCurveTo(-12, -2, -6, -16); ctx.fill();
      head();
      ctx.fillStyle = P; // hood peak
      ctx.beginPath();
      ctx.moveTo(-9, -20); ctx.quadraticCurveTo(-6, -36, 6, -34);
      ctx.lineTo(2, -26); ctx.quadraticCurveTo(-4, -24, -9, -20); ctx.fill();
      sword(12, -2, 0.9, 15);
      sword(-11, 0, -1.9, 13);
      ctx.fillStyle = A; ctx.fillRect(-8, -4, 16, 3.5);
      break;
    }
    case 'raider': {
      robe(10, 13, 13, C);
      head('#e0b088');
      ctx.fillStyle = P; // spiked cap
      ctx.beginPath(); ctx.arc(0, -26, 9.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(-2, -42, 4, 9);
      ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3.2; // spear
      ctx.beginPath(); ctx.moveTo(13, 14); ctx.lineTo(17, -30); ctx.stroke();
      ctx.fillStyle = '#d9dee8';
      ctx.beginPath(); ctx.moveTo(13.5, -28); ctx.lineTo(17, -42); ctx.lineTo(20.5, -28); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7e2626'; // round shield
      ctx.beginPath(); ctx.arc(-11, -6, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d9c8a8'; ctx.lineWidth = 2; ctx.stroke();
      break;
    }
    case 'brute': {
      robe(15, 18, 12, C); // broad bulk
      ctx.fillStyle = '#5c4a36';
      ctx.beginPath(); ctx.arc(-15, -14, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(15, -14, 8, 0, Math.PI * 2); ctx.fill();
      head('#c8a878');
      ctx.fillStyle = P; // brow ridge + tusks
      ctx.fillRect(-9, -32, 18, 5);
      ctx.fillStyle = '#f3e5c3';
      ctx.beginPath(); ctx.moveTo(-6, -16); ctx.lineTo(-4, -22); ctx.lineTo(-2, -16); ctx.fill();
      ctx.beginPath(); ctx.moveTo(6, -16); ctx.lineTo(4, -22); ctx.lineTo(2, -16); ctx.fill();
      // Root maul over the shoulder.
      ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(12, 6); ctx.lineTo(22, -24); ctx.stroke();
      ctx.fillStyle = '#6e5136';
      roundRect(ctx, 14, -40, 17, 19, 5); ctx.fill();
      ctx.strokeStyle = '#3d2c1c'; ctx.lineWidth = 2; ctx.stroke();
      break;
    }
    case 'warlord': {
      // Thorn cape first, huge and ragged.
      ctx.fillStyle = '#241428';
      ctx.beginPath();
      ctx.moveTo(-8, -20); ctx.quadraticCurveTo(-30, -6, -24, 16);
      ctx.lineTo(-14, 10); ctx.lineTo(-12, 17); ctx.lineTo(14, 17);
      ctx.lineTo(16, 8); ctx.quadraticCurveTo(24, -8, 10, -20);
      ctx.closePath(); ctx.fill();
      robe(12, 15, 14, '#4a3049');
      ctx.fillStyle = A; ctx.fillRect(-12, -14, 24, 5);
      head('#e8c8b0');
      ctx.fillStyle = '#2c1c30'; // horned great-helm
      ctx.beginPath(); ctx.arc(0, -26, 10.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(-10.5, -26, 21, 5);
      ctx.strokeStyle = '#d9c8ff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-9, -32); ctx.quadraticCurveTo(-22, -40, -20, -52); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9, -32); ctx.quadraticCurveTo(22, -40, 20, -52); ctx.stroke();
      ctx.fillStyle = '#ff5a3c'; // burning eyes
      ctx.beginPath(); ctx.arc(-3.5, -23, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(3.5, -23, 1.8, 0, Math.PI * 2); ctx.fill();
      sword(16, -4, -0.35, 34, '#3a2c44');
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath(); ctx.arc(16, -4, 3.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default:
      robe(10, 13, 13, C);
      head();
  }
  ctx.restore();
}

function drawUnit(ctx, state, unit, view, fx, now) {
  const lunge = fx ? fx.lungeOffset(unit.id, now) : { x: 0, y: 0 };
  const cx = unit.drawX * TILE + TILE / 2 + lunge.x;
  const cy = unit.drawY * TILE + TILE / 2 + 12 + lunge.y;
  const scale = unit.isBoss ? 1.28 : unit.classId === 'brute' ? 1.14 : 1;
  const ally = unit.side === 'ally';

  // Ground shadow + faction ring.
  ctx.fillStyle = 'rgba(10,16,8,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 16, 24 * scale, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = ally ? PALETTE.ally : PALETTE.enemy;
  ctx.beginPath(); ctx.ellipse(cx, cy + 16, 25 * scale, 9, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 16, 21 * scale, 7, 0, 0, Math.PI * 2); ctx.stroke();

  if (view.selectedId === unit.id) {
    const pulse = 1 + Math.sin(now / 200) * 0.07;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 16, 31 * pulse, 12 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold; // bouncing chevron
    const by = cy - 62 * scale + Math.sin(now / 200) * 4;
    ctx.beginPath();
    ctx.moveTo(cx - 9, by); ctx.lineTo(cx + 9, by); ctx.lineTo(cx, by + 11);
    ctx.closePath(); ctx.fill();
  }
  if (view.targetIds && view.targetIds.has(unit.id)) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffdf6b';
    const r = 30 + Math.sin(now / 160) * 2.5;
    ctx.beginPath(); ctx.arc(cx, cy - 12, r, 0, Math.PI * 2); ctx.stroke();
  }

  drawUnitBody(ctx, unit, cx, cy, scale, now);

  if (fx && fx.isFlashing(unit.id, now)) {
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, cy - 14, 26 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (unit.acted && state.phase === 'player' && ally) {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#14101f';
    ctx.beginPath(); ctx.arc(cx, cy - 12, 27 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#d9c8ff';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('done', cx, cy - 44 * scale);
  }

  // HP bar + numbers, readable when the screenshot shrinks.
  const bw = 52, bx = cx - bw / 2, by = cy - 52 * scale;
  ctx.fillStyle = 'rgba(12,8,20,0.82)';
  roundRect(ctx, bx - 2, by - 2, bw + 4, 15, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = ally ? '#37c8a3' : '#e05252';
  if (frac > 0) { roundRect(ctx, bx, by, bw * frac, 7, 3); ctx.fill(); }
  if (unit.statuses.shield) {
    ctx.fillStyle = '#8cd8ff';
    const sf = Math.min(1 - frac, unit.statuses.shield.power / unit.maxHp);
    if (sf > 0) ctx.fillRect(bx + bw * frac, by, bw * sf, 7);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(unit.hp + '/' + unit.maxHp, cx, by + 17);

  // Status pips.
  const kinds = Object.keys(unit.statuses).filter((k) => STATUS_INFO[k]);
  kinds.forEach((kind, i) => {
    const sx = cx - (kinds.length - 1) * 11 + i * 22;
    const sy = cy + 34;
    ctx.fillStyle = 'rgba(12,8,20,0.85)';
    ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = STATUS_INFO[kind].color; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = STATUS_INFO[kind].color;
    ctx.font = 'bold 9px Georgia, serif';
    ctx.fillText(STATUS_INFO[kind].short, sx, sy + 3.5);
  });
  if (unit.isBoss) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOSS', cx, by - 8);
  }
}

// ---------- scene ----------
function washTiles(ctx, tiles, fill, edge) {
  if (!tiles) return;
  for (const t of tiles.values ? tiles.values() : tiles) {
    const px = t.x * TILE, py = t.y * TILE;
    ctx.fillStyle = fill;
    ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
  }
}

export function drawScene(ctx, state, view, fx, now) {
  ctx.save();
  if (fx) {
    const s = fx.shakeOffset();
    ctx.translate(s.x, s.y);
  }
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, state.map, x, y, now);
  }
  // Grid lines: soft, so terrain stays the loudest thing.
  ctx.strokeStyle = 'rgba(20,26,16,0.28)';
  ctx.lineWidth = 1;
  for (let x = 1; x < COLS; x++) {
    ctx.beginPath(); ctx.moveTo(x * TILE, 0); ctx.lineTo(x * TILE, BOARD_H); ctx.stroke();
  }
  for (let y = 1; y < ROWS; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * TILE); ctx.lineTo(BOARD_W, y * TILE); ctx.stroke();
  }

  washTiles(ctx, view.dangerTiles, 'rgba(224,82,82,0.16)', 'rgba(224,82,82,0.35)');
  washTiles(ctx, view.reachable, PALETTE.moveFill, PALETTE.moveEdge);
  // Strike wash over the move wash where they overlap, so both read at once.
  washTiles(ctx, view.attackTiles, PALETTE.attackFill, PALETTE.attackEdge);
  washTiles(ctx, view.healTiles, PALETTE.healFill, PALETTE.healEdge);
  if (view.aoeTiles && view.aoeTiles.length) {
    washTiles(ctx, view.aoeTiles, PALETTE.aoeFill, PALETTE.aoeEdge);
    ctx.strokeStyle = '#fff2cf';
    ctx.lineWidth = 2.5;
    for (const t of view.aoeTiles) ctx.strokeRect(t.x * TILE + 4, t.y * TILE + 4, TILE - 8, TILE - 8);
  }

  // Path preview: dotted route with a destination flag.
  if (view.path && view.path.length) {
    const sel = state.units.find((u) => u.id === view.selectedId);
    if (sel) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.setLineDash([1, 11]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sel.x * TILE + TILE / 2, sel.y * TILE + TILE / 2);
      for (const [x, y] of view.path) ctx.lineTo(x * TILE + TILE / 2, y * TILE + TILE / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      const [lx, ly] = view.path[view.path.length - 1];
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(lx * TILE + TILE / 2, ly * TILE + TILE / 2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5c4326'; ctx.lineWidth = 2; ctx.stroke();
    }
  }

  if (view.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(view.hover.x * TILE + 2, view.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }

  const sorted = state.units.filter((u) => u.alive).sort((a, b) => a.drawY - b.drawY);
  for (const unit of sorted) drawUnit(ctx, state, unit, view, fx, now);

  if (fx) fx.draw(ctx, now);
  ctx.restore();

  // Vignette to seat the board in its frame.
  const grad = ctx.createRadialGradient(BOARD_W / 2, BOARD_H / 2, BOARD_H * 0.55,
    BOARD_W / 2, BOARD_H / 2, BOARD_H * 0.95);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(10,6,18,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
}

export { tileKey };
