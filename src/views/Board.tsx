import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, ArrowRight, BellRing, Check, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, Hourglass, MapPin, Wallet } from 'lucide-react';
import { allStatuses, F, humanDate, isAbandoned, isStale, linkOf, nextReminder, Row, statusDef, StatusDef, titleOf, today } from '../model';
import { QuestionsTag, T } from '../ui';

type Props = { rows: Row[]; allRows: Row[]; open: (id: string) => void; move: (id: string, status: string) => void; showArchived: boolean; readonly: boolean };

const ORDER_KEY = 'crm.boardOrder';
const loadOrder = (): string[] => {
  try { const v = JSON.parse(localStorage.getItem(ORDER_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};
/** Свой порядок колонок; статусы, которых в нём ещё нет, встают сразу после своего соседа по обычному порядку. */
function applyOrder(all: StatusDef[], order: string[]): StatusDef[] {
  const out = order.map((n) => all.find((s) => s.name === n)).filter(Boolean) as StatusDef[];
  if (!out.length) return all;
  all.forEach((s, i) => {
    if (out.includes(s)) return;
    out.splice(i ? out.indexOf(all[i - 1]) + 1 : 0, 0, s);
  });
  return out;
}

export function Board({ rows, allRows, open, move, showArchived, readonly }: Props) {
  const [over, setOver] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const boardRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [order, setOrder] = useState<string[]>(loadOrder);
  const [dragCol, setDragCol] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<{ name: string; after: boolean } | null>(null);
  const [arranging, setArranging] = useState(false);
  const all = applyOrder(allStatuses(allRows), order);
  const cols = all.filter((s) => showArchived || !s.archived);

  const placeCol = (name: string, target: string, after: boolean) => {
    if (name === target) return;
    const names = all.map((s) => s.name).filter((n) => n !== name);
    names.splice(names.indexOf(target) + (after ? 1 : 0), 0, name);
    setOrder(names);
    localStorage.setItem(ORDER_KEY, JSON.stringify(names));
  };
  const shiftCol = (i: number, by: 1 | -1) => {
    const target = cols[i + by];
    if (!target) return;
    placeCol(cols[i].name, target.name, by > 0);
    // на телефоне остаёмся на той же колонке
    if (matchMedia('(max-width: 760px)').matches) setTimeout(() => goTo(i + by), 50);
  };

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
        if (arranging) return (
          <span key={s.name} className="btab arranging">
            <button disabled={i === 0} onClick={() => shiftCol(i, -1)} aria-label={`${s.name}: левее`}><ChevronLeft size={18} /></button>
            <i style={{ background: s.color }} />{s.name}
            <button disabled={i === cols.length - 1} onClick={() => shiftCol(i, 1)} aria-label={`${s.name}: правее`}><ChevronRight size={18} /></button>
          </span>
        );
        return (
          <button key={s.name} role="tab" aria-selected={i === active} className={'btab' + (i === active ? ' on' : '')} onClick={() => goTo(i)}>
            <i style={{ background: s.color }} />{s.name}<b>{n}</b>
          </button>
        );
      })}
      <button className="btab btab-arrange" onClick={() => setArranging((x) => !x)}>
        {arranging ? <><Check size={15} /> Готово</> : <><ArrowLeftRight size={15} /> Порядок</>}
      </button>
    </div>
    <div className="board" ref={boardRef} onScroll={onScroll}>
      {cols.map((s, i) => {
        const items = rows.filter((r) => statusDef(r.values[F.status] || '').name === s.name);
        return (
          <div
            key={s.name}
            className={'col' + (over === s.name ? ' col-over' : '') + (dragCol === s.name ? ' col-dragged' : '')
              + (dropAt?.name === s.name && dragCol !== s.name ? (dropAt.after ? ' drop-after' : ' drop-before') : '')}
            onDragOver={(e) => {
              if (dragCol) {
                e.preventDefault();
                const box = e.currentTarget.getBoundingClientRect();
                const after = e.clientX > box.left + box.width / 2;
                if (dropAt?.name !== s.name || dropAt.after !== after) setDropAt({ name: s.name, after });
              } else if (!readonly) { e.preventDefault(); setOver(s.name); }
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              if (dragCol) {
                const box = e.currentTarget.getBoundingClientRect();
                placeCol(dragCol, s.name, e.clientX > box.left + box.width / 2);
                setDragCol(null); setDropAt(null);
                return;
              }
              const id = e.dataTransfer.getData('text/plain');
              if (id) move(id, s.name === 'Без статуса' ? '' : s.name);
            }}
          >
            <div className="col-head" draggable title="Перетащи, чтобы поменять колонки местами"
              onDragStart={(e) => { e.dataTransfer.setData('text/x-column', s.name); e.dataTransfer.effectAllowed = 'move'; setDragCol(s.name); }}
              onDragEnd={() => { setDragCol(null); setDropAt(null); }}>
              <i style={{ background: s.color }} />
              <span>{s.name}</span>
              <span className="col-shift">
                <button disabled={i === 0} onClick={() => shiftCol(i, -1)} title="Левее" aria-label={`${s.name}: левее`}><ChevronLeft size={16} /></button>
                <button disabled={i === cols.length - 1} onClick={() => shiftCol(i, 1)} title="Правее" aria-label={`${s.name}: правее`}><ChevronRight size={16} /></button>
              </span>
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

