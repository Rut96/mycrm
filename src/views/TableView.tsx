import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BellRing, ExternalLink } from 'lucide-react';
import { F, hostOf, humanDate, lastActivity, nextReminder, parseDate, Row, titleOf, today } from '../model';
import { StatusPill, T } from '../ui';

type Key = 'company' | 'status' | 'date' | 'last' | 'rem';
const cols: { key: Key; label: string }[] = [
  { key: 'company', label: 'Компания / вакансия' },
  { key: 'status', label: 'Статус' },
  { key: 'date', label: 'Отклик' },
  { key: 'last', label: 'Активность' },
  { key: 'rem', label: 'Напоминание' },
];

export function TableView({ rows, open }: { rows: Row[]; open: (id: string) => void }) {
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: 'last', dir: -1 });
  const t = today();

  const sorted = useMemo(() => {
    const val = (r: Row): string | number => {
      switch (sort.key) {
        case 'company': return titleOf(r).toLowerCase();
        case 'status': return (r.values[F.status] || '').toLowerCase();
        case 'date': return +(parseDate(r.values[F.date]) ?? 0);
        case 'last': return +(lastActivity(r) ?? 0);
        case 'rem': return +(nextReminder(r)?.date ?? 8.64e15);
      }
    };
    return [...rows].sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * sort.dir);
  }, [rows, sort]);

  return (
    <div className="table-wrap card">
      <table className="table">
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.key} onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? (-s.dir as 1 | -1) : c.key === 'company' || c.key === 'status' || c.key === 'rem' ? 1 : -1 }))}>
                {c.label}
                {sort.key === c.key && (sort.dir === 1 ? <ArrowUp size={13} /> : <ArrowDown size={13} />)}
              </th>
            ))}
            <th>Локация</th>
            <th>Зарплата</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const rem = nextReminder(r);
            const link = r.values[F.link];
            return (
              <tr key={r.id} onClick={() => open(r.id)}>
                <td className="td-main">
                  <T className="td-title">{titleOf(r)}</T>
                  <T className="td-sub">{r.values[F.role]}</T>
                </td>
                <td><StatusPill status={r.values[F.status] || ''} small /></td>
                <td className="nowrap muted">{r.values[F.date] || '—'}</td>
                <td className="nowrap muted">{humanDate(lastActivity(r))}</td>
                <td className="nowrap">
                  {rem ? (
                    <span className={'tag ' + (+rem.date < +t ? 'tag-danger' : +rem.date === +t ? 'tag-accent' : '')}><BellRing size={12} /> {humanDate(rem.date)}</span>
                  ) : <span className="muted">—</span>}
                </td>
                <td className="td-clip"><T>{r.values[F.location]}</T></td>
                <td className="td-clip"><T>{r.values[F.salary]}</T></td>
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
    </div>
  );
}
