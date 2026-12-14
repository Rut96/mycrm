import { useEffect, useMemo, useState } from 'react';
import { BellPlus, Check, ExternalLink, Mail, MessageCircle, Phone, Trash2, X, CalendarCheck } from 'lucide-react';
import { addReminderToComment, allStatuses, contactLinks, F, fmtDate, fromISO, hostOf, humanDate, remindersOf, removeReminderFromComment, Row, toISO, today, Values } from '../model';
import { StatusPill } from '../ui';

type Props = {
  row: Row | null; // null = новая
  headers: string[];
  allRows: Row[];
  readonly: boolean;
  onClose: () => void;
  onSave: (values: Values, changed: Values) => Promise<void>;
  onDelete: () => Promise<void>;
};

const DATE_FIELDS: string[] = [F.date, F.last];
const WIDE: string[] = [F.role, F.link, F.contact, F.location];
const ORDER: string[] = [F.company, F.role, F.status, F.date, F.last, F.link, F.contact, F.channel, F.location, F.salary, F.schedule, F.cv];

export function Drawer({ row, headers, allRows, readonly, onClose, onSave, onDelete }: Props) {
  const initial = useMemo<Values>(() => {
    const v: Values = {};
    headers.forEach((h) => (v[h] = row?.values[h] ?? ''));
    if (!row) { v[F.status] = 'Хочу отправить'; }
    return v;
  }, [row?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const [form, setForm] = useState<Values>(initial);
  const [saving, setSaving] = useState(false);
  const [remDate, setRemDate] = useState('');
  const [remText, setRemText] = useState('');
  useEffect(() => setForm(initial), [initial]);

  const changed = useMemo(() => {
    const c: Values = {};
    for (const h of headers) if ((form[h] ?? '') !== (initial[h] ?? '')) c[h] = form[h] ?? '';
    return c;
  }, [form, initial, headers]);
  const dirty = Object.keys(changed).length > 0;

  const set = (h: string, v: string) => setForm((f) => ({ ...f, [h]: v }));

  const save = async () => {
    if (readonly || saving || (!dirty && row)) return;
    setSaving(true);
    try { await onSave(form, changed); } finally { setSaving(false); }
  };

  const close = () => {
    if (dirty && !readonly && !confirm('Есть несохранённые изменения. Закрыть без сохранения?')) return;
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const extra = headers.filter((h) => !ORDER.includes(h) && h !== F.comment);
  const fields = [...ORDER.filter((h) => headers.includes(h)), ...extra];
  const statuses = allStatuses(allRows).map((s) => s.name);
  const rems = remindersOf({ id: '', values: form }).sort((a, b) => +a.date - +b.date);
  const links = contactLinks(form[F.contact] || '');
  const t = today();

  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <aside className="drawer" role="dialog">
        <header className="drawer-head">
          <div>
            <input
              className="drawer-title"
              dir="auto"
              placeholder="Компания"
              value={form[F.company] ?? ''}
              onChange={(e) => set(F.company, e.target.value)}
              readOnly={readonly}
              autoFocus={!row}
            />
            <div className="drawer-sub">
              <StatusPill status={form[F.status] || ''} />
              {form[F.link] && (
                <a className="chip-link" href={form[F.link]} target="_blank" rel="noreferrer"><ExternalLink size={13} />{hostOf(form[F.link])}</a>
              )}
            </div>
          </div>
          <button className="icon-btn" onClick={close} title="Закрыть (Esc)"><X size={18} /></button>
        </header>

        <div className="drawer-body">
          {!readonly && (
            <div className="quick">
              <select className="status-select" value={form[F.status] ?? ''} onChange={(e) => set(F.status, e.target.value)}>
                {statuses.map((s) => <option key={s} value={s === 'Без статуса' ? '' : s}>{s}</option>)}
              </select>
              <button className="btn btn-ghost" onClick={() => set(F.last, fmtDate(t))}><CalendarCheck size={15} /> Был контакт сегодня</button>
            </div>
          )}

          {(links.length > 0) && (
            <div className="contact-actions">
              {links.map((l) => l.kind === 'email' ? (
                <a key={l.href} className="btn btn-soft" href={l.href}><Mail size={15} />{l.label}</a>
              ) : (
                <span key={l.href} className="contact-pair">
                  <a className="btn btn-soft" href={l.href}><Phone size={15} />{l.label}</a>
                  <a className="btn btn-soft btn-wa" href={l.wa} target="_blank" rel="noreferrer"><MessageCircle size={15} />WhatsApp</a>
                </span>
              ))}
            </div>
          )}

          <section className="rem-box">
            <div className="rem-box-head"><BellPlus size={16} /> Напоминания</div>
            {rems.length === 0 && <div className="muted small">Пока нет</div>}
            {rems.map((r, i) => (
              <div key={i} className={'rem-row' + (+r.date < +t ? ' danger' : +r.date === +t ? ' accent' : '')}>
                <b>{humanDate(r.date)}</b>
                <span dir="auto">{r.text}</span>
                {!readonly && (
                  <button className="icon-btn" title="Готово — убрать" onClick={() => set(F.comment, removeReminderFromComment(form[F.comment] || '', r))}><Check size={15} /></button>
                )}
              </div>
            ))}
            {!readonly && (
              <div className="rem-add">
                <input type="date" value={remDate} onChange={(e) => setRemDate(e.target.value)} />
                <input dir="auto" placeholder="Что сделать…" value={remText} onChange={(e) => setRemText(e.target.value)} />
                <button
                  className="btn btn-soft"
                  disabled={!remDate || !remText.trim()}
                  onClick={() => {
                    set(F.comment, addReminderToComment(form[F.comment] || '', fromISO(remDate), remText));
                    setRemDate(''); setRemText('');
                  }}
                >Добавить</button>
              </div>
            )}
          </section>

          <div className="fields">
            {fields.filter((h) => h !== F.company && h !== F.status).map((h) => (
              <label key={h} className={'field' + (WIDE.includes(h) ? ' wide' : '')}>
                <span>{h}</span>
                {DATE_FIELDS.includes(h) ? (
                  <input type="date" value={toISO(form[h])} onChange={(e) => set(h, fromISO(e.target.value))} readOnly={readonly} />
                ) : (
                  <input dir="auto" value={form[h] ?? ''} onChange={(e) => set(h, e.target.value)} readOnly={readonly} />
                )}
              </label>
            ))}
            {headers.includes(F.comment) && (
              <label className="field wide">
                <span>{F.comment}</span>
                <textarea dir="auto" rows={9} value={form[F.comment] ?? ''} onChange={(e) => set(F.comment, e.target.value)} readOnly={readonly} />
              </label>
            )}
          </div>
        </div>

        {!readonly && (
          <footer className="drawer-foot">
            {row ? (
              <button className="btn btn-danger-ghost" onClick={() => confirm(`Удалить «${form[F.company] || 'запись'}» из таблицы?`) && onDelete()}>
                <Trash2 size={15} /> Удалить
              </button>
            ) : <span />}
            <div className="foot-right">
              {dirty && <span className="muted small">не сохранено · ⌘S</span>}
              <button className="btn btn-primary" onClick={save} disabled={saving || (!dirty && !!row)}>
                {saving ? 'Сохраняю…' : row ? 'Сохранить' : 'Добавить'}
              </button>
            </div>
          </footer>
        )}
      </aside>
    </div>
  );
}
