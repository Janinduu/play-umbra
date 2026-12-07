// Builds local preview pages from dist/client, with made-up server answers, so
// the layout can be looked at on this computer before it reaches a phone.
//
//   node tools/preview/make-pages.cjs dist/client <out folder>
//   node tools/preview/serve.cjs <out folder>          (serves on port 5179, stops by itself after half an hour)
//   then take a picture of http://127.0.0.1:5179/all.html or odd.html with a
//   headless browser (Edge needs --enable-unsafe-swiftshader for the 3D picture).
//   node tools/preview/live.mjs <page address> <picture file>   checks one page in real time.
//
// It cannot test the real server. It only shows what the page does with an answer.
const fs = require('fs');
const path = require('path');
const dist = process.argv[2];
const out = process.argv[3];
fs.mkdirSync(out, { recursive: true });
// Everything the build produced except the pages themselves: scripts, styles, and
// the folders with the typeface and other files.
for (const name of fs.readdirSync(dist)) {
  if (/\.html$/.test(name)) continue;
  fs.cpSync(path.join(dist, name), path.join(out, name), { recursive: true });
}

/** A script that replaces the page's calls to the server with made-up answers. */
function stub(mode, day) {
  const code = `
    window.__mode = ${JSON.stringify(mode)};
    const kept = [1,4,5,6,8,15,16,17,26];
    const mine = window.__ties
      ? { cubes: 9, medal: 'gold', goal: 9, beatGoal: false, kept: [1,4,5,6,8,15,16,17,26] }
      : { cubes: 11, medal: 'bronze', goal: 9, beatGoal: false, kept: [1,4,5,6,8,15,16,17,26,7,3] };
    const realFetch = window.fetch.bind(window);
    window.fetch = async (u, init) => {
      const j = (o) => ({ ok: true, json: async () => o });
      const s = String(u);
      const m = window.__mode;
      // Files (sounds, the game's own files) come from the preview folder as usual; only the server is made up.
      if (!s.includes('/api/')) return realFetch(u, init);
      if (m === 'offline') return new Promise((_, no) => setTimeout(() => no(new Error('offline')), 200));
      if (s.includes('/api/today')) {
        if (m === 'new' || m === 'win' || m === 'silver' || m === 'bronze') return j({ day: 0, loggedIn: true, goal: 9, result: null, stats: null, players: 0, streak: 0, prefs: window.__met ? { met: true } : undefined });
        // "prefs.met" says the player has chipped a cube before. Without it the card explains the game in one line.
        if (m === 'busy') return j({ day: 0, loggedIn: true, goal: 9, result: null, stats: null, players: 14, streak: 0, prefs: { met: true }, fewest: 9, place: null });
        if (m === 'guest') return j({ day: 0, loggedIn: false, goal: 9, result: null, stats: null, players: 3, streak: 0, prefs: { met: true } });
        if (window.__ties) return j({ day: 0, loggedIn: true, goal: 9, result: mine, stats: { players: 11, beat: 64 }, players: 11, streak: 3, place: 1, fewest: null });
        return j({ day: 0, loggedIn: true, goal: 9, result: mine, stats: { players: 6, beat: 60 }, players: 6, streak: 3, place: 5, fewest: null });
      }
      if (s.includes('/api/done')) {
        const sent = JSON.parse(init.body).kept;
        return j({ ok: true, saved: m !== 'guest', result: { cubes: sent.length, medal: m === 'win' ? 'gold' : m === 'silver' || m === 'bronze' ? m : 'none', goal: m === 'win' ? sent.length : m === 'silver' ? sent.length - 1 : m === 'bronze' ? sent.length - 2 : 9, beatGoal: false, kept: sent }, stats: { players: m === 'win' ? 7 : 0, beat: m === 'win' ? 50 : null }, streak: m === 'win' ? 3 : 0 });
      }
      if (s.includes('/api/board')) {
        if (m === 'lost') return new Promise((_, no) => setTimeout(() => no(new Error('offline')), 200));
        // Each pretend player keeps other cubes, so the strip of small pictures shows different sculptures.
        const shapes = [[1,4,5,6,8,15,16,17,26], [0,1,4,7,8,13,16,17,26,22], [1,2,4,5,8,14,15,17,26], [1,4,5,6,8,10,15,16,19,26], [0,3,4,5,8,15,16,17,25,26], [1,4,6,7,8,12,15,17,21,26]];
        // "window.__full": every player kept the whole block. No sculpture can be larger, so this page shows
        // whether a small picture can ever touch its frame or stand behind its place number (E-106).
        const whole = Array.from({ length: 125 }, (_, i) => i);
        // "at" is the row's position in the whole list; "place" is shared by equal cubes (E-130).
        const row = (at, place, name, cubes, medal, me) => ({ at, place, name, cubes, medal, kept: window.__full ? whole : me ? mine.kept : shapes[at % shapes.length], me: !!me });
        // "window.__ties": the user's example of 7 Dec, four perfect cuts, three silvers, three bronzes.
        const rows = m === 'alone' ? [row(1, 1, 'me', 11, 'bronze', true)] : window.__ties ? [
          row(1, 1, 'stone_owl', 9, 'gold'), row(2, 1, 'pretend_player_417', 9, 'gold'), row(3, 1, 'me', 9, 'gold', true),
          row(4, 1, 'chip', 9, 'gold'), row(5, 5, 'dusty', 10, 'silver'), row(6, 5, 'marble_fox', 10, 'silver'),
          row(7, 5, 'a_very_long_reddit_name_indeed_x', 10, 'silver'), row(8, 8, 'pebble', 11, 'bronze'), row(9, 8, 'grit', 11, 'bronze'),
          row(10, 8, 'quarry', 11, 'bronze'), row(11, 11, 'slab', 12, 'none'),
        ] : [
          row(1, 1, 'stone_owl', 9, 'gold'), row(2, 2, 'pretend_player_417', 10, 'silver'), row(3, 3, 'me', 11, 'bronze', true),
          row(4, 3, 'a_very_long_reddit_name_indeed_x', 11, 'bronze'), row(5, 5, 'chip', 12, 'none'), row(6, 6, 'dusty', 13, 'none'),
          row(7, 7, 'marble_fox', 14, 'none'), row(38, 38, 'far_away', 20, 'none'),
        ];
        return j({ ok: true, players: m === 'alone' ? 1 : window.__ties ? 11 : 41, place: m === 'alone' || window.__ties ? 1 : 3, rows,
          // The week in medals. "window.__week" lets a page show another week (a milestone, an empty streak).
          week: (window.__week && window.__week.week) || ['silver', 'gold', 'none', null, null, null, null], weekday: (window.__week && window.__week.weekday) ?? 2, streak: (window.__week && window.__week.streak) ?? 3, newerUrl: m === 'alone' ? null : 'x', bestStreak: 6, gold: 2, perfect: 9,
          more: m === 'alone' ? [] : [
            { label: 'Player puzzle #7', sub: 'by u/stone_owl', url: 'x', played: false },
            { label: 'Player puzzle #5', sub: 'by u/a_very_long_reddit_name_indeed_x', url: 'x', played: true },
          ] });
      }
      if (s.includes('/api/best')) return j({ ok: true, kept });
      if (s.includes('/api/prefs')) return j({ ok: true, prefs: {} });
      return j({ ok: false });
    };
    // Which day's puzzle the page shows: on Reddit the post itself says so. Here we say it in the
    // post's place. (Until 28 Nov 2026 a test-only switch inside the game did this; it is gone.)
    window.devvit = window.devvit || {};
    window.devvit.context = Object.assign({}, window.devvit.context, { postData: { day: ${Number(day)} }, subredditName: 'play_umbra_dev' });
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) {
      // Work from an earlier preview page must not show up in the next one, unless the page is about that.
      if (k === 'umbra-progress' && !window.__keepProgress) return null;
      if (k === 'umbra-prefs' && window.__noPrefs) return null;
      return get.call(this, k);
    };
    if (window.__mode === 'no3d') HTMLCanvasElement.prototype.getContext = function () { return null; };
  `;
  // Sheets slide in and the board's parts rise. A picture taken by a hidden browser can
  // catch them halfway, half see-through. Skipping that shows the finished state.
  // Everything else keeps moving, so a picture still shows if the page is stuck.
  // For a check in real time, with all motion on, use tools/preview/live.mjs.
  const still = '<style>.sheet,.board>*{animation:none!important}</style>';
  return still + '<script>' + code + '</script>';
}

/** A script that plays for us: taps cubes until one chips, then Done, then Finish. */
const PLAY = `<script>
  setTimeout(() => {
    const c = document.getElementById('stage');
    const r = c.getBoundingClientRect();
    const done = document.getElementById('done');
    const tap = (x, y) => {
      for (const type of ['pointerdown', 'pointerup'])
        c.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, bubbles: true }));
    };
    for (let fy = 0.3; fy < 0.8 && done.disabled; fy += 0.04)
      for (let fx = 0.3; fx < 0.7 && done.disabled; fx += 0.04) tap(r.left + r.width * fx, r.top + r.height * fy);
    done.click();
    if (window.__finish !== false) setTimeout(() => document.getElementById('confirm-yes').click(), 300);
  }, 3200);
</script>`;

const game = fs.readFileSync(path.join(dist, 'game.html'), 'utf8');
const splash = fs.readFileSync(path.join(dist, 'splash.html'), 'utf8');
const frames = { all: [], odd: [], cards: [] };
function add(sheet, name, html, w, h) {
  fs.writeFileSync(path.join(out, name + '.html'), html);
  frames[sheet].push(
    '<iframe src="' + name + '.html" style="width:' + w + 'px;height:' + h + 'px;border:0"></iframe>'
  );
}
const head = (html, mode, day) => html.replace('<head>', '<head>' + stub(mode, day));
const tail = (html, extra) => html.replace('</body>', extra + '</body>');

// The feed card in every situation (the sheet "cards.html"). A card only counts as "today's" when the
// clock says so, so each of these pages sets its own clock: noon of the day it shows.
const FIRST_DAY = Date.UTC(2026, 10, 16); // the same as FIRST_DAY_UTC in src/shared/daily.ts
const onDay = (html, day) => html.replace('<head>', '<head><script>Date.now = () => ' + (FIRST_DAY + (day + 0.5) * 86400000) + '</script>');
const keep = (html) => html.replace('<head>', '<head><script>window.__keepProgress=true</script>');
// A player who has never played: nothing remembered on the phone either, so the card explains the game in one line.
add('cards', 'card-first', onDay(head(splash, 'new', 2), 2).replace('<head>', '<head><script>window.__noPrefs=true</script>'), 360, 512);
// The same, for a player who has played before but is today's first.
add('cards', 'card-first-known', onDay(head(splash, 'new', 2), 2).replace('<head>', '<head><script>window.__met=true</script>'), 360, 512);
add('cards', 'card-busy', onDay(head(splash, 'busy', 2), 2), 360, 512);
add('cards', 'card-guest', onDay(head(splash, 'guest', 2), 2), 360, 512);
// "Continue" shows the work left by the page "resume" (open that one first).
add('cards', 'card-continue', keep(onDay(head(splash, 'new', 1), 1)), 360, 512);
add('cards', 'card-done', onDay(head(splash, 'done', 0), 0), 360, 512);
add('cards', 'card-archive', onDay(head(splash, 'busy', 0), 4), 360, 512);
add('cards', 'card-sunday', onDay(head(splash, 'busy', 6), 6), 360, 512);
add('cards', 'card-narrow', onDay(head(splash, 'busy', 3), 3), 288, 512);
add('cards', 'card-wide', onDay(head(splash, 'busy', 4), 4), 880, 512);
// As wide as Reddit shows a card on a computer, before and after playing.
add('cards', 'card-desk', onDay(head(splash, 'busy', 2), 2), 700, 512);
add('cards', 'card-desk-done', onDay(head(splash, 'done', 0), 0), 700, 512);
add('cards', 'card-short', onDay(head(splash, 'done', 5), 5), 360, 290);

// The usual screens.
add('all', 'splash-new', onDay(head(splash, 'new', 2), 2), 360, 510);
add('all', 'splash-done', onDay(head(splash, 'done', 0), 0), 360, 510);
add('all', 'game-play', head(game, 'new', 1), 393, 621);
// The loading cover on its own: the game's own file never runs, so the cover stays and the stones keep falling.
add('all', 'loading', game.replace(/<script type="module"[^>]*><\/script>/, ''), 393, 621);

// The streak block on the day a week is full, and with no streak at all.
add('all', 'board-week7', head(game, 'done', 0).replace('<head>', '<head><script>window.__week={week:["gold","silver","none","bronze","gold","silver","gold"],weekday:6,streak:7}</script>'), 393, 700);
// What the user saw on 28 Nov: one finished day without a medal early in the week, today open, the streak gone.
add('all', 'board-broken', head(game, 'done', 0).replace('<head>', '<head><script>window.__week={week:[null,"none",null,null,null,null,null],weekday:5,streak:0}</script>'), 393, 700);
// Four days in a row and today still open: the path leads on to today's ring.
add('all', 'board-run', head(game, 'done', 0).replace('<head>', '<head><script>window.__week={week:[null,"gold","none","silver","bronze",null,null],weekday:5,streak:4}</script>'), 393, 700);
add('all', 'board-nostreak', head(game, 'done', 0).replace('<head>', '<head><script>window.__week={week:[null,null,null,null,null,null,null],weekday:2,streak:0}</script>'), 393, 700);
const after = (ms, js) => '<script>setTimeout(()=>{' + js + '},' + ms + ')</script>';
// The strip's worst case: whole blocks, 3, 4 and 5 wide (days 0, 1 and 4 of the first week).
for (const day of [0, 1, 4]) add('all', 'board-full-' + day, head(game, 'done', day).replace('<head>', '<head><script>window.__full=true</script>'), 393, 700);
// The same, slid to the strip's far end: a place with two digits (38th).
add('all', 'board-full-end', tail(head(game, 'done', 4).replace('<head>', '<head><script>window.__full=true</script>'), after(4500, 'document.getElementById("board-rows").scrollLeft=9999')), 393, 700);
// The play screen's extras: how to play, the settings, the nudge bar, the finish question.
add('all', 'how', tail(head(game, 'new', 2), after(3200, 'document.getElementById("how-open").click()')), 393, 621);
add('all', 'settings', tail(head(game, 'new', 2), after(3200, 'document.getElementById("settings-open").click()')), 393, 621);
add('all', 'nudge', tail(head(game, 'new', 2), after(3200, 'document.getElementById("nudge").hidden=false')), 393, 621);
add('all', 'confirm', tail(head(game, 'new', 2), '<script>window.__finish=false</script>' + PLAY), 393, 621);

// The start of a puzzle, nothing touched for six seconds: a returning player is asked, a first-time player sees one cube glow.
add('all', 'nudge-start', head(game, 'new', 2).replace('<head>', '<head><script>window.__met=true</script>'), 393, 621);
add('all', 'glow-first', head(game, 'new', 2).replace('<head>', '<head><script>window.__noPrefs=true</script>'), 393, 621);
// The line under the picture in its three moods (the motion itself cannot be seen in a still picture).
const mood = (tone, words) => after(3400, 'const h=document.getElementById("hint");h.textContent=' + JSON.stringify(words) + ';h.classList.add("' + tone + '")');
add('all', 'msg-good', tail(head(game, 'new', 2), mood('good', 'Clean cut.')), 393, 621);
add('all', 'msg-great', tail(head(game, 'new', 2), mood('great', 'A Perfect cut!')), 393, 621);
add('all', 'msg-no', tail(head(game, 'new', 2), mood('no', 'A shadow needs this cube.')), 393, 621);
// Coming back to unfinished work: chip a few cubes, start the page again, and the sculpture must be as it was.
const CHIP_THEN_AGAIN = `<script>
  window.__keepProgress = true;
  setTimeout(() => {
    if (sessionStorage.getItem('again')) return;
    const c = document.getElementById('stage');
    const r = c.getBoundingClientRect();
    const count = document.getElementById('count');
    const first = Number(count.textContent);
    const tap = (x, y) => {
      for (const type of ['pointerdown', 'pointerup'])
        c.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, bubbles: true }));
    };
    for (let fy = 0.3; fy < 0.8; fy += 0.04)
      for (let fx = 0.3; fx < 0.7; fx += 0.04) if (Number(count.textContent) > first - 3) tap(r.left + r.width * fx, r.top + r.height * fy);
    sessionStorage.setItem('again', '1');
    setTimeout(() => location.reload(), 400);
  }, 3600);
</script>`;
add('all', 'resume', head(game, 'new', 1).replace('<head>', '<head>' + CHIP_THEN_AGAIN), 393, 621);
// The feed card of the same puzzle after that: "Continue". (Open the page "resume" first.)
add('all', 'splash-continue', head(splash, 'new', 1).replace('<head>', '<head><script>window.__keepProgress=true</script>'), 360, 510);

// The seven rooms of the week, each on the play screen.
for (let d = 0; d < 7; d++) add('all', 'room-' + d, head(game, 'new', d), 393, 621);

// The second week, where each weekday has its level: a medium Monday, a hard Wednesday,
// a hard Thursday on the big block, and the biggest very hard Saturday (67 cubes).
for (const d of [7, 9, 10, 19]) add('all', 'level-' + d, head(game, 'new', d), 393, 621);

// The board (a finished post opens here), with every row, and with nobody else yet.
add('all', 'board', head(game, 'done', 0), 393, 900);
add('all', 'board-alone', head(game, 'alone', 0), 393, 621);
// Equal cubes share a place (E-130): four perfect cuts all 1st, then 5th and 8th. The second page
// puts the first silver on the stand ("5th"); no "···" may appear in either strip.
const TIES = '<head><script>window.__ties=true</script>';
add('all', 'board-ties', head(game, 'done', 0).replace('<head>', TIES), 393, 700);
add('all', 'board-ties-silver', tail(head(game, 'done', 0).replace('<head>', TIES), after(3600, 'document.querySelectorAll("#board-rows .shot")[4].click()')), 393, 700);
// The feed card of a player who shares 1st place.
add('cards', 'card-done-tied', onDay(head(splash, 'done', 0), 0).replace('<head>', '<head><script>window.__ties=true</script>'), 360, 512);
add('odd', 'odd-board-lost', head(game, 'lost', 0), 393, 621);
// The pop-up: a player's sculpture, and the Perfect cut.
add('all', 'viewer', tail(head(game, 'done', 0), '<script>setTimeout(()=>document.querySelectorAll("#board-rows .shot")[3].click(),3200)</script>'), 393, 621);
add('all', 'viewer-perfect', tail(head(game, 'done', 0), '<script>setTimeout(()=>document.querySelector("#board-perfect").click(),3200)</script>'), 393, 621);

// "Make your own": the result card with its button, the empty drawing screen, and one with a drawing.
const OPEN_MAKER = `<script>
  setTimeout(() => {
    document.getElementById('result-make').click();
    const paint = (gridId, rows) => {
      const grid = document.getElementById(gridId);
      const size = rows.length;
      for (const cell of grid.children) {
        if (rows[size - 1 - Number(cell.dataset.z)][Number(cell.dataset.i)] !== '#') continue;
        const r = cell.getBoundingClientRect();
        const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, buttons: 1 };
        grid.dispatchEvent(new PointerEvent('pointerdown', at));
        grid.dispatchEvent(new PointerEvent('pointerup', at));
      }
    };
    if (window.__draw) {
      paint('grid-front', window.__draw.front);
      paint('grid-side', window.__draw.side);
    }
    // Switch to another size and back: the drawing must still be there.
    if (window.__swap) {
      document.querySelector('#maker-sizes [data-size="5"]').click();
      document.querySelector('#maker-sizes [data-size="4"]').click();
    }
    // Drag the model sideways to turn it.
    if (window.__turn) {
      const m = document.getElementById('maker-room');
      const r = m.getBoundingClientRect();
      const at = (x) => ({ clientX: r.left + x, clientY: r.top + r.height / 2, bubbles: true, buttons: 1 });
      m.dispatchEvent(new PointerEvent('pointerdown', at(60)));
      m.dispatchEvent(new PointerEvent('pointermove', at(60 + window.__turn)));
      m.dispatchEvent(new PointerEvent('pointerup', at(60 + window.__turn)));
    }
  }, 3200);
</script>`;
// The finish moment right after Done (gold), and the card after tapping Continue.
add('all', 'moment-gold', tail(head(game, 'win', 1), PLAY), 393, 621);
// The smaller medals' moments (E-108): two small bursts for silver, one for bronze.
add('all', 'moment-silver', tail(head(game, 'silver', 1), PLAY), 393, 621);
add('all', 'moment-bronze', tail(head(game, 'bronze', 3), PLAY), 393, 621);
add(
  'all',
  'moment-continue',
  tail(
    head(game, 'win', 1),
    PLAY + '<script>setTimeout(()=>document.getElementById("moment-go").click(),5200)</script>'
  ),
  393,
  621
);
add(
  'all',
  'share-sheet',
  tail(head(game, 'done', 0), '<script>setTimeout(()=>document.getElementById("result-share").click(),3200)</script>'),
  393,
  621
);
add('all', 'maker-empty', tail(head(game, 'done', 0), OPEN_MAKER), 393, 621);
add(
  'all',
  'maker-drawn',
  tail(
    head(game, 'done', 0),
    '<script>window.__swap=true;window.__draw={front:[".##.","####","####","#..#"],side:[".##.","####",".##.",".##."]}</script>' +
      OPEN_MAKER
  ),
  393,
  621
);
add(
  'all',
  'maker-problem',
  tail(
    head(game, 'done', 0),
    '<script>window.__draw={front:["####","####","....","...."],side:["....","####","####","####"]}</script>' +
      OPEN_MAKER
  ),
  393,
  621
);

add(
  'all',
  'maker-turned',
  tail(
    head(game, 'done', 0),
    '<script>window.__turn=140;window.__draw={front:[".##.","####","####","#..#"],side:[".##.","####",".##.",".##."]}</script>' +
      OPEN_MAKER
  ),
  393,
  621
);

// The odd situations.
add('odd', 'odd-offline-finish', tail(head(game, 'offline', 1), PLAY), 393, 621);
add('odd', 'odd-guest-confirm', tail(head(game, 'guest', 1), '<script>window.__finish=false</script>' + PLAY), 393, 621);
add('odd', 'odd-guest-result', tail(head(game, 'guest', 1), PLAY), 393, 621);
add(
  'odd',
  'odd-guest-board',
  tail(head(game, 'guest', 1), PLAY + '<script>setTimeout(()=>document.querySelector("#moment-go").click(),5200)</script>'),
  393,
  621
);
add('odd', 'odd-no3d', head(game, 'no3d', 1), 393, 621);
add(
  'odd',
  'odd-slow',
  // The game's own file never arrives: only the cover and its style rules are left.
  game.replace(/<script type="module"[^>]*><\/script>/, '').replace(/15s( forwards cover-late)/, '1s$1'),
  393,
  621
);
add('odd', 'odd-past-card', head(splash, 'new', 0), 360, 510);
add('odd', 'odd-past-game', head(game, 'new', 0), 393, 621);

for (const sheet of Object.keys(frames)) {
  fs.writeFileSync(
    path.join(out, sheet + '.html'),
    '<!doctype html><body style="margin:0;background:#000;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start">' +
      frames[sheet].join('') +
      '</body>'
  );
}
console.log('preview pages written');
