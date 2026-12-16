import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, Columns3, LayoutDashboard, Plus, RefreshCw, Search, Settings as Gear, Table2, TriangleAlert, Check, X } from 'lucide-react';
import { useStore } from './useStore';
import { getConfig } from './api';
import { isArchived, longToday, matches, plural, Values } from './model';
import { Overview } from './views/Overview';
import { Board } from './views/Board';
import { TableView } from './views/TableView';
import { Drawer } from './views/Drawer';
import { Settings } from './views/Settings';

type View = 'overview' | 'board' | 'table';
const NAV: { id: View; label: string; icon: typeof LayoutDashboard; key: string }[] = [
  { id: 'overview', label: 'Сегодня', icon: LayoutDashboard, key: '1' },
  { id: 'board', label: 'Доска', icon: Columns3, key: '2' },
  { id: 'table', label: 'Таблица', icon: Table2, key: '3' },
];

type Toast = { id: number; text: string; error?: boolean };

export default function App() {
  const store = useStore();
  const [view, setView] = useState<View>(() => (new URLSearchParams(location.search).get('view') as View) || (localStorage.getItem('crm.view') as View) || 'overview');
  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [searchStatus, setSearchStatus] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | 'new' | null>(null);
  const [settings, setSettings] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  const readonly = store.mode === 'readonly';

  const toast = useCallback((text: string, error = false) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, error }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), error ? 6000 : 2600);
  }, []);

  // История браузера: кнопка «назад» на телефоне закрывает карточку / возвращает на прошлый экран
  type Nav = { view: View; open?: string | null; settings?: boolean };
  useEffect(() => {
    history.replaceState({ view } as Nav, '');
    const onPop = (e: PopStateEvent) => {
      const s = (e.state || {}) as Partial<Nav>;
      if (s.view) { setView(s.view); localStorage.setItem('crm.view', s.view); }
      setOpenId(s.open ?? null);
      setSettings(!!s.settings);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Пока в поиске есть текст, на любом экране показываем результаты по всем вакансиям, включая отказы
  const searching = !!q.trim();
  const search = (text: string) => { setQ(text); setSearchStatus(null); };

  const go = (v: View) => {
    search('');
    localStorage.setItem('crm.view', v);
    if (v === view) return;
    history.pushState({ view: v } as Nav, '');
    setView(v);
    window.scrollTo(0, 0);
  };
  const openDrawer = (id: string | 'new') => { history.pushState({ view, open: id } as Nav, ''); setOpenId(id); };
  const closeDrawer = () => { if ((history.state as Nav | null)?.open) history.back(); else setOpenId(null); };
  const openSettings = () => { history.pushState({ view, settings: true } as Nav, ''); setSettings(true); };
  const closeSettings = () => { if ((history.state as Nav | null)?.settings) history.back(); else setSettings(false); };

  const patch = useCallback(
    (id: string, values: Values, msg = 'Сохранено') =>
      store.update(id, values).then(() => { toast(msg); return true; }).catch((e: Error) => { toast('Не сохранилось: ' + e.message, true); return false; }),
    [store.update, toast], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // горячие клавиши
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey || openId || settings) return;
      if (e.key === '/') { e.preventDefault(); searchRef.current?.focus(); }
      else if (e.key.toLowerCase() === 'n' || e.key.toLowerCase() === 'т') { e.preventDefault(); readonly ? openSettings() : openDrawer('new'); }
      else { const n = NAV.find((x) => x.key === e.key); if (n) go(n.id); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openId, settings, readonly]);

  const filtered = useMemo(
    () => store.rows.filter((r) => matches(r, q) && (searching || view !== 'board' || showArchived || !isArchived(r))),
    [store.rows, q, searching, showArchived, view],
  );

  const openRow = openId && openId !== 'new' ? store.rows.find((r) => r.id === openId) ?? null : null;

  const onSave = async (values: Values, changed: Values) => {
    try {
      if (openId === 'new') { await store.add(values); closeDrawer(); toast('Вакансия добавлена'); }
      else if (openId) { await store.update(openId, changed); closeDrawer(); toast('Сохранено'); }
    } catch (e) { toast('Не сохранилось: ' + (e as Error).message, true); }
  };

  const total = store.rows.length;
  const title = searching ? 'Поиск' : view === 'overview' ? longToday() : NAV.find((n) => n.id === view)!.label;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <img className="brand-mark" src="./logo.png?v=7" alt="" aria-hidden />
          <span className="brand-name">поиск работы</span>
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <button key={n.id} className={view === n.id ? 'active' : ''} onClick={() => go(n.id)}>
              <n.icon size={18} /> <span>{n.label}</span> <kbd>{n.key}</kbd>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <SyncBadge sync={store.sync} readonly={readonly} onClick={store.refresh} />
          <button className="nav-mini" onClick={openSettings}><Gear size={16} /> Подключение</button>
        </div>
      </aside>

      <main className="main">
        <header className={'topbar' + (view === 'overview' && !searching ? ' topbar-hero' : '')}>
          <h1>{title}</h1>
          {total > 0 && (
            <span className="total" title="Все строки таблицы, включая отказы">
              Всего <b>{total}</b> {plural(total, 'вакансия', 'вакансии', 'вакансий')}
            </span>
          )}
          <div className="search">
            <Search size={16} />
            <input ref={searchRef} placeholder="Поиск по всем" aria-label="Поиск по всем вакансиям" value={q} onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') { search(''); e.currentTarget.blur(); } }} />
            {q ? <button className="search-clear" onClick={() => { search(''); searchRef.current?.focus(); }} title="Очистить поиск" aria-label="Очистить поиск"><X size={15} /></button> : <kbd>/</kbd>}
          </div>
          {view === 'board' && !searching && (
            <button className={'btn btn-ghost toggle' + (showArchived ? ' on' : '')} onClick={() => setShowArchived((s) => !s)} title="Показать или скрыть вакансии с отказом">
              <Archive size={15} /> <span>{showArchived ? 'Скрыть отказы' : 'Отказы'}</span>
            </button>
          )}
          <button className="btn btn-primary" onClick={() => (readonly ? openSettings() : openDrawer('new'))} title="Новая вакансия (N)">
            <Plus size={16} /> <span className="hide-sm">Вакансия</span>
          </button>
        </header>

        {store.sync.state === 'error' && !getConfig().url && import.meta.env.PROD ? (
          <div className="banner">
            <Gear size={16} />
            <span>Чтобы увидеть вакансии, подключи таблицу: вставь ссылку на скрипт и токен.</span>
            <button className="btn btn-soft" onClick={openSettings}>Подключить</button>
          </div>
        ) : store.sync.state === 'error' && (
          <div className="banner banner-error"><TriangleAlert size={16} /><span>{store.sync.error}</span>
            <button className="btn btn-soft" onClick={store.refresh}>Повторить</button></div>
        )}

        <div className="content">
          {!store.loaded ? (
            <div className="skeleton-grid">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" />)}</div>
          ) : searching ? (
            <TableView key="search" searching rows={filtered} allRows={store.rows} open={openDrawer} filter={searchStatus} setFilter={setSearchStatus} />
          ) : view === 'overview' ? (
            <Overview rows={filtered} open={openDrawer} readonly={readonly}
              patch={(id, v) => patch(id, v)}
              goStatus={(s) => { setStatusFilter(s); go('table'); }} />
          ) : view === 'board' ? (
            <Board rows={filtered} allRows={store.rows} open={openDrawer} showArchived={showArchived} readonly={readonly}
              move={(id, status) => patch(id, { 'Статус': status }, `Статус: ${status || 'без статуса'}`)} />
          ) : (
            <TableView rows={filtered} allRows={store.rows} open={openDrawer} filter={statusFilter} setFilter={setStatusFilter} />
          )}
        </div>
      </main>

      <nav className="bottom-nav">
        {NAV.map((n) => (
          <button key={n.id} className={view === n.id ? 'active' : ''} onClick={() => go(n.id)}>
            <n.icon size={20} /><span>{n.label}</span>
          </button>
        ))}
        <button onClick={openSettings}><Gear size={20} /><span>Ещё</span></button>
      </nav>

      {openId && (openId === 'new' || openRow) && (
        <Drawer
          key={openId}
          row={openRow}
          headers={store.headers}
          allRows={store.rows}
          readonly={readonly}
          onClose={closeDrawer}
          onSave={onSave}
          onPatch={(v) => (openRow ? patch(openRow.id, v) : Promise.resolve(false))}
          onDelete={async () => {
            const id = openId; closeDrawer();
            if (id && id !== 'new') await store.remove(id).then(() => toast('Удалено')).catch((e: Error) => toast('Не удалилось: ' + e.message, true));
          }}
        />
      )}
      {settings && <Settings onClose={closeSettings} onSaved={store.refresh} />}

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={'toast' + (t.error ? ' toast-error' : '')}>
            {t.error ? <TriangleAlert size={15} /> : <Check size={15} />}{t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

function SyncBadge({ sync, readonly, onClick }: { sync: ReturnType<typeof useStore>['sync']; readonly: boolean; onClick: () => void }) {
  const label = sync.state === 'syncing' ? 'Обновляю' : sync.state === 'error' ? 'Нет связи' : readonly ? 'Только просмотр' : 'Синхронизировано';
  return (
    <button className={'sync sync-' + (readonly && sync.state === 'idle' ? 'ro' : sync.state)} onClick={onClick} title="Обновить сейчас">
      <RefreshCw size={14} className={sync.state === 'syncing' ? 'spin' : ''} />
      <span>{label}</span>
      {sync.at && <small>{sync.at.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</small>}
    </button>
  );
}
