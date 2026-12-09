import { configuredApp } from './bootstrap.mjs';

const { app, config } = await configuredApp();
const server = app.listen(config.port, config.host, error => {
  if (error) throw error;
  process.stdout.write(`SIDUPER API ready on http://${config.host}:${config.port}\n`);
});
process.on('SIGINT', () => server.close(() => process.exit(0)));
