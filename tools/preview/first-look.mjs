// What does a page show in its first moments on a FIRST opening, when nothing is on the phone yet?
//
// Opens a preview page in the hidden browser with nothing remembered and every file arriving late
// (as on a phone's first opening: on 27 Nov each small file took about 0.75 s to come from Reddit,
// E-073), takes a picture every moment, and joins them into one row with the time under each.
//
//   node tools/preview/first-look.mjs http://127.0.0.1:5179/card-first.html out.png
//
// SLOW=1 in front: a weak connection (each file 1.5 s late, and a thin line).
// NIGHT=1 in front: the night gallery.
// LATE=40 TIMES=50,80,110,150,200,300 in front: your own lateness and moments, in thousandths of a
// second. (A small lateness shows a normal opening where the code runs a blink after the first
// picture: the plain room must never show there, E-075.)
// (Build, make the preview pages, serve them and start the hidden browser first: see live.mjs.)
//
// The blank time before the page file itself has arrived is Reddit's part on a phone: there Reddit
// shows only the post's loading colour. Everything after it is ours.
import fs from 'node:fs';

const [url, out] = process.argv.slice(2);
const slow = !!process.env.SLOW;
const LATE = Number(process.env.LATE) || (slow ? 1500 : 750); // how late every file arrives, in thousandths of a second
const LINE = slow ? 50 : 200; // how much the line carries, in KB a second
const TIMES = process.env.TIMES ? process.env.TIMES.split(',').map(Number) : slow ? [1400, 1700, 2000, 2600, 3200, 3800, 4400, 5200, 6000, 7000] : [600, 850, 1000, 1300, 1600, 1900, 2200, 2600, 3200, 4000];

const target = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); }
};
const send = (method, params = {}) => new Promise((resolve) => { const k = ++id; waiting.set(k, resolve); ws.send(JSON.stringify({ id: k, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const W = 361, H = 512;
await send('Page.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: true });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: process.env.NIGHT ? 'dark' : 'light' }] });
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Network.clearBrowserCache');
await send('Network.emulateNetworkConditions', { offline: false, latency: LATE, downloadThroughput: LINE * 1024, uploadThroughput: LINE * 1024 });

const began = Date.now();
void send('Page.navigate', { url });
const shots = [];
for (const at of TIMES) {
  const wait = at - (Date.now() - began);
  if (wait > 0) await sleep(wait);
  const taken = Date.now() - began;
  const s = await send('Page.captureScreenshot', { format: 'png' });
  shots.push({ at: taken, data: s.result.data });
}
await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

const label = (ms) => (ms / 1000).toFixed(LATE < 300 ? 2 : 1) + ' s';
const page =
  `<body style="margin:0;background:#fff;font:13px Segoe UI,Arial"><div style="display:flex;gap:6px;padding:6px">` +
  shots.map((s) => `<div><img src="data:image/png;base64,${s.data}" width="${W / 2}" style="display:block;outline:1px solid #ccc"><div style="padding:3px 0">${label(s.at)}</div></div>`).join('') +
  '</div></body>';
await send('Emulation.setDeviceMetricsOverride', { width: shots.length * (W / 2 + 6) + 12, height: H / 2 + 40, deviceScaleFactor: 2, mobile: false });
await send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(page).toString('base64') });
await sleep(1200);
const sheet = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(out, Buffer.from(sheet.result.data, 'base64'));
console.log((slow ? 'weak connection' : 'first opening') + ': every file ' + LATE / 1000 + ' s late; pictures at ' + shots.map((s) => label(s.at)).join(', '));
await send('Target.closeTarget', { targetId: target.id });
ws.close();
process.exit(0);
