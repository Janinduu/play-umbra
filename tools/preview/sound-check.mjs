// Does the game really make sound, and only when asked?
//
// A hidden browser has no loudspeaker we could listen to. So this counts how often the page
// starts a recording: it must be zero while sound is off, and go up after the speaker button
// was tapped and a cube was chipped. Taps here are real taps (a phone only lets a page make
// sound after one).
//
//   node tools/preview/sound-check.mjs http://127.0.0.1:5179/game-play.html
//
// REMEMBERED=1 in front checks the other way in: the player turned sound on some days ago, opens the
// game again and taps a cube with a finger, without touching the speaker. The very first chip must be
// heard. (A phone does not count a finger going DOWN as a tap that allows sound, only the finger
// lifting. On 27 Nov the game woke its sound on "down" only, and stayed silent: E-072.)
//
// (Build, make the preview pages, serve them and start the hidden browser first: see live.mjs.)
// It cannot tell how the sounds sound. Only a person with the phone in hand can.

const url = process.argv[2];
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
  });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const read = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.result.value;
const tap = async (x, y) => {
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
};
const middleOf = (sel) => read(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);

const remembered = !!process.env.REMEMBERED;
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 393, height: remembered ? 700 : 621, deviceScaleFactor: 1, mobile: remembered });
if (remembered) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `window.__sounds = 0; window.__files = 0;
    try { ${remembered ? `window.localStorage.setItem('umbra-prefs', '{"sound":true}')` : `window.localStorage.removeItem('umbra-prefs')`}; } catch {}
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { window.__sounds++; return start.apply(this, a); };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name.endsWith('.mp3')) window.__files++; }).observe({ type: 'resource', buffered: true });`,
});
await send('Page.navigate', { url });
await pause(4500);

const problems = [];

if (remembered) {
  const count = () => read(`Number(document.getElementById('count').textContent)`);
  const fingerTap = async (x, y) => {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await pause(70);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const pressed = await read(`document.getElementById('sound-toggle').getAttribute('aria-pressed')`);
  const atStart = await read('[window.__sounds, window.__files]');
  console.log('Sound remembered as on: button says on = ' + pressed + ', recordings started ' + atStart[0] + ', sound files fetched before any tap ' + atStart[1]);
  if (pressed !== 'true') problems.push('The game did not open with sound on.');
  if (atStart[0] !== 0) problems.push('A recording was started before any tap.');
  const before = await count();
  await fingerTap(196, 305);
  await pause(1200);
  const first = await read('window.__sounds');
  console.log('First finger tap on a cube: cubes ' + before + ' -> ' + (await count()) + ', recordings started ' + first);
  if ((await count()) !== before - 1) problems.push('The first finger tap did not chip a cube.');
  if (first < 2) problems.push('The first chip was silent (expected the knock and the gravel).');
  await fingerTap(232, 322);
  await pause(1200);
  const second = await read('window.__sounds');
  console.log('Second finger tap: cubes now ' + (await count()) + ', recordings started ' + second);
  // (This tap may land on a cube the rules refuse. Then the 'no' sound plays: one recording, also fine.)
  if (second < first + 1) problems.push('The second tap was silent.');
  for (const p of problems) console.log('PROBLEM: ' + p);
  console.log(problems.length ? 'Sound check (remembered) FAILED.' : 'Sound check (remembered) passed.');
  await send('Target.closeTarget', { targetId: target.id });
  ws.close();
  process.exit(problems.length ? 1 : 0);
}
const chipSomething = async () => {
  // Tap over the block in a small grid until the count of cubes goes down.
  const before = await read(`Number(document.getElementById('count').textContent)`);
  for (let fy = 0.4; fy < 0.7; fy += 0.05)
    for (let fx = 0.35; fx < 0.65; fx += 0.05) {
      await tap(393 * fx, 621 * fy);
      if ((await read(`Number(document.getElementById('count').textContent)`)) < before) return true;
    }
  return false;
};

if (!(await chipSomething())) problems.push('Could not chip a cube at all.');
await pause(600);
const quiet = await read('[window.__sounds, window.__files]');
console.log('Sound off, one cube chipped: recordings started ' + quiet[0] + ', sound files fetched ' + quiet[1]);
if (quiet[0] !== 0) problems.push('A recording was started while sound is off.');
if (quiet[1] !== 0) problems.push('Sound files were fetched before the player asked for sound.');

await tap(...(await middleOf('#sound-toggle')));
await pause(2500);
const pressed = await read(`document.getElementById('sound-toggle').getAttribute('aria-pressed')`);
const afterOn = await read('[window.__sounds, window.__files]');
console.log('Speaker tapped: button says on = ' + pressed + ', recordings started ' + afterOn[0] + ', sound files fetched ' + afterOn[1]);
if (pressed !== 'true') problems.push('The speaker button did not switch on.');
// Turning sound on is silent: a chip heard while nothing was chipped reads as a mistake (E-106).
if (afterOn[0] !== quiet[0]) problems.push('Turning the speaker on made a sound by itself.');
if (afterOn[1] !== 6) problems.push('Expected six sound files, saw ' + afterOn[1] + '.');

if (!(await chipSomething())) problems.push('Could not chip a second cube.');
await pause(600);
const loud = await read('window.__sounds');
console.log('Sound on, one more cube chipped: recordings started ' + loud);
if (loud < afterOn[0] + 2) problems.push('Chipping with sound on did not start the knock and the gravel.');

await tap(...(await middleOf('#sound-toggle')));
await pause(400);
const before = await read('window.__sounds');
await chipSomething();
await pause(600);
const after = await read('window.__sounds');
console.log('Speaker tapped again (off), one more cube chipped: recordings started since then ' + (after - before));
if (after !== before) problems.push('A recording was started after sound was switched off again.');

for (const p of problems) console.log('PROBLEM: ' + p);
console.log(problems.length ? 'Sound check FAILED.' : 'Sound check passed.');
await send('Target.closeTarget', { targetId: target.id });
ws.close();
process.exit(problems.length ? 1 : 0);
