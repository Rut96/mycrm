import { useMemo, useState } from 'react';
import { Archive, Columns3, LayoutDashboard, Plus, RefreshCw, Search, Settings as Gear, Table2, TriangleAlert, Link2 } from 'lucide-react';
import { useStore } from './useStore';
import { isArchived, matches, Values } from './model';
import { Overview } from './views/Overview';
import { Board } from './views/Board';
import { TableView } from './views/TableView';
import { Drawer } from './views/Drawer';
import { Settings } from './views/Settings';

type View = 'overview' | 'board' | 'table';
const NAV: { id: View; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Обзор', icon: LayoutDashboard },
  { id: 'board', label: 'Доска', icon: Columns3 },
  { id: 'table', label: 'Таблица', icon: Table2 },
];

export default function App() {
  const store = useStore();
  const [view, setView] = useState<View>(() => (localStorage.getItem('crm.view') as View) || 'overview');
  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [openId, setOpenId] = useState<string | 'new' | null>(null);
  const [settings, setSettings] = useState(false);
  const readonly = store.mode === 'readonly';

  const go = (v: View) => { setView(v); localStorage.setItem('crm.view', v); };

  const filtered = useMemo(
    () => store.rows.filter((r) => matches(r, q) && (showArchived || view === 'overview' || !isArchived(r))),
    [store.rows, q, showArchived, view],
  );

  const openRow = openId && openId !== 'new' ? store.rows.find((r) => r.id === openId) ?? null : null;

  const onSave = async (values: Values, changed: Values) => {
    if (openId === 'new') { const id = await store.add(values); setOpenId(id); }
    else if (openId) { await store.update(openId, changed); setOpenId(null); }
  };

  const title = NAV.find((n) => n.id === view)!.label;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">М</div>
          <div>
            <div className="brand-name">MyCRM</div>
            <div className="brand-sub">поиск работы</div>
          </div>
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <button key={n.id} className={view === n.id ? 'active' : ''} onClick={() => go(n.id)}>
              <n.icon size={18} /> <span>{n.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <SyncBadge sync={store.sync} readonly={readonly} onClick={store.refresh} />
          <button className="nav-mini" onClick={() => setSettings(true)}><Gear size={16} /> Подключение</button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <h1>{title}</h1>
          <div className="search">
            <Search size={16} />
            <input placeholder="Поиск по всему…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {view !== 'overview' && (
            <button className={'btn btn-ghost toggle' + (showArchived ? ' on' : '')} onClick={() => setShowArchived((s) => !s)} title="Показать отказы">
              <Archive size={15} /> <span className="hide-sm">Архив</span>
            </button>
          )}
          <button className="btn btn-primary" onClick={() => (readonly ? setSettings(true) : setOpenId('new'))}>
            <Plus size={16} /> <span className="hide-sm">Вакансия</span>
          </button>
        </header>

        {readonly && store.loaded && (
          <div className="banner">
            <Link2 size={16} />
            <span>Режим просмотра: данные читаются из таблицы, но изменения не сохраняются. Подключи Apps Script, чтобы включить синхронизацию в обе стороны.</span>
            <button className="btn btn-soft" onClick={() => setSettings(true)}>Подключить</button>
          </div>
        )}
        {store.sync.state === 'error' && (
          <div className="banner banner-error"><TriangleAlert size={16} /><span>{store.sync.error}</span>
            <button className="btn btn-soft" onClick={store.refresh}>Повторить</button></div>
        )}

        <div className="content">
          {!store.loaded ? (
            <div className="skeleton-grid">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" />)}</div>
          ) : view === 'overview' ? (
            <Overview rows={filtered} open={setOpenId} />
          ) : view === 'board' ? (
            <Board rows={filtered} allRows={store.rows} open={setOpenId} showArchived={showArchived} readonly={readonly}
              move={(id, status) => store.update(id, { 'Статус': status }).catch(() => {})} />
          ) : (
            <TableView rows={filtered} open={setOpenId} />
          )}
        </div>
      </main>

      <nav className="bottom-nav">
        {NAV.map((n) => (
          <button key={n.id} className={view === n.id ? 'active' : ''} onClick={() => go(n.id)}>
            <n.icon size={20} /><span>{n.label}</span>
          </button>
        ))}
        <button onClick={() => setSettings(true)}><Gear size={20} /><span>Ещё</span></button>
      </nav>

      {openId && (openId === 'new' || openRow) && (
        <Drawer
          key={openId}
          row={openRow}
          headers={store.headers}
          allRows={store.rows}
          readonly={readonly}
          onClose={() => setOpenId(null)}
          onSave={onSave}
          onDelete={async () => { const id = openId; setOpenId(null); if (id && id !== 'new') await store.remove(id); }}
        />
      )}
      {settings && <Settings onClose={() => setSettings(false)} onSaved={store.refresh} />}
    </div>
  );
}

function SyncBadge({ sync, readonly, onClick }: { sync: ReturnType<typeof useStore>['sync']; readonly: boolean; onClick: () => void }) {
  const label = sync.state === 'syncing' ? 'Синхронизация…' : sync.state === 'error' ? 'Ошибка связи' : readonly ? 'Только чтение' : 'Синхронизировано';
  return (
    <button className={'sync sync-' + (readonly && sync.state === 'idle' ? 'ro' : sync.state)} onClick={onClick} title="Обновить сейчас">
      <RefreshCw size={14} className={sync.state === 'syncing' ? 'spin' : ''} />
      <span>{label}</span>
      {sync.at && <small>{sync.at.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</small>}
    </button>
  );
}
