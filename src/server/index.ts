import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort } from '@devvit/web/server';
import { api } from './routes/api';
import { cron } from './routes/cron';
import { make } from './routes/make';
import { track } from './routes/track';
import { menu } from './routes/menu';
import { triggers } from './routes/triggers';

const app = new Hono();
const internal = new Hono();

internal.route('/menu', menu);
internal.route('/cron', cron);
internal.route('/triggers', triggers);

// Anything that goes wrong inside a request still answers in the form the page
// expects, so the page can show a message instead of breaking.
app.onError((error, c) => {
  console.error(`Request failed: ${error}`);
  return c.json({ ok: false, message: 'Something went wrong on our side. Try again.' }, 500);
});

app.route('/api', api);
app.route('/api', make);
app.route('/api', track);
app.route('/internal', internal);

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
