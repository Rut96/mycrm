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

export async function fetchAll(): Promise<Snapshot> {
  const { url, token } = getConfig();
  if (url) {
    const res = await fetch(`${url}?token=${encodeURIComponent(token)}&t=${Date.now()}`);
    const data = await res.json();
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

async function post(body: Record<string, unknown>) {
  const { url, token } = getConfig();
  if (!url) throw new Error('Сначала подключи таблицу в настройках');
  // text/plain — чтобы не было CORS preflight (Apps Script его не умеет)
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, token }) });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Ошибка API');
  return data;
}

export const api = {
  add: (values: Values) => post({ action: 'add', values }) as Promise<{ id: string }>,
  update: (id: string, values: Values) => post({ action: 'update', id, values }),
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
