// The walker's body: an axis-aligned box with a gravity of its own. Every frame it falls toward
// whichever side the player last turned to, collides with the island one axis at a time, and reports
// what it is standing in, so the game can hurt it on embers and let it slip off the island's edge.
import { BLOCKS, EMBER, PLAYER, WORLD } from './config.js';

export function createWalker(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    gravityUp: false,
    grounded: false,
    facing: 1,
    walk: 0,
    invuln: 0,
    hurt: 0,
  };
}

function overlapsSolid(world, x, y, z) {
  const minX = Math.floor(x - PLAYER.half);
  const maxX = Math.floor(x + PLAYER.half - 1e-4);
  const minY = Math.floor(y);
  const maxY = Math.floor(y + PLAYER.height - 1e-4);
  const minZ = Math.floor(z - PLAYER.half);
  const maxZ = Math.floor(z + PLAYER.half - 1e-4);
  for (let cy = minY; cy <= maxY; cy += 1) {
    for (let cz = minZ; cz <= maxZ; cz += 1) {
      for (let cx = minX; cx <= maxX; cx += 1) {
        if (world.solid(cx, cy, cz)) return true;
      }
    }
  }
  return false;
}

/** True when any cell the body covers is a hot ember. */
export function touchingEmber(world, walker) {
  const minX = Math.floor(walker.x - PLAYER.half);
  const maxX = Math.floor(walker.x + PLAYER.half - 1e-4);
  const minY = Math.floor(walker.y);
  const maxY = Math.floor(walker.y + PLAYER.height - 1e-4);
  const minZ = Math.floor(walker.z - PLAYER.half);
  const maxZ = Math.floor(walker.z + PLAYER.half - 1e-4);
  for (let cy = minY; cy <= maxY; cy += 1) {
    for (let cz = minZ; cz <= maxZ; cz += 1) {
      for (let cx = minX; cx <= maxX; cx += 1) {
        if (world.get(cx, cy, cz) === EMBER) return true;
      }
    }
  }
  return false;
}

/** True when the body has left the island's airspace on its gravity side. */
export function inTheVoid(walker) {
  return walker.gravityUp ? walker.y > WORLD.h + 7 : walker.y < -7;
}

/**
 * Advance the walker one step. `controls.forward` and `controls.strafe` are screen-relative move
 * amounts, already turned into world axes by the game; `jump` and `gravityUp` come from the keys.
 * Returns the list of things that happened, so the caller can play sounds and spawn dust.
 */
export function stepWalker(world, walker, controls, dt) {
  const events = [];
  const g = walker.gravityUp ? 1 : -1;
  if (walker.invuln > 0) walker.invuln -= dt;
  if (walker.hurt > 0) walker.hurt -= dt;

  // Gravity, with a terminal speed so a long drop stays inside a cell per step.
  walker.vy += g * PLAYER.gravity * dt;
  const terminal = PLAYER.maxFall;
  if (walker.vy > terminal) walker.vy = terminal;
  if (walker.vy < -terminal) walker.vy = -terminal;

  // Horizontal control: accelerate toward the wanted speed, and stop quickly with no input.
  const wantX = controls.ax * PLAYER.speed;
  const wantZ = controls.az * PLAYER.speed;
  const blend = Math.min(1, PLAYER.accel * dt);
  walker.vx += (wantX - walker.vx) * blend;
  walker.vz += (wantZ - walker.vz) * blend;
  if (Math.abs(walker.vx) < 0.01) walker.vx = 0;
  if (Math.abs(walker.vz) < 0.01) walker.vz = 0;

  const speed = Math.hypot(walker.vx, walker.vz);
  walker.walk += speed * dt;
  if (Math.abs(controls.ax) > 0.1) walker.facing = controls.ax > 0 ? 1 : -1;

  if (controls.jump && walker.grounded) {
    walker.vy = -g * PLAYER.jump;
    walker.grounded = false;
    events.push('jump');
  }

  // Vertical move, then the two horizontal axes, each reverted on contact.
  const beforeY = walker.y;
  walker.y += walker.vy * dt;
  if (overlapsSolid(world, walker.x, walker.y, walker.z)) {
    walker.y = beforeY;
    const fellToward = Math.sign(walker.vy) === g;
    walker.vy = 0;
    if (fellToward) walker.grounded = true;
    else walker.grounded = false;
  } else if (Math.abs(walker.vy) > 0.001) {
    walker.grounded = false;
  }

  const beforeX = walker.x;
  walker.x += walker.vx * dt;
  if (overlapsSolid(world, walker.x, walker.y, walker.z)) {
    walker.x = beforeX;
    walker.vx = 0;
  }

  const beforeZ = walker.z;
  walker.z += walker.vz * dt;
  if (overlapsSolid(world, walker.x, walker.y, walker.z)) {
    walker.z = beforeZ;
    walker.vz = 0;
  }

  // Standing still on a block keeps the body glued even if the block below is mined away next frame.
  if (!walker.grounded && walker.vy === 0) {
    const probe = walker.y + (g > 0 ? PLAYER.height + 0.02 : -0.02);
    const minX = Math.floor(walker.x - PLAYER.half);
    const maxX = Math.floor(walker.x + PLAYER.half - 1e-4);
    const minZ = Math.floor(walker.z - PLAYER.half);
    const maxZ = Math.floor(walker.z + PLAYER.half - 1e-4);
    for (let cz = minZ; cz <= maxZ && !walker.grounded; cz += 1) {
      for (let cx = minX; cx <= maxX && !walker.grounded; cx += 1) {
        if (world.solid(cx, Math.floor(probe), cz)) walker.grounded = true;
      }
    }
  }

  return events;
}

/** One point of damage, with the short mercy window that keeps an ember from biting every frame. */
export function bite(walker) {
  if (walker.invuln > 0) return false;
  walker.invuln = 1.3;
  walker.hurt = 0.35;
  return true;
}

/** Push the walker away from a block it just touched, opposite its gravity. */
export function knock(walker, dir) {
  walker.vy = walker.gravityUp ? -5.5 : 5.5;
  walker.vx += dir * 2.2;
}
