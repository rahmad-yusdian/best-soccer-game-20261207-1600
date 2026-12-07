// input.js — keyboard and mouse, read fresh every frame.
// One clear job: turn raw events into the game's input state.

'use strict';

/** The live input state: which keys are held, where the mouse is, what was clicked. */
const Input = {
  held: new Set(), // KeyboardEvent.code values currently down
  mouseX: VIEW_W / 2,
  mouseY: VIEW_H / 2,
  clicked: null, // {x, y} in canvas pixels, consumed by the game loop
  clickQueued: false,

  /** True while any of the given codes is held. */
  anyHeld(codes) {
    for (const c of codes) if (this.held.has(c)) return true;
    return false;
  },

  /** The movement vector from WASD / arrow keys, -1..1 on each axis. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.anyHeld(KEYS.left)) x -= 1;
    if (this.anyHeld(KEYS.right)) x += 1;
    if (this.anyHeld(KEYS.up)) y -= 1;
    if (this.anyHeld(KEYS.down)) y += 1;
    return { x, y };
  },

  sprinting() {
    return this.anyHeld(KEYS.sprint);
  },

  /** Attach the listeners. Call once at boot. */
  attach(canvas) {
    const self = this;
    window.addEventListener('keydown', (ev) => {
      if (ev.code === 'Space' || ev.code.startsWith('Arrow')) ev.preventDefault();
      if (!ev.repeat) self.held.add(ev.code);
      if (ev.code === 'KeyM') window.__gameToggleMute && window.__gameToggleMute();
      if (ev.code === 'KeyP') window.__gameTogglePause && window.__gameTogglePause();
      if (ev.code === 'KeyR') window.__gameRestart && window.__gameRestart();
    });
    window.addEventListener('keyup', (ev) => {
      self.held.delete(ev.code);
    });
    window.addEventListener('blur', () => {
      self.held.clear();
    });
    canvas.addEventListener('mousemove', (ev) => {
      const pos = canvasPosition(canvas, ev.clientX, ev.clientY);
      self.mouseX = pos.x;
      self.mouseY = pos.y;
    });
    canvas.addEventListener('mousedown', (ev) => {
      SoundBoard.unlock();
      const pos = canvasPosition(canvas, ev.clientX, ev.clientY);
      self.mouseX = pos.x;
      self.mouseY = pos.y;
      self.clicked = { x: pos.x, y: pos.y };
      self.clickQueued = true;
    });
    canvas.addEventListener('touchstart', (ev) => {
      SoundBoard.unlock();
      const touch = ev.touches[0];
      if (!touch) return;
      const pos = canvasPosition(canvas, touch.clientX, touch.clientY);
      self.mouseX = pos.x;
      self.mouseY = pos.y;
      self.clicked = { x: pos.x, y: pos.y };
      self.clickQueued = true;
      ev.preventDefault();
    }, { passive: false });
  },

  /** Take the queued click (if any) and clear it. */
  takeClick() {
    if (!this.clickQueued) return null;
    this.clickQueued = false;
    return this.clicked;
  },
};

/** Convert a browser pixel position to canvas pixels (the canvas is scaled by CSS). */
function canvasPosition(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * VIEW_W,
    y: ((clientY - rect.top) / rect.height) * VIEW_H,
  };
}
