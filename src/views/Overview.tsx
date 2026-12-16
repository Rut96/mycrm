import { ReactNode } from 'react';
import { Check, ExternalLink, MessageCircle, CalendarPlus, PhoneCall, Send, Sparkles, Plus } from 'lucide-react';
import {
  addDays, allStatuses, isAbandoned, REASONS, contactLinks, daysBetween, F, fmtDate, humanDate, isArchived, isStale, lastActivity, plural,
  remindersOf, removeReminderFromComment, Reminder, Row, shiftReminder, statusDef, titleOf, today, Values, linkOf } from '../model';
import { Empty, QuestionsTag, T } from '../ui';

type Props = {
  rows: Row[];
  open: (id: string) => void;
  patch: (id: string, values: Values) => void;
  goStatus: (status: string) => void;
  readonly: boolean;
};

export function Overview({ rows, open, patch, goStatus, readonly }: Props) {
  const t = today();
  const active = rows.filter((r) => !isArchived(r));
  const rems = active.flatMap(remindersOf).sort((a, b) => +a.date - +b.date);
  const overdue = rems.filter((r) => +r.date < +t);
  const todayR = rems.filter((r) => +r.date === +t);
  const week = rems.filter((r) => +r.date > +t && daysBetween(t, r.date) <= 7);
  const later = rems.filter((r) => daysBetween(t, r.date) > 7 && daysBetween(t, r.date) <= 30);
  const withFuture = new Set(rems.filter((r) => +r.date >= +t).map((r) => r.row.id));
  const stale = active.filter((r) => isStale(r) && !withFuture.has(r.id)).sort((a, b) => +(lastActivity(a) ?? 0) - +(lastActivity(b) ?? 0));
  const toSend = active.filter((r) => (r.values[F.status] || '').toLowerCase() === 'хочу отправить' && !withFuture.has(r.id));

  const shown = new Set([...rems.map((r) => r.row.id), ...stale.map((r) => r.id), ...toSend.map((r) => r.id)]);
  const abandoned = active.filter((r) => isAbandoned(r) && !shown.has(r.id));

  const archived = rows.filter(isArchived);
  const reasonCounts = [...REASONS, 'Без причины']
    .map((name) => ({ name, n: archived.filter((r) => (r.values[F.reason] || 'Без причины') === name || (name === 'Другое' && r.values[F.reason] && !REASONS.includes(r.values[F.reason]))).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => (a.name === 'Без причины' ? 1 : b.name === 'Без причины' ? -1 : b.n - a.n));
  const rmax = Math.max(1, ...reasonCounts.map((x) => x.n));

  const sent = rows.filter((r) => (r.values[F.status] || '').toLowerCase() !== 'хочу отправить');
  const answered = rows.filter((r) => ['Получен ответ', 'Собеседование / экзамен', 'Получено предложение'].includes(statusDef(r.values[F.status] || '').name));
  const statuses = allStatuses(rows)
    .map((s) => ({ ...s, n: rows.filter((r) => statusDef(r.values[F.status] || '').name === s.name).length }))
    .filter((s) => s.n > 0);
  const max = Math.max(1, ...statuses.map((s) => s.n));

  const urgent = overdue.length + todayR.length;
  const summary = urgent
    ? `${urgent} ${plural(urgent, 'дело', 'дела', 'дел')} на сегодня${overdue.length ? `, из них ${overdue.length} ${plural(overdue.length, 'просрочено', 'просрочены', 'просрочены')}` : ''}`
    : 'На сегодня дел нет';

  const done = (r: Reminder) => patch(r.row.id, { [F.comment]: removeReminderFromComment(r.row.values[F.comment] || '', r) });
  const snooze = (r: Reminder) => patch(r.row.id, { [F.comment]: shiftReminder(r.row.values[F.comment] || '', r, addDays(+r.date < +t ? t : r.date, 1)) });

  const remItem = (r: Reminder, i: number, tone?: string) => (
    <Item key={r.row.id + i} row={r.row} tone={tone} when={humanDate(r.date)} text={r.text} open={open}>
      {!readonly && <button className="act" title="Перенести на день" onClick={() => snooze(r)}><CalendarPlus size={16} /></button>}
      {!readonly && <button className="act act-done" title="Готово" onClick={() => done(r)}><Check size={16} /></button>}
    </Item>
  );

  return (
    <div className="today">
      <p className="today-summary">
        {summary}. В работе {active.length} {plural(active.length, 'вакансия', 'вакансии', 'вакансий')}.
      </p>

      <div className="today-grid">
        <div className="agenda">
          {rems.length + stale.length + toSend.length + abandoned.length === 0 && (
            <Empty icon={<Sparkles />} title="Всё сделано" text="Напоминания из карточек вакансий появятся здесь" />
          )}
          <Group title="Просрочено" tone="danger" n={overdue.length}>{overdue.map((r, i) => remItem(r, i, 'danger'))}</Group>
          <Group title="Сегодня" tone="today" n={todayR.length}>{todayR.map((r, i) => remItem(r, i, 'today'))}</Group>
          <Group title="На этой неделе" n={week.length}>{week.map((r, i) => remItem(r, i))}</Group>
          <Group title="Напомнить о себе" hint="7+ дней без ответа" n={stale.length}>
            {stale.map((r) => (
              <Item key={r.id} row={r} when={`${daysBetween(lastActivity(r)!, t)} дн. тишины`} text={r.values[F.next] || r.values[F.role]} open={open}>
                {!readonly && (
                  <button className="act act-text" title="Отметить, что был контакт сегодня" onClick={() => patch(r.id, { [F.last]: fmtDate(t) })}>
                    <PhoneCall size={15} /> <span>Связалась</span>
                  </button>
                )}
              </Item>
            ))}
          </Group>
          <Group title="Отправить резюме" n={toSend.length}>
            {toSend.map((r) => (
              <Item key={r.id} row={r} when="не отправлено" text={r.values[F.next] || r.values[F.role]} open={open}>
                {!readonly && (
                  <button className="act act-text" onClick={() => patch(r.id, { [F.status]: 'Резюме отправлено', [F.date]: r.values[F.date] || fmtDate(t) })}>
                    <Send size={15} /> <span>Отправила</span>
                  </button>
                )}
              </Item>
            ))}
          </Group>
          <Group title="Без следующего шага" hint="реши, что дальше, или закрой" n={abandoned.length}>
            {abandoned.map((r) => (
              <Item key={r.id} row={r} when={lastActivity(r) ? humanDate(lastActivity(r)) : 'без даты'} text={r.values[F.role]} open={open}>
                <button className="act" title="Задать следующий шаг" aria-label="Задать следующий шаг" onClick={() => open(r.id)}><Plus size={16} /></button>
              </Item>
            ))}
          </Group>
          <Group title="Позже" n={later.length}>{later.map((r, i) => remItem(r, i))}</Group>
        </div>

        <aside className="pipeline">
          <div className="pipe-rate">
            <span className="pipe-num">{sent.length ? Math.round((answered.length / sent.length) * 100) : 0}%</span>
            <span className="pipe-cap">ответили на отклики: {answered.length} из {sent.length}</span>
          </div>
          <ul className="pipe-list">
            {statuses.map((s) => (
              <li key={s.name}>
                <button onClick={() => goStatus(s.name)} title={`Показать: ${s.name}`}>
                  <span className="pipe-name"><i style={{ background: s.color }} />{s.name}</span>
                  <span className="pipe-bar"><b style={{ width: `${(s.n / max) * 100}%`, background: s.color }} /></span>
                  <span className="pipe-count">{s.n}</span>
                </button>
              </li>
            ))}
          </ul>
          {reasonCounts.length > 0 && (
            <div className="reasons">
              <h4>Почему отваливаются</h4>
              <ul className="pipe-list">
                {reasonCounts.map((x) => (
                  <li key={x.name}>
                    <div className={'reason-row' + (x.name === 'Без причины' ? ' muted' : '')}>
                      <span className="pipe-name">{x.name}</span>
                      <span className="pipe-bar"><b style={{ width: `${(x.n / rmax) * 100}%` }} /></span>
                      <span className="pipe-count">{x.n}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function Group({ title, n, tone, hint, children }: { title: string; n: number; tone?: string; hint?: string; children: ReactNode }) {
  if (!n) return null;
  return (
    <section className={'ag-group ' + (tone ?? '')}>
      <h3>{title} <span>{n}</span>{hint && <em>{hint}</em>}</h3>
      <ul>{children}</ul>
    </section>
  );
}

function Item({ row, when, text, tone, open, children }: { row: Row; when: string; text?: string; tone?: string; open: (id: string) => void; children?: ReactNode }) {
  const s = statusDef(row.values[F.status] || '');
  const wa = contactLinks(row.values[F.contact] || '').find((c) => c.wa);
  const link = linkOf(row);
  return (
    <li className={'ag-item ' + (tone ?? '')} style={{ ['--c' as string]: s.color }}>
      <button className="ag-main" onClick={() => open(row.id)}>
        <span className="ag-when">{when}</span>
        <T className="ag-title">{titleOf(row)}</T>
        {text && <T className="ag-text">{text}</T>}
      </button>
      <div className="ag-actions">
        <QuestionsTag row={row} />
        {wa && <a className="act" href={wa.wa} target="_blank" rel="noreferrer" title={`WhatsApp ${wa.label}`}><MessageCircle size={16} /></a>}
        {link && <a className="act" href={link} target="_blank" rel="noreferrer" title="Открыть вакансию"><ExternalLink size={16} /></a>}
        {children}
      </div>
    </li>
  );
}
