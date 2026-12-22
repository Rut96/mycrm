/** @OnlyCurrentDoc */
/**
 * MyCRM — API для Google-таблицы.
 * Вставь этот файл в «Расширения → Apps Script» и опубликуй как веб-приложение
 * (Выполнять от имени: меня, Доступ: все). Подробности в README.md.
 * Готовая копия с твоим токеном лежит локально в Code.local.gs (не попадает в git).
 */
const TOKEN = 'ВСТАВЬ_СВОЙ_ТОКЕН';   // должен совпадать с VITE_API_TOKEN / токеном в настройках CRM
const SHEET_NAME = '';      // пусто = первый лист
const ID_HEADER = 'ID';     // служебная скрытая колонка, создаётся автоматически
const EXTRA_HEADERS = ['Следующий шаг', 'Причина отказа', 'Вопросы', 'Сомнения', 'Формат']; // добавятся, если их нет

const LOG_SHEET = 'Журнал';  // скрытый лист с историей изменений через CRM
const LOG_MAX_ROWS = 5000;

/** Пишет строку в журнал: время, действие, компания, что изменилось. */
function log_(action, id, company, details) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let lg = ss.getSheetByName(LOG_SHEET);
    if (!lg) {
      lg = ss.insertSheet(LOG_SHEET, ss.getSheets().length);
      lg.appendRow(['Время', 'Действие', 'Компания', 'Что изменилось', 'ID']);
      lg.setFrozenRows(1);
      lg.setColumnWidth(4, 520);
      lg.hideSheet();
    }
    const time = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd.MM.yyyy HH:mm:ss');
    lg.insertRowAfter(1); // новые записи сверху
    lg.getRange(2, 1, 1, 5).setValues([[time, action, company || '', details || '', id || '']]);
    if (lg.getLastRow() > LOG_MAX_ROWS) lg.deleteRows(LOG_MAX_ROWS + 1, lg.getLastRow() - LOG_MAX_ROWS);
  } catch (err) {
    // журнал не должен ломать основную операцию
  }
}

const short_ = (v) => { v = String(v == null ? '' : v); return v.length > 80 ? v.slice(0, 79) + '…' : v; };

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return SHEET_NAME ? ss.getSheetByName(SHEET_NAME) : ss.getSheets()[0];
}

function newId_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 10);
}

/** Гарантирует колонку ID и проставляет id всем непустым строкам (в т.ч. добавленным руками). */
function ensureIds_(sh) {
  const lastCol = Math.max(sh.getLastColumn(), 1);
  const headers = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0].map(String);
  EXTRA_HEADERS.forEach(function (h) {
    if (headers.indexOf(h) < 0) {
      sh.getRange(1, headers.length + 1).setValue(h);
      headers.push(h);
    }
  });
  let idCol = headers.indexOf(ID_HEADER) + 1;
  if (!idCol) {
    idCol = headers.length + 1;
    sh.getRange(1, idCol).setValue(ID_HEADER);
    sh.hideColumns(idCol);
    headers.push(ID_HEADER);
  }
  const lastRow = sh.getLastRow();
  if (lastRow >= 2) {
    const data = sh.getRange(2, 1, lastRow - 1, headers.length).getDisplayValues();
    const idRange = sh.getRange(2, idCol, lastRow - 1, 1);
    const ids = idRange.getValues();
    let changed = false;
    data.forEach(function (row, i) {
      const hasContent = row.some(function (v, j) { return j !== idCol - 1 && String(v).trim() !== ''; });
      if (hasContent && !ids[i][0]) { ids[i][0] = newId_(); changed = true; }
    });
    if (changed) idRange.setValues(ids);
  }
  return { headers: headers, idCol: idCol };
}

/** Чтобы «+972…» или «=…» не превратились в формулу. */
function safe_(v) {
  v = v == null ? '' : String(v);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Адрес из =HYPERLINK("…"; "текст") или =HYPERLINK(K2; "текст"), где в K2 лежит адрес. */
function hyperlink_(sh, formula) {
  const m = String(formula || '').match(/^=\s*HYPERLINK\(\s*(?:"([^"]+)"|((?:'?[^'!]+'?!)?\$?[A-Z]+\$?\d+))\s*[,;)]/i);
  if (!m) return '';
  if (m[1]) return m[1];
  try {
    const ref = m[2].replace(/\$/g, '');
    const v = ref.indexOf('!') >= 0 ? sh.getParent().getRange(ref).getDisplayValue() : sh.getRange(ref).getDisplayValue();
    return /^https?:\/\//i.test(v) ? v : '';
  } catch (err) { return ''; }
}

/** Адреса ссылок, спрятанных под текстом ячейки (вставленная ссылка или =HYPERLINK), — например, скрин объявления. */
function links_(range) {
  const rich = range.getRichTextValues();
  const formulas = range.getFormulas();
  return rich.map(function (row, i) {
    return row.map(function (rt, j) {
      let url = rt ? rt.getLinkUrl() : null;
      if (!url && rt) {
        const runs = rt.getRuns();
        for (var k = 0; k < runs.length && !url; k++) url = runs[k].getLinkUrl();
      }
      if (!url) url = hyperlink_(range.getSheet(), formulas[i][j]);
      return url || '';
    });
  });
}

function readAll_() {
  const sh = sheet_();
  const meta = ensureIds_(sh);
  const lastRow = sh.getLastRow();
  const rows = [];
  if (lastRow >= 2) {
    const range = sh.getRange(2, 1, lastRow - 1, meta.headers.length);
    const data = range.getDisplayValues();
    const urls = links_(range);
    data.forEach(function (row, i) {
      const id = row[meta.idCol - 1];
      if (!id) return;
      const values = {};
      const links = {};
      meta.headers.forEach(function (h, j) {
        if (!h || h === ID_HEADER) return;
        values[h] = row[j];
        if (urls[i][j] && urls[i][j] !== row[j]) links[h] = urls[i][j];
      });
      rows.push(Object.keys(links).length ? { id: id, values: values, links: links } : { id: id, values: values });
    });
  }
  return { ok: true, api: 2, headers: meta.headers.filter(function (h) { return h && h !== ID_HEADER; }), rows: rows };
}

function findRow_(sh, idCol, id) {
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return -1;
  const ids = sh.getRange(2, idCol, lastRow - 1, 1).getDisplayValues();
  for (var i = 0; i < ids.length; i++) if (ids[i][0] === id) return i + 2;
  return -1;
}

function doGet(e) {
  if (!e || !e.parameter || e.parameter.token !== TOKEN) return json_({ ok: false, error: 'bad token' });
  return json_(readAll_());
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad json' }); }
  if (body.token !== TOKEN) return json_({ ok: false, error: 'bad token' });

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = sheet_();
    const meta = ensureIds_(sh);
    const values = body.values || {};

    if (body.action === 'add') {
      const id = newId_();
      const row = meta.headers.map(function (h) { return h === ID_HEADER ? id : safe_(values[h]); });
      sh.appendRow(row);
      log_('Добавлена', id, values['Компания'], Object.keys(values).filter(function (h) { return values[h]; }).map(function (h) { return h + ': ' + short_(values[h]); }).join('\n'));
      return json_({ ok: true, id: id });
    }

    const r = findRow_(sh, meta.idCol, body.id);
    if (r < 0) return json_({ ok: false, error: 'not found' });

    const current = sh.getRange(r, 1, 1, meta.headers.length).getDisplayValues()[0];
    const old = {};
    meta.headers.forEach(function (h, j) { old[h] = current[j]; });

    if (body.action === 'update') {
      const changes = Object.keys(values)
        .filter(function (h) { return meta.headers.indexOf(h) >= 0 && h !== ID_HEADER && String(old[h]) !== String(values[h]); })
        .map(function (h) { return h + ': ' + short_(old[h] || '—') + ' → ' + short_(values[h] || '—'); });
      if (changes.length) log_('Изменена', body.id, old['Компания'], changes.join('\n'));
      Object.keys(values).forEach(function (h) {
        const c = meta.headers.indexOf(h) + 1;
        if (c > 0 && h !== ID_HEADER) sh.getRange(r, c).setValue(safe_(values[h]));
      });
      return json_({ ok: true });
    }
    if (body.action === 'delete') {
      log_('Удалена', body.id, old['Компания'], meta.headers.filter(function (h) { return h !== ID_HEADER && old[h]; }).map(function (h) { return h + ': ' + short_(old[h]); }).join('\n'));
      sh.deleteRow(r);
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'unknown action' });
  } finally {
    lock.releaseLock();
  }
}
