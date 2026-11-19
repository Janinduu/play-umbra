// Makes the loading screen's "stones fall": three small pictures of real marble
// stones (drawn by design/stone.html with the game's own 3D library), and the
// motion that lets them fall, bounce, rock and settle, written as plain style
// rules. The result is put straight into src/client/game.html, between the two
// "loader" marks, so it plays from the first instant: no script, no extra file.
//
// To run it again:
//   1. serve the project folder:  node tools/preview/serve.cjs .. 5180   (from play-umbra/)
//   2. start a hidden browser that can be steered (see tools/preview/live.mjs)
//   3. node tools/design/make-loader.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pageFile = path.resolve(here, '../../src/client/game.html');

// ----- Ask the drawing page for the three stones -----
const target = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) {
    waiting.get(d.id)(d);
    waiting.delete(d.id);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const n = ++id;
    waiting.set(n, resolve);
    ws.send(JSON.stringify({ id: n, method, params }));
    setTimeout(() => resolve({ timeout: true }), 30000);
  });
await send('Page.enable');
await send('Runtime.enable');
// The project folder is served on port 5180, so the preview pages can keep 5179.
await send('Page.navigate', { url: 'http://127.0.0.1:5180/design/stone.html' });
await new Promise((r) => setTimeout(r, 5000));
const answer = await send('Runtime.evaluate', { expression: 'JSON.stringify(window.stones())', returnByValue: true });
await send('Target.closeTarget', { targetId: target.id });
ws.close();
const made = JSON.parse(answer.result?.result?.value ?? 'null');
if (!made) throw new Error('The drawing page gave no stones: ' + JSON.stringify(answer).slice(0, 300));

// ----- The fall, as in the 3D idea on design board v4 -----
const LOOP = 4.4; // seconds for one round
// Each moving thing carries its whole motion on itself. (A shared rule without a name
// was thrown away by the build as 'no motion'.)
const RUN = LOOP + 's linear infinite both';
const LEAVE = 3.5; // when the stones go
const STARTS = [0, 0.42, 0.9];
const G = 34, DROP = 5.5, BOUNCE = 0.3;
const v0 = Math.sqrt(2 * G * DROP);
const fallTime = v0 / G;
const v1 = v0 * BOUNCE, v2 = v1 * BOUNCE;
const hop1 = (2 * v1) / G, hop2 = (2 * v2) / G;
const high1 = (v1 * v1) / (2 * G), high2 = (v2 * v2) / (2 * G);
const up = made.up;

const pct = (seconds) => Math.min(100, Math.max(0, (seconds / LOOP) * 100)).toFixed(2) + '%';
const px = (n) => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '') + 'px';
// A thing that falls speeds up; a thing thrown up slows down. These two curves say exactly that.
const FALLING = 'cubic-bezier(0.33, 0, 0.67, 0.33)';
const RISING = 'cubic-bezier(0.33, 0.67, 0.67, 1)';

let rules = '';
let marks = '';
made.list.forEach((s, i) => {
  const n = i + 1;
  const t = STARTS[i];
  const land = t + fallTime;
  const rest = land + hop1 + hop2;
  // A stone on another stone sinks with it when they leave.
  const sink = s.onFloor ? 0 : made.list[0].height * 0.55;
  // Where it is: falling in, two small bounces, at rest.
  rules += `@keyframes stone-${n}{0%,${pct(t)}{transform:translateY(${px(-DROP * up)});animation-timing-function:${FALLING}}` +
    `${pct(land)}{transform:translateY(0);animation-timing-function:${RISING}}` +
    `${pct(land + hop1 / 2)}{transform:translateY(${px(-high1 * up)});animation-timing-function:${FALLING}}` +
    `${pct(land + hop1)}{transform:translateY(0);animation-timing-function:${RISING}}` +
    `${pct(land + hop1 + hop2 / 2)}{transform:translateY(${px(-high2 * up)});animation-timing-function:${FALLING}}` +
    `${pct(rest)},${pct(LEAVE)}{transform:translateY(0);animation-timing-function:ease-in}` +
    `${pct(LEAVE + 0.5)},100%{transform:translateY(${px(sink)})}}\n`;
  // How it looks on the way: it appears as it starts to fall, rocks a little after it lands, shrinks away at the end.
  rules += `@keyframes look-${n}{0%,${pct(t)}{opacity:0;transform:none}${pct(t + 0.12)}{opacity:1}` +
    `${pct(land)}{transform:rotate(0deg);animation-timing-function:ease-out}` +
    `${pct(land + 0.058)}{transform:rotate(2.8deg);animation-timing-function:ease-in-out}` +
    `${pct(land + 0.189)}{transform:rotate(-1.2deg);animation-timing-function:ease-in-out}` +
    `${pct(land + 0.32)}{transform:rotate(0.5deg);animation-timing-function:ease-in-out}` +
    `${pct(land + 0.45)},${pct(LEAVE)}{opacity:1;transform:none;animation-timing-function:ease-in}` +
    `${pct(LEAVE + 0.5)},100%{opacity:0;transform:scale(0.05)}}\n`;
  marks += `<span class="fall-stone" style="left:${px(s.left)};top:${px(s.top)};width:${px(s.width)};height:${px(s.height)};animation:stone-${n} ${RUN}"><img src="${s.picture}" alt="" style="animation:look-${n} ${RUN}" /></span>`;
  if (!s.onFloor) return;
  // The soft dark under a stone on the floor: it gathers as the stone comes down.
  rules += `@keyframes shade-${n}{0%,${pct(t)}{opacity:0;transform:scale(1.9)}${pct(land)}{opacity:1;transform:scale(1)}` +
    `${pct(land + hop1 / 2)}{opacity:0.8;transform:scale(1.12)}${pct(land + hop1)},${pct(LEAVE)}{opacity:1;transform:scale(1)}` +
    `${pct(LEAVE + 0.45)},100%{opacity:0;transform:scale(0.3)}}\n`;
  const sw = s.width * 1.05, sh = s.width * 0.42;
  marks =
    `<i class="fall-shade" style="left:${px(s.footX - sw / 2 + 5)};top:${px(s.footY - sh / 2 + 2)};width:${px(sw)};height:${px(sh)};animation:shade-${n} ${RUN}"></i>` + marks;
  // A few crumbs jump away where it lands.
  [[-1, 0.9], [1, 1.1], [0.35, 1.5]].forEach(([dir, far], c) => {
    const name = `crumb-${n}-${c}`;
    rules += `@keyframes ${name}{0%,${pct(land)}{opacity:0;transform:none}${pct(land + 0.02)}{opacity:1;animation-timing-function:ease-out}` +
      `${pct(land + 0.5)},100%{opacity:0;transform:translate(${px(dir * far * 26)},${px(-6 - c * 3)}) rotate(${Math.round(dir * 140)}deg) scale(0.3)}}\n`;
    marks += `<i class="fall-crumb" style="left:${px(s.footX + dir * 14)};top:${px(s.footY - 4)};animation:${name} ${RUN}"></i>`;
  });
});

const block =
  `<!-- loader:start (made by tools/design/make-loader.mjs; do not change by hand) -->\n` +
  `      <style>\n${rules}      </style>\n` +
  `      <div class="fall" aria-hidden="true" style="width:${made.width}px;height:${made.height}px">${marks}</div>\n` +
  `      <!-- loader:end -->`;

let page = fs.readFileSync(pageFile, 'utf8');
const a = page.indexOf('<!-- loader:start');
const b = page.indexOf('<!-- loader:end -->');
if (a < 0 || b < 0) throw new Error('The two "loader" marks are missing in game.html');
page = page.slice(0, a) + block + page.slice(b + '<!-- loader:end -->'.length);
fs.writeFileSync(pageFile, page);
console.log('stones:', made.list.map((s) => Math.round((s.picture.length * 3) / 4 / 1024) + ' KB').join(', '), '· rules:', (rules.length / 1024).toFixed(1), 'KB');
