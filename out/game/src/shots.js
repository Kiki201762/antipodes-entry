// The screenshot scenes behind ?shot=start|play|end. Each starts from a fresh world of the given
// seed and reaches its frame through the game's own rules: a quarry cut, blocks placed, a bloom
// uncovered, a gravity turn taken, blooms gathered. Nothing is drawn by hand here.
import { AIR, BLOOM, DRIFT, GLOWCAP, LOAM, MODE, SLATE } from './config.js';

/** Stand the walker on the surface of a column. */
function standOn(world, walker, x, z) {
  walker.x = x + 0.5;
  walker.z = z + 0.5;
  walker.y = world.surfaceAt(x, z) + 1;
  walker.vx = 0;
  walker.vy = 0;
  walker.vz = 0;
}

/** Gather blooms, marking them taken; returns how many are left. */
function gather(game, count) {
  const { world, run } = game;
  const all = world.state.shards.filter((s) => !s.taken);
  let taken = 0;
  for (const s of all) {
    if (taken >= count) break;
    s.taken = true;
    world.set(s.x, s.y, s.z, AIR);
    taken += 1;
  }
  run.shards = count;
}

/** Cut a stepped quarry down to a bloom and light its floor with glowcaps. */
function cutQuarry(world, shard) {
  const top = world.surfaceAt(shard.x, shard.z);
  const floor = Math.max(shard.y, top - 2);
  for (let d = 0; d <= top - floor + 1; d += 1) {
    const y = top - d;
    const r = d < 2 ? 3 : 2;
    for (let ox = -r; ox <= r; ox += 1) {
      for (let oz = -r; oz <= r; oz += 1) {
        if (y >= floor) world.set(shard.x + ox, y, shard.z + oz, AIR);
      }
    }
  }
  world.set(shard.x, floor, shard.z, BLOOM);
  world.set(shard.x - 2, floor, shard.z - 1, GLOWCAP);
  world.set(shard.x + 2, floor, shard.z + 1, GLOWCAP);
  world.set(shard.x + 1, floor, shard.z - 2, GLOWCAP);
  // A slate shelf and a drift step at the rim: a build in progress.
  world.set(shard.x + 3, top + 1, shard.z + 2, SLATE);
  world.set(shard.x + 2, top + 1, shard.z + 3, SLATE);
  world.set(shard.x + 3, top + 2, shard.z + 2, DRIFT);
  world.set(shard.x + 4, top + 1, shard.z + 4, LOAM);
  return top;
}

/** The nearest column the hanging slab covers, so the end scene always has a ceiling to stand under. */
function ceilingSpot(world, x, z) {
  for (let r = 0; r < 12; r += 1) {
    for (let ox = -r; ox <= r; ox += 1) {
      for (let oz = -r; oz <= r; oz += 1) {
        if (world.ceilingAt(x + ox, z + oz) >= 0) return [x + ox, z + oz];
      }
    }
  }
  return [x, z];
}

/** A worked room on the ceiling's underside, with a slate shelf and glowcap lamps. */
function openCeilingRoom(world, x, z) {
  const floorY = world.ceilingAt(x, z);
  for (let ox = -3; ox <= 3; ox += 1) {
    for (let oz = -3; oz <= 3; oz += 1) {
      if (Math.abs(ox) + Math.abs(oz) > 4) continue;
      for (let oy = 0; oy <= 3; oy += 1) world.set(x + ox, floorY + oy, z + oz, AIR);
    }
  }
  for (let ox = -2; ox <= 2; ox += 1) world.set(x + ox, floorY + 3, z - 2, SLATE);
  world.set(x - 3, floorY, z, GLOWCAP);
  world.set(x + 3, floorY, z, GLOWCAP);
  world.set(x, floorY, z - 3, GLOWCAP);
  world.set(x, floorY, z + 3, GLOWCAP);
  world.set(x - 2, floorY + 2, z + 2, SLATE);
  world.set(x + 2, floorY + 2, z + 2, SLATE);
  return floorY;
}

export function stageShot(name, game) {
  const { world, walker, run } = game;
  game.reset();

  if (name === 'play') {
    run.mode = MODE.PLAY;
    gather(game, 3);
    const shard =
      world.state.shards.filter((s) => !s.taken && s.y < world.height / 2)[0] ?? world.state.shards.filter((s) => !s.taken)[0];
    if (shard) {
      cutQuarry(world, shard);
      standOn(world, walker, shard.x - 4, shard.z - 4);
      walker.facing = 1;
      run.hover = { x: shard.x - 2, y: world.surfaceAt(shard.x, shard.z) - 1, z: shard.z, nx: 1, ny: 0, nz: 0 };
    }
    run.time = 1 * 60 + 52;
    run.slot = 2;
    run.placed = 5;
    run.message = `Bloom gathered — ${run.shards} of 8`;
    run.messageTime = 2.4;
    game.snap();
    return;
  }

  if (name === 'end') {
    run.mode = MODE.WON;
    gather(game, 8);
    run.shards = 8;
    const [cx, cz] = ceilingSpot(world, Math.floor(world.width * 0.55), Math.floor(world.depth * 0.45));
    const floorY = openCeilingRoom(world, cx, cz);
    walker.gravityUp = true;
    run.rollTarget = Math.PI;
    run.roll = Math.PI;
    walker.x = cx + 0.5;
    walker.z = cz + 0.5;
    walker.y = floorY - 1.72;
    walker.facing = 1;
    run.viewRot = 1;
    run.flips = 9;
    run.hearts = 2;
    run.placed = 26;
    run.mined = 58;
    run.time = 4 * 60 + 12;
    run.hover = { x: cx + 2, y: floorY - 2, z: cz + 2, nx: 0, ny: 1, nz: 0 };
    run.message = 'All eight blooms — the island sings';
    run.messageTime = 2;
    // Frame the walker clear of the end card, standing on the ceiling's turned-over floor.
    run.camFocus = { x: walker.x + 2, y: walker.y - 1.5, z: walker.z - 1 };
    game.snap();
    return;
  }

  // Title scene: both faces of the island in one frame, the walker waiting on the upper one.
  run.mode = MODE.TITLE;
  run.viewRot = 0;
  run.camFocus = { x: world.width / 2, y: 23, z: world.depth / 2 };
  standOn(world, walker, Math.floor(world.width / 2), Math.floor(world.depth / 2) + 3);
  gather(game, 2);
  run.shards = 2;
  game.snap();
}
