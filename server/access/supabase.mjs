import { accessError } from './permissions.mjs';

function failure(status) {
  return accessError(status, status === 503 ? 'Layanan Supabase tidak dapat diverifikasi.' : 'Permintaan autentikasi ditolak.', 'SUPABASE_AUTH');
}

export function createSupabase({ supabaseUrl, publishable, adminKey, origin }, fetcher = fetch) {
  async function call(endpoint, { method = 'GET', body, token, admin = false } = {}) {
    if (admin && !adminKey) throw accessError(503, 'SUPABASE_SERVICE_ROLE_KEY diperlukan untuk operasi admin.');
    const key = admin ? adminKey : publishable;
    const headers = { apikey: key };
    if (token) headers.Authorization = 'Bearer ' + token;
    else if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let response;
    try {
      response = await fetcher(supabaseUrl + endpoint, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(10000), redirect: 'error', cache: 'no-store',
      });
    } catch { throw failure(503); }
    const result = response.status === 204 || response.headers.get('content-length') === '0'
      ? null : await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status >= 500 || response.status === 429) throw failure(503);
      if (admin) throw accessError(response.status === 409 || response.status === 422 ? 409 : 503,
        response.status === 409 || response.status === 422 ? 'Akun Supabase tidak dapat disimpan. Periksa email dan kebijakan kata sandi.' : 'Supabase Admin API menolak permintaan.');
      throw failure(401);
    }
    return result;
  }
  const asUser = (path, opts) => call('/auth/v1' + path, opts);
  const asAdmin = (path, opts) => asUser('/admin/users' + path, { ...opts, admin: true });
  const recoveryUrl = origin + '/authentication/reset-password';
  return {
    login: (email, password) => asUser('/token?grant_type=password', { method: 'POST', body: { email, password } }),
    refresh: refreshToken => asUser('/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: refreshToken } }),
    user: token => asUser('/user', { token }),
    logout: token => asUser('/logout?scope=local', { method: 'POST', token }),
    recover: email => asUser('/recover?redirect_to=' + encodeURIComponent(recoveryUrl), { method: 'POST', body: { email } }),
    verifyRecovery: tokenHash => asUser('/verify', { method: 'POST', body: { token_hash: tokenHash, type: 'recovery' } }),
    setPassword: (token, password) => asUser('/user', { method: 'PUT', token, body: { password } }),
    createUser: (email, password) => asAdmin('', { method: 'POST', body: { email, password, email_confirm: true } }),
    updateEmail: (id, email) => asAdmin('/' + encodeURIComponent(id), { method: 'PUT', body: { email, email_confirm: true } }),
    deleteUser: id => asAdmin('/' + encodeURIComponent(id), { method: 'DELETE' }),
    adminAvailable: Boolean(adminKey),
  };
}
