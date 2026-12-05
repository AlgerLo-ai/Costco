/**
 * 藥局專用 — live data for the web page (GitHub Pages).
 *
 * Paste this into the「MVM&表單」spreadsheet: Extensions → Apps Script.
 * Deploy → New deployment → Web app
 *   Execute as: Me      Who has access: Anyone
 * Copy the web app URL (ends in /exec) into web/template.html (LIVE_URL).
 *
 * Returns every "FYxx MVM" sheet as
 *   { sheets: { "FY27 MVM": { values: [[...]], colors: { "row,col": "#rrggbb" } } }, updatedAt }
 * values are the displayed cell text; colors are the font colours of the date
 * columns (B, I, P, W): blue #0070c0 = DM 特價, purple #7030a0 = 臨時特價.
 * With ?callback=fn it answers as JSONP so the page can load it with a <script> tag.
 */
var DATE_COLS = [1, 8, 15, 22]; // 0-based: B, I, P, W

function doGet(e) {
  var body = JSON.stringify(readSheets_());
  var cb = e && e.parameter && e.parameter.callback;
  if (cb && /^[A-Za-z_$][\w$]*$/.test(cb)) {
    return ContentService.createTextOutput(cb + '(' + body + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

function readSheets_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('sheets');
  if (hit) return JSON.parse(hit);

  var out = { sheets: {}, updatedAt: new Date().toISOString() };
  SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (!/^FY\d+ MVM$/.test(name)) return;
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
    // Trim trailing empty cells to keep the response small.
    values = values.map(function (row) {
      var n = row.length;
      while (n > 0 && row[n - 1] === '') n--;
      return row.slice(0, n);
    });
    while (values.length && values[values.length - 1].length === 0) values.pop();
    out.sheets[name] = { values: values, colors: colors };
  });
  try { cache.put('sheets', JSON.stringify(out), 30); } catch (err) {} // 30 s; skip if too large
  return out;
}
