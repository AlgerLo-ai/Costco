/**
 * 藥局專用 — live data and "新增特價" for the web page (GitHub Pages).
 *
 * Paste this into the「MVM&表單」spreadsheet: Extensions → Apps Script.
 * Deploy → Manage deployments → edit → Version: New version → Deploy
 * (first time: New deployment → Web app, Execute as: Me, Who has access: Anyone).
 *
 * 密碼鎖 (lock_): once the first password is set, everything but the public part of the MVM tabs needs a token, for reading
 * and for writing. The page sends its requests as POST, body = JSON of the parameters below plus token, so no password or
 * token is ever in an address. A GET without parameters keeps answering with the public part; any other GET is refused.
 *
 * GET ?callback=fn
 *   → fn({ sheets: { "FY27 MVM": { values, colors } }, updatedAt, until })
 *   until (yyyy-mm-dd): what starts on that day or later is left out: the P after next and everything behind it.
 *   POST { action: 'mvm', token } → the same with everything in it.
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
 * 藥局排面 (docs/layout.html), stored in the「item」tab: 位置 | item | 品名 (rows with no 位置 only give a 品名; the old「排面」tab is renamed and the old「端架」tab merged in on first use).
 * GET ?action=layout                                   → fn({ ok, layout: [[位置, item, 品名, 標示], …], updatedAt })
 * GET ?action=layout&op=add&slot=E5&item=994049[&name=首次的品名]
 *   品名 comes from the item's latest MVM row (FY27 first); notFound when the item has no row and no name.
 * GET ?action=layout&op=delete&slot=E5&item=994049
 * GET ?action=layout&op=flag&slot=E5&flag=MVM|付費|光學|(empty = 取消)   bay colour, one per bay
 * GET ?action=layout&op=pos&slot=E9&pos=排位 2/4 111111|222222|||333333|   positions in a merged middle bay
 * GET ?action=layout&op=swap&slot=E5&to=Z3   swaps everything in two bays (an empty bay = move)
 * GET ?action=layout2&b=lay|boss&op=…   the same ops (add, delete, flag, pos, swap, geo) on the page's「Layout」/「Layout老闆」tab
 * GET ?action=rack&op=get[&since=rev] → fn({ ok, rev, kv: { key: [t, value], … } }) or { ok, rev, same: true }   貨架 (docs/rack.html)
 * GET ?action=rack&op=put&d=base64 of { key: [t, value], … }   joined key by key, the newer t wins
 * GET ?action=layout&op=render   redraws the「預計排面」tab from the「item」tab
 * Only「item」and the three drawn tabs are written; the FY MVM tabs are only read (for 品名).
 * The drawn tabs「預計排面」,「Layout」and「Layout老闆」show the pages of the same names, linked both ways: the same floor
 * plan as the page, each bay shows item + 品名, background MVM yellow / 付費 orange / 光學 grey; the bay code is in the
 * cell note. There used to be one drawn tab, named「Layout」, with the content of 預計排面: splitTabs_ renames it and
 * copies it twice, once, the first time the page is read after this version is deployed.
 */
var NOTE_COLOR = '#38761d';
var DATE_COLS = [1, 8, 15, 22]; // 0-based: B, I, P, W
// Read results are cached this long. Changes made from the web page clear the cache at once,
// and so does any edit typed in the spreadsheet (onEdit below).
var CACHE_SECONDS = 600;

/** Simple trigger: a hand edit in the sheet clears the cache, so the web page shows it on next load. */
/** Sheet menu: 排面 → 重畫 (writes the drawn tabs again from the data). */
function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu('排面').addItem('重畫預計排面、Layout、Layout老闆', 'redrawLayout').addToUi();
  ui.createMenu('密碼').addItem('設定管理者密碼（產生邀請碼）', 'adminCode').addItem('關閉密碼鎖', 'lockOff').addToUi();
}

function redrawLayout() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var main = readLayout_().layout;
    renderBoard_('main', main, true);   // true: the free area is drawn again too
    if (tabIds_()) {
      var b = boards_(main, true);
      renderBoard_('lay', b.lay.rows, true);
      renderBoard_('boss', b.boss.rows, true);
    }
  } finally {
    lock.releaseLock();
  }
  SpreadsheetApp.getActiveSpreadsheet().toast('已重畫');
}

function onEdit(e) {
  CacheService.getScriptCache().remove('sheets');
  // A hand edit in「item」is drawn into「預計排面」(and goes on to Layout); typing in a bay of a drawn tab
  // writes that bay back to its data, so the web page follows.
  try {
    if (!e || !e.range) return;
    var sh = e.range.getSheet();
    // The phone app has no script menus: anything typed in a tab named「密碼」becomes a new 邀請碼 for the 管理者
    if (sh.getName() === '密碼') { if (e.range.getNumRows() * e.range.getNumColumns() === 1 && e.range.getValue() !== '') e.range.setValue(newAdminCode_()); return; }
    var k = boardOfTab_(sh);
    if (sh.getName() === LAYOUT_SHEET) { renderLayout_(); if (tabIds_()) boards_(readLayout_().layout); }
    else if (k === 'main') layoutCellEdit_(e.range);
    else if (k) boardCellEdit_(k, e.range);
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
    if (pend) { parts.push([pend, seg]); pend = ''; } else parts.push(['', seg]);
  });
  if (pend) parts.push([pend, '']);
  return { items: parts, optic: optic };
}

/** The bays in an edited range: { bay code (or "+x,y,w,h", an empty box of the free area): parsed text }. */
function editedBays_(k, range) {
  // Bays are found by position (LAYOUT_BAYS and the free area), so copy / paste cannot mix them up.
  var map = JSON.parse(PropertiesService.getDocumentProperties().getProperty(tabKey_('layoutCells', k)) || '{}');
  var r0 = range.getRow(), c0 = range.getColumn(), txt = range.getDisplayValues(), got = {};
  for (var i = 0; i < txt.length; i++) for (var j = 0; j < txt[i].length; j++) {
    var slot = map[(r0 + i) + ',' + (c0 + j)];
    if (slot) got[slot] = parseLayoutCell_(txt[i][j]);
  }
  return got;
}

function layoutCellEdit_(range) {
  var got = editedBays_('main', range);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (Object.keys(got).length) {
      var ls = layoutSheet_(), v = ls.getDataRange().getDisplayValues(), keep = [], gone = [];
      for (var r = 1; r < v.length; r++) {
        var row = v[r].slice(0, 5), s = String(row[0]).trim().toUpperCase();
        while (row.length < 5) row.push('');
        if (!s && !row[1] && !row[3] && !row[4]) continue;
        if (got[s] && !String(row[4]).trim() && (String(row[1]).trim() || String(row[3]).trim() === '光學' || String(row[2]).trim() && !String(row[3]).trim())) { gone.push(row); continue; }
        keep.push(row);
      }
      var bayName = {};
      v.forEach(function (row) { if (String(row[4] || '').trim()) bayName[String(row[0]).trim().toUpperCase()] = String(row[2]).trim(); });
      Object.keys(got).forEach(function (s) {
        if (got[s].optic) keep.push([s, '', '', '光學', '']);
        got[s].items.forEach(function (it, k) {
          if (!it[0] && k === 0 && bayName[s] && it[1] === bayName[s]) return; // the free-area bay's own name line
          var nm = it[1];
          if (!nm && it[0]) nm = layoutName_(it[0]);
          keep.push([s, it[0], nm, '', '']);
        });
      });
      // an item taken off its last bay keeps its 品名 in the「item」tab, as on the page
      gone.forEach(function (row) {
        var it = String(row[1]).trim();
        if (it && String(row[2]).trim() && !keep.some(function (x) { return String(x[1]).trim() === it; })) keep.push(['', it, row[2], '', '']);
      });
      var n = Math.max(v.length - 1, keep.length);
      ls.getRange(2, 1, n, 5).clearContent();
      ls.getRange(2, 2, n, 1).setNumberFormat('@');
      ls.getRange(2, 5, n, 1).setNumberFormat('@');
      if (keep.length) ls.getRange(2, 1, keep.length, 5).setValues(keep);
      SpreadsheetApp.flush();
      renderLayout_(); // writes the bays back tidily (and their codes in the notes)
      if (tabIds_()) boards_(readLayout_().layout, true);   // and on to Layout
    }
  } finally {
    lock.releaseLock();
  }
}

/** Typing in a bay of the「Layout」or「Layout老闆」tab: the same as changing it on that page. */
function boardCellEdit_(k, range) {
  var got = editedBays_(k, range);
  if (!Object.keys(got).length) return;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var b = boards_(readLayout_().layout, true), rows = bdCopy_(b[k].rows), names = endcapNames_();
    Object.keys(got).forEach(function (s) {
      var g = got[s];
      if (s.charAt(0) === '+') {
        // an empty box of the free area: something typed there makes it a bay of this board
        if (!g.items.length && !g.optic) return;
        var n = 51;
        while (rows.some(function (row) { return bdSlot_(row) === 'C' + n; })) n++;
        rows.push(['C' + n, '', '', '', s.slice(1)]);
        s = 'C' + n;
      }
      var own = '', seen = {};
      rows = rows.filter(function (row) {
        if (bdSlot_(row) !== s) return true;
        var kind = bdKind_(row);
        if (kind === 'g') own = bdCell_(row, 2);
        return !(kind.charAt(0) === 'p' || (kind === 'f' && (g.optic || bdCell_(row, 3) === '光學')));
      });
      if (g.optic) rows.push([s, '', '', '光學', '']);
      g.items.forEach(function (it, i) {
        if (!it[0] && i === 0 && own && it[1] === own) return; // the free-area bay's own name line
        var row = [s, it[0], it[1] || names[it[0]] || '', '', ''], kind = bdKind_(row);
        if (!seen[kind]) { seen[kind] = 1; rows.push(row); }
      });
    });
    commitBoard_(k, b, rows);
  } finally {
    lock.releaseLock();
  }
}
var COLOR = { MVM: '#0070c0', IRC: '#7030a0' };
var PAID_COLOR = { W12: '#006600', W34: '#b94003' };
// SHA-256 of the old MVM password. It only counts while 密碼鎖 is off.
var PW_SHA256 = '41c991eb6a66242c0454191244278183ce58cf4a6bcd372f799e4b9cc01886af';

function doGet(e) {
  var p = (e && e.parameter) || {};
  return answer_(p, false, p.callback);
}

/** The page's requests: the parameters as JSON in the body (sent as text/plain, so the browser needs no preflight). */
function doPost(e) {
  var got = {}, p = {};
  try { got = JSON.parse(e.postData.contents) || {}; } catch (err) {}
  Object.keys(got).forEach(function (k) { p[k] = got[k] == null ? '' : String(got[k]); });
  return answer_(p, true);
}

/** Every request comes through here. With 密碼鎖 on, only the public part of the MVM tabs is given without a token. */
function route_(p, post) {
  var action = String(p.action || ''), on = lockOn_();
  p.who = on && post ? session_(p.token) : 0;   // always set here, never taken from the request
  if (action === 'lock' && post) return lock_(p);
  if (!action) return on ? publicSheets_() : readSheets_();
  if (on && !p.who) return { ok: false, locked: true, error: '已鎖定，請重新整理網頁' };
  if (p.who > LOCK_SLOTS) return viewOnly_(action, p);
  return action === 'mvm' ? readSheets_()
    : action === 'add' ? addSpecial_(p)
    : action === 'paid' ? setPaid_(p)
    : action === 'note' ? editNote_(p)
    : action === 'promo' ? editPromo_(p)
    : action === 'layout' ? (p.op ? editLayout_(p) : rackFlag_(withBoards_(readLayout_())))
    : action === 'layout2' ? editBoard_(p)
    : action === 'work' ? workList_(p)
    : action === 'rack' ? rack_(p)
    : action === 'otc' ? otc_(p)
    : action === 'endcap' ? addEndcap_(p)
    : action === 'items' ? items_(p)
    : { ok: false, error: '不支援的動作' };
}

// ---------- 只能看 ----------
// A place behind the first four (LOCK_SLOTS) may only look at MVM, 貨架 with OTC, 純補貨 and 工作清單, and change Layout. Everything it may ask
// for is written here; whatever is not, reading or writing, is refused, also an action added later.
function viewOnly_(action, p) {
  var props = PropertiesService.getScriptProperties();
  if (action === 'mvm') return readSheets_();
  if (action === 'layout' && !p.op) return { ok: true, names: viewNames_(props), rack: 1, boards: { lay: boards_(readLayout_().layout).lay.rows }, updatedAt: new Date().toISOString() };
  // Layout they may change too (2026-12-31); what it does to the 端架 of 預計排面 is not shown to them
  if (action === 'layout2' && p.b === 'lay' && p.op) {
    var did = editBoard_(p);
    return did.ok ? { ok: true, boards: { lay: did.boards.lay } } : did;
  }
  if (action === 'work' && p.op === 'get') return { ok: true, lists: { work: readWork_(props, 'work') } };
  if (action === 'otc' && p.op === 'get') return otc_(p);
  if (action === 'rack' && p.op === 'get') {
    var all = rack_(p);
    if (all.kv) all.kv = viewRack_(all.kv);
    return all;
  }
  return { ok: false, view: 1, error: '只能看' };
}

/** 貨架 without what belongs to 待動排面 (work2). Kept there for 貨架 are only the days 現場效期 was typed (MMDD, place 0) and how many stand there (2904=24). */
function viewRack_(kv) {
  var out = {};
  Object.keys(kv).forEach(function (k) {
    var v = kv[k][1];
    if (v === null) return;
    if (/^[a-z]:work2:/.test(k)) {
      if (!/^p:work2:\d{3}:[ABC]0{1,2}$/.test(k) || typeof v !== 'object') return;
      var days = {};
      Object.keys(v).forEach(function (i) {
        var d = Array.isArray(v[i]) ? v[i].filter(function (t) { return /^((0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])|\d{4}m?=\d{1,4})$/.test(t); }) : [];
        if (d.length) days[i] = d;
      });
      if (!Object.keys(days).length) return;
      v = days;
    }
    out[k] = [kv[k][0], v];
  });
  return out;
}

/** The 品名 of what these tabs show; the rest of the「item」tab is 預計排面 and the like. In 補貨 a line may be a name alone. */
function viewNames_(props) {
  var all = endcapNames_(), list = readWork_(props, 'work').data, note = '', seen = {}, out = {};
  try { note = String(JSON.parse(list).note || ''); } catch (err) {}
  var text = list + readWork_(props, 'lay').data + JSON.stringify(viewRack_(lockedRack_(props).kv)) + JSON.stringify(readSheets_().sheets);
  (text.match(/\d+/g) || []).forEach(function (n) { if (n.length >= 5 && n.length <= 7) seen[n] = 1; });
  Object.keys(all).forEach(function (i) { if (seen[i] || note.indexOf(all[i]) >= 0) out[i] = all[i]; });
  return out;
}

function answer_(p, post, cb) {
  var result;
  try {
    result = route_(p, post);
  } catch (err) {
    result = { ok: false, error: String(err && err.message || err) };
  }
  var body = JSON.stringify(result);
  if (cb && /^[A-Za-z_$][\w$]*$/.test(cb)) {
    return ContentService.createTextOutput(cb + '(' + body + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

// ---------- 密碼鎖 ----------
// Ten passwords: place 0 is the 管理者 (the sheet's owner), 1 to 3 are for colleagues who may change everything, 4 to 9 for
// those who may only look (viewOnly_). Kept in the script's properties, which only editors of the spreadsheet can reach, so
// the spreadsheet itself must not be shared for editing with a link.
//   lock    { on, salt, slots: [{ n: name, h: password hash, c: hash of an unused 邀請碼, x: when that code ends } | null, …] }
//   lock_s  the unlocked devices [{ h: hash of the token, d: hash of the device's own number, s: place, e: when it ends }, …];
//           ended ones stay for a while, because a device that was unlocked before is counted apart (see tries_)
//   lock_f  wrong tries of devices never unlocked here, all together: { p: [n, since], c: [n, since] }
// A token works for a day. Only hashes are kept: neither a password nor a token can be read back from here.
var LOCK_DAY = 24 * 3600 * 1000, LOCK_SLOTS = 4, LOCK_VIEWERS = 6;
var LOCK_TRIES = 3, LOCK_WAIT = 600;               // the third wrong try stops a device for ten minutes (seconds)
var LOCK_ALL = 30, LOCK_ALL_WAIT = 3600 * 1000;    // unknown devices together: so many wrong tries in an hour
var CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';   // without I, O, l, o

function getJson_(k) { var t = PropertiesService.getScriptProperties().getProperty(k); return t ? JSON.parse(t) : null; }
function setJson_(k, v) { PropertiesService.getScriptProperties().setProperty(k, JSON.stringify(v)); }
function lockData_() {
  var L = getJson_('lock') || { on: 0, salt: random_(), slots: [] };
  while (L.slots.length < LOCK_SLOTS + LOCK_VIEWERS) L.slots.push(null);
  return L;
}
function lockOn_() { var L = getJson_('lock'); return !!(L && L.on); }
function random_() { return sha256Hex_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()); }
function underLock_(f) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return f(); } finally { lock.releaseLock(); }
}

/** Slow on purpose, and salted. */
function pwHash_(pw, salt) {
  var key = Utilities.newBlob(salt).getBytes(), d = Utilities.newBlob(String(pw)).getBytes();
  for (var i = 0; i < 200; i++) d = Utilities.computeHmacSha256Signature(d, key);
  return Utilities.base64Encode(d);
}

/** 8 to 12 half-width characters, letters and digits both. */
function pwFits_(pw) { return /^[\x21-\x7e]{8,12}$/.test(pw) && /[A-Za-z]/.test(pw) && /\d/.test(pw); }

function newCode_() {
  for (var s = ''; ;) {
    var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, random_(), Utilities.Charset.UTF_8);
    for (var i = 0; i < b.length; i++) {
      var v = b[i] & 255;
      if (v < 240) s += CODE_LETTERS.charAt(v % 48);   // 240 = 5 × 48: every letter as likely as the others
      if (s.length === 5) return s;
    }
  }
}

/** The place (1 to 10, behind LOCK_SLOTS = 只能看) a token belongs to, 0 = none: unknown, ended, or its password is gone. */
function session_(token) {
  if (!/^[0-9a-f]{64}$/.test(String(token || ''))) return 0;
  var h = sha256Hex_(token), s = (getJson_('lock_s') || []).filter(function (x) { return x.h === h && x.e > Date.now(); })[0];
  var o = s && lockData_().slots[s.s];
  return o && o.h ? s.s + 1 : 0;
}

/**
 * Takes one try, before the password is even looked at, so many at the same time do not get more. → the answer to give
 * when there are none left ({ ok: false, error, wait: ms }), or null.
 * Each device: three wrong ones, then ten minutes. A device can be made up, so devices that were never unlocked here also
 * share one limit; one that was unlocked before is not part of it, so a stranger cannot keep the users out.
 */
function tries_(dev, kind) {
  if (!/^[0-9a-f]{32}$/.test(dev)) return { ok: false, error: '請重新整理網頁' };
  return underLock_(function () {
    var cache = CacheService.getScriptCache(), k = 'lk_' + sha256Hex_(dev), c = JSON.parse(cache.get(k) || '[0,0]'), now = Date.now();
    if (c[0] >= LOCK_TRIES) return wait_('試太多次', c[1] + LOCK_WAIT * 1000 - now);
    if (!known_(dev)) {
      var F = getJson_('lock_f') || {}, f = F[kind];
      if (!f || now - f[1] > LOCK_ALL_WAIT) f = [0, now];
      if (f[0] >= LOCK_ALL) return wait_('試太多次', f[1] + LOCK_ALL_WAIT - now);
      f[0]++;
      F[kind] = f;
      setJson_('lock_f', F);
    }
    cache.put(k, JSON.stringify([c[0] + 1, now]), LOCK_WAIT);
    return null;
  });
}
function wait_(what, ms) {
  ms = Math.max(1000, ms);
  return { ok: false, error: what + '，請 ' + Math.ceil(ms / 60000) + ' 分鐘後再試', wait: ms };
}
function known_(dev) { var d = sha256Hex_(dev); return (getJson_('lock_s') || []).some(function (x) { return x.d === d; }); }

/** What to say after a wrong one. The third says how long to wait. */
function wrong_(dev, what) {
  var c = JSON.parse(CacheService.getScriptCache().get('lk_' + sha256Hex_(dev)) || '[0,0]');
  return c[0] >= LOCK_TRIES ? wait_(what, LOCK_WAIT * 1000) : { ok: false, error: what };
}

/** The try was a right one: it does not count, and the device gets a token for a day. The caller holds the lock. */
function letIn_(place, dev, kind) {
  var now = Date.now(), d = sha256Hex_(dev), token = random_(), L = lockData_(), F = getJson_('lock_f');
  CacheService.getScriptCache().remove('lk_' + d);
  if (!known_(dev) && F && F[kind] && F[kind][0] > 0) { F[kind][0]--; setJson_('lock_f', F); }
  var S = (getJson_('lock_s') || []).filter(function (x) { return x.d !== d && x.e > now - 60 * LOCK_DAY; });
  S.push({ h: sha256Hex_(token), d: d, s: place, e: now + LOCK_DAY });
  S.sort(function (a, b) { return b.e - a.e; });
  setJson_('lock_s', S.slice(0, 40));
  return { ok: true, on: 1, token: token, left: LOCK_DAY, name: L.slots[place].n, admin: place === 0, view: place >= LOCK_SLOTS };
}

/** POST { action: 'lock', op: state | open | join | close | change | list | invite | remove, … } */
function lock_(p) {
  var op = p.op, dev = String(p.dev || ''), who = p.who, now = Date.now(), L = lockData_(), got = '', bad;
  if (op === 'state') return { ok: true, on: L.on ? 1 : 0, open: who ? 1 : 0 };

  if (op === 'open') {              // a password → a token
    if (!L.on) return { ok: false, error: '還沒有設定密碼' };
    if ((bad = tries_(dev, 'p'))) return bad;
    got = pwHash_(p.pw, L.salt);
    return underLock_(function () {
      var at = lockData_().slots.map(function (o) { return !!(o && o.h && o.h === got); }).indexOf(true);
      return at < 0 ? wrong_(dev, '密碼錯誤') : letIn_(at, dev, 'p');
    });
  }

  if (op === 'join') {              // an 邀請碼 and one's own password → a token
    if (!pwFits_(p.pw)) return { ok: false, error: '密碼不符合規則' };
    if ((bad = tries_(dev, 'c'))) return bad;
    var code = sha256Hex_(L.salt + String(p.code || ''));
    got = pwHash_(p.pw, L.salt);
    return underLock_(function () {
      L = lockData_();
      var at = L.slots.map(function (o) { return !!(o && o.c && o.c === code && o.x > now); }).indexOf(true);
      if (at < 0) return wrong_(dev, '邀請碼錯誤或已過期');
      if (used_(L, got, at)) return { ok: false, error: '請換一組密碼' };
      L.slots[at] = { n: L.slots[at].n, h: got };
      L.on = 1;
      setJson_('lock', L);
      dropDevices_(at);
      return letIn_(at, dev, 'c');
    });
  }

  if (!who) return { ok: false, locked: true, error: '已鎖定' };
  if (op === 'close') {             // lock this device now
    return underLock_(function () {
      var h = sha256Hex_(p.token);
      setJson_('lock_s', (getJson_('lock_s') || []).map(function (x) { if (x.h === h) x.e = now; return x; }));
      return { ok: true };
    });
  }
  if (op === 'change') {            // one's own password; the other devices with the old one have to unlock again
    if (!pwFits_(p.pw)) return { ok: false, error: '密碼不符合規則' };
    if ((bad = tries_(dev, 'p'))) return bad;
    var old = pwHash_(p.old, L.salt);
    got = pwHash_(p.pw, L.salt);
    return underLock_(function () {
      L = lockData_();
      if (!L.slots[who - 1] || L.slots[who - 1].h !== old) return wrong_(dev, '舊密碼錯誤');
      if (used_(L, got, who - 1)) return { ok: false, error: '請換一組密碼' };
      L.slots[who - 1].h = got;
      setJson_('lock', L);
      dropDevices_(who - 1);
      return letIn_(who - 1, dev, 'p');
    });
  }

  if (who !== 1) return { ok: false, error: '只有管理者可以管理密碼' };
  var at = Number(p.at);
  if (op !== 'list' && !(at >= 1 && at < LOCK_SLOTS + LOCK_VIEWERS && at === Math.floor(at))) return { ok: false, error: '資料錯誤' };
  return underLock_(function () {
    L = lockData_();
    var res = { ok: true };
    if (op === 'invite') {
      var name = oneLine_(p.name).slice(0, 12);
      if (!name) return { ok: false, error: '請輸入名字' };
      if (L.slots[at] && L.slots[at].h) return { ok: false, error: '這個位置有人用了' };
      res.code = newCode_();
      L.slots[at] = { n: name, c: sha256Hex_(L.salt + res.code), x: now + LOCK_DAY };
      setJson_('lock', L);
    } else if (op === 'remove') {
      L.slots[at] = null;
      setJson_('lock', L);
      dropDevices_(at);
    } else if (op !== 'list') return { ok: false, error: '不支援的動作' };
    res.slots = L.slots.map(function (o) { return o ? { n: o.n, on: !!o.h, wait: !o.h && o.x > now } : null; });
    return res;
  });
}

function used_(L, hash, at) { return L.slots.some(function (o, i) { return i !== at && o && o.h === hash; }); }
function dropDevices_(at) { setJson_('lock_s', (getJson_('lock_s') || []).filter(function (x) { return x.s !== at; })); }

/** A new 邀請碼 for the 管理者, for the first password and for a forgotten one. The old password works until it is used. */
function newAdminCode_() {
  var code = newCode_();
  underLock_(function () {
    var L = lockData_(), o = L.slots[0] || { n: '管理者' };
    o.c = sha256Hex_(L.salt + code);
    o.x = Date.now() + LOCK_DAY;
    L.slots[0] = o;
    setJson_('lock', L);
    setJson_('lock_f', {});
  });
  return code;
}

/** Sheet menu 密碼 (on a computer; on a phone: the tab「密碼」, see onEdit). */
function adminCode() {
  SpreadsheetApp.getUi().alert('管理者的邀請碼：' + newAdminCode_() + '\n\n一天內有效，只能用一次。在網頁按鎖頭 → 邀請碼，再設定密碼。');
}

/** Sheet menu 密碼: back to how it was before, everything open. The passwords are kept; a new 邀請碼 switches it on again. */
function lockOff() {
  var ui = SpreadsheetApp.getUi();
  if (ui.alert('關閉密碼鎖？', '任何人不用密碼就能看和改所有分頁。', ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;
  underLock_(function () { var L = lockData_(); L.on = 0; setJson_('lock', L); });
  ui.alert('已關閉');
}

// ---------- the public part of the MVM tabs ----------

/** The first day that is not public: the start of the P after next. Days are counted in Taipei. */
function publicUntil_(day) {
  var fy = fiscalYear_(day), p = Math.min(12, Math.floor(Math.round((day - fyStart_(fy)) / 864e5) / 28)) + 2;
  return p < 13 ? periodStart_(fy, p + 1) : periodStart_(fy + 1, p - 12);
}

function periodStart_(fy, p) {
  var s = fyStart_(fy);
  return new Date(s.getFullYear(), s.getMonth(), s.getDate() + (p - 1) * 28);
}

function publicSheets_() {
  var today = parseDay_(Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd')), until = publicUntil_(today);
  var all = readSheets_(), out = { sheets: {}, updatedAt: all.updatedAt, until: until.getFullYear() + '-' + (until.getMonth() + 1) + '-' + until.getDate() };
  Object.keys(all.sheets).forEach(function (name) {
    out.sheets[name] = publicPart_(all.sheets[name], Number(/^FY(\d+)/.exec(name)[1]), until);
  });
  return out;
}

/**
 * One MVM tab without what starts on `until` or later. Block by block: a special or a note goes by its own start date;
 * a header, and what has no date (平日限定, 付費, a line of text), by the P it stands under. What cannot be placed is left
 * out unless the whole year is public. Rows taken out leave one empty row, so their number does not show either.
 */
function publicPart_(sheet, fy, until) {
  var values = [], colors = {}, yearOpen = fyStart_(fy + 1) <= until;
  DATE_COLS.forEach(function (c) {
    var open = yearOpen, at = 0, gap = false, note = null;   // note: whether the note above is public
    sheet.values.forEach(function (row, r) {
      var cells = [0, 1, 2, 3, 4, 5].map(function (i) { return String(row[c + i] == null ? '' : row[c + i]); });
      var a = cells[0].trim(), b = cells[1].trim(), head = /^P(\d+)W\d/.exec(a), show, special = /^\d+$/.test(b);
      if (!cells.join('').trim()) { note = null; show = true; }
      else if (head) { note = null; show = open = periodStart_(fy, Number(head[1])) < until; }
      else {
        var start = startOf_(special ? a : a + ' ' + b, fy, special);
        show = start ? start < until : !special && note !== null ? note : open;
        note = special ? null : show;
      }
      if (!show) { gap = true; return; }
      if (gap) { at++; gap = false; }
      if (cells.join('').trim()) {
        while (values.length <= at) values.push([]);
        while (values[at].length < c) values[at].push('');
        cells.forEach(function (t, i) { values[at][c + i] = t; });
        if (sheet.colors[r + ',' + c]) colors[at + ',' + c] = sheet.colors[r + ',' + c];
      }
      at++;
    });
  });
  values = values.map(function (row) {
    var n = row.length;
    while (n > 0 && row[n - 1] === '') n--;
    return row.slice(0, n);
  });
  return { values: values, colors: colors };
}

/** The latest start date written in a text ("12/21-1/3", "2026/12/21-2027/01/03"), or null. first: only at its beginning. */
function startOf_(text, fy, first) {
  var re = /(?:(\d{4})\/)?(\d{1,2})\/(\d{1,2})\s*[-–~]/g, m, out = null;
  while ((m = re.exec(text))) {
    if (first && m.index) break;
    var mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    var y = m[1] ? Number(m[1]) : 2000 + fy - (mo >= 9 || (mo === 8 && d >= 25) ? 1 : 0), s = new Date(y, mo - 1, d);
    if (!out || s > out) out = s;
  }
  return out;
}

// ---------- 工作清單1 / 工作清單2 (藥局排面): kept here so every device shows the same lists ----------
// Stored in the script's properties (no sheet tab), each list as JSON split into pieces of 2500 characters.
// op=get → both lists {ts, data}; op=put → one list, sent in pieces (base64 of the JSON, i of n, same id),
// kept in the cache until the last piece arrives; an older change (smaller ts) never replaces a newer one.
var WORK_KEYS = ['work', 'work2'];

function workList_(p) {
  var props = PropertiesService.getScriptProperties();
  if (p.op === 'get') {
    var out = {};
    WORK_KEYS.forEach(function (k) { out[k] = readWork_(props, k); });
    return { ok: true, lists: out };
  }
  if (p.op !== 'put') return { ok: false, error: '指令錯誤' };
  var k = String(p.k || '');
  if (WORK_KEYS.indexOf(k) < 0) return { ok: false, error: '清單錯誤' };
  var n = Number(p.n), i = Number(p.i), id = String(p.id || '').replace(/[^\w]/g, '').slice(0, 16);
  if (!(n >= 1 && n <= 200 && i >= 0 && i < n && id)) return { ok: false, error: '參數錯誤' };
  var cache = CacheService.getScriptCache();
  cache.put('wk_' + id + '_' + i, String(p.d || ''), 3600);
  if (i < n - 1) return { ok: true };
  var parts = [];
  for (var j = 0; j < n; j++) {
    var c = cache.get('wk_' + id + '_' + j);
    if (c === null) return { ok: false, error: '資料不完整' };
    parts.push(c);
  }
  var json = Utilities.newBlob(Utilities.base64Decode(parts.join(''))).getDataAsString('UTF-8');
  JSON.parse(json);  // must be a list
  var ts = Number(p.ts) || 0;
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var cur = readWork_(props, k);
    if (cur.ts > ts) return { ok: true, stale: true, ts: cur.ts };
    writeWork_(props, k, json, ts);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, ts: ts };
}

function readWork_(props, k) {
  var n = Number(props.getProperty('wl_' + k + '_n')) || 0;
  if (!n) return { ts: 0, data: '' };
  var s = '';
  for (var j = 0; j < n; j++) s += props.getProperty('wl_' + k + '_' + j) || '';
  return { ts: Number(props.getProperty('wl_' + k + '_ts')) || 0, data: s };
}

function writeWork_(props, k, json, ts) {
  var C = 2500, o = {}, n = Math.max(1, Math.ceil(json.length / C));
  for (var j = 0; j < n; j++) o['wl_' + k + '_' + j] = json.slice(j * C, j * C + C);
  o['wl_' + k + '_n'] = String(n);
  o['wl_' + k + '_ts'] = String(ts);
  props.setProperties(o);
}

// ---------- 貨架 (docs/rack.html): what is on each pallet, the same on every device ----------
// One flat table in the script's properties: key → [t, value], t = when it was changed, value null = removed
// ("c:311:B3" a pallet, "r:206" an added rack, "m:…" / "p:…" 補貨 marks, "n:…" a typed 品名). A put is only ever joined
// in key by key, the newer t wins, so a device with little or old data cannot wipe what another one recorded.
var RACK_KEY = /^(c:\d{3}:[ABC]\d{1,2}|r:\d{3}|m:work2?:\d{5,7}|p:work2?:\d{3}:[ABC]\d{1,2}|n:\d{5,7})$/;

// 速記 as the page kept it on 2026-12-29, before it had its column in「item」: goes to the 管理者 alone
var OLD_SHORT = /^n:0\d{3}7\d{2}$/;

/** Tells the page that this script keeps 貨架. */
function rackFlag_(res) { res.rack = 1; return res; }

function rack_(p) {
  var props = PropertiesService.getScriptProperties();
  if (p.op === 'get') {
    var rev = Number(props.getProperty('wl_rack_ts')) || 0;
    if (rev && Number(p.since) === rev) return { ok: true, rev: rev, same: true };
    var all = lockedRack_(props);
    if (p.who !== 1) Object.keys(all.kv).forEach(function (k) { if (OLD_SHORT.test(k)) delete all.kv[k]; });
    return { ok: true, rev: all.rev, kv: all.kv };
  }
  if (p.op !== 'put') return { ok: false, error: '指令錯誤' };
  var got = JSON.parse(Utilities.newBlob(Utilities.base64Decode(String(p.d || ''))).getDataAsString('UTF-8'));
  var res = lockedRack_(props, function (kv) {
    var n = 0;
    Object.keys(got).forEach(function (k) {
      var x = got[k];
      if (!RACK_KEY.test(k) || !Array.isArray(x) || x.length !== 2 || !(Number(x[0]) > 0)) return;
      if (kv[k] && kv[k][0] >= x[0]) return;
      kv[k] = [Number(x[0]), x[1]];
      n++;
    });
    return n;
  });
  if (res.rev !== res.was) try { drawCode_(props); } catch (err) {}   // 貨架 is saved, whatever happens to that tab
  return res;
}

// ---------- the tab「Code」: every item with its 效期, 貨架 and 現場 added up ----------
/** [item, 品名, 總數, 效期, 數量], a row for each 效期. A 數量 nobody knows is no 0: "48+", or 🈶 when none is known. The same as codeRows in rack.html. */
function codeRows_(kv, names) {
  var C = {}, val = function (k) { return kv[k] ? kv[k][1] : null; };
  var add = function (i, e, q) {
    if (String(i).charAt(0) === '0') return;   // 雜物 has no item
    var o = C[i] = C[i] || {}, c = o[e] = o[e] || [0, false];
    if (Number(q)) c[0] += Number(q); else c[1] = true;
  };
  Object.keys(kv).forEach(function (k) {
    var m = /^c:(\d{3}):[ABC](\d{1,2})$/.exec(k), v = val(k);
    if (m && Number(m[2]) && m[1] !== '001' && Array.isArray(v)) v.forEach(function (x) { add(x[0], x[3] ? x[1].slice(2) : x[1], m[1] === '000' ? '' : x[2]); });
    if (!/^p:work:\d{3}:[ABC]0{1,2}$/.test(k) || !v || typeof v !== 'object') return;
    var days = val(k.replace('work', 'work2')) || {};
    Object.keys(v).forEach(function (i) {
      v[i].forEach(function (e) {
        if (!/^\d\d(0[1-9]|1[0-2])m?$/.test(e) || e.slice(0, 2) === '00') return;
        var q = (days[i] || []).filter(function (s) { return s.indexOf(e + '=') === 0; })[0];
        add(i, e.length > 4 ? e.slice(2, 4) : e, q ? q.split('=')[1] : '');
      });
    });
  });
  var say = function (c) { return c[0] ? (c[1] ? c[0] + '+' : c[0]) : '🈶'; }, by = function (e) { return e === '' ? '9999' : e.length < 3 ? '99' + e : e; }, out = [];
  Object.keys(C).sort(function (a, b) { return a - b; }).forEach(function (i) {
    var sum = [0, false], E = Object.keys(C[i]).sort(function (a, b) { return by(a) < by(b) ? -1 : 1; });
    E.forEach(function (e) { sum[0] += C[i][e][0]; sum[1] = sum[1] || C[i][e][1]; });
    E.forEach(function (e, n) { out.push((n ? ['', '', ''] : [i, val('n:' + i) || names[i] || '', say(sum)]).concat([e || '—', say(C[i][e])])); });
  });
  return out;
}

/** Only written when something in it is new. Nothing typed there is read. */
function drawCode_(props) {
  var rows = codeRows_(JSON.parse(readWork_(props, 'rack').data || '{}'), endcapNames_()), is = sha256Hex_(JSON.stringify(rows));
  if (props.getProperty('code_is') === is) return;
  underLock_(function () {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('Code') || ss.insertSheet('Code', ss.getSheets().length);
    var all = [['Item', '商品名', '總數', '效期', '數量']].concat(rows), n = Math.max(all.length, sh.getLastRow());
    while (all.length < n) all.push(['', '', '', '', '']);
    if (sh.getMaxRows() < n) sh.insertRowsAfter(sh.getMaxRows(), n - sh.getMaxRows());
    sh.getRange(1, 4, n, 1).setNumberFormat('@');
    sh.getRange(1, 1, n, 5).setValues(all);
    sh.setFrozenRows(1);
    props.setProperty('code_is', is);
  });
}

/** Reads the table (and saves it when change(kv) says something changed), one device at a time. */
function lockedRack_(props, change) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var cur = readWork_(props, 'rack'), kv = cur.data ? JSON.parse(cur.data) : {}, rev = cur.ts;
    if (!change) return { ok: true, rev: rev, kv: kv };
    if (change(kv)) { rev = Math.max(Date.now(), cur.ts + 1); writeWork_(props, 'rack', JSON.stringify(kv), rev); }
    return { ok: true, rev: rev, was: cur.ts };
  } finally {
    lock.releaseLock();
  }
}

// ---------- OTC: the photos of the products in the two glass cabinets (docs/rack.html) ----------
// Kept in a hidden tab, one row a product: item | when it was taken | the photo as a data URL. Where the products stand is
// in the table of 貨架 ("c:001:A1" to "c:001:A16").
var OTC_TAB = 'OTC照片', OTC_MAX = 49000;   // a cell holds 50,000 characters

/** op=get: { v: item → when } or, with items=1,2,3, those photos { pics: item → [when, photo] }. op=put: item, t, d. */
function otc_(p) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(OTC_TAB);
  var rows = function () { return sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues() : []; };
  if (p.op === 'get') {
    var want = String(p.items || '').split(',').filter(String).slice(0, 12), v = {}, pics = {};
    rows().forEach(function (r, i) {
      var item = String(r[0]);
      if (!want.length) v[item] = Number(r[1]);
      else if (want.indexOf(item) >= 0) pics[item] = [Number(r[1]), String(sh.getRange(i + 2, 3).getValue())];
    });
    return want.length ? { ok: true, pics: pics } : { ok: true, v: v };
  }
  if (p.op !== 'put') return { ok: false, error: '指令錯誤' };
  var id = String(p.item || ''), t = Number(p.t), d = String(p.d || '');
  if (!/^\d{5,7}$/.test(id) || !(t > 0) || d.length > OTC_MAX || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(d)) return { ok: false, error: '照片錯誤' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    sh = ss.getSheetByName(OTC_TAB);
    if (!sh) {
      sh = ss.insertSheet(OTC_TAB, ss.getSheets().length);
      sh.getRange(1, 1, 1, 3).setValues([['item', '時間', '照片']]);
      sh.hideSheet();
    }
    var at = -1, L = rows();
    for (var i = 0; i < L.length; i++) if (String(L[i][0]) === id) at = i;
    if (at >= 0 && Number(L[at][1]) >= t) return { ok: true, t: Number(L[at][1]) };   // there is a newer one
    sh.getRange(at < 0 ? L.length + 2 : at + 2, 1, 1, 3).setValues([[id, t, d]]);
    return { ok: true, t: t };
  } finally {
    lock.releaseLock();
  }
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

/** Unlocked = may change everything (只能看 never gets here, see route_). Only while 密碼鎖 is off the old MVM password is still asked for. */
function pwOk_(p) { return !!p.who || (!lockOn_() && sha256Hex_(String(p.pw || '').trim()) === PW_SHA256); }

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
 * GET ?action=promo&op=rename|delete|update|cell&fy=27&locs=[[row,col,"date|item|品名"],…][&name=…]&pw=…
 * rename keeps the discount part (-200, 專案價) and changes only the name; every copy is changed.
 * cell writes only the cells that changed (every copy), whatever else the row holds: v={"0":"12/21-1/3","4":"949"} by column
 *   (0 date, 1 item, 2 品名, 3 限購, 4 原價, 5 特價), old=[the six cells as the page showed them], type=MVM|IRC to recolour the date.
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
    } else if (op === 'cell') {
      var w = cellValues_(p, Number(p.fy));
      if (w.error) return { ok: false, error: w.error };
      // The page shows the first copy: all six of its cells must still be what the user was looking at.
      var F = locs.filter(function (L) { return L[0] === w.at[0] && L[1] === w.at[1]; })[0];
      var now = F ? sh.getRange(F[0], F[1], 1, 6).getDisplayValues()[0] : [];
      if (!F || now.some(function (t, c) { return plain_(t) !== plain_(w.old[c]); })) return { ok: false, error: '試算表已變動，請重新整理後再試' };
      locs.forEach(function (L) {
        for (var c in w.v) {
          if (c === '2') setLabel_(sh, L[0], L[1], w.v[c]);
          else sh.getRange(L[0], L[1] + Number(c)).setValue(w.v[c]);
        }
        if (w.type) sh.getRange(L[0], L[1]).setFontColor(COLOR[w.type]);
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

function plain_(s) { return squash_(s).replace(/,/g, ''); }

/** op=cell: the checked new cells { v: {column: value}, old: [six texts], at: [row, col] of the copy shown, type } or { error }. */
function cellValues_(p, fy) {
  var v, old, at;
  try { v = JSON.parse(p.v || '{}'); old = JSON.parse(p.old || '[]'); at = JSON.parse(p.locs)[0]; } catch (err) { return { error: '資料錯誤' }; }
  var type = String(p.type || ''), out = {}, n = 0;
  if ((type && !COLOR[type]) || old.length !== 6) return { error: '資料錯誤' };
  for (var c in v) {
    var t = oneLine_(v[c]), num = /^\d+$/.test(t);
    if (c === '0' ? !(t === '平日限定' || noteDateOk_(t, fy))
      : c === '1' ? !num
      : c === '2' ? !namePart_(t)
      : c === '3' ? !/^(限[1-9]\d*)?$/.test(t)
      : c === '4' || c === '5' ? !(num || !t) : true) return { error: '資料錯誤' };
    out[c] = num && c !== '2' ? Number(t) : t;
    n++;
  }
  if (!n && !type) return { error: '資料錯誤' };
  return { v: out, old: old, at: at, type: type };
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
// Only the「item」tab is read or written here: the FY MVM tabs (specials) are never changed.

var LAYOUT_SHEET = 'item';
var LAYOUT_FLAGS = ['MVM', '付費', '光學'];

function layoutSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(LAYOUT_SHEET);
  // 2026-12: the「排面」tab became「item」and the「端架」list (ITEM | 品名) was moved into it as rows with no 位置.
  if (!sh && ss.getSheetByName('排面')) { sh = ss.getSheetByName('排面'); sh.setName(LAYOUT_SHEET); }
  var old = ss.getSheetByName('端架');
  if (sh && old) {
    var have = {};
    sh.getDataRange().getDisplayValues().forEach(function (row) { have[String(row[1] || '').trim()] = 1; });
    old.getDataRange().getDisplayValues().forEach(function (row, r) {
      var it = String(row[0] || '').trim(), nm = squash_(row[1]);
      if (r && /^\d+$/.test(it) && nm && !have[it]) { sh.appendRow(['', it, nm, '', '']); sh.getRange(sh.getLastRow(), 2).setNumberFormat('@').setValue(it); have[it] = 1; }
    });
    ss.deleteSheet(old);
  }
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
    if (slot && (item || flag || geo || String(v[r][2] || '').trim())) rows.push([slot, item, String(v[r][2] || '').trim(), flag, geo]);
  }
  return { ok: true, layout: rows, names: endcapNames_(), updatedAt: new Date().toISOString() };
}

// 品名: from the「item」tab — every row with an item gives its 品名 (rows with no 位置 are only there for the name).
function layoutName_(item) {
  return endcapNames_()[item] || '';
}

// A 品名 typed on the page for an item the「item」tab doesn't have: a row with no 位置 at the bottom (| item | 品名).
// op=rename: a 品名 changed on 貨架 — changed on every row of that item, so 排面 and Layout show it too.
// op=delete: a 品名 typed wrong — only that item's rows with no 位置 (the ones added this way); an item with a 位置 keeps its 品名.
function addEndcap_(p) {
  var item = String(p.item || '').trim(), name = oneLine_(p.name);
  if (!/^\d+$/.test(item)) return { ok: false, error: '請輸入 item' };
  if (p.op === 'delete' || p.op === 'rename') return fixEndcapName_(item, p.op === 'delete' ? '' : name);
  if (!name) return { ok: false, error: '請輸入品名' };
  if (nameWidth_(name) > 60) return { ok: false, error: '品名太長' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!endcapNames_()[item]) {
      var sh = layoutSheet_(), at = itemRows_(sh, item);   // a row with the item alone gets its 品名
      if (at.length) at.forEach(function (row) { sh.getRange(row, 3).setValue(name); });
      else {
        sh.appendRow(['', item, name, '', '']);
        sh.getRange(sh.getLastRow(), 2).setNumberFormat('@').setValue(item);
      }
      SpreadsheetApp.flush();
    }
  } finally {
    lock.releaseLock();
  }
  return { ok: true, names: endcapNames_() };
}

function fixEndcapName_(item, name) {
  if (name && nameWidth_(name) > 60) return { ok: false, error: '品名太長' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = layoutSheet_(), v = sh.getDataRange().getDisplayValues(), mine = [], placed = [];
    for (var r = 1; r < v.length; r++) {
      if (String(v[r][1] || '').trim() !== item) continue;
      if (String(v[r][0] || '').trim()) placed.push(r + 1); else mine.push(r + 1);
    }
    if (placed.length && !name) return { ok: false, error: '這個 item 在 item 分頁有位置，不能刪除品名', names: endcapNames_() };
    if (name) {
      if (mine.length || placed.length) mine.concat(placed).forEach(function (row) { sh.getRange(row, 3).setValue(name); });
      else { sh.appendRow(['', item, name, '', '']); sh.getRange(sh.getLastRow(), 2).setNumberFormat('@').setValue(item); }
    } else {
      for (var k = mine.length - 1; k >= 0; k--) sh.deleteRow(mine[k]);
    }
    SpreadsheetApp.flush();
    if (name && placed.length) syncLayout_({ ok: true });   // the sheet's「Layout」tab and the page's Layout board
  } finally {
    lock.releaseLock();
  }
  return { ok: true, names: endcapNames_() };
}

// ---------- 速記: the 管理者's own short names, and another number for an item ----------
// 速記 stands in the sixth column of「item」, beside the 品名, in every row of that item; it may be typed there by hand too.
// Only place 0 (p.who === 1) is given it or may change it: no other answer of this script reads that column.
var SHORT_COL = 6;

/** The rows of「item」with this number, 1-based. */
function itemRows_(sh, item) {
  var out = [];
  sh.getDataRange().getDisplayValues().forEach(function (row, r) { if (r && String(row[1] || '').trim() === item) out.push(r + 1); });
  return out;
}

/** Deletes one row of「item」; its 速記 goes to another row of the same item that has none. */
function dropRow_(sh, row) {
  var v = sh.getDataRange().getDisplayValues(), me = v[row - 1] || [], item = String(me[1] || '').trim(), word = String(me[SHORT_COL - 1] || '').trim();
  if (item && word) itemRows_(sh, item).forEach(function (r) { if (r !== row && !String(v[r - 1][SHORT_COL - 1] || '').trim()) setShort_(sh, r, word); });
  sh.deleteRow(row);
}

function setShort_(sh, row, word) {
  if (sh.getMaxColumns() < SHORT_COL) sh.insertColumnsAfter(sh.getMaxColumns(), SHORT_COL - sh.getMaxColumns());
  if (!sh.getRange(1, SHORT_COL).getValue()) sh.getRange(1, SHORT_COL).setValue('速記');
  sh.getRange(row, SHORT_COL).setNumberFormat('@').setValue(word);
}

function shorts_() {
  var out = {};
  layoutSheet_().getDataRange().getDisplayValues().forEach(function (row, r) {
    var item = String(row[1] || '').trim(), word = squash_(row[SHORT_COL - 1]);
    if (r && /^\d+$/.test(item) && word && !out[item]) out[item] = word;
  });
  return out;
}

/**
 * op=get                 → { short: item → 速記 }
 * op=short  item, v      changes one ("" = none)
 * op=uses   item, to     → where item is used { rack, slots, work, otc, mvm }, and taken when「to」already belongs to something
 * op=renum  item, to     item gets the number「to」everywhere but in the MVM tabs, which are the company's own list
 */
function items_(p) {
  if (p.who !== 1) return { ok: false, error: '不支援的動作' };
  if (p.op === 'get') return { ok: true, short: shorts_() };
  var item = String(p.item || ''), to = String(p.to || ''), num = /^[1-9]\d{4,6}$/;
  if (!num.test(item) || p.op !== 'short' && (!num.test(to) || to === item)) return { ok: false, error: 'item 要 5–7 位數字' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (p.op === 'short') {
      var word = squash_(p.v).replace(/[|=]/g, '').slice(0, 8), sh = layoutSheet_(), at = itemRows_(sh, item);
      if (!at.length && word) {
        sh.appendRow(['', item, '', '', '']);
        at = [sh.getLastRow()];
        sh.getRange(at[0], 2).setNumberFormat('@').setValue(item);
      }
      at.forEach(function (row) { setShort_(sh, row, word); });
      SpreadsheetApp.flush();
      return { ok: true, short: shorts_() };
    }
    if (p.op !== 'uses' && p.op !== 'renum') return { ok: false, error: '指令錯誤' };
    var there = usesOf_(to), taken = there.rows + there.rack + there.work + there.otc + there.slots.length > 0;
    if (p.op === 'uses') { var u = usesOf_(item); return { ok: true, taken: taken, rack: u.rack, slots: u.slots, work: u.work, otc: u.otc, mvm: u.mvm }; }
    if (taken) return { ok: false, taken: true, error: to + ' 已經有了' };
    return renumber_(item, to);
  } finally {
    lock.releaseLock();
  }
}

/** Is this number, as a whole, in the text? */
function hasNum_(text, item) { return new RegExp('(^|\\D)' + item + '(?!\\d)').test(text); }
function swapNum_(text, item, to) { return String(text).replace(new RegExp('(^|\\D)' + item + '(?!\\d)', 'g'), '$1' + to); }

function usesOf_(item) {
  var props = PropertiesService.getScriptProperties(), v = layoutSheet_().getDataRange().getDisplayValues(), slots = {}, rack = 0, rows = 0;
  v.forEach(function (row, r) {
    if (!r || String(row[1] || '').trim() !== item && !(/^排位 /.test(row[3]) && hasNum_(row[3], item))) return;
    rows++;
    if (String(row[0] || '').trim()) slots[String(row[0]).trim().toUpperCase()] = 1;
  });
  ['lay', 'boss'].forEach(function (k) {
    var d = readWork_(props, k).data;
    (d ? JSON.parse(d).rows : []).forEach(function (row) { if (hasNum_(row[1] + ' ' + row[3], item)) slots[bdSlot_(row)] = 1; });
  });
  var kv = JSON.parse(readWork_(props, 'rack').data || '{}');
  Object.keys(kv).forEach(function (k) {
    if (kv[k][1] === null) return;
    var x = renumKv_(k, kv[k][1], item, '0');
    if (x[0] !== k || JSON.stringify(x[1]) !== JSON.stringify(kv[k][1])) rack += k.charAt(0) === 'c' ? 1 : 0.001;   // marks count, but are no pallets
  });
  var otc = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(OTC_TAB);
  return {
    rows: rows, rack: rack, slots: Object.keys(slots),
    work: WORK_KEYS.filter(function (k) { return hasNum_(readWork_(props, k).data, item); }).length,
    otc: otc && otc.getLastRow() > 1 && otc.getRange(2, 1, otc.getLastRow() - 1, 1).getDisplayValues().some(function (r) { return r[0] === item; }) ? 1 : 0,
    mvm: hasNum_(JSON.stringify(readSheets_().sheets), item)
  };
}

/** One entry of 貨架 with the other number → [key, value]. On a pallet only the item itself, never a 數量 of the same digits. */
function renumKv_(k, v, item, to) {
  var one = function (x) { return String(x) === item ? to : x; };
  var deep = function (x) {
    if (Array.isArray(x)) return x.map(deep);
    if (x && typeof x === 'object') { var o = {}; Object.keys(x).forEach(function (i) { o[one(i)] = deep(x[i]); }); return o; }
    return typeof x === 'string' ? one(x) : x;
  };
  if (/^c:/.test(k)) return [k, Array.isArray(v) ? v.map(function (x) { return Array.isArray(x) ? [one(x[0])].concat(x.slice(1)) : x; }) : v];
  if (/^p:/.test(k)) return [k, deep(v)];
  if (/^[mn]:/.test(k)) return [k.split(':').map(one).join(':'), v];
  return [k, v];
}

/** The caller holds the lock and has seen that nothing has the number「to」yet, so the same the other way round is exactly the way back. */
function renumber_(item, to) {
  var props = PropertiesService.getScriptProperties(), sh = layoutSheet_();
  boards_(readLayout_().layout, true);   // Layout takes over first what is still new in 排面
  sh.getDataRange().getDisplayValues().forEach(function (row, r) {
    if (!r) return;
    if (String(row[1] || '').trim() === item) sh.getRange(r + 1, 2).setNumberFormat('@').setValue(to);
    if (/^排位 /.test(row[3]) && hasNum_(row[3], item)) sh.getRange(r + 1, 4).setValue(swapNum_(row[3], item, to));
  });
  SpreadsheetApp.flush();
  var swapRow = function (row) {
    row = row.slice();
    if (String(row[1]) === item) row[1] = to;
    if (/^排位 /.test(row[3])) row[3] = swapNum_(row[3], item, to);
    return row;
  };
  ['lay', 'boss'].forEach(function (k) {
    var d = readWork_(props, k).data;
    if (!d || !hasNum_(d, item)) return;
    var b = JSON.parse(d);
    b.rows = b.rows.map(swapRow);
    if (b.base) b.base = b.base.map(swapRow);
    saveBoard_(k, b);
    drawBoard_(k, b.rows);
  });
  try { renderLayout_(); } catch (err) {}
  WORK_KEYS.forEach(function (k) {
    var cur = readWork_(props, k);
    if (!hasNum_(cur.data, item)) return;
    var ts = Math.max(Date.now(), cur.ts + 1), o = JSON.parse(swapNum_(cur.data, item, to));
    if (o.ts) o.ts = ts;
    writeWork_(props, k, JSON.stringify(o), ts);
  });
  var rack = readWork_(props, 'rack'), kv = JSON.parse(rack.data || '{}'), n = 0;
  Object.keys(kv).forEach(function (k) {
    var t = kv[k][0], v = kv[k][1];
    if (v === null) return;
    var x = renumKv_(k, v, item, to);
    if (x[0] === k && JSON.stringify(x[1]) === JSON.stringify(v)) return;
    n++;   // just a little newer, so 清空清單 still sees when each was made
    if (x[0] !== k) kv[k] = [t + 1, null];
    kv[x[0]] = [Math.max(t, kv[x[0]] ? kv[x[0]][0] : 0) + 1, x[1]];
  });
  if (n) writeWork_(props, 'rack', JSON.stringify(kv), Math.max(Date.now(), rack.ts + 1));
  var otc = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(OTC_TAB);
  if (otc && otc.getLastRow() > 1) otc.getRange(2, 1, otc.getLastRow() - 1, 1).getDisplayValues().forEach(function (r, i) {
    if (r[0] === item) otc.getRange(i + 2, 1, 1, 2).setValues([[to, Number(otc.getRange(i + 2, 2).getValue()) + 1]]);
  });
  return { ok: true, names: endcapNames_(), short: shorts_() };
}

function endcapNames_() {
  var out = {};
  layoutSheet_().getDataRange().getDisplayValues().forEach(function (row, r) {
    var item = String(row[1] || '').trim(), name = String(row[2] || '').replace(/\s+/g, ' ').trim();
    if (r && /^\d+$/.test(item) && name && !out[item]) out[item] = name;
  });
  return out;
}

function editLayout_(p) {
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
        if (String(v[r][0]).trim().toUpperCase() === slot && !String(v[r][1]).trim() && LAYOUT_FLAGS.indexOf(String(v[r][3]).trim()) >= 0 && !String(v[r][4] || '').trim()) sh.deleteRow(r + 1);
      }
      if (flag) sh.appendRow([slot, '', '', flag]);
      SpreadsheetApp.flush();
      return syncLayout_({ ok: true });
    }
    if (p.op === 'pos') {
      // 排位 of a middle bay: one row with only 標示「排位 2/4 111111|222222|||333333|」(E9 …; X = 不動) or「排位 4 …」(A1, D2, E23 …). Not drawn on Layout.
      var pos = squash_(p.pos);
      if (!/^排位 ((X|[0-2])\/)?(X|[0-5])( .*)?$/.test(pos) || pos.length > 800) return { ok: false, error: '排位格式錯誤' };
      for (var r = v.length - 1; r >= 1; r--) {
        if (String(v[r][0]).trim().toUpperCase() === slot && !String(v[r][1]).trim() && /^排位 /.test(String(v[r][3]).trim()) && !String(v[r][4] || '').trim()) sh.deleteRow(r + 1);
      }
      sh.appendRow([slot, '', '', pos]);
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
    if (!item && (p.op === 'add' || p.op === 'delete') && oneLine_(p.name)) {
      // A product with no item number (e.g. 紅棗 / 枸杞): only its 品名 is kept.
      var nm0 = oneLine_(p.name);
      var at0 = rowOf(function (row) { return !String(row[1]).trim() && String(row[2]).trim() === nm0 && !String(row[3]).trim() && !String(row[4] || '').trim(); });
      if (p.op === 'add') {
        if (at0 > 0) return syncLayout_({ ok: true });
        if (nameWidth_(nm0) > 30) return { ok: false, error: '品名太長' };
        sh.appendRow([slot, '', nm0, '', '']);
      } else {
        if (at0 > 0) sh.deleteRow(at0); // already gone = done
      }
      SpreadsheetApp.flush();
      return syncLayout_({ ok: true });
    }
    if (!/^\d+$/.test(item)) return { ok: false, error: '請輸入 item' };
    var at = rowOf(function (row) { return String(row[1]).trim() === item; });
    if (p.op === 'add') {
      if (at > 0) return syncLayout_({ ok: true }); // already there = done
      // The page sends the 品名 it already looked up (item tab, or typed), so the tab is only read without it.
      var name = oneLine_(p.name);
      if (!name) name = layoutName_(item);
      if (!name) return { ok: false, error: '找不到 item ' + item, notFound: true };
      if (nameWidth_(name) > 60) return { ok: false, error: '品名太長' };
      sh.appendRow([slot, item, name, '']);
      sh.getRange(sh.getLastRow(), 2).setNumberFormat('@').setValue(item);
      SpreadsheetApp.flush();
      return syncLayout_({ ok: true, slot: slot, item: item, name: name });
    }
    if (p.op === 'delete') {
      if (at > 0) {
        // The item's last row keeps its 品名 in the「item」tab: only its 位置 is cleared.
        var others = v.filter(function (row, r) { return r && r + 1 !== at && String(row[1]).trim() === item; }).length;
        if (others) dropRow_(sh, at); else sh.getRange(at, 1).setValue('');
      } // already gone = done
      SpreadsheetApp.flush();
      return syncLayout_({ ok: true });
    }
    return { ok: false, error: '不支援的動作' };
  } finally {
    lock.releaseLock();
  }
}

// ---------- the page's「Layout」and「Layout老闆」tabs ----------
// Two more copies of the floor plan, kept in the script's properties like the work lists; the sheet's tabs of the same
// names are drawn from them (renderBoard_). Rows are the same as in「item」: [位置, item, 品名, 標示, 範圍].
//   lay  = Layout: starts as a copy of 排面. What changes in 排面 (on the page or by hand in the sheet) is changed here
//          too; what changes here is changed in 排面 only for the 端架 bays. Only the difference is written, never the
//          whole bay: {rows, base}, base = 排面 as it was when Layout last took its changes.
//   boss = Layout老闆: starts with the products of the 端架 at that moment, then stands on its own. {rows}

// ==== boards: start ==== (scripts/build_data.py puts this part into docs/layout.html too, so page and server agree)
/** 端架: the bays drawn as kind "end" on the page. */
var END_BAYS = 'D1 D10 D11 E1 E2 E21 E22 F1 F2 F21 F22 G1 G2 G3 G4 G5 G6 H1 H2 H3 H4 H5 H6 I1 I2 I3 I4 I5 I6'.split(' ');
var FREE_COLS = 6, FREE_ROWS = 12;

function bdCell_(row, i) { return String(row[i] == null ? '' : row[i]).trim(); }
function bdSlot_(row) { return bdCell_(row, 0).toUpperCase(); }
function bdIsEnd_(slot) { return END_BAYS.indexOf(slot) >= 0; }
function bdCopy_(rows) { return rows.map(function (r) { return r.slice(); }); }

/** What a row is: 'g' a free-area bay's place, 'o' 排位, 'f' colour, 'p:item' or 'p:~品名' a product, '' nothing. */
function bdKind_(row) {
  if (bdCell_(row, 4)) return 'g';
  if (bdCell_(row, 1)) return 'p:' + bdCell_(row, 1);
  var flag = bdCell_(row, 3);
  if (/^排位 /.test(flag)) return 'o';
  if (flag) return 'f';
  return bdCell_(row, 2) ? 'p:~' + bdCell_(row, 2) : '';
}

function bdBays_(rows) {
  var out = {};
  rows.forEach(function (row) {
    var s = bdSlot_(row), k = bdKind_(row);
    if (!s || !k) return;
    var b = out[s] || (out[s] = { p: {}, keys: [], f: '', o: '', g: null });
    if (k === 'g') b.g = row;
    else if (k === 'o' || k === 'f') b[k] = bdCell_(row, 3);
    else if (!b.p[k]) { b.p[k] = row; b.keys.push(k); }
  });
  return out;
}

/** The bays that differ: [{slot, del: [product keys], add: [rows], keys: all products after, f, o, g (only if changed)}]. */
function bdDiff_(before, after) {
  var A = bdBays_(before), B = bdBays_(after), none = { p: {}, keys: [], f: '', o: '', g: null }, slots = Object.keys(A), out = [];
  Object.keys(B).forEach(function (s) { if (!A[s]) slots.push(s); });
  var geo = function (g) { return g ? [bdCell_(g, 2), bdCell_(g, 3), bdCell_(g, 4)].join('|') : ''; };
  slots.forEach(function (s) {
    var a = A[s] || none, b = B[s] || none, c = { slot: s, keys: b.keys };
    c.del = a.keys.filter(function (k) { return !b.p[k]; });
    c.add = b.keys.filter(function (k) { return !a.p[k] || bdCell_(a.p[k], 2) !== bdCell_(b.p[k], 2); }).map(function (k) { return b.p[k]; });
    if (a.f !== b.f) c.f = b.f;
    if (a.o !== b.o) c.o = b.o;
    if (geo(a.g) !== geo(b.g)) c.g = b.g;
    if (c.del.length || c.add.length || 'f' in c || 'o' in c || 'g' in c) out.push(c);
  });
  return out;
}

/** rows with those changes made, everything else as it was. src: the rows the changes come from. */
function bdApply_(rows, diff, src) {
  rows = bdCopy_(rows);
  var from = bdBays_(src), placed = [];
  diff.forEach(function (c) {
    var here = function (row) { return bdSlot_(row) === c.slot; };
    if (c.g === null) { rows = rows.filter(function (row) { return !here(row); }); return; }   // the free-area bay is gone
    rows = rows.filter(function (row) {
      if (!here(row)) return true;
      var k = bdKind_(row);
      return !(c.del.indexOf(k) >= 0 || (k === 'f' && 'f' in c) || (k === 'o' && 'o' in c) || (k === 'g' && c.g));
    });
    c.add.forEach(function (row) {
      var k = bdKind_(row), old = rows.filter(function (r) { return here(r) && bdKind_(r) === k; })[0];
      if (old) old[2] = row[2]; else rows.push(row.slice());
    });
    if (c.f) rows.push([c.slot, '', '', c.f, '']);
    if (c.o) rows.push([c.slot, '', '', c.o, '']);
    // a product put in a free-area bay that is not on this board: the bay comes with it
    var g = c.g || (c.add.length && from[c.slot] && from[c.slot].g && !rows.some(function (r) { return here(r) && bdKind_(r) === 'g'; }) ? from[c.slot].g : null);
    if (g) { rows.push(g.slice()); placed.push(c.slot); }
    // the same products as in src: the same order too
    var mine = rows.filter(function (r) { return here(r) && bdKind_(r).charAt(0) === 'p'; });
    if (mine.length > 1 && mine.length === c.keys.length && mine.every(function (r) { return c.keys.indexOf(bdKind_(r)) >= 0; })) {
      var sorted = mine.slice().sort(function (x, y) { return c.keys.indexOf(bdKind_(x)) - c.keys.indexOf(bdKind_(y)); });
      rows = rows.map(function (r) { var i = mine.indexOf(r); return i < 0 ? r : sorted[i]; });
    }
  });
  if (placed.length) bdMakeRoom_(rows, placed);
  return rows;
}

/** Free-area bays now under one of the bays in `placed` move to a free spot (their own size, else 1 × 1). */
function bdMakeRoom_(rows, placed) {
  var bays = rows.filter(function (r) { return bdKind_(r) === 'g'; }).map(function (r) {
    var n = bdCell_(r, 4).split(',').map(Number);
    return { row: r, slot: bdSlot_(r), x: n[0], y: n[1], w: n[2], h: n[3] };
  });
  var hit = function (a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; };
  var top = bays.filter(function (b) { return placed.indexOf(b.slot) >= 0; });
  bays.forEach(function (b) {
    if (top.indexOf(b) >= 0 || !top.some(function (t) { return hit(b, t); })) return;
    [[b.w, b.h], [1, 1]].some(function (sz) {
      for (var y = 0; y + sz[1] <= FREE_ROWS; y++) for (var x = 0; x + sz[0] <= FREE_COLS; x++) {
        var t = { x: x, y: y, w: sz[0], h: sz[1] };
        if (bays.some(function (o) { return o !== b && hit(t, o); })) continue;
        b.x = x; b.y = y; b.w = sz[0]; b.h = sz[1];
        b.row[4] = [x, y, sz[0], sz[1]].join(',');
        return true;
      }
      return false;
    });
  });
}
// ==== boards: end ====

/** Both boards, with what changed in 排面 (main) taken over into Layout; saved when something did. */
function boards_(main, locked) {
  var props = PropertiesService.getScriptProperties();
  var get = function (k) { var d = readWork_(props, k).data; return d ? JSON.parse(d) : null; };
  var lay = get('lay'), boss = get('boss'), diff = lay ? bdDiff_(lay.base, main) : [];
  if ((!lay || !boss) && !main.length) return { lay: { rows: [], base: [] }, boss: { rows: [] }, main: main };
  if (lay && boss && !diff.length) return { lay: lay, boss: boss, main: main };
  if (!locked) {
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try { return boards_(readLayout_().layout, true); } finally { lock.releaseLock(); }
  }
  if (!lay) lay = { rows: bdCopy_(main) };
  else if (diff.length) lay.rows = bdApply_(lay.rows, diff, main);
  lay.base = main;
  saveBoard_('lay', lay);
  drawBoard_('lay', lay.rows);
  if (!boss) {
    boss = { rows: main.filter(function (row) { return bdIsEnd_(bdSlot_(row)); }) };
    saveBoard_('boss', boss);
    drawBoard_('boss', boss.rows);
  }
  return { lay: lay, boss: boss, main: main };
}

function saveBoard_(k, o) { writeWork_(PropertiesService.getScriptProperties(), k, JSON.stringify(o), Date.now()); }

/** Adds boards {lay, boss} to an answer with the 排面 rows. 排面 itself still works if this fails. */
function withBoards_(res, locked) {
  try {
    var b = boards_(res.layout, locked);
    res.layout = b.main;
    res.boards = { lay: b.lay.rows, boss: b.boss.rows };
    try { splitTabs_(locked); } catch (err) { res.layoutError = String(err && err.message || err); }
  } catch (err) { res.boardError = String(err && err.message || err); }
  return res;
}

/** GET ?action=layout2&b=lay|boss&op=add|delete|flag|pos|swap|geo&…   as for 排面 (editLayout_). */
function editBoard_(p) {
  var k = String(p.b || '');
  if (k !== 'lay' && k !== 'boss') return { ok: false, error: '分頁錯誤' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var b = boards_(readLayout_().layout, true), got = boardOp_(b[k].rows, p);
    if (got.error) return { ok: false, error: got.error, notFound: !!got.notFound };
    return commitBoard_(k, b, got.rows);
  } finally {
    lock.releaseLock();
  }
}

/** Saves a board's new rows and draws its tab; what changed in Layout's 端架 goes to 預計排面 too. The caller holds the lock. */
function commitBoard_(k, b, rows) {
  var before = b[k].rows, res = { ok: true, layout: b.main };
  b[k].rows = rows;
  if (k === 'lay') {
    var ends = bdDiff_(before, rows).filter(function (c) { return bdIsEnd_(c.slot); });
    if (ends.length) {
      changeItemTab_(ends);
      SpreadsheetApp.flush();
      try { renderLayout_(); } catch (err) { res.layoutError = String(err && err.message || err); }
      res.layout = b.lay.base = readLayout_().layout;
    }
  }
  saveBoard_(k, b[k]);
  var bad = drawBoard_(k, rows);
  if (bad) res.layoutError = bad;
  res.boards = { lay: b.lay.rows, boss: b.boss.rows };
  return res;
}

/** One change to a board's rows → {rows} or {error}. */
function boardOp_(rows, p) {
  var slot = String(p.slot || '').trim().toUpperCase(), item = String(p.item || '').trim(), name = oneLine_(p.name), bay = /^[A-Z]\d{1,2}$/;
  if (!bay.test(slot)) return { error: '位置錯誤' };
  rows = bdCopy_(rows);
  var without = function (kind) { return rows.filter(function (row) { return !(bdSlot_(row) === slot && bdKind_(row) === kind); }); };
  if (p.op === 'swap') {
    var to = String(p.to || '').trim().toUpperCase();
    if (!bay.test(to)) return { error: '位置錯誤' };
    rows.forEach(function (row) {
      if (bdKind_(row) === 'g') return;
      var s = bdSlot_(row);
      if (s === slot) row[0] = to; else if (s === to) row[0] = slot;
    });
    return { rows: rows };
  }
  if (p.op === 'flag') {
    var flag = String(p.flag || '').trim();
    if (flag && LAYOUT_FLAGS.indexOf(flag) < 0) return { error: '不支援的標示' };
    return { rows: without('f').concat(flag ? [[slot, '', '', flag, '']] : []) };
  }
  if (p.op === 'pos') {
    var pos = squash_(p.pos);
    if (!/^排位 ((X|[0-2])\/)?(X|[0-5])( .*)?$/.test(pos) || pos.length > 800) return { error: '排位格式錯誤' };
    return { rows: without('o').concat([[slot, '', '', pos, '']]) };
  }
  if (p.op === 'geo') {
    if (!/^C\d{1,2}$/.test(slot)) return { error: '只有 Fence 可以自由規劃' };
    if (p.del) return { rows: rows.filter(function (row) { return bdSlot_(row) !== slot; }) };
    var geo = String(p.geo || '').trim();
    if (!/^\d+,\d+,\d+,\d+$/.test(geo)) return { error: '範圍錯誤' };
    return { rows: without('g').concat([[slot, '', name.slice(0, 30), p.kind === '標籤' ? '標籤' : '', geo]]) };
  }
  if (p.op !== 'add' && p.op !== 'delete') return { error: '不支援的動作' };
  if (item ? !/^\d+$/.test(item) : !name) return { error: '請輸入 item' };
  var key = 'p:' + (item || '~' + name);
  if (p.op === 'delete') return { rows: without(key) };
  if (without(key).length < rows.length) return { rows: rows };   // already there = done
  if (!name) name = layoutName_(item);
  if (!name) return { error: '找不到 item ' + item, notFound: true };
  if (nameWidth_(name) > (item ? 60 : 30)) return { error: '品名太長' };
  return { rows: rows.concat([[slot, item, name, '', '']]) };
}

/** Changes of bays (bdDiff_) made in the「item」tab, row by row; no other row is touched. */
function changeItemTab_(diff) {
  var sh = layoutSheet_();
  diff.forEach(function (c) {
    var v = sh.getDataRange().getDisplayValues(), have = {}, left = {};
    v.forEach(function (row, r) { var it = bdCell_(row, 1); if (r && it) left[it] = (left[it] || 0) + 1; });
    for (var r = v.length - 1; r >= 1; r--) {
      if (bdSlot_(v[r]) !== c.slot) continue;
      var k = bdKind_(v[r]), it = bdCell_(v[r], 1);
      if (c.del.indexOf(k) >= 0) {
        // the item's last row keeps its 品名 in the「item」tab: only its 位置 is cleared
        if (it && left[it] < 2) sh.getRange(r + 1, 1).setValue('');
        else { dropRow_(sh, r + 1); if (it) left[it]--; }
      } else if ((k === 'f' && 'f' in c) || (k === 'o' && 'o' in c)) sh.deleteRow(r + 1);
      else have[k] = 1;
    }
    c.add.forEach(function (row) {
      var k = bdKind_(row);
      if (have[k]) {
        // already there: only its 品名 is new (typed by hand in the sheet's「Layout」tab)
        sh.getDataRange().getDisplayValues().forEach(function (x, r) {
          if (r && bdSlot_(x) === c.slot && bdKind_(x) === k && bdCell_(x, 2) !== bdCell_(row, 2)) sh.getRange(r + 1, 3).setValue(row[2]);
        });
        return;
      }
      sh.appendRow([c.slot, row[1], row[2], '', '']);
      if (row[1]) sh.getRange(sh.getLastRow(), 2).setNumberFormat('@').setValue(row[1]);
    });
    if (c.f) sh.appendRow([c.slot, '', '', c.f, '']);
    if (c.o) sh.appendRow([c.slot, '', '', c.o, '']);
  });
}

// ---------- the drawn tabs「預計排面」(from「item」),「Layout」and「Layout老闆」(from the boards) ----------

var BOARD_TABS = { main: '預計排面', lay: 'Layout', boss: 'Layout老闆' };
var LAYOUT_BG = { 'MVM': '#fff27a', '付費': '#f8cba8', '光學': '#d9d9d9' };
// The drawn tabs are the user's own drawing: merged cells, columns, rows and styles are never changed by this
// script. Each page bay has one box (A1 range → bay code, as on the page); only the contents, colours and notes
// (the bay code) of the boxes that changed are written. The free area B13:G24 (自由區域: Fence, 201, 202…) is planned
// on the page, one grid unit = one column × one row: a box there is drawn, moved or removed when its bay is.
var LAYOUT_BAYS = [["B4:B5","A9"],["C4:D4","A1"],["E4:F4","A2"],["C5:D5","A3"],["E5:F5","A4"],["C6","A5"],["D6","A6"],["E6","A7"],["F6","A8"],["B9:B11","B8"],["C9:C11","B1"],["D9:D11","B2"],["E9:E11","B3"],["F9:F11","B4"],["G9:G11","B5"],["H9:H11","B6"],["I9:J11","B7"],["M4:M6","D1"],["N4:N6","D11"],["O4:P4","D2"],["Q4:R4","D3"],["O5:P5","D4"],["Q5:R5","D5"],["O6","D6"],["P6","D7"],["Q6","D8"],["R6","D9"],["S4:S6","D10"],["L9:L11","E1"],["L12:L14","E2"],["M9","E3"],["N9:O9","E4"],["P9","E5"],["Q9","E6"],["R9","E7"],["M10:P10","E9"],["Q10:R10","E23"],["M11:P11","E11"],["Q11:R11","E24"],["M12:P12","E13"],["Q12:R12","E25"],["M13:P13","E15"],["Q13:R13","E26"],["M14","E16"],["N14:O14","E17"],["P14","E18"],["Q14","E19"],["R14","E20"],["S9:S11","E21"],["S12:S14","E22"],["L17:L19","F1"],["L20:L22","F2"],["M17","F3"],["N17:O17","F4"],["P17","F5"],["Q17","F6"],["R17","F7"],["M18:P18","F9"],["Q18:R18","F23"],["M19:P19","F11"],["Q19:R19","F24"],["M20:P20","F13"],["Q20:R20","F25"],["M21:P21","F15"],["Q21:R21","F26"],["M22","F16"],["N22:O22","F17"],["P22","F18"],["Q22","F19"],["R22","F20"],["S17:S19","F21"],["S20:S22","F22"],["U2:U3","G1"],["U4:U6","G4"],["V2:V3","G2"],["V4:V6","G5"],["W2:W3","G3"],["W4:W6","G6"],["U9:U11","H1"],["U12:U14","H4"],["V9:V11","H2"],["V12:V14","H5"],["W9:W11","H3"],["W12:W14","H6"],["U17:U19","I1"],["U20:U22","I4"],["V17:V19","I2"],["V20:V22","I5"],["W17:W19","I3"],["W20:W22","I6"],["Y2:Y3","Y1"],["Y4:Y6","Y2"],["Y9:Y11","Y3"],["Y12:Y14","Y4"],["Y17:Y19","Y5"],["Y20:Y22","Y6"],["I13","Z1"],["J13","Z2"],["I14","Z3"],["J14","Z4"],["I17","Z5"],["J17","Z6"],["I18","Z7"],["J18","Z8"],["I19","Z9"],["J19","Z10"]];
var LAYOUT_FREE = { row: 13, col: 2, rows: 12, cols: 6 }; // B13:G24
var LAYOUT_AREA = { rows: 25, cols: 26 }; // A1:Z25 holds every box

/** Free-area boxes from the 排面 rows with 範圍: [A1 range, bay code, isLabel, name]. */
function layoutFree_(lay) {
  var F = LAYOUT_FREE, out = [];
  lay.forEach(function (row) {
    var m = /^(\d+),(\d+),(\d+),(\d+)$/.exec(row[4] || '');
    if (!m || !/^C\d{1,2}$/i.test(row[0])) return;
    var x = +m[1], y = +m[2], w = +m[3], h = +m[4];
    if (w < 1 || h < 1 || x + w > F.cols || y + h > F.rows) return;
    var a1 = String.fromCharCode(64 + F.col + x) + (F.row + y);
    if (w > 1 || h > 1) a1 += ':' + String.fromCharCode(64 + F.col + x + w - 1) + (F.row + y + h - 1);
    var box = [a1, row[0].toUpperCase(), row[3] === '標籤', row[2]];
    if (!out.some(function (o) { return boxHit_(o, box); })) out.push(box);   // two on the same place cannot both be merged
  });
  return out;
}

/** After a change: redraw「預計排面」and send back the whole 排面 list, so the page needs no second request. */
function syncLayout_(res) {
  try { renderLayout_(); } catch (err) { res.layoutError = String(err && err.message || err); }
  if (res.ok) { res.layout = readLayout_().layout; withBoards_(res, true); }
  return res;
}

function renderLayout_() { renderBoard_('main', readLayout_().layout); }

/** Draws a board's tab; the change itself stays saved if this fails. → the error, if any. */
function drawBoard_(k, rows) {
  try { renderBoard_(k, rows); } catch (err) { return String(err && err.message || err); }
  return '';
}

/** { main, lay, boss }: the ids of the three drawn tabs, or null while there is still only one. */
function tabIds_() {
  var s = PropertiesService.getDocumentProperties().getProperty('boardTabs');
  return s ? JSON.parse(s) : null;
}

function tabKey_(name, k) { return k === 'main' ? name : name + ':' + k; }

/** Tabs are found by id, so the user can rename or move them; a deleted one is not made again. */
function boardTab_(k) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), ids = tabIds_();
  if (ids) return ss.getSheets().filter(function (sh) { return sh.getSheetId() === ids[k]; })[0] || null;
  return k === 'main' ? ss.getSheetByName(BOARD_TABS.main) || ss.getSheetByName('Layout') : null;
}

function boardOfTab_(sh) {
  return Object.keys(BOARD_TABS).filter(function (k) {
    var tab = boardTab_(k);
    return tab && tab.getSheetId() === sh.getSheetId();
  })[0] || '';
}

/** Once: the one drawn tab becomes「預計排面」, with a full copy each (merges, styles, sizes) for「Layout」and「Layout老闆」.
 *  Only a request to the deployed web app gets here, so an older deployed version never meets the split tabs. */
function splitTabs_(locked) {
  if (tabIds_()) return;
  if (!locked) {
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try { splitTabs_(true); } finally { lock.releaseLock(); }
    return;
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet(), props = PropertiesService.getDocumentProperties(), src = boardTab_('main');
  if (!src) return;
  var b = boards_(readLayout_().layout, true);
  if (!b.main.length) return;
  renderBoard_('main', b.main);
  src.setName(BOARD_TABS.main);
  var ids = { main: src.getSheetId() }, drawn = JSON.parse(props.getProperty('layoutFree') || '[]');
  ['lay', 'boss'].forEach(function (k, i) {
    var sh = ss.getSheetByName(BOARD_TABS[k]);
    if (!sh) {
      sh = src.copyTo(ss);
      sh.setName(BOARD_TABS[k]);
      sh.setHiddenGridlines(src.hasHiddenGridlines());
      try { ss.setActiveSheet(sh); ss.moveActiveSheet(src.getIndex() + 1 + i); } catch (err) {}   // only its place in the row of tabs
    }
    ids[k] = sh.getSheetId();
    // Layout老闆 has no free-area bays at first: the boxes drawn there stay, empty (marked 1), until its own bays need the place
    props.setProperty(tabKey_('layoutFree', k), JSON.stringify(k === 'boss' ? drawn.map(function (d) { return [d[0], d[1], d[2], '', 1]; }) : drawn));
  });
  props.setProperty('boardTabs', JSON.stringify(ids));
  renderBoard_('lay', b.lay.rows);
  renderBoard_('boss', b.boss.rows);
}

/** "B4:C5" → { r, c, h, w }, 1-based. */
function box_(a1) {
  var m = /^([A-Z])(\d+)(?::([A-Z])(\d+))?$/.exec(a1), c = m[1].charCodeAt(0) - 64, r = +m[2];
  return { r: r, c: c, h: m[4] ? +m[4] - r + 1 : 1, w: m[3] ? m[3].charCodeAt(0) - 64 - c + 1 : 1 };
}

function boxHit_(a, b) {
  a = box_(a[0]); b = box_(b[0]);
  return a.c < b.c + b.w && b.c < a.c + a.w && a.r < b.r + b.h && b.r < a.r + a.h;
}

/** Makes the free area's boxes match the board's bays; boxes that stay are not touched. → all boxes there now. */
function drawFree_(sh, k, free, force) {
  var props = PropertiesService.getDocumentProperties(), key = tabKey_('layoutFree', k), F = LAYOUT_FREE;
  var drawn = JSON.parse(props.getProperty(key) || 'null');
  var same = function (a, b) { return a[0] === b[0] && !!a[2] === !!b[2]; };
  var empty = (drawn || []).filter(function (d) { return d[4] && !free.some(function (f) { return boxHit_(d, f); }); });
  var now = free.concat(empty);
  var clear = function (r) { r.breakApart().setBorder(false, false, false, false, false, false).clearContent().clearNote().setBackground('#ffffff'); };
  var frame = function (f) { if (!f[2]) sh.getRange(f[0]).setBorder(true, true, true, true, null, null, '#000000', SpreadsheetApp.BorderStyle.SOLID); };
  var make = function (f) {
    var r = sh.getRange(f[0]);
    if (r.getNumRows() > 1 || r.getNumColumns() > 1) r.merge();
    r.setWrap(true).setHorizontalAlignment('center').setVerticalAlignment('middle');
  };
  if (!drawn || force) {
    clear(sh.getRange(F.row, F.col, F.rows, F.cols));
    now.forEach(make);
    now.forEach(frame);
  } else {
    var gone = drawn.filter(function (d) { return !now.some(function (f) { return same(d, f); }); });
    var fresh = now.filter(function (f) { return !drawn.some(function (d) { return same(d, f); }); });
    gone.forEach(function (d) { clear(sh.getRange(d[0])); });
    fresh.forEach(make);
    // frames: labels such as「201」have none; clearing a box also took the edge it shares with the next one
    (gone.length ? now : fresh).forEach(frame);
  }
  var s = JSON.stringify(now);
  if (props.getProperty(key) !== s) props.setProperty(key, s);
  return now;
}

/** Writes a board's rows into its tab: contents, colours and notes of the boxes that differ; every other cell keeps what it has. */
function renderBoard_(k, rows, force) {
  var sh = boardTab_(k);
  if (!sh) return;
  var props = PropertiesService.getDocumentProperties(), free = drawFree_(sh, k, layoutFree_(rows), force), F = LAYOUT_FREE;
  var A = LAYOUT_AREA, all = sh.getRange(1, 1, A.rows, A.cols);
  var vals = all.getDisplayValues(), bgs = all.getBackgrounds(), notes = all.getNotes(), bySlot = {}, map = {};
  rows.forEach(function (row) { if (!row[4]) (bySlot[bdSlot_(row)] = bySlot[bdSlot_(row)] || []).push(row); });
  LAYOUT_BAYS.concat(free).forEach(function (b) {
    var q = box_(b[0]), R = q.r - 1, C = q.c - 1, text = b[3] || '', note = '', bg = '', old = String(bgs[R][C]).toLowerCase();
    if (!b[2]) {
      var flag = '', lines = [];
      (b[4] ? [] : bySlot[b[1]] || []).forEach(function (row) {
        if (row[1]) lines.push(row[1] + '  ' + row[2]);
        else if (LAYOUT_BG[row[3]]) flag = row[3];
        else if (row[2]) lines.push(row[2]);
      });
      if (flag === '光學') lines.unshift('光學');
      text = (b[3] ? b[3] + '\n' : '') + lines.join(' / ');
      note = b[4] ? '' : b[1];
      map[q.r + ',' + q.c] = b[4] ? '+' + [q.c - F.col, q.r - F.row, q.w, q.h].join(',') : b[1];
      var mine = ['#ffffff', '#fff27a', '#f8cba8', '#f6caab', '#d9d9d9'];
      bg = flag ? LAYOUT_BG[flag] : (mine.indexOf(old) >= 0 ? '#ffffff' : '');
    }
    if (vals[R][C] !== text) sh.getRange(q.r, q.c).setValue(text);
    if (notes[R][C] !== note) sh.getRange(q.r, q.c).setNote(note);
    if (bg && old !== bg) sh.getRange(b[0]).setBackground(bg);
  });
  var s = JSON.stringify(map), key = tabKey_('layoutCells', k);
  if (props.getProperty(key) !== s) props.setProperty(key, s);
  SpreadsheetApp.flush();
}
