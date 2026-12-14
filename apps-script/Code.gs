/**
 * MyCRM — API для Google-таблицы.
 * Вставь этот файл в «Расширения → Apps Script» и опубликуй как веб-приложение
 * (Выполнять от имени: меня, Доступ: все). Подробности в README.md.
 * Готовая копия с твоим токеном лежит локально в Code.local.gs (не попадает в git).
 */
const TOKEN = 'ВСТАВЬ_СВОЙ_ТОКЕН';   // должен совпадать с VITE_API_TOKEN / токеном в настройках CRM
const SHEET_NAME = '';      // пусто = первый лист
const ID_HEADER = 'ID';     // служебная скрытая колонка, создаётся автоматически
const EXTRA_HEADERS = ['Следующий шаг', 'Причина отказа']; // добавятся, если их нет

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

function readAll_() {
  const sh = sheet_();
  const meta = ensureIds_(sh);
  const lastRow = sh.getLastRow();
  const rows = [];
  if (lastRow >= 2) {
    const data = sh.getRange(2, 1, lastRow - 1, meta.headers.length).getDisplayValues();
    data.forEach(function (row) {
      const id = row[meta.idCol - 1];
      if (!id) return;
      const values = {};
      meta.headers.forEach(function (h, j) { if (h && h !== ID_HEADER) values[h] = row[j]; });
      rows.push({ id: id, values: values });
    });
  }
  return { ok: true, headers: meta.headers.filter(function (h) { return h && h !== ID_HEADER; }), rows: rows };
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
      return json_({ ok: true, id: id });
    }

    const r = findRow_(sh, meta.idCol, body.id);
    if (r < 0) return json_({ ok: false, error: 'not found' });

    if (body.action === 'update') {
      Object.keys(values).forEach(function (h) {
        const c = meta.headers.indexOf(h) + 1;
        if (c > 0 && h !== ID_HEADER) sh.getRange(r, c).setValue(safe_(values[h]));
      });
      return json_({ ok: true });
    }
    if (body.action === 'delete') {
      sh.deleteRow(r);
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'unknown action' });
  } finally {
    lock.releaseLock();
  }
}
