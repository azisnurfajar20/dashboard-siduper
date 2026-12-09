import express from 'express';
import frontend from './server/frontend.generated.mjs';
import { configuredApp } from './server/bootstrap.mjs';

const app = express();
app.disable('x-powered-by');
let ready;
app.use(async (req, res, next) => {
  try {
    ready ??= configuredApp({ ...process.env, VERCEL: '1' }, frontend).catch(error => {
      ready = undefined;
      throw error;
    });
    const { app: siduper } = await ready;
    siduper(req, res, next);
  } catch {
    res.status(503).set('Cache-Control', 'no-store').send('Konfigurasi deployment SIDUPER belum siap.');
  }
});

export default app;

