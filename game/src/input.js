// Keyboard and mouse, read into the shapes the game wants: held keys, one-shot presses, click
// edges and a wheel step, with the pointer mapped into the game's own 1280 by 720 pixels.
import { VIEW } from './config.js';

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set();
  let leftClicks = 0;
  let rightClicks = 0;
  let leftDown = false;
  let wheel = 0;
  const mouse = { x: VIEW.width / 2, y: VIEW.height / 2, inside: false };

  function toGame(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * VIEW.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * VIEW.height;
    mouse.inside = mouse.x >= 0 && mouse.y >= 0 && mouse.x <= VIEW.width && mouse.y <= VIEW.height;
  }

  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    down.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    down.delete(event.code);
  });
  window.addEventListener('blur', () => {
    down.clear();
    leftDown = false;
  });

  canvas.addEventListener('mousemove', toGame);
  canvas.addEventListener('mouseleave', () => {
    mouse.inside = false;
  });
  canvas.addEventListener('mousedown', (event) => {
    toGame(event);
    if (event.button === 0) {
      leftClicks += 1;
      leftDown = true;
    } else if (event.button === 2) {
      rightClicks += 1;
    }
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) leftDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener(
    'wheel',
    (event) => {
      wheel += Math.sign(event.deltaY);
      event.preventDefault();
    },
    { passive: false },
  );

  return {
    mouse,
    isDown(code) {
      return down.has(code);
    },
    /** True once for each press of `code`. */
    pressed(code) {
      if (!pressed.has(code)) return false;
      pressed.delete(code);
      return true;
    },
    takeClicks() {
      const clicks = { left: leftClicks, right: rightClicks };
      leftClicks = 0;
      rightClicks = 0;
      return clicks;
    },
    takeWheel() {
      const steps = wheel;
      wheel = 0;
      return steps;
    },
    get leftDown() {
      return leftDown;
    },
    clear() {
      pressed.clear();
      leftClicks = 0;
      rightClicks = 0;
      wheel = 0;
    },
  };
}
