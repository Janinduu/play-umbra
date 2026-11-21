import { defineConfig, type Plugin } from 'vite';
import { devvit } from '@devvit/start/vite';

/**
 * The feed card's style travels inside its page file. Otherwise the card stays blank until two
 * more files have arrived; this way it is painted the moment the page itself is there.
 * (The game page does the same for its loading screen, by hand.)
 */
function cardStyleInside(): Plugin {
  return {
    name: 'umbra-card-style-inside',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = bundle['splash.html'];
      if (!page || page.type !== 'asset') return;
      const text = (source: string | Uint8Array): string => (typeof source === 'string' ? source : Buffer.from(source).toString('utf8'));
      let missed = false;
      page.source = text(page.source).replace(/<link rel="stylesheet"[^>]*href="\/([^"]+\.css)"[^>]*>/g, (tag: string, name: string) => {
        const css = bundle[name];
        if (!css || css.type !== 'asset') {
          missed = true;
          return tag;
        }
        return '<style>' + text(css.source).trim() + '</style>';
      });
      if (missed) this.warn('The feed card: one style file could not be put inside the page. It still works, a little slower.');
    },
  };
}

export default defineConfig({
  plugins: [devvit(), cardStyleInside()],
});
