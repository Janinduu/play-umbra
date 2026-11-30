// Makes "Umbra in three slides": ONE page file that can be sent to anyone and opened on a phone or
// a computer, with nothing else beside it. Inside: the marble photo, the typeface, and the moving
// 3D scenes of tools/design/explain.src.js.
//
//   node tools/design/make-explainer.cjs          (run in play-umbra/)
//
// It writes ../UMBRA_IN_3_SLIDES.html. The file is about 1.5 MB.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const app = path.resolve(__dirname, '..', '..');
const root = path.resolve(app, '..');
const temp = path.join(app, 'node_modules', '.cache', 'explain.js');
execSync('npx rolldown tools/design/explain.src.js -f iife -o "' + temp + '"', { cwd: app, stdio: 'ignore' });
const scenes = fs.readFileSync(temp, 'utf8').split('</script').join('<\\/script');
const marble = fs.readFileSync(path.join(root, 'design', 'tex', 'marble021_512.js'), 'utf8');
const font = fs.readFileSync(path.join(app, 'src', 'client', 'fonts', 'figtree.woff2')).toString('base64');

const page = [
  '<!doctype html>',
  '<html lang="en">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  '<title>Umbra in three slides</title>',
  '<style>',
  "@font-face { font-family: 'Figtree'; src: url(data:font/woff2;base64," + font + ") format('woff2'); font-weight: 300 900; }",
  fs.readFileSync(path.join(__dirname, 'explain.css'), 'utf8'),
  '</style>',
  '</head>',
  '<body>',
  fs.readFileSync(path.join(__dirname, 'explain.body.html'), 'utf8'),
  '<script>' + marble + '</script>',
  '<script>' + scenes + '</script>',
  '<script>' + fs.readFileSync(path.join(__dirname, 'explain.page.js'), 'utf8') + '</script>',
  '</body>',
  '</html>',
  '',
].join('\n');
const out = path.join(root, 'UMBRA_IN_3_SLIDES.html');
fs.writeFileSync(out, page);
console.log('written:', out, Math.round(page.length / 1024) + ' KB');
