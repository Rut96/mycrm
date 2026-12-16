import { DEFAULT_HEADERS, Row, Values } from './model';

export type Config = { url: string; token: string };
export type Snapshot = { headers: string[]; rows: Row[]; mode: 'live' | 'readonly' };

export function getConfig(): Config {
  return {
    url: localStorage.getItem('crm.url') ?? import.meta.env.VITE_API_URL ?? '',
    token: localStorage.getItem('crm.token') ?? import.meta.env.VITE_API_TOKEN ?? '',
  };
}
export function setConfig(c: Config) {
  localStorage.setItem('crm.url', c.url.trim());
  localStorage.setItem('crm.token', c.token.trim());
}

const NET_ERR = 'нет связи с таблицей. Проверь интернет и попробуй ещё раз';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isNet = (e: unknown) => e instanceof TypeError || (e as Error)?.name === 'AbortError';

/** fetch с таймаутом и повтором при сетевых сбоях (на телефоне они бывают при сворачивании, смене сети и т.п.) */
async function request(url: string, init: RequestInit = {}, tries = 3): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  for (let i = 0; ; i++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 30000);
    try {
      const res = await fetch(url, { ...init, signal: ctl.signal });
      const text = await res.text();
      try { return JSON.parse(text); } catch { throw new TypeError('bad response ' + res.status); }
    } catch (e) {
      if (!isNet(e) || i >= tries - 1) throw isNet(e) ? new Error(NET_ERR) : e;
      await wait(800 * (i + 1));
    } finally {
      clearTimeout(timer);
    }
  }
}

export async function fetchAll(): Promise<Snapshot> {
  const { url, token } = getConfig();
  if (url) {
    const data = await request(`${url}?token=${encodeURIComponent(token)}&t=${Date.now()}`);
    if (!data.ok) throw new Error(data.error || 'Ошибка API');
    return { headers: data.headers, rows: data.rows, mode: 'live' };
  }
  if (import.meta.env.PROD) throw new Error('Таблица не подключена — открой «Подключение» и вставь URL и токен');
  // Фолбэк: только чтение через публичный CSV (работает в dev-режиме через прокси Vite)
  const res = await fetch('/sheet-csv?t=' + Date.now());
  if (!res.ok) throw new Error('Не удалось прочитать таблицу');
  const table = parseCSV(await res.text());
  const headers = (table[0] || DEFAULT_HEADERS).map((h) => h.trim());
  const rows = table
    .slice(1)
    .filter((r) => r.some((c) => c.trim()))
    .map((r, i) => {
      const values: Values = {};
      headers.forEach((h, j) => (values[h] = r[j] ?? ''));
      return { id: 'ro-' + i, values };
    });
  return { headers, rows, mode: 'readonly' };
}

async function post(body: Record<string, unknown>, tries = 3) {
  const { url, token } = getConfig();
  if (!url) throw new Error('Сначала подключи таблицу в настройках');
  // text/plain — чтобы не было CORS preflight (Apps Script его не умеет)
  const data = await request(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, token }) }, tries);
  if (!data.ok) throw new Error(data.error || 'Ошибка API');
  return data;
}

/** Добавление нельзя слепо повторять (будет дубль): после сбоя сначала проверяем, не дошла ли строка. */
async function addSafe(values: Values): Promise<{ id: string }> {
  for (let i = 0; ; i++) {
    try {
      return await post({ action: 'add', values }, 1);
    } catch (e) {
      if ((e as Error).message !== NET_ERR || i >= 2) throw e;
      await wait(1200);
      try {
        const snap = await fetchAll();
        const filled = Object.entries(values).filter(([, v]) => v);
        const found = snap.rows.find((r) => filled.every(([h, v]) => (r.values[h] ?? '') === v));
        if (found) return { id: found.id };
      } catch { /* сети всё ещё нет — попробуем ещё раз */ }
    }
  }
}

/** Когда таблица отклоняет значение, Google отдаёт страницу без CORS, и браузер видит «сбой сети». Отличаем одно от другого чтением. */
async function updateSafe(id: string, values: Values) {
  try {
    return await post({ action: 'update', id, values });
  } catch (e) {
    if ((e as Error).message !== NET_ERR) throw e;
    let snap: Snapshot;
    try { snap = await fetchAll(); } catch { throw e; }
    const row = snap.rows.find((r) => r.id === id);
    const missed = Object.keys(values).filter((h) => (row?.values[h] ?? '') !== values[h]);
    if (row && !missed.length) return { ok: true }; // запись дошла, потерялся только ответ
    throw new Error(`таблица не приняла ${missed.map((h) => `«${h}: ${values[h].slice(0, 40)}»`).join(', ')}. Проверь, есть ли такое значение в выпадающем списке этой колонки`);
  }
}

export const api = {
  add: addSafe,
  update: updateSafe,
  remove: (id: string) => post({ action: 'delete', id }),
};

export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
