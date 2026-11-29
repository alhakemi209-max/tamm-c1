/**
 * تم للتحويلات — حفظ الإيصالات في Google Drive وقراءتها
 *
 * يُنشر مرة واحدة من حساب Google الخاص بالشركة:
 *   Deploy ← New deployment ← Web app
 *   Execute as: Me   ·   Who has access: Anyone
 * ثم يُلصق رابط Web app في التطبيق: الإعدادات ← حفظ الإيصالات في Google Drive.
 *
 * تُحفظ الإيصالات في مجلد «تم للتحويلات - الإيصالات» مرتبة حسب الشهر.
 * قراءة نص الإيصالات المصوّرة وترجمة أسماء الموردين تتمّان من هذا الحساب أيضاً.
 * نسخ الأرشيف الدورية تُحفظ في المجلد الفرعي «الأرشيف».
 * المساعد الذكي يتصل بمزوّد الذكاء الاصطناعي من هنا، ومفتاحه محفوظ في خصائص هذا السكربت فقط.
 * عند تحديث هذا الكود: Deploy ← Manage deployments ← Edit ← Version: New version ← Deploy (يبقى الرابط نفسه).
 * لربط السكربت بنسخة أخرى من التطبيق شغّل الدالة resetLink من المحرر.
 */
const FOLDER_NAME = 'تم للتحويلات - الإيصالات';
const MARK = 'tamm-receipt';
const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;
const VERSION = 5;
const AI_URL = 'https://openrouter.ai/api/v1/chat/completions';
const ARCHIVE_FOLDER = 'الأرشيف';
const OCR_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const OCR_MAX = 2 * 1024 * 1024;

function doGet() {
  return out_({ ok: true, app: 'tamm-drive', v: VERSION });
}

function doPost(e) {
  let q;
  try { q = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (x) { return out_({ ok: false, error: 'REQUEST' }); }
  try { return out_(Object.assign({ ok: true }, handle_(q || {}))); }
  catch (x) { return out_({ ok: false, error: String((x && x.message) || x).slice(0, 200) }); }
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function same_(a, b) {
  a = String(a || ''); b = String(b || '');
  if (!a || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function locked_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function handle_(q) {
  const P = PropertiesService.getScriptProperties();
  const k = String(q.k || '');
  if (!/^[A-Za-z0-9]{32,64}$/.test(k)) throw new Error('KEY');

  if (q.a === 'pair') {
    locked_(function () {
      const cur = P.getProperty('KEY') || '';
      if (cur && !same_(cur, k)) throw new Error('PAIRED');
      if (!cur) P.setProperty('KEY', k);
    });
    const f = root_();
    return { folder: f.getUrl(), v: VERSION };
  }

  if (!same_(P.getProperty('KEY') || '', k)) throw new Error('KEY');

  if (q.a === 'ping') return { folder: root_().getUrl(), v: VERSION, ai: { model: P.getProperty('AI_MODEL') || '', key: !!P.getProperty('AI_KEY') }, push: !!P.getProperty('PUSH_SA') };

  if (q.a === 'aiset') return aiSet_(P, q);

  if (q.a === 'ai') return aiCall_(P, q);

  if (q.a === 'pushset') return pushSet_(P, q);

  if (q.a === 'push') return pushSend_(P, q);

  if (q.a === 'ocr') return { texts: ocr_(q.items, q.lang) };

  if (q.a === 'tr') return { names: translate_(q.names) };

  if (q.a === 'arch') {
    const text = String(q.text || '');
    if (!text || text.length > 12 * 1024 * 1024) throw new Error('SIZE');
    const name = String(q.name || 'أرشيف').replace(/[\\\/:*?"<>|\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) || 'أرشيف';
    const file = month_(ARCHIVE_FOLDER).createFile(Utilities.newBlob('\uFEFF' + text, 'text/csv', name + '.csv'));
    file.setDescription('tamm-archive');
    return { id: file.getId() };
  }

  if (q.a === 'put') {
    const mime = String(q.mime || '');
    if (TYPES.indexOf(mime) < 0) throw new Error('TYPE');
    const data = String(q.data || '');
    if (!data || data.length > MAX_BYTES * 1.4) throw new Error('SIZE');
    const bytes = Utilities.base64Decode(data);
    if (!bytes.length || bytes.length > MAX_BYTES) throw new Error('SIZE');
    const name = String(q.name || 'إيصال').replace(/[\\\/:*?"<>|\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) || 'إيصال';
    const month = /^\d{4}-\d{2}$/.test(String(q.month || '')) ? String(q.month) : Utilities.formatDate(new Date(), 'Asia/Riyadh', 'yyyy-MM');
    const file = month_(month).createFile(Utilities.newBlob(bytes, mime, name));
    file.setDescription(MARK);
    return { id: file.getId() };
  }

  if (q.a === 'get' || q.a === 'del') {
    let f = null;
    try { f = DriveApp.getFileById(String(q.id || '')); } catch (x) { f = null; }
    if (!f || f.getDescription() !== MARK) throw new Error('NOTFOUND');
    if (q.a === 'del') { f.setTrashed(true); return {}; }
    if (f.isTrashed()) throw new Error('NOTFOUND');
    const b = f.getBlob();
    return { name: f.getName(), mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) };
  }

  throw new Error('ACTION');
}

/* قراءة نص الصور وملفات PDF: يُحوَّل الملف مؤقتاً إلى مستند، يُقرأ نصه، ثم يُحذف */
function ocr_(items, lang) {
  items = Array.isArray(items) ? items.slice(0, 10) : [];
  const out = items.map(function () { return ''; });
  lang = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(String(lang || '')) ? String(lang) : '';
  const head = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  const reqs = [], at = [];
  items.forEach(function (it, i) {
    const mime = String((it && it.mime) || ''), data = String((it && it.data) || '');
    if (OCR_TYPES.indexOf(mime) < 0 || !data || data.length > OCR_MAX * 1.4) return;
    let bytes;
    try { bytes = Utilities.base64Decode(data); } catch (x) { return; }
    if (!bytes.length || bytes.length > OCR_MAX) return;
    const bd = 'tamm' + Utilities.getUuid().replace(/-/g, '');
    const pre = '--' + bd + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify({ name: 'tamm-ocr-' + i, mimeType: 'application/vnd.google-apps.document' }) +
      '\r\n--' + bd + '\r\nContent-Type: ' + mime + '\r\n\r\n';
    const payload = Utilities.newBlob(pre).getBytes().concat(bytes).concat(Utilities.newBlob('\r\n--' + bd + '--').getBytes());
    reqs.push({
      url: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id' + (lang ? '&ocrLanguage=' + encodeURIComponent(lang) : ''),
      method: 'post', contentType: 'multipart/related; boundary=' + bd, payload: payload, headers: head, muteHttpExceptions: true
    });
    at.push(i);
  });
  if (!reqs.length) return out;
  const made = UrlFetchApp.fetchAll(reqs);
  const ids = made.map(function (r) {
    if (r.getResponseCode() >= 300) return '';
    try { return JSON.parse(r.getContentText()).id || ''; } catch (x) { return ''; }
  });
  const good = ids.filter(Boolean);
  if (!good.length) {
    const code = made[0].getResponseCode(), txt = String(made[0].getContentText() || '');
    if (code === 401 || code === 403 || /insufficient|scope|unauthorized/i.test(txt)) throw new Error('OCR_AUTH');
    if (code === 429 || /rateLimit|quota/i.test(txt)) throw new Error('OCR_BUSY');
    throw new Error('OCR_FAIL ' + code);
  }
  const text = {};
  try {
    UrlFetchApp.fetchAll(good.map(function (id) {
      return { url: 'https://www.googleapis.com/drive/v3/files/' + id + '/export?mimeType=text/plain', headers: head, muteHttpExceptions: true };
    })).forEach(function (r, j) {
      text[good[j]] = r.getResponseCode() < 300
        ? String(r.getContentText('UTF-8') || '').replace(/^\uFEFF/, '').replace(/\r/g, '').replace(/^[_\s]+/, '').trim().slice(0, 20000) : '';
    });
  } finally {
    try {
      UrlFetchApp.fetchAll(good.map(function (id) {
        return { url: 'https://www.googleapis.com/drive/v3/files/' + id, method: 'delete', headers: head, muteHttpExceptions: true };
      }));
    } catch (x) {}
  }
  ids.forEach(function (id, j) { if (id) out[at[j]] = text[id] || ''; });
  return out;
}

/* ترجمة أسماء الموردين المكتوبة بالإنجليزية إلى العربية */
function translate_(names) {
  names = (Array.isArray(names) ? names : []).slice(0, 60).map(function (n) { return String(n || '').replace(/[\r\n]+/g, ' ').slice(0, 150); });
  return names.map(function (n) {
    if (!n) return '';
    try { return String(LanguageApp.translate(n, 'en', 'ar') || '').replace(/\s+/g, ' ').trim().slice(0, 150); } catch (x) { return ''; }
  });
}

/* تُشغَّل مرة واحدة من المحرر (Run) بعد لصق الكود، للموافقة على الصلاحيات */
function authorize() {
  DriveApp.getRootFolder();
  UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=user', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  LanguageApp.translate('test', 'en', 'ar');
  return 'ok';
}

/* إعداد المساعد الذكي: المفتاح يُحفظ هنا ولا يُعاد إلى التطبيق أبداً */
function aiSet_(P, q) {
  const url = String(q.url || P.getProperty('AI_URL') || AI_URL).trim();
  if (!/^https:\/\/[^\s"'<>]+$/.test(url) || url.length > 300) throw new Error('AI_URL');
  const model = String(q.model || '').trim();
  if (!/^[\w.\-\/:]{3,120}$/.test(model)) throw new Error('AI_MODEL');
  const key = String(q.key || '').trim();
  if (key && (key.length < 10 || key.length > 400 || /\s/.test(key))) throw new Error('AI_KEY');
  P.setProperty('AI_URL', url);
  P.setProperty('AI_MODEL', model);
  if (key) P.setProperty('AI_KEY', key);
  return { model: model, url: url, key: !!P.getProperty('AI_KEY') };
}

/* سؤال واحد لنموذج الذكاء الاصطناعي بصيغة Chat Completions القياسية */
function aiCall_(P, q) {
  const key = P.getProperty('AI_KEY'), model = P.getProperty('AI_MODEL'), url = P.getProperty('AI_URL') || AI_URL;
  if (!key || !model) throw new Error('AI_SETUP');
  const msgs = (Array.isArray(q.messages) ? q.messages : []).slice(-30).map(function (m) {
    return { role: m && (m.role === 'assistant' || m.role === 'system') ? m.role : 'user', content: String((m && m.content) || '').slice(0, 40000) };
  });
  if (!msgs.length) throw new Error('AI_EMPTY');
  const r = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + key, 'X-Title': 'Tamm' },
    payload: JSON.stringify({ model: model, messages: msgs, temperature: 0.2, max_tokens: Math.max(16, Math.min(2000, Number(q.max) || 1200)) })
  });
  const code = r.getResponseCode();
  let j = null;
  try { j = JSON.parse(r.getContentText()); } catch (x) { j = null; }
  if (code === 401 || code === 403) throw new Error('AI_AUTH');
  if (code === 402) throw new Error('AI_CREDIT');
  if (code === 429) throw new Error('AI_BUSY');
  const c = j && j.choices && j.choices[0] && j.choices[0].message;
  if (code >= 300 || !c) throw new Error('AI_FAIL ' + code + ' ' + String((j && j.error && j.error.message) || '').replace(/[\r\n]+/g, ' ').slice(0, 120));
  return { text: typeof c.content === 'string' ? c.content : '', model: model };
}

function root_() {
  return locked_(function () {
    const P = PropertiesService.getScriptProperties();
    const id = P.getProperty('FOLDER');
    if (id) {
      try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (x) {}
    }
    const it = DriveApp.getFoldersByName(FOLDER_NAME);
    const f = it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
    P.setProperty('FOLDER', f.getId());
    return f;
  });
}

function month_(name) {
  const root = root_();
  return locked_(function () {
    const P = PropertiesService.getScriptProperties();
    const key = 'M_' + name, id = P.getProperty(key);
    if (id) {
      try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (x) {}
    }
    const it = root.getFoldersByName(name);
    const f = it.hasNext() ? it.next() : root.createFolder(name);
    P.setProperty(key, f.getId());
    return f;
  });
}

function resetLink() {
  PropertiesService.getScriptProperties().deleteProperty('KEY');
}


/* ---------- إشعارات الجوال (Firebase Cloud Messaging) ----------
   مفتاح حساب الخدمة يُحفظ هنا فقط، ولا يُرسل لأي جهاز. */
function pushSet_(P, q) {
  if (q.off) { P.deleteProperty('PUSH_SA'); CacheService.getScriptCache().remove('PUSH_TOK'); return { push: false }; }
  let sa;
  try { sa = JSON.parse(String(q.sa || '')); } catch (x) { throw new Error('PUSH_SA'); }
  if (!sa || sa.type !== 'service_account' || !sa.client_email || !/BEGIN PRIVATE KEY/.test(String(sa.private_key || '')) || !sa.project_id) throw new Error('PUSH_SA');
  if (q.project && String(q.project) !== String(sa.project_id)) throw new Error('PUSH_PROJECT');
  const keep = { project_id: sa.project_id, client_email: sa.client_email, private_key: sa.private_key, token_uri: sa.token_uri || 'https://oauth2.googleapis.com/token' };
  CacheService.getScriptCache().remove('PUSH_TOK');
  pushToken_(keep, true);
  P.setProperty('PUSH_SA', JSON.stringify(keep));
  return { push: true, project: sa.project_id };
}

function pushToken_(sa, fresh) {
  const C = CacheService.getScriptCache();
  if (!fresh) { const t = C.get('PUSH_TOK'); if (t) return t; }
  const b64 = function (o) { return Utilities.base64EncodeWebSafe(typeof o === 'string' ? o : JSON.stringify(o)).replace(/=+$/, ''); };
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const body = b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: sa.token_uri, iat: now, exp: now + 3600 });
  const sig = Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(head + '.' + body, sa.private_key)).replace(/=+$/, '');
  const r = UrlFetchApp.fetch(sa.token_uri, { method: 'post', muteHttpExceptions: true, payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + body + '.' + sig } });
  let j = {}; try { j = JSON.parse(r.getContentText()); } catch (x) {}
  if (r.getResponseCode() !== 200 || !j.access_token) throw new Error('PUSH_AUTH ' + r.getResponseCode() + ' ' + String(j.error_description || j.error || '').slice(0, 80));
  C.put('PUSH_TOK', j.access_token, 3000);
  return j.access_token;
}

function pushSend_(P, q) {
  const raw = P.getProperty('PUSH_SA');
  if (!raw) throw new Error('PUSH_OFF');
  const sa = JSON.parse(raw);
  const msgs = Array.isArray(q.msgs) ? q.msgs.slice(0, 60) : [];
  const url = 'https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(sa.project_id) + '/messages:send';
  const reqs = [], toks = [];
  msgs.forEach(function (m) {
    const title = String(m.title || '').slice(0, 120), body = String(m.body || '').slice(0, 600), tag = String(m.tag || 'tamm').slice(0, 60);
    (Array.isArray(m.to) ? m.to.slice(0, 20) : []).forEach(function (d) {
      const t = String(d && d.t || '');
      if (!t || t.length > 4096) return;
      const msg = d.p === 'web'
        ? { token: t, data: { title: title, body: body, tag: tag }, webpush: { headers: { Urgency: 'high', TTL: '86400' } } }
        : { token: t, notification: { title: title, body: body }, android: { priority: 'HIGH', notification: { sound: 'default', tag: tag, default_vibrate_timings: true } } };
      toks.push(t);
      reqs.push({ url: url, method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify({ message: msg }) });
    });
  });
  if (!reqs.length) return { sent: 0, bad: [] };
  let access = pushToken_(sa, false);
  reqs.forEach(function (r) { r.headers = { Authorization: 'Bearer ' + access }; });
  let res = UrlFetchApp.fetchAll(reqs);
  if (res.some(function (r) { return r.getResponseCode() === 401; })) {
    access = pushToken_(sa, true);
    reqs.forEach(function (r) { r.headers = { Authorization: 'Bearer ' + access }; });
    res = UrlFetchApp.fetchAll(reqs);
  }
  const bad = [], errs = [];
  let sent = 0;
  res.forEach(function (r, i) {
    const c = r.getResponseCode();
    if (c === 200) { sent++; return; }
    const txt = r.getContentText();
    if (c === 404 || /UNREGISTERED|registration-token-not-registered|INVALID_ARGUMENT/.test(txt)) bad.push(toks[i]);
    else errs.push(c + ' ' + txt.slice(0, 120));
  });
  return { sent: sent, bad: bad, errors: errs.slice(0, 3) };
}
