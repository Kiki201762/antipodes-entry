// Hollowfall's rules and run state. One island with two faces, eight buried bloom crystals, three
// hearts and a gravity the walker can turn over whenever it likes: the whole game lives here, apart
// from the painting and the keys.
import { AIR, BLOCKS, BLOOM, EMBER, FLIP_COOLDOWN, HEARTS, HOTBAR, MODE, SHARD_TOTAL, STEP, WORLD } from './config.js';
import { bite, createWalker, inTheVoid, knock, stepWalker, touchingEmber } from './player.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';

/** The world direction of a screen-space move, for the current quarter-turn of the camera. */
function viewToWorld(rot, drx, drz) {
  if (rot === 0) return [drx, drz];
  if (rot === 1) return [-drz, drx];
  if (rot === 2) return [-drx, -drz];
  return [drz, -drx];
}

export function createGame(seed, audio) {
  const world = createWorld(createRandom(seed), seed);
  const walker = createWalker(world.state.spawn);
  const run = {
    mode: MODE.TITLE,
    seed,
    shards: 0,
    hearts: HEARTS,
    time: 0,
    best: readBest(),
    slot: 0,
    viewRot: 0,
    roll: 0,
    rollTarget: 0,
    flipCooldown: 0,
    mineCooldown: 0,
    message: '',
    messageTime: 0,
    flips: 0,
    placed: 0,
    mined: 0,
    shake: 0,
    hover: null,
    camFocus: null,
  };
  const particles = [];

  function readBest() {
    try {
      return Number.parseInt(window.localStorage.getItem('hollowfall-best') ?? '0', 10) || 0;
    } catch {
      return 0;
    }
  }

  function writeBest(seconds) {
    try {
      window.localStorage.setItem('hollowfall-best', String(Math.floor(seconds)));
    } catch {
      // Storage may be off; the best time then lasts one visit.
    }
  }

  function say(text) {
    run.message = text;
    run.messageTime = 2.6;
  }

  function reset() {
    world.generate();
    const spawn = world.state.spawn;
    Object.assign(walker, createWalker(spawn));
    run.shards = 0;
    run.hearts = HEARTS;
    run.time = 0;
    run.slot = 0;
    run.viewRot = 0;
    run.roll = 0;
    run.rollTarget = 0;
    run.flipCooldown = 0;
    run.mineCooldown = 0;
    run.message = '';
    run.messageTime = 0;
    run.flips = 0;
    run.placed = 0;
    run.mined = 0;
    run.shake = 0;
    run.hover = null;
    run.camFocus = null;
    particles.length = 0;
  }

  function burst(x, y, z, id, count, force = 2.4) {
    const def = BLOCKS[id] ?? BLOCKS[1];
    for (let i = 0; i < count; i += 1) {
      particles.push({
        x: x + 0.5 + (Math.random() - 0.5) * 0.8,
        y: y + 0.5 + (Math.random() - 0.5) * 0.8,
        z: z + 0.5 + (Math.random() - 0.5) * 0.8,
        vx: (Math.random() - 0.5) * force,
        vy: (Math.random() - 0.2) * force,
        vz: (Math.random() - 0.5) * force,
        life: 0.5 + Math.random() * 0.4,
        size: 2 + Math.random() * 3,
        color: def.top ?? '#ffffff',
      });
    }
  }

  function sparkle(x, y, z, color, count) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.6;
      particles.push({
        x: x + 0.5,
        y: y + 0.5,
        z: z + 0.5,
        vx: Math.cos(a) * r,
        vy: Math.sin(a) * r,
        vz: (Math.random() - 0.5) * r,
        life: 0.7 + Math.random() * 0.5,
        size: 2 + Math.random() * 2,
        color,
        spark: true,
      });
    }
  }

  /** Turn gravity over: the twist, in one keypress. */
  function flip() {
    if (run.mode !== MODE.PLAY || run.flipCooldown > 0) return false;
    walker.gravityUp = !walker.gravityUp;
    run.rollTarget = walker.gravityUp ? Math.PI : 0;
    run.flipCooldown = FLIP_COOLDOWN;
    walker.vy *= 0.25;
    walker.grounded = false;
    run.flips += 1;
    audio.flip();
    sparkle(Math.floor(walker.x), Math.floor(walker.y + 0.8), Math.floor(walker.z), '#bff3ff', 14);
    say(walker.gravityUp ? 'Gravity turned: the ceiling is the floor now' : 'Gravity turned back');
    return true;
  }

  function hurt(amount, text) {
    if (run.mode !== MODE.PLAY) return;
    run.hearts -= amount;
    run.shake = 1;
    audio.hurt();
    if (text) say(text);
    if (run.hearts <= 0) {
      run.hearts = 0;
      run.mode = MODE.LOST;
      audio.lose();
    }
  }

  function fallIntoVoid() {
    walker.gravityUp = false;
    run.rollTarget = 0;
    const spawn = world.state.spawn;
    walker.x = spawn.x;
    walker.y = world.surfaceAt(Math.floor(spawn.x), Math.floor(spawn.z)) + 1;
    walker.z = spawn.z;
    walker.vx = 0;
    walker.vy = 0;
    walker.vz = 0;
    walker.invuln = 1.4;
    hurt(1, 'You fell out of the island');
  }

  function mineAt(x, y, z) {
    if (y < 0 || y >= WORLD.h) return false;
    const id = world.get(x, y, z);
    if (id === AIR) return false;
    if (id === EMBER) {
      say('Embers are too hot to dig');
      return false;
    }
    if (id === BLOOM) {
      if (world.takeShard(x, y, z)) {
        run.shards += 1;
        run.mined += 1;
        audio.shard();
        sparkle(x, y, z, BLOCKS[BLOOM].glow, 26);
        if (run.shards >= SHARD_TOTAL) {
          run.mode = MODE.WON;
          if (run.best === 0 || run.time < run.best) {
            run.best = Math.floor(run.time);
            writeBest(run.time);
          }
          audio.win();
        } else {
          say(`Bloom gathered — ${run.shards} of ${SHARD_TOTAL}`);
        }
      }
      return true;
    }
    world.dig(x, y, z);
    run.mined += 1;
    audio.mine(id);
    burst(x, y, z, id, id === 1 || id === 5 ? 10 : 6);
    return true;
  }

  function placeAt(x, y, z, id) {
    if (y < 0 || y >= WORLD.h) return false;
    // Never build inside the walker itself.
    const half = 0.3;
    const overlaps =
      x + 1 > walker.x - half && x < walker.x + half && z + 1 > walker.z - half && z < walker.z + half && y + 1 > walker.y && y < walker.y + 1.7;
    if (overlaps) return false;
    if (!world.place(x, y, z, id)) return false;
    run.placed += 1;
    audio.place();
    burst(x, y, z, id, 3, 1.2);
    return true;
  }

  /** Apply the hovered face, if it is within reach, as a dig or a build. */
  function useHover(digIt) {
    const hover = run.hover;
    if (!hover) return false;
    const eyeY = walker.y + 0.85;
    const dist = Math.hypot(hover.x + 0.5 - walker.x, hover.y + 0.5 - eyeY, hover.z + 0.5 - walker.z);
    if (dist > 6.6) return false;
    if (digIt) return mineAt(hover.x, hover.y, hover.z);
    return placeAt(hover.x + hover.nx, hover.y + hover.ny, hover.z + hover.nz, HOTBAR[run.slot]);
  }

  function step(dt, controls) {
    const { mode } = run;
    if (run.flipCooldown > 0) run.flipCooldown -= dt;
    if (run.mineCooldown > 0) run.mineCooldown -= dt;
    if (run.messageTime > 0) run.messageTime -= dt;
    if (run.shake > 0) run.shake = Math.max(0, run.shake - dt * 2.6);
    run.roll += (run.rollTarget - run.roll) * Math.min(1, dt * 6.5);

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      const g = walker.gravityUp ? 1 : -1;
      p.vy -= g * 9 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    if (mode !== MODE.PLAY) return;

    run.time += dt;
    if (controls.rotate) {
      run.viewRot = (run.viewRot + (controls.rotate > 0 ? 1 : 3)) % 4;
      audio.click();
    }
    if (controls.flip) flip();

    const fwd = viewToWorld(run.viewRot, -1, -1);
    const right = viewToWorld(run.viewRot, 1, -1);
    let ax = (fwd[0] * controls.forward + right[0] * controls.strafe) * 0.7071;
    let az = (fwd[1] * controls.forward + right[1] * controls.strafe) * 0.7071;
    const length = Math.hypot(ax, az);
    if (length > 1) {
      ax /= length;
      az /= length;
    }

    stepWalker(world, walker, { ax, az, jump: controls.jump }, dt);
    world.settle(dt, walker.gravityUp);

    if (touchingEmber(world, walker)) {
      if (bite(walker)) {
        knock(walker, walker.vx > 0 ? -1 : 1);
        hurt(1, 'Embers burn — step back');
      }
    }
    if (inTheVoid(walker)) {
      fallIntoVoid();
      return;
    }

    // Held mining: one block every fifth of a second, so a shaft goes fast but not instantly.
    if (controls.dig && run.mineCooldown <= 0) {
      if (useHover(true)) run.mineCooldown = 0.2;
    }
    if (controls.place) useHover(false);
  }

  return {
    world,
    walker,
    run,
    particles,
    reset,
    step,
    flip,
    mineAt,
    placeAt,
    say,
    hurt,
    get mode() {
      return run.mode;
    },
    set mode(value) {
      run.mode = value;
    },
    snap() {
      run.roll = run.rollTarget;
    },
  };
}
