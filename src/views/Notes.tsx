import { ReactNode, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { formatNotes, Note, parseNotes } from '../model';

type Props = {
  title: string;
  icon: ReactNode;
  placeholder: string;
  doneTitle: string;
  value: string;
  readonly: boolean;
  onChange: (value: string) => void;
};

const fit = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 'px';
};

/** Список коротких пунктов: добавить, поправить, отметить, убрать. */
export function Notes({ title, icon, placeholder, doneTitle, value, readonly, onChange }: Props) {
  const [draft, setDraft] = useState('');
  const notes = parseNotes(value);
  const open = notes.filter((n) => !n.done).length;
  const put = (next: Note[]) => { const v = formatNotes(next); if (v !== formatNotes(notes)) onChange(v); };
  const replace = (i: number, n: Note) => put(notes.map((x, j) => (j === i ? n : x)));
  const add = () => {
    if (!draft.trim()) return;
    put([...notes, ...parseNotes(draft)]);
    setDraft('');
  };

  return (
    <section className="notes">
      <div className="notes-head">{icon} {title} {open > 0 && <span>{open}</span>}</div>
      {notes.map((n, i) => (
        <div key={i + n.text} className={'note' + (n.done ? ' done' : '')}>
          <button className="note-check" role="checkbox" aria-checked={n.done} aria-label={doneTitle + ': ' + n.text} title={doneTitle} disabled={readonly}
            onClick={() => replace(i, { ...n, done: !n.done })}>{n.done && <Check size={13} />}</button>
          <textarea dir="auto" rows={1} ref={fit} defaultValue={n.text} readOnly={readonly} aria-label={title}
            onInput={(e) => fit(e.currentTarget)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); }
              if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.value = n.text; e.currentTarget.blur(); }
            }}
            onBlur={(e) => {
              const text = e.currentTarget.value.replace(/\s*\n\s*/g, ' ').trim();
              if (text) replace(i, { ...n, text }); else e.currentTarget.value = n.text;
            }} />
          {!readonly && <button className="icon-btn" title="Убрать" aria-label={'Убрать: ' + n.text} onClick={() => put(notes.filter((_, j) => j !== i))}><X size={15} /></button>}
        </div>
      ))}
      {!readonly && (
        <div className="note-add">
          <Plus size={15} />
          <input dir="auto" value={draft} placeholder={placeholder} aria-label={placeholder} enterKeyHint="done"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={add}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); add(); }
              // первый Esc сохраняет набранное, а не закрывает карточку вместе с ним
              if (e.key === 'Escape' && draft.trim()) { e.stopPropagation(); add(); }
            }} />
        </div>
      )}
    </section>
  );
}
