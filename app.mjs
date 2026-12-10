import express from 'express';
import frontend from './server/frontend.generated.mjs';
import { configuredApp } from './server/bootstrap.mjs';
import { SiduperConfigError } from './server/access/config.mjs';

const app = express();
const startupMessage = 'Konfigurasi deployment SIDUPER belum siap.';
app.disable('x-powered-by');
let ready;
app.use(async (req, res, next) => {
  try {
    ready ??= configuredApp({ ...process.env, VERCEL: '1' }, frontend).catch(error => {
      ready = undefined;
      console.error('[SIDUPER startup]', error instanceof SiduperConfigError ? error.message : 'Backend gagal dimulai.');
      throw error;
    });
    const { app: siduper } = await ready;
    siduper(req, res, next);
  } catch {
    res.status(503).set('Cache-Control', 'no-store');
    if (req.path.startsWith('/api/')) return res.json({ error: startupMessage });
    res.send(startupMessage);
  }
});

export default app;

