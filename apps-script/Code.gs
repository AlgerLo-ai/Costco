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
  PropertiesService.getDocumentProperties().deleteProperty('layoutKey'); // full redraw, structure included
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
  // Bays are found by position (the grid drawn by renderLayout_), so copy / paste cannot mix them up.
  var map = JSON.parse(PropertiesService.getDocumentProperties().getProperty('layoutCells') || '{}');
  var r0 = range.getRow(), c0 = range.getColumn(), txt = range.getDisplayValues(), got = {};
  for (var i = 0; i < txt.length; i++) for (var j = 0; j < txt[i].length; j++) {
    var slot = map[(r0 + i) + ',' + (c0 + j)];
    if (slot) got[slot] = parseLayoutCell_(txt[i][j]);
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (Object.keys(got).length) {
      var ls = layoutSheet_(), v = ls.getDataRange().getDisplayValues(), keep = [];
      for (var r = 1; r < v.length; r++) {
        var row = v[r].slice(0, 5), s = String(row[0]).trim().toUpperCase();
        while (row.length < 5) row.push('');
        if (!s && !row[1] && !row[3] && !row[4]) continue;
        if (got[s] && !String(row[4]).trim() && (String(row[1]).trim() || String(row[3]).trim() === '光學')) continue;
        keep.push(row);
      }
      Object.keys(got).forEach(function (s) {
        if (got[s].optic) keep.push([s, '', '', '光學', '']);
        got[s].items.forEach(function (it) {
          var nm = it[1];
          if (!nm) { var info = latestInfo_(it[0]); nm = info ? info.name : ''; }
          keep.push([s, it[0], nm, '', '']);
        });
      });
      var n = Math.max(v.length - 1, keep.length);
      ls.getRange(2, 1, n, 5).clearContent();
      ls.getRange(2, 2, n, 1).setNumberFormat('@');
      ls.getRange(2, 5, n, 1).setNumberFormat('@');
      if (keep.length) ls.getRange(2, 1, keep.length, 5).setValues(keep);
      SpreadsheetApp.flush();
    }
    renderLayout_(); // tidy the tab again: puts back bay codes a paste covered, drops text pasted outside the bays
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
// Generated by scripts/layout_racks.js from the page's racks (web/layout.html): bay positions in page pixels.
// BEGIN LAYOUT_RACKS
var LAYOUT_RACKS = {"A":{"name":"左上貨架","slots":[["A1",99,120],["A2",243,120],["A3",99,170],["A4",243,170],["A5",99,220],["A6",243,220],["A7",315,220],["A8",387,220],["A9",27,120]]},"B":{"name":"左排","slots":[["B1",99,302],["B2",171,302],["B3",243,302],["B4",315,302],["B5",387,302],["B6",459,302],["B7",531,302],["B8",27,302]]},"C":{"name":"Fence（自由規劃）","slots":[]},"D":{"name":"中上貨架","slots":[["D1",711,120],["D2",784,120],["D3",953,120],["D4",784,170],["D5",953,170],["D6",784,220],["D7",871,220],["D8",953,220],["D9",1035,220],["D10",1117,120]]},"E":{"name":"中排一","slots":[["E1",640,302],["E2",640,444],["E3",712,302],["E4",784,302],["E5",871,302],["E6",953,302],["E7",1035,302],["E8",712,349],["E9",784,349],["E10",712,396],["E11",784,396],["E12",712,444],["E13",784,444],["E14",712,491],["E15",784,491],["E16",712,538],["E17",784,538],["E18",871,538],["E19",953,538],["E20",1035,538],["E21",1117,302],["E22",1117,444]]},"F":{"name":"中排二","slots":[["F1",640,611],["F2",640,751],["F3",712,611],["F4",784,611],["F5",871,611],["F6",953,611],["F7",1035,611],["F8",712,658],["F9",784,658],["F10",712,705],["F11",784,705],["F12",712,751],["F13",784,751],["F14",712,798],["F15",784,798],["F16",712,845],["F17",784,845],["F18",871,845],["F19",953,845],["F20",1035,845],["F21",1117,611],["F22",1117,751]]},"G":{"name":"右上","slots":[["G1",1222,13],["G2",1294,13],["G3",1366,13],["G4",1222,120],["G5",1294,120],["G6",1366,120]]},"H":{"name":"右中","slots":[["H1",1222,302],["H2",1294,302],["H3",1366,302],["H4",1222,444],["H5",1294,444],["H6",1366,444]]},"I":{"name":"右下","slots":[["I1",1222,611],["I2",1294,611],["I3",1366,611],["I4",1222,751],["I5",1294,751],["I6",1366,751]]},"Z":{"name":"暫放區","slots":[["Z1",459,491],["Z2",531,491],["Z3",459,563],["Z4",531,563],["Z5",459,635],["Z6",531,635],["Z7",459,707],["Z8",531,707]]},"Y":{"name":"暫放區（右）","slots":[["Y1",1500,13],["Y2",1500,120],["Y3",1500,170],["Y4",1500,220],["Y5",1500,302],["Y6",1500,373],["Y7",1500,444],["Y8",1500,515],["Y9",1500,611],["Y10",1500,681],["Y11",1500,751],["Y12",1500,821]]}};
// END LAYOUT_RACKS
// Where each rack goes in the「Layout」tab: [rack, block row, block column], like the store floor.
var LAYOUT_PLAN = [['A', 0, 0], ['D', 0, 2], ['G', 0, 3], ['Y', 0, 4],
  ['B', 1, 0], ['E', 1, 2], ['H', 1, 3],
  ['C', 2, 0], ['Z', 2, 1], ['F', 2, 2], ['I', 2, 3]];
var LAYOUT_TALL = { Y: 1 }; // runs down past its block row
var LAYOUT_W = { bay: 120, gap: 14, margin: 10 }, LAYOUT_H = { title: 24, code: 16, bay: 62, gap: 12, margin: 8 };

/** Distinct values (within 4) in order, for turning pixel positions into grid rows/columns. */
function layoutSteps_(vals) {
  var out = [];
  vals.slice().sort(function (a, b) { return a - b; }).forEach(function (v) {
    if (!out.length || v - out[out.length - 1] > 4) out.push(v);
  });
  return out;
}

/**
 * The「Layout」tab as a plain grid, no merged cells: every bay is two cells, its code (grey) above its contents.
 * Returns {nR, nC, cells: [[row, col, kind, slot, rack]], colKind, rowKind} with 1-based rows/columns;
 * kind is title, code, bay or label.
 */
function layoutGrid_(lay) {
  var racks = {};
  Object.keys(LAYOUT_RACKS).forEach(function (id) { racks[id] = { name: LAYOUT_RACKS[id].name, slots: LAYOUT_RACKS[id].slots.slice() }; });
  // Fence bays come from the 排面 rows that have 範圍 (x,y in grid units).
  lay.forEach(function (row) {
    var m = /^(\d+),(\d+),(\d+),(\d+)$/.exec(row[4] || '');
    if (m && /^C\d{1,2}$/i.test(row[0])) racks.C.slots.push([row[0].toUpperCase(), 36 * m[1], 36 * m[2], row[3] === '標籤', row[2]]);
  });
  // Each rack: its bays on a small grid of distinct x / y positions.
  var box = {};
  LAYOUT_PLAN.forEach(function (p) {
    var r = racks[p[0]], xs = layoutSteps_(r.slots.map(function (t) { return t[1]; })), ys = layoutSteps_(r.slots.map(function (t) { return t[2]; }));
    var at = function (lines, v) { for (var i = lines.length - 1; i >= 0; i--) if (v >= lines[i] - 4) return i; return 0; };
    box[p[0]] = {
      w: Math.max(xs.length, 2), h: 1 + 2 * Math.max(ys.length, 1),
      bays: r.slots.map(function (t) { return { slot: t[0], c: at(xs, t[1]), r: at(ys, t[2]), label: !!t[3], name: t[4] || '' }; })
    };
  });
  var colW = [], rowH = [];
  LAYOUT_PLAN.forEach(function (p) {
    var b = box[p[0]];
    colW[p[2]] = Math.max(colW[p[2]] || 0, b.w);
    if (!LAYOUT_TALL[p[0]]) rowH[p[1]] = Math.max(rowH[p[1]] || 0, b.h);
  });
  var col0 = [2], row0 = [2];
  for (var c = 0; c < colW.length; c++) col0[c + 1] = col0[c] + colW[c] + 1;
  for (var r = 0; r < rowH.length; r++) row0[r + 1] = row0[r] + rowH[r] + 1;
  var nC = col0[colW.length] - 1, nR = row0[rowH.length] - 1;
  LAYOUT_PLAN.forEach(function (p) { if (LAYOUT_TALL[p[0]]) nR = Math.max(nR, row0[p[1]] + box[p[0]].h); });
  var colKind = [], rowKind = [], cells = [];
  for (c = 1; c <= nC; c++) colKind[c] = 'gap';
  for (r = 1; r <= nR; r++) rowKind[r] = 'gap';
  colKind[1] = rowKind[1] = 'margin';
  LAYOUT_PLAN.forEach(function (p) {
    var b = box[p[0]], R = row0[p[1]], C = col0[p[2]];
    cells.push([R, C, 'title', '', p[0]]);
    rowKind[R] = rowKind[R] === 'gap' ? 'title' : rowKind[R];
    for (var i = 0; i < b.w; i++) colKind[C + i] = 'bay';
    for (i = 1; i < b.h; i++) if (rowKind[R + i] === 'gap') rowKind[R + i] = i % 2 ? 'code' : 'bay';
    b.bays.forEach(function (y) {
      if (!y.label) cells.push([R + 1 + 2 * y.r, C + y.c, 'code', y.slot, p[0]]);
      cells.push([R + 2 + 2 * y.r, C + y.c, y.label ? 'label' : 'bay', y.slot, p[0], y.name]);
    });
  });
  return { nR: nR, nC: nC, cells: cells, colKind: colKind, rowKind: rowKind };
}

/** After a change: redraw「Layout」and send back the whole 排面 list, so the page needs no second request. */
function syncLayout_(res) {
  try { renderLayout_(); } catch (err) { res.layoutError = String(err && err.message || err); }
  if (res.ok) res.layout = readLayout_().layout;
  return res;
}

function renderLayout_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(LAYOUT_TAB) || ss.getSheetByName('Layout(空白)');
  if (!sh) sh = ss.insertSheet(LAYOUT_TAB);
  if (sh.getName() !== LAYOUT_TAB) sh.setName(LAYOUT_TAB);
  var lay = readLayout_().layout, G = layoutGrid_(lay), nR = G.nR, nC = G.nC;
  var props = PropertiesService.getDocumentProperties();
  var map = {};
  G.cells.forEach(function (x) { if (x[2] === 'bay') map[x[0] + ',' + x[1]] = x[3]; });
  var key = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(G.cells)));

  if (props.getProperty('layoutKey') !== key) {
    // Structure: only when the grid changes (a Fence bay added or moved, a new version of the page's racks).
    sh.clear();
    sh.clearNotes();
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart().setBorder(false, false, false, false, false, false);
    if (sh.getMaxColumns() < nC) sh.insertColumnsAfter(sh.getMaxColumns(), nC - sh.getMaxColumns());
    if (sh.getMaxRows() < nR) sh.insertRowsAfter(sh.getMaxRows(), nR - sh.getMaxRows());
    for (var c = 1; c <= nC; c++) sh.setColumnWidth(c, LAYOUT_W[G.colKind[c]] || LAYOUT_W.gap);
    var r = 1;
    while (r <= nR) { // runs of rows of the same kind in one call
      var k = G.rowKind[r], e = r;
      while (e < nR && G.rowKind[e + 1] === k) e++;
      sh.setRowHeights(r, e - r + 1, LAYOUT_H[k] || LAYOUT_H.gap);
      r = e + 1;
    }
    sh.setHiddenGridlines(true);
    sh.setFrozenRows(0);
    var all = sh.getRange(1, 1, nR, nC);
    all.setNumberFormat('@').setVerticalAlignment('middle').setHorizontalAlignment('center').setFontSize(10).setWrap(true);
    var a1 = function (kind) { return G.cells.filter(function (x) { return x[2] === kind; }).map(function (x) { return sh.getRange(x[0], x[1]).getA1Notation(); }); };
    var bays = a1('bay'), codes = a1('code'), titles = a1('title'), labels = a1('label');
    if (bays.length) sh.getRangeList(bays).setBorder(true, true, true, true, null, null, '#1f3864', SpreadsheetApp.BorderStyle.SOLID);
    if (codes.length) sh.getRangeList(codes).setFontSize(8).setHorizontalAlignment('left').setVerticalAlignment('bottom');
    if (titles.length) sh.getRangeList(titles).setFontWeight('bold').setHorizontalAlignment('left').setWrap(false);
    if (labels.length) sh.getRangeList(labels).setFontWeight('bold').setFontSize(12);
    props.setProperty('layoutKey', key);
  }
  props.setProperty('layoutCells', JSON.stringify(map));

  // Contents, colours and text colours: one grid each.
  var vals = [], bgs = [], fcs = [];
  for (var i = 0; i < nR; i++) { vals.push(new Array(nC).fill('')); bgs.push(new Array(nC).fill('#ffffff')); fcs.push(new Array(nC).fill('#000000')); }
  var bySlot = {};
  lay.forEach(function (row) { if (!row[4]) (bySlot[row[0].toUpperCase()] = bySlot[row[0].toUpperCase()] || []).push(row); });
  G.cells.forEach(function (x) {
    var R = x[0] - 1, C = x[1] - 1;
    if (x[2] === 'title') { vals[R][C] = x[4] + ' ' + LAYOUT_RACKS[x[4]].name; fcs[R][C] = '#1f3864'; return; }
    if (x[2] === 'code') { vals[R][C] = x[3]; fcs[R][C] = '#7f7f7f'; return; }
    if (x[2] === 'label') { vals[R][C] = x[5] || ''; return; }
    var flag = '', lines = [];
    (bySlot[x[3]] || []).forEach(function (row) {
      if (row[1]) lines.push(row[1] + ' ' + row[2]);
      else if (LAYOUT_BG[row[3]]) flag = row[3];
    });
    if (flag === '光學') lines.unshift('光學');
    if (x[5]) lines.unshift(x[5]);
    vals[R][C] = lines.join('\n');
    if (flag) bgs[R][C] = LAYOUT_BG[flag];
  });
  var rng = sh.getRange(1, 1, nR, nC);
  rng.setValues(vals);
  rng.setBackgrounds(bgs);
  rng.setFontColors(fcs);
  SpreadsheetApp.flush();
}
