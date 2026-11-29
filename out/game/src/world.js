// The two-sided island and its rules: generation from a seed, reading and writing cells, mining and
// building, the mirrored ceiling slab that hangs above the first, and the twist's second half —
// loose drift blocks slide toward whichever way the walker's gravity points.
import { AIR, BASALT, BLOOM, BLOCKS, CLAY, DRIFT, EMBER, FALL_EVERY, GLOWCAP, LOAM, SLATE, WORLD } from './config.js';
import { createNoise, createRandom } from './random.js';

export function createWorld(random, seed) {
  const w = WORLD.w;
  const d = WORLD.d;
  const h = WORLD.h;
  const cells = new Uint8Array(w * h * d);
  const noise = createNoise(random);
  const state = {
    shards: [],
    spawn: { x: w / 2 + 0.5, y: 0, z: d / 2 + 0.5 },
    fallClock: 0,
    // The face of the lower slab and the underside of the hanging one, per column.
    lowerTop: new Int16Array(w * d),
    ceilingAt: new Int16Array(w * d).fill(-1),
  };
  const column = (x, z) => z * w + x;

  const index = (x, y, z) => (y * d + z) * w + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < w && y < h && z < d;
  const get = (x, y, z) => {
    if (!inside(x, y, z)) return AIR;
    return cells[index(x, y, z)];
  };
  const set = (x, y, z, id) => {
    if (inside(x, y, z)) cells[index(x, y, z)] = id;
  };
  const solid = (x, y, z) => BLOCKS[get(x, y, z)].solid;

  /** Solid test for a float position (a walker's body corner). */
  const solidAt = (x, y, z) => solid(Math.floor(x), Math.floor(y), Math.floor(z));

  /** The face of the lower slab at a column (its top block), or -1 when the column is off the island. */
  function surfaceAt(x, z) {
    if (x < 0 || z < 0 || x >= w || z >= d) return -1;
    return state.lowerTop[column(x, z)];
  }

  /** The underside cell of the hanging slab at a column, or -1 where there is no ceiling. */
  function ceilingAt(x, z) {
    if (x < 0 || z < 0 || x >= w || z >= d) return -1;
    return state.ceilingAt[column(x, z)];
  }

  function groundAt(x, z) {
    for (let y = 0; y < h; y += 1) if (solid(x, y, z)) return y;
    return -1;
  }

  /** A slab of rock from `from` up (or down) to the slab's face, with its own strata. */
  function fillSlab(x, z, face, up) {
    const thickness = 8 + Math.round(noise.fbm(x * 0.11 + 3, z * 0.11 + 9) * 8);
    for (let i = 0; i < thickness; i += 1) {
      const y = up ? face - i : face + i;
      if (y < 0 || y >= h) continue;
      const depth = i;
      let id = SLATE;
      if (depth === 0) id = LOAM;
      else if (depth < 3) id = CLAY;
      else if (depth > thickness - 4) id = BASALT;
      set(x, y, z, id);
    }
  }

  /** Carve a winding cave through the slab between yMin and yMax, never breaking its face. */
  function carveTunnel(rng, yMin, yMax, length) {
    let x = 3 + Math.floor(rng() * (w - 6));
    let z = 3 + Math.floor(rng() * (d - 6));
    let y = yMin + Math.floor(rng() * Math.max(1, yMax - yMin));
    let dx = rng() < 0.5 ? 1 : -1;
    let dz = rng() < 0.5 ? 1 : -1;
    for (let step = 0; step < length; step += 1) {
      for (let oy = 0; oy <= 1; oy += 1) {
        for (let oz = -1; oz <= 1; oz += 1) {
          for (let ox = -1; ox <= 1; ox += 1) {
            const cx = x + ox;
            const cy = y + oy;
            const cz = z + oz;
            if (cy >= yMin - 1 && cy <= yMax + 1) set(cx, cy, cz, AIR);
          }
        }
      }
      if (rng() < 0.35) dx = rng() < 0.5 ? 1 : -1;
      if (rng() < 0.35) dz = rng() < 0.5 ? 1 : -1;
      if (rng() < 0.18) y += rng() < 0.5 ? 1 : -1;
      x = Math.max(2, Math.min(w - 3, x + dx));
      z = Math.max(2, Math.min(d - 3, z + dz));
      y = Math.max(yMin, Math.min(yMax, y));
    }
  }

  /** Line the cells that face a cave with glowcaps, so the inside of the island has its own light. */
  function seedGlowcaps(rng, yMin, yMax, count) {
    let placed = 0;
    for (let tries = 0; tries < count * 60 && placed < count; tries += 1) {
      const x = 2 + Math.floor(rng() * (w - 4));
      const y = yMin + Math.floor(rng() * Math.max(1, yMax - yMin));
      const z = 2 + Math.floor(rng() * (d - 4));
      if (solid(x, y, z)) continue;
      const faces = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      const f = faces[Math.floor(rng() * faces.length)];
      const tx = x + f[0];
      const ty = y + f[1];
      const tz = z + f[2];
      const id = get(tx, ty, tz);
      if ((id === SLATE || id === CLAY || id === BASALT) && rng() < 0.5) {
        set(tx, ty, tz, GLOWCAP);
        placed += 1;
      }
    }
  }

  /** Scatter a pocket of loose drift, the block that will not stay put when gravity turns. */
  function seedDrift(rng, yMin, yMax, count) {
    for (let i = 0; i < count; i += 1) {
      const x = 2 + Math.floor(rng() * (w - 4));
      const z = 2 + Math.floor(rng() * (d - 4));
      const y = yMin + Math.floor(rng() * Math.max(1, yMax - yMin));
      for (let oy = 0; oy < 2; oy += 1) for (let ox = -1; ox <= 1; ox += 1) for (let oz = -1; oz <= 1; oz += 1) if (rng() < 0.7 && get(x + ox, y + oy, z + oz) !== AIR) set(x + ox, y + oy, z + oz, DRIFT);
    }
  }

  /** A hot patch of embers: the one floor you must not stand in. */
  function seedEmber(rng, y, count) {
    for (let i = 0; i < count; i += 1) {
      const x = 2 + Math.floor(rng() * (w - 4));
      const z = 2 + Math.floor(rng() * (d - 4));
      for (let ox = -1; ox <= 1; ox += 1) for (let oz = -1; oz <= 1; oz += 1) {
        if (rng() < 0.8) set(x + ox, y + ((ox + oz) & 1), z + oz, EMBER);
      }
    }
  }

  /** Bury one bloom crystal at a chosen x/z, kept a few cells inside whatever slab holds it. */
  function buryBloom(x, z, yMin, yMax, rng) {
    let y = yMin + Math.floor(rng() * Math.max(1, yMax - yMin));
    for (let tries = 0; tries < 40; tries += 1) {
      const id = get(x, y, z);
      if (id !== AIR) {
        set(x, y, z, BLOOM);
        return { x, y, z, taken: false };
      }
      y = yMin + Math.floor(rng() * Math.max(1, yMax - yMin));
      x = Math.max(3, Math.min(w - 4, x + Math.floor(rng() * 3) - 1));
      z = Math.max(3, Math.min(d - 4, z + Math.floor(rng() * 3) - 1));
    }
    return null;
  }

  function generate() {
    cells.fill(AIR);
    state.shards.length = 0;

    // The two slabs: one face up, a smaller ragged one face down, and open air between them.
    for (let x = 0; x < w; x += 1) {
      for (let z = 0; z < d; z += 1) {
        const lift = Math.round(noise.fbm(x * 0.09, z * 0.09) * 5);
        const edge = Math.min(x, z, w - 1 - x, d - 1 - z);
        const rim = edge < 3 ? -1 : 0;
        const face = 13 + lift + rim;
        fillSlab(x, z, face, true);
        state.lowerTop[column(x, z)] = face;
        // The hanging island is inset from the lower one, with a torn, noisy outline.
        const grain = noise.fbm(x * 0.24 + 70, z * 0.24 + 70);
        const hold = edge >= 7 || (edge >= 4 && grain > 0.5) || (edge >= 2 && grain > 0.66);
        if (!hold) continue;
        const hang = Math.round(noise.fbm(x * 0.1 + 40, z * 0.1 + 40) * 4);
        fillSlab(x, z, 33 + hang, false);
        state.ceilingAt[column(x, z)] = 33 + hang;
      }
    }

    const rng = createRandom((seed * 2654435761) >>> 0);
    // Caves in both slabs, never through a face.
    for (let i = 0; i < 7; i += 1) carveTunnel(rng, 4, 9, 40);
    for (let i = 0; i < 6; i += 1) carveTunnel(rng, 34, 39, 34);

    seedGlowcaps(rng, 4, 9, 26);
    seedGlowcaps(rng, 34, 39, 20);
    seedDrift(rng, 5, 8, 5);
    seedDrift(rng, 35, 38, 4);
    seedEmber(rng, 2, 3);
    seedEmber(rng, 42, 2);

    // Hollow pockets just under the crust, so the top of the island has dips to build across.
    for (let i = 0; i < 8; i += 1) {
      const cx = 3 + Math.floor(rng() * (w - 6));
      const cz = 3 + Math.floor(rng() * (d - 6));
      const cy = surfaceAt(cx, cz) - 2;
      for (let oy = -1; oy <= 0; oy += 1) for (let ox = -1; ox <= 1; ox += 1) for (let oz = -1; oz <= 1; oz += 1) set(cx + ox, cy + oy, cz + oz, AIR);
    }

    // Eight bloom crystals, four in each slab, spread through the four quadrants.
    const quadrants = [[0.26, 0.26], [0.74, 0.26], [0.26, 0.74], [0.74, 0.74]];
    for (let i = 0; i < 4; i += 1) {
      const q = quadrants[i];
      const x = Math.floor(q[0] * w + (rng() - 0.5) * 4);
      const z = Math.floor(q[1] * d + (rng() - 0.5) * 4);
      const bloom = buryBloom(x, z, 3, 8, rng);
      if (bloom) state.shards.push(bloom);
    }
    for (let i = 0; i < 4; i += 1) {
      const q = quadrants[i];
      let x = Math.floor(q[0] * w + (rng() - 0.5) * 4);
      let z = Math.floor(q[1] * d + (rng() - 0.5) * 4);
      // Keep each ceiling bloom over a column the hanging slab actually covers.
      for (let pull = 0; pull < 8 && ceilingAt(x, z) < 0; pull += 1) {
        x += Math.sign(w / 2 - x);
        z += Math.sign(d / 2 - z);
      }
      const bloom = ceilingAt(x, z) < 0 ? null : buryBloom(x, z, 35, 41, rng);
      if (bloom) state.shards.push(bloom);
    }

    const sx = Math.floor(w / 2);
    const sz = Math.floor(d / 2);
    state.spawn.x = sx + 0.5;
    state.spawn.z = sz + 0.5;
    state.spawn.y = surfaceAt(sx, sz) + 1;

    // Clear a small clearing over the spawn so the first step is never inside a cave.
    for (let ox = -2; ox <= 2; ox += 1) for (let oz = -2; oz <= 2; oz += 1) {
      const sy = surfaceAt(sx + ox, sz + oz);
      for (let y = sy + 1; y < sy + 4; y += 1) set(sx + ox, y, sz + oz, AIR);
    }
    state.spawn.y = surfaceAt(sx, sz) + 1;
  }

  /** Mine a cell; returns the block it held, or AIR when it holds nothing to mine. */
  function dig(x, y, z) {
    const id = get(x, y, z);
    if (id === AIR || id === BLOOM || id === EMBER) return AIR;
    set(x, y, z, AIR);
    return id;
  }

  /** Mine a bloom by its cell; marks the shard gathered and returns true. */
  function takeShard(x, y, z) {
    const shard = state.shards.find((s) => !s.taken && s.x === x && s.y === y && s.z === z);
    if (!shard) return false;
    shard.taken = true;
    set(x, y, z, AIR);
    return true;
  }

  /** Put a block into an empty cell; false when the cell is taken. */
  function place(x, y, z, id) {
    if (!inside(x, y, z) || get(x, y, z) !== AIR) return false;
    set(x, y, z, id);
    return true;
  }

  /** The twist's second half: every drift block slides one cell toward gravity when unsupported. */
  function settle(dt, gravityUp) {
    state.fallClock += dt;
    if (state.fallClock < FALL_EVERY) return 0;
    state.fallClock -= FALL_EVERY;
    const step = gravityUp ? 1 : -1;
    let fell = 0;
    const from = gravityUp ? h - 2 : 1;
    const to = gravityUp ? 0 : h - 1;
    for (let y = from; gravityUp ? y >= to : y <= to; y -= step) {
      for (let z = 0; z < d; z += 1) {
        for (let x = 0; x < w; x += 1) {
          if (get(x, y, z) !== DRIFT) continue;
          const ny = y + step;
          if (!inside(x, ny, z)) continue;
          const below = get(x, ny, z);
          if (below === AIR) {
            set(x, y, z, AIR);
            set(x, ny, z, DRIFT);
            fell += 1;
          } else if (BLOCKS[below].hot) {
            set(x, y, z, AIR);
            fell += 1;
          }
        }
      }
    }
    return fell;
  }

  generate();
  return { state, get, set, solid, solidAt, dig, takeShard, place, settle, surfaceAt, ceilingAt, groundAt, generate, width: w, height: h, depth: d };
}
