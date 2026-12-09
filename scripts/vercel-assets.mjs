import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
await mkdir(new URL('public/assets/', root), { recursive: true });
await cp(fileURLToPath(new URL('dist/assets/', root)), fileURLToPath(new URL('public/assets/', root)), { recursive: true });
const html = await readFile(new URL('dist/index.html', root), 'utf8');
await writeFile(new URL('server/frontend.generated.mjs', root), 'export default ' + JSON.stringify(html) + ';\n');

