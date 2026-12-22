export type Values = Record<string, string>;
/** links — адреса, спрятанные под текстом ячейки (например, «🖼️ Открыть скрин» ведёт на картинку). */
export type Row = { id: string; values: Values; links?: Values };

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
  next: 'Следующий шаг',
  reason: 'Причина отказа',
  questions: 'Вопросы',
  doubts: 'Сомнения',
  format: 'Формат',
  shot: 'Скрин объявления',
} as const;

export const REASONS = [
  'Зарплата',
  'График или часы',
  'Локация или дорога',
  'Нет ответа',
  'Отказали после резюме',
  'Отказали после собеседования',
  'Не подошли требования',
  'Нашла вариант лучше',
  'Вакансия закрыта',
  'Другое',
];

export const DEFAULT_HEADERS = Object.values(F);

export type StatusDef = { name: string; color: string; bg: string; archived?: boolean; aliases?: string[] };

// Названия должны буквально совпадать с выпадающим списком в колонке «Статус» таблицы: другие значения она отклоняет.
export const STATUSES: StatusDef[] = [
  { name: 'Хочу отправить', color: '#c4cee0', bg: '' },
  { name: 'Сообщение отправлено', color: '#a99bff', bg: '' },
  { name: 'Резюме отправлено', color: '#6fa8ff', bg: '' },
  { name: 'Нужно написать повторно', color: '#f0b24a', bg: '' },
  { name: 'Получен ответ', color: '#4fd1b5', bg: '' },
  { name: 'Собеседование / экзамен', color: '#f283c6', bg: '', aliases: ['Собеседование'] },
  { name: 'Получено предложение', color: '#7ddc84', bg: '', aliases: ['Оффер'] },
  { name: 'Отказ работодателя', color: '#ff7a6b', bg: '', archived: true, aliases: ['Отказ'] },
  { name: 'Сама отказалась', color: '#97a2b8', bg: '', archived: true },
];

const FALLBACK: StatusDef = { name: '', color: '#97a2b8', bg: '' };

const knownStatus = (name: string) => {
  const n = name.trim().toLowerCase();
  return STATUSES.find((s) => [s.name, ...(s.aliases ?? [])].some((x) => x.toLowerCase() === n));
};

export function statusDef(name: string): StatusDef {
  return knownStatus(name) ?? { ...FALLBACK, name: name || 'Без статуса' };
}

/** Все статусы: известные + встреченные в данных. */
export function allStatuses(rows: Row[]): StatusDef[] {
  const extra = new Set<string>();
  for (const r of rows) {
    const s = (r.values[F.status] || '').trim();
    if (!knownStatus(s)) extra.add(s);
  }
  return [...STATUSES, ...[...extra].map((n) => ({ ...FALLBACK, name: n || 'Без статуса' }))];
}

export const isArchived = (r: Row) => !!statusDef(r.values[F.status] || '').archived;

/** Активная вакансия без следующего шага — «брошенная». */
export const isAbandoned = (r: Row) =>
  !isArchived(r) && statusDef(r.values[F.status] || '').name !== 'Получено предложение' && !(r.values[F.next] || '').trim();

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
  if (!['сообщение отправлено', 'резюме отправлено', 'нужно написать повторно'].includes(s)) return false;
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

// ---------- вопросы и сомнения ----------
/** В ячейке: один пункт на строку, у закрытых пунктов впереди «✓». Можно писать и руками в таблице. */
export type Note = { text: string; done: boolean };
export function parseNotes(s?: string): Note[] {
  return (s || '').split('\n').map((l) => {
    const line = l.trim();
    const done = /^[✓✔☑]/.test(line);
    return { done, text: line.replace(/^([✓✔☑]\s*|[-–—•☐]\s+)/, '') };
  }).filter((n) => n.text);
}
export const formatNotes = (ns: Note[]) => ns.filter((n) => n.text.trim()).map((n) => (n.done ? '✓ ' : '') + n.text.trim()).join('\n');
export const openQuestions = (r: Row) => parseNotes(r.values[F.questions]).filter((n) => !n.done);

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

const URL_RE = /\bhttps?:\/\/[^\s<>"'«»]+|\bwww\.[^\s<>"'«»]+/gi;
/** Все ссылки из произвольного текста (поле «Ссылка», комментарий, контакт). */
export function urlsIn(s: string | undefined): { href: string; label: string }[] {
  if (!s) return [];
  const seen = new Set<string>();
  const out: { href: string; label: string }[] = [];
  for (const m of s.match(URL_RE) || []) {
    const raw = m.replace(/[.,;:!?)\]]+$/, '');
    const href = /^https?:/i.test(raw) ? raw : 'https://' + raw;
    if (seen.has(href)) continue;
    seen.add(href);
    out.push({ href, label: hostOf(href) });
  }
  return out;
}
export const linkOf = (r: Row) => urlsIn(r.values[F.link])[0]?.href;

/** Ссылка на скрин объявления: из-под текста ячейки или прямо из текста. */
export const shotOf = (r: Row | null) => (r ? r.links?.[F.shot] || urlsIn(r.values[F.shot])[0]?.href : undefined);

/** Картинку с Google Диска нельзя показать по ссылке «просмотра» — берём её миниатюру нужного размера. */
export function imageSrc(url: string, width: number) {
  if (/(drive|docs)\.google\.com/.test(url)) {
    const id = url.match(/\/d\/([\w-]{20,})/)?.[1] || url.match(/[?&]id=([\w-]{20,})/)?.[1];
    if (id) return `https://drive.google.com/thumbnail?id=${id}&sz=w${width}`;
  }
  return url;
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

export function shiftReminder(comment: string, r: Reminder, to: Date) {
  const ds = fmtDate(r.date).replace(/\./g, '\\.');
  return comment.replace(new RegExp(`(НАПОМИНАНИЕ\\s*[—–-]\\s*)${ds}`, 'i'), (_m, p: string) => p + fmtDate(to));
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export const tint = (color: string, pct = 16) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

const WEEKDAYS = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const longToday = () => { const d = today(); return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`; };

export function plural(n: number, one: string, few: string, many: string) {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}

/** Вся вакансия простым текстом — чтобы переслать в мессенджер, письмо или чат. */
export function rowToText(v: Values, headers: string[]): string {
  const get = (h: string) => (v[h] || '').trim();
  const line = (label: string, h: string) => (get(h) ? `${label}: ${get(h)}` : '');
  const list = (label: string, h: string) => {
    const ns = parseNotes(v[h]);
    return ns.length ? `${label}:\n${ns.map((n) => (n.done ? '✓ ' : '• ') + n.text).join('\n')}` : '';
  };
  const known: string[] = Object.values(F);
  const block = (...xs: string[]) => xs.filter(Boolean).join('\n');
  return [
    block(get(F.company), get(F.role), get(F.format)),
    block(line('Статус', F.status), line('Причина отказа', F.reason), line('Ссылка', F.link), line('График', F.schedule),
      line('Зарплата', F.salary), line('Где', F.location), line('Контакт', F.contact)),
    block(line('Дата отклика', F.date), line('Последний контакт', F.last), line('Способ отклика', F.channel), line('Версия CV', F.cv)),
    line('Следующий шаг', F.next),
    get(F.comment) && `Комментарий:\n${get(F.comment)}`,
    list('Что спросить', F.questions),
    list('Что смущает', F.doubts),
    block(...headers.filter((h) => !known.includes(h)).map((h) => line(h, h))),
  ].filter(Boolean).join('\n\n');
}
