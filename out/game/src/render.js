// The painter: an isometric camera that turns in quarter-steps, pixel-art block faces generated at
// load and cached as three sprites per block kind, a depth-sorted pass over the island, then glows,
// the walker and its dust.
//
// When the walker turns gravity over, the camera moves under the island: the projection mirrors, the
// depth order counts downward, and the hanging slab's underside becomes the floor you walk on.
import { AIR, BLOCKS, BLOOM, EMBER, GLOWCAP, ISO, MODE, PLAYER, VIEW, WORLD } from './config.js';
import { hash3 } from './random.js';

const { hw: HW, hh: HH, th: TH } = ISO;
/** The island is drawn a little smaller than its cells' natural size, so both floors fit in frame. */
const ZOOM_TITLE = 1;
const ZOOM_PLAY = 1;

function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/** A tiny stable noise for sprite art, in [-1, 1]. */
function artNoise(seed, px, py) {
  let h = (px * 73856093) ^ (py * 19349663) ^ (seed * 83492791);
  h = (h ^ (h >>> 13)) * 1274126177;
  h = (h ^ (h >>> 16)) >>> 0;
  return (h % 1000) / 500 - 1;
}

/**
 * Bake one face sprite: a diamond for the cap, a parallelogram for each side. Pixels outside the
 * face stay transparent; inside, the block's colour is broken up by its own speckle motif and a
 * dark rim, so a wall of cubes reads as cut stone rather than a flat field.
 */
function bakeFace(def, kind, variant) {
  const top = kind === 'top';
  const w = top ? HW * 2 : HW;
  const h = top ? HH * 2 : HH + TH;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(w, h);
  const base = hexToRgb(top ? def.top : kind === 'left' ? def.left : def.right);
  const speck = hexToRgb(def.speck ?? def.top);
  const rim = hexToRgb(def.rim ?? def.right);
  const shade = top ? 1 : kind === 'left' ? 0.94 : 0.82;

  for (let py = 0; py < h; py += 1) {
    for (let px = 0; px < w; px += 1) {
      let inside = false;
      let edge = 0;
      if (top) {
        const u = (px + 0.5 - w / 2) / (w / 2);
        const v = (py + 0.5 - h / 2) / (h / 2);
        const d = Math.abs(u) + Math.abs(v);
        inside = d <= 1;
        edge = 1 - d;
      } else if (kind === 'left') {
        const d = py - px * 0.5;
        inside = d >= 0 && d <= TH;
        edge = Math.min(d, TH - d) / TH;
      } else {
        const d = py + px * 0.5;
        inside = d >= HH && d <= HH + TH;
        edge = Math.min(d - HH, HH + TH - d) / TH;
      }
      if (!inside) continue;

      const n = artNoise(variant * 37 + 5, px, py);
      const grain = 1 + n * 0.07;
      let r = base[0] * grain;
      let g = base[1] * grain;
      let b = base[2] * grain;

      // Each block kind gets its own motif, so materials differ at a glance.
      const name = def.name;
      if (name === 'Loam' && n > 0.45) {
        r = speck[0] * 0.9;
        g = speck[1] * 0.9;
        b = speck[2] * 0.9;
      } else if (name === 'Clay' && (py + (px >> 3) * 2 + variant) % 7 < 2) {
        r *= 0.9;
        g *= 0.88;
        b *= 0.86;
      } else if (name === 'Slate' && (px + py * 2 + variant * 5) % 13 < 2) {
        r = speck[0];
        g = speck[1];
        b = speck[2];
      } else if (name === 'Basalt' && (px + variant * 4) % 11 < 2) {
        r *= 0.82;
        g *= 0.84;
        b *= 0.88;
      } else if (name === 'Drift' && n > 0.55) {
        r = speck[0];
        g = speck[1];
        b = speck[2];
      } else if (name === 'Bloom' && (px - py * 2 + 30 + variant * 7) % 17 < 4) {
        r = 255;
        g = 246;
        b = 201;
      } else if (name === 'Glowcap' && n > 0.5) {
        r = speck[0];
        g = speck[1];
        b = speck[2];
      } else if (name === 'Ember' && n > 0.35) {
        r = speck[0];
        g = speck[1] * 0.8;
        b = speck[2] * 0.6;
      }

      if (edge < 0.1) {
        r = rim[0];
        g = rim[1];
        b = rim[2];
      }

      const o = (py * w + px) * 4;
      image.data[o] = clampByte(r * shade);
      image.data[o + 1] = clampByte(g * shade);
      image.data[o + 2] = clampByte(b * shade);
      image.data[o + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function makeSprites() {
  const sprites = [];
  for (let i = 0; i < BLOCKS.length; i += 1) {
    const def = BLOCKS[i];
    if (!def.solid) {
      sprites.push(null);
      continue;
    }
    sprites.push({
      top: [bakeFace(def, 'top', 0), bakeFace(def, 'top', 1), bakeFace(def, 'top', 2)],
      left: [bakeFace(def, 'left', 0), bakeFace(def, 'left', 1), bakeFace(def, 'left', 2)],
      right: [bakeFace(def, 'right', 0), bakeFace(def, 'right', 1), bakeFace(def, 'right', 2)],
    });
  }
  return sprites;
}

function makeGlowSprite(color) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, color);
  grad.addColorStop(0.35, `${color}88`);
  grad.addColorStop(1, `${color}00`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/** Rotation from world cells into the camera's view space, and the world normals of the two faces we see. */
const ROT_RIGHT = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const ROT_LEFT = [[0, 1], [-1, 0], [0, -1], [1, 0]];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const sprites = makeSprites();
  const glows = {
    bloom: makeGlowSprite('#ffc65e'),
    glowcap: makeGlowSprite('#7ff0cd'),
    ember: makeGlowSprite('#ff7a45'),
    lantern: makeGlowSprite('#ffd9a0'),
    shard: makeGlowSprite('#ffe9b0'),
  };
  const cam = { x: WORLD.w / 2, y: 24, z: WORLD.d / 2 };
  let faces = [];
  let zoom = ZOOM_TITLE;
  let flipped = false;
  let stars = [];
  let distant = [];
  let starSeed = -1;
  let vignetteCanvas = null;

  function buildBackdrop(seed) {
    if (seed === starSeed) return;
    starSeed = seed;
    let state = (seed * 1664525 + 1013904223) >>> 0;
    const rnd = () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
    stars = [];
    for (let i = 0; i < 110; i += 1) stars.push({ x: rnd() * VIEW.width, y: rnd() * VIEW.height * 0.7, r: rnd() * 1.4 + 0.4, a: 0.25 + rnd() * 0.6 });
    distant = [];
    for (let i = 0; i < 7; i += 1) {
      const x = 80 + rnd() * (VIEW.width - 160);
      const y = 90 + rnd() * 330;
      const w = 40 + rnd() * 150;
      distant.push({ x, y, w, h: 10 + rnd() * 26, a: 0.1 + rnd() * 0.16, drift: 0.4 + rnd() });
    }
  }

  function rotateCell(x, z, rot) {
    if (rot === 0) return [x, z];
    if (rot === 1) return [z, WORLD.w - x];
    if (rot === 2) return [WORLD.w - x, WORLD.d - z];
    return [WORLD.d - z, x];
  }

  /** Project a world point. With gravity up the vertical axis mirrors, so the camera sits below. */
  function project(x, y, z, rot, fx, fz, fy, cx, cy) {
    const [rx, rz] = rotateCell(x, z, rot);
    const up = flipped ? (y - fy) * TH : -(y - fy) * TH;
    return {
      sx: cx + (rx - fx) * HW - (rz - fz) * HW,
      sy: cy + (rx - fx) * HH + (rz - fz) * HH + up,
    };
  }

  const backdrop = document.createElement('canvas');
  backdrop.width = VIEW.width;
  backdrop.height = VIEW.height;
  let backdropKey = '';

  /** The sky is still per seed and side: it is painted once, into an offscreen canvas, then blitted. */
  function paintBackdrop(g) {
    const sky = g.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, flipped ? '#0a0918' : '#070d18');
    sky.addColorStop(0.45, flipped ? '#1a1830' : '#122135');
    sky.addColorStop(0.78, flipped ? '#2a2036' : '#1c3148');
    sky.addColorStop(1, '#0d1622');
    g.fillStyle = sky;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    for (const s of stars) {
      g.globalAlpha = s.a;
      g.fillStyle = '#d8ecff';
      g.fillRect(Math.round(s.x), Math.round(s.y), s.r, s.r);
    }
    g.globalAlpha = 1;

    // A cold moon and its haze.
    const moonX = 1010;
    const moonY = flipped ? 520 : 132;
    const haze = g.createRadialGradient(moonX, moonY, 20, moonX, moonY, 220);
    haze.addColorStop(0, 'rgba(180,220,255,0.20)');
    haze.addColorStop(1, 'rgba(180,220,255,0)');
    g.fillStyle = haze;
    g.fillRect(moonX - 240, moonY - 240, 480, 480);
    g.fillStyle = '#dfeaf6';
    g.beginPath();
    g.arc(moonX, moonY, 34, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#c7d6e6';
    g.beginPath();
    g.arc(moonX - 11, moonY - 7, 6, 0, Math.PI * 2);
    g.arc(moonX + 9, moonY + 9, 4, 0, Math.PI * 2);
    g.arc(moonX + 4, moonY - 15, 3, 0, Math.PI * 2);
    g.fill();

    // Far rock silhouettes, to give the void some scale.
    for (const d of distant) {
      g.fillStyle = `rgba(94,126,158,${d.a})`;
      g.beginPath();
      g.moveTo(d.x, d.y);
      g.lineTo(d.x + d.w * 0.18, d.y - d.h * 0.5);
      g.lineTo(d.x + d.w * 0.62, d.y - d.h);
      g.lineTo(d.x + d.w, d.y - d.h * 0.35);
      g.lineTo(d.x + d.w * 0.86, d.y + d.h * 0.3);
      g.lineTo(d.x + d.w * 0.3, d.y + d.h * 0.4);
      g.closePath();
      g.fill();
    }
  }

  function drawBackdrop(time) {
    const key = `${starSeed}:${flipped ? 1 : 0}`;
    if (key !== backdropKey) {
      backdropKey = key;
      paintBackdrop(backdrop.getContext('2d'));
    }
    ctx.drawImage(backdrop, 0, 0);
    // A handful of stars twinkle over the still sky.
    for (let i = 0; i < 5; i += 1) {
      const s = stars[(i * 37) % stars.length];
      ctx.globalAlpha = 0.25 + 0.35 * Math.sin(time * 2 + i * 1.7);
      ctx.fillStyle = '#eaf5ff';
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawBlock(item, hovered) {
    const sprite = sprites[item.id];
    if (!sprite) return;
    const v = item.variant;
    if (item.leftAir) ctx.drawImage(sprite.left[v], Math.round(item.sx - HW), Math.round(item.faceY));
    if (item.rightAir) ctx.drawImage(sprite.right[v], Math.round(item.sx), Math.round(item.faceY));
    if (item.capAir) ctx.drawImage(sprite.top[v], Math.round(item.sx - HW), Math.round(item.faceY - HH));
    if (hovered) {
      ctx.strokeStyle = 'rgba(255,246,214,0.95)';
      ctx.lineWidth = 2;
      const t = item.faceY;
      ctx.beginPath();
      ctx.moveTo(item.sx, t - HH);
      ctx.lineTo(item.sx + HW, t);
      ctx.lineTo(item.sx, t + HH);
      ctx.lineTo(item.sx - HW, t);
      ctx.closePath();
      ctx.stroke();
    }
  }

  function drawWalker(game, sx, syFeet) {
    const walker = game.walker;
    const step = Math.sin(walker.walk * 9) * Math.min(1, Math.hypot(walker.vx, walker.vz) / 3);
    ctx.save();
    ctx.translate(sx, syFeet);

    ctx.fillStyle = 'rgba(4,8,14,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    const glow = ctx.createRadialGradient(0, -14, 4, 0, -14, 74);
    glow.addColorStop(0, 'rgba(255,214,150,0.30)');
    glow.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-80, -92, 160, 160);

    const hurt = walker.hurt > 0 && Math.floor(walker.hurt * 22) % 2 === 0;
    const cloak = hurt ? '#ffb9a0' : '#33506b';
    const cloakLight = hurt ? '#ffd2c0' : '#43698a';
    const skin = '#e8c9a1';

    // Legs.
    ctx.fillStyle = '#243244';
    ctx.fillRect(-7 + step * 2, -9, 5, 9);
    ctx.fillRect(2 - step * 2, -9, 5, 9);

    // Cloak: a tapered body with a lit edge on the side the lantern hangs.
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(-10, -9);
    ctx.lineTo(-7, -28);
    ctx.lineTo(7, -28);
    ctx.lineTo(10, -9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = cloakLight;
    ctx.beginPath();
    ctx.moveTo(2, -28);
    ctx.lineTo(7, -28);
    ctx.lineTo(10, -9);
    ctx.lineTo(5, -9);
    ctx.closePath();
    ctx.fill();

    // Head and hood.
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(-1, -33, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a4258';
    ctx.beginPath();
    ctx.arc(-1, -34, 7, Math.PI * 0.85, Math.PI * 2.15);
    ctx.fill();

    // The lantern, and the little spark that is the walker's sight.
    ctx.fillStyle = '#4b3a2a';
    ctx.fillRect(9, -22, 3, 8);
    ctx.fillStyle = '#ffd78a';
    ctx.beginPath();
    ctx.arc(10.5, -16, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(10.5, -16, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function draw(game, time) {
    const run = game.run;
    const walker = game.walker;
    const world = game.world;
    flipped = run.rollTarget > 0.5;
    buildBackdrop(run.seed);
    drawBackdrop(time);

    // Camera: follows the walker, or a staged point for the title card.
    const rot = run.viewRot;
    const focus = run.camFocus;
    const tx = focus ? focus.x : walker.x;
    const ty = focus ? focus.y : walker.y + 1.2;
    const tz = focus ? focus.z : walker.z;
    const ease = focus ? 1 : 0.16;
    cam.x += (tx - cam.x) * ease;
    cam.y += (ty - cam.y) * ease;
    cam.z += (tz - cam.z) * ease;
    const [fx, fz] = rotateCell(cam.x, cam.z, rot);
    const shake = run.shake > 0 ? run.shake : 0;
    const cx = VIEW.width / 2 + Math.sin(time * 47) * shake * 7;
    const cy = VIEW.height / 2 + 30 + Math.cos(time * 39) * shake * 5;

    zoom += ((run.mode === MODE.TITLE ? ZOOM_TITLE : ZOOM_PLAY) - zoom) * 0.12;
    const right = ROT_RIGHT[rot];
    const left = ROT_LEFT[rot];
    faces = [];
    const items = [];

    // The face of each cell that the camera can see: its top from above, its underside from below.
    const capDir = flipped ? -1 : 1;
    for (let y = 0; y < WORLD.h; y += 1) {
      for (let z = 0; z < WORLD.d; z += 1) {
        for (let x = 0; x < WORLD.w; x += 1) {
          const id = world.get(x, y, z);
          if (id === AIR) continue;
          const capAir = !world.solid(x, y + capDir, z);
          const rightAir = !world.solid(x + right[0], y, z + right[1]);
          const leftAir = !world.solid(x + left[0], y, z + left[1]);
          if (!capAir && !rightAir && !leftAir) continue;
          const [rx, rz] = rotateCell(x + 0.5, z + 0.5, rot);
          const sx = cx + (rx - fx) * HW - (rz - fz) * HW;
          const sy = cy + (rx - fx) * HH + (rz - fz) * HH + (flipped ? 1 : -1) * (y - cam.y) * TH;
          if (sx < -HW || sx > VIEW.width + HW || sy < -TH * 2 || sy > VIEW.height + TH * 3) continue;
          const variant = hash3(x, y, z, run.seed) % 3;
          const faceY = flipped ? sy : sy - TH;
          const key = rx + rz + (flipped ? -y : y);
          items.push({ key, sx, faceY, id, variant, x, y, z, capAir, leftAir, rightAir });
        }
      }
    }

    // The walker stands on its feet: the lower face when gravity pulls down, the upper when it pulls up.
    const feetY = walker.gravityUp ? walker.y + PLAYER.height : walker.y;
    const [prx, prz] = rotateCell(walker.x, walker.z, rot);
    const psx = cx + (prx - fx) * HW - (prz - fz) * HW;
    const psy = cy + (prx - fx) * HH + (prz - fz) * HH + (flipped ? 1 : -1) * (feetY - cam.y) * TH;
    items.push({ key: prx + prz + (flipped ? -feetY : feetY) + 0.2, walker: true });

    items.sort((a, b) => a.key - b.key);

    ctx.save();
    if (zoom !== 1) {
      ctx.translate(VIEW.width / 2, VIEW.height / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-VIEW.width / 2, -VIEW.height / 2);
    }

    for (const item of items) {
      if (item.walker) {
        drawWalker(game, psx, psy);
        continue;
      }
      const hovered = run.hover && run.hover.x === item.x && run.hover.y === item.y && run.hover.z === item.z;
      drawBlock(item, hovered);
      const ny = flipped ? -1 : 1;
      if (item.capAir) {
        faces.push({ poly: [item.sx, item.faceY - HH, item.sx + HW, item.faceY, item.sx, item.faceY + HH, item.sx - HW, item.faceY], x: item.x, y: item.y, z: item.z, nx: 0, ny, nz: 0 });
      }
      if (item.rightAir) {
        faces.push({ poly: [item.sx + HW, item.faceY, item.sx, item.faceY + HH, item.sx, item.faceY + HH + TH, item.sx + HW, item.faceY + TH], x: item.x, y: item.y, z: item.z, nx: right[0], ny: 0, nz: right[1] });
      }
      if (item.leftAir) {
        faces.push({ poly: [item.sx - HW, item.faceY, item.sx, item.faceY + HH, item.sx, item.faceY + HH + TH, item.sx - HW, item.faceY + TH], x: item.x, y: item.y, z: item.z, nx: left[0], ny: 0, nz: left[1] });
      }
    }

    // Glow: bloom crystals shine through rock (the walker's sight), glowcaps and embers light their
    // own pockets, and the lantern warms the ground around the walker.
    ctx.globalCompositeOperation = 'lighter';
    for (const shard of world.state.shards) {
      if (shard.taken) continue;
      const p = project(shard.x + 0.5, shard.y + 0.5, shard.z + 0.5, rot, fx, fz, cam.y, cx, cy);
      if (p.sx < -80 || p.sx > VIEW.width + 80 || p.sy < -80 || p.sy > VIEW.height + 80) continue;
      const pulse = 0.7 + 0.3 * Math.sin(time * 2.2 + shard.x);
      const size = 46 * pulse;
      ctx.globalAlpha = 0.42;
      ctx.drawImage(glows.shard, p.sx - size / 2, p.sy - size / 2 - TH * 0.5, size, size);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff3cd';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy - TH * 0.5, 1.8 * pulse + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const item of items) {
      if (item.walker) continue;
      const def = BLOCKS[item.id];
      if (!def.glow) continue;
      const size = item.id === BLOOM ? 104 : 64;
      ctx.globalAlpha = item.id === EMBER ? 0.34 + 0.12 * Math.sin(time * 4 + item.x) : 0.3;
      ctx.drawImage(glows[item.id === BLOOM ? 'bloom' : item.id === GLOWCAP ? 'glowcap' : 'ember'], item.sx - size / 2, item.faceY - size / 2 - TH * 0.2, size, size);
    }
    ctx.globalAlpha = 0.22;
    ctx.drawImage(glows.lantern, psx - 130, psy - 150, 260, 260);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // Dust, sparks and shard glimmers.
    for (const p of game.particles) {
      if (p.life <= 0) continue;
      const s = project(p.x, p.y, p.z, rot, fx, fz, cam.y, cx, cy);
      ctx.globalAlpha = Math.min(1, p.life * 2.2);
      ctx.fillStyle = p.color;
      ctx.fillRect(s.sx - p.size / 2, s.sy - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // A soft vignette keeps the eye on the walker.
    if (!vignetteCanvas) {
      vignetteCanvas = document.createElement('canvas');
      vignetteCanvas.width = VIEW.width;
      vignetteCanvas.height = VIEW.height;
      const g = vignetteCanvas.getContext('2d');
      const vig = g.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.width * 0.32, VIEW.width / 2, VIEW.height / 2, VIEW.width * 0.78);
      vig.addColorStop(0, 'rgba(4,8,14,0)');
      vig.addColorStop(1, 'rgba(4,8,14,0.55)');
      g.fillStyle = vig;
      g.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    ctx.drawImage(vignetteCanvas, 0, 0);

    // The turn itself: a quick flare as the world swaps over.
    const turn = Math.abs(Math.sin(run.roll));
    if (turn > 0.04) {
      ctx.fillStyle = `rgba(214,240,255,${turn * 0.32})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  /** The face under a screen point, in world coordinates, or null. */
  function pick(mx, my) {
    const dx = (mx - VIEW.width / 2) / zoom;
    const dy = (my - VIEW.height / 2) / zoom;
    const px = VIEW.width / 2 + dx;
    const py = VIEW.height / 2 + dy;
    for (let i = faces.length - 1; i >= 0; i -= 1) {
      const f = faces[i];
      if (pointInPoly(px, py, f.poly)) return { x: f.x, y: f.y, z: f.z, nx: f.nx, ny: f.ny, nz: f.nz };
    }
    return null;
  }

  /** Put the camera straight on its target, for a staged screenshot. */
  function snapCamera(game) {
    const run = game.run;
    const focus = run.camFocus;
    cam.x = focus ? focus.x : game.walker.x;
    cam.y = focus ? focus.y : game.walker.y + 1.2;
    cam.z = focus ? focus.z : game.walker.z;
    zoom = run.mode === MODE.TITLE ? ZOOM_TITLE : ZOOM_PLAY;
    flipped = run.rollTarget > 0.5;
  }

  return { draw, pick, snapCamera, faces: () => faces };
}

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i];
    const yi = poly[i + 1];
    const xj = poly[j];
    const yj = poly[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
