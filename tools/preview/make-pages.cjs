// Builds local preview pages from dist/client with made-up server answers.
const fs = require('fs');
const path = require('path');
const dist = process.argv[2];
const out = process.argv[3];
fs.mkdirSync(out, { recursive: true });
for (const name of fs.readdirSync(dist)) {
  if (/\.(js|css)$/.test(name)) fs.copyFileSync(path.join(dist, name), path.join(out, name));
}
const stub = (mode, day) =>
  '<script>window.__mode=' +
  JSON.stringify(mode) +
  ';const kept=[1,4,5,6,8,15,16,17,26];' +
  'window.fetch=async(u)=>{const j=(o)=>({ok:true,json:async()=>o});const s=String(u);' +
  'if(s.includes("/api/today")){' +
  'if(window.__mode==="new")return j({day:0,loggedIn:true,goal:9,result:null,stats:null,players:0,streak:0});' +
  'if(window.__mode==="busy")return j({day:0,loggedIn:true,goal:9,result:null,stats:null,players:14,streak:0});' +
  'return j({day:0,loggedIn:true,goal:9,result:{cubes:11,medal:"silver",goal:9,beatGoal:false,kept:[1,4,5,6,8,15,16,17,26,7,3]},stats:{players:6,beat:60},players:6,streak:3});}' +
  'if(s.includes("/api/gallery"))return j({ok:true,entries:[{name:"pretend_player_417",cubes:9,medal:"gold",kept},{name:"b",cubes:10,medal:"silver",kept}]});' +
  'return j({ok:false});};const g=Storage.prototype.getItem;Storage.prototype.getItem=function(k){return k==="umbra-test-day"?"' +
  day +
  '":g.call(this,k)};</script>';
const game = fs.readFileSync(path.join(dist, 'game.html'), 'utf8');
const splash = fs.readFileSync(path.join(dist, 'splash.html'), 'utf8');
const pages = [];
const add = (name, html, w, h) => {
  fs.writeFileSync(path.join(out, name + '.html'), html);
  pages.push('<iframe src="' + name + '.html" style="width:' + w + 'px;height:' + h + 'px;border:0"></iframe>');
};
add('splash-new', splash.replace('<head>', '<head>' + stub('new', 2)), 360, 510);
add('splash-busy', splash.replace('<head>', '<head>' + stub('busy', 4)), 360, 510);
add('splash-small', splash.replace('<head>', '<head>' + stub('busy', 1)), 393, 320);
add('splash-done', splash.replace('<head>', '<head>' + stub('done', 0)), 360, 510);
add('game-play', game.replace('<head>', '<head>' + stub('new', 1)), 393, 621);
add(
  'game-rivals',
  game
    .replace('<head>', '<head>' + stub('done', 0))
    .replace('</body>', '<script>setTimeout(()=>document.getElementById("result-gallery").click(),1500)</script></body>'),
  393,
  621
);
fs.writeFileSync(
  path.join(out, 'all.html'),
  '<!doctype html><body style="margin:0;background:#000;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start">' +
    pages.join('') +
    '</body>'
);
console.log('preview pages written');
