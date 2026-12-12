import { readFile, readdir, writeFile } from 'node:fs/promises';
import { relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const html = await readFile(new URL('dist/index.html', root), 'utf8');
const directory = fileURLToPath(new URL('dist/assets/', root));
const entries = await readdir(directory, { recursive: true, withFileTypes: true });
const names = entries.filter(entry => entry.isFile()).map(entry =>
  [relative(directory, entry.parentPath), entry.name].filter(Boolean).join(sep).split(sep).join('/')).sort();

// Use literal URLs so Vercel's file tracer includes the built assets in the function.
const files = names.map(name => {
  const urlPath = name.split('/').map(encodeURIComponent).join('/');
  return `  [${JSON.stringify(name)}, new URL(${JSON.stringify('../dist/assets/' + urlPath)}, import.meta.url)],`;
});
await writeFile(new URL('server/frontend.generated.mjs', root), [
  `export default ${JSON.stringify(html)};`,
  'export const cardTemplate = new URL("../dist/id-card/template.png", import.meta.url);',
  'export const assets = new Map([',
  ...files,
  ']);',
  '',
].join('\n'));

