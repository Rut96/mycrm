import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BellPlus, Check, ExternalLink, Mail, MessageCircle, Phone, Trash2, X, CalendarCheck, ArrowRight, CircleHelp, CircleAlert, ChevronDown, AlignLeft, Link2, Copy, Image as ImageIcon } from 'lucide-react';
import { LinkChips } from '../ui';
import { Notes } from './Notes';
import { addReminderToComment, allStatuses, contactLinks, F, REASONS, statusDef, fmtDate, fromISO, imageSrc, parseDate, shotOf, urlsIn, humanDate, remindersOf, removeReminderFromComment, Row, rowToText, tint, toISO, today, Values } from '../model';

type Props = {
  row: Row | null; // null = новая
  headers: string[];
  allRows: Row[];
  readonly: boolean;
  onClose: () => void;
  onSave: (values: Values, changed: Values) => Promise<void>;
  onPatch: (values: Values) => Promise<boolean>; // мгновенное сохранение одного действия
  onDelete: () => Promise<void>;
};

const DATE_FIELDS: string[] = [F.date, F.last];
const WIDE: string[] = [F.role, F.link, F.contact, F.location];
const GROUPS: { title: string; fields: string[] }[] = [
  { title: 'О вакансии', fields: [F.role, F.link, F.location, F.salary, F.schedule] },
  { title: 'Отклик', fields: [F.date, F.last, F.channel, F.cv] },
  { title: 'Контакт', fields: [F.contact] },
];
// скрин — ссылка под текстом ячейки: правка текста здесь стёрла бы её, поэтому в полях его нет
const ORDER: string[] = [F.shot, F.company, F.status, F.comment, F.next, F.reason, F.questions, F.doubts, F.format, ...GROUPS.flatMap((g) => g.fields)];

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
  const [more, setMore] = useState(false);
  useEffect(() => { setForm(initial); setBase(initial); }, [initial]);
  // таблицу могли поправить, пока карточка открыта: подхватываем всё, что здесь сейчас не редактируется
  useEffect(() => {
    if (!row) return;
    const fresh: Values = {};
    headers.forEach((h) => (fresh[h] = row.values[h] ?? ''));
    setForm((f) => {
      const next = { ...f };
      for (const h of headers) if ((f[h] ?? '') === (base[h] ?? '')) next[h] = fresh[h];
      return next;
    });
    setBase(fresh);
  }, [row?.values]); // eslint-disable-line react-hooks/exhaustive-deps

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
    if (row && !readonly) {
      const prev = base[h] ?? '';
      setBase((b) => ({ ...b, [h]: v }));
      // не сохранилось — оставляем поле «изменённым», чтобы текст не пропал и можно было нажать «Сохранить»
      onPatch({ [h]: v }).then((ok) => { if (!ok) setBase((b) => ({ ...b, [h]: prev })); });
    }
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

  const status = statusDef(form[F.status] || '');
  const jobUrl = urlsIn(form[F.link])[0];
  const shot = shotOf(row);
  const dates = [
    form[F.date] && `отклик ${form[F.date]}`,
    parseDate(form[F.last]) && `контакт ${humanDate(parseDate(form[F.last]))}`,
  ].filter(Boolean).join(' · ');
  // телефон и почта уже есть кнопками — здесь оставляем только имя
  const person = links.reduce((x, l) => x.replace(l.label, ''), form[F.contact] || '').replace(/^[\s;,—–-]+|[\s;,—–-]+$/g, '');
  const facts = [
    { label: 'График', field: F.schedule, text: form[F.schedule] },
    { label: 'Зарплата', field: F.salary, text: form[F.salary] },
    { label: 'Где', field: F.location, text: form[F.location] },
    { label: 'Контакт', field: F.contact, text: person },
  ].filter((f) => f.text?.trim());
  const editField = (h: string) => {
    setMore(true);
    setTimeout(() => {
      const el = document.querySelector<HTMLInputElement>(`.drawer [data-field="${h}"]`);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 50);
  };

  const details = (
    <div className="details">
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
                      <input data-field={h} dir="ltr" value={form[h] ?? ''} onChange={(e) => set(h, e.target.value)} readOnly={readonly} inputMode={h === F.link ? 'url' : undefined} />
                    )}
                    {!DATE_FIELDS.includes(h) && <LinkChips text={form[h]} />}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
    </div>
  );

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
            {form[F.role] && <bdi dir="ltr" className="drawer-role">{form[F.role]}</bdi>}
            {headers.includes(F.format) ? ((form[F.format] || !readonly) && (
              <textarea className="drawer-format" dir="auto" rows={1} ref={autosize} aria-label="Формат работы" readOnly={readonly}
                placeholder="Фултайм или парттайм · дом или офис · где"
                value={form[F.format] ?? ''} onChange={(e) => set(F.format, e.target.value.replace(/\n/g, ' '))}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); } }}
                onBlur={() => { if (row && !readonly && (form[F.format] ?? '') !== (base[F.format] ?? '')) quick(F.format, form[F.format] ?? ''); }} />
            )) : !readonly && (
              <div className="muted small format-setup">Чтобы писать здесь формат работы, добавь в таблицу колонку «{F.format}»</div>
            )}
            <div className="status-line">
              <label className="status-select" style={{ background: tint(status.color, 18), color: status.color, borderColor: tint(status.color, 40) }}>
                <i style={{ background: status.color }} />
                <span>{status.name}</span>
                {!readonly && <ChevronDown size={15} />}
                <select aria-label="Статус" disabled={readonly} value={status.name} onChange={(e) => quick(F.status, e.target.value === 'Без статуса' ? '' : e.target.value)}>
                  {[...new Set([...statuses.map((x) => x.name), status.name])].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              {dates && <span className="muted small">{dates}</span>}
              {!readonly && row && form[F.last] !== fmtDate(t) && (
                <button className="mark-contact" title="Поставить сегодняшнюю дату в «Последний контакт»" onClick={() => quick(F.last, fmtDate(t))}><CalendarCheck size={14} /> Отметить контакт</button>
              )}
            </div>
          </div>
          {shot && <Shot url={shot} />}
          <span className="head-actions">
            {row && <CopyButton text={() => rowToText({ ...form, [F.shot]: shot ?? '' }, headers)} />}
            <button className="icon-btn" onClick={close} title="Закрыть (Esc)" aria-label="Закрыть"><X size={18} /></button>
          </span>
        </header>

        <div className="drawer-body">
          {/* то, что нужно под рукой, когда позвонили: вакансия, связь, условия */}
          <div className="quick">
            {jobUrl && (
              <a className="btn btn-link" href={jobUrl.href} target="_blank" rel="noreferrer" title={jobUrl.label}><ExternalLink size={15} />Открыть вакансию</a>
            )}
            {!jobUrl && row && !readonly && (
              <button className="btn btn-ghost" onClick={() => editField(F.link)}><Link2 size={15} />Добавить ссылку</button>
            )}
            {links.map((l) => l.kind === 'email' ? (
              <a key={l.href} className="btn btn-soft" href={l.href}><Mail size={15} /><span className="btn-text">{l.label}</span></a>
            ) : (
              <span key={l.href} className="contact-pair">
                <a className="btn btn-soft" href={l.href}><Phone size={15} />{l.label}</a>
                <a className="btn btn-soft btn-wa" href={l.wa} target="_blank" rel="noreferrer"><MessageCircle size={15} />WhatsApp</a>
              </span>
            ))}
          </div>

          {row && facts.length > 0 && (
            <div className="facts">
              {facts.map((f) => (
                <button key={f.field} onClick={() => editField(f.field)} title="Изменить">
                  <span>{f.label}</span><bdi dir="auto" className={/^(не указан|не уточн|неизвестн|уточнить$)/i.test(f.text.trim()) ? 'unknown' : ''}>{f.text}</bdi>
                </button>
              ))}
            </div>
          )}

          {!row && details}

          {status.archived ? (
            <Reason key={base[F.reason] ?? ''} value={form[F.reason] ?? ''} readonly={readonly} onPick={(v) => quick(F.reason, v)} onType={(v) => set(F.reason, v)}
              onCommit={() => { if ((form[F.reason] ?? '') !== (base[F.reason] ?? '')) quick(F.reason, form[F.reason] ?? ''); }} />
          ) : (
            <label className={'next' + ((form[F.next] || '').trim() ? '' : ' next-empty')}>
              <span><ArrowRight size={15} /> Следующий шаг</span>
              <textarea dir="auto" rows={1} ref={autosize} value={form[F.next] ?? ''} onChange={(e) => set(F.next, e.target.value)} readOnly={readonly}
                placeholder="Что дальше?"
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); } }}
                onBlur={() => { if (row && !readonly && (form[F.next] ?? '') !== (base[F.next] ?? '')) quick(F.next, form[F.next] ?? ''); }} />
            </label>
          )}

          {headers.includes(F.comment) && (
            <section className="sec">
              <label className="sec-comment">
                <span className="notes-head"><AlignLeft size={16} /> Комментарий</span>
                <textarea dir="auto" rows={2} ref={autosize} value={form[F.comment] ?? ''} onChange={(e) => set(F.comment, e.target.value)} readOnly={readonly} placeholder="Заметки, детали вакансии…" />
              </label>
              <LinkChips text={form[F.comment]} />
            </section>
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

          {row && (
            <details className="more" open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
              <summary><ChevronDown size={16} /> Все поля вакансии</summary>
              {details}
            </details>
          )}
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

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* нет доступа или не https — пробуем старым способом */ }
  const el = document.createElement('textarea');
  el.value = text;
  el.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(el);
  el.select();
  const ok = document.execCommand('copy');
  el.remove();
  return ok;
}

function CopyButton({ text }: { text: () => string }) {
  const [state, setState] = useState<'ok' | 'fail' | null>(null);
  useEffect(() => {
    if (!state) return;
    const t = setTimeout(() => setState(null), 2000);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <button className={'icon-btn copy-btn' + (state ? ' ' + state : '')} title="Скопировать всю информацию о вакансии" aria-label="Скопировать всю информацию о вакансии"
      onClick={async () => setState((await copyText(text())) ? 'ok' : 'fail')}>
      {state === 'ok' ? <Check size={17} /> : <Copy size={17} />}
      <span role="status">{state === 'ok' ? 'Скопировано' : state === 'fail' ? 'Не получилось' : ''}</span>
    </button>
  );
}

/** Миниатюра скрина объявления; по нажатию — на весь экран. */
function Shot({ url }: { url: string }) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);
  useEffect(() => {
    if (!open) return;
    // перехватываем Esc раньше карточки: закрываем только картинку
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setOpen(false); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  // картинку не удалось загрузить (нет доступа или это не картинка) — просто открываем ссылку
  if (broken) return (
    <a className="shot shot-broken" href={url} target="_blank" rel="noreferrer" title="Открыть скрин объявления"><ImageIcon size={20} /></a>
  );
  return (
    <>
      <button className="shot" onClick={() => setOpen(true)} title="Скрин объявления — открыть на весь экран" aria-label="Открыть скрин объявления">
        <img src={imageSrc(url, 240)} alt="" onError={() => setBroken(true)} />
      </button>
      {open && createPortal(
        <div className="lightbox" role="dialog" aria-label="Скрин объявления" onClick={() => setOpen(false)}>
          <img src={imageSrc(url, 2400)} alt="Скрин объявления" />
          <span className="lightbox-bar" onClick={(e) => e.stopPropagation()}>
            <a className="icon-btn" href={url} target="_blank" rel="noreferrer" title="Открыть оригинал" aria-label="Открыть оригинал"><ExternalLink size={18} /></a>
            <button className="icon-btn" onClick={() => setOpen(false)} title="Закрыть (Esc)" aria-label="Закрыть"><X size={20} /></button>
          </span>
        </div>,
        document.body,
      )}
    </>
  );
}

const OTHER = 'Другое';

/** Причина отказа: из списка или своими словами. Свой текст хранится в той же колонке вместо «Другое». */
function Reason({ value, readonly, onPick, onType, onCommit }: {
  value: string; readonly: boolean; onPick: (v: string) => void; onType: (v: string) => void; onCommit: () => void;
}) {
  const own = !!value && !REASONS.includes(value);
  const [other, setOther] = useState(own || value === OTHER);
  const [text, setText] = useState(own ? value : '');
  const picked = other ? OTHER : value;
  const autosize = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  };
  return (
    <div className="next reason">
      <span>Почему не сложилось</span>
      <div className="reason-value">
        <span className={picked ? '' : 'unknown'}>{picked || 'Выбрать причину'}</span>
        {!readonly && <ChevronDown size={15} />}
        <select aria-label="Почему не сложилось" disabled={readonly} value={picked}
          onChange={(e) => { const v = e.target.value; setOther(v === OTHER); setText(''); onPick(v); }}>
          <option value="">Без причины</option>
          {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>
      {other && (!readonly || text) && (
        <textarea className="reason-text" dir="auto" rows={1} ref={autosize} autoFocus={!text} aria-label="Своя причина" placeholder="Напиши, что именно"
          value={text} readOnly={readonly}
          onChange={(e) => { const v = e.target.value.replace(/\n/g, ' '); setText(v); onType(v.trim() || OTHER); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); } }}
          onBlur={() => { if (!readonly) onCommit(); }} />
      )}
    </div>
  );
}
