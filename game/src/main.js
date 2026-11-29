// Boot and the one loop. The title, play, pause and end cards switch here; the world advances in
// fixed 1/60 s steps; the renderer paints; the HUD sits on top.
//
// ?seed=N picks the island. ?shot=start|play|end stages that scene instead of running the loop and
// sets window.__shotReady once it has painted, for a screenshot.
import { MODE, STEP } from './config.js';
import { createAudio } from './audio.js';
import { createGame } from './game.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) && seedParam !== 0 ? seedParam : 7;
const shot = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = 1280;
canvas.height = 720;

const audio = createAudio();
const game = createGame(seed, audio);
const renderer = createRenderer(canvas);
const hud = createHud(canvas);
const input = createInput(canvas);

function begin() {
  audio.resume();
  game.reset();
  game.run.mode = MODE.PLAY;
  game.run.camFocus = null;
  input.clear();
}

function readControls(clicks, flipKey, rotate) {
  const forward = (input.isDown('KeyW') || input.isDown('ArrowUp') ? 1 : 0) - (input.isDown('KeyS') || input.isDown('ArrowDown') ? 1 : 0);
  const strafe = (input.isDown('KeyD') || input.isDown('ArrowRight') ? 1 : 0) - (input.isDown('KeyA') || input.isDown('ArrowLeft') ? 1 : 0);
  return {
    forward,
    strafe,
    jump: input.isDown('Space'),
    dig: input.leftDown,
    place: clicks.right > 0,
    flip: flipKey,
    rotate,
  };
}

if (shot) {
  stageShot(shot, game);
  renderer.snapCamera(game);
  let painted = 0;
  const sceneTime = 1.7;
  function paint() {
    renderer.draw(game, sceneTime);
    hud.draw(game, sceneTime);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  let last = performance.now();
  let accumulator = 0;
  let clock = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.12, (now - last) / 1000);
    last = now;
    clock += dt;

    const flipKey = input.pressed('KeyF');
    const rotate = input.pressed('KeyQ') ? -1 : input.pressed('KeyE') ? 1 : 0;
    const pauseKey = input.pressed('Escape') || input.pressed('KeyP');
    const confirm = input.pressed('Enter') || input.pressed('NumpadEnter') || input.pressed('Space');
    const clicks = input.takeClicks();
    const wheel = input.takeWheel();
    const { run } = game;

    if (wheel !== 0 && run.mode === MODE.PLAY) run.slot = (run.slot + wheel + 4) % 4;
    for (let i = 0; i < 4; i += 1) if (input.pressed(`Digit${i + 1}`)) run.slot = i;

    if (run.mode === MODE.TITLE || run.mode === MODE.WON || run.mode === MODE.LOST) {
      if (confirm || clicks.left > 0) begin();
    } else if (run.mode === MODE.PAUSED) {
      if (confirm || pauseKey) {
        run.mode = MODE.PLAY;
        input.clear();
      }
    } else if (run.mode === MODE.PLAY && pauseKey) {
      run.mode = MODE.PAUSED;
    }

    if (run.mode === MODE.PLAY && input.mouse.inside) run.hover = renderer.pick(input.mouse.x, input.mouse.y);
    else run.hover = null;

    if (run.mode === MODE.PLAY) {
      accumulator += dt;
      let first = true;
      let guard = 0;
      while (accumulator >= STEP && guard < 6) {
        game.step(STEP, readControls(first ? clicks : { right: 0 }, first && flipKey, first ? rotate : 0));
        accumulator -= STEP;
        guard += 1;
        first = false;
      }
      if (guard >= 6) accumulator = 0;
    } else {
      game.step(dt, { forward: 0, strafe: 0, jump: false, dig: false, place: false, flip: false, rotate: 0 });
    }

    renderer.draw(game, clock);
    hud.draw(game, clock);
  }

  requestAnimationFrame(frame);
}
