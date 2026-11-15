import { requestExpandedMode } from '@devvit/web/client';

const startButton = document.getElementById('start-button') as HTMLButtonElement;

startButton.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});

// While the player looks at this card, quietly fetch the game's files, so the
// game opens faster when they tap Play. If this fails, nothing is lost.
function warmUp(): void {
  for (const file of ['/game.html', '/game.js', '/game.css']) {
    fetch(file).catch(() => undefined);
  }
}
if (document.readyState === 'complete') warmUp();
else window.addEventListener('load', warmUp);
