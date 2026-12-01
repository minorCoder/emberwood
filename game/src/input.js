// Keyboard and pointer input. Held keys give a steering direction; one-shot
// presses (start, pause, gather, craft, eat, restart, mute) are consumed once
// by the main loop. Clicking the canvas also gathers, and clicking a HUD
// button crafts or eats, so the game is playable with keyboard and mouse.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_EAT = 8;
export const ACTION_CRAFT_FIRE = 16;
export const ACTION_CRAFT_SHELTER = 32;
export const ACTION_CRAFT_TORCH = 64;
export const ACTION_RESTART = 128;
export const ACTION_MUTE = 256;

const KEY_ACTIONS = {
  Space: ACTION_CONFIRM,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyE: ACTION_GATHER,
  KeyQ: ACTION_EAT,
  Digit1: ACTION_CRAFT_FIRE,
  Digit2: ACTION_CRAFT_SHELTER,
  Digit3: ACTION_CRAFT_TORCH,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
};

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  let pointer = { x: 0, y: 0, clicked: false, down: false };

  function onKeyDown(event) {
    if (event.repeat) {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
      return;
    }
    held.add(event.code);
    const action = KEY_ACTIONS[event.code];
    if (action) {
      queued |= action;
      event.preventDefault();
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onPointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    pointer = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
      clicked: true,
      down: true,
    };
  }

  function onPointerUp() {
    pointer.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  return {
    /** Whether a physical key is held down right now. */
    heldKey(code) { return held.has(code); },
    /** Normalised steering direction from WASD / arrow keys. */
    direction() {
      let x = 0;
      let y = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
      if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
      if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) {
        const len = Math.hypot(x, y);
        x /= len;
        y /= len;
      }
      return { x, y };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
    /** The last pointer click, in canvas pixels, consumed once. */
    takeClick() {
      const click = pointer.clicked ? { x: pointer.x, y: pointer.y } : null;
      pointer.clicked = false;
      return click;
    },
    get pointerDown() { return pointer.down; },
  };
}
