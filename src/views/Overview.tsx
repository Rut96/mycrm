import { AlarmClock, BellRing, CalendarClock, Hourglass, Send, Sparkles } from 'lucide-react';
import { allStatuses, daysBetween, F, humanDate, isArchived, isStale, lastActivity, remindersOf, Reminder, Row, statusDef, titleOf, today } from '../model';
import { Empty, StatusPill, T } from '../ui';

type Props = { rows: Row[]; open: (id: string) => void };

export function Overview({ rows, open }: Props) {
  const t = today();
  const active = rows.filter((r) => !isArchived(r));
  const sent = rows.filter((r) => !['хочу отправить'].includes((r.values[F.status] || '').toLowerCase()));
  const answered = rows.filter((r) => ['получен ответ', 'собеседование', 'оффер'].includes((r.values[F.status] || '').toLowerCase()));
  const toSend = rows.filter((r) => (r.values[F.status] || '').toLowerCase() === 'хочу отправить');

  const rems = rows.filter((r) => !isArchived(r)).flatMap(remindersOf).sort((a, b) => +a.date - +b.date);
  const overdue = rems.filter((r) => +r.date < +t);
  const todayR = rems.filter((r) => +r.date === +t);
  const soon = rems.filter((r) => +r.date > +t && daysBetween(t, r.date) <= 14);
  const stale = active.filter((r) => isStale(r)).sort((a, b) => +(lastActivity(a) ?? 0) - +(lastActivity(b) ?? 0));

  const statuses = allStatuses(rows)
    .map((s) => ({ ...s, n: rows.filter((r) => statusDef(r.values[F.status] || '').name === s.name).length }))
    .filter((s) => s.n > 0);

  const week = rows.filter((r) => {
    const d = lastActivity(r);
    return d && daysBetween(d, t) <= 7 && daysBetween(d, t) >= 0;
  }).length;

  return (
    <div className="overview">
      <section className="stats">
        <Stat label="Активных" value={active.length} hint={`из ${rows.length} всего`} />
        <Stat label="Отправлено" value={sent.length} hint={`${week} с активностью за неделю`} />
        <Stat label="Ответили" value={answered.length} hint={sent.length ? `${Math.round((answered.length / sent.length) * 100)}% откликов` : '—'} accent />
        <Stat label="Ждут отправки" value={toSend.length} hint="в статусе «Хочу отправить»" />
      </section>

      {statuses.length > 0 && (
        <section className="card">
          <div className="card-head"><h3>Воронка</h3></div>
          <div className="funnel-bar">
            {statuses.map((s) => (
              <div key={s.name} style={{ flex: s.n, background: s.color }} title={`${s.name}: ${s.n}`} />
            ))}
          </div>
          <div className="funnel-legend">
            {statuses.map((s) => (
              <span key={s.name}><i style={{ background: s.color }} />{s.name} <b>{s.n}</b></span>
            ))}
          </div>
        </section>
      )}

      <div className="overview-grid">
        <section className="card">
          <div className="card-head"><h3><BellRing size={17} /> Напоминания</h3></div>
          {rems.length === 0 && <Empty icon={<AlarmClock />} title="Нет напоминаний" text="Добавь напоминание в карточке вакансии" />}
          <RemGroup title="Просрочено" items={overdue} open={open} tone="danger" />
          <RemGroup title="Сегодня" items={todayR} open={open} tone="accent" />
          <RemGroup title="Ближайшие 2 недели" items={soon} open={open} />
        </section>

        <section className="card">
          <div className="card-head"><h3><Hourglass size={17} /> Давно тишина</h3><span className="muted">7+ дней без ответа</span></div>
          {stale.length === 0 ? (
            <Empty icon={<Sparkles />} title="Всё свежее" text="Нет откликов, которые зависли" />
          ) : (
            <ul className="list">
              {stale.map((r) => (
                <li key={r.id} onClick={() => open(r.id)}>
                  <div className="list-main">
                    <T className="list-title">{titleOf(r)}</T>
                    <T className="list-sub">{r.values[F.role]}</T>
                  </div>
                  <span className="muted nowrap">{daysBetween(lastActivity(r)!, t)} дн.</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card-head"><h3><Send size={17} /> Хочу отправить</h3></div>
          {toSend.length === 0 ? (
            <Empty icon={<Send />} title="Пусто" text="Все отклики отправлены" />
          ) : (
            <ul className="list">
              {toSend.map((r) => (
                <li key={r.id} onClick={() => open(r.id)}>
                  <div className="list-main">
                    <T className="list-title">{titleOf(r)}</T>
                    <T className="list-sub">{r.values[F.role]}</T>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card-head"><h3><CalendarClock size={17} /> Недавние</h3></div>
          <ul className="list">
            {[...rows]
              .sort((a, b) => +(lastActivity(b) ?? 0) - +(lastActivity(a) ?? 0))
              .slice(0, 6)
              .map((r) => (
                <li key={r.id} onClick={() => open(r.id)}>
                  <div className="list-main">
                    <T className="list-title">{titleOf(r)}</T>
                    <StatusPill status={r.values[F.status] || ''} small />
                  </div>
                  <span className="muted nowrap">{humanDate(lastActivity(r))}</span>
                </li>
              ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, hint, accent }: { label: string; value: number; hint: string; accent?: boolean }) {
  return (
    <div className={'stat' + (accent ? ' stat-accent' : '')}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-hint">{hint}</div>
    </div>
  );
}

function RemGroup({ title, items, open, tone }: { title: string; items: Reminder[]; open: (id: string) => void; tone?: 'danger' | 'accent' }) {
  if (!items.length) return null;
  return (
    <div className="rem-group">
      <div className={'rem-group-title ' + (tone ?? '')}>{title}</div>
      <ul className="list">
        {items.map((r, i) => (
          <li key={r.row.id + i} onClick={() => open(r.row.id)}>
            <div className={'rem-date ' + (tone ?? '')}>
              <b>{r.date.getDate()}</b>
              <span>{r.date.toLocaleDateString('ru-RU', { month: 'short' })}</span>
            </div>
            <div className="list-main">
              <T className="list-title">{titleOf(r.row)}</T>
              <T className="list-sub">{r.text || r.row.values[F.role]}</T>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
