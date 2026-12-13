// input.js — mouse and keyboard, translated into tile coordinates and
// named intents. main.js decides what an intent means in the current mode.

import { TILE, inBounds } from './config.js';

export function attachInput(canvas, handlers) {
  function tileFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = Math.floor((event.clientX - rect.left) * scaleX / TILE);
    const y = Math.floor((event.clientY - rect.top) * scaleY / TILE);
    return inBounds(x, y) ? { x, y } : null;
  }

  canvas.addEventListener('mousemove', (event) => {
    const tile = tileFromEvent(event);
    if (tile) handlers.onHover(tile.x, tile.y);
  });
  canvas.addEventListener('mouseleave', () => handlers.onHoverLeave());
  canvas.addEventListener('click', (event) => {
    const tile = tileFromEvent(event);
    if (tile) handlers.onTileClick(tile.x, tile.y);
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    handlers.onCancel();
  });

  const KEY_INTENTS = {
    Tab: 'nextUnit',
    ' ': 'wait',
    Enter: 'confirm',
    Escape: 'cancel',
    e: 'endTurn', E: 'endTurn',
    h: 'help', H: 'help',
    m: 'mute', M: 'mute',
    u: 'undo', U: 'undo',
    a: 'attackMode', A: 'attackMode',
    s: 'skillMode', S: 'skillMode',
  };
  window.addEventListener('keydown', (event) => {
    const intent = KEY_INTENTS[event.key];
    if (!intent) return;
    if (event.key === 'Tab' || event.key === ' ') event.preventDefault();
    handlers.onKey(intent);
  });
}
