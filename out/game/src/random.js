// Seeded randomness: one small integer generator, a stable hash for per-block art variation, and
// smooth value noise for the island's shape. Same seed, same island, every time.

/** xorshift32: a fast deterministic generator returning floats in [0, 1). */
export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function random() {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

/** A stable integer hash of a cell, used to pick one of a block's art variants. */
export function hash3(x, y, z, seed) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 144269) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Smooth two-dimensional value noise in [0, 1], built on a shuffled 256-value lattice. */
export function createNoise(random) {
  const lattice = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) lattice[i] = i;
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const t = lattice[i];
    lattice[i] = lattice[j];
    lattice[j] = t;
  }
  const value = (ix, iz) => lattice[(lattice[ix & 255] + (iz & 255)) & 255] / 255;
  const smooth = (t) => t * t * (3 - 2 * t);

  function noise2(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = smooth(x - ix);
    const fz = smooth(z - iz);
    const a = value(ix, iz);
    const b = value(ix + 1, iz);
    const c = value(ix, iz + 1);
    const d = value(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }

  function fbm(x, z) {
    return noise2(x, z) * 0.6 + noise2(x * 2.13 + 7, z * 2.13 + 3) * 0.28 + noise2(x * 4.37 + 19, z * 4.37 + 11) * 0.12;
  }

  return { noise2, fbm };
}
