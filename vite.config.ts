import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { devvit } from '@devvit/start/vite';

/**
 * A page's style travels inside its page file. A phone paints nothing of a page until every style
 * file named in its head has arrived, and on a first opening each file takes most of a second to
 * come from Reddit. So:
 * - the feed card stayed blank until two more files were there (E-066);
 * - the game page stayed blank for 0.9 s, although its loading screen needs none of those styles
 *   (seen on the phone, 28 Nov, E-076).
 * This way each page is painted the moment the page itself is there.
 */
function styleInside(): Plugin {
  return {
    name: 'umbra-style-inside',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const text = (source: string | Uint8Array): string => (typeof source === 'string' ? source : Buffer.from(source).toString('utf8'));
      for (const name of ['splash.html', 'game.html']) {
        const page = bundle[name];
        if (!page || page.type !== 'asset') continue;
        let missed = false;
        page.source = text(page.source).replace(/<link rel="stylesheet"[^>]*href="\/([^"]+\.css)"[^>]*>/g, (tag: string, file: string) => {
          const css = bundle[file];
          if (!css || css.type !== 'asset') {
            missed = true;
            return tag;
          }
          return '<style>' + text(css.source).trim() + '</style>';
        });
        if (missed) this.warn(name + ': one style file could not be put inside the page. It still works, a little slower.');
      }
    },
  };
}

/**
 * The feed card is whole the instant its page file arrives (E-074). A first opening, or a weak
 * connection, leaves a second or more between the page and its code; in that time the card showed
 * only its name on an empty page. So the room's shapes and the picture of the five stones (one for
 * the day gallery, one for the night gallery) are put inside the page file at every build.
 * The pictures are the ones made by tools/design/export-card.mjs; nothing is drawn here.
 */
function cardWholeAtOnce(): Plugin {
  type Corner = [number, number];
  const shape = (shapes: readonly (readonly Corner[])[]): string =>
    shapes.map((s) => 'M' + s.map((p) => p[0] + ' ' + p[1]).join('L') + 'Z').join('');
  const part = (name: string, shapes: readonly (readonly Corner[])[]): string => '<path class="' + name + '" d="' + shape(shapes) + '"/>';
  /** The folder of the card's own files (src/client). */
  let folder = process.cwd();
  type Room = { floor: Corner[]; back: Corner[]; side: Corner[]; frontMarks: Corner[][]; sideMarks: Corner[][] };
  /** The picture's size and the room's corners, as export-card.mjs wrote them into cardPicture.ts. */
  const measures = (): { w: number; h: number; room: Room } => {
    const written = fs.readFileSync(path.resolve(folder, 'cardPicture.ts'), 'utf8');
    const w = /CARD_W = (\d+)/.exec(written)?.[1];
    const h = /CARD_H = (\d+)/.exec(written)?.[1];
    const room = /export const CARD_ROOM:[^=]*= (\{.*\});/.exec(written)?.[1];
    if (!w || !h || !room) throw new Error('The feed card: cardPicture.ts does not read as expected. Run tools/design/export-card.mjs again.');
    return { w: Number(w), h: Number(h), room: JSON.parse(room) as Room };
  };
  return {
    name: 'umbra-card-whole-at-once',
    enforce: 'post',
    configResolved(config) {
      folder = config.root;
    },
    generateBundle(_options, bundle) {
      const page = bundle['splash.html'];
      if (!page || page.type !== 'asset') return;
      const text = (source: string | Uint8Array): string => (typeof source === 'string' ? source : Buffer.from(source).toString('utf8'));
      const picture = (name: string): string =>
        'data:image/webp;base64,' + fs.readFileSync(path.resolve(folder, 'card', name)).toString('base64');
      const m = measures();
      // The same parts, in the same order, as drawRoom in splash.ts.
      const room =
        part('floor', [m.room.floor]) +
        part('wall-left', [m.room.side]) +
        part('wall-right', [m.room.back]) +
        part('mark', m.room.sideMarks) +
        part('mark', m.room.frontMarks);
      const stones =
        '<style>#first-look{background-image:url(' +
        picture('day-before.webp') +
        ')}@media (prefers-color-scheme:dark){#first-look{background-image:url(' +
        picture('night-before.webp') +
        ')}}</style>';
      let html = text(page.source);
      const put = (mark: string, what: string): void => {
        if (!html.includes(mark)) this.warn('The feed card: the mark "' + mark + '" is missing in splash.html. The card still works, but starts empty.');
        html = html.replace(mark, () => what);
      };
      put('<svg id="room" xmlns="http://www.w3.org/2000/svg">', '<svg id="room" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + m.w + ' ' + m.h + '">');
      put('<!-- room-inside -->', room);
      put('<!-- first-look-inside -->', stones);
      page.source = html;
    },
  };
}

export default defineConfig({ plugins: [devvit(), styleInside(), cardWholeAtOnce()] });
