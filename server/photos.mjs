import { JWT } from 'google-auth-library';

const maxPhotoBytes = 4 * 1024 * 1024;
const driveKey = /^[A-Za-z0-9_-]{10,200}$/;
const googleContent = /^(?:[a-z0-9-]+\.)?googleusercontent\.com$/i;

function photoSource(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  let url;
  try { url = new URL(value.trim()); } catch { return null; }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return null;
  if (url.hostname === 'drive.google.com') {
    const file = /^\/file\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/|$)/.exec(url.pathname);
    const queryLink = ['/open', '/uc', '/thumbnail'].includes(url.pathname);
    const id = file?.[1] || (queryLink ? url.searchParams.get('id') : '');
    const resourceKey = url.searchParams.get('resourcekey');
    if (!driveKey.test(id ?? '') || (resourceKey && !/^[\w-]{1,200}$/.test(resourceKey))) return null;
    return { id, resourceKey };
  }
  if (!/^lh\d+\.googleusercontent\.com$/i.test(url.hostname)) return null;
  url.hash = '';
  return { url: url.href };
}

function rasterType(bytes) {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  if (['GIF87a','GIF89a'].includes(bytes.toString('ascii', 0, 6))) return 'image/gif';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (bytes.toString('ascii', 4, 8) === 'ftyp' && ['avif','avis'].includes(bytes.toString('ascii', 8, 12))) return 'image/avif';
  return null;
}

async function readPhoto(response) {
  const mime = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const readable = response.ok && response.body && Number(response.headers.get('content-length')) <= maxPhotoBytes &&
    (!mime || /^image\/(jpeg|png|webp|gif|avif)$/.test(mime) || mime === 'application/octet-stream');
  if (!readable) {
    await response.body?.cancel().catch(() => {});
    return null;
  }
  const reader = response.body.getReader();
  try {
    let size = 0;
    const chunks = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxPhotoBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const bytes = Buffer.concat(chunks, size);
    const type = rasterType(bytes);
    return type && (!mime || mime === type || mime === 'application/octet-stream') ? { bytes, type } : null;
  } finally { reader.releaseLock(); }
}

export function createPhotoService({ credentials, auth, fetcher = fetch }) {
  const drive = auth ?? new JWT({ email: credentials.client_email, key: credentials.private_key,
    scopes: ['https://www.googleapis.com/auth/drive.readonly'] });
  const pending = new Map();

  async function fetchPhoto(url, headers) {
    const signal = AbortSignal.timeout(8000);
    let response = await fetcher(url, { headers, cache: 'no-store', redirect: 'manual', signal });
    if (response.status >= 300 && response.status < 400) {
      const nextLocation = response.headers.get('location');
      await response.body?.cancel().catch(() => {});
      if (!nextLocation) return null;
      const next = new URL(nextLocation, url);
      if (next.protocol !== 'https:' || next.port || next.username || next.password || !googleContent.test(next.hostname)) return null;
      response = await fetcher(next.href, { cache: 'no-store', redirect: 'error', signal });
    }
    return readPhoto(response);
  }

  async function readDrive(source) {
    const { token } = await drive.getAccessToken();
    if (!token) return null;
    const headers = { Authorization: 'Bearer ' + token };
    if (source.resourceKey) headers['X-Goog-Drive-Resource-Keys'] = source.id + '/' + source.resourceKey;
    const url = 'https://www.googleapis.com/drive/v3/files/' + source.id + '?alt=media&supportsAllDrives=true';
    return fetchPhoto(url, headers);
  }

  async function download(source) {
    if (source.url) return fetchPhoto(source.url);
    const original = await readDrive(source).catch(() => null);
    if (original) return original;
    // Keep the previous Drive preview usable for files that Google already serves without credentials.
    const params = new URLSearchParams({ id: source.id, sz: 'w640' });
    if (source.resourceKey) params.set('resourcekey', source.resourceKey);
    return fetchPhoto('https://drive.google.com/thumbnail?' + params);
  }

  function load(value) {
    const source = photoSource(value);
    if (!source) return Promise.resolve(null);
    const key = JSON.stringify(source);
    if (pending.has(key)) return pending.get(key);
    if (pending.size >= 8) return Promise.resolve(null);
    const request = download(source).catch(() => null).finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  }

  return { load };
}
