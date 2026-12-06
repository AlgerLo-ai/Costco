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
 *      &pw=密碼 [&off=160][&reg=799][&limit=2]&callback=fn
 *   → fn({ ok: true, sheet, row, entry }) or fn({ ok: false, error })
 *   Adds one row to the matching FY sheet, in the first block (B–G), at the
 *   end of its Px section. 品名, 限購 and 原價 come from the item's latest row,
 *   so names are never typed by hand.
 */
var DATE_COLS = [1, 8, 15, 22]; // 0-based: B, I, P, W
var COLOR = { MVM: '#0070c0', IRC: '#7030a0' };
var PAID_COLOR = { W12: '#006600', W34: '#b94003' };
// SHA-256 of the add password (the password itself is not stored in this public repo).
var PW_SHA256 = '41c991eb6a66242c0454191244278183ce58cf4a6bcd372f799e4b9cc01886af';

function doGet(e) {
  var p = (e && e.parameter) || {};
  var result;
  try {
    result = p.action === 'add' ? addSpecial_(p) : readSheets_();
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
  try { cache.put('sheets', JSON.stringify(out), 30); } catch (err) {}
  return out;
}

function mvmSheets_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheets().filter(function (sh) {
    return /^FY\d+ MVM$/.test(sh.getName());
  });
}

// ---------- add ----------

function addSpecial_(p) {
  if (sha256Hex_(String(p.pw || '').trim()) !== PW_SHA256) return { ok: false, error: '密碼錯誤' };
  var start = parseDay_(p.start), end = parseDay_(p.end);
  var item = String(p.item || '').trim();
  var type = String(p.type || '').toUpperCase();
  if (!start || !end || end < start || !/^\d+$/.test(item) || !COLOR[type]) {
    return { ok: false, error: '請輸入日期 & item' };
  }
  var offTxt = String(p.off || '').trim().replace(/^-\s*/, '');
  var off = /^\d+$/.test(offTxt) ? Number(offTxt) : null;
  var regIn = /^\d+$/.test(String(p.reg || '').trim()) ? Number(p.reg) : null;
  var limIn = /^[1-9]\d*$/.test(String(p.limit || '').trim()) ? '限' + Number(p.limit) : null;

  var info = latestInfo_(item);
  if (!info) return { ok: false, error: '請輸入日期 & item' };
  var limit = limIn || info.limit || '';

  var fy = fiscalYear_(start);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('FY' + fy + ' MVM');
  if (!sh) return { ok: false, error: '找不到 FY' + fy + ' MVM 分頁' };

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    // Blank 折價 / 原價: carry over the item's latest row (its discount, or 專案價 and its price).
    var reg = regIn != null ? regIn : info.reg;
    var label, sale = '';
    if (off == null && info.special) {
      label = info.name + ' 專案價';
      sale = info.sale != null ? info.sale : '';
      if (regIn == null) reg = null;
    } else {
      if (off == null) off = info.off;
      label = off != null ? info.name + ' -' + off : info.name;
      if (off != null && reg != null) sale = reg - off;
    }
    var dateText = (start.getMonth() + 1) + '/' + start.getDate() + '-' + (end.getMonth() + 1) + '/' + end.getDate();

    var period = Math.floor((start - fyStart_(fy)) / 864e5 / 28) + 1;
    var row = insertRowFor_(sh, period, fy, { start: +start, end: +end, rank: type === 'MVM' ? 0 : 1 });
    var tgt = sh.getRange(row, 2, 1, 6);
    // Copy the cell format of a neighbouring promotion row (below first, else above).
    [row + 1, row - 1].some(function (r) {
      if (r < 1 || !/^\d+$/.test(String(sh.getRange(r, 3).getDisplayValue()))) return false;
      sh.getRange(r, 2, 1, 6).copyTo(tgt, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      return true;
    });
    tgt.setValues([[dateText, Number(item), label, limit, reg == null ? '' : reg, sale]]);
    sh.getRange(row, 2).setFontColor(COLOR[type]);
    var cut = label.indexOf(' -');
    if (cut < 0) cut = label.indexOf(' 專案價');
    var rich = SpreadsheetApp.newRichTextValue().setText(label);
    if (cut >= 0) {
      rich.setTextStyle(cut + 1, label.length,
        SpreadsheetApp.newTextStyle().setForegroundColor('#ff0000').build());
    }
    sh.getRange(row, 4).setRichTextValue(rich.build());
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
        var name = lbl.replace(/\s*-?\s*專案價.*$/, '').replace(/\s*-\s*\d+.*$/, '').replace(/\s*-\s*$/, '').trim();
        var reg = Number(String(v[r][c + 4] || '').replace(/,/g, ''));
        var sale = Number(String(v[r][c + 5] || '').replace(/,/g, ''));
        var m = lbl.match(/-\s*(\d+)/);
        hits.push({ rank: fy * 1e6 + i * 1e4 + r, name: name || lbl,
                    limit: String(v[r][c + 3] || '').trim(), reg: reg > 0 ? reg : null,
                    off: m ? Number(m[1]) : null, special: /專案價/.test(lbl),
                    sale: sale > 0 ? sale : null });
      }
    }
  });
  if (!hits.length) return null;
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
  var last = Math.max(sh.getLastRow(), 1);
  var col = sh.getRange(1, 2, last, 2).getDisplayValues(); // B, C
  var head = new RegExp('^P' + period + 'W');
  var anyHead = /^P(\d+)W/;
  var startIdx = -1, endIdx = -1, lastUsed = -1, promoRows = [];
  for (var r = 0; r < col.length; r++) {
    var b = String(col[r][0]).trim(), c = String(col[r][1]).trim();
    if (b || c) lastUsed = r;
    var m = b.match(anyHead);
    if (m) {
      if (Number(m[1]) === period) { if (startIdx < 0) startIdx = r; endIdx = r; }
      else if (startIdx >= 0 && Number(m[1]) !== period) break;
      continue;
    }
    if (startIdx >= 0 && /^\d+$/.test(c)) { endIdx = r; promoRows.push(r); }
  }
  var row;
  if (startIdx < 0) {
    // No section yet: add the two header rows after the last used row.
    row = lastUsed + 2;
    var hdr = sh.getRange(row, 2, 2, 2);
    hdr.setValues([['P' + period + 'W1W2', '付費 '], ['P' + period + 'W3W4', '付費 ']]);
    sh.getRange(row, 3).setFontColor(PAID_COLOR.W12);
    sh.getRange(row + 1, 3).setFontColor(PAID_COLOR.W34);
    return row + 2;
  }
  row = endIdx + 2; // default: just after the section's last row
  var fonts = sh.getRange(1, 2, last, 1).getFontColors();
  for (var i = 0; i < promoRows.length; i++) {
    var k = rowKey_(col[promoRows[i]][0], fonts[promoRows[i]][0], fy);
    if (compareKey_(key, k) < 0) { row = promoRows[i] + 1; break; }
  }
  sh.getRange(row, 2, 1, 7).insertCells(SpreadsheetApp.Dimension.ROWS);
  return row;
}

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
