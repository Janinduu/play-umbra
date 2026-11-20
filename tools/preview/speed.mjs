// How fast does the feed card appear? Reddit asks for under one second.
//
// Loads a preview page in the hidden browser as a middling phone would: a slowed-down
// processor and a mobile connection. Prints when the first words were painted, when the
// stones' picture had arrived, and how much was downloaded.
//
// 1. Build, make the preview pages and serve them (see make-pages.cjs).
// 2. Start the hidden browser (see live.mjs).
// 3. node tools/preview/speed.mjs http://127.0.0.1:5179/card-busy.html
//
// It measures this computer's copy, not Reddit's servers: read it as "is the card light
// enough", not as the exact time on a phone.

const url = process.argv[2];
const NETS = {
  'good mobile (4G)': { latency: 60, down: 9_000_000 / 8, up: 3_000_000 / 8 },
  'weak mobile (slow 4G)': { latency: 150, down: 1_600_000 / 8, up: 750_000 / 8 },
};
for (const [name, net] of Object.entries(NETS)) {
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
  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 512, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await send('Network.emulateNetworkConditions', { offline: false, latency: net.latency, downloadThroughput: net.down, uploadThroughput: net.up });
  await send('Page.navigate', { url });
  await new Promise((r) => setTimeout(r, 6000));
  const r = await send('Runtime.evaluate', {
    returnByValue: true,
    expression: `(() => {
      const paint = performance.getEntriesByType('paint').find((p) => p.name === 'first-contentful-paint');
      const files = performance.getEntriesByType('resource').map((e) => ({ name: e.name.split('/').pop(), end: Math.round(e.responseEnd), size: e.transferSize || e.encodedBodySize }));
      const nav = performance.getEntriesByType('navigation')[0];
      return { words: paint ? Math.round(paint.startTime) : null, page: Math.round(nav.responseEnd), files };
    })()`,
  });
  const v = r.result.result.value;
  const of = (part) => v.files.find((f) => f.name.includes(part));
  const total = v.files.reduce((n, f) => n + (f.size || 0), 0);
  console.log(name + ':');
  console.log('  first words on screen after ' + v.words + ' ms');
  console.log('  the stones (picture at rest) arrived after ' + (of('after')?.end ?? '?') + ' ms');
  console.log('  the chip (its moments) arrived after ' + (of('chip')?.end ?? '?') + ' ms');
  console.log('  ' + v.files.length + ' files, about ' + Math.round(total / 1024) + ' KB (without the game files fetched ahead for "Play": the preview answers those itself)');
  await send('Target.closeTarget', { targetId: target.id });
  ws.close();
}
process.exit(0);
