import { useState } from 'react';
import { X } from 'lucide-react';
import { getConfig, setConfig } from '../api';

export function Settings({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [c, setC] = useState(getConfig());
  return (
    <div className="drawer-backdrop center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <header className="drawer-head">
          <h2>Подключение к таблице</h2>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </header>
        <ol className="steps">
          <li>Открой таблицу → <b>Расширения → Apps Script</b>.</li>
          <li>Замени код содержимым файла <code>apps-script/Code.gs</code> и сохрани.</li>
          <li><b>Начать развёртывание → Новое развёртывание</b> → тип «Веб-приложение». Выполнять от имени: <b>меня</b>, доступ: <b>все</b>. Разреши доступ.</li>
          <li>Скопируй URL веб-приложения (заканчивается на <code>/exec</code>) и вставь ниже.</li>
        </ol>
        <label className="field wide">
          <span>URL веб-приложения</span>
          <input placeholder="https://script.google.com/macros/s/…/exec" value={c.url} onChange={(e) => setC({ ...c, url: e.target.value })} />
        </label>
        <label className="field wide">
          <span>Токен (тот же, что в Code.gs)</span>
          <input value={c.token} onChange={(e) => setC({ ...c, token: e.target.value })} />
        </label>
        <footer className="drawer-foot">
          <span />
          <button className="btn btn-primary" onClick={() => { setConfig(c); onSaved(); onClose(); }}>Сохранить</button>
        </footer>
      </div>
    </div>
  );
}
