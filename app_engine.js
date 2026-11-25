/* تم للتحويلات — ربط منطق النظام بالتخزين المحلي والمزامنة (يُحمَّل بعد code.js) */

/* ===== طبقة البيانات: بديل أوراق جوجل ===== */
function ss_() { return { getUrl: function () { return ''; }, getId: function () { return TAMM.scope; }, getName: function () { return ''; } }; }
function sheet_() { return null; }
const _numSets = {};
function numSet_(e) {
  if (!_numSets[e]) { const o = {}; SCHEMA[e].num.forEach(function (f) { o[f] = 1; }); _numSets[e] = o; }
  return _numSets[e];
}
function rows_(e) {
  const cols = SCHEMA[e].cols, nums = numSet_(e), list = TAMM.list('t_' + e), out = [], first = cols[0][0], nc = cols.length;
  for (let a = 0; a < list.length; a++) {
    const rec = list[a], r = rec.r, s = { _r: rec.id };
    for (let u = 0; u < nc; u++) {
      const f = cols[u][0], l = r[f];
      s[f] = nums[f] ? Number(l) || 0 : l == null ? '' : String(l);
    }
    s[first] !== '' && out.push(s);
  }
  return out;
}
function put_(e, n, t) {
  const cols = SCHEMA[e].cols, nums = numSet_(e), r = {};
  for (let u = 0; u < cols.length; u++) {
    const f = cols[u][0];
    if (nums[f]) { const v = Number(n[f]) || 0; v && (r[f] = v); }
    else { const v = n[f] == null ? '' : String(n[f]); v !== '' && (r[f] = v); }
  }
  const ex = t ? TAMM.get('t_' + e, t) : null, id = t ? String(t) : TAMM.newId();
  TAMM.put('t_' + e, id, ex ? ex.o : TAMM.newOrder(), r);
  n._r = id;
  return n;
}
function write_(e, n, t) { touch_(e); return put_(e, n, t); }
function appendMany_(e, n) {
  if (!n || !n.length) return;
  touch_(e);
  n.forEach(function (s) { put_(e, s, null); });
}
function sameRec_(a, b) {
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (let i = 0; i < ka.length; i++) if (a[ka[i]] !== b[ka[i]]) return false;
  return true;
}
/* يستبدل محتوى الجدول بالقائمة المعطاة، ولا يكتب إلا ما تغيّر فعلاً */
function replaceAll_(e, n) {
  touch_(e);
  const c = 't_' + e, cols = SCHEMA[e].cols, nums = numSet_(e), first = cols[0][0];
  const cur = TAMM.list(c).slice(), byKey = {}, used = {};
  cur.forEach(function (rec) { const k = rec.r[first]; k != null && byKey[k] === undefined && (byKey[k] = rec.id); });
  const plan = (n || []).map(function (s) {
    let id = s._r && TAMM.get(c, s._r) ? String(s._r) : null;
    if (!id) { const k = String(s[first] == null ? '' : s[first]); byKey[k] !== undefined && !used[byKey[k]] && (id = byKey[k]); }
    if (id && used[id]) id = null;
    id && (used[id] = 1);
    const r = {};
    for (let u = 0; u < cols.length; u++) {
      const f = cols[u][0];
      if (nums[f]) { const v = Number(s[f]) || 0; v && (r[f] = v); }
      else { const v = s[f] == null ? '' : String(s[f]); v !== '' && (r[f] = v); }
    }
    return { s: s, id: id, r: r };
  });
  cur.forEach(function (rec) { used[rec.id] || TAMM.remove(c, rec.id); });
  /* هل ترتيب الصفوف الباقية كما هو؟ */
  let last = -1, reorder = false;
  plan.forEach(function (p) {
    if (!p.id) { last = Infinity; return; }
    const o = TAMM.get(c, p.id).o;
    if (o < last) reorder = true;
    last = Math.max(last, o);
  });
  plan.forEach(function (p) {
    const ex = p.id ? TAMM.get(c, p.id) : null;
    if (ex && !reorder) { sameRec_(ex.r, p.r) || TAMM.put(c, p.id, ex.o, p.r); }
    else { p.id = p.id || TAMM.newId(); TAMM.put(c, p.id, TAMM.newOrder(), p.r); }
    p.s._r = p.id;
  });
}
function compactTo_(e, n) {
  const keep = {};
  (n || []).forEach(function (s) { s._r && (keep[s._r] = 1); });
  TAMM.list('t_' + e).slice().forEach(function (rec) { keep[rec.id] || TAMM.remove('t_' + e, rec.id); });
}

/* ===== الأرقام التسلسلية ===== */
const SEQ_SRC = { SEQ: ['transfers', 'id'], VSEQ: ['vendors', 'key'], MSEQ: ['movements', 'id'], CSEQ: ['messages', 'id'], PSEQ: ['plans', 'id'], KSEQ: ['transfers', 'batchId'], GSEQ: ['transfers', 'groupId'] };
const SEQ_KEYS = Object.keys(SEQ_SRC);
const _seqEm = {};
function seqFloor_(k) {
  let a = Number(TAMM.props[k]) || 0;
  const src = SEQ_SRC[k];
  if (src) TAMM.list('t_' + src[0]).forEach(function (rec) { const m = /(\d+)$/.exec(String(rec.r[src[1]] || '')); m && (a = Math.max(a, Number(m[1]))); });
  return Math.max(a, _seqEm[k] || 0);
}
function seqAlloc_(e, n, t) {
  return {
    next: function () {
      let a = TAMM.seq.take(e);
      if (!a) { a = seqFloor_(e) + 1; _seqEm[e] = a; }
      return n + ('0000000' + a).slice(-t);
    },
    save: function () {}
  };
}

/* ===== الملفات ===== */
async function fileOut_(e) {
  if (!e) throw new Error('لا يوجد ملف مرفق، أو حُذف تلقائياً بعد انتهاء مدة الحفظ.');
  const f = await TAMM.files.get(e);
  return { name: f.name, mime: f.mime, data: f.data };
}
function deleteFile_(e) { e && TAMM.files.del(e); }
function store_() { return null; }

/* ===== ما لا يعمل خارج خوادم جوجل ===== */
/* القراءة الذكية للإيصالات المصوّرة (صور، لقطات شاشة، PDF ممسوح): تتم عبر سكربت Google الخاص بالعميل */
async function ocrBatch(e, n, t) {
  const r = auth_(e, OCR_ROLES);
  if (!Array.isArray(n) || !n.length) return [];
  if (n.length > OCR_MAX_BATCH) throw new Error('عدد الملفات في الطلب الواحد أكبر من المسموح.');
  if (!TAMM.drive.on()) throw new Error('القراءة الذكية للإيصالات المصوّرة تحتاج ربط Google Drive (Drive API) من الإعدادات.');
  const c = CacheService.getScriptCache(), k = 'ocr_' + r.username, used = Number(c.get(k) || 0);
  if (used + n.length > OCR_PER_HOUR) throw new Error('تجاوزت حد القراءة الذكية لهذه الساعة — حاول لاحقاً.');
  c.put(k, String(used + n.length), 3600);
  t = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(String(t || '')) ? String(t) : '';
  const items = n.map(function (x) {
    const mime = String(x && x.mime || ''), data = String(x && x.data || '');
    return ['image/png', 'image/jpeg', 'application/pdf'].indexOf(mime) >= 0 && data && data.length <= OCR_MAX_ITEM * 1.4 ? { mime: mime, data: data } : { mime: '', data: '' };
  });
  if (!items.some(function (x) { return x.data; })) return n.map(function () { return ''; });
  const res = await TAMM.drive.call('ocr', { items: items, lang: t });
  const texts = Array.isArray(res.texts) ? res.texts : [];
  return n.map(function (_, i) { return String(texts[i] || '').slice(0, 2e4); });
}
async function ocrSelfTest(e) {
  auth_(e, ['admin', 'officer']);
  if (!TAMM.drive.on()) return { ok: false, ms: 0, text: '' };
  const t0 = Date.now();
  try { const p = await TAMM.drive.call('ping', {}); return { ok: Number(p.v) >= 2, ms: Date.now() - t0, text: Number(p.v) >= 2 ? 'TAMM' : '' }; }
  catch (x) { return { ok: false, ms: Date.now() - t0, text: '' }; }
}
function ensureMaintenance_() {}
function ensureWaTrigger_() {}
function fromTrigger_(e) { return !!e && e.triggerUid === 'app'; }

/* ===== الأرشفة الدورية: تُنقل السجلات القديمة إلى أرشيف السحابة ===== */
function archiveOld_(e) {
  const n = Date.now() - ARCHIVE_DAYS * 864e5, t = e.requireConfirm !== !1;
  const r = {
    transfers: function (o) { return (o.status === ST.DONE || o.status === ST.CANC || o.status === ST.PAID && !t) && ts_(o.updatedAt || o.paidAt || o.createdAt) < n; },
    movements: function (o) { return ts_(o.createdAt) < n; },
    log: function (o) { return ts_(o.time) < n; }
  };
  Object.keys(r).forEach(function (o) {
    const i = rows_(o);
    if (i.length < ARCHIVE_MIN_ROWS) return;
    const a = i.filter(r[o]);
    if (!a.length) return;
    const recs = a.map(function (s) { const x = TAMM.get('t_' + o, s._r); return { id: x.id, o: x.o, r: x.r }; });
    TAMM.backend.archive('t_' + o, recs);
    a.forEach(function (s) { TAMM.remove('t_' + o, s._r); });
    log_({ username: 'النظام' }, '', 'أرشفة دورية', SCHEMA[o].name + ': نُقل ' + a.length + ' سجل إلى الأرشيف');
  });
}

/* ===== تصدير الأرشيف: السجلات الأقدم من مدة الحفظ تبقى في السحابة وتُصدَّر إلى Excel عند الحاجة ===== */
const ARCH_TABLES = { transfers: 'createdAt', movements: 'date', log: 'time' };
const ARCH_HIDE = { vendorKey: 1, attachId: 1, receiptId: 1, receiptHash: 1, invKey: 1, allocations: 1, filesPurgedAt: 1, agentKey: 1 };
async function archiveExport(e, n, t, r) {
  const u = auth_(e, ['admin', 'officer']);
  n = String(n || '');
  if (!ARCH_TABLES[n]) throw new Error('اختر نوع السجلات.');
  const D = /^\d{4}-\d{2}-\d{2}$/;
  t = D.test(String(t || '')) ? String(t) : ''; r = D.test(String(r || '')) ? String(r) : '';
  if (t && r && t > r) throw new Error('تاريخ البداية بعد تاريخ النهاية.');
  if (!TAMM.backend.readArchive) throw new Error('الأرشيف غير متاح في هذه النسخة.');
  const all = await TAMM.backend.readArchive('t_' + n);
  const cols = SCHEMA[n].cols.filter(function (c) { return !ARCH_HIDE[c[0]]; }), nums = numSet_(n), f = ARCH_TABLES[n];
  const rows = [];
  all.forEach(function (x) {
    const d = String(x[f] || x.createdAt || '').slice(0, 10);
    if (t && d < t || r && d > r) return;
    rows.push(cols.map(function (c) { const v = x[c[0]]; return nums[c[0]] ? Number(v) || 0 : v == null ? '' : String(v); }));
  });
  const di = cols.findIndex(function (c) { return c[0] === f; });
  rows.sort(function (a, b) { return String(a[di]) < String(b[di]) ? -1 : String(a[di]) > String(b[di]) ? 1 : 0; });
  log_(u, '', 'تصدير الأرشيف', SCHEMA[n].name + ': ' + rows.length + ' سجل' + (t || r ? ' (' + (t || '…') + ' — ' + (r || '…') + ')' : ''));
  return { name: SCHEMA[n].name, total: all.length, days: ARCHIVE_DAYS, header: cols.map(function (c) { return c[1]; }), rows: rows.slice(0, 100000) };
}
API_FNS.archiveExport = 1;

/* تصدير الأرشيف تلقائياً إلى Google Drive كل شهر أو شهرين: يُحفظ ما أُرشف منذ آخر تصدير في ملفات CSV داخل مجلد «الأرشيف» */
function archInfo_() {
  return { auto: Number(TAMM.props.ARCH_AUTO) || 0, last: TAMM.props.ARCH_AUTO_LAST || '', note: TAMM.props.ARCH_AUTO_NOTE || '', drive: TAMM.drive.on(), bridge: Number(TAMM.props.DRIVE_V) || 1, days: ARCHIVE_DAYS };
}
function archiveInfo(e) { auth_(e, ['admin', 'officer']); return archInfo_(); }
function archiveAuto(e, n) {
  const u = auth_(e, ['admin']);
  n = [0, 1, 2].indexOf(Number(n)) >= 0 ? Number(n) : 0;
  if (n && !(TAMM.drive.on() && Number(TAMM.props.DRIVE_V) >= 3)) throw new Error('التصدير التلقائي يحتاج ربط Google Drive بآخر كود ربط: انسخ كود الربط من بطاقة Google Drive وانشره إصداراً جديداً، ثم اضغط «حفظ واختبار».');
  TAMM.kvSet('props', 'ARCH_AUTO', String(n));
  log_(u, '', 'تصدير الأرشيف التلقائي', n ? 'كل ' + (n === 1 ? 'شهر' : 'شهرين') : 'إيقاف');
  return archInfo_();
}
API_FNS.archiveInfo = 1; API_FNS.archiveAuto = 1;
function csv_(header, rows) {
  const q = function (v) { v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return [header].concat(rows).map(function (r) { return r.map(q).join(','); }).join('\r\n');
}
function monthsBetween_(a, b) { return (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7)); }
TAMM.archiveAutoRun = async function (force) {
  const n = Number(TAMM.props.ARCH_AUTO) || 0, day = today_(), last = TAMM.props.ARCH_AUTO_LAST || '';
  if (!n || !TAMM.backend.readArchive || !(TAMM.drive.on() && Number(TAMM.props.DRIVE_V) >= 3)) return 0;
  if (!force && last && (monthsBetween_(last, day) < n || day.slice(8) < last.slice(8) && monthsBetween_(last, day) === n)) return 0;
  let files = 0, total = 0;
  try {
    for (const tb of Object.keys(ARCH_TABLES)) {
      const key = 'ARCH_AT_' + tb, since = Number(TAMM.props[key]) || 0;
      const all = (await TAMM.backend.readArchive('t_' + tb)).filter(function (x) { return (x.__u || 0) > since; });
      if (!all.length) continue;
      const cols = SCHEMA[tb].cols.filter(function (c) { return !ARCH_HIDE[c[0]]; }), nums = numSet_(tb), f = ARCH_TABLES[tb];
      all.sort(function (a, b) { return String(a[f] || '') < String(b[f] || '') ? -1 : 1; });
      const top = all.reduce(function (m, x) { return Math.max(m, x.__u || 0); }, since);
      const parts = Math.ceil(all.length / 5000);
      for (let p = 0; p < parts; p++) {
        const rows = all.slice(p * 5000, p * 5000 + 5000).map(function (x) { return cols.map(function (c) { const v = x[c[0]]; return nums[c[0]] ? Number(v) || 0 : v == null ? '' : String(v); }); });
        await TAMM.drive.call('arch', { name: 'أرشيف ' + SCHEMA[tb].name + ' حتى ' + day + (parts > 1 ? ' (' + (p + 1) + ' من ' + parts + ')' : ''), text: csv_(cols.map(function (c) { return c[1]; }), rows) });
        files++;
      }
      total += all.length;
      TAMM.kvSet('props', key, String(top)); TAMM.flush();
    }
    TAMM.kvSet('props', 'ARCH_AUTO_LAST', day);
    TAMM.kvSet('props', 'ARCH_AUTO_NOTE', total ? 'حُفظ ' + total + ' سجل في ' + files + ' ملف' : 'لا جديد في الأرشيف');
    if (total) log_({ username: 'النظام' }, '', 'تصدير الأرشيف التلقائي', total + ' سجل في ' + files + ' ملف إلى Google Drive');
  } catch (x) {
    TAMM.kvSet('props', 'ARCH_AUTO_NOTE', 'تعذّر التصدير: ' + String(x && x.message || x).slice(0, 160));
  } finally { TAMM.flush(); }
  return total;
};
async function archiveAutoNow(e) { auth_(e, ['admin']); if (!(Number(TAMM.props.ARCH_AUTO) || 0)) throw new Error('فعّل التصدير التلقائي أولاً.'); await TAMM.archiveAutoRun(true); return archInfo_(); }
API_FNS.archiveAutoNow = 1;

/* ===== حفظ الإيصالات في Google Drive الخاص بالعميل ===== */
function driveInfo(e) {
  auth_(e, ['admin']);
  return {
    cloud: TAMM.mode === 'cloud', on: TAMM.drive.on(), url: TAMM.props.DRIVE_URL || '',
    keep: TAMM.drive.keep(), folder: TAMM.props.DRIVE_FOLDER || '', linkedAt: TAMM.props.DRIVE_AT || '',
    pending: TAMM.driveQ.size(), v: Number(TAMM.props.DRIVE_V) || 1
  };
}
async function driveLink(e, n, t) {
  const r = auth_(e, ['admin']);
  if (TAMM.mode !== 'cloud') throw new Error('حفظ الإيصالات في Google Drive يعمل بعد ربط النسخة بقاعدة البيانات السحابية.');
  n = String(n || '').trim().split('?')[0].split('#')[0];
  if (!TAMM.drive.validUrl(n)) throw new Error('الصق رابط Web app كما يظهر بعد النشر، وينتهي بـ ‎/exec');
  let k = n === TAMM.props.DRIVE_URL ? TAMM.props.DRIVE_KEY || '' : '';
  if (!k) { const a = new Uint8Array(40); crypto.getRandomValues(a); k = Array.from(a, function (b) { return 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'.charAt(b % 56); }).join(''); }
  const res = await TAMM.drive.call('pair', {}, n, k);
  const first = !TAMM.drive.on();
  TAMM.kvSet('props', 'DRIVE_URL', n);
  TAMM.kvSet('props', 'DRIVE_KEY', k);
  TAMM.kvSet('props', 'DRIVE_KEEP', t === false ? '0' : '1');
  TAMM.kvSet('props', 'DRIVE_FOLDER', String(res.folder || ''));
  TAMM.kvSet('props', 'DRIVE_V', String(Number(res.v) || 1));
  TAMM.kvSet('props', 'DRIVE_AT', now_());
  TAMM.arKick(3000);
  log_(r, '', 'ربط Google Drive', first ? 'بدء حفظ الإيصالات في Google Drive' : 'تحديث ربط Google Drive');
  /* الإيصالات المحفوظة قبل الربط تُنقل تدريجياً */
  setTimeout(function () {
    TAMM.backend.pendingDrive(true).then(function (ids) { ids.forEach(function (id) { TAMM.driveQ.add(id); }); }).catch(function () {});
  }, 1500);
  return driveInfo(e);
}
function driveKeep(e, n) {
  auth_(e, ['admin']);
  TAMM.kvSet('props', 'DRIVE_KEEP', n === false ? '0' : '1');
  return driveInfo(e);
}
API_FNS.driveInfo = 1; API_FNS.driveLink = 1; API_FNS.driveKeep = 1;

/* ===== تشغيل دوال النظام من الواجهة ===== */
(function (G) {
  'use strict';
  const FN_SEQ = {
    submitBatch: ['SEQ', 'VSEQ', 'KSEQ'], submitDistributed: ['SEQ', 'VSEQ', 'GSEQ'], resubmitTransfer: ['VSEQ'], saveVendor: ['VSEQ'],
    importVendors: ['VSEQ'], markPaid: ['MSEQ'], applyReceipts: ['MSEQ'], applyReceipt: ['MSEQ'], chatSend: ['CSEQ'], savePlan: ['PSEQ']
  };
  function maxLen(a, depth) {
    let m = 0;
    if (Array.isArray(a)) { m = a.length; if (depth) a.forEach(function (x) { m = Math.max(m, maxLen(x, depth - 1)); }); }
    else if (a && typeof a === 'object' && depth) Object.keys(a).forEach(function (k) { m = Math.max(m, maxLen(a[k], depth - 1)); });
    return m;
  }
  function clone(v) { return v === undefined ? null : JSON.parse(JSON.stringify(v)); }

  /* الترجمة الآلية للأسماء اللاتينية غير متاحة داخل التطبيق: تُعلَّم هذه الأسماء بأنها «بلا اسم عربي»
     حتى لا تبقى الواجهة (في أي نسخة) تعيد طلب ترجمتها بلا نهاية. الاسم العربي يُدخل يدوياً من تعديل المورد. */
  function markLatin_() {
    let n = 0;
    rows_('vendors').forEach(function (v) {
      if (!v.nameAr && latinName_(v.name)) { v.nameAr = '-'; put_('vendors', v, v._r); n++; }
    });
    return n;
  }
  G.fillArNames = function (e) {
    auth_(e, ['admin', 'officer', 'accmgr']);
    markLatin_();
    return { done: 0, left: 0, vendors: vendorsOut_() };
  };
  /* ترجمة الأسماء اللاتينية إلى العربية في الخلفية عبر سكربت Google (إن كان مربوطاً بإصداره الحديث).
     تعمل على دفعات صغيرة، وكل اسم يُحاوَل مرة واحدة فقط، فلا تتكرر ولا تعطّل الواجهة. */
  let arBusy = false, arTimer = null;
  function arTried_() { try { const a = JSON.parse(TAMM.props.AR_TRIED || '[]'); return Array.isArray(a) ? a : []; } catch (x) { return []; } }
  TAMM.arJob = async function () {
    if (arBusy || !trOn_()) return 0;
    arBusy = true;
    let total = 0;
    try {
      for (let round = 0; round < 60; round++) {
        const tried = {}; arTried_().forEach(function (k) { tried[k] = 1; });
        const part = rows_('vendors').filter(function (v) { return (!v.nameAr || v.nameAr === '-') && latinName_(v.name) && !tried[v.key]; }).slice(0, 40);
        if (!part.length) break;
        let names;
        try { names = (await TAMM.drive.call('tr', { names: part.map(function (v) { return v.name; }) })).names; } catch (x) { break; }
        if (!Array.isArray(names)) break;
        const cur = {}, at = now_(), failed = [];
        rows_('vendors').forEach(function (v) { cur[v.key] = v; });
        let did = 0;
        part.forEach(function (p, i) {
          const v = cur[p.key], a = arTidy_(String(names[i] || ''));
          if (!v || (v.nameAr && v.nameAr !== '-')) return;
          if (a && /[\u0600-\u06FF]/.test(a)) { v.nameAr = a; v.updatedAt = at; put_('vendors', v, v._r); did++; }
          else { failed.push(p.key); if (!v.nameAr) { v.nameAr = '-'; put_('vendors', v, v._r); } }
        });
        if (failed.length) TAMM.kvSet('props', 'AR_TRIED', JSON.stringify(arTried_().concat(failed).slice(-6000)));
        if (did) { try { touch_('vendors'); } catch (x) {} }
        TAMM.flush();
        total += did;
        await new Promise(function (r) { setTimeout(r, 300); });
      }
    } finally { arBusy = false; TAMM.flush(); }
    return total;
  };
  TAMM.arKick = function (ms) { clearTimeout(arTimer); arTimer = setTimeout(function () { TAMM.arJob().catch(function () {}); }, ms == null ? 2500 : ms); };
  TAMM.markLatin = markLatin_;
  function trOn_() { return TAMM.drive.on() && Number(TAMM.props.DRIVE_V) >= 2; }
  function confirmEmpty_() {
    if (TAMM.mode === 'cloud' && !(TAMM.backend.serverSeen && TAMM.backend.serverSeen('t_users')))
      throw new Error('تعذّر التأكد من بيانات النظام من السحابة. تحقق من الإنترنت ثم أعد فتح التطبيق.');
  }
  TAMM.run = function (name, args) {
    return TAMM.bootPromise.then(async function () {
      if (!Object.prototype.hasOwnProperty.call(API_FNS, name) || typeof G[name] !== 'function') throw new Error('عملية غير معروفة.');
      args = clone(Array.prototype.slice.call(args || [], 0, 12));
      const keys = FN_SEQ[name];
      if (keys) await TAMM.seq.ensure(keys, 3 + maxLen(args, 2), seqFloor_);
      _lic = void 0; _touched = !1;
      /* لا يُنشأ مدير النظام ولا تُعرض شاشة «أول تشغيل» إلا بعد أن تؤكد السحابة أن النظام فارغ فعلاً */
      if (name === 'setupAdmin') confirmEmpty_();
      let r;
      try {
        r = G[name].apply(null, args);
        if (r && typeof r.then === 'function') r = await r;
        if (name === 'importVendors' || name === 'saveVendor') { markLatin_(); TAMM.arKick(); if (r && r.vendors) r.vendors = vendorsOut_(); else if (name === 'saveVendor' && Array.isArray(r)) r = vendorsOut_(); }
      } finally { TAMM.flush(); }
      if (name === 'getBootstrap' && r && r.needsSetup) confirmEmpty_();
      if (name === 'importVendors' && TAMM.backend.idle) await TAMM.backend.idle(25000);
      TAMM.seq.topUp(SEQ_KEYS, seqFloor_);
      return clone(r);
    });
  };

  /* بديل google.script.run */
  function runner(ok, fail) {
    return new Proxy({}, {
      get: function (_, k) {
        if (k === 'withSuccessHandler') return function (f) { return runner(f, fail); };
        if (k === 'withFailureHandler') return function (f) { return runner(ok, f); };
        if (k === 'withUserObject') return function () { return runner(ok, fail); };
        return function () {
          const args = arguments;
          TAMM.run(String(k), args).then(function (v) { ok && ok(v); }, function (e) {
            const err = e instanceof Error ? e : new Error(String(e));
            fail ? fail(err) : console.error(err);
          });
        };
      }
    });
  }
  G.google = { script: { run: runner(null, null), host: { close: function () {} } } };

  /* ===== الإقلاع ===== */
  function parseCfg(t) {
    t = String(t || '').replace(/^﻿/, '');
    const i = t.indexOf('{'), j = t.lastIndexOf('}');
    if (i < 0 || j < i) return {};
    let body = t.slice(i, j + 1);
    try { return JSON.parse(body); } catch (e) {}
    /* صيغة كائن جافاسكربت كما تُنسخ من لوحة Firebase */
    try {
      body = body.replace(/\/\/[^\n"]*$/gm, '').replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":').replace(/'/g, '"').replace(/,\s*}/g, '}');
      return JSON.parse(body);
    } catch (e) { return { _bad: true }; }
  }
  function loadJs(urls) {
    return new Promise(function (res, rej) {
      let i = 0;
      (function next() {
        if (i >= urls.length) return rej(new Error('تعذّر تحميل مكتبة المزامنة. تحقق من الإنترنت ثم أعد فتح التطبيق.'));
        const s = document.createElement('script');
        s.src = urls[i++]; s.onload = function () { res(); }; s.onerror = function () { s.remove(); next(); };
        document.head.appendChild(s);
      })();
    });
  }
  /* فك تشفير ملف الربط: PBKDF2-SHA256 ثم AES-256-CBC مع HMAC-SHA256 */
  function b64Bytes(t) { const b = atob(String(t || '')), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  TAMM.unlockLink = async function (datText, code) {
    try {
      const d = JSON.parse(String(datText).replace(/^\uFEFF/, '')), C = G.crypto.subtle;
      if (d.v !== 1) return null;
      const pw = new TextEncoder().encode(String(code).toUpperCase().replace(/[^A-Z0-9]/g, ''));
      const salt = b64Bytes(d.s), iv = b64Bytes(d.i), ct = b64Bytes(d.c), mac = b64Bytes(d.m);
      const iter = Math.max(1000, Math.min(2000000, Number(d.n) || 150000));
      const base = await C.importKey('raw', pw, 'PBKDF2', false, ['deriveBits']);
      const bits = new Uint8Array(await C.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: iter }, base, 512));
      const kMac = await C.importKey('raw', bits.slice(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
      const all = new Uint8Array(salt.length + iv.length + ct.length); all.set(salt); all.set(iv, salt.length); all.set(ct, salt.length + iv.length);
      if (!await C.verify('HMAC', kMac, mac, all)) return null;
      const kEnc = await C.importKey('raw', bits.slice(0, 32), { name: 'AES-CBC' }, false, ['decrypt']);
      const plain = await C.decrypt({ name: 'AES-CBC', iv: iv }, kEnc, ct);
      const cfg = parseCfg(new TextDecoder().decode(plain));
      return cfg && cfg.projectId && cfg.apiKey && !cfg._bad ? cfg : null;
    } catch (e) { return null; }
  };
  const FB_VER = '10.14.1';
  function fbUrls(n) { return ['vendor/firebase-' + n + '-compat.js', 'https://www.gstatic.com/firebasejs/' + FB_VER + '/firebase-' + n + '-compat.js']; }

  TAMM.cols = Object.keys(SCHEMA).map(function (k) { return 't_' + k; }).concat(['props', 'live']);
  TAMM.boot = async function (opt) {
    opt = opt || {};
    let cfg = opt.cfg;
    if (!cfg) {
      let txt = '';
      try { const r = await fetch('firebase_config.txt', { cache: 'no-store' }); txt = r.ok ? await r.text() : ''; } catch (e) {}
      cfg = parseCfg(txt);
    }
    if (cfg._bad) throw new Error('ملف firebase_config.txt غير مكتوب بصيغة صحيحة.');
    const onWeb = !opt.cfg && typeof location !== 'undefined' && location.protocol === 'https:';
    if (!cfg.projectId && onWeb) {
      /* نسخة الويب: بيانات الربط مشفّرة، وتُفتح بكود الربط المحفوظ على هذا الجهاز */
      let dat = '';
      try { const r = await fetch('link.dat', { cache: 'no-store' }); dat = r.ok ? await r.text() : ''; } catch (e) {}
      if (!dat) {
        try { dat = TAMM.ls.get('tamm_link_dat', ''); } catch (e) {}
        if (!dat) throw new Error('تعذّر تحميل بيانات الربط. تحقق من الإنترنت ثم أعد المحاولة.');
      } else TAMM.ls.set('tamm_link_dat', dat);
      const code = TAMM.ls.get('tamm_link_code', '');
      if (!code) throw new Error('NEED_CODE');
      cfg = await TAMM.unlockLink(dat, code);
      if (!cfg) throw new Error('BAD_CODE');
    }
    TAMM.cfg = cfg;
    if (cfg.projectId && cfg.apiKey) {
      TAMM.scope = String(cfg.projectId);
      if (!opt.firebase) { await loadJs(fbUrls('app')); await loadJs(fbUrls('auth')); await loadJs(fbUrls('firestore')); }
      TAMM.backend = new TAMM.FirestoreBackend(opt.firebase || G.firebase, cfg, TAMM.cols);
      TAMM.mode = 'cloud';
    } else {
      if (onWeb) throw new Error('هذه النسخة غير مربوطة بقاعدة البيانات.');
      let id = TAMM.ls.get('tamm_local_id', '');
      if (!id) { id = 'local-' + TAMM.newId(); TAMM.ls.set('tamm_local_id', id); }
      TAMM.scope = id;
      TAMM.backend = new TAMM.LocalBackend(TAMM.cols);
      TAMM.mode = 'local';
    }
    /* إصلاح التخزين المحلي بطلب من المستخدم: تُمسح النسخة المحلية ويُعاد التحميل من السحابة */
    if (TAMM.ls.get('tamm_wipe', 0)) {
      TAMM.ls.set('tamm_wipe', 0);
      try {
        Object.keys(G.localStorage || {}).forEach(function (k) { /^tamm_synced_/.test(k) && G.localStorage.removeItem(k); });
        const idb = G.indexedDB;
        if (idb) {
          let names = [];
          try { names = idb.databases ? (await Promise.race([idb.databases(), new Promise(function (r) { setTimeout(function () { r([]); }, 3000); })])).map(function (d) { return d.name; }) : []; } catch (x) {}
          names.filter(function (n) { return /^firestore\//.test(String(n)); }).forEach(function (n) { try { idb.deleteDatabase(n); } catch (x) {} });
          await new Promise(function (r) { setTimeout(r, 600); });
        }
      } catch (x) {}
    }
    await TAMM.backend.init();
    /* لا مستخدمين محلياً ولم تؤكد السحابة ذلك بعد: ننتظر تأكيدها قبل فتح الواجهة */
    if (TAMM.mode === 'cloud' && !TAMM.list('t_users').length && TAMM.backend.waitServer) await TAMM.backend.waitServer('t_users', TAMM.bootWait || 30000);
    try { if (TAMM.list('t_users').length && TAMM.markLatin()) TAMM.flush(); } catch (x) {}
    opt.noMaint || TAMM.arKick(15000);
    TAMM.ready = true;
    TAMM.seq.topUp(SEQ_KEYS, seqFloor_);
    TAMM.drive.on() && TAMM.driveQ.kick(8000);
    opt.noMaint || setTimeout(TAMM.maintain, 20000 + Math.floor(Math.random() * 20000));
    return TAMM.mode;
  };
  /* الصيانة اليومية: يشغّلها أول جهاز يُفتح في اليوم، بشرط أن تكون ساعته مطابقة لساعة الخادم */
  TAMM.maintain = function () {
    let day;
    try { day = today_(); if (TAMM.props.MAINT_DAY === day || !rows_('users').length) return Promise.resolve(false); } catch (e) { return Promise.resolve(false); }
    return Promise.resolve().then(function () { return TAMM.backend.serverNow(); }).then(function (t) {
      if (!t || Math.abs(t - Date.now()) > 6 * 36e5) return false;
      if (TAMM.props.MAINT_DAY === day || today_() !== day) return false;
      try {
        TAMM.kvSet('props', 'MAINT_DAY', day);
        _lic = void 0; _touched = !1;
        dailyMaintenance({ triggerUid: 'app' });
      } catch (e) { console.warn('maintenance: ' + e); } finally { TAMM.flush(); }
      setTimeout(function () { TAMM.archiveAutoRun().catch(function () {}); }, 8000);
      TAMM.drive.on() && TAMM.backend.pendingDrive(false).then(function (ids) { ids.forEach(function (id) { TAMM.driveQ.add(id); }); }).catch(function () {});
      return true;
    }, function () { return false; });
  };
  let bootRes, bootRej;
  TAMM.bootPromise = new Promise(function (a, b) { bootRes = a; bootRej = b; });
  TAMM.bootPromise.catch(function () {});
  TAMM.start = function (opt) {
    return TAMM.boot(opt).then(function (m) { bootRes(m); return m; }, function (e) { bootRej(e); throw e; });
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* نداء من صفحة الواجهة: المعطيات والنتيجة نصوص JSON */
TAMM.runJson = function (name, json) {
  return TAMM.run(name, JSON.parse(json || '[]')).then(function (v) { return JSON.stringify(v); });
};
