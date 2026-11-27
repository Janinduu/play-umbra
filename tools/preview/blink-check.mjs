// On a normal (not first) opening, can the feed card's plain first look show for a blink?
//
// The card's page comes with a first look inside it: the room in plain colours, a resting button
// (E-074). On a normal opening the card's code runs a few hundredths of a second after the page is
// painted; the first look must not be seen in that gap (on the phone it was, 28 Nov, E-075).
//
// This holds the card's code back for a set time after the page is there, and in every picture the
// browser paints it notes: can the room be seen, and which colour is its wall? It fails if the room
// was ever visible in a colour other than its final one although the code came within the wait.
//
//   node tools/preview/blink-check.mjs http://127.0.0.1:5179/card-first.html [code late by, ms: 60]
//
// (Build, make the preview pages, serve them and start the hidden browser first: see live.mjs.)
const url = process.argv[2];
const late = Number(process.argv[3]) || 60;
const target = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
const send = (method, params = {}) => new Promise((resolve) => { const k = ++id; waiting.set(k, resolve); ws.send(JSON.stringify({ id: k, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); }
  // The card's code is held back, then let through.
  if (d.method === 'Fetch.requestPaused') void sleep(late).then(() => send('Fetch.continueRequest', { requestId: d.params.requestId }));
};
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 361, height: 512, deviceScaleFactor: 1, mobile: true });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: process.env.NIGHT ? 'dark' : 'light' }] });
await send('Fetch.enable', { patterns: [{ urlPattern: '*default.js*' }] });
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `window.__seen = [];
    const look = () => {
      const stage = document.querySelector('.stage');
      const wall = document.querySelector('#room .wall-left');
      if (stage && wall) {
        const now = [Number(getComputedStyle(stage).opacity) > 0.02 ? 'room visible' : 'room hidden', getComputedStyle(wall).fill, document.documentElement.className || '-'].join(' | ');
        const last = window.__seen[window.__seen.length - 1];
        if (!last || last.what !== now) window.__seen.push({ at: Math.round(performance.now()), what: now });
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);`,
});
await send('Page.navigate', { url });
await sleep(2500);
const seen = (await send('Runtime.evaluate', { expression: 'JSON.stringify(window.__seen)', returnByValue: true })).result.result.value;
const steps = JSON.parse(seen);
for (const s of steps) console.log(String(s.at).padStart(5) + ' ms  ' + s.what);
const final = steps[steps.length - 1]?.what.split(' | ')[1];
const blink = steps.filter((s) => s.what.startsWith('room visible') && s.what.split(' | ')[1] !== final);
console.log('The code was held back ' + late + ' ms.');
if (blink.length) console.log('The room was seen in another colour than its final one, from ' + blink[0].at + ' ms.' + (late < 150 ? ' PROBLEM: that is the blink.' : ' (Expected: the code came later than the wait.)'));
else console.log('The room was never seen in another colour than its final one.');
await send('Target.closeTarget', { targetId: target.id });
ws.close();
process.exit(blink.length && late < 150 ? 1 : 0);
