// Pictures for the wording sheet (WORDING.html): for each proposal, the screen where the line shows,
// with a red frame around the line.
//
//   node tools/preview/wording-shots.mjs ../design/wording
//
// (Build, make the preview pages, serve them and start the hidden browser first: see live.mjs.)
// Where a line cannot be reached in a preview page (an error, a rare case), the page's own element
// is given that text for the picture, so the place is right even if the moment is staged.
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve(process.argv[2] || '../design/wording');
fs.mkdirSync(out, { recursive: true });
const BASE = 'http://127.0.0.1:5179/';
const GAME = [393, 700], CARD = [360, 512];

// code, page, size, wait (ms), what to frame (a selector, or { text }), text to stage there, a script to run first
const SHOTS = [
  ['F1', 'odd-past-game.html', GAME, 900, '#cover-line'],
  ['F2', 'card-continue.html', CARD, 3500, '#status', '1 cubes left. Your sculpture is waiting.', "document.getElementById('start-button').textContent = 'Continue'"],
  ['F4', 'share-sheet.html', GAME, 6500, '#share-text'],
  ['F5', 'odd-board-lost.html', GAME, 6500, '#board-place'],
  ['F6', 'board.html', GAME, 6500, '#next-label', 'next puzzle in 17 h 22 min'],
  ['F7', 'board.html', GAME, 6500, '#unmake', 'Lost the signal. Try again.', "document.getElementById('unmake').hidden = false"],
  ['F8', 'board.html', GAME, 6500, '.row:not(.me) .row-name', 'u/a player'],
  ['W1', 'card-first.html', CARD, 3500, '#status'],
  ['W2', 'card-done.html', CARD, 3500, '#status', 'Done · 16 cubes'],
  ['W3', 'msg-great.html', GAME, 6500, { text: 'A perfect cut!' }, 'Below the goal!'],
  ['W4', 'msg-great.html', GAME, 6500, { text: 'A perfect cut!' }],
  ['W5', 'card-done.html', CARD, 3500, '#status'],
  ['W6', 'board-alone.html', GAME, 6500, '#board-place', 'First one in the gallery today.'],
  ['W7', 'board.html', GAME, 6500, { text: 'Best' }],
  ['W8', 'odd-no3d.html', GAME, 3500, '#cover-why'],
  ['W9', 'how.html', GAME, 6500, { text: 'It must stay' }],
  ['S1', 'confirm.html', GAME, 7500, '#confirm-note'],
  ['S2', 'odd-guest-confirm.html', GAME, 7500, '#confirm-note'],
  ['S3', 'how.html', GAME, 6500, { text: 'It must stay' }],
  ['S4', 'game-play.html', GAME, 6000, '#hint', 'Nothing more can go. Tap Done, or Undo to try another way.'],
  ['S5', 'odd-offline-finish.html', GAME, 8500, '#confirm-note'],
  ['S6', 'confirm.html', GAME, 7500, '#confirm-note', 'The referee says: That sculpture does not follow the rules.'],
  ['S7', 'confirm.html', GAME, 7500, '#confirm-note', 'The referee says: That did not arrive properly. Try again.'],
  ['S8', 'board.html', GAME, 6500, '#board-next'],
  ['S9', 'board.html', GAME, 6500, '#unmake', 'Tap again to delete for everyone', "document.getElementById('unmake').hidden = false"],
];

const target = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); } };
const send = (method, params = {}) => new Promise((resolve) => { const k = ++id; waiting.set(k, resolve); ws.send(JSON.stringify({ id: k, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });

const frame = (what, stage) => `(() => {
  const what = ${JSON.stringify(what)};
  let el = null;
  if (typeof what === 'string') el = document.querySelector(what);
  else {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walk.nextNode())) {
      const p = n.parentElement;
      if (n.nodeValue.includes(what.text) && p && p.getClientRects().length && !p.closest('[hidden]')) { el = p; break; }
    }
  }
  if (!el) return null;
  const stage = ${JSON.stringify(stage ?? null)};
  if (stage !== null) el.textContent = stage;
  el.scrollIntoView({ block: 'center' });
  el.style.outline = '3px solid #e0412f';
  el.style.outlineOffset = '4px';
  el.style.borderRadius = '6px';
  const r = el.getBoundingClientRect();
  return [r.left, r.top, r.width, r.height];
})()`;

// ONLY=F6,W6 in front takes just those again.
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
for (const [code, page, [w, h], wait, what, stage, first] of SHOTS) {
  if (only && !only.includes(code)) continue;
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: BASE + page });
  await sleep(wait);
  if (first) await send('Runtime.evaluate', { expression: first });
  const found = (await send('Runtime.evaluate', { expression: frame(what, stage), returnByValue: true })).result?.result?.value;
  if (!found) { console.log(code + ': the line was not found on ' + page); continue; }
  await sleep(350);
  const [, top, , height] = found;
  // The part of the screen around the line: enough to recognise where one is.
  const y0 = Math.max(0, Math.min(top - 190, h - 420));
  const y1 = Math.min(h, Math.max(top + height + 190, y0 + 420));
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: y0, width: w, height: y1 - y0, scale: 1 } });
  fs.writeFileSync(path.join(out, code + '.png'), Buffer.from(shot.result.data, 'base64'));
  console.log(code + ': ' + page);
}
await send('Target.closeTarget', { targetId: target.id });
ws.close();
process.exit(0);
