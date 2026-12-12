import express from 'express';
import { fileURLToPath } from 'node:url';
import frontend, { assets, cardTemplate } from './server/frontend.generated.mjs';
import { configuredApp } from './server/bootstrap.mjs';
import { SiduperConfigError } from './server/access/config.mjs';

const app = express();
const startupMessage = 'Konfigurasi deployment SIDUPER belum siap.';
app.disable('x-powered-by');
app.get('/assets{/*name}', (req, res, next) => {
  const asset = assets.get(req.params.name?.join('/'));
  if (!asset) return res.status(404).type('text').send('Aset tidak ditemukan.');
  res.set('X-Content-Type-Options', 'nosniff');
  res.sendFile(fileURLToPath(asset), { maxAge: '1y', immutable: true }, error => {
    if (!error) return;
    if (res.headersSent) return next(error);
    res.status(error.status || 500).type('text').send('Aset tidak dapat dimuat.');
  });
});
app.get('/id-card/template.png', (req, res) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.sendFile(fileURLToPath(cardTemplate), { maxAge: 0 }, error => {
    if (error && !res.headersSent) res.status(404).type('text').send('Template belum dikonfigurasi.');
  });
});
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

