import { Hono } from 'hono';
import type { PingResponse } from '../../shared/api';

export const api = new Hono();

// Step 1 placeholder so the client/server link can be checked.
api.get('/ping', (c) => c.json<PingResponse>({ ok: true }));
