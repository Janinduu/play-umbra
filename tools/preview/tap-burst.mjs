// node tap-burst.mjs <url> <out.png> <x> <y>
// Presses on a cube of the game, takes a picture while the finger is down, lifts it, and takes
// pictures of the chip. Joins them into one row. NIGHT=1 for the night gallery.
import fs from 'node:fs';
const [url, out, x, y] = process.argv.slice(2);
const target = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
const errors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push('EXCEPTION ' + JSON.stringify(d.params.exceptionDetails).slice(0, 400));
};
const send = (method, params = {}) => new Promise((resolve) => { const k = ++id; waiting.set(k, resolve); ws.send(JSON.stringify({ id: k, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 700, deviceScaleFactor: 2, mobile: false });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: process.env.NIGHT ? 'dark' : 'light' }] });
// The page's clock can be held still, so a short motion can be looked at moment by moment.
await send('Page.addScriptToEvaluateOnNewDocument', { source: 'const realNow = performance.now.bind(performance); let held = null; performance.now = () => (held === null ? realNow() : held); window.__hold = (ms) => { held = ms === null ? null : (held === null ? realNow() : held) + ms; };' });
await send('Page.navigate', { url });
await sleep(6000);
const clip = { x: 70, y: 230, width: 260, height: 250, scale: 1 };
const shots = [];
const shoot = async (label) => {
  const s = await send('Page.captureScreenshot', { format: 'png', clip });
  shots.push({ label, data: s.result.data });
};
const count = async () => (await send('Runtime.evaluate', { expression: `document.body.innerText.match(/(\\d+)\\s*\\n?\\s*cubes left/)?.[1]`, returnByValue: true })).result?.result?.value;
const before = await count();
await shoot('before the tap');
const X = Number(x), Y = Number(y);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: X, y: Y, button: 'left', buttons: 1, clickCount: 1 });
await sleep(120);
await shoot('finger down');
const hold = (ms) => send('Runtime.evaluate', { expression: 'window.__hold(' + ms + ')' });
await hold(0);
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: X, y: Y, button: 'left', buttons: 0, clickCount: 1 });
let at = 0;
for (const step of [15, 45, 60, 80, 100, 100]) {
  at += step;
  await hold(step);
  await sleep(350);
  await shoot('lifted +' + at + ' ms');
}
await hold(null);
await sleep(900);
await shoot('at rest');
console.log('cubes left:', before, '->', await count());
const page = `<body style="margin:0;background:#fff;font:14px Segoe UI,Arial"><div style="display:flex;gap:6px;padding:6px;flex-wrap:wrap;width:${(clip.width * 2 + 6) * 0 + 1640}px">` +
  shots.map((s) => `<div><img src="data:image/png;base64,${s.data}" width="${clip.width * 1.2}"><div>${s.label}</div></div>`).join('') + '</div></body>';
await send('Emulation.setDeviceMetricsOverride', { width: 1640, height: 720, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(page).toString('base64') });
await sleep(1200);
const sheet = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(out, Buffer.from(sheet.result.data, 'base64'));
for (const e of errors) console.log(e);
await send('Target.closeTarget', { targetId: target.id });
ws.close();
process.exit(0);
