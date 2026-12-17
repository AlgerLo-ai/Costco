/**
 * 藥局專用 — live data and "新增特價" for the web page (GitHub Pages).
 *
 * Paste this into the「MVM&表單」spreadsheet: Extensions → Apps Script.
 * Deploy → Manage deployments → edit → Version: New version → Deploy
 * (first time: New deployment → Web app, Execute as: Me, Who has access: Anyone).
 *
 * GET ?callback=fn
 *   → fn({ sheets: { "FY27 MVM": { values, colors } }, updatedAt })
 *   values: displayed cell text; colors: font colours of the date columns
 *   (B, I, P, W): blue #0070c0 = MVM (DM 特價), purple #7030a0 = IRC (臨時特價).
 *
 * GET ?action=add&start=2026-12-21&end=2027-01-03&item=994049&type=MVM|IRC
 *      &pw=密碼 [&off=160][&reg=799][&limit=2][&special=1&sale=3799][&weekday=1][&name=首次特價的品名]&callback=fn
 *   → fn({ ok: true, sheet, row, entry }) or fn({ ok: false, error })
 *   Adds one row to the matching FY sheet, in the first block (B–G), at the
 *   right place of its Px section. 品名, 限購 and 原價 come from the item's latest row,
 *   so names are never typed by hand.
 *
 * GET ?action=paid&fy=27&label=P4W1W2&text=夜酵素 膠原錠&pw=…  → replaces「付費 …」of that
 *   header (every copy of it in the sheet); empty text = 付費 無. Adds the Px headers if missing.
 *
 * GET ?action=note&op=add&start=2026-12-21&end=2027-01-03&l1=…&l2=…&pw=…
 *     ?action=note&op=edit&fy=27&locs=[[row,col,lines,"B|C"],…]&date=12/21-1/3&l1=…&l2=…&pw=…
 *     ?action=note&op=delete&fy=27&locs=[…]&pw=…
 *   Fence / Roadshow / Quad notes, written Fence style: date in B, text in C, second line in C below.
 *   locs: 1-based row, 1-based first column of the block, number of lines, and the first line as
 *   "B|C" so a sheet that changed in the meantime is not overwritten.
 *
 * 藥局排面 (docs/index2.html), stored in the「排面」tab: 位置 | item | 品名.
 * GET ?action=layout                                   → fn({ ok, layout: [[位置, item, 品名, 標示], …], updatedAt })
 * GET ?action=layout&op=add&slot=E5&item=994049[&name=首次的品名]
 *   品名 comes from the item's latest MVM row (FY27 first); notFound when the item has no row and no name.
 * GET ?action=layout&op=delete&slot=E5&item=994049
 * GET ?action=layout&op=flag&slot=E5&flag=MVM|付費|光學|(empty = 取消)   bay colour, one per bay
 * GET ?action=layout&op=swap&slot=E5&to=Z3   swaps everything in two bays (an empty bay = move)
 * GET ?action=layout&op=render   redraws the「Layout」tab from the「排面」tab
 * Only the「排面」and「Layout」tabs are written; the FY MVM tabs are only read (for 品名).
 * Every change (and any hand edit in「排面」) redraws「Layout」: the same floor plan as the page,
 * each bay shows item + 品名, background MVM yellow / 付費 orange / 光學 grey; the bay code is in the cell note.
 */
var NOTE_COLOR = '#38761d';
var DATE_COLS = [1, 8, 15, 22]; // 0-based: B, I, P, W
// Read results are cached this long. Changes made from the web page clear the cache at once,
// and so does any edit typed in the spreadsheet (onEdit below).
var CACHE_SECONDS = 600;

/** Simple trigger: a hand edit in the sheet clears the cache, so the web page shows it on next load. */
/** Sheet menu: 排面 → 重畫 Layout (redraws the「Layout」tab from the「排面」tab). */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('排面').addItem('重畫 Layout', 'redrawLayout').addToUi();
}

function redrawLayout() {
  PropertiesService.getDocumentProperties().deleteProperty('layoutGeo'); // full redraw, structure included
  renderLayout_();
  SpreadsheetApp.getActiveSpreadsheet().toast('Layout 已依「排面」重畫');
}

function onEdit(e) {
  CacheService.getScriptCache().remove('sheets');
  // A hand edit in the「排面」tab is drawn into the「Layout」tab too;
  // typing in a bay of the「Layout」tab writes that bay back to「排面」(so the web page follows).
  try {
    var name = e && e.range && e.range.getSheet().getName();
    if (name === LAYOUT_SHEET) renderLayout_();
    else if (name === LAYOUT_TAB) layoutCellEdit_(e.range);
  } catch (err) {}
}

/** Split a Layout cell's text into products: "item 品名" per line or "/", or the drawn "item⏎品名" form; 「光學」marks the bay. */
function parseLayoutCell_(text) {
  var parts = [], optic = false, pend = '';
  String(text || '').split(/\n|\s\/\s*|\/\s+/).forEach(function (seg) {
    seg = seg.replace(/\s+/g, ' ').trim();
    if (!seg) return;
    if (seg === '光學') { optic = true; return; }
    if (/^\d{4,}$/.test(seg)) { if (pend) parts.push([pend, '']); pend = seg; return; }
    var m = /^(\d{4,})\s+(.+)$/.exec(seg);
    if (m) { if (pend) parts.push([pend, '']); pend = ''; parts.push([m[1], m[2]]); return; }
    if (pend) { parts.push([pend, seg]); pend = ''; }
  });
  if (pend) parts.push([pend, '']);
  return { items: parts, optic: optic };
}

function layoutCellEdit_(range) {
  var sh = range.getSheet(), cell = range.getCell(1, 1);
  var merged = cell.getMergedRanges();
  if (merged.length) cell = merged[0].getCell(1, 1);
  var slot = String(cell.getNote() || '').trim().toUpperCase();
  if (!/^[A-Z]\d{1,2}$/.test(slot)) return;
  var got = parseLayoutCell_(cell.getDisplayValue());
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ls = layoutSheet_(), v = ls.getDataRange().getDisplayValues();
    for (var r = v.length - 1; r >= 1; r--) {
      if (String(v[r][0]).trim().toUpperCase() !== slot || String(v[r][4] || '').trim()) continue;
      if (String(v[r][1]).trim() || String(v[r][3]).trim() === '光學') ls.deleteRow(r + 1);
    }
    if (got.optic) ls.appendRow([slot, '', '', '光學', '']);
    got.items.forEach(function (it) {
      var nm = it[1];
      if (!nm) { var info = latestInfo_(it[0]); nm = info ? info.name : ''; }
      ls.appendRow([slot, '', nm, '', '']);
      ls.getRange(ls.getLastRow(), 2).setNumberFormat('@').setValue(it[0]);
    });
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}
var COLOR = { MVM: '#0070c0', IRC: '#7030a0' };
var PAID_COLOR = { W12: '#006600', W34: '#b94003' };
// SHA-256 of the add password (the password itself is not stored in this public repo).
var PW_SHA256 = '41c991eb6a66242c0454191244278183ce58cf4a6bcd372f799e4b9cc01886af';

function doGet(e) {
  var p = (e && e.parameter) || {};
  var result;
  try {
    result = p.action === 'add' ? addSpecial_(p)
      : p.action === 'paid' ? setPaid_(p)
      : p.action === 'note' ? editNote_(p)
      : p.action === 'promo' ? editPromo_(p)
      : p.action === 'layout' ? (p.op ? editLayout_(p) : readLayout_())
      : readSheets_();
  } catch (err) {
    result = { ok: false, error: String(err && err.message || err) };
  }
  var body = JSON.stringify(result);
  var cb = p.callback;
  if (cb && /^[A-Za-z_$][\w$]*$/.test(cb)) {
    return ContentService.createTextOutput(cb + '(' + body + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

// ---------- read ----------

function readSheets_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('sheets');
  if (hit) return JSON.parse(hit);

  var out = { sheets: {}, updatedAt: new Date().toISOString() };
  mvmSheets_().forEach(function (sh) {
    var range = sh.getDataRange();
    var values = range.getDisplayValues();
    var fonts = range.getFontColors();
    var colors = {};
    for (var r = 0; r < fonts.length; r++) {
      for (var i = 0; i < DATE_COLS.length; i++) {
        var c = DATE_COLS[i];
        var f = (fonts[r][c] || '').toLowerCase();
        if (f && f !== '#000000' && values[r][c] !== '') colors[r + ',' + c] = f;
      }
    }
    values = values.map(function (row) {
      var n = row.length;
      while (n > 0 && row[n - 1] === '') n--;
      return row.slice(0, n);
    });
    while (values.length && values[values.length - 1].length === 0) values.pop();
    out.sheets[sh.getName()] = { values: values, colors: colors };
  });
  try { cache.put('sheets', JSON.stringify(out), CACHE_SECONDS); } catch (err) {}
  return out;
}

function mvmSheets_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheets().filter(function (sh) {
    return /^FY\d+ MVM$/.test(sh.getName());
  });
}

// ---------- add ----------

function pwOk_(p) { return sha256Hex_(String(p.pw || '').trim()) === PW_SHA256; }

function addSpecial_(p) {
  if (!pwOk_(p)) return { ok: false, error: '密碼錯誤' };
  var weekday = p.weekday === '1', special = p.special === '1';
  var start = parseDay_(p.start), end = weekday ? start : parseDay_(p.end);
  var item = String(p.item || '').trim();
  var type = String(p.type || '').toUpperCase();
  if (!start || !end || end < start || !/^\d+$/.test(item) || !COLOR[type]) {
    return { ok: false, error: '請輸入日期 & item' };
  }
  var off = num_(p.off), regIn = num_(p.reg), saleIn = num_(p.sale);
  var limIn = /^[1-9]\d*$/.test(String(p.limit || '').trim()) ? '限' + Number(p.limit) : null;

  // 品名 / 限購 / 原價 come from the item's latest row.
  var info = latestInfo_(item);
  if (!info) {
    // First special for this item: the name is typed once, then found by item from then on.
    var nm = oneLine_(p.name);
    if (!nm) return { ok: false, error: '找不到 item ' + item, notFound: true };
    if (nameWidth_(nm) > 7) return { ok: false, error: '品名限七個中文字內' };
    if (special ? saleIn == null : (off == null || regIn == null)) {
      return { ok: false, error: special ? '首次特價請輸入特價' : '首次特價請輸入折扣及原價' };
    }
    info = { name: nm, limit: '', reg: null, off: null, special: false, sale: null };
  }
  var limit = limIn || info.limit || '';

  var fy = fiscalYear_(start);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('FY' + fy + ' MVM');
  if (!sh) return { ok: false, error: '找不到 FY' + fy + ' MVM 分頁' };

  // 專案價 (chosen, or carried over when 折扣 is blank): typed 特價, else the last 專案價 price.
  var reg = regIn != null ? regIn : info.reg;
  var label, sale = '';
  if (special || (off == null && info.special)) {
    label = info.name + ' 專案價';
    sale = saleIn != null ? saleIn : (info.special && info.sale != null ? info.sale : '');
    if (sale === '') return { ok: false, error: '請輸入專案價的特價' };
    if (regIn == null) reg = null;
  } else {
    if (off == null) off = info.off;
    label = off != null ? info.name + ' -' + off : info.name;
    if (off != null && reg != null) sale = reg - off;
  }
  var dateText = weekday ? '平日限定'
    : (start.getMonth() + 1) + '/' + start.getDate() + '-' + (end.getMonth() + 1) + '/' + end.getDate();

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var row;
  try {
    var period = Math.floor((start - fyStart_(fy)) / 864e5 / 28) + 1;
    var rank = type === 'MVM' ? 0 : 1;
    // 平日限定 has no dates: it goes after the dated specials of its period.
    row = insertRowFor_(sh, period, fy, weekday ? { start: Infinity, end: Infinity, rank: rank } : { start: +start, end: +end, rank: rank });
    var tgt = sh.getRange(row, 2, 1, 6);
    // Copy the cell format of a neighbouring promotion row (below first, else above).
    [row + 1, row - 1].some(function (r) {
      if (r < 1 || !/^\d+$/.test(String(sh.getRange(r, 3).getDisplayValue()))) return false;
      sh.getRange(r, 2, 1, 6).copyTo(tgt, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      return true;
    });
    tgt.setValues([[dateText, Number(item), label, limit, reg == null ? '' : reg, sale]]);
    sh.getRange(row, 2).setFontColor(COLOR[type]);
    setLabel_(sh, row, 2, label);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  CacheService.getScriptCache().remove('sheets');
  return {
    ok: true, sheet: sh.getName(), row: row,
    entry: { date: dateText, item: item, label: label, limit: limit, reg: reg, sale: sale, type: type }
  };
}

/** 品名 cell (third column of the block) with the discount part in red, as in the sheet. */
function setLabel_(sh, row, col, label) {
  var m = /-\s*\d+|-?\s*專案價/.exec(label);
  var rich = SpreadsheetApp.newRichTextValue().setText(label);
  if (m) rich.setTextStyle(m.index, label.length, SpreadsheetApp.newTextStyle().setForegroundColor('#ff0000').build());
  sh.getRange(row, col + 2).setRichTextValue(rich.build());
}

/** Name part of a 品名 cell, without the discount / 專案價. */
function namePart_(lbl) {
  return String(lbl || '').replace(/\s*-?\s*專案價.*$/, '').replace(/\s*-\s*\d+.*$/, '').replace(/\s*-\s*$/, '').trim();
}

/** Width in Chinese characters: letters, digits and symbols count half. */
function nameWidth_(s) {
  var w = 0;
  for (var i = 0; i < s.length; i++) w += s.charCodeAt(i) < 256 ? 0.5 : 1;
  return w;
}

function num_(x) {
  var t = String(x == null ? '' : x).trim().replace(/^-\s*/, '').replace(/,/g, '');
  return /^\d+$/.test(t) ? Number(t) : null;
}

// ---------- 修改 / 刪除特價 ----------

/** Row values for an edited special: [date, item, 品名, 限購, 原價, 特價], all as typed (nothing carried over). */
function promoRow_(p, fy) {
  var weekday = p.weekday === '1', special = p.special === '1';
  var start = parseDay_(p.start), end = weekday ? start : parseDay_(p.end);
  var item = String(p.item || '').trim(), type = String(p.type || '').toUpperCase(), nm = oneLine_(p.name);
  if (!start || !end || end < start || !/^\d+$/.test(item) || !COLOR[type] || !nm) return { error: '請輸入日期、item 及品名' };
  if (fiscalYear_(start) !== fy) return { error: '日期換到另一個年度了，請刪除後重新新增' };
  var off = num_(p.off), reg = num_(p.reg), sale = num_(p.sale);
  var limit = /^[1-9]\d*$/.test(String(p.limit || '').trim()) ? '限' + Number(p.limit) : '';
  var label;
  if (special) {
    if (sale == null) return { error: '請輸入專案價的特價' };
    label = nm + ' 專案價';
  } else {
    label = off != null ? nm + ' -' + off : nm;
    sale = off != null && reg != null ? reg - off : '';
  }
  var dateText = weekday ? '平日限定'
    : (start.getMonth() + 1) + '/' + start.getDate() + '-' + (end.getMonth() + 1) + '/' + end.getDate();
  return { type: type, values: [dateText, Number(item), label, limit, reg == null ? '' : reg, sale == null ? '' : sale] };
}

/**
 * GET ?action=promo&op=rename|delete|update&fy=27&locs=[[row,col,"date|item|品名"],…][&name=…]&pw=…
 * rename keeps the discount part (-200, 專案價) and changes only the name; every copy is changed.
 * update rewrites the whole row in place (every copy) from the same fields as action=add plus name:
 *   start, end, weekday, type, item, name, off | special+sale, reg, limit.
 */
function editPromo_(p) {
  if (!pwOk_(p)) return { ok: false, error: '密碼錯誤' };
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('FY' + Number(p.fy) + ' MVM');
  var locs;
  try { locs = JSON.parse(p.locs || '[]'); } catch (err) { locs = []; }
  if (!sh || !locs.length) return { ok: false, error: '找不到這筆特價' };
  var op = String(p.op || ''), nm = oneLine_(p.name);
  if (op === 'rename' && !nm) return { ok: false, error: '請輸入品名' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    for (var i = 0; i < locs.length; i++) {
      var got = sh.getRange(locs[i][0], locs[i][1], 1, 3).getDisplayValues()[0].map(squash_).join('|');
      if (got !== String(locs[i][2]).split('|').map(squash_).join('|')) {
        return { ok: false, error: '試算表已變動，請重新整理後再試' };
      }
    }
    locs.sort(function (a, b) { return b[0] - a[0]; });
    if (op === 'delete') {
      locs.forEach(function (L) { sh.getRange(L[0], L[1], 1, 7).deleteCells(SpreadsheetApp.Dimension.ROWS); });
    } else if (op === 'update') {
      var u = promoRow_(p, Number(p.fy));
      if (u.error) return { ok: false, error: u.error };
      locs.forEach(function (L) {
        sh.getRange(L[0], L[1], 1, 6).setValues([u.values]);
        sh.getRange(L[0], L[1]).setFontColor(COLOR[u.type]);
        setLabel_(sh, L[0], L[1], u.values[2]);
      });
    } else if (op === 'rename') {
      locs.forEach(function (L) {
        var old = String(L[2]).split('|').slice(2).join('|').trim(), name = namePart_(old);
        var rest = old.slice(old.indexOf(name) + name.length); // " -200", "-330", " 專案價", …
        setLabel_(sh, L[0], L[1], nm + rest);
      });
    } else {
      return { ok: false, error: '不支援的動作' };
    }
    done_();
  } finally {
    lock.releaseLock();
  }
  return { ok: true, sheet: sh.getName() };
}

/**
 * Latest row for this item across all FY MVM sheets: name (without discount),
 * limit, and the latest regular price that is filled in. Blocks run left to
 * right in time (B, I, P, W), then top to bottom.
 */
function latestInfo_(item) {
  var hits = [];
  mvmSheets_().forEach(function (sh) {
    var fy = Number(sh.getName().match(/^FY(\d+)/)[1]);
    var v = sh.getDataRange().getDisplayValues();
    for (var r = 0; r < v.length; r++) {
      for (var i = 0; i < DATE_COLS.length; i++) {
        var c = DATE_COLS[i];
        if (String(v[r][c + 1] || '').trim() !== item) continue;
        var lbl = String(v[r][c + 2] || '').trim();
        var reg = Number(String(v[r][c + 4] || '').replace(/,/g, ''));
        var sale = Number(String(v[r][c + 5] || '').replace(/,/g, ''));
        var m = lbl.match(/-\s*(\d+)/);
        hits.push({ rank: fy * 1e6 + i * 1e4 + r, name: namePart_(lbl) || lbl,
                    limit: String(v[r][c + 3] || '').trim(), reg: reg > 0 ? reg : null,
                    off: m ? Number(m[1]) : null, special: /專案價/.test(lbl),
                    sale: sale > 0 ? sale : null });
      }
    }
  });
  if (!hits.length) return null;
  // The item's latest row wins (latest FY, then blocks left to right, then top to bottom).
  hits.sort(function (a, b) { return b.rank - a.rank; });
  var reg = null;
  for (var k = 0; k < hits.length && reg == null; k++) reg = hits[k].reg;
  var h = hits[0];
  return { name: h.name, limit: h.limit, reg: reg, off: h.off, special: h.special, sale: h.sale };
}

/**
 * Row (1-based) to write into, in column block B–G, inside period P{period}:
 * promotions stay sorted by start date, then the one that ends first, then
 * MVM (blue) before IRC (purple); a new row goes after rows that tie with it.
 * Existing rows are never reordered. Inserts cells in B:H only, so the other blocks
 * (I–O, P–V, W–AC) do not move. Adds PxW1W2 / PxW3W4 headers if missing.
 */
function insertRowFor_(sh, period, fy, key) {
  var s = findSection_(sh, period);
  if (s.startIdx < 0) return addSectionHeaders_(sh, s, period) + 2;
  var row = s.endIdx + 2; // default: just after the section's last row
  var fonts = sh.getRange(1, 2, s.last, 1).getFontColors();
  for (var i = 0; i < s.promoRows.length; i++) {
    var k = rowKey_(s.col[s.promoRows[i]][0], fonts[s.promoRows[i]][0], fy);
    if (compareKey_(key, k) < 0) { row = s.promoRows[i] + 1; break; }
  }
  sh.getRange(row, 2, 1, 7).insertCells(SpreadsheetApp.Dimension.ROWS);
  return row;
}

/** Period P{period} in block B–G: 0-based indexes of its first/last row and of its promotion rows. */
function findSection_(sh, period) {
  var last = Math.max(sh.getLastRow(), 1);
  var col = sh.getRange(1, 2, last, 2).getDisplayValues(); // B, C
  var anyHead = /^P(\d+)W/;
  var s = { last: last, col: col, startIdx: -1, endIdx: -1, lastUsed: -1, promoRows: [] };
  for (var r = 0; r < col.length; r++) {
    var b = String(col[r][0]).trim(), c = String(col[r][1]).trim();
    if (b || c) s.lastUsed = r;
    var m = b.match(anyHead);
    if (m) {
      if (Number(m[1]) === period) { if (s.startIdx < 0) s.startIdx = r; s.endIdx = r; }
      else if (s.startIdx >= 0) break;
      continue;
    }
    if (s.startIdx >= 0 && /^\d+$/.test(c)) { s.endIdx = r; s.promoRows.push(r); }
  }
  return s;
}

/** Adds PxW1W2 / PxW3W4 header rows after the last used row; returns the first header's row (1-based). */
function addSectionHeaders_(sh, s, period) {
  var row = s.lastUsed + 2;
  sh.getRange(row, 2, 2, 2).setValues([['P' + period + 'W1W2', '付費 無'], ['P' + period + 'W3W4', '付費 無']]);
  sh.getRange(row, 3).setFontColor(PAID_COLOR.W12);
  sh.getRange(row + 1, 3).setFontColor(PAID_COLOR.W34);
  return row;
}

// ---------- 付費 ----------

function setPaid_(p) {
  if (!pwOk_(p)) return { ok: false, error: '密碼錯誤' };
  var label = String(p.label || '').trim(), m = /^P(\d+)W([13])W([24])$/.exec(label);
  var fy = Number(p.fy);
  var sh = fy && SpreadsheetApp.getActiveSpreadsheet().getSheetByName('FY' + fy + ' MVM');
  if (!m || !sh) return { ok: false, error: '找不到這個期別' };
  var text = '付費 ' + (oneLine_(p.text) || '無');
  var color = m[2] === '1' ? PAID_COLOR.W12 : PAID_COLOR.W34;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var cells = findLabel_(sh, label);
    if (!cells.length) {
      var s = findSection_(sh, Number(m[1]));
      if (s.startIdx >= 0) return { ok: false, error: '試算表裡找不到 ' + label };
      addSectionHeaders_(sh, s, Number(m[1]));
      cells = findLabel_(sh, label);
    }
    cells.forEach(function (rc) { sh.getRange(rc[0], rc[1] + 1).setValue(text).setFontColor(color); });
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  CacheService.getScriptCache().remove('sheets');
  return { ok: true, sheet: sh.getName(), label: label, text: text };
}

/** [row, col] (1-based) of every header cell equal to label, in any block. */
function findLabel_(sh, label) {
  var v = sh.getDataRange().getDisplayValues(), out = [];
  for (var r = 0; r < v.length; r++) {
    for (var i = 0; i < DATE_COLS.length; i++) {
      if (String(v[r][DATE_COLS[i]] || '').trim() === label) out.push([r + 1, DATE_COLS[i] + 1]);
    }
  }
  return out;
}

// ---------- 備註 (Fence / Roadshow / Quad) ----------

function editNote_(p) {
  if (!pwOk_(p)) return { ok: false, error: '密碼錯誤' };
  var op = String(p.op || '');
  var l1 = oneLine_(p.l1), l2 = oneLine_(p.l2);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (op === 'add') {
      var start = parseDay_(p.start), end = parseDay_(p.end);
      if (!start || !end || end < start || !l1) return { ok: false, error: '請輸入日期 & 內容' };
      if (end - start > 120 * 864e5) return { ok: false, error: '日期錯誤，請輸入像 12/21-1/3 的起迄日（迄日不能早於起日）' };
      var fy = fiscalYear_(start);
      var sh = ss.getSheetByName('FY' + fy + ' MVM');
      if (!sh) return { ok: false, error: '找不到 FY' + fy + ' MVM 分頁' };
      var date = (start.getMonth() + 1) + '/' + start.getDate() + '-' + (end.getMonth() + 1) + '/' + end.getDate();
      var period = Math.floor((start - fyStart_(fy)) / 864e5 / 28) + 1;
      var n = l2 ? 2 : 1, s = findSection_(sh, period), row;
      if (s.startIdx < 0) {
        row = addSectionHeaders_(sh, s, period) + 2;
      } else {
        // After the headers and earlier notes, before the first special.
        row = s.promoRows.length ? s.promoRows[0] + 1 : s.endIdx + 2;
        sh.getRange(row, 2, n, 7).insertCells(SpreadsheetApp.Dimension.ROWS);
      }
      writeNote_(sh, row, 2, n, date, l1, l2);
      done_();
      return { ok: true, sheet: sh.getName(), row: row };
    }

    var sh2 = ss.getSheetByName('FY' + Number(p.fy) + ' MVM');
    var locs;
    try { locs = JSON.parse(p.locs || '[]'); } catch (err) { locs = []; }
    if (!sh2 || !locs.length) return { ok: false, error: '找不到這則備註' };
    // Check every copy first: the sheet may have changed since the page was loaded.
    for (var i = 0; i < locs.length; i++) {
      var L = locs[i], got = sh2.getRange(L[0], L[1], 1, 2).getDisplayValues()[0];
      if (squash_(got[0]) + '|' + squash_(got[1]) !== squash_(String(L[3]).split('|')[0]) + '|' + squash_(String(L[3]).split('|').slice(1).join('|'))) {
        return { ok: false, error: '試算表已變動，請重新整理後再試' };
      }
    }
    locs.sort(function (a, b) { return b[0] - a[0]; }); // bottom first, so rows above stay put
    if (op === 'delete') {
      locs.forEach(function (L) { sh2.getRange(L[0], L[1], L[2], 7).deleteCells(SpreadsheetApp.Dimension.ROWS); });
      done_();
      return { ok: true, sheet: sh2.getName() };
    }
    if (op !== 'edit') return { ok: false, error: '不支援的動作' };
    var d = String(p.date || '').trim();
    if (!l1) return { ok: false, error: '請輸入日期 & 內容' };
    if (d && !noteDateOk_(d, Number(p.fy))) return { ok: false, error: '日期錯誤，請輸入像 12/21-1/3 的起迄日（迄日不能早於起日）' };
    var want = l2 ? 2 : 1;
    locs.forEach(function (L) {
      var row = L[0], col = L[1], have = Math.max(1, Number(L[2]) || 1);
      if (want > have) sh2.getRange(row + have, col, want - have, 7).insertCells(SpreadsheetApp.Dimension.ROWS);
      if (want < have) sh2.getRange(row + want, col, have - want, 7).deleteCells(SpreadsheetApp.Dimension.ROWS);
      writeNote_(sh2, row, col, want, d, l1, l2);
    });
    done_();
    return { ok: true, sheet: sh2.getName() };
  } finally {
    lock.releaseLock();
  }
}

/** Fence style: date in the block's first column, text in the second; without a date the text stays in the first. */
function writeNote_(sh, row, col, n, date, l1, l2) {
  var vals = date ? [[date, l1], ['', l2]] : [[l1, ''], [l2, '']];
  var rng = sh.getRange(row, col, n, 2);
  rng.setValues(vals.slice(0, n)).setFontColor('#000000');
  if (date) sh.getRange(row, col).setFontColor(NOTE_COLOR);
}

/** "12/21-1/3": real dates, end on or after start (a later month number than the start's means the same year). */
function noteDateOk_(d, fy) {
  var m = /^(\d{1,2})\/(\d{1,2})-(?:(\d{1,2})\/)?(\d{1,2})$/.exec(d);
  if (!m || !fy) return false;
  var k = rowKey_(d, '', fy), sm = Number(m[1]), sd = Number(m[2]), em = m[3] ? Number(m[3]) : sm, ed = Number(m[4]);
  var s = new Date(k.start), e = new Date(k.end);
  return s.getMonth() === sm - 1 && s.getDate() === sd && e.getMonth() === em - 1 && e.getDate() === ed &&
    k.end >= k.start && k.end - k.start <= 120 * 864e5;
}

function done_() {
  SpreadsheetApp.flush();
  CacheService.getScriptCache().remove('sheets');
}

function oneLine_(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, 200); }
function squash_(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

/** Sort key of a sheet row: "11/30-12/6" + date font colour. Undated rows (平日限定) sort last. */
function rowKey_(text, color, fy) {
  var m = /^(\d{1,2})\/(\d{1,2})-(?:(\d{1,2})\/)?(\d{1,2})/.exec(String(text || '').trim());
  var rank = { '#0070c0': 0, '#7030a0': 1 }[String(color || '').toLowerCase()];
  if (rank === undefined) rank = 2;
  if (!m) return { start: Infinity, end: Infinity, rank: rank };
  var sm = Number(m[1]), sd = Number(m[2]), em = m[3] ? Number(m[3]) : sm, ed = Number(m[4]);
  var sy = 2000 + fy - ((sm >= 9 || (sm === 8 && sd >= 25)) ? 1 : 0);
  var ey = em < sm ? sy + 1 : sy;
  return { start: +new Date(sy, sm - 1, sd), end: +new Date(ey, em - 1, ed), rank: rank };
}

function compareKey_(a, b) {
  if (a.start !== b.start) return a.start < b.start ? -1 : 1;
  if (a.end !== b.end) return a.end < b.end ? -1 : 1;
  return a.rank - b.rank;
}

function sha256Hex_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function parseDay_(s) {
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || ''));
  if (!m) return null;
  var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}

/** Fiscal year starts on the Monday closest to 1 Sep (FY26: 2025-09-01, FY27: 2026-08-31). */
function fyStart_(fy) {
  var s = new Date(2000 + fy - 1, 8, 1);
  var w = (s.getDay() + 6) % 7;
  s.setDate(s.getDate() + (w <= 3 ? -w : 7 - w));
  return s;
}

function fiscalYear_(d) {
  var fy = d.getFullYear() - 2000 + 1;
  return d >= fyStart_(fy) ? fy : fy - 1;
}

// ---------- 藥局排面 ----------
// Only the「排面」tab is read or written here: the FY MVM tabs (specials) are never changed.

var LAYOUT_SHEET = '排面';
var LAYOUT_FLAGS = ['MVM', '付費', '光學'];

function layoutSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(LAYOUT_SHEET);
  if (!sh) {
    sh = ss.insertSheet(LAYOUT_SHEET);
    sh.getRange(1, 1, 1, 5).setValues([['位置', 'item', '品名', '標示', '範圍']]);
    sh.setFrozenRows(1);
  }
  if (sh.getMaxColumns() < 5) sh.insertColumnsAfter(sh.getMaxColumns(), 5 - sh.getMaxColumns());
  if (!sh.getRange(1, 4).getValue()) sh.getRange(1, 4).setValue('標示');
  if (!sh.getRange(1, 5).getValue()) { sh.getRange(1, 5).setValue('範圍'); sh.getRange('E:E').setNumberFormat('@'); }
  return sh;
}

/** Rows: [位置, item, 品名, 標示, 範圍]. A product row has an item; a bay's colour (MVM / 付費 / 光學) is a row with only 標示;
 *  a Fence bay (C1, C2…) is a row with 範圍 "x,y,w,h" (grid units), its name in 品名 and 標示「標籤」for a text-only label. */
function readLayout_() {
  var v = layoutSheet_().getDataRange().getDisplayValues();
  var rows = [];
  for (var r = 1; r < v.length; r++) {
    var slot = String(v[r][0] || '').trim(), item = String(v[r][1] || '').trim(), flag = String(v[r][3] || '').trim(), geo = String(v[r][4] || '').trim();
    if (slot && (item || flag || geo)) rows.push([slot, item, String(v[r][2] || '').trim(), flag, geo]);
  }
  return { ok: true, layout: rows, updatedAt: new Date().toISOString() };
}

function editLayout_(p) {
  // No password for 排面 (only the「排面」and「Layout」tabs change); 藥局專用's MVM password is unchanged.
  var slot = String(p.slot || '').trim().toUpperCase(), item = String(p.item || '').trim();
  if (!/^[A-Z]\d{1,2}$/.test(slot)) return { ok: false, error: '位置錯誤' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = layoutSheet_();
    var v = sh.getDataRange().getDisplayValues();
    var rowOf = function (test) {
      for (var r = 1; r < v.length; r++) if (String(v[r][0]).trim().toUpperCase() === slot && test(v[r])) return r + 1;
      return -1;
    };
    if (p.op === 'render') return syncLayout_({ ok: true });
    if (p.op === 'swap') {
      // Long-press move: every row of bay A goes to B and B to A (products and colour).
      var to = String(p.to || '').trim().toUpperCase();
      if (!/^[A-Z]\d{1,2}$/.test(to)) return { ok: false, error: '位置錯誤' };
      if (to !== slot && v.length > 1) {
        var col = sh.getRange(2, 1, v.length - 1, 1).getValues();
        col.forEach(function (c, i) {
          if (String(v[i + 1][4] || '').trim()) return; // a Fence bay's own position row stays
          var k = String(c[0]).trim().toUpperCase();
          if (k === slot) c[0] = to; else if (k === to) c[0] = slot;
        });
        sh.getRange(2, 1, col.length, 1).setValues(col);
        SpreadsheetApp.flush();
      }
      return syncLayout_({ ok: true });
    }
    if (p.op === 'flag') {
      var flag = String(p.flag || '').trim();
      if (flag && LAYOUT_FLAGS.indexOf(flag) < 0) return { ok: false, error: '不支援的標示' };
      // one colour per bay: remove the old one(s), bottom first
      for (var r = v.length - 1; r >= 1; r--) {
        if (String(v[r][0]).trim().toUpperCase() === slot && !String(v[r][1]).trim() && String(v[r][3]).trim() && !String(v[r][4] || '').trim()) sh.deleteRow(r + 1);
      }
      if (flag) sh.appendRow([slot, '', '', flag]);
      SpreadsheetApp.flush();
      return syncLayout_({ ok: true });
    }
    if (p.op === 'geo') {
      // Fence free planning: one position row per bay; deleting a bay removes its products and colour too.
      if (!/^C\d{1,2}$/.test(slot)) return { ok: false, error: '只有 Fence 可以自由規劃' };
      if (p.del) {
        for (var r = v.length - 1; r >= 1; r--) if (String(v[r][0]).trim().toUpperCase() === slot) sh.deleteRow(r + 1);
      } else {
        var geo = String(p.geo || '').trim();
        if (!/^\d+,\d+,\d+,\d+$/.test(geo)) return { ok: false, error: '範圍錯誤' };
        var gname = oneLine_(p.name).slice(0, 30), kind = p.kind === '標籤' ? '標籤' : '';
        var gr = rowOf(function (row) { return !!String(row[4] || '').trim(); });
        if (gr > 0) sh.getRange(gr, 3, 1, 3).setValues([[gname, kind, geo]]);
        else {
          sh.appendRow([slot, '', gname, kind, geo]);
          gr = sh.getLastRow();
        }
        sh.getRange(gr, 5).setNumberFormat('@').setValue(geo);
      }
      SpreadsheetApp.flush();
      return syncLayout_({ ok: true });
    }
    if (!/^\d+$/.test(item)) return { ok: false, error: '請輸入 item' };
    var at = rowOf(function (row) { return String(row[1]).trim() === item; });
    if (p.op === 'add') {
      if (at > 0) return { ok: false, error: 'item ' + item + ' 已在 ' + slot };
      // The page sends the 品名 it already looked up (same latest-row rule), so the MVM tabs are only scanned without it.
      var name = oneLine_(p.name);
      if (!name) { var info = latestInfo_(item); name = info ? info.name : ''; }
      if (!name) return { ok: false, error: '找不到 item ' + item, notFound: true };
      if (nameWidth_(name) > 30) return { ok: false, error: '品名太長' };
      sh.appendRow([slot, item, name, '']);
      sh.getRange(sh.getLastRow(), 2).setNumberFormat('@').setValue(item);
      SpreadsheetApp.flush();
      return syncLayout_({ ok: true, slot: slot, item: item, name: name });
    }
    if (p.op === 'delete') {
      if (at < 0) return { ok: false, error: '試算表已變動，請重新整理後再試' };
      sh.deleteRow(at);
      SpreadsheetApp.flush();
      return syncLayout_({ ok: true });
    }
    return { ok: false, error: '不支援的動作' };
  } finally {
    lock.releaseLock();
  }
}

// ---------- 「Layout」tab: drawn from「排面」 ----------

var LAYOUT_TAB = 'Layout';
var LAYOUT_BG = { 'MVM': '#fff27a', '付費': '#f8cba8', '光學': '#d9d9d9' };
// Generated by scripts/layout_geo.py from the page's rack geometry (web/layout.html). Rows/columns are 1-based.
// BEGIN LAYOUT_GEO
var LAYOUT_GEO = {"xs":[27,63,99,135,171,207,243,279,315,351,387,423,459,531,567,603,640,711,784,871,953,1035,1117,1190,1222,1294,1366,1438,1452,1488,1500,1572],"ys":[13,120,170,220,270,302,349,373,396,444,455,491,515,527,538,563,586,599,611,635,658,671,681,705,743,751,779,798,815,821,845,851,887],"cols":[12,40,40,40,40,40,40,40,40,40,40,40,40,79,40,40,41,78,80,96,90,90,90,80,35,79,79,79,15,40,13,79],"rows":[8,107,50,50,50,32,47,24,23,48,16,36,24,16,16,25,23,16,16,24,23,16,16,24,38,16,28,19,17,16,24,16,36],"slots":[["A1",3,4,3,7],["A2",3,8,3,11],["A3",4,4,4,7],["A4",4,8,4,11],["A5",5,4,5,7],["A6",5,8,5,9],["A7",5,10,5,11],["A8",5,12,5,16],["A9",3,2,4,3],["B1",7,4,10,5],["B2",7,6,10,7],["B3",7,8,10,9],["B4",7,10,10,11],["B5",7,12,10,13],["B6",7,14,10,14],["B7",7,15,10,16],["B8",7,2,10,3],["D1",3,19,5,19],["D2",3,20,3,21],["D3",3,22,3,23],["D4",4,20,4,21],["D5",4,22,4,23],["D6",5,20,5,20],["D7",5,21,5,21],["D8",5,22,5,22],["D9",5,23,5,23],["D10",3,24,5,24],["E1",7,18,10,18],["E2",11,18,17,18],["E3",7,19,7,19],["E4",7,20,7,20],["E5",7,21,7,21],["E6",7,22,7,22],["E7",7,23,7,23],["E8",8,19,9,19],["E9",8,20,9,23],["E10",10,19,10,19],["E11",10,20,10,23],["E12",11,19,12,19],["E13",11,20,12,23],["E14",13,19,15,19],["E15",13,20,15,23],["E16",16,19,17,19],["E17",16,20,17,20],["E18",16,21,17,21],["E19",16,22,17,22],["E20",16,23,17,23],["E21",7,24,10,24],["E22",11,24,17,24],["F1",20,18,26,18],["F2",27,18,33,18],["F3",20,19,21,19],["F4",20,20,21,20],["F5",20,21,21,21],["F6",20,22,21,22],["F7",20,23,21,23],["F8",22,19,24,19],["F9",22,20,24,23],["F10",25,19,26,19],["F11",25,20,26,23],["F12",27,19,28,19],["F13",27,20,28,23],["F14",29,19,31,19],["F15",29,20,31,23],["F16",32,19,33,19],["F17",32,20,33,20],["F18",32,21,33,21],["F19",32,22,33,22],["F20",32,23,33,23],["F21",20,24,26,24],["F22",27,24,33,24],["G1",2,26,2,26],["G2",2,27,2,27],["G3",2,28,2,28],["G4",3,26,5,26],["G5",3,27,5,27],["G6",3,28,5,28],["H1",7,26,10,26],["H2",7,27,10,27],["H3",7,28,10,28],["H4",11,26,17,26],["H5",11,27,17,27],["H6",11,28,17,28],["I1",20,26,26,26],["I2",20,27,26,27],["I3",20,28,26,28],["I4",27,26,33,26],["I5",27,27,33,27],["I6",27,28,33,28],["Z1",13,14,16,14],["Z2",13,15,16,16],["Z3",17,14,20,14],["Z4",17,15,20,16],["Z5",21,14,24,14],["Z6",21,15,24,16],["Z7",25,14,27,14],["Z8",25,15,27,16],["Y1",2,32,2,32],["Y2",3,32,3,32],["Y3",4,32,4,32],["Y4",5,32,5,32],["Y5",7,32,8,32],["Y6",9,32,10,32],["Y7",11,32,13,32],["Y8",14,32,17,32],["Y9",20,32,23,32],["Y10",24,32,26,32],["Y11",27,32,30,32],["Y12",31,32,33,32]],"fixed":[["case",3,12,4,14,"玻璃展示櫃"],["case",2,16,4,16,""],["aisle",7,30,17,30,"中央走道"]],"fence":{"c":[2,3,4,5,6,7,8,9,10,11,12,13,14],"r":[12,13,15,17,19,21,23,25,26,28,30,33,34]},"v":"beecf3d8dd"};
// END LAYOUT_GEO

/** After a change: redraw「Layout」and send back the whole 排面 list, so the page needs no second request. */
function syncLayout_(res) {
  try { renderLayout_(); } catch (err) { res.layoutError = String(err && err.message || err); }
  if (res.ok) res.layout = readLayout_().layout;
  return res;
}

/** Fence bays as [id, r1, c1, r2, c2, isLabel] sheet cells, from rows [C#, '', name, 標籤?, "x,y,w,h"]. */
function layoutFence_(lay, F) {
  var nC = F.c.length - 1, nR = F.r.length - 1, out = [];
  lay.forEach(function (row) {
    var m = /^(\d+),(\d+),(\d+),(\d+)$/.exec(row[4] || '');
    if (!m || !/^C\d{1,2}$/i.test(row[0])) return;
    var x = +m[1], y = +m[2], w = +m[3], h = +m[4];
    if (w < 1 || h < 1 || x + w > nC || y + h > nR) return;
    out.push([row[0].toUpperCase(), F.r[y], F.c[x], F.r[y + h] - 1, F.c[x + w] - 1, row[3] === '標籤']);
  });
  return out;
}

function renderLayout_() {
  var G = LAYOUT_GEO, ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(LAYOUT_TAB) || ss.getSheetByName('Layout(空白)');
  if (!sh) sh = ss.insertSheet(LAYOUT_TAB);
  if (sh.getName() !== LAYOUT_TAB) sh.setName(LAYOUT_TAB);
  var nR = G.rows.length, nC = G.cols.length;
  var props = PropertiesService.getDocumentProperties();

  if (props.getProperty('layoutGeo') !== G.v) {
    // Floor plan structure: only redrawn when the geometry changes.
    sh.clear();
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart();
    if (sh.getMaxColumns() < nC) sh.insertColumnsAfter(sh.getMaxColumns(), nC - sh.getMaxColumns());
    if (sh.getMaxRows() < nR) sh.insertRowsAfter(sh.getMaxRows(), nR - sh.getMaxRows());
    G.cols.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
    G.rows.forEach(function (h, i) { sh.setRowHeight(i + 1, h); });
    sh.setHiddenGridlines(true);
    sh.getRange(1, 1, nR, nC).setWrap(true).setHorizontalAlignment('center').setVerticalAlignment('middle')
      .setFontSize(9).setFontColor('#000000');
    G.slots.forEach(function (s) {
      var r = sh.getRange(s[1], s[2], s[3] - s[1] + 1, s[4] - s[2] + 1);
      if (r.getNumRows() > 1 || r.getNumColumns() > 1) r.merge();
      r.setBorder(true, true, true, true, null, null, '#000000', SpreadsheetApp.BorderStyle.SOLID);
      sh.getRange(s[1], s[2]).setNote(s[0]);
    });
    G.fixed.forEach(function (f) {
      var r = sh.getRange(f[1], f[2], f[3] - f[1] + 1, f[4] - f[2] + 1);
      if (r.getNumRows() > 1 || r.getNumColumns() > 1) r.merge();
      if (f[0] === 'case') r.setFontColor('#ffffff').setFontWeight('bold');
      if (f[0] === 'aisle') r.setFontColor('#ffffff').setFontWeight('bold').setVerticalText(true);
    });
    props.setProperty('layoutGeo', G.v);
    props.deleteProperty('layoutFence');
  }

  // Fence (free planning): its bays come from the 排面 rows with 範圍, so this part is redrawn when they change.
  var lay = readLayout_().layout, F = G.fence, fence = layoutFence_(lay, F);
  var fKey = JSON.stringify(fence);
  if (props.getProperty('layoutFence') !== fKey) {
    var reg = sh.getRange(F.r[0], F.c[0], F.r[F.r.length - 1] - F.r[0], F.c[F.c.length - 1] - F.c[0]);
    reg.breakApart();
    reg.setBorder(false, false, false, false, false, false).clearNote();
    fence.forEach(function (b) {
      var r = sh.getRange(b[1], b[2], b[3] - b[1] + 1, b[4] - b[2] + 1);
      if (r.getNumRows() > 1 || r.getNumColumns() > 1) r.merge();
      if (!b[5]) r.setBorder(true, true, true, true, null, null, '#000000', SpreadsheetApp.BorderStyle.SOLID);
      sh.getRange(b[1], b[2]).setNote(b[0]);
    });
    props.setProperty('layoutFence', fKey);
  }

  // Contents: one [values, backgrounds] grid, written in two calls.
  var vals = [], bgs = [];
  for (var i = 0; i < nR; i++) {
    vals.push(new Array(nC).fill(''));
    bgs.push(new Array(nC).fill('#ffffff'));
  }
  var paint = function (r1, c1, r2, c2, bg) {
    for (var r = r1; r <= r2; r++) for (var c = c1; c <= c2; c++) bgs[r - 1][c - 1] = bg;
  };
  G.fixed.forEach(function (f) {
    vals[f[1] - 1][f[2] - 1] = f[5];
    if (f[0] === 'case') paint(f[1], f[2], f[3], f[4], '#e31837');
    if (f[0] === 'aisle') paint(f[1], f[2], f[3], f[4], '#8a6d3b');
  });
  var bySlot = {}, names = {};
  lay.forEach(function (row) {
    if (row[4]) { names[row[0].toUpperCase()] = row[2]; return; }
    (bySlot[row[0].toUpperCase()] = bySlot[row[0].toUpperCase()] || []).push(row);
  });
  G.slots.concat(fence).forEach(function (s) {
    var rows = bySlot[s[0]] || [], flag = '', lines = [];
    rows.forEach(function (row) {
      if (row[1]) lines.push(row[1] + '\n' + row[2]);
      else if (LAYOUT_BG[row[3]]) flag = row[3];
    });
    if (flag === '光學') lines.unshift('光學');
    if (names[s[0]]) lines.unshift(names[s[0]]);
    vals[s[1] - 1][s[2] - 1] = lines.join('\n');
    paint(s[1], s[2], s[3], s[4], flag ? LAYOUT_BG[flag] : '#ffffff');
  });
  var all = sh.getRange(1, 1, nR, nC);
  all.setNumberFormat('@').setValues(vals);
  all.setBackgrounds(bgs);
  SpreadsheetApp.flush();
}
