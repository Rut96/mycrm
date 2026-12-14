export type Values = Record<string, string>;
export type Row = { id: string; values: Values };

export const F = {
  date: 'Дата отклика',
  company: 'Компания',
  role: 'Вакансия',
  status: 'Статус',
  cv: 'Версия CV',
  link: 'Ссылка',
  location: 'Локация',
  salary: 'Зарплата',
  schedule: 'График',
  contact: 'Контакт',
  channel: 'Способ отклика',
  last: 'Последний контакт',
  comment: 'Комментарий',
} as const;

export const DEFAULT_HEADERS = Object.values(F);

export type StatusDef = { name: string; color: string; bg: string; archived?: boolean };

export const STATUSES: StatusDef[] = [
  { name: 'Хочу отправить', color: '#6b5fd3', bg: '#efedfb' },
  { name: 'Резюме отправлено', color: '#2f6fd6', bg: '#e8f0fc' },
  { name: 'Нужно написать повторно', color: '#c27a12', bg: '#fbf1df' },
  { name: 'Получен ответ', color: '#0f8a7e', bg: '#e1f4f1' },
  { name: 'Собеседование', color: '#b0408a', bg: '#f8e7f2' },
  { name: 'Оффер', color: '#2e8a3e', bg: '#e3f3e5' },
  { name: 'Отказ', color: '#c2453a', bg: '#fae6e3', archived: true },
  { name: 'Сама отказалась', color: '#7c766e', bg: '#efece7', archived: true },
];

const FALLBACK: StatusDef = { name: '', color: '#7c766e', bg: '#efece7' };

export function statusDef(name: string): StatusDef {
  return STATUSES.find((s) => s.name.toLowerCase() === name.trim().toLowerCase()) ?? { ...FALLBACK, name: name || 'Без статуса' };
}

/** Все статусы: известные + встреченные в данных. */
export function allStatuses(rows: Row[]): StatusDef[] {
  const extra = new Set<string>();
  for (const r of rows) {
    const s = (r.values[F.status] || '').trim();
    if (!STATUSES.some((d) => d.name.toLowerCase() === s.toLowerCase())) extra.add(s);
  }
  return [...STATUSES, ...[...extra].map((n) => ({ ...FALLBACK, name: n || 'Без статуса' }))];
}

export const isArchived = (r: Row) => !!statusDef(r.values[F.status] || '').archived;

// ---------- даты ----------
export function parseDate(s?: string): Date | null {
  const m = (s || '').match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (!m) return null;
  const d = new Date(+m[3], +m[2] - 1, +m[1]);
  return isNaN(+d) ? null : d;
}
export const pad = (n: number) => String(n).padStart(2, '0');
export const fmtDate = (d: Date) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
export const toISO = (s?: string) => {
  const d = parseDate(s);
  return d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : '';
};
export const fromISO = (s: string) => {
  const m = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
};
export const today = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};
export const daysBetween = (a: Date, b: Date) => Math.round((+b - +a) / 86400000);

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
export function humanDate(d: Date | null): string {
  if (!d) return '—';
  const diff = daysBetween(today(), d);
  if (diff === 0) return 'сегодня';
  if (diff === 1) return 'завтра';
  if (diff === -1) return 'вчера';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${WD[d.getDay()]}`;
}

// ---------- напоминания ----------
export type Reminder = { row: Row; date: Date; text: string };
const REM_RE = /НАПОМИНАНИЕ\s*[—–-]\s*(\d{1,2}\.\d{1,2}\.\d{4})([^:\n]*):?\s*([^\n]*?)(?:\.\s|\.$|\n|$)/gi;

export function remindersOf(row: Row): Reminder[] {
  const out: Reminder[] = [];
  const text = row.values[F.comment] || '';
  for (const m of text.matchAll(REM_RE)) {
    const d = parseDate(m[1]);
    if (d) out.push({ row, date: d, text: (m[3] || m[2] || '').trim().replace(/^[(:\s]+|[)\s]+$/g, '') });
  }
  return out;
}

export function nextReminder(row: Row): Reminder | null {
  const rs = remindersOf(row).sort((a, b) => +a.date - +b.date);
  const t = today();
  return rs.find((r) => +r.date >= +t) ?? rs[rs.length - 1] ?? null;
}

/** Последняя активность по вакансии. */
export function lastActivity(row: Row): Date | null {
  const ds = [parseDate(row.values[F.last]), parseDate(row.values[F.date])].filter(Boolean) as Date[];
  return ds.length ? new Date(Math.max(...ds.map(Number))) : null;
}

/** Отправлено давно, а ответа нет — пора напомнить о себе. */
export function isStale(row: Row, days = 7): boolean {
  const s = (row.values[F.status] || '').toLowerCase();
  if (!['резюме отправлено', 'нужно написать повторно'].includes(s)) return false;
  const la = lastActivity(row);
  return !!la && daysBetween(la, today()) >= days;
}

export function addReminderToComment(comment: string, date: string, text: string) {
  const line = `НАПОМИНАНИЕ — ${date}: ${text.trim().replace(/\.$/, '')}.`;
  return comment.trim() ? `${line} ${comment.trim()}` : line;
}

export function removeReminderFromComment(comment: string, r: Reminder) {
  const ds = fmtDate(r.date);
  return comment
    .replace(new RegExp(`НАПОМИНАНИЕ\\s*[—–-]\\s*${ds.replace(/\./g, '\\.')}[^.\\n]*(\\.\\s*|$)`, 'i'), '')
    .trim();
}

// ---------- контакты ----------
export type ContactLink = { kind: 'email' | 'phone' | 'url'; label: string; href: string; wa?: string };
export function contactLinks(s: string): ContactLink[] {
  const out: ContactLink[] = [];
  for (const m of s.matchAll(/[\w.+-]+@[\w-]+\.[\w.-]+/g)) out.push({ kind: 'email', label: m[0], href: `mailto:${m[0]}` });
  for (const m of s.matchAll(/\+?\d[\d\s()-]{7,}\d/g)) {
    const digits = m[0].replace(/\D/g, '');
    const intl = digits.startsWith('0') ? '972' + digits.slice(1) : digits;
    out.push({ kind: 'phone', label: m[0].trim(), href: `tel:+${intl}`, wa: `https://wa.me/${intl}` });
  }
  return out;
}

export function hostOf(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

export function matches(row: Row, q: string) {
  if (!q.trim()) return true;
  const hay = Object.values(row.values).join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
}

export const titleOf = (r: Row) => r.values[F.company] || 'Без названия';
