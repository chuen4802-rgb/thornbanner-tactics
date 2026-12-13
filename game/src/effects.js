// effects.js — particles, projectiles, lunges, floating combat text and a
// whisper of screen shake. Pure presentation: combat.js decides what
// happened, this file only makes it legible and juicy.

import { TILE } from './config.js';

const centre = (x, y) => ({ px: x * TILE + TILE / 2, py: y * TILE + TILE / 2 });

export function createEffects() {
  const particles = [];
  const floaters = [];
  const projectiles = [];
  const lunges = new Map(); // unitId -> {dx, dy, t, dur}
  const flashes = new Map(); // unitId -> until timestamp
  let shake = 0;

  function burst(x, y, colors, count, speed = 130, life = 0.55, size = 4) {
    const { px, py } = centre(x, y);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.85);
      particles.push({
        x: px, y: py - 14,
        vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 55,
        life: life * (0.6 + Math.random() * 0.7), age: 0,
        size: size * (0.6 + Math.random() * 0.9),
        color: colors[i % colors.length],
      });
    }
  }

  function floater(x, y, text, color, big = false) {
    const { px, py } = centre(x, y);
    floaters.push({ x: px, y: py - 40, text, color, big, age: 0, life: big ? 1.5 : 1.15 });
  }

  return {
    // Translate combat events into motion and text.
    playEvents(events, now) {
      for (const ev of events) {
        const target = ev.target;
        if (ev.unit && target && ev.unit !== target &&
            (ev.type === 'hit' || ev.type === 'crit' || ev.type === 'miss' || ev.type === 'counter')) {
          const dx = Math.sign(target.x - ev.unit.x);
          const dy = Math.sign(target.y - ev.unit.y);
          const dist = Math.abs(target.x - ev.unit.x) + Math.abs(target.y - ev.unit.y);
          if (dist <= 1) {
            lunges.set(ev.unit.id, { dx: dx * 20, dy: dy * 20, start: now, dur: 300 });
          } else {
            projectiles.push({
              from: centre(ev.unit.x, ev.unit.y), to: centre(target.x, target.y),
              start: now, dur: 240 + dist * 55,
              kind: ev.unit.classId === 'mage' || ev.unit.classId === 'hexer' ? 'ember' : 'arrow',
            });
          }
        }
        if (!target) {
          if (ev.type === 'blast' && ev.tile) {
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              burst(ev.tile.x + dx, ev.tile.y + dy, ['#ff9a4d', '#ffd28a', '#e05252'], 12, 170, 0.7, 5);
            }
            shake = Math.max(shake, 7);
          }
          continue;
        }
        if (ev.type === 'hit' || ev.type === 'counter') {
          flashes.set(target.id, now + 220);
          burst(target.x, target.y, ['#ffd28a', '#ffffff', '#e05252'], 10);
          floater(target.x, target.y, '-' + ev.amount, ev.status ? '#b6ff8a' : '#ffe9a8');
        } else if (ev.type === 'crit') {
          flashes.set(target.id, now + 300);
          burst(target.x, target.y, ['#ffd28a', '#ff7d5a', '#ffffff'], 20, 190, 0.7, 5);
          floater(target.x, target.y, 'CRIT -' + ev.amount, '#ffb03a', true);
          shake = Math.max(shake, 5);
        } else if (ev.type === 'miss') {
          floater(target.x, target.y, 'MISS', '#bcd6ff', true);
        } else if (ev.type === 'heal') {
          burst(target.x, target.y, ['#8ff0cd', '#ffffff', '#ffe9a8'], 14, 80, 0.8, 4);
          floater(target.x, target.y, '+' + ev.amount, '#8ff0cd');
        } else if (ev.type === 'buff') {
          burst(target.x, target.y, ['#8cd8ff', '#ffffff'], 16, 90, 0.8, 4);
          floater(target.x, target.y, ev.label || 'BUFF', '#8cd8ff', true);
        } else if (ev.type === 'death') {
          burst(target.x, target.y, ['#5a4a7a', '#d9c8ff', '#2a1e42'], 26, 150, 0.9, 5);
          floater(target.x, target.y, 'FALLEN', '#d9c8ff', true);
        }
      }
    },

    update(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) { particles.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        f.age += dt;
        f.y -= 34 * dt;
        if (f.age >= f.life) floaters.splice(i, 1);
      }
      shake = Math.max(0, shake - dt * 26);
    },

    shakeOffset() {
      if (shake <= 0.1) return { x: 0, y: 0 };
      return { x: (Math.random() - 0.5) * shake, y: (Math.random() - 0.5) * shake };
    },

    lungeOffset(unitId, now) {
      const l = lunges.get(unitId);
      if (!l) return { x: 0, y: 0 };
      const t = (now - l.start) / l.dur;
      if (t >= 1) { lunges.delete(unitId); return { x: 0, y: 0 }; }
      const k = Math.sin(Math.min(1, t) * Math.PI);
      return { x: l.dx * k, y: l.dy * k };
    },

    isFlashing(unitId, now) {
      const until = flashes.get(unitId);
      return until !== undefined && now < until;
    },

    draw(ctx, now) {
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        const t = (now - p.start) / p.dur;
        if (t >= 1) { projectiles.splice(i, 1); continue; }
        const x = p.from.px + (p.to.px - p.from.px) * t;
        const y = p.from.py - 18 + (p.to.py - 18 - (p.from.py - 18)) * t - Math.sin(t * Math.PI) * 26;
        if (p.kind === 'ember') {
          ctx.fillStyle = '#ffb03a';
          ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,120,50,0.45)';
          ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
        } else {
          const ang = Math.atan2(p.to.py - p.from.py, p.to.px - p.from.px);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(ang);
          ctx.strokeStyle = '#e8dcc0';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(9, 0); ctx.stroke();
          ctx.fillStyle = '#d9dee8';
          ctx.beginPath(); ctx.moveTo(9, -3.5); ctx.lineTo(15, 0); ctx.lineTo(9, 3.5); ctx.fill();
          ctx.restore();
        }
      }
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      for (const f of floaters) {
        const alpha = Math.max(0, 1 - (f.age / f.life) ** 2);
        ctx.globalAlpha = alpha;
        ctx.font = `bold ${f.big ? 25 : 20}px Georgia, serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(12,8,20,0.85)';
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
    },
  };
}
