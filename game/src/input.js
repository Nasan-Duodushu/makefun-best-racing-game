// Keyboard + on-screen touch pads, read every frame. Arrow keys or WASD steer,
// accelerate and brake; Space is the handbrake; P pauses; M mutes; R resets the
// car to the road; Enter confirms on the title and results screens.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';
export const ACTION_RESET = 'reset';

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'drift',
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  KeyM: ACTION_MUTE,
  KeyR: ACTION_RESET,
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();

  function onKey(event, down) {
    const action = KEYMAP[event.code];
    if (action === undefined) return;
    event.preventDefault();
    if (down) {
      if (!held.has(action)) pressed.add(action);
      held.add(action);
    } else {
      held.delete(action);
    }
  }

  const keyDown = (event) => onKey(event, true);
  const keyUp = (event) => onKey(event, false);
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);

  // On-screen pads for mouse players: steer left/right, throttle, brake.
  const pads = [];
  for (const [id, action] of [['pad-left', 'left'], ['pad-right', 'right'], ['pad-gas', 'up'], ['pad-brake', 'down']]) {
    const el = document.getElementById(id);
    if (!el) continue;
    const down = (event) => { event.preventDefault(); held.add(action); };
    const up = () => held.delete(action);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    pads.push(el);
  }

  return {
    get left() { return held.has('left'); },
    get right() { return held.has('right'); },
    get up() { return held.has('up'); },
    get down() { return held.has('down'); },
    get drift() { return held.has('drift'); },
    /** True once per physical press; the loop clears it after reading. */
    takePressed(action) {
      const hit = pressed.has(action);
      if (hit) pressed.delete(action);
      return hit;
    },
    clearPressed() { pressed.clear(); },
    destroy() {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
    },
  };
}
