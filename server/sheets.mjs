import { JWT } from 'google-auth-library';

export const TAB_DEFINITIONS = Object.freeze({
  'Data Siswa': { required: ['No', 'Nama Siswa'] },
  'Data Siswa Duper': { required: ['No', 'Nama Siswa', 'No. Induk'] },
  'Data Proses Placement': { required: ['No', 'Nama Siswa'] },
  'Data Proses OJT': { required: ['No', 'Nama Siswa'] },
  'Data Proses Dokumen': { required: ['No', 'Nama Siswa'] },
});

const PROCESS_TABS = new Set(['Data Proses Placement', 'Data Proses OJT', 'Data Proses Dokumen']);
const BASE = 'https://sheets.googleapis.com/v4/spreadsheets/';
const trimHeader = value => String(value ?? '').trim();
const cellText = value => value === null || value === undefined ? '' : String(value);
const keyText = value => cellText(value).trim();
const columnName = oneBased => {
  let n = oneBased, out = '';
  while (n) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
};

function appError(status, code) {
  const error = new Error(code);
  error.status = status;
  error.code = code;
  return error;
}

function recordsFrom(raw, headers) {
  return raw.slice(1).flatMap((row, index) => {
    const record = Object.fromEntries(headers.map((header, column) => [header, cellText(row[column])]));
    const hasContentOutsideSerial = headers.some(header => header !== 'No' && keyText(record[header]) !== '');
    return hasContentOutsideSerial ? [{ rowNumber: index + 2, ...record }] : [];
  });
}

function uniqueKeys(records, field) {
  if (!records.length) return false;
  const keys = records.map(record => keyText(record[field])).filter(Boolean);
  return keys.length > 0 && keys.length === new Set(keys).size;
}

function relationshipField(master, process) {
  for (const field of ['No. Induk', 'No']) {
    if (!master.headers.includes(field) || !process.headers.includes(field)) continue;
    if (uniqueKeys(master.records, field) && (!process.records.length || uniqueKeys(process.records, field))) return field;
  }
  return '';
}

function nextSerial(raw, headers) {
  const noIndex = headers.indexOf('No');
  const used = new Set(raw.slice(1).map(row => keyText(row[noIndex])).filter(Boolean));
  const numbers = [...used].filter(value => /^\d+$/.test(value)).map(Number);
  let candidate = Math.max(0, ...numbers) + 1;
  while (used.has(String(candidate))) candidate++;
  return String(candidate);
}

function findWritableRow(raw, headers) {
  const noIndex = headers.indexOf('No');
  for (let index = 1; index < raw.length; index++) {
    const row = raw[index] || [];
    if (headers.every((header, column) => column === noIndex || keyText(row[column]) === '')) return index + 1;
  }
  return raw.length + 1;
}

export function createSheetsService({ spreadsheetId, credentialFile, credentials, auth, now = () => new Date() }) {
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(spreadsheetId || '')) throw new Error('Spreadsheet ID tidak valid.');
  if (!auth && !credentials && !credentialFile) throw new Error('Credential Google Sheets belum dikonfigurasi.');

  const base = BASE + spreadsheetId;
  let clientPromise, cache = null, lastAttemptAt = null, lastSuccessAt = null, lastError = '';

  async function client() {
    clientPromise ||= (async () => {
      if (auth) return auth;
      const serviceCredentials = credentials || JSON.parse(await (await import('node:fs/promises')).readFile(credentialFile, 'utf8'));
      if (!serviceCredentials.client_email || !serviceCredentials.private_key) throw new Error('Credential Google Sheets tidak valid.');
      return new JWT({ email: serviceCredentials.client_email, key: serviceCredentials.private_key, scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
    })();
    return clientPromise;
  }

  function rangeFor(tab) {
    return `'${tab.replaceAll("'", "''")}'!A:ZZ`;
  }

  function validateHeaders(tab, headers) {
    if (!TAB_DEFINITIONS[tab].required.every(header => headers.includes(header))) throw appError(503, 'INVALID_SHEET_SCHEMA');
    const namedHeaders = headers.filter(Boolean);
    if (namedHeaders.length !== new Set(namedHeaders).size) throw appError(503, 'INVALID_SHEET_SCHEMA');
  }

  async function readRaw(tab) {
    if (!TAB_DEFINITIONS[tab]) throw appError(404, 'TAB_NOT_FOUND');
    const api = await client();
    const url = base + '/values/' + encodeURIComponent(rangeFor(tab));
    const response = await api.request({ url: url + '?valueRenderOption=FORMATTED_VALUE', method: 'GET', retry: false, timeout: 15000 });
    const raw = response.data?.values || [];
    const headers = (raw[0] || []).map(trimHeader);
    validateHeaders(tab, headers);
    return { api, raw, headers, records: recordsFrom(raw, headers) };
  }

  async function loadRaw() {
    const api = await client();
    const names = Object.keys(TAB_DEFINITIONS);
    const valuesUrl = new URL(base + '/values:batchGet');
    for (const name of names) valuesUrl.searchParams.append('ranges', rangeFor(name));
    valuesUrl.searchParams.set('majorDimension', 'ROWS');
    valuesUrl.searchParams.set('valueRenderOption', 'FORMATTED_VALUE');
    const metadataUrl = new URL(base);
    metadataUrl.searchParams.set('fields', 'properties(title),sheets(properties(title))');

    const [valuesResponse, metadataResponse] = await Promise.all([
      api.request({ url: valuesUrl.href, method: 'GET', retry: false, timeout: 15000 }),
      api.request({ url: metadataUrl.href, method: 'GET', retry: false, timeout: 15000 }).catch(() => ({ data: {} })),
    ]);

    const ranges = valuesResponse.data?.valueRanges;
    if (!Array.isArray(ranges) || ranges.length !== names.length) throw new Error('INVALID_SHEETS_RESPONSE');
    const sheets = {};
    for (let index = 0; index < names.length; index++) {
      const raw = ranges[index]?.values || [];
      const headers = (raw[0] || []).map(trimHeader);
      validateHeaders(names[index], headers);
      sheets[names[index]] = { headers, records: recordsFrom(raw, headers) };
    }

    const master = sheets['Data Siswa Duper'];
    for (const tab of PROCESS_TABS) {
      const process = sheets[tab];
      const field = relationshipField(master, process);
      const groups = new Map();
      if (field) {
        for (const student of master.records) {
          const key = keyText(student[field]);
          if (!key) continue;
          const matches = groups.get(key) || [];
          matches.push(student);
          groups.set(key, matches);
        }
      }
      process.relationField = field || undefined;
      process.records = process.records.map(record => {
        const key = field ? keyText(record[field]) : '';
        const matches = groups.get(key) || [];
        return { ...record, _linked: matches.length === 1 };
      });
    }

    return {
      sheets,
      spreadsheetTitle: metadataResponse.data?.properties?.title || '',
      fetchedAt: now().toISOString(),
      spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/' + spreadsheetId + '/edit',
    };
  }

  async function sync({ force = false } = {}) {
    const current = now().getTime();
    lastAttemptAt = now().toISOString();
    if (!force && cache && current - Date.parse(cache.fetchedAt) < 300000) return { ...cache, status: status() };
    try {
      cache = await loadRaw();
      lastSuccessAt = cache.fetchedAt;
      lastError = '';
    } catch {
      lastError = 'Google Sheets tidak dapat dibaca. Periksa konfigurasi dan struktur tab.';
      if (!cache) throw new Error(lastError);
    }
    return { ...cache, status: status() };
  }

  async function findUniqueStudent(field, key) {
    const master = await readRaw('Data Siswa Duper');
    const matches = master.records.filter(record => keyText(record[field]) === key);
    if (matches.length !== 1) throw appError(matches.length ? 409 : 400, matches.length ? 'DUPLICATE_STUDENT_ID' : 'STUDENT_ID_NOT_FOUND');
    return matches[0];
  }

  async function readProfilePhoto(expected, headerCount) {
    const tab = 'Data Siswa Duper';
    const row = expected.rowNumber;
    if (!Number.isSafeInteger(row) || row < 2 || !Number.isInteger(headerCount) || headerCount < 1 || headerCount > 702) return '';

    const lastColumn = columnName(headerCount);
    const url = new URL(base);
    url.searchParams.append('ranges', "'" + tab + "'!A1:" + lastColumn + '1');
    url.searchParams.append('ranges', "'" + tab + "'!A" + row + ':' + lastColumn + row);
    url.searchParams.set('fields', 'sheets(data(startRow,rowData(values(formattedValue,hyperlink))))');
    const api = await client();
    const { data } = await api.request({ url: url.href, method: 'GET', retry: false, timeout: 8000 });
    const [header, record] = [0, row - 1].map(index => data?.sheets?.[0]?.data?.find(grid => (grid.startRow ?? 0) === index)?.rowData?.[0]?.values ?? []);
    const headers = header.map(cell => trimHeader(cell.formattedValue));
    validateHeaders(tab, headers);
    const matches = ['No', 'No. Induk', 'Nama Siswa'].every(key =>
      keyText(record[headers.indexOf(key)]?.formattedValue) === keyText(expected[key]));
    if (!matches) return '';
    const cell = record[headers.indexOf('Foto')];
    return cell?.hyperlink || cell?.formattedValue || '';
  }

  function normalizeInput(headers, data, currentRow = [], { allowNo = false } = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw appError(400, 'INVALID_BODY');
    const allowed = new Set(headers);
    if (Object.keys(data).some(key => !allowed.has(key) || (key === 'No' && !allowNo))) throw appError(400, 'UNKNOWN_FIELD');
    return headers.map((header, index) => {
      const value = Object.hasOwn(data, header) ? data[header] : currentRow[index];
      if (value === null || value === undefined) return '';
      if (typeof value !== 'string' && typeof value !== 'number') throw appError(400, 'INVALID_FIELD');
      const text = String(value);
      if (text.length > 5000) throw appError(400, 'FIELD_TOO_LONG');
      return text;
    });
  }

  async function writeFields(api, tab, rowNumber, headers, values, fields = headers) {
    const indexes = [...new Set(fields.map(field => headers.indexOf(field)).filter(index => index >= 0))].sort((a, b) => a - b);
    const groups = [];
    for (const index of indexes) {
      const last = groups.at(-1);
      if (last && index === last.at(-1) + 1) last.push(index);
      else groups.push([index]);
    }
    for (const group of groups) {
      const start = group[0], end = group.at(-1);
      const range = `'${tab.replaceAll("'", "''")}'!${columnName(start + 1)}${rowNumber}:${columnName(end + 1)}${rowNumber}`;
      await api.request({
        url: base + '/values/' + encodeURIComponent(range) + '?valueInputOption=RAW',
        method: 'PUT', data: { values: [group.map(index => values[index])] }, retry: false, timeout: 15000,
      });
    }
  }

  async function createRecord(tab, input) {
    const { api, raw, headers, records } = await readRaw(tab);
    const data = { ...input };
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw appError(400, 'INVALID_BODY');

    if (PROCESS_TABS.has(tab)) {
      const master = await readRaw('Data Siswa Duper');
      const provisional = { headers, records };
      const field = relationshipField(master, provisional);
      if (!field) throw appError(503, 'STUDENT_LINK_NOT_AVAILABLE');
      if (Object.hasOwn(data, 'No') && field !== 'No') throw appError(400, 'UNKNOWN_FIELD');
      if (Object.keys(data).some(key => !headers.includes(key))) throw appError(400, 'UNKNOWN_FIELD');
      const key = keyText(data[field]);
      if (!key) throw appError(400, 'STUDENT_ID_AND_NAME_REQUIRED');
      const student = await findUniqueStudent(field, key);
      if (records.some(record => keyText(record[field]) === key)) throw appError(409, 'DUPLICATE_PROCESS_RECORD');
      data['Nama Siswa'] = cellText(student['Nama Siswa']);
      if (field === 'No') {
        data.No = key;
      } else {
        data.No = nextSerial(raw, headers);
      }
    } else {
      if (Object.keys(data).some(key => key === 'No' || !headers.includes(key))) throw appError(400, 'UNKNOWN_FIELD');
      const name = cellText(data['Nama Siswa']);
      if (!keyText(name)) throw appError(400, 'STUDENT_ID_AND_NAME_REQUIRED');
      if (name.length > 250) throw appError(400, 'FIELD_TOO_LONG');
      if (tab === 'Data Siswa Duper') {
        const id = keyText(data['No. Induk']);
        if (!id || ['-', '—', 'N/A'].includes(id.toUpperCase())) throw appError(400, 'STUDENT_ID_AND_NAME_REQUIRED');
        if (id.length > 120) throw appError(400, 'FIELD_TOO_LONG');
        if (records.some(record => keyText(record['No. Induk']) === id)) throw appError(409, 'DUPLICATE_STUDENT_ID');
      }
      data.No = nextSerial(raw, headers);
    }

    const rowNumber = findWritableRow(raw, headers);
    const values = normalizeInput(headers, data, [], { allowNo: true });
    await writeFields(api, tab, rowNumber, headers, values);
    return { ok: true, rowNumber };
  }

  async function updateRecord(tab, rowNumber, input) {
    if (!Number.isInteger(rowNumber) || rowNumber < 2) throw appError(400, 'INVALID_ROW');
    const { api, raw, headers } = await readRaw(tab);
    const current = raw[rowNumber - 1];
    if (!current) throw appError(404, 'ROW_NOT_FOUND');
    const data = { ...input };
    const nameIndex = headers.indexOf('Nama Siswa');
    if (!keyText(current[nameIndex])) throw appError(404, 'ROW_NOT_FOUND');

    if (Object.hasOwn(data, 'No') && keyText(data.No) !== keyText(current[headers.indexOf('No')])) throw appError(400, 'STUDENT_ID_IMMUTABLE');
    if (PROCESS_TABS.has(tab)) {
      const master = await readRaw('Data Siswa Duper');
      const processRecords = recordsFrom(raw, headers);
      const field = relationshipField(master, { headers, records: processRecords });
      if (!field) throw appError(503, 'STUDENT_LINK_NOT_AVAILABLE');
      const key = keyText(current[headers.indexOf(field)]);
      if (!key) throw appError(404, 'ROW_NOT_FOUND');
      const student = await findUniqueStudent(field, key);
      if (Object.hasOwn(data, field) && keyText(data[field]) !== key) throw appError(400, 'STUDENT_ID_IMMUTABLE');
      data[field] = key;
      data['Nama Siswa'] = cellText(student['Nama Siswa']);
    } else if (tab === 'Data Siswa Duper') {
      const idIndex = headers.indexOf('No. Induk');
      const oldId = keyText(current[idIndex]);
      if (Object.hasOwn(data, 'No. Induk') && keyText(data['No. Induk']) !== oldId) throw appError(400, 'STUDENT_ID_IMMUTABLE');
      data['No. Induk'] = oldId;
    }

    data.No = cellText(current[headers.indexOf('No')]);
    data['Nama Siswa'] = cellText(data['Nama Siswa'] ?? current[nameIndex]);
    if (!keyText(data['Nama Siswa'])) throw appError(400, 'STUDENT_ID_AND_NAME_REQUIRED');
    const values = normalizeInput(headers, data, current, { allowNo: true });
    const changedFields = headers.filter((header, index) => String(values[index] ?? '') !== String(current[index] ?? ''));
    await writeFields(api, tab, rowNumber, headers, values, changedFields);
    return { ok: true, rowNumber };
  }

  async function deleteRecord(tab, rowNumber) {
    if (!TAB_DEFINITIONS[tab]) throw appError(404, 'TAB_NOT_FOUND');
    if (!Number.isInteger(rowNumber) || rowNumber < 2) throw appError(400, 'INVALID_ROW');
    const { api, raw, headers } = await readRaw(tab);
    const current = raw[rowNumber - 1];
    const nameIndex = headers.indexOf('Nama Siswa');
    if (!current || !keyText(current[nameIndex])) throw appError(404, 'ROW_NOT_FOUND');

    if (tab === 'Data Siswa Duper') {
      const master = await readRaw(tab);
      const profile = recordsFrom([raw[0], current], headers)[0];
      const checks = await Promise.all([...PROCESS_TABS].map(async processTab => {
        const process = await readRaw(processTab);
        const field = relationshipField(master, process);
        if (!field) return process.records.length > 0;
        const key = keyText(profile?.[field]);
        return key ? process.records.some(record => keyText(record[field]) === key) : false;
      }));
      if (checks.some(Boolean)) throw appError(409, 'STUDENT_HAS_LINKED_RECORDS');
    }

    let preserveSerial = !PROCESS_TABS.has(tab);
    if (PROCESS_TABS.has(tab)) {
      const master = await readRaw('Data Siswa Duper');
      const field = relationshipField(master, { headers, records: recordsFrom(raw, headers) });
      preserveSerial = field !== 'No';
    }
    let values = headers.map(header => '');
    if (preserveSerial) {
      const noIndex = headers.indexOf('No');
      if (noIndex >= 0) values[noIndex] = cellText(current[noIndex]);
    }
    const clearedFields = preserveSerial ? headers.filter(header => header !== 'No') : headers;
    await writeFields(api, tab, rowNumber, headers, values, clearedFields);
    return { ok: true, rowNumber };
  }

  function status() {
    return { connection: cache ? 'connected' : 'error', lastAttemptAt, lastSuccessAt, lastError };
  }

  return { sync, status, readProfilePhoto, createRecord, updateRecord, deleteRecord, get cache() { return cache; } };
}
