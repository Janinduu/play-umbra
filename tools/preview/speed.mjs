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
// NIGHT=1 in front measures the night gallery; FILES=1 also lists every file with its times.
//
// It measures this computer's copy, not Reddit's servers: read it as "is the card light
// enough", not as the exact time on a phone.

const url = process.argv[2];
const NETS = {
  'good mobile (4G)': { latency: 60, down: 9_000_000 / 8, up: 3_000_000 / 8 },
  'weak mobile (slow 4G)': { latency: 150, down: 1_600_000 / 8, up: 750_000 / 8 },
};
const median = (list) => [...list].sort((x, y) => x - y)[Math.floor(list.length / 2)];
for (const [name, net] of Object.entries(NETS)) {
  const runs = [];
  // Three tries each; the middle one is printed, because single tries wobble.
  for (let n = 0; n < 3; n++) {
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
        const k = ++id;
        waiting.set(k, resolve);
        ws.send(JSON.stringify({ id: k, method, params }));
      });
    await send('Page.enable');
    await send('Network.enable');
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 512, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: process.env.NIGHT ? 'dark' : 'light' }] });
    await send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await send('Network.emulateNetworkConditions', { offline: false, latency: net.latency, downloadThroughput: net.down, uploadThroughput: net.up });
    await send('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, 6000));
    const r = await send('Runtime.evaluate', {
      returnByValue: true,
      expression: `(() => {
        const paints = performance.getEntriesByType('paint');
        const of = (n) => { const p = paints.find((x) => x.name === n); return p ? Math.round(p.startTime) : null; };
        const files = performance.getEntriesByType('resource').map((e) => ({ name: e.name.split('/').pop().split('?')[0], from: Math.round(e.startTime), end: Math.round(e.responseEnd), size: e.transferSize || e.encodedBodySize }));
        const nav = performance.getEntriesByType('navigation')[0];
        return { paint: of('first-paint'), words: of('first-contentful-paint'), page: Math.round(nav.responseEnd), files };
      })()`,
    });
    runs.push(r.result.result.value);
    await send('Target.closeTarget', { targetId: target.id });
    ws.close();
  }
  const end = (v, part) => v.files.find((f) => f.name.includes(part))?.end ?? null;
  const mid = (pick) => {
    const all = runs.map(pick);
    return all.some((x) => x === null) ? 'not fetched' : median(all) + ' ms';
  };
  const v = runs[0];
  const total = v.files.reduce((k, f) => k + (f.size || 0), 0);
  console.log(name + ':');
  console.log('  the page file was here after ' + mid((x) => x.page));
  console.log('  first words on screen after ' + mid((x) => x.words));
  // Since E-074 the five stones travel inside the page file itself: then there is no file to wait for.
  const five = mid((x) => end(x, 'before'));
  console.log(five === 'not fetched' ? '  the five stones (the picture a new player sees) came inside the page file' : '  the five stones (the picture a new player sees) arrived after ' + five);
  console.log('  the four stones at rest arrived after ' + mid((x) => end(x, 'after')));
  console.log('  the chip (its moments) arrived after ' + mid((x) => end(x, 'chip')));
  console.log('  ' + v.files.length + ' files, about ' + Math.round(total / 1024) + ' KB');
  if (process.env.FILES) for (const f of v.files) console.log('    ' + String(f.from).padStart(5) + ' to ' + String(f.end).padStart(5) + ' ms  ' + String(Math.round((f.size || 0) / 1024)).padStart(4) + ' KB  ' + f.name);
}
process.exit(0);
