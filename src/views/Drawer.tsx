import { useEffect, useMemo, useState } from 'react';
import { BellPlus, Check, ExternalLink, Mail, MessageCircle, Phone, Trash2, X, CalendarCheck, ArrowRight, CircleHelp, CircleAlert } from 'lucide-react';
import { LinkChips } from '../ui';
import { Notes } from './Notes';
import { addReminderToComment, allStatuses, contactLinks, F, REASONS, statusDef, fmtDate, fromISO, urlsIn, humanDate, remindersOf, removeReminderFromComment, Row, tint, toISO, today, Values } from '../model';

type Props = {
  row: Row | null; // null = новая
  headers: string[];
  allRows: Row[];
  readonly: boolean;
  onClose: () => void;
  onSave: (values: Values, changed: Values) => Promise<void>;
  onPatch: (values: Values) => void; // мгновенное сохранение одного действия
  onDelete: () => Promise<void>;
};

const DATE_FIELDS: string[] = [F.date, F.last];
const WIDE: string[] = [F.role, F.link, F.contact, F.location];
const GROUPS: { title: string; fields: string[] }[] = [
  { title: 'О вакансии', fields: [F.role, F.link, F.location, F.salary, F.schedule] },
  { title: 'Отклик', fields: [F.date, F.last, F.channel, F.cv] },
  { title: 'Контакт', fields: [F.contact] },
];
const ORDER: string[] = [F.company, F.status, F.comment, F.next, F.reason, F.questions, F.doubts, ...GROUPS.flatMap((g) => g.fields)];

export function Drawer({ row, headers, allRows, readonly, onClose, onSave, onPatch, onDelete }: Props) {
  const initial = useMemo<Values>(() => {
    const v: Values = {};
    headers.forEach((h) => (v[h] = row?.values[h] ?? ''));
    if (!row) { v[F.status] = 'Хочу отправить'; }
    return v;
  }, [row?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const [base, setBase] = useState<Values>(initial);
  const [form, setForm] = useState<Values>(initial);
  const [saving, setSaving] = useState(false);
  const [remDate, setRemDate] = useState('');
  const [remText, setRemText] = useState('');
  useEffect(() => { setForm(initial); setBase(initial); }, [initial]);

  const changed = useMemo(() => {
    const c: Values = {};
    for (const h of headers) if ((form[h] ?? '') !== (base[h] ?? '')) c[h] = form[h] ?? '';
    return c;
  }, [form, base, headers]);
  const dirty = Object.keys(changed).length > 0;

  const autosize = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 2 + 'px';
  };
  const set = (h: string, v: string) => setForm((f) => ({ ...f, [h]: v }));
  /** Быстрое действие: у существующей записи сохраняется сразу, у новой — просто в форму. */
  const quick = (h: string, v: string) => {
    setForm((f) => ({ ...f, [h]: v }));
    if (row && !readonly) { setBase((b) => ({ ...b, [h]: v })); onPatch({ [h]: v }); }
  };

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

  const extra = headers.filter((h) => !ORDER.includes(h));
  const groups = [...GROUPS.map((g) => ({ ...g, fields: g.fields.filter((h) => headers.includes(h)) })), { title: 'Другое', fields: extra }].filter((g) => g.fields.length);
  const statuses = allStatuses(allRows);
  const noCols = [F.questions, F.doubts].filter((h) => !headers.includes(h));
  const rems = remindersOf({ id: '', values: form }).sort((a, b) => +a.date - +b.date);
  const links = contactLinks(form[F.contact] || '');
  const t = today();

  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <aside className="drawer" role="dialog">
        <header className="drawer-head">
          <div>
            <textarea
              className="drawer-title"
              dir="ltr"
              rows={1}
              ref={autosize}
              onInput={(e) => autosize(e.currentTarget)}
              placeholder="Компания"
              value={form[F.company] ?? ''}
              onChange={(e) => set(F.company, e.target.value.replace(/\n/g, ' '))}
              readOnly={readonly}
              autoFocus={!row}
            />
            <div className="drawer-sub">
              {form[F.role] && <bdi dir="ltr" className="drawer-role">{form[F.role]}</bdi>}
              {urlsIn(form[F.link]).slice(0, 1).map((u) => (
                <a key={u.href} className="link-chip" href={u.href} target="_blank" rel="noreferrer"><ExternalLink size={14} />Открыть вакансию · {u.label}</a>
              ))}
            </div>
          </div>
          <button className="icon-btn" onClick={close} title="Закрыть (Esc)"><X size={18} /></button>
        </header>

        <div className="drawer-body">
          <div className="status-chips" role="radiogroup" aria-label="Статус">
            {statuses.map((s) => {
              const on = (form[F.status] || 'Без статуса').toLowerCase() === s.name.toLowerCase();
              return (
                <button key={s.name} role="radio" aria-checked={on} disabled={readonly} className={'schip' + (on ? ' on' : '')}
                  style={on ? { background: tint(s.color, 20), color: s.color, borderColor: tint(s.color, 45) } : undefined}
                  onClick={() => quick(F.status, s.name === 'Без статуса' ? '' : s.name)}>
                  {on && <i style={{ background: s.color }} />}{s.name}
                </button>
              );
            })}
          </div>

          {statusDef(form[F.status] || '').archived ? (
            <div className="reason">
              <div className="reason-head">Почему не сложилось</div>
              <div className="reason-chips">
                {REASONS.map((r) => (
                  <button key={r} disabled={readonly} className={'rchip' + (form[F.reason] === r ? ' on' : '')}
                    onClick={() => quick(F.reason, form[F.reason] === r ? '' : r)}>{r}</button>
                ))}
              </div>
            </div>
          ) : (
            <label className={'next' + ((form[F.next] || '').trim() ? '' : ' next-empty')}>
              <span><ArrowRight size={15} /> Следующий шаг</span>
              <input dir="ltr" value={form[F.next] ?? ''} onChange={(e) => set(F.next, e.target.value)} readOnly={readonly}
                placeholder="Что дальше? Например: написать Роману в четверг"
                onBlur={() => { if (row && !readonly && (form[F.next] ?? '') !== (base[F.next] ?? '')) quick(F.next, form[F.next] ?? ''); }} />
            </label>
          )}

          <div className="quick">
            {links.map((l) => l.kind === 'email' ? (
              <a key={l.href} className="btn btn-soft" href={l.href}><Mail size={15} />{l.label}</a>
            ) : (
              <span key={l.href} className="contact-pair">
                <a className="btn btn-soft" href={l.href}><Phone size={15} />{l.label}</a>
                <a className="btn btn-soft btn-wa" href={l.wa} target="_blank" rel="noreferrer"><MessageCircle size={15} />WhatsApp</a>
              </span>
            ))}
            {!readonly && row && (
              <button className="btn btn-soft" onClick={() => quick(F.last, fmtDate(t))}><CalendarCheck size={15} /> Был контакт сегодня</button>
            )}
          </div>

          {headers.includes(F.comment) && (
            <label className="field wide">
              <span>{F.comment}</span>
              <textarea dir="auto" rows={4} ref={autosize} onInput={(e) => autosize(e.currentTarget)} value={form[F.comment] ?? ''} onChange={(e) => set(F.comment, e.target.value)} readOnly={readonly} placeholder="Заметки, детали вакансии…" />
              <LinkChips text={form[F.comment]} />
            </label>
          )}

          {headers.includes(F.questions) && (
            <Notes title="Что спросить" icon={<CircleHelp size={16} />} placeholder="Новый вопрос" doneTitle="Уже выяснила"
              value={form[F.questions] ?? ''} readonly={readonly} onChange={(v) => quick(F.questions, v)} />
          )}
          {headers.includes(F.doubts) && (
            <Notes title="Что смущает" icon={<CircleAlert size={16} />} placeholder="Минус или сомнение" doneTitle="Больше не смущает"
              value={form[F.doubts] ?? ''} readonly={readonly} onChange={(v) => quick(F.doubts, v)} />
          )}
          {!readonly && noCols.length > 0 && (
            <div className="notes notes-setup">
              <div className="notes-head"><CircleHelp size={16} /> Вопросы и сомнения</div>
              <p>Чтобы записывать их здесь, добавь в первую строку Google-таблицы, в свободные ячейки справа: {noCols.map((h) => `«${h}»`).join(' и ')}. Потом закрой и снова открой карточку.</p>
            </div>
          )}

          <section className="rem-box">
            <div className="rem-box-head"><BellPlus size={16} /> Напоминания</div>
            {rems.length === 0 && <div className="muted small">Пока нет</div>}
            {rems.map((r, i) => (
              <div key={i} className={'rem-row' + (+r.date < +t ? ' danger' : +r.date === +t ? ' accent' : '')}>
                <b>{humanDate(r.date)}</b>
                <bdi dir="ltr">{r.text}</bdi>
                {!readonly && (
                  <button className="icon-btn" title="Готово — убрать" onClick={() => quick(F.comment, removeReminderFromComment(form[F.comment] || '', r))}><Check size={15} /></button>
                )}
              </div>
            ))}
            {!readonly && (
              <div className="rem-add">
                <input type="date" value={remDate} onChange={(e) => setRemDate(e.target.value)} />
                <input dir="ltr" placeholder="Что сделать…" value={remText} onChange={(e) => setRemText(e.target.value)} />
                <button
                  className="btn btn-soft"
                  disabled={!remDate || !remText.trim()}
                  onClick={() => {
                    quick(F.comment, addReminderToComment(form[F.comment] || '', fromISO(remDate), remText));
                    setRemDate(''); setRemText('');
                  }}
                >Добавить</button>
              </div>
            )}
          </section>

          {groups.map((g) => (
            <fieldset key={g.title} className="fgroup">
              <legend>{g.title}</legend>
              <div className="fields">
                {g.fields.map((h) => (
                  <label key={h} className={'field' + (WIDE.includes(h) ? ' wide' : '')}>
                    <span>{h}</span>
                    {DATE_FIELDS.includes(h) ? (
                      <input type="date" value={toISO(form[h])} onChange={(e) => set(h, fromISO(e.target.value))} readOnly={readonly} />
                    ) : (
                      <input dir="ltr" value={form[h] ?? ''} onChange={(e) => set(h, e.target.value)} readOnly={readonly} inputMode={h === F.link ? 'url' : undefined} />
                    )}
                    {!DATE_FIELDS.includes(h) && <LinkChips text={form[h]} />}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>

        {!readonly && (
          <footer className="drawer-foot">
            {row ? (
              <button className="btn btn-danger-ghost" onClick={() => confirm(`Удалить «${form[F.company] || 'запись'}» из таблицы?`) && onDelete()}>
                <Trash2 size={15} /> Удалить
              </button>
            ) : <span />}
            <div className="foot-right">
              {dirty && <span className="muted small">Есть изменения, ⌘S сохранит</span>}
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
