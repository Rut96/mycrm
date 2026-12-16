import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BellRing, ChevronDown, ExternalLink, Hourglass, MapPin, Wallet } from 'lucide-react';
import { allStatuses, F, humanDate, isAbandoned, isStale, linkOf, nextReminder, Row, statusDef, StatusDef, titleOf, today } from '../model';
import { QuestionsTag, T } from '../ui';

type Props = { rows: Row[]; allRows: Row[]; open: (id: string) => void; move: (id: string, status: string) => void; showArchived: boolean; readonly: boolean };

export function Board({ rows, allRows, open, move, showArchived, readonly }: Props) {
  const [over, setOver] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const boardRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const cols = allStatuses(allRows).filter((s) => showArchived || !s.archived);

  // мобильная доска: какая колонка сейчас на экране
  const onScroll = () => {
    const el = boardRef.current;
    if (!el || el.children.length < 2) return;
    const step = stepOf(el);
    setActive(Math.min(cols.length - 1, Math.round(el.scrollLeft / step)));
  };
  const goTo = (i: number) => {
    const el = boardRef.current;
    if (el) el.scrollTo({ left: i * stepOf(el), behavior: 'smooth' });
  };
  useEffect(() => {
    const tab = tabsRef.current?.children[active] as HTMLElement | undefined;
    tab?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [active]);

  return (
    <>
    <div className="board-tabs" ref={tabsRef} role="tablist">
      {cols.map((s, i) => {
        const n = rows.filter((r) => statusDef(r.values[F.status] || '').name === s.name).length;
        return (
          <button key={s.name} role="tab" aria-selected={i === active} className={'btab' + (i === active ? ' on' : '')} onClick={() => goTo(i)}>
            <i style={{ background: s.color }} />{s.name}<b>{n}</b>
          </button>
        );
      })}
    </div>
    <div className="board" ref={boardRef} onScroll={onScroll}>
      {cols.map((s) => {
        const items = rows.filter((r) => statusDef(r.values[F.status] || '').name === s.name);
        return (
          <div
            key={s.name}
            className={'col' + (over === s.name ? ' col-over' : '')}
            onDragOver={(e) => { if (!readonly) { e.preventDefault(); setOver(s.name); } }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const id = e.dataTransfer.getData('text/plain');
              if (id) move(id, s.name === 'Без статуса' ? '' : s.name);
            }}
          >
            <div className="col-head">
              <i style={{ background: s.color }} />
              <span>{s.name}</span>
              <b>{items.length}</b>
            </div>
            <div className="col-body">
              {items.map((r) => <Card key={r.id} row={r} s={s} open={open} readonly={readonly} statuses={cols.map((c) => c.name)} move={move} />)}
              {items.length === 0 && <div className="col-empty">Перетащи сюда</div>}
            </div>
          </div>
        );
      })}
    </div>
    </>
  );
}

/** Расстояние между началами соседних колонок (ширина + отступ). */
const stepOf = (el: HTMLElement) =>
  el.children.length > 1 ? (el.children[1] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft : el.clientWidth;

function Card({ row, s, open, readonly, statuses, move }: { row: Row; s: StatusDef; open: (id: string) => void; readonly: boolean; statuses: string[]; move: (id: string, status: string) => void }) {
  const v = row.values;
  const rem = nextReminder(row);
  const t = today();
  return (
    <div
      className="kcard"
      draggable={!readonly}
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', row.id); e.dataTransfer.effectAllowed = 'move'; }}
      onClick={() => open(row.id)}
      style={{ ['--c' as string]: s.color }}
    >
      <T className="kcard-title">{titleOf(row)}</T>
      {v[F.role] && <T className="kcard-role">{v[F.role]}</T>}
      {v[F.format] && <T className="format">{v[F.format]}</T>}
      <div className="kcard-meta">
        {v[F.location] && <span><MapPin size={13} /><T>{v[F.location]}</T></span>}
        {v[F.salary] && !/не указ/i.test(v[F.salary]) && <span><Wallet size={13} /><T>{v[F.salary]}</T></span>}
      </div>
      {v[F.next]?.trim() ? (
        <div className="kcard-next"><ArrowRight size={13} /><T>{v[F.next]}</T></div>
      ) : s.archived && v[F.reason] ? (
        <div className="kcard-next muted"><T>{v[F.reason]}</T></div>
      ) : null}
      <div className="kcard-foot">
        {rem && (
          <span className={'tag ' + (+rem.date < +t ? 'tag-danger' : +rem.date === +t ? 'tag-accent' : '')}>
            <BellRing size={12} /> {humanDate(rem.date)}
          </span>
        )}
        {isStale(row) && <span className="tag tag-warn"><Hourglass size={12} /> тишина</span>}
        {isAbandoned(row) && <span className="tag tag-quiet" title="Не задан следующий шаг">нет шага</span>}
        <QuestionsTag row={row} />
        <span className="kcard-date">{v[F.date] || ''}</span>
        {linkOf(row) && (
          <a className="card-link" href={linkOf(row)} target="_blank" rel="noreferrer" title="Открыть вакансию" onClick={(e) => e.stopPropagation()} draggable={false}>
            <ExternalLink size={15} />
          </a>
        )}
        {!readonly && (
          <label className="kcard-move" title="Сменить статус" onClick={(e) => e.stopPropagation()}>
            <ChevronDown size={14} />
            <select value={s.name} onChange={(e) => move(row.id, e.target.value === 'Без статуса' ? '' : e.target.value)}>
              {statuses.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
      </div>
    </div>
  );
}

