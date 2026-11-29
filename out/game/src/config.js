// Every tuning number of Hollowfall in one place: the drawing surface, the isometric projection,
// the two-sided world, the block kinds and the walker that mines and builds them.
//
// The world is one floating island slab with a second, mirrored slab hanging above it. Gravity is
// the walker's own: pressing F turns it around and the whole view rolls with it.

/** Fixed simulation step, seconds. */
export const STEP = 1 / 60;
/** Drawing surface, pixels; the canvas is scaled to the window. */
export const VIEW = { width: 1280, height: 720 };
/** Isometric unit: half a cube's width, half a cube's height, and a cube's vertical face. */
export const ISO = { hw: 24, hh: 12, th: 24 };
/** The island, in cells: a slab from y=0 to its surface, a mirrored slab hanging from the top. */
export const WORLD = { w: 34, d: 34, h: 46 };
/** Bloom crystals to gather before the run is won, and hearts before it is lost. */
export const SHARD_TOTAL = 8;
export const HEARTS = 3;
export const PLAYER = {
  half: 0.3,
  height: 1.7,
  speed: 5.1,
  accel: 30,
  gravity: 26,
  jump: 8.9,
  reach: 6.6,
  maxFall: 30,
};
/** Loose blocks (drift) slide one cell toward gravity this often, in seconds. */
export const FALL_EVERY = 0.1;
/** Seconds between gravity turns. */
export const FLIP_COOLDOWN = 0.55;

export const AIR = 0;
export const LOAM = 1;
export const CLAY = 2;
export const SLATE = 3;
export const BASALT = 4;
export const DRIFT = 5;
export const BLOOM = 6;
export const GLOWCAP = 7;
export const EMBER = 8;

/**
 * Each block: its own name, whether a walker can stand in it, whether it slides toward gravity,
 * and its face colours (top, lit side, shaded side), speckle and rim. Glowing blocks carry `glow`.
 */
export const BLOCKS = [
  { name: 'Air', solid: false, loose: false },
  { name: 'Loam', solid: true, loose: false, top: '#6fae82', left: '#578f6d', right: '#417256', speck: '#8fce9b', rim: '#355c46' },
  { name: 'Clay', solid: true, loose: false, top: '#b98757', left: '#9a6b48', right: '#7d573c', speck: '#d6a374', rim: '#63452f' },
  { name: 'Slate', solid: true, loose: false, top: '#8b99a7', left: '#72808c', right: '#5b6875', speck: '#a6b4c0', rim: '#4b5763' },
  { name: 'Basalt', solid: true, loose: false, top: '#52627a', left: '#42506a', right: '#334052', speck: '#6a7b94', rim: '#2a3444' },
  { name: 'Drift', solid: true, loose: true, top: '#e2cfa0', left: '#c8b384', right: '#ab966c', speck: '#f7ecc6', rim: '#8f7c58' },
  { name: 'Bloom', solid: true, loose: false, top: '#ffcf72', left: '#e8a94a', right: '#c2862f', speck: '#fff6c9', rim: '#94601f', glow: '#ffc65e', light: 1 },
  { name: 'Glowcap', solid: true, loose: false, top: '#8ef0cf', left: '#63c2a6', right: '#489c84', speck: '#dbfff2', rim: '#357866', glow: '#7ff0cd', light: 0.72 },
  { name: 'Ember', solid: true, loose: false, top: '#e4693f', left: '#b74a2c', right: '#8e3822', speck: '#ffb27a', rim: '#6b2917', glow: '#ff8a4d', light: 0.8, hot: true },
];

/** Blocks the walker can put back, in hotbar order (keys 1 to 4). */
export const HOTBAR = [LOAM, SLATE, DRIFT, GLOWCAP];

/** The four screens, plus paused. */
export const MODE = { TITLE: 'title', PLAY: 'play', PAUSED: 'paused', WON: 'won', LOST: 'lost' };

export const BEST_KEY = 'hollowfall-best';
