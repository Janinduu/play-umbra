// Makes the feed card's pictures and the game's icon from the scenes on the design boards.
//
// Before running (from the project folder, the one above play-umbra/):
//   1. bundle the scenes:   (in play-umbra/) npx rolldown tools/design/feedcards.src.js -f iife -o ../design/feedcards.js
//   2. serve the folder:    node play-umbra/tools/preview/serve.cjs . 5181
//   3. a hidden browser:    msedge --headless=new --disable-gpu --enable-unsafe-swiftshader --remote-debugging-port=9333 --user-data-dir=<any empty folder> about:blank
// Then:  node play-umbra/tools/design/export-card.mjs
//
// It writes:
//   play-umbra/src/client/card/{day,night}-before.webp  all five stones, before the chip, see-through around them
//   play-umbra/src/client/card/{day,night}-after.webp   the four stones at rest, after the chip
//   play-umbra/src/client/card/{day,night}-chip.webp    the moments while the fifth stone breaks off
//   play-umbra/src/client/cardPicture.ts                       where everything lies in the picture
//   play-umbra/assets/icon.png                                 the icon, 1024 x 1024
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const target = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', JSON.stringify(d.params.exceptionDetails).slice(0, 500));
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') console.log('page error:', JSON.stringify(d.params.args.map((a) => a.value ?? a.description)).slice(0, 400));
};
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; waiting.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
const run = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600));
  return r.result.result.value;
};
const save = (file, dataUrl) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
  fs.writeFileSync(file, bytes);
  console.log(path.relative(app, file), Math.round(bytes.length / 1024) + ' KB');
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 700, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:5181/design/export.html' });
await new Promise((r) => setTimeout(r, 1500));

const made = {};
for (const night of [false, true]) {
  const name = night ? 'night' : 'day';
  const c = await run(`window.umbraCards.exportCard({ night: ${night} })`);
  save(path.join(app, 'src/client/card', name + '-before.webp'), c.before);
  save(path.join(app, 'src/client/card', name + '-after.webp'), c.after);
  save(path.join(app, 'src/client/card', name + '-chip.webp'), c.sheet);
  delete c.before;
  delete c.after;
  delete c.sheet;
  made[name] = c;
}
const { w, h, fps, shapes } = made.day;
const strip = (c) => ({ count: c.count, cols: c.cols, box: c.box });
fs.writeFileSync(path.join(app, 'src/client/cardPicture.ts'), `// Written by tools/design/export-card.mjs. Do not change by hand: run that tool again.
//
// The feed card's picture: a little puzzle of five stones in a corner, with the two shadows it really
// casts. The room is flat paint, drawn by the card itself in the day's colours; the stones are pictures.

/** The size of the picture, in its own points. */
export const CARD_W = ${w};
export const CARD_H = ${h};
/** How many moments of the chip there are in one second. */
export const CARD_FPS = ${fps};

type Corner = readonly [number, number];
type Shape = readonly Corner[];

/** Where the corners of the floor, the two walls and the painted shadows lie in the picture. */
export const CARD_ROOM: { floor: Shape; back: Shape; side: Shape; frontMarks: readonly Shape[]; sideMarks: readonly Shape[] } = ${JSON.stringify(shapes)};

/** The strip of moments: how many, how many in a row, and the part of the picture they cover (left, top, width, height). */
export type CardStrip = { count: number; cols: number; box: readonly [number, number, number, number] };
export const CARD_STRIP: { day: CardStrip; night: CardStrip } = ${JSON.stringify({ day: strip(made.day), night: strip(made.night) })};
`);
console.log('src/client/cardPicture.ts written');

const icon = await run(`window.umbraCards.exportIcon({ icon: 'true-front', tone: 'terracotta', moment: '0.12', bold: '1.9', warm: '0', shards: '1', broken: 'both' }, 1024)`);
if (icon.verdict !== 'ok') throw new Error('the game would refuse the chip on the icon: ' + icon.verdict);
save(path.join(app, 'assets/icon.png'), icon.png);

await send('Target.closeTarget', { targetId: target.id });
ws.close();
process.exit(0);
