// Keyboard + mouse input. Translates raw events into game intents and
// tracks mouse-scrub speed, which is how the player sweeps.

export function attachInput(canvas, game, handlers) {
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  let lastMove = null;
  let lastMoveAt = 0;

  canvas.addEventListener('pointermove', (e) => {
    const p = toCanvas(e);
    const now = performance.now();
    if (lastMove && now > lastMoveAt) {
      const dist = Math.hypot(p.x - lastMove.x, p.y - lastMove.y);
      const dt = (now - lastMoveAt) / 1000;
      // Scrubbing = fast back-and-forth mouse movement while sliding.
      game.scrubSpeed = dist / Math.max(dt, 0.008);
    }
    lastMove = p;
    lastMoveAt = now;
    game.mouse.x = p.x;
    game.mouse.y = p.y;
    handlers.onMove(p);
  });

  canvas.addEventListener('pointerdown', (e) => {
    const p = toCanvas(e);
    game.mouse.x = p.x;
    game.mouse.y = p.y;
    game.mouse.down = true;
    canvas.setPointerCapture(e.pointerId);
    handlers.onDown(p);
  });

  canvas.addEventListener('pointerup', (e) => {
    const p = toCanvas(e);
    game.mouse.down = false;
    handlers.onUp(p);
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat && !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    game.keys.add(e.key.toLowerCase());
    handlers.onKey(e.key, true);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
    }
  });

  window.addEventListener('keyup', (e) => {
    game.keys.delete(e.key.toLowerCase());
    handlers.onKey(e.key, false);
  });

  window.addEventListener('blur', () => {
    game.keys.clear();
    game.mouse.down = false;
  });
}

export function hitButton(game, p) {
  // Later-drawn buttons sit on top, so search in reverse.
  for (let i = game.buttons.length - 1; i >= 0; i--) {
    const b = game.buttons[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      return b.id;
    }
  }
  return null;
}
