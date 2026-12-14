import { useEffect, useRef, useState } from 'react';
import { THEMES, applyTheme } from './theme';

export function Compare() {
  const [view, setView] = useState('overview');
  return (
    <div className="compare">
      <h1>Выбери оформление</h1>
      <p>
        Это живая CRM с твоими вакансиями в четырёх вариантах. Нажми на понравившийся, и он включится.{' '}
        Экран:{' '}
        {[['overview', 'Сегодня'], ['board', 'Доска'], ['table', 'Таблица']].map(([id, n]) => (
          <button key={id} onClick={() => setView(id)} style={{ color: view === id ? '#fff' : '#888', textDecoration: view === id ? 'underline' : 'none', marginRight: 10 }}>{n}</button>
        ))}
      </p>
      <div className="compare-grid">
        {THEMES.map((t) => (
          <button key={t.id} className="ctile" onClick={() => { applyTheme(t.id, true); location.href = location.pathname; }}>
            <Frame src={`?theme=${t.id}&view=${view}&embed=1`} />
            <span className="ctile-name">{t.name}</span>
            <span className="ctile-desc">{t.desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Frame({ src }: { src: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.5);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setK(e.contentRect.width / 1440));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="ctile-frame" ref={box}>
      <iframe src={src} style={{ transform: `scale(${k})` }} tabIndex={-1} title="preview" />
    </div>
  );
}
