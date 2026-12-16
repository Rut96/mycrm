import { ReactNode } from 'react';
import { CircleHelp, ExternalLink } from 'lucide-react';
import { openQuestions, Row, statusDef, tint, urlsIn } from './model';

export function StatusPill({ status, small }: { status: string; small?: boolean }) {
  const d = statusDef(status);
  return (
    <span className={'pill' + (small ? ' pill-sm' : '')} style={{ color: d.color, background: tint(d.color) }}>
      <i style={{ background: d.color }} />
      {d.name}
    </span>
  );
}

/** Текст с автоопределением направления (иврит/русский). */
export function T({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <bdi dir="ltr" className={className}>
      {children}
    </bdi>
  );
}

export function Empty({ icon, title, text }: { icon: ReactNode; title: string; text?: string }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <div className="empty-title">{title}</div>
      {text && <div className="empty-text">{text}</div>}
    </div>
  );
}

/** Сколько вопросов ещё не выяснено; сами вопросы — в подсказке. */
export function QuestionsTag({ row }: { row: Row }) {
  const qs = openQuestions(row);
  if (!qs.length) return null;
  const text = 'Спросить:\n' + qs.map((x) => '• ' + x.text).join('\n');
  return <span className="tag tag-q" title={text} aria-label={text}><CircleHelp size={12} /> {qs.length}</span>;
}

/** Кликабельные ссылки, найденные в тексте поля: открываются в новой вкладке. */
export function LinkChips({ text }: { text?: string }) {
  const urls = urlsIn(text);
  if (!urls.length) return null;
  return (
    <div className="link-chips">
      {urls.map((u) => (
        <a key={u.href} className="link-chip" href={u.href} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
          <ExternalLink size={14} />{u.label}
        </a>
      ))}
    </div>
  );
}
