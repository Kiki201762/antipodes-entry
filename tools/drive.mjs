// A development driver for the game: starts headless Chrome, opens a URL, runs a short list of
// key/mouse steps, prints what the game reports and can save a screenshot. Not part of the entry's
// game/ folder; it is only how the maker plays and checks the build without a window.
//
//   node tools/drive.mjs <url> [step ...]
//   steps: key:KeyW:down | key:KeyW:up | tap:KeyF | wait:600 | move:640:360
//          click:left | rclick | shot:/tmp/out.png | eval:<js>
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const url = process.argv[2];
const steps = process.argv.slice(3);
const port = 9400 + Math.floor(Math.random() * 300);
const chrome = spawn(
  'google-chrome',
  ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', `--remote-debugging-port=${port}`, '--window-size=1280,720', 'about:blank'],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function targets() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      if (list.some((t) => t.type === 'page')) return list;
    } catch {
      // Chrome is still starting.
    }
    await sleep(150);
  }
  throw new Error('chrome did not start');
}

const list = await targets();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
let nextId = 0;
const pending = new Map();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg.result);
    pending.delete(msg.id);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++nextId;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });
await sleep(1200);
for (let i = 0; i < 60; i += 1) {
  const r = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
  if (r?.result?.value === 'complete') break;
  await sleep(150);
}
await sleep(700);

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r?.exceptionDetails) return `ERR ${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description ?? ''}`;
  return r?.result?.value;
}

const KEYCODES = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyF: 70, KeyQ: 81, KeyE: 69, Space: 32, Enter: 13, Escape: 27, Digit1: 49, Digit2: 50, Digit3: 51, Digit4: 52 };
const KEYS = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyF: 'f', KeyQ: 'q', KeyE: 'e', Space: ' ', Enter: 'Enter', Escape: 'Escape', Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4' };

for (const step of steps) {
  const [kind, a, b] = step.split(':');
  if (kind === 'key') {
    const code = a;
    const type = b === 'up' ? 'keyUp' : 'keyDown';
    await send('Input.dispatchKeyEvent', { type, code, key: KEYS[code] ?? code, windowsVirtualKeyCode: KEYCODES[code] ?? 0, nativeVirtualKeyCode: KEYCODES[code] ?? 0 });
  } else if (kind === 'tap') {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', code: a, key: KEYS[a] ?? a, windowsVirtualKeyCode: KEYCODES[a] ?? 0 });
    await sleep(40);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', code: a, key: KEYS[a] ?? a, windowsVirtualKeyCode: KEYCODES[a] ?? 0 });
  } else if (kind === 'wait') {
    await sleep(Number(a));
  } else if (kind === 'move') {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Number(a), y: Number(b), button: 'none' });
  } else if (kind === 'click' || kind === 'rclick') {
    const button = kind === 'click' ? 'left' : 'right';
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: Number(a), y: Number(b), button, clickCount: 1 });
    await sleep(60);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: Number(a), y: Number(b), button, clickCount: 1 });
  } else if (kind === 'shot') {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(a, Buffer.from(r.data, 'base64'));
    console.log('shot', a);
  } else if (kind === 'eval') {
    console.log('eval', await evaluate(a));
  }
}

console.log('state', await evaluate(`(() => { const g = window.__hollowfall; if (!g) return 'no game'; const r = g.run, w = g.walker; return JSON.stringify({ mode: r.mode, shards: r.shards, hearts: r.hearts, mined: r.mined, placed: r.placed, up: w.gravityUp, x: +w.x.toFixed(2), y: +w.y.toFixed(2), z: +w.z.toFixed(2), grounded: w.grounded, hover: r.hover }); })()`));
console.log('perf', await evaluate(`new Promise((resolve) => { const t = []; let last = performance.now(); function f(now) { t.push(now - last); last = now; if (t.length < 40) requestAnimationFrame(f); else resolve(JSON.stringify({ frames: t.length, avgMs: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2), maxMs: +Math.max(...t).toFixed(2) })); } requestAnimationFrame(f); })`));

ws.close();
chrome.kill('SIGKILL');
process.exit(0);
