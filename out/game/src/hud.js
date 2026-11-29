// The overlay: run HUD (blooms, hearts, clock, gravity badge, hotbar, nearest-bloom compass), the
// title card, and the won, lost and paused cards. Everything is drawn in canvas so a staged
// screenshot paints the same pixels a player sees.
import { BLOCKS, HOTBAR, MODE, SHARD_TOTAL, VIEW } from './config.js';

const PAPER = '#f1e5cb';
const AMBER = '#ffc65e';
const MINT = '#7ff0cd';
const INK = '#08111c';
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const SERIF = 'Georgia, "Times New Roman", serif';

function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function isoCube(ctx, x, y, size, def) {
  const w = size * 0.62;
  const h = size * 0.36;
  ctx.fillStyle = def.left;
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h + size * 0.5);
  ctx.lineTo(x - w, y + size * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = def.right;
  ctx.beginPath();
  ctx.moveTo(x + w, y);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h + size * 0.5);
  ctx.lineTo(x + w, y + size * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = def.top;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x - w, y);
  ctx.closePath();
  ctx.fill();
}

function heart(ctx, x, y, filled) {
  ctx.beginPath();
  ctx.moveTo(x, y + 12);
  ctx.bezierCurveTo(x - 16, y + 1, x - 10, y - 10, x, y - 3);
  ctx.bezierCurveTo(x + 10, y - 10, x + 16, y + 1, x, y + 12);
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = '#ff8f6b';
    ctx.fill();
    ctx.strokeStyle = '#ffd0b8';
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(241,229,203,0.35)';
  }
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function panel(ctx, x, y, w, h, alpha = 0.4) {
  ctx.fillStyle = `rgba(8,17,28,${alpha})`;
  ctx.fillRect(x, y, w, h);
}

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');

  function drawCompass(game, time) {
    const { walker, world, run } = game;
    const nearest = world.state.shards.filter((s) => !s.taken).sort((a, b) => {
      const da = Math.hypot(a.x - walker.x, a.y - walker.y, a.z - walker.z);
      const db = Math.hypot(b.x - walker.x, b.y - walker.y, b.z - walker.z);
      return da - db;
    })[0];
    const x = VIEW.width - 218;
    const y = VIEW.height - 108;
    panel(ctx, x, y, 186, 76, 0.42);
    ctx.strokeStyle = 'rgba(255,198,94,0.3)';
    ctx.strokeRect(x + 0.5, y + 0.5, 185, 75);
    if (!nearest) {
      ctx.fillStyle = MINT;
      ctx.font = `600 14px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.fillText('NO BLOOM LEFT', x + 18, y + 44);
      return;
    }
    const dx = nearest.x + 0.5 - walker.x;
    const dz = nearest.z + 0.5 - walker.z;
    const dy = nearest.y + 0.5 - (walker.y + 0.85);
    let vx = dx;
    let vz = dz;
    if (run.viewRot === 1) [vx, vz] = [dz, -dx];
    else if (run.viewRot === 2) [vx, vz] = [-dx, -dz];
    else if (run.viewRot === 3) [vx, vz] = [-dz, dx];
    const angle = Math.atan2((vx + vz) * 0.5 - dy, vx - vz);
    const dist = Math.hypot(dx, dy, dz);

    ctx.save();
    ctx.translate(x + 40, y + 38);
    ctx.rotate(angle);
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-8, -9);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(241,229,203,0.6)';
    ctx.font = `600 10px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('NEAREST BLOOM', x + 74, y + 28);
    ctx.fillStyle = PAPER;
    ctx.font = `700 22px ${MONO}`;
    ctx.fillText(`${Math.round(dist)} m`, x + 74, y + 54);
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    ctx.fillStyle = `rgba(255,198,94,${0.4 + pulse * 0.6})`;
    ctx.fillRect(x + 168, y + 18, 4, 40);
  }

  function drawHotbar(game) {
    const { run } = game;
    const slot = 68;
    const gap = 8;
    const total = HOTBAR.length * slot + (HOTBAR.length - 1) * gap;
    const x0 = VIEW.width / 2 - total / 2;
    const y0 = VIEW.height - 92;
    for (let i = 0; i < HOTBAR.length; i += 1) {
      const def = BLOCKS[HOTBAR[i]];
      const x = x0 + i * (slot + gap);
      ctx.fillStyle = i === run.slot ? 'rgba(255,198,94,0.18)' : 'rgba(8,17,28,0.55)';
      ctx.fillRect(x, y0, slot, slot);
      ctx.strokeStyle = i === run.slot ? AMBER : 'rgba(241,229,203,0.22)';
      ctx.lineWidth = i === run.slot ? 2 : 1;
      ctx.strokeRect(x + 0.5, y0 + 0.5, slot - 1, slot - 1);
      isoCube(ctx, x + slot / 2, y0 + 26, 32, def);
      ctx.fillStyle = i === run.slot ? AMBER : 'rgba(241,229,203,0.55)';
      ctx.font = `600 11px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x + slot / 2, y0 + slot - 8);
    }
    ctx.fillStyle = 'rgba(241,229,203,0.75)';
    ctx.font = `600 12px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(BLOCKS[HOTBAR[run.slot]].name.toUpperCase(), VIEW.width / 2, y0 - 14);
  }

  function drawRun(game, time) {
    const { run } = game;
    // Top bar.
    const bar = ctx.createLinearGradient(0, 0, 0, 96);
    bar.addColorStop(0, 'rgba(6,12,20,0.8)');
    bar.addColorStop(1, 'rgba(6,12,20,0)');
    ctx.fillStyle = bar;
    ctx.fillRect(0, 0, VIEW.width, 96);

    ctx.textAlign = 'left';
    ctx.fillStyle = PAPER;
    ctx.font = `700 20px ${SERIF}`;
    ctx.fillText('HOLLOWFALL', 34, 40);
    ctx.fillStyle = 'rgba(255,198,94,0.75)';
    ctx.font = `600 9px ${MONO}`;
    ctx.fillText('TWO FLOORS, ONE ISLAND', 35, 55);

    // Bloom count, as eight small crystals.
    for (let i = 0; i < SHARD_TOTAL; i += 1) {
      const x = 35 + i * 17;
      const y = 78;
      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + 6, y);
      ctx.lineTo(x, y + 8);
      ctx.lineTo(x - 6, y);
      ctx.closePath();
      ctx.fillStyle = i < run.shards ? AMBER : 'rgba(241,229,203,0.16)';
      ctx.fill();
      if (i < run.shards) {
        ctx.strokeStyle = '#fff2cc';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.fillStyle = PAPER;
    ctx.font = `700 15px ${MONO}`;
    ctx.fillText(`${run.shards} / ${SHARD_TOTAL}`, 35 + SHARD_TOTAL * 17 + 12, 84);

    // Hearts and clock.
    for (let i = 0; i < 3; i += 1) heart(ctx, 300 + i * 34, 76, i < run.hearts);
    ctx.fillStyle = PAPER;
    ctx.font = `700 22px ${MONO}`;
    ctx.fillText(clock(run.time), 404, 88);

    // Gravity badge.
    const gx = VIEW.width - 190;
    panel(ctx, gx, 24, 156, 56, 0.5);
    ctx.strokeStyle = walkerUp(run) ? 'rgba(127,240,205,0.55)' : 'rgba(255,198,94,0.5)';
    ctx.strokeRect(gx + 0.5, 24.5, 155, 55);
    const up = walkerUp(run);
    ctx.save();
    ctx.translate(gx + 30, 52);
    ctx.rotate(up ? Math.PI : 0);
    ctx.fillStyle = up ? MINT : AMBER;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(-9, -6);
    ctx.lineTo(0, -1);
    ctx.lineTo(9, -6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.fillStyle = PAPER;
    ctx.font = `700 13px ${MONO}`;
    ctx.fillText(up ? 'GRAVITY UP' : 'GRAVITY DOWN', gx + 52, 46);
    ctx.fillStyle = 'rgba(241,229,203,0.5)';
    ctx.font = `600 10px ${MONO}`;
    ctx.fillText('F  TURN OVER', gx + 52, 64);

    drawHotbar(game);
    drawCompass(game, time);

    // Controls line.
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(241,229,203,0.38)';
    ctx.font = `500 11px ${MONO}`;
    ctx.fillText('WASD MOVE   SPACE JUMP   F GRAVITY   LMB MINE   RMB BUILD   Q/E TURN   ESC PAUSE', 32, VIEW.height - 22);

    // Toast, only while the run is live: the end cards carry their own words.
    if (run.messageTime > 0 && run.message && (run.mode === MODE.PLAY || run.mode === MODE.PAUSED)) {
      const a = Math.min(1, run.messageTime * 2);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = `600 17px ${MONO}`;
      const w = ctx.measureText(run.message).width + 44;
      ctx.fillStyle = 'rgba(8,17,28,0.75)';
      ctx.fillRect(VIEW.width / 2 - w / 2, 112, w, 38);
      ctx.fillStyle = AMBER;
      ctx.fillText(run.message, VIEW.width / 2, 137);
      ctx.globalAlpha = 1;
    }
  }

  function walkerUp(run) {
    return run.rollTarget > 0.5;
  }

  function drawTitle(game) {
    const g = ctx.createLinearGradient(0, 0, VIEW.width, 0);
    g.addColorStop(0, 'rgba(5,10,18,0.92)');
    g.addColorStop(0.45, 'rgba(5,10,18,0.74)');
    g.addColorStop(0.78, 'rgba(5,10,18,0.28)');
    g.addColorStop(1, 'rgba(5,10,18,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    ctx.textAlign = 'left';
    ctx.fillStyle = AMBER;
    ctx.font = `600 13px ${MONO}`;
    ctx.fillText('A  V O X E L  S A N D B O X  W I T H  T W O  F L O O R S', 96, 150);

    ctx.fillStyle = PAPER;
    ctx.font = `700 104px ${SERIF}`;
    ctx.fillText('Hollowfall', 92, 258);

    ctx.fillStyle = 'rgba(255,198,94,0.9)';
    ctx.fillRect(96, 288, 90, 3);

    ctx.fillStyle = 'rgba(241,229,203,0.88)';
    ctx.font = `400 21px ${SERIF}`;
    ctx.fillText('Mine the island. Build across it. Gather the eight blooms', 96, 334);
    ctx.fillText('that glow inside its rock — on either face of it.', 96, 364);

    ctx.fillStyle = 'rgba(127,240,205,0.95)';
    ctx.font = `700 15px ${MONO}`;
    ctx.fillText('F  TURNS GRAVITY OVER', 96, 412);
    ctx.fillStyle = 'rgba(241,229,203,0.72)';
    ctx.font = `400 15px ${MONO}`;
    ctx.fillText('fall up to the hanging ceiling and walk its underside;', 96, 438);
    ctx.fillText('build a bridge that works whichever way you fall.', 96, 460);

    // Controls, two tidy columns.
    const rows = [
      ['WASD', 'walk'],
      ['SPACE', 'jump'],
      ['MOUSE', 'aim'],
      ['LMB', 'mine'],
      ['RMB', 'build'],
      ['1-4', 'choose block'],
      ['Q / E', 'turn view'],
      ['ESC', 'pause'],
    ];
    ctx.font = `600 12px ${MONO}`;
    rows.forEach((row, i) => {
      const x = 96 + (i % 2) * 230;
      const y = 512 + Math.floor(i / 2) * 26;
      ctx.fillStyle = AMBER;
      ctx.fillText(row[0], x, y);
      ctx.fillStyle = 'rgba(241,229,203,0.55)';
      ctx.fillText(row[1], x + 74, y);
    });

    const pulse = 0.65 + 0.35 * Math.sin(performance.now() / 380);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = PAPER;
    ctx.font = `700 20px ${MONO}`;
    ctx.fillText('PRESS ENTER TO DESCEND', 96, 640);
    ctx.globalAlpha = 1;

    if (game.run.best > 0) {
      ctx.fillStyle = 'rgba(241,229,203,0.45)';
      ctx.font = `500 12px ${MONO}`;
      ctx.fillText(`BEST RUN ${clock(game.run.best)}`, 96, 674);
    }
    ctx.fillStyle = 'rgba(241,229,203,0.35)';
    ctx.font = `500 11px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText('SEED ' + game.run.seed, VIEW.width - 34, VIEW.height - 26);
  }

  function drawCard(game, title, line, accent, footer) {
    ctx.fillStyle = 'rgba(5,10,18,0.22)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 600;
    const h = 218;
    const x = 64;
    const y = 108;
    ctx.fillStyle = 'rgba(8,17,28,0.92)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    const mid = x + w / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = `600 12px ${MONO}`;
    ctx.fillText(line[0], mid, y + 40);
    ctx.fillStyle = PAPER;
    ctx.font = `700 44px ${SERIF}`;
    ctx.fillText(title, mid, y + 92);
    ctx.fillStyle = 'rgba(241,229,203,0.85)';
    ctx.font = `600 16px ${MONO}`;
    ctx.fillText(line[1], mid, y + 126);
    ctx.fillStyle = 'rgba(241,229,203,0.5)';
    ctx.font = `500 12px ${MONO}`;
    ctx.fillText(line[2], mid, y + 150);
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 360);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = accent;
    ctx.font = `700 15px ${MONO}`;
    ctx.fillText(footer, mid, y + 190);
    ctx.globalAlpha = 1;
  }

  function draw(game, time) {
    const { run } = game;
    if (run.mode === MODE.TITLE) drawTitle(game);
    else if (run.mode === MODE.PLAY) drawRun(game, time);
    else if (run.mode === MODE.PAUSED) {
      drawRun(game, time);
      drawCard(game, 'Paused', ['THE ISLAND WAITS', `BLOOMS ${run.shards} / ${SHARD_TOTAL}`, clock(run.time)], 'rgba(127,240,205,0.8)', 'ESC OR ENTER — RESUME');
    } else if (run.mode === MODE.WON) {
      drawRun(game, time);
      drawCard(
        game,
        'The island sings',
        ['ALL EIGHT BLOOMS', `TIME ${clock(run.time)}`, `BEST ${clock(run.best)}  ·  ${run.flips} GRAVITY TURNS`],
        'rgba(255,198,94,0.95)',
        'ENTER — WALK IT AGAIN',
      );
    } else if (run.mode === MODE.LOST) {
      drawRun(game, time);
      drawCard(game, 'The void kept you', ['THE ISLAND GOES QUIET', `BLOOMS ${run.shards} / ${SHARD_TOTAL}  ·  ${clock(run.time)}`, 'FALLING OFF EITHER FACE IS THE END'], 'rgba(255,143,107,0.95)', 'ENTER — TRY AGAIN');
    }
  }

  return { draw };
}
