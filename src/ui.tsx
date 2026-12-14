import { ReactNode } from 'react';
import { statusDef, tint } from './model';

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
