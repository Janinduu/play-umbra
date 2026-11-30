// The words and the turning of pages of "Umbra in three slides". The 3D scenes are explain.src.js.
(function () {
  var E = window.umbraExplain;
  var deck = document.getElementById('deck');
  var slides = deck.children.length;

  // Slide 1: the number of cubes standing, as the block is chipped.
  var count = document.getElementById('count');
  var note = document.getElementById('count-note');
  count.textContent = String(E.info.start);
  E.onCount(function (n, fewest) {
    count.textContent = String(n);
    note.textContent = fewest ? ' · the fewest known' : '';
  });

  // Slide 3: three players, three sculptures. The medal is a star on a ribbon, as in the game.
  var COLORS = { gold: ['#f8cf4a', '#8a5f06'], silver: ['#dfe3e6', '#59636b'], bronze: ['#e9a46c', '#6e3b18'] };
  function medal(kind) {
    var c = COLORS[kind];
    if (!c) return '';
    return '<svg viewBox="0 0 20 24" aria-hidden="true"><path d="M6 0h3l1 6-2 1zM14 0h-3l-1 6 2 1z" fill="' + E.info.accent + '"/><path d="M10 6.5l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4-3.9-3.8 5.4-.8z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1" stroke-linejoin="round"/></svg>';
  }
  // The canvases of slide 3 are already in the page (the scenes looked for them when they started).
  var trio = document.getElementById('trio');
  E.info.shows.forEach(function (p, i) {
    var fig = trio.children[i];
    if (!fig) return;
    fig.querySelector('.who').textContent = p.name;
    fig.querySelector('.what').innerHTML = '<span>' + p.cubes + ' cubes</span>' + medal(p.medal);
  });

  // Turning pages: swipe, the two arrows, or the arrow keys.
  var dots = document.getElementById('dots');
  for (var k = 0; k < slides; k++) dots.appendChild(document.createElement('i'));
  var back = document.getElementById('back');
  var on = document.getElementById('on');
  function at() {
    return Math.round(deck.scrollLeft / deck.clientWidth);
  }
  function mark() {
    var n = at();
    for (var i = 0; i < slides; i++) dots.children[i].className = i === n ? 'now' : '';
    back.disabled = n === 0;
    on.disabled = n === slides - 1;
  }
  function go(step) {
    var n = Math.min(slides - 1, Math.max(0, at() + step));
    deck.scrollTo({ left: n * deck.clientWidth, behavior: 'smooth' });
  }
  back.addEventListener('click', function () { go(-1); });
  on.addEventListener('click', function () { go(1); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight' || e.key === ' ') go(1);
    if (e.key === 'ArrowLeft') go(-1);
  });
  deck.addEventListener('scroll', mark, { passive: true });
  window.addEventListener('resize', mark);
  mark();
})();
