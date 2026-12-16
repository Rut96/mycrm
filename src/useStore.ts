import { useCallback, useEffect, useRef, useState } from 'react';
import { api, fetchAll, Snapshot } from './api';
import { DEFAULT_HEADERS, F, Row, Values } from './model';

const withExtra = (h: string[]) => [...h, ...[F.next, F.reason].filter((x) => !h.includes(x))];

const POLL_MS = 8000;

export type Sync = { state: 'idle' | 'syncing' | 'error'; error?: string; at?: Date };

export function useStore() {
  const [snap, setSnap] = useState<Snapshot>({ headers: DEFAULT_HEADERS, rows: [], mode: 'readonly' });
  const [loaded, setLoaded] = useState(false);
  const loadedRef = useRef(false);
  useEffect(() => { loadedRef.current = loaded; }, [loaded]);
  const [sync, setSync] = useState<Sync>({ state: 'syncing' });
  const pending = useRef(0);
  const fails = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const refresh = useCallback(async () => {
    if (pending.current > 0) return; // не затираем оптимистичные правки
    setSync((s) => ({ ...s, state: 'syncing' }));
    try {
      const data = await fetchAll();
      if (pending.current > 0) return;
      setSnap({ ...data, headers: withExtra(data.headers) });
      setLoaded(true);
      setSync({ state: 'idle', at: new Date() });
      fails.current = 0;
    } catch (e) {
      // фоновое обновление: один-два сбоя подряд молча пропускаем, данные на экране остаются
      if (++fails.current < 3 && loadedRef.current) { setSync((s) => ({ ...s, state: 'idle' })); return; }
      setSync({ state: 'error', error: (e as Error).message, at: new Date() });
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(() => document.visibilityState === 'visible' && refresh(), POLL_MS);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refresh]);

  const run = useCallback(
    async (optimistic: (rows: Row[]) => Row[], call: () => Promise<unknown>) => {
      pending.current++;
      setSnap((s) => ({ ...s, rows: optimistic(s.rows) }));
      setSync((s) => ({ ...s, state: 'syncing' }));
      try {
        // записи идут строго по очереди: иначе при быстрых правках старое значение может прийти последним
        const job = queue.current.catch(() => {}).then(call);
        queue.current = job;
        return await job;
      } catch (e) {
        setSync({ state: 'error', error: (e as Error).message, at: new Date() });
        throw e;
      } finally {
        pending.current--;
        if (pending.current === 0) refresh();
      }
    },
    [refresh],
  );

  const update = useCallback(
    (id: string, values: Values) =>
      run((rows) => rows.map((r) => (r.id === id ? { ...r, values: { ...r.values, ...values } } : r)), () => api.update(id, values)),
    [run],
  );

  const add = useCallback(
    async (values: Values) => {
      const tmp = 'tmp-' + Math.random().toString(36).slice(2);
      const res = (await run((rows) => [{ id: tmp, values }, ...rows], () => api.add(values))) as { id: string };
      setSnap((s) => ({ ...s, rows: s.rows.map((r) => (r.id === tmp ? { ...r, id: res.id } : r)) }));
      return res.id;
    },
    [run],
  );

  const remove = useCallback((id: string) => run((rows) => rows.filter((r) => r.id !== id), () => api.remove(id)), [run]);

  return { ...snap, loaded, sync, refresh, update, add, remove };
}
