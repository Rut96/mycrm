import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BellRing, ExternalLink } from 'lucide-react';
import { allStatuses, F, hostOf, isAbandoned, isArchived, linkOf, humanDate, lastActivity, nextReminder, parseDate, Row, statusDef, tint, titleOf, today } from '../model';
import { QuestionsTag, StatusPill, T } from '../ui';

type Key = 'company' | 'status' | 'next' | 'date' | 'last' | 'rem';
const cols: { key: Key; label: string; w?: number }[] = [
  { key: 'company', label: 'Компания / вакансия' },
  { key: 'status', label: 'Статус', w: 200 },
  { key: 'next', label: 'Следующий шаг', w: 150 },
  { key: 'date', label: 'Отклик', w: 108 },
  { key: 'last', label: 'Активность', w: 112 },
  { key: 'rem', label: 'Напоминание', w: 130 },
];

type Props = { rows: Row[]; allRows: Row[]; open: (id: string) => void; filter: string | null; setFilter: (s: string | null) => void; searching?: boolean };

export function TableView({ rows: all, allRows, open, filter, setFilter, searching }: Props) {
  // без фильтра отказы не показываем (они доступны своими чипами), а в поиске показываем всё найденное
  const base = searching ? all : all.filter((r) => !isArchived(r));
  const rows = filter ? all.filter((r) => statusDef(r.values[F.status] || '').name === filter) : base;
  const chips = allStatuses(allRows).map((s) => ({ ...s, n: all.filter((r) => statusDef(r.values[F.status] || '').name === s.name).length })).filter((s) => s.n > 0 || s.name === filter);
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: 'last', dir: -1 });
  const t = today();

  // свайп по списку на телефоне: влево — следующий статус, вправо — предыдущий
  const order: (string | null)[] = [null, ...chips.map((s) => s.name)];
  const chipsRef = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number; dx: number; lock: 'x' | 'y' | null } | null>(null);
  const [dx, setDx] = useState(0);
  const [enter, setEnter] = useState<'l' | 'r' | null>(null);
  useEffect(() => {
    const el = chipsRef.current?.querySelector<HTMLElement>('.chip.on');
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [filter]);
  const onTouchStart = (e: React.TouchEvent) => { const p = e.touches[0]; touch.current = { x: p.clientX, y: p.clientY, dx: 0, lock: null }; };
  const onTouchMove = (e: React.TouchEvent) => {
    const s = touch.current; if (!s) return;
    const p = e.touches[0]; const ddx = p.clientX - s.x; const ddy = p.clientY - s.y;
    if (!s.lock && Math.hypot(ddx, ddy) > 10) s.lock = Math.abs(ddx) > Math.abs(ddy) * 1.3 ? 'x' : 'y';
    if (s.lock === 'x') { s.dx = ddx; setDx(ddx); }
  };
  const onTouchEnd = () => {
    const s = touch.current; touch.current = null;
    if (s?.lock === 'x' && Math.abs(s.dx) > 60) {
      const i = order.indexOf(filter); const j = i + (s.dx < 0 ? 1 : -1);
      if (j >= 0 && j < order.length) { setFilter(order[j]); setEnter(s.dx < 0 ? 'r' : 'l'); }
    }
    setDx(0);
  };

  const sorted = useMemo(() => {
    const val = (r: Row): string | number => {
      switch (sort.key) {
        case 'company': return titleOf(r).toLowerCase();
        case 'status': return (r.values[F.status] || '').toLowerCase();
        case 'next': return (r.values[F.next] || '\uffff').toLowerCase();
        case 'date': return +(parseDate(r.values[F.date]) ?? 0);
        case 'last': return +(lastActivity(r) ?? 0);
        case 'rem': return +(nextReminder(r)?.date ?? 8.64e15);
      }
    };
    return [...rows].sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * sort.dir);
  }, [rows, sort]);

  return (
    <>
    <div className="chips" ref={chipsRef}>
      <button className={'chip' + (!filter ? ' on' : '')} onClick={() => setFilter(null)}>{searching ? 'Все найденные' : 'В работе'} <b>{base.length}</b></button>
      {chips.map((s) => (
        <button key={s.name} className={'chip' + (filter === s.name ? ' on' : '')} onClick={() => setFilter(filter === s.name ? null : s.name)} data-name={s.name}
          style={filter === s.name ? { background: tint(s.color, 22), color: s.color, borderColor: tint(s.color, 40) } : undefined}>
          <i style={{ background: s.color }} />{s.name} <b>{s.n}</b>
        </button>
      ))}
    </div>
    <ul key={filter ?? '*'} className={'mlist' + (enter ? ' enter-' + enter : '') + (dx ? ' dragging' : '')}
      onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}
      onAnimationEnd={() => setEnter(null)}
      style={dx ? { transform: `translateX(${dx * 0.5}px)`, opacity: 1 - Math.min(Math.abs(dx) / 400, 0.4) } : undefined}>
      {sorted.map((r) => {
        const rem = nextReminder(r);
        const s = statusDef(r.values[F.status] || '');
        return (
          <li key={r.id} className="mcard" style={{ ['--c' as string]: s.color }} onClick={() => open(r.id)}>
            <T className="mcard-title">{titleOf(r)}</T>
            {r.values[F.role] && <T className="mcard-role">{r.values[F.role]}</T>}
            {r.values[F.format] && <T className="format">{r.values[F.format]}</T>}
            <div className="mcard-next">
              {r.values[F.next]?.trim() ? <T>{r.values[F.next]}</T>
                : isAbandoned(r) ? <span className="tag tag-quiet">нет следующего шага</span>
                : r.values[F.reason] ? <T className="muted">{r.values[F.reason]}</T> : null}
            </div>
            <div className="mcard-meta">
              <StatusPill status={r.values[F.status] || ''} small />
              <span>{r.values[F.date] ? `отклик ${r.values[F.date]}` : 'не отправлено'}</span>
              {rem && <span className={'tag ' + (+rem.date < +t ? 'tag-danger' : +rem.date === +t ? 'tag-accent' : '')}><BellRing size={12} /> {humanDate(rem.date)}</span>}
              <QuestionsTag row={r} />
              {linkOf(r) && (
                <a className="card-link" href={linkOf(r)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                  <ExternalLink size={15} /> вакансия
                </a>
              )}
            </div>
          </li>
        );
      })}
      {sorted.length === 0 && <div className="empty"><div className="empty-title">Ничего не найдено</div><div className="empty-text">Сбрось фильтр или поиск</div></div>}
    </ul>
    <div className="table-wrap card">
      <table className="table">
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.key} className={'c-' + c.key + (c.key === 'last' ? ' col-last' : '')} onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? (-s.dir as 1 | -1) : c.key === 'company' || c.key === 'status' || c.key === 'rem' ? 1 : -1 }))}>
                {c.label}
                {sort.key === c.key && (sort.dir === 1 ? <ArrowUp size={13} /> : <ArrowDown size={13} />)}
              </th>
            ))}
            <th className="c-where">Где и сколько</th>
            <th className="c-link"></th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const rem = nextReminder(r);
            const link = linkOf(r);
            return (
              <tr key={r.id} onClick={() => open(r.id)}>
                <td className="td-main">
                  <T className="td-title">{titleOf(r)}</T>
                  <T className="td-sub">{r.values[F.role]}</T>
                  {r.values[F.format] && <T className="format">{r.values[F.format]}</T>}
                </td>
                <td><StatusPill status={r.values[F.status] || ''} small /> <QuestionsTag row={r} /></td>
                <td className="td-clip td-next">
                  {r.values[F.next]?.trim() ? <T>{r.values[F.next]}</T>
                    : isAbandoned(r) ? <span className="tag tag-quiet">не задан</span>
                    : <T>{r.values[F.reason] || '—'}</T>}
                </td>
                <td className="nowrap muted">{r.values[F.date] || '—'}</td>
                <td className="nowrap muted col-last">{humanDate(lastActivity(r))}</td>
                <td className="nowrap">
                  {rem ? (
                    <span className={'tag ' + (+rem.date < +t ? 'tag-danger' : +rem.date === +t ? 'tag-accent' : '')}><BellRing size={12} /> {humanDate(rem.date)}</span>
                  ) : <span className="muted">—</span>}
                </td>
                <td className="td-where">
                  {r.values[F.location] && <T className="td-loc">{r.values[F.location]}</T>}
                  {r.values[F.salary] && <T className="td-sal">{r.values[F.salary]}</T>}
                  {!r.values[F.location] && !r.values[F.salary] && <span className="muted">—</span>}
                </td>
                <td>
                  {link && (
                    <a className="icon-btn" href={link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title={hostOf(link)}>
                      <ExternalLink size={15} />
                    </a>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && <div className="empty"><div className="empty-title">Ничего не найдено</div><div className="empty-text">Сбрось фильтр или поиск</div></div>}
    </div>
    </>
  );
}
