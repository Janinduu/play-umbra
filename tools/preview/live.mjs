// Checks one preview page in a real hidden browser, in real time, with all motion on.
// It answers the question a still picture cannot: did the loading cover really go
// away, and does the page still respond? (On 18 Nov a style rule kept the cover on
// top of a finished game. The page "worked", but nobody could see it. See E-044.)
//
// 1. Build the pages and serve them (see make-pages.cjs).
// 2. Start a hidden browser that can be steered:
//      msedge --headless=new --disable-gpu --enable-unsafe-swiftshader
//             --remote-debugging-port=9333 --user-data-dir=<an empty folder> about:blank
// 3. node tools/preview/live.mjs http://127.0.0.1:5179/board.html out.png [wait in ms]
//
// It prints the state of the page, saves a picture, and ends with code 1 if the
// cover is still visible, if something unknown lies over the whole screen, or if
// the page does not answer.
import fs from 'node:fs';

const [url, out, waitArg] = process.argv.slice(2);
const wait = Number(waitArg) || 7000;

const target = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
const problems = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) {
    waiting.get(d.id)(d);
    waiting.delete(d.id);
  }
  if (d.method === 'Runtime.exceptionThrown') {
    problems.push('The page threw an error: ' + JSON.stringify(d.params.exceptionDetails).slice(0, 500));
  }
};
const send = (method, params = {}, timeout = 8000) =>
  new Promise((resolve) => {
    const n = ++id;
    waiting.set(n, resolve);
    ws.send(JSON.stringify({ id: n, method, params }));
    setTimeout(() => {
      if (waiting.has(n)) {
        waiting.delete(n);
        resolve({ timeout: true });
      }
    }, timeout);
  });

await send('Page.enable');
await send('Runtime.enable');
// A phone-sized page.
await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 760, deviceScaleFactor: 1, mobile: true });
// NIGHT=1 in front of the command checks the page as a dark Reddit shows it.
// Without it the page is checked as a light Reddit shows it. Always say which:
// a computer that is itself set to dark makes the hidden browser ask for the
// dark look, and on 19 Nov that turned every "day" check into a night check.
const scheme = process.env.NIGHT ? 'dark' : 'light';
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
await send('Page.navigate', { url });
await new Promise((r) => setTimeout(r, wait));

const state = await send('Runtime.evaluate', {
  expression: `JSON.stringify({
    coverOpacity: getComputedStyle(document.getElementById('cover')).opacity,
    page: document.body.className,
    gallery: document.documentElement.dataset.gallery ?? '',
    place: document.getElementById('board-place')?.textContent ?? '',
    rows: document.querySelectorAll('#board-rows .row').length,
    // Anything that lies over the whole screen and is not one of the layers we know.
    // (On 19 Nov a small label got a style meant for a dimming layer and greyed out the board.)
    strays: [...document.querySelectorAll('body *')].filter((el) => {
      const s = getComputedStyle(el);
      if (s.position !== 'fixed' || s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      if (r.width < innerWidth * 0.9 || r.height < innerHeight * 0.9) return false;
      return !['stage', 'board', 'maker', 'dim', 'shade', 'confetti', 'veil', 'cover'].includes(el.id);
    }).map((el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + el.className),
  })`,
  returnByValue: true,
});
if (state.timeout) {
  problems.push('The page does not answer: it is frozen.');
} else {
  const s = JSON.parse(state.result.result.value);
  console.log(s);
  if (s.coverOpacity !== '0') problems.push('The loading cover is still visible (opacity ' + s.coverOpacity + ').');
  const asked = process.env.NIGHT ? 'night' : 'day';
  if (s.gallery !== asked) problems.push('Asked for the ' + asked + ' gallery, but the page shows "' + s.gallery + '".');
  if (s.strays.length > 0) problems.push('Something lies over the whole screen that should not: ' + s.strays.join(', '));
}
const shot = await send('Page.captureScreenshot', { format: 'png' }, 10000);
if (out && shot.result) fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
await send('Target.closeTarget', { targetId: target.id }, 2000);
ws.close();
for (const p of problems) console.log('PROBLEM: ' + p);
console.log(problems.length === 0 ? 'OK' : 'NOT OK');
process.exit(problems.length === 0 ? 0 : 1);
