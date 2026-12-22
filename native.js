/* الكيان الحالي على هذا الجهاز (شركة مستقلة) — مفتاح يميّز المحفوظات المحلية لكل كيان */
window.tammEnt = function () { try { var v = JSON.parse(localStorage.getItem('tamm_ent') || '""'); return String(v || '').toLowerCase().replace(/[^a-z0-9]/g, ''); } catch (e) { return ''; } };
window.tammEntK = function () { var e = tammEnt(); return e ? e + '~' : ''; };
/* تم للتحويلات — ربط الواجهة بمحرك التطبيق وبوظائف الجهاز */
(function () {
  'use strict';
  window.PULSE_MS = 2000;

  /* لا تعمل الصفحة داخل إطار صفحة أخرى */
  if (window.top !== window.self) { try { document.documentElement.innerHTML = ''; } catch (e) {} throw new Error('framed'); }

  /* كود الربط القادم في الرابط (#k=...) يُحفظ على الجهاز ويُزال من العنوان */
  var CODE_KEY = 'tamm_link_code';
  function cleanCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function saveCode(c) { try { localStorage.setItem(CODE_KEY, JSON.stringify(cleanCode(c))); } catch (e) {} }
  function takeHashCode() {
    var m = /[#&]k=([A-Za-z0-9-]{6,40})/.exec(location.hash || '');
    if (!m) return false;
    saveCode(m[1]);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    return true;
  }
  takeHashCode();
  window.addEventListener('hashchange', function () { if (takeHashCode()) location.reload(); });

  /* ===== المحرك في إطار مستقل ===== */
  var frame = document.createElement('iframe');
  frame.src = 'engine.html'; frame.title = 'engine'; frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
  var engine = new Promise(function (res, rej) {
    frame.onload = function () {
      var w = frame.contentWindow;
      if (!w || !w.TAMM || !w.TAMM.started) return rej(new Error('تعذّر تشغيل محرك التطبيق.'));
      w.TAMM.started.then(function (r) {
        if (!r.ok) return rej(new Error(r.error));
        w.TAMM.listeners.push(onStatus);
        res(w.TAMM);
      });
    };
    frame.onerror = function () { rej(new Error('تعذّر تشغيل محرك التطبيق.')); };
  });
  (document.body || document.documentElement).appendChild(frame);
  /* مراقبة الفتح: إن طال التحميل تُعرض المرحلة المتوقفة مع خيارات الإصلاح بدل شاشة صامتة */
  var STEPS = { 'start': 'تشغيل المحرك', 'local-open': 'فتح التخزين المحلي', 'auth': 'الدخول إلى السحابة', 'local-read': 'قراءة النسخة المحلية', 'cloud': 'تحميل البيانات من السحابة' };
  var settled = false, slowBox = null;
  engine.then(function () { settled = true; slowBox && slowBox.remove(); }, function () { settled = true; slowBox && slowBox.remove(); });
  setTimeout(function () {
    if (settled) return;
    var T = null; try { T = frame.contentWindow && frame.contentWindow.TAMM; } catch (e) {}
    var st = T && T.bootStep || 'start';
    slowBox = el('div', 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#00286C;color:#fff;display:flex;flex-direction:column;align-items:center;gap:10px;padding:16px 20px 20px;text-align:center;font:500 14px/1.8 "IBM Plex Sans Arabic",Tahoma,sans-serif');
    slowBox.setAttribute('dir', 'rtl');
    slowBox.appendChild(el('div', 'font-weight:700', 'التحميل يأخذ وقتاً أطول من المعتاد'));
    slowBox.appendChild(el('div', 'opacity:.9', 'المرحلة: ' + (STEPS[st] || st)));
    var row = el('div', 'display:flex;gap:10px;flex-wrap:wrap;justify-content:center');
    var b1 = el('button', 'border:0;border-radius:10px;padding:8px 20px;background:#fff;color:#00286C;font:600 14px inherit;cursor:pointer', 'إعادة المحاولة');
    b1.onclick = function () { location.reload(); };
    var b2 = el('button', 'border:1px solid #fff;border-radius:10px;padding:8px 20px;background:transparent;color:#fff;font:600 14px inherit;cursor:pointer', 'إصلاح التخزين المحلي');
    b2.onclick = function () { try { localStorage.setItem('tamm_wipe', '1'); } catch (e) {} location.reload(); };
    row.appendChild(b1); row.appendChild(b2); slowBox.appendChild(row);
    slowBox.appendChild(el('div', 'opacity:.75;font-size:12px;max-width:520px', '«إصلاح التخزين المحلي» يمسح النسخة المحفوظة على هذا الجهاز ويعيد تحميلها من السحابة. ما لم يُرفع بعد من هذا الجهاز لن يُسترجع.'));
    document.body.appendChild(slowBox);
  }, 20000);
  engine.catch(function (e) {
    if (e.message === 'NEED_CODE' || e.message === 'BAD_CODE') askCode(e.message === 'BAD_CODE');
    else bootError(e.message);
  });

  function runner(ok, fail) {
    return new Proxy({}, {
      get: function (_, k) {
        if (k === 'withSuccessHandler') return function (f) { return runner(f, fail); };
        if (k === 'withFailureHandler') return function (f) { return runner(ok, f); };
        if (k === 'withUserObject') return function () { return runner(ok, fail); };
        return function () {
          var args = JSON.stringify(Array.prototype.slice.call(arguments));
          engine.then(function (T) { return T.runJson(String(k), args); }).then(
            function (s) { ok && ok(JSON.parse(s)); },
            function (e) { var err = new Error(String(e && e.message || e)); fail ? fail(err) : console.error(err); });
        };
      }
    });
  }
  window.google = { script: { run: runner(null, null), host: { close: function () {} } } };

  /* ===== رسائل الحالة ===== */
  function el(tag, css, text) { var e = document.createElement(tag); e.style.cssText = css; if (text) e.textContent = text; return e; }
  function bootError(msg) {
    var box = el('div', 'position:fixed;inset:0;z-index:99999;background:#00286C;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:28px;text-align:center;font:500 16px/1.8 "IBM Plex Sans Arabic",Tahoma,sans-serif');
    box.setAttribute('dir', 'rtl');
    box.appendChild(el('div', 'font-size:20px;font-weight:700', 'تعذّر فتح البيانات'));
    box.appendChild(el('div', 'max-width:460px;opacity:.92', msg));
    var b = el('button', 'border:0;border-radius:10px;padding:10px 26px;background:#fff;color:#00286C;font:600 15px inherit;cursor:pointer', 'إعادة المحاولة');
    b.onclick = function () { location.reload(); };
    box.appendChild(b);
    document.body.appendChild(box);
  }
  /* شاشة إدخال كود الربط (نسخة الويب، مرة واحدة لكل جهاز) */
  function askCode(bad) {
    var FONT = '"IBM Plex Sans Arabic",Tahoma,sans-serif';
    var box = el('form', 'position:fixed;inset:0;z-index:99999;background:#00286C;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:28px;text-align:center;font:500 16px/1.8 ' + FONT);
    box.setAttribute('dir', 'rtl');
    box.appendChild(el('div', 'font-size:20px;font-weight:700', 'ربط هذا الجهاز'));
    box.appendChild(el('div', 'max-width:420px;opacity:.92', bad ? 'كود الربط غير صحيح. تأكد منه ثم أعد كتابته.' : 'اكتب كود الربط الذي استلمته من مدير النظام. يُطلب مرة واحدة فقط على هذا الجهاز.'));
    var inp = el('input', 'width:min(320px,86vw);border:0;border-radius:10px;padding:12px 14px;font:600 18px Consolas,monospace;letter-spacing:2px;text-align:center;direction:ltr;color:#00286C;background:#fff');
    inp.setAttribute('autocomplete', 'off'); inp.setAttribute('autocapitalize', 'characters'); inp.setAttribute('aria-label', 'كود الربط'); inp.placeholder = 'XXXX-XXXX-XXXX';
    box.appendChild(inp);
    var b = el('button', 'border:0;border-radius:10px;padding:10px 30px;background:#fff;color:#00286C;font:600 15px ' + FONT + ';cursor:pointer', 'ربط');
    b.type = 'submit'; box.appendChild(b);
    box.onsubmit = function (ev) {
      ev.preventDefault();
      if (cleanCode(inp.value).length < 6) { inp.focus(); return; }
      saveCode(inp.value); location.reload();
    };
    document.body.appendChild(box);
    try { inp.focus(); } catch (e) {}
  }
  var bar = null, lastMsg = '';
  function onStatus(st) {
    var msg = st.error || '';
    if (msg === lastMsg) return;
    lastMsg = msg;
    if (!msg) { if (bar) { bar.remove(); bar = null; } return; }
    if (!bar) {
      bar = el('div', 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99998;background:#D12A2A;color:#fff;border-radius:10px;padding:10px 14px;font:500 13px/1.7 "IBM Plex Sans Arabic",Tahoma,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25)');
      bar.setAttribute('dir', 'rtl'); document.body.appendChild(bar);
    }
    bar.textContent = msg;
  }

  /* ===== وظائف الجهاز (داخل تطبيق ويندوز/أندرويد) ===== */
  function isApp() { return !!(window.flutter_inappwebview && typeof window.flutter_inappwebview.callHandler === 'function'); }
  function native() { return window.flutter_inappwebview.callHandler.apply(window.flutter_inappwebview, arguments); }
  var IS_ANDROID = /Android/i.test(navigator.userAgent);
  function blobB64(blob) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result).split(',')[1] || ''); };
      fr.onerror = function () { rej(new Error('تعذّرت قراءة الملف.')); };
      fr.readAsDataURL(blob);
    });
  }
  function saveHref(href, name) {
    return fetch(href).then(function (r) { return r.blob(); }).then(function (b) {
      return blobB64(b).then(function (d) { return native('saveFile', name || 'file', b.type || 'application/octet-stream', d); });
    }).catch(function (e) { console.error(e); });
  }
  function external(u) { return /^(https?:|mailto:|tel:|whatsapp:)/i.test(u) && !(/^https?:/i.test(u) && new URL(u, location.href).host === location.host); }
  function handleAnchor(a) {
    if (!isApp() || !a) return false;
    var href = String(a.href || '');
    if (a.hasAttribute('download') && /^(blob:|data:)/i.test(href)) { saveHref(href, a.getAttribute('download')); return true; }
    if (external(href)) { native('openUrl', href); return true; }
    return false;
  }
  var aClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (!handleAnchor(this)) return aClick.call(this); };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (a && handleAnchor(a)) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  var wOpen = window.open;
  window.open = function (u) {
    if (isApp() && u) {
      u = String(u);
      var fake = { closed: false, opener: null, close: function () {}, focus: function () {} };
      if (/^(blob:|data:)/i.test(u)) { saveHref(u, 'ملف'); return fake; }
      if (external(u)) { native('openUrl', u); return fake; }
    }
    return wOpen.apply(window, arguments);
  };
  if (IS_ANDROID) {
    var wPrint = window.print;
    window.print = function () { if (isApp()) native('print'); else wPrint.call(window); };
    try {
      var oCan = navigator.canShare ? navigator.canShare.bind(navigator) : null, oShare = navigator.share ? navigator.share.bind(navigator) : null;
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: function (d) { return isApp() ? !!(d && d.files && d.files.length) : !!oCan && oCan(d); } });
      Object.defineProperty(navigator, 'share', {
        configurable: true, value: function (d) {
          if (!isApp()) return oShare ? oShare(d) : Promise.reject(new Error('المشاركة غير متاحة.'));
          var fs = (d && d.files) || [];
          if (fs.length > 1 && window.__tammCaps && window.__tammCaps.shareMulti) return Promise.all([].map.call(fs, function (x) { return blobB64(x).then(function (b) { return { n: x.name || 'file', m: x.type || 'application/octet-stream', b: b }; }); })).then(function (l) { return native('shareFiles', JSON.stringify(l), String(d.text || '')); });
          var f = d && d.files && d.files[0];
          if (!f) return Promise.reject(new Error('المشاركة غير متاحة.'));
          return blobB64(f).then(function (b) { return native('shareFile', f.name || 'file', f.type || 'application/octet-stream', b, String(d.text || '')); });
        }
      });
    } catch (e) {}
  }
  /* نسخة الويب: حفظ ملفات الواجهة على الجهاز لتفتح دون اتصال */
  if (location.protocol === 'https:' && 'serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
  /* زر الرجوع في أندرويد: يغلق النافذة المفتوحة إن وُجدت */
  window.__tammBack = function () {
    var m = document.querySelector('#modal');
    if (m && !m.hidden) { var x = m.querySelector('[data-close]'); if (x) { x.click(); return true; } }
    return false;
  };
})();

/* ===== الإيصالات بكل أنواعها: الصور غير الشائعة تُحوَّل إلى JPEG، ولقطات الشاشة تُلصق مباشرة ===== */
(function () {
  'use strict';
  var OK_TYPES = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1, 'application/pdf': 1 };
  var MAX = 8 * 1024 * 1024;
  function isImg(f) { return /^image\//i.test(f.type || '') || /\.(heic|heif|bmp|gif|tiff?|avif|jpe?g|png|webp)$/i.test(f.name || ''); }
  function needs(f) {
    if (/pdf$/i.test(f.type || '') || /\.pdf$/i.test(f.name || '')) return false;
    if (!isImg(f)) return false;
    return !OK_TYPES[String(f.type || '').toLowerCase()] || f.size > MAX;
  }
  function decode(f) {
    if (typeof createImageBitmap === 'function') {
      return createImageBitmap(f).catch(function () { return viaImg(f); });
    }
    return viaImg(f);
  }
  function viaImg(f) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(f), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); res(im); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('decode')); };
      im.src = u;
    });
  }
  function toJpeg(f) {
    return decode(f).then(function (im) {
      var w = im.width || im.naturalWidth, h = im.height || im.naturalHeight, k = Math.min(1, 2600 / Math.max(w, h));
      var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      im.close && im.close();
      return new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.9); }).then(function (b) {
        c.width = c.height = 0;
        if (!b) throw new Error('encode');
        var base = String(f.name || 'صورة').replace(/\.[^.]+$/, '');
        return new File([b], base + '.jpg', { type: 'image/jpeg', lastModified: Date.now() });
      });
    });
  }
  window.normImgs = function (files) {
    return Promise.all(Array.prototype.slice.call(files || []).map(function (f) {
      return needs(f) ? toJpeg(f).catch(function () { return f; }) : Promise.resolve(f);
    }));
  };

  function stamp() {
    var d = new Date(), p = function (n) { return ('0' + n).slice(-2); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + '-' + p(d.getMinutes()) + '-' + p(d.getSeconds());
  }
  document.addEventListener('paste', function (ev) {
    var cd = ev.clipboardData;
    if (!cd) return;
    var files = Array.prototype.slice.call(cd.items || []).filter(function (i) { return i.kind === 'file'; }).map(function (i) { return i.getAsFile(); }).filter(Boolean);
    if (!files.length && cd.files) files = Array.prototype.slice.call(cd.files);
    files = files.filter(function (f) { return isImg(f) || /pdf$/i.test(f.type || ''); });
    if (!files.length) return;
    files = files.map(function (f, i) {
      if (f.name && !/^image\.(png|jpe?g)$/i.test(f.name)) return f;
      var ext = /jpe?g/i.test(f.type) ? '.jpg' : '.png';
      return new File([f], 'لقطة شاشة ' + stamp() + (files.length > 1 ? ' (' + (i + 1) + ')' : '') + ext, { type: f.type || 'image/png', lastModified: Date.now() });
    });
    /* نافذة مفتوحة فيها خانة إرفاق ملف: يوضع الملف فيها */
    var modal = document.querySelector('#modal');
    var input = modal && !modal.hidden ? modal.querySelector('input[type=file]') : null;
    if (input && !input.disabled) {
      ev.preventDefault();
      window.normImgs([files[0]]).then(function (l) {
        try {
          var dt = new DataTransfer(); dt.items.add(l[0]); input.files = dt.files;
          input.dispatchEvent(new Event('change', { bubbles: true }));
          typeof toast === 'function' && toast('تم إرفاق لقطة الشاشة');
        } catch (e) { typeof toast === 'function' && toast('تعذّر إرفاق الصورة الملصوقة. اختر الملف يدوياً.', true); }
      });
      return;
    }
    /* شاشة مطابقة الإيصالات */
    if (document.querySelector('#rcIn') && typeof addReceipts === 'function') {
      ev.preventDefault();
      addReceipts(files);
    }
  });
})();

/* ===== إعداد حفظ الإيصالات في Google Drive (مدير النظام) ===== */
(function () {
  'use strict';
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function isAdmin() { try { return typeof role === 'function' && role() === 'admin'; } catch (e) { return false; } }
  /* بطاقة تصدير الأرشيف في الإعدادات */
  window.archiveCard = function () {
    var ok = false; try { ok = role() === 'admin' || role() === 'officer'; } catch (e) {}
    if (!ok) return '';
    return '<div class="card" id="arCard"><h3 class="sec-t" style="font-size:14px">أرشيف السجلات القديمة</h3>' +
      '<p class="sec-s">السجلات المنتهية الأقدم من مدة الحفظ تُنقل تلقائياً إلى الأرشيف لتبقى القوائم سريعة. هي محفوظة في السحابة، ويمكن تنزيلها هنا في ملف Excel.</p>' +
      '<div class="frow" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">' +
      '<div><label class="lbl" for="arT">السجلات</label><select class="field" id="arT"><option value="transfers">الطلبات</option><option value="movements">الحوالات</option><option value="log">سجل العمليات</option></select></div>' +
      '<div><label class="lbl" for="arF">من تاريخ</label><input class="field" type="date" id="arF"></div>' +
      '<div><label class="lbl" for="arU">إلى تاريخ</label><input class="field" type="date" id="arU"></div>' +
      '<button type="button" class="btn primary" id="arGo">تنزيل Excel</button></div>' +
      '<div class="hint" id="arMsg" style="margin-top:8px">اترك التاريخين فارغين لتنزيل الأرشيف كله.</div>' +
      '<div id="arAuto" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line,#e5e7eb)"></div></div>';
  };
  function arDraw(i) {
    var box = document.querySelector('#arAuto');
    if (!box) return;
    var adm = false; try { adm = role() === 'admin'; } catch (e) {}
    var need = !i.drive ? 'يحتاج ربط Google Drive أولاً.' : i.bridge < 3 ? 'يحتاج تحديث كود الربط في Google (من بطاقة Google Drive: نسخ كود الربط ← لصقه في السكربت ← نشر إصدار جديد ← حفظ واختبار).' : '';
    box.innerHTML = '<label class="lbl" for="arEvery">حفظ نسخة من الأرشيف تلقائياً في Google Drive</label>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><select class="field" id="arEvery" style="max-width:200px"' + (adm ? '' : ' disabled') + '>' +
      [[0, 'إيقاف'], [1, 'كل شهر'], [2, 'كل شهرين']].map(function (o) { return '<option value="' + o[0] + '"' + (i.auto === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
      (adm && i.auto && !need ? '<button type="button" class="btn ghost sm" id="arNow">حفظ نسخة الآن</button>' : '') + '</div>' +
      '<div class="hint" style="margin-top:6px">' + (need ? h(need) : i.auto ? (i.last ? 'آخر حفظ: ' + h(i.last) + (i.note ? ' — ' + h(i.note) : '') : 'سيُحفظ أول ملف خلال يوم.') + ' تُحفظ الملفات في مجلد «الأرشيف» داخل مجلد الإيصالات.' : 'عند التفعيل يُحفظ ما أُرشف منذ آخر مرة في ملفات تُفتح بـ Excel.') + '</div>' +
      '<div class="err" id="arErr" hidden></div>';
  }
  var arSeen = null;
  new MutationObserver(function () {
    var c = document.querySelector('#arAuto');
    if (!c || c === arSeen) return;
    arSeen = c;
    call('archiveInfo', S.token).then(arDraw, function () {});
  }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('change', function (ev) {
    if (!ev.target || ev.target.id !== 'arEvery') return;
    call('archiveAuto', S.token, Number(ev.target.value)).then(function (i) { arDraw(i); toast('تم الحفظ'); }, function (e) { call('archiveInfo', S.token).then(function (i) { arDraw(i); var x = document.querySelector('#arErr'); if (x) { x.textContent = e.message; x.hidden = false; } }); });
  });
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('#arNow') : null;
    if (!b || b.disabled) return;
    b.disabled = true; b.textContent = 'جارٍ الحفظ…';
    call('archiveAutoNow', S.token).then(arDraw, function (e) { b.disabled = false; b.textContent = 'حفظ نسخة الآن'; toast(e.message, true); });
  });
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('#arGo') : null;
    if (!b || b.disabled) return;
    ev.preventDefault();
    var msg = document.querySelector('#arMsg'), tb = document.querySelector('#arT').value;
    b.disabled = true; msg.className = 'hint'; msg.textContent = 'جارٍ تحميل الأرشيف…';
    call('archiveExport', S.token, tb, document.querySelector('#arF').value, document.querySelector('#arU').value).then(function (r) {
      b.disabled = false;
      if (!r.rows.length) { msg.textContent = r.total ? 'لا توجد سجلات مؤرشفة في هذه الفترة (في الأرشيف ' + r.total + ' سجل).' : 'الأرشيف فارغ حالياً: لم يتجاوز أي سجل مدة الحفظ (' + r.days + ' يوماً) بعد.'; return; }
      downloadXlsx('أرشيف ' + r.name, [{ name: r.name, header: r.header, rows: r.rows }]);
      msg.textContent = 'تم تنزيل ' + r.rows.length + ' سجل.';
    }, function (e) { b.disabled = false; msg.className = 'err'; msg.textContent = e.message; });
  });
  window.driveCard = function () {
    if (!isAdmin()) return '';
    setTimeout(dvLoad, 0);
    return '<div class="card" id="dvCard"><h3 class="sec-t" style="font-size:14px">حفظ الإيصالات وقراءتها عبر Google Drive</h3>' +
      '<p class="sec-s">تُحفظ الإيصالات بكل أنواعها (PDF والصور ولقطات الشاشة) في Google Drive الخاص بالشركة، داخل مجلد «تم للتحويلات - الإيصالات» مرتبة حسب الشهر.</p>' +
      '<div id="dvBody"><div class="empty" style="padding:10px 0"><span class="spin"></span></div></div></div>';
  };
  function dvLoad() {
    var body = document.querySelector('#dvBody');
    if (!body) return;
    call('driveInfo', S.token).then(function (i) { dvDraw(i); }, function (e) { body.innerHTML = '<div class="err">' + h(e.message) + '</div>'; });
  }
  function dvDraw(i) {
    var body = document.querySelector('#dvBody');
    if (!body) return;
    if (!i.cloud) { body.innerHTML = '<div class="hint">يعمل بعد ربط النسخة بقاعدة البيانات السحابية.</div>'; return; }
    var st = i.on
      ? '<span class="tag" style="background:#E7F6EE;color:#0A7A43;font-weight:600">مربوط</span>' + (i.folder ? ' <a href="' + h(i.folder) + '" target="_blank" rel="noopener" style="margin-inline-start:8px">فتح المجلد</a>' : '') + (i.pending ? '<span class="hint" style="margin-inline-start:10px">بانتظار النقل من هذا الجهاز: ' + i.pending + '</span>' : '')
      : '<span class="tag">غير مربوط</span>';
    var old = i.on && (i.v || 1) < 2
      ? '<div class="note warn" style="margin-bottom:12px"><b>كود الربط يحتاج تحديثاً</b> لتعمل قراءة الإيصالات المصوّرة وترجمة أسماء الموردين: اضغط «نسخ كود الربط»، الصقه في نفس السكربت مكان القديم واحفظ، شغّل الدالة <b dir="ltr">authorize</b> ووافق على الصلاحيات، ثم <b>Deploy ← Manage deployments ← تعديل ← New version ← Deploy</b>، وبعدها اضغط هنا «حفظ واختبار».</div>'
      : (i.on ? '<div class="hint" style="margin-bottom:12px">قراءة الإيصالات المصوّرة وترجمة أسماء الموردين مفعّلتان.</div>' : '');
    body.innerHTML = '<div style="margin-bottom:12px">' + st + '</div>' + old +
      '<details' + (i.on ? '' : ' open') + ' style="margin-bottom:12px"><summary style="cursor:pointer;font-weight:600">طريقة الربط (مرة واحدة)</summary>' +
      '<ol style="margin:8px 0 0;padding-inline-start:20px;line-height:2">' +
      '<li>افتح <b dir="ltr">script.google.com</b> بحساب Google الخاص بالشركة، واضغط <b>New project</b>.</li>' +
      '<li>احذف الكود الموجود والصق كود الربط: <button type="button" class="btn ghost sm" id="dvCopy">نسخ كود الربط</button></li>' +
      '<li>اضغط <b>Deploy</b> ثم <b>New deployment</b> واختر النوع <b>Web app</b>. اجعل <b>Execute as: Me</b> و <b>Who has access: Anyone</b>، ثم <b>Deploy</b> ووافق على الصلاحيات.</li>' +
      '<li>انسخ رابط <b>Web app</b> والصقه هنا، ثم اضغط «ربط واختبار».</li></ol></details>' +
      '<label class="lbl" for="dvUrl">رابط Web app</label>' +
      '<input class="field" id="dvUrl" dir="ltr" style="text-align:left" placeholder="https://script.google.com/macros/s/…/exec" value="' + h(i.url) + '">' +
      '<label style="display:flex;gap:8px;align-items:flex-start;margin-top:12px"><input type="checkbox" id="dvKeep"' + (i.keep ? ' checked' : '') + '> الاحتفاظ بالإيصال في Google Drive بعد حذفه من النظام بانتهاء مدة الحفظ</label>' +
      '<div class="err" id="dvErr" hidden></div>' +
      '<div class="acts" style="margin-top:12px"><button type="button" class="btn primary" id="dvGo">' + (i.on ? 'حفظ واختبار' : 'ربط واختبار') + '</button></div>';
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(function () { return fallback(t); });
    return Promise.resolve(fallback(t));
    function fallback(x) { var a = document.createElement('textarea'); a.value = x; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } finally { a.remove(); } }
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('#dvCopy,#dvGo') : null;
    if (!b) return;
    ev.preventDefault();
    if (b.id === 'dvCopy') {
      fetch('drive_bridge.gs', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.text(); })
        .then(copyText).then(function () { toast('نُسخ كود الربط. الصقه في محرر Apps Script'); }, function () { toast('تعذّر نسخ الكود', true); });
      return;
    }
    var url = document.querySelector('#dvUrl').value.trim(), keep = document.querySelector('#dvKeep').checked, err = document.querySelector('#dvErr');
    err.hidden = true;
    var old = b.textContent; b.disabled = true; b.textContent = 'جارٍ الاختبار…';
    call('driveLink', S.token, url, keep).then(function (i) {
      dvDraw(i); toast('تم ربط Google Drive. الإيصالات تُحفظ في المجلد من الآن');
    }, function (e) {
      b.disabled = false; b.textContent = old; err.textContent = e.message; err.hidden = false;
    });
  });
  document.addEventListener('change', function (ev) {
    if (!ev.target || ev.target.id !== 'dvKeep') return;
    var u = document.querySelector('#dvUrl');
    if (!u || !u.value.trim()) return;
    call('driveKeep', S.token, ev.target.checked).then(function () { toast('تم الحفظ'); }, function (e) { toast(e.message, true); });
  });
})();

/* ===== المساعد الذكي ===== */
(function () {
  'use strict';
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(s) { return h(s).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/^#{1,4}\s*/gm, '').replace(/\n/g, '<br>'); }
  var st = { info: null, tok: '', msgs: [], busy: false, open: false, speak: false, rec: null };
  function lsG(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsS(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  /* الوضع الليلي/النهاري: يُفعَّل بتغيير شرط قواعد الوضع الداكن الموجودة في التصميم */
  function applyTheme(mode) {
    mode = mode === 'dark' || mode === 'light' ? mode : 'auto';
    var want = mode === 'dark' ? 'all' : mode === 'light' ? 'not all' : '(prefers-color-scheme: dark)';
    [].slice.call(document.styleSheets).forEach(function (sh) {
      var rules; try { rules = sh.cssRules; } catch (e) { return; }
      [].slice.call(rules || []).forEach(function (r) {
        if (!r.media) return;
        if (r._dk === undefined) r._dk = /prefers-color-scheme\s*:\s*dark/.test(r.media.mediaText);
        if (r._dk) { try { r.media.mediaText = want; } catch (e) {} }
      });
    });
    document.documentElement.setAttribute('data-theme', mode === 'auto' ? '' : mode);
    if (mode === 'auto') document.documentElement.removeAttribute('data-theme');
    var m = document.querySelector('meta[name=color-scheme]'); if (m) m.content = mode === 'auto' ? 'light dark' : mode;
    lsS('tamm_theme2', mode === 'auto' ? '' : mode);
    return mode;
  }
  window.tammTheme = applyTheme;
  /* المظهر الافتراضي هو الزجاجي الداكن، ويمكن التحويل للنهاري من المساعد */
  try { applyTheme(lsG('tamm_theme2') || 'light'); } catch (e) {}
  st.speak = lsG('tamm_ai_speak') === '1';
  /* في الآيفون والآيباد التعرّف على الصوت داخل الصفحة يعلّق التطبيق، فيُستخدم ميكروفون لوحة المفاتيح بدلاً منه */
  var IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || ''));
  var SR = IOS ? null : (window.SpeechRecognition || window.webkitSpeechRecognition), TTS = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';
  function say(t) {
    if (!st.speak || !TTS) return;
    setTimeout(function () { try { speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(String(t).replace(/[*#_`]/g, '').slice(0, 600)); u.lang = 'ar-SA'; speechSynthesis.speak(u); } catch (e) {} }, 0);
  }
  function doAction(a, i) {
    if (!a) return;
    try {
      if (a.type === 'theme') applyTheme(a.mode);
      else if (a.type === 'nav') {
        if (navItems().some(function (r) { return r[0] === a.view; })) { go(a.view); if (window.innerWidth <= 720 && box) { box.hidden = true; st.open = false; fab.hidden = false; } }
        else st.msgs[i].t += '\n(شاشة «' + a.label + '» غير متاحة لصلاحيتك.)';
      }
      else if (a.type === 'addVendor') { if (typeof vendorQuick === 'function') vendorQuick(); }
      else if (a.type === 'remind') remindNow(st.msgs[i]);
    } catch (e) {}
  }
  var css = document.createElement('style');
  css.textContent =
    '.ai-fab{position:fixed;left:16px;z-index:45;display:flex;align-items:center;gap:7px;background:var(--surface);color:var(--accent);border:1px solid var(--line-2);border-radius:999px;padding:9px 15px;font:inherit;font-size:13.5px;font-weight:700;box-shadow:0 6px 20px #00000026;cursor:pointer}' +
    '.ai-box{position:fixed;left:16px;bottom:16px;z-index:60;width:min(430px,calc(100vw - 32px));height:min(640px,calc(100vh - 32px));background:var(--surface);border:1px solid var(--line);border-radius:16px;box-shadow:0 18px 50px #0000003d;display:flex;flex-direction:column;overflow:hidden}' +
    '.ai-h{display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--accent);color:var(--accent-ink)}.ai-h b{flex:1;font-size:15px}.ai-h small{opacity:.75;font-size:11px;display:block;font-weight:400}' +
    '.ai-h button{background:transparent;border:0;color:inherit;font:inherit;font-size:13px;cursor:pointer;padding:4px 6px;border-radius:6px}.ai-h button:hover{background:#ffffff22}' +
    '.ai-b{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:var(--bg)}' +
    '.ai-m{max-width:88%;padding:9px 12px;border-radius:12px;font-size:14px;line-height:1.75;white-space:normal;word-wrap:break-word}' +
    '.ai-m.u{align-self:flex-start;background:var(--accent);color:var(--accent-ink);border-bottom-right-radius:4px}' +
    '.ai-m.a{align-self:flex-end;background:var(--surface);border:1px solid var(--line);border-bottom-left-radius:4px}' +
    '.ai-m.e{align-self:flex-end;background:var(--bad-soft);color:var(--bad);border:1px solid var(--bad-soft)}' +
    '.ai-m .cp{display:block;margin-top:6px;background:transparent;border:0;color:var(--ink-3);font:inherit;font-size:12px;cursor:pointer;padding:0}' +
    '.ai-chips{display:flex;flex-wrap:wrap;gap:6px}.ai-chips button{background:var(--surface);border:1px solid var(--line-2);border-radius:999px;padding:6px 11px;font:inherit;font-size:12.5px;color:var(--ink-2);cursor:pointer}' +
    '.ai-f{display:flex;gap:8px;padding:10px;border-top:1px solid var(--line);background:var(--surface)}' +
    '.ai-f textarea{flex:1;resize:none;height:42px;max-height:120px;border:1px solid var(--line-2);border-radius:10px;padding:10px;font:inherit;font-size:14px;outline:none}' +
    '.ai-f button{background:var(--accent);color:var(--accent-ink);border:0;border-radius:10px;padding:0 16px;font:inherit;font-weight:700;cursor:pointer}.ai-f button:disabled{opacity:.5}' +
    '.ai-dots{align-self:flex-end;color:var(--ink-3);font-size:13px}' +
    '.ai-sb h5{font-size:13px;color:var(--accent);margin:0 0 6px}.ai-sr{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:5px 0;border-bottom:1px dashed var(--line);font-size:13px}.ai-sr span{color:var(--ink-3);flex:none}.ai-sr b{text-align:end}.ai-sr .field{width:150px;padding:6px 9px;font-weight:700;text-align:end}' +
    '.ai-sw{margin-top:8px;font-size:12px;border-radius:8px;padding:5px 9px;background:var(--warn-soft);color:var(--warn)}.ai-sw.bad{background:var(--bad-soft);color:var(--bad)}.ai-sbt{display:flex;gap:8px;margin-top:10px}.ai-sbt .btn{margin-top:0!important}.ai-sbt .primary{flex:1}' +
    '.ai-ok{background:var(--ok-soft);color:var(--ok);border-radius:10px;padding:9px 11px!important;border-top:0!important;line-height:1.8}.ai-pk button{display:flex;justify-content:space-between;gap:10px;width:100%;margin-top:6px;padding:8px 10px;border:1px solid var(--line-2);border-radius:10px;background:var(--surface);color:inherit;font:inherit;font-size:13px;cursor:pointer;text-align:start}.ai-pk button span{color:var(--ink-3);font-size:12px;white-space:nowrap}' +
    '.ai-act{margin-top:8px;padding-top:8px;border-top:1px dashed var(--line-2);font-size:12.5px;color:var(--ink-2)}.ai-act .btn{margin-top:8px}' +
    '.ai-f .ic{flex:0 0 40px;width:40px;height:42px;background:transparent;color:var(--ink-2);border:1px solid var(--line-2);padding:0;font-size:17px;font-weight:400;line-height:1}.ai-f textarea{min-width:0}.ai-f [data-send]{flex:0 0 auto;height:42px}.ai-f .ic.on{background:var(--bad);color:#fff;border-color:var(--bad)}' +
    '@media(max-width:720px){.ai-box{left:0;bottom:0;width:100vw;height:100%;border-radius:0}.ai-fab .lbl{display:none}.ai-fab{padding:11px}}';
  document.head.appendChild(css);
  var fab = document.createElement('button');
  fab.className = 'ai-fab'; fab.type = 'button'; fab.hidden = true; fab.setAttribute('aria-label', 'المساعد');
  fab.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg><span class="lbl">المساعد</span>';
  document.body.appendChild(fab);
  var box = null;
  var CHIPS = ['ملخص تحويلات هذا الشهر حسب الفرع', 'ما الطلبات التي تحتاج مراجعة قبل التحويل؟', 'كم السيولة المطلوبة لكل فرع؟', 'جهّز لي ملف PDF بالطلبات المتأخرة', 'رتّب لي الطلبات المهمة أولاً', 'لماذا لم يُربط آخر إيصال بمورده؟', 'فعّل الوضع الليلي', 'انقلني إلى شاشة الحوالات'];
  function place() {
    var c = document.querySelector('#chatFab'), r = c && !c.hidden ? c.getBoundingClientRect() : null, up = !!r && r.width > 0 && r.height > 0;
    fab.style.bottom = up ? Math.max(18, Math.round(window.innerHeight - r.top) + 12) + 'px' : 'max(18px,env(safe-area-inset-bottom,0px))';
  }
  /* بطاقة طلب تحويل جهّزه المساعد: تُرفع بعد تأكيد المستخدم */
  function subHtml(m, i) {
    var a = m.act; if (!a) return '';
    if (a.type === 'pick') return '<div class="ai-act ai-pk">' + a.options.map(function (o, k) { return '<button type="button" data-pk="' + i + ':' + k + '"><b>' + h(o.name) + '</b><span>' + h(o.bank) + ' ••••' + h(o.tail) + '</span></button>'; }).join('') + (a.more ? '<div class="hint">و' + a.more + ' آخرين — اكتب الاسم بدقة أكثر.</div>' : '') + '</div>';
    if (a.type === 'confirm') {
      if (m.cancel) return '<div class="ai-act"><div class="hint">لم يُؤكَّد شيء.</div></div>';
      return '<div class="ai-act ai-sb"><h5>حوالات بانتظار تأكيد الاستلام</h5>' + a.items.slice(0, 12).map(function (x) { return '<div class="ai-sr"><span>' + h(x.vendor) + '</span><b class="num">' + money(x.amount) + '</b></div>'; }).join('') + (a.items.length > 12 ? '<div class="hint">و' + (a.items.length - 12) + ' أخرى</div>' : '') +
        (m.done ? '<div class="ai-sw' + (m.bad ? ' bad' : '') + '" style="' + (m.bad ? '' : 'background:var(--ok-soft);color:var(--ok)') + '">' + h(m.done) + '</div>' : '<div class="ai-sbt"><button type="button" class="btn primary sm" data-cf="' + i + '"' + (m.sending ? ' disabled' : '') + '>' + (m.sending ? 'جارٍ التأكيد…' : '✓ تأكيد الاستلام (' + a.items.length + ')') + '</button><button type="button" class="btn ghost sm" data-sx="' + i + '">إلغاء</button></div>') + '</div>';
    }
    if (a.type === 'setPerm') {
      var pd = a.draft, pr = function (k, v) { return '<div class="ai-sr"><span>' + k + '</span><b>' + v + '</b></div>'; };
      if (m.cancel) return '<div class="ai-act"><div class="hint">أُلغي التعديل، لم يتغير شيء.</div></div>';
      if (m.sent) return '<div class="ai-act ai-ok">✓ ' + (pd.on ? 'فُعّلت' : 'أُوقفت') + ' «' + h(pd.permName) + '» للمستخدم <b>' + h(pd.fullName) + '</b><div class="hint">تسري عنده من دخوله القادم أو بعد تحديث الشاشة.</div></div>';
      return '<div class="ai-act ai-sb"><h5>تعديل صلاحية مستخدم</h5>' + pr('المستخدم', h(pd.fullName) + ' <span class="mono" dir="ltr">(' + h(pd.username) + ')</span>') + pr('المسمّى', h(pd.roleName)) + (pd.branches.length ? pr('الفروع', h(pd.branches.join('، '))) : '') +
        pr('الصلاحية', h(pd.permName)) + pr('التغيير', pd.on ? 'موقوفة ← <span style="color:var(--ok)">مفعّلة</span>' : 'مفعّلة ← <span style="color:var(--bad,#c0392b)">موقوفة</span>') + (m.serr ? '<div class="ai-sw bad">' + h(m.serr) + '</div>' : '') +
        '<div class="ai-sbt"><button type="button" class="btn primary sm" data-sp="' + i + '"' + (m.sending ? ' disabled' : '') + '>' + (m.sending ? 'جارٍ الحفظ…' : '✓ تأكيد التعديل') + '</button><button type="button" class="btn ghost sm" data-sx="' + i + '">إلغاء</button></div></div>';
    }
    if (a.type === 'addUser') {
      var ud = a.draft, ur = function (k, v) { return '<div class="ai-sr"><span>' + k + '</span><b>' + v + '</b></div>'; };
      if (m.cancel) return '<div class="ai-act"><div class="hint">أُلغيت الإضافة.</div></div>';
      if (m.sent) return '<div class="ai-act ai-ok">✓ أُضيف المستخدم <b>' + h(ud.fullName) + '</b><br>اسم الدخول: <b class="mono" dir="ltr">' + h(m.sent.username) + '</b><br>كلمة المرور: <b class="mono" dir="ltr">' + h(m.sent.password) + '</b><br><button type="button" class="btn ghost sm" data-ucp="' + i + '">نسخ بيانات الدخول</button><div class="hint">تظهر كلمة المرور هنا مرة واحدة. أرسلها للمستخدم واطلب منه تغييرها.</div></div>';
      return '<div class="ai-act ai-sb"><h5>مستخدم جديد جاهز للإضافة</h5>' + ur('الاسم', h(ud.fullName)) + ur('اسم الدخول', '<span class="mono" dir="ltr">' + h(ud.username) + '</span>') + ur('الصلاحية', h(ud.title || ud.roleName)) +
        (ud.choose && ud.choose.length ? '<div class="ai-sr"><span>الفرع</span><select class="field" data-ubr="' + i + '"><option value="">اختر الفرع…</option>' + ud.choose.map(function (b) { return '<option>' + h(b) + '</option>'; }).join('') + '</select></div>' : (ud.branches.length ? ur('الفروع', h(ud.branches.join('، '))) : '')) +
        (ud.like ? '<div class="ai-sw">نفس صلاحيات وفروع: ' + h(ud.like) + '</div>' : '') + '<div class="ai-sw">كلمة المرور يولّدها النظام وتظهر بعد الإضافة.</div>' + (m.serr ? '<div class="ai-sw bad">' + h(m.serr) + '</div>' : '') +
        '<div class="ai-sbt"><button type="button" class="btn primary sm" data-au="' + i + '"' + (m.sending ? ' disabled' : '') + '>' + (m.sending ? 'جارٍ الإضافة…' : '✓ تأكيد وإضافة') + '</button><button type="button" class="btn ghost sm" data-sx="' + i + '">إلغاء</button></div></div>';
    }
    if (a.type !== 'submit') return '';
    var d = a.draft, row = function (k, v) { return '<div class="ai-sr"><span>' + k + '</span><b>' + v + '</b></div>'; };
    if (m.sent) return '<div class="ai-act ai-ok">✓ تم رفع الطلب <b class="mono">' + h(m.sent.id) + '</b><br>' + h(d.name) + ' · <span class="num">' + money(d.amount) + '</span> ر.س' + (m.sent.approval ? '<br>بانتظار الاعتماد.' : '<br>وصل لمسؤول التحويلات.') + '</div>';
    if (m.cancel) return '<div class="ai-act"><div class="hint">أُلغي الطلب، لم يُرفع شيء.</div></div>';
    return '<div class="ai-act ai-sb"><h5>طلب تحويل جاهز للرفع</h5>' + row('المورد', h(d.name)) +
      '<div class="ai-sr"><span>المبلغ</span><input class="field num" data-sa="' + i + '" inputmode="decimal" dir="ltr" value="' + h(money(d.amount)) + '" aria-label="المبلغ"></div>' +
      (d.branches && d.branches.length ? '<div class="ai-sr"><span>الفرع</span><select class="field" data-sbr="' + i + '"><option value="">اختر الفرع…</option>' + d.branches.map(function (b) { return '<option' + (b === d.branch ? ' selected' : '') + '>' + h(b) + '</option>'; }).join('') + '</select></div>' : row('الفرع', h(d.branch))) +
      row('الحساب', h(d.bank) + ' ••••' + h(d.tail)) + row('السبب', h(d.reason + (d.pct ? ' ' + d.pct + '%' : ''))) + (d.inv ? row('الفاتورة', h(d.inv)) : '') + (d.notes ? row('ملاحظات', h(d.notes)) : '') +
      (d.last ? '<div class="ai-sw">آخر طلب لهذا المورد: <span class="num">' + money(d.last.amount) + '</span> بتاريخ ' + h(d.last.date) + ' · ' + h(d.last.status) + '</div>' : '') +
      (m.warn ? '<div class="ai-sw bad">' + m.warn.map(h).join('<br>') + '</div>' : '') + (m.serr ? '<div class="ai-sw bad">' + h(m.serr) + '</div>' : '') +
      '<div class="ai-sbt"><button type="button" class="btn primary sm" data-sb="' + i + '"' + (m.sending ? ' disabled' : '') + '>' + (m.sending ? 'جارٍ الرفع…' : m.warn ? 'تأكيد رغم التنبيه وإرسال' : '✓ تأكيد وإرسال') + '</button><button type="button" class="btn ghost sm" data-sx="' + i + '">إلغاء</button></div></div>';
  }
  function pending() { for (var k = st.msgs.length - 1; k >= 0; k--) { var m = st.msgs[k]; if (m.r === 'u') continue; return m.act && (((m.act.type === 'submit' || m.act.type === 'addUser' || m.act.type === 'setPerm') && !m.sent) || (m.act.type === 'confirm' && !m.done)) && !m.cancel ? k : -1; } return -1; }
  function permSend(i) {
    var m = st.msgs[i]; if (!m || !m.act || m.act.type !== 'setPerm' || m.sending || m.sent || m.cancel) return;
    var d = m.act.draft; m.serr = ''; m.sending = true; draw();
    call('aiSetPerm', S.token, { username: d.username, perm: d.perm, on: d.on }).then(function (r) {
      m.sending = false; m.sent = r; try { if (Array.isArray(r.users)) S.users = r.users; } catch (e) {}
      draw(); say('تم تعديل الصلاحية.');
    }, function (e) { m.sending = false; m.serr = (e && e.message) || 'تعذّر التعديل.'; draw(); });
  }
  function userSend(i) {
    var m = st.msgs[i]; if (!m || !m.act || m.act.type !== 'addUser' || m.sending || m.sent || m.cancel) return;
    var d = m.act.draft, sel = box.querySelector('[data-ubr="' + i + '"]');
    if (sel) { if (!sel.value) { m.serr = 'اختر الفرع.'; return draw(); } d.branches = [sel.value]; d.choose = []; }
    m.serr = ''; m.sending = true; draw();
    call('aiAddUser', S.token, { username: d.username, fullName: d.fullName, role: d.role, branches: d.branches, perms: d.perms, title: d.title }).then(function (r) {
      m.sending = false; m.sent = { username: r.username, password: r.password }; try { if (Array.isArray(r.users)) S.users = r.users; } catch (e) {}
      draw(); say('تمت إضافة المستخدم. بيانات الدخول ظاهرة على الشاشة.');
    }, function (e) { m.sending = false; m.serr = (e && e.message) || 'تعذّرت الإضافة.'; draw(); });
  }
  function confSend(i) {
    var m = st.msgs[i]; if (!m || !m.act || m.act.type !== 'confirm' || m.sending || m.done || m.cancel) return;
    m.sending = true; draw(); var okN = 0, bad = [];
    m.act.items.reduce(function (p, x) { return p.then(function () { return call('confirmReceipt', S.token, x.id).then(function () { okN++; }, function (e) { bad.push(x.id + ': ' + e.message); }); }); }, Promise.resolve())
      .then(function () { m.sending = false; m.bad = !okN; m.done = (okN ? '✓ أُكّد استلام ' + okN + ' حوالة' : 'لم يُؤكَّد شيء') + (bad.length ? ' — تعذّر: ' + bad.slice(0, 3).join('؛ ') : '') + '.'; draw(); say(okN ? 'تم تأكيد الاستلام.' : 'تعذّر التأكيد.'); try { typeof loadData === 'function' && loadData(true); } catch (e) {} });
  }
  function subSend(i) {
    var m = st.msgs[i]; if (!m || !m.act || m.sending || m.sent || m.cancel) return;
    var d = m.act.draft, inp = box.querySelector('[data-sa="' + i + '"]'), sel = box.querySelector('[data-sbr="' + i + '"]');
    if (inp) { var v = Number(String(inp.value).replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/[,\s]/g, '')); if (!(v > 0)) { m.serr = 'اكتب مبلغاً صحيحاً.'; return draw(); } d.amount = v; }
    if (sel) d.branch = sel.value;
    if (!d.branch) { m.serr = 'اختر الفرع.'; return draw(); }
    m.serr = ''; m.sending = true; draw();
    call('aiSubmit', S.token, { key: d.key, amount: d.amount, branch: d.branch, reason: d.reason, pct: d.pct, inv: d.inv, notes: d.notes, ok: !!m.warn }).then(function (r) {
      m.sending = false;
      if (r && r.warn) { m.warn = r.warn; draw(); say('يوجد تنبيه على هذا الطلب. راجعه ثم أكّد.'); return; }
      m.sent = r; m.warn = null; draw(); say('تم رفع الطلب.');
      try { typeof loadData === 'function' && loadData(true); } catch (e) {}
    }, function (e) { m.sending = false; m.serr = (e && e.message) || 'تعذّر رفع الطلب.'; draw(); });
  }
  function remindNow(m) {
    if (!m || !m.act || m.act.type !== 'remind' || m.done || m._rm) return; m._rm = 1;
    var okN = 0, bad = [];
    m.act.items.reduce(function (p, x) { return p.then(function () { return call('remindTransfer', S.token, x.id).then(function () { okN++; }, function (e) { bad.push(x.id + ': ' + e.message); }); }); }, Promise.resolve())
      .then(function () { m.done = (okN ? 'أُرسل التذكير لـ ' + okN + ' طلب' : 'لم يُرسل التذكير') + (bad.length ? ' — تعذّر: ' + bad.join('؛ ') : '') + '.'; draw(); });
  }
  function draw() {
    if (!box) return;
    var b = box.querySelector('.ai-b'), out = '';
    if (!st.msgs.length) out = '<div class="ai-m a">مرحباً، أنا «تم». اسألني عن التحويلات والحوالات والموردين، أو اطلب: الانتقال لشاشة، الوضع الليلي، تذكير المسؤول، سبب عدم ربط إيصال، إضافة مورد من صورة الآيبان (📎)، أو ملف PDF/Excel بأي تقرير.</div><div class="ai-chips">' + CHIPS.map(function (c) { return '<button type="button" data-q="' + h(c) + '">' + h(c) + '</button>'; }).join('') + '</div>';
    st.msgs.forEach(function (m, i) {
      out += m.r === 'u' ? '<div class="ai-m u">' + h(m.t).replace(/\n/g, '<br>') + '</div>'
        : '<div class="ai-m ' + (m.err ? 'e' : 'a') + '">' + fmt(m.t) + (m.act && m.act.type === 'remind' ? '<div class="ai-act">' + m.act.items.map(function (x) { return h(x.id + ' · ' + x.vendor); }).join('<br>') + (m.done ? '<div class="hint">' + h(m.done) + '</div>' : '<div class="hint">جارٍ إرسال التذكير…</div>') + '</div>' : '') + subHtml(m, i) + (m.act && m.act.type === 'file' ? '<div class="ai-act"><button type="button" class="btn primary sm" data-fl="' + i + '">تنزيل ' + h(m.act.label) + ' (' + (m.act.format === 'pdf' ? 'PDF' : 'Excel') + ')</button>' + (m.done ? '<div class="hint">' + h(m.done) + '</div>' : '') + '</div>' : '') + (m.err ? '' : '<button type="button" class="cp" data-cp="' + i + '">نسخ</button>') + '</div>';
    });
    if (st.busy) out += '<div class="ai-dots">يبحث في البيانات…</div>';
    b.innerHTML = out; b.scrollTop = b.scrollHeight;
    box.querySelector('.ai-f button').disabled = st.busy;
  }
  function openBox() {
    if (!box) {
      box = document.createElement('aside');
      box.className = 'ai-box'; box.setAttribute('dir', 'rtl');
      box.innerHTML = '<div class="ai-h"><b>تم · المساعد<small>' + h(st.info && st.info.model || '') + '</small></b>' + (TTS ? '<button type="button" data-spk title="قراءة الرد بصوت"></button>' : '') + '<button type="button" data-new>محادثة جديدة</button><button type="button" data-x aria-label="إغلاق">×</button></div><div class="ai-b"></div>' +
        '<form class="ai-f"><button type="button" class="ic" data-att title="إضافة مورد من صورة شهادة الآيبان" aria-label="إرفاق صورة آيبان">📎</button>' + (SR ? '<button type="button" class="ic" data-mic title="تحدّث" aria-label="إملاء صوتي">🎤</button>' : '') + '<textarea placeholder="' + (IOS ? 'اكتب، أو اضغط ميكروفون لوحة المفاتيح…' : 'اكتب أو تحدّث: يا تم…') + '" maxlength="1500"></textarea><button type="submit" data-send>إرسال</button><input type="file" accept="image/*" hidden></form>';
      document.body.appendChild(box);
      var ta = box.querySelector('textarea');
      box.querySelector('[data-x]').onclick = function () { box.hidden = true; st.open = false; fab.hidden = false; };
      box.querySelector('[data-new]').onclick = function () { if (!st.busy) { st.msgs = []; draw(); ta.focus(); } };
      var spk = box.querySelector('[data-spk]');
      if (spk) { var sd = function () { spk.textContent = st.speak ? '🔊' : '🔇'; }; sd(); spk.onclick = function () { st.speak = !st.speak; lsS('tamm_ai_speak', st.speak ? '1' : ''); sd(); if (!st.speak) { try { speechSynthesis.cancel(); } catch (e) {} } }; }
      var mic = box.querySelector('[data-mic]');
      if (mic) mic.onclick = function () {
        if (st.rec) { try { st.rec.stop(); } catch (e) {} return; }
        var r; try { r = new SR(); } catch (e) { return; }
        r.lang = 'ar-SA'; r.interimResults = true; r.continuous = false;
        var base = ta.value ? ta.value + ' ' : '', fin = '';
        r.onresult = function (ev) { var t = ''; for (var k = 0; k < ev.results.length; k++) t += ev.results[k][0].transcript; fin = t; ta.value = base + t; };
        r.onerror = function (ev) { st.rec = null; mic.classList.remove('on'); var c = ev && ev.error || ''; if (c !== 'no-speech' && c !== 'aborted') { st.msgs.push({ r: 'a', err: true, t: c === 'not-allowed' || c === 'service-not-allowed' ? 'لم يُسمح باستخدام الميكروفون على هذا الجهاز. اكتب سؤالك، أو استخدم زر الميكروفون في لوحة مفاتيح الجوال.' : 'الإملاء الصوتي غير متاح على هذا الجهاز. اكتب سؤالك، أو استخدم زر الميكروفون في لوحة مفاتيح الجوال.' }); draw(); } };
        r.onend = function () { st.rec = null; mic.classList.remove('on'); if (fin.trim()) ask(ta.value); };
        var live = false; r.onstart = r.onaudiostart = function () { live = true; };
        try { r.start(); st.rec = r; mic.classList.add('on'); } catch (e) { st.rec = null; }
        setTimeout(function () { if (st.rec === r && !live) { try { r.abort(); } catch (e) {} st.rec = null; mic.classList.remove('on'); st.msgs.push({ r: 'a', err: true, t: 'الإملاء الصوتي لم يبدأ على هذا الجهاز. اكتب سؤالك، أو استخدم زر الميكروفون في لوحة مفاتيح الجوال.' }); draw(); } }, 5000);
      };
      var fileIn = box.querySelector('input[type=file]');
      box.querySelector('[data-att]').onclick = function () { if (!st.busy) fileIn.click(); };
      fileIn.onchange = function () { var f = fileIn.files && fileIn.files[0]; fileIn.value = ''; if (f) fromImage(f); };
      box.querySelector('form').onsubmit = function (ev) { ev.preventDefault(); ask(ta.value); };
      ta.onkeydown = function (ev) { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); ask(ta.value); } };
      ta.oninput = function () { ta.style.height = '42px'; ta.style.height = Math.min(120, ta.scrollHeight + 2) + 'px'; };
      box.querySelector('.ai-b').addEventListener('input', function (ev) {
        var t = ev.target, ia = t.getAttribute && t.getAttribute('data-sa'), ib = t.getAttribute && t.getAttribute('data-sbr');
        if (ia != null) { var mm = st.msgs[Number(ia)], vv = Number(String(t.value).replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/[,\s]/g, '')); if (mm && mm.act && mm.act.draft && vv > 0) mm.act.draft.amount = vv; }
        if (ib != null) { var mb = st.msgs[Number(ib)]; if (mb && mb.act && mb.act.draft) mb.act.draft.branch = t.value; }
      });
      box.querySelector('.ai-b').addEventListener('click', function (ev) {
        var q = ev.target.closest('[data-q]'), c = ev.target.closest('[data-cp]');
        var sbB = ev.target.closest('[data-sb]'), sxB = ev.target.closest('[data-sx]'), pkB = ev.target.closest('[data-pk]');
        if (sbB) return subSend(Number(sbB.getAttribute('data-sb')));
        var cfB = ev.target.closest('[data-cf]'); if (cfB) return confSend(Number(cfB.getAttribute('data-cf')));
        var spB = ev.target.closest('[data-sp]'); if (spB) return permSend(Number(spB.getAttribute('data-sp')));
        var auB = ev.target.closest('[data-au]'); if (auB) return userSend(Number(auB.getAttribute('data-au')));
        var ucB = ev.target.closest('[data-ucp]'); if (ucB) { var um = st.msgs[Number(ucB.getAttribute('data-ucp'))]; if (um && um.sent) { var tx = 'اسم الدخول: ' + um.sent.username + '\nكلمة المرور: ' + um.sent.password; (navigator.clipboard ? navigator.clipboard.writeText(tx) : Promise.reject()).then(function () { ucB.textContent = 'تم النسخ'; }, function () { ucB.textContent = 'تعذّر النسخ'; }); } return; }
        if (sxB) { var cm = st.msgs[Number(sxB.getAttribute('data-sx'))]; if (cm && !cm.sent && !cm.done) { cm.cancel = true; draw(); } return; }
        if (pkB) { var pp = pkB.getAttribute('data-pk').split(':'), pm = st.msgs[Number(pp[0])], po = pm && pm.act && pm.act.options && pm.act.options[Number(pp[1])]; if (po) { pm.act = { type: 'submit', draft: po }; pm.t = 'جهّزت الطلب. راجعه ثم أكّد الإرسال.'; draw(); } return; }
        if (q) ask(q.getAttribute('data-q'));
        var fl = ev.target.closest('[data-fl]');
        if (fl && !fl.disabled && window.aiFileGet) {
          var fm = st.msgs[Number(fl.getAttribute('data-fl'))], old = fl.textContent; fl.disabled = true; fl.textContent = 'جارٍ التجهيز…';
          window.aiFileGet(fm.act).then(function () { fm.done = 'نُزّل الملف ✓'; draw(); }, function (e) { fl.disabled = false; fl.textContent = old; fm.done = e && e.message || 'تعذّر تجهيز الملف'; draw(); });
        }
        var rm = ev.target.closest('[data-rm]');
        if (rm && !rm.disabled) {
          var m = st.msgs[Number(rm.getAttribute('data-rm'))]; rm.disabled = true; rm.textContent = 'جارٍ الإرسال…';
          var okN = 0, bad = [];
          m.act.items.reduce(function (p, x) { return p.then(function () { return call('remindTransfer', S.token, x.id).then(function () { okN++; }, function (e) { bad.push(x.id + ': ' + e.message); }); }); }, Promise.resolve())
            .then(function () { m.done = 'أُرسل التذكير لـ ' + okN + ' طلب' + (bad.length ? ' — تعذّر: ' + bad.join('؛ ') : '') + '.'; draw(); });
        }
        if (c) { var t = st.msgs[Number(c.getAttribute('data-cp'))].t; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { c.textContent = 'تم النسخ'; }, function () { c.textContent = 'تعذّر النسخ'; }); }
      });
    }
    box.hidden = false; st.open = true; fab.hidden = true; draw();
    if (window.innerWidth > 720) box.querySelector('textarea').focus();
  }
  function ask(q) {
    q = String(q || '').trim();
    if (!q || st.busy) return;
    /* بطاقة طلب بانتظار التأكيد: «أرسل/نعم» تؤكد و«لا/إلغاء» تلغي، دون سؤال المساعد من جديد */
    var pi = pending();
    if (pi >= 0 && q.length <= 14) {
      var yes = /^(أرسل|ارسل|ارسله|أرسله|نعم|اي|إي|ايوه|أيوه|ايوا|أكد|اكد|تأكيد|تاكيد|تمام|موافق|ارفع|ارفعه)[\s.!،]*$/.test(q), no = /^(لا|إلغاء|الغاء|الغ|ألغ|الغه|ألغه|خلاص لا)[\s.!،]*$/.test(q);
      if (yes || no) { st.msgs.push({ r: 'u', t: q }); var ta0 = box.querySelector('textarea'); ta0.value = ''; if (yes) { var pt = st.msgs[pi].act.type; if (pt === 'confirm') confSend(pi); else if (pt === 'addUser') userSend(pi); else if (pt === 'setPerm') permSend(pi); else subSend(pi); } else { st.msgs[pi].cancel = true; draw(); } return; }
    }
    var hist = st.msgs.filter(function (m) { return !m.err; }).slice(-8).map(function (m) { return { r: m.r, t: m.t }; });
    st.msgs.push({ r: 'u', t: q }); st.busy = true;
    var ta = box.querySelector('textarea'); ta.value = ''; ta.style.height = '42px';
    draw();
    call('aiAsk', S.token, q, hist).then(function (r) { st.busy = false; st.msgs.push({ r: 'a', t: r.answer, act: r.action || null }); doAction(r.action, st.msgs.length - 1); draw(); say(r.answer); },
      function (e) { st.busy = false; st.msgs.push({ r: 'a', t: e.message || String(e), err: true }); draw(); });
  }
  /* إضافة مورد من صورة شهادة الآيبان: تُقرأ الصورة ثم يُفتح نموذج المورد معبّأً ليراجعه المستخدم ويحفظ */
  function fromImage(file) {
    st.msgs.push({ r: 'u', t: 'صورة: ' + file.name }); st.busy = true; draw();
    var fail = function (e) { st.busy = false; st.msgs.push({ r: 'a', err: true, t: e && e.message || String(e) }); draw(); };
    var img = new Image(), url = URL.createObjectURL(file);
    img.onerror = function () { URL.revokeObjectURL(url); fail(new Error('تعذّر فتح الصورة.')); };
    img.onload = function () {
      var k = Math.min(1, 2000 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      var data = cv.toDataURL('image/jpeg', 0.85).split(',')[1];
      call('ocrBatch', S.token, [{ mime: 'image/jpeg', data: data }], 'ar').then(function (t) { return call('aiVendorFromText', S.token, t[0] || ''); }).then(function (v) {
        st.busy = false;
        if (!v.iban) { st.msgs.push({ r: 'a', t: 'لم أجد آيبان صحيحاً في الصورة. تأكد أن الصورة واضحة وفيها رقم الآيبان كاملاً.' }); draw(); return; }
        st.msgs.push({ r: 'a', t: 'قرأت من الصورة:\nالاسم: ' + (v.name || '—') + '\nالآيبان: ' + v.iban + '\nفتحت نموذج المورد معبّأً. راجع البيانات ثم احفظ.' }); draw();
        if (typeof vendorForm === 'function') vendorForm(null, function () {}, v.name || '', v.iban);
      }, fail);
    };
    img.src = url;
  }
  fab.onclick = openBox;
  function sync() {
    var tok = '', inApp = false;
    try { tok = typeof S !== 'undefined' && S && S.token || ''; inApp = !!tok && !!document.querySelector('#app') && !document.querySelector('#app').hidden; } catch (e) {}
    if (!inApp) { fab.hidden = true; if (box) { box.hidden = true; st.open = false; } if (!tok) { st.info = null; st.tok = ''; st.msgs = []; } return; }
    if (st.tok !== tok) {
      st.tok = tok; st.info = null;
      call('aiInfo', tok).then(function (i) { st.info = i; sync(); }, function () {});
      return;
    }
    place();
    fab.hidden = !(st.info && st.info.on) || st.open;
  }
  new MutationObserver(function () { clearTimeout(sync._t); sync._t = setTimeout(sync, 150); }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('resize', function () { if (!fab.hidden) place(); });
  window.aiRefresh = function () { st.tok = ''; sync(); };

  /* بطاقة إعداد المساعد (مدير النظام) */
  window.aiCard = function () {
    var ok = false; try { ok = role() === 'admin'; } catch (e) {}
    if (!ok) return '';
    return '<div class="card" id="aiCard"><h3 class="sec-t" style="font-size:14px">المساعد الذكي</h3>' +
      '<p class="sec-s">مساعد يجيب عن أسئلة المستخدمين من بيانات النظام بصلاحيات كل مستخدم، ويكتب الرسائل. للقراءة فقط: لا يرفع ولا يعتمد ولا يعدّل شيئاً. يعمل عبر سكربت Google المربوط أعلاه، والمفتاح يُحفظ في السكربت فقط.</p>' +
      '<div id="aiSt" class="hint" style="margin-bottom:10px">…</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">' +
      '<div style="flex:1;min-width:220px"><label class="lbl" for="aiMd">النموذج</label><input class="field mono" id="aiMd" dir="ltr" style="text-align:right" autocomplete="off"></div>' +
      '<div style="flex:1;min-width:220px"><label class="lbl" for="aiKy">مفتاح الخدمة (API key)</label><input class="field mono" id="aiKy" type="password" dir="ltr" style="text-align:right" autocomplete="off"></div></div>' +
      '<details style="margin-top:8px"><summary class="hint" style="cursor:pointer">رابط المزوّد (اختياري)</summary><input class="field mono" id="aiUr" dir="ltr" style="text-align:right;margin-top:6px" placeholder="https://openrouter.ai/api/v1/chat/completions" autocomplete="off"></details>' +
      '<div class="acts" style="margin-top:10px;display:flex;gap:8px"><button type="button" class="btn primary" id="aiGo">حفظ واختبار</button><button type="button" class="btn ghost" id="aiOff" hidden>إيقاف المساعد</button></div>' +
      '<div class="err" id="aiErr" hidden style="margin-top:8px"></div>' +
      '<p class="hint" style="margin-top:10px">المجاني: أنشئ حساباً في console.groq.com بحساب الشركة، ثم API Keys ← Create API Key والصقه هنا. النموذج: openai/gpt-oss-120b، ورابط المزوّد: https://api.groq.com/openai/v1/chat/completions</p></div>';
  };
  function aiDraw(i) {
    var s = document.querySelector('#aiSt');
    if (!s) return;
    var md = document.querySelector('#aiMd');
    if (md && !md.value) md.value = i.model || i.def || '';
    var ky = document.querySelector('#aiKy');
    if (ky) ky.placeholder = i.on ? 'محفوظ — اتركه فارغاً للإبقاء عليه' : 'sk-or-v1-…';
    s.className = 'hint' + (i.on ? ' ok' : '');
    s.innerHTML = !i.drive ? 'يحتاج ربط Google Drive أولاً.' : i.on ? '<b>مفعّل</b> — النموذج: <span class="mono" dir="ltr">' + h(i.model) + '</span>' : 'غير مفعّل.' + (i.bridge < 4 ? ' يحتاج تحديث كود الربط في Google قبل التفعيل.' : '');
    var off = document.querySelector('#aiOff'); if (off) off.hidden = !i.on;
  }
  var aiSeen = null;
  new MutationObserver(function () {
    var c = document.querySelector('#aiSt');
    if (!c || c === aiSeen) return;
    aiSeen = c;
    call('aiInfo', S.token).then(aiDraw, function () {});
  }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('#aiGo,#aiOff') : null;
    if (!b || b.disabled) return;
    var err = document.querySelector('#aiErr'), lbl = b.textContent;
    err.hidden = true; b.disabled = true; b.textContent = b.id === 'aiGo' ? 'جارٍ الاختبار…' : '…';
    var p = b.id === 'aiOff' ? call('aiSetup', S.token, { off: true })
      : call('aiSetup', S.token, { model: document.querySelector('#aiMd').value, key: document.querySelector('#aiKy').value, url: document.querySelector('#aiUr').value });
    p.then(function (i) {
      b.disabled = false; b.textContent = lbl;
      document.querySelector('#aiKy').value = '';
      aiDraw(i); window.aiRefresh(); toast(i.on ? 'تم تفعيل المساعد' : 'تم إيقاف المساعد');
    }, function (e) { b.disabled = false; b.textContent = lbl; err.textContent = e.message; err.hidden = false; });
  });
})();

/* ===== تحديث النظام من داخل التطبيق ===== */
(function () {
  'use strict';
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function isApp() { return !!(window.flutter_inappwebview && typeof window.flutter_inappwebview.callHandler === 'function'); }
  function nat() { return window.flutter_inappwebview.callHandler.apply(window.flutter_inappwebview, arguments); }
  function tok() { try { return typeof S !== 'undefined' && S && S.token || ''; } catch (e) { return ''; } }
  var ERR = {
    URL: 'رابط التحديث غير صحيح.',
    NET: 'تعذّر الاتصال بموقع التحديث. تأكد من الإنترنت ثم أعد المحاولة.',
    NONE: 'لا توجد بيانات تحديث في الموقع بعد. شغّل «تحديث تم» على الكمبيوتر أولاً.',
    BAD: 'بيانات التحديث في الموقع غير مكتملة. شغّل «تحديث تم» على الكمبيوتر مرة أخرى.',
    BUSY: 'يجري تنزيل تحديث الآن، انتظر قليلاً.',
    FAIL: 'تعذّر تنزيل التحديث. أعد المحاولة بعد قليل.'
  };
  function errText(r) { return ERR[r && r.error] || ERR.FAIL; }
  function check(url) { return nat('updateCheck', url).then(function (r) { if (!r || !r.ok) throw new Error(errText(r)); return r; }); }
  function apply(url) { return nat('updateApply', url).then(function (r) { if (!r || !r.ok) throw new Error(errText(r && r.error === 'NONE' ? { error: 'BAD' } : r)); return r; }); }

  var ready = 0, bar = null;
  function banner() {
    if (bar) return;
    bar = document.createElement('div');
    bar.setAttribute('dir', 'rtl');
    bar.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:99990;background:#00286C;color:#fff;border-radius:12px;padding:10px 14px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:center;font:500 13.5px/1.7 "IBM Plex Sans Arabic",Tahoma,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25);max-width:calc(100vw - 24px)';
    bar.innerHTML = '<span>نزل تحديث جديد للنظام.</span><button type="button" id="upNow" style="border:0;border-radius:8px;padding:5px 14px;background:#fff;color:#00286C;font:inherit;font-weight:700;cursor:pointer">تطبيق الآن</button><button type="button" id="upLater" style="border:1px solid #ffffff80;border-radius:8px;padding:5px 12px;background:transparent;color:#fff;font:inherit;cursor:pointer">لاحقاً</button>';
    document.body.appendChild(bar);
    bar.querySelector('#upNow').onclick = function () { if (webNew) freshReload(); else location.reload(); };
    bar.querySelector('#upLater').onclick = function () { bar.remove(); bar = null; };
  }
  /* التحديث يصل ولا يُسأل عنه: كل جهاز يتحقق مرة واحدة عند الدخول، وأول جهاز يرى نسخة أحدث يعلن رقمها
     في السحابة فتصل بقية الأجهزة لحظياً عبر المزامنة المفتوحة أصلاً — بلا أسئلة دورية */
  var last = 0, running = false, webV = 0, webNew = 0, curV = 0, annV = 0, FAR = 6 * 3600 * 1000;
  function quiet() {
    var m = document.querySelector('#modal');
    var a = document.activeElement, typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value;
    return (!m || m.hidden) && !typing;
  }
  function announce(v) { v = Number(v) || 0; if (!v || v <= annV || !tok()) return; annV = v; call('updateSeen', tok(), v).catch(function () { annV = 0; }); }
  /* عند الرجوع للنظام من الخلفية وتحديث جاهز: يُطبَّق مباشرة إن لم يكن المستخدم في منتصف إدخال */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    if ((ready || webNew) && quiet()) { if (webNew) freshReload(); else location.reload(); return; }
    if (Date.now() - last > FAR) { setTimeout(auto, 1500); setTimeout(webCheck, 1500); }
  });
  /* نسخة الآيفون والمتصفح: عامل خلفي يجلب أحدث الملفات دائماً */
  var swReg = null;
  if (!isApp() && /^https:/.test(location.protocol) && 'serviceWorker' in navigator) {
    try { navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) { swReg = r; }).catch(function () {}); } catch (e) {}
  }
  function freshReload() {
    var go = function () { location.replace(location.pathname + '?v=' + (webNew || Date.now()) + location.hash); };
    if (swReg && swReg.update) swReg.update().catch(function () {}).then(go); else go();
  }
  function webGot(v) { if (v > webV && webV) { webNew = v; if (quiet()) freshReload(); else banner(); } }
  /* نسخة الآيفون والمتصفح: رقم النسخة المنشورة يُقرأ مرة عند الفتح */
  var webAt = 0;
  function webCheck() {
    if (isApp() || !/^https?:/.test(location.protocol) || webNew) return;
    webAt = Date.now();
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var v = j && Number(j.v) || 0;
      if (!v) return;
      if (!webV) { webV = v; return; }
      webGot(v);
    }).catch(function () {});
  }
  webCheck();
  /* التحديث على مرحلتين: الأجهزة تنتظر حتى تعمل النسخة الجديدة على جهاز مدير النظام دون أعطال (أو تمر 24 ساعة) */
  var HOLD = 24 * 3600 * 1000, heldV = 0;
  function hold(i, latest) { return !!i && !i.admin && latest > (Number(i.ok) || 0) && !(Number(i.at) && Date.now() - Number(i.at) >= HOLD); }
  function fetchApply(url, i) {
    return check(url).then(function (c) {
      curV = Number(c.current) || curV; window.__tammVer = curV;
      var latest = Number(c.latest) || 0;
      announce(Math.max(latest, curV));
      if (!c.newer) { heldV = 0; return; }
      if (hold(i, latest)) { if (heldV !== latest) { heldV = latest; draw(); } return; }
      heldV = 0;
      return apply(url).then(function (r) { ready = r.v; banner(); draw(); });
    });
  }
  /* جهاز المدير: بعد دقيقة من العمل على النسخة دون أي عطل، يؤكدها فتنطلق لبقية الأجهزة */
  var confT = null;
  function confirmLater(i) {
    if (!i || !i.admin || confT) return;
    confT = setTimeout(function () {
      confT = null;
      var v = isApp() ? curV : webV;
      if (!tok() || !v || window.__tammErrN || ready || webNew) return;
      call('updateInfo', tok()).then(function (j) { if (j.admin && v > (Number(j.ok) || 0)) return call('updateConfirm', tok(), v).then(draw); }).catch(function () {});
    }, 60000);
  }
  function auto() {
    if (!isApp() || running || !tok()) return;
    running = true; last = Date.now();
    var inf = null;
    call('updateInfo', tok()).then(function (i) { inf = i; if (i.url) return fetchApply(i.url, i); }).catch(function () {}).then(function () {
      running = false;
      if (!curV) Promise.resolve(nat('appVersion')).then(function (v) { curV = Number(v && v.current) || 0; window.__tammVer = curV; confirmLater(inf); }).catch(function () {});
      else confirmLater(inf);
    });
  }
  /* متابعة محلية خفيفة (لا تلمس السحابة): هل أعلن جهاز آخر عن نسخة أحدث؟ */
  var first = false;
  function watch() {
    if (!tok()) { first = false; return; }
    if (!first) { first = true; if (isApp()) auto(); else if (webV) { window.__tammVer = webV; announce(webV); call('updateInfo', tok()).then(confirmLater).catch(function () {}); } return; }
    if (running || ready || webNew) return;
    call('updateInfo', tok()).then(function (i) {
      var v = Number(i.v) || 0;
      if (!v) return;
      if (!isApp()) { if (webV && v > webV && Date.now() - webAt > 60000) { webAt = Date.now(); fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { var n = j && Number(j.v) || 0; if (n) webGot(n); }).catch(function () {}); } return; }
      if (heldV && hold(i, heldV)) return;
      if (curV && v > curV && i.url && Date.now() - last > (heldV ? 5000 : 60000)) { running = true; last = Date.now(); fetchApply(i.url, i).catch(function () {}).then(function () { running = false; }); }
    }).catch(function () {});
  }
  setInterval(watch, 20000); setTimeout(watch, 4000);

  window.updCard = function () {
    return '<div class="card" id="upCard"><h3 class="sec-t" style="font-size:14px">تحديث النظام</h3><div id="upBody"><div class="hint">…</div></div></div>';
  };
  function draw() {
    var box = document.querySelector('#upBody');
    if (!box || !tok()) return;
    Promise.all([call('updateInfo', tok()), isApp() ? nat('appVersion') : Promise.resolve(null)]).then(function (r) {
      var i = r[0], v = r[1], html = '';
      if (!isApp()) html += '<p class="sec-s">نسخة المتصفح والآيفون تتحدث تلقائياً عند فتحها.</p>';
      else {
        html += '<p class="sec-s">رقم النسخة على هذا الجهاز: <b>' + h(v && v.current || '—') + '</b>' + (ready ? ' — نزل التحديث ' + h(ready) + ' وينتظر التطبيق' : '') + '. التحديثات تصل تلقائياً لكل الأجهزة فور نزولها، ويمكنك التحقق الآن.</p>';
        if (heldV && hold(i, heldV)) html += '<div class="hint" style="margin-bottom:8px">يوجد تحديث جديد (النسخة ' + h(heldV) + ') يُتأكد منه الآن على جهاز مدير النظام، ويصل هذا الجهاز تلقائياً بعد ذلك.</div>';
        if (i.admin && Number(i.v)) html += '<div class="hint" style="margin-bottom:8px">' + (Number(i.ok) >= Number(i.v) ? 'النسخة ' + h(i.v) + ' مؤكدة ومتاحة لكل الأجهزة.' : 'النسخة ' + h(i.v) + ' تُجرَّب على جهازك أولاً — تنطلق لبقية الأجهزة بعد دقيقة من عملها هنا دون أعطال.') + '</div>';
        html += i.url ? '<button type="button" class="btn primary" id="upGo">' + (ready ? 'تطبيق التحديث الآن' : 'تحقق من التحديث') + '</button>' : '<div class="hint">لم يُضبط رابط التحديث بعد' + (i.admin ? '.' : '، يضبطه مدير النظام.') + '</div>';
      }
      if (i.admin) {
        var guess = i.url || (!isApp() && /^https:/.test(location.protocol) ? location.origin + location.pathname.replace(/[^\/]*$/, '') : '');
        html += '<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line,#e5e7eb)"><label class="lbl" for="upUrl">رابط التحديث (رابط نسخة الآيفون)</label>' +
          '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><input class="field mono" dir="ltr" id="upUrl" style="flex:1;min-width:220px" placeholder="https://…github.io/…/" value="' + h(guess) + '">' +
          '<button type="button" class="btn ghost" id="upSave">حفظ</button></div>' +
          '<div class="hint" style="margin-top:6px">يُضبط مرة واحدة، وتأخذه كل الأجهزة تلقائياً.</div></div>';
      }
      html += '<div class="hint" id="upMsg" style="margin-top:8px"></div>';
      box.innerHTML = html;
    }, function () {});
  }
  var seen = null;
  new MutationObserver(function () {
    var c = document.querySelector('#upBody');
    if (!c || c === seen) return;
    seen = c; draw();
  }).observe(document.documentElement, { childList: true, subtree: true });
  function msg(t, bad) { var m = document.querySelector('#upMsg'); if (m) { m.className = bad ? 'err' : 'hint'; m.textContent = t; } }
  document.addEventListener('click', function (ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest('#upGo,#upSave') : null;
    if (!t || t.disabled) return;
    ev.preventDefault();
    if (t.id === 'upSave') {
      t.disabled = true;
      call('updateSet', tok(), document.querySelector('#upUrl').value).then(function () { t.disabled = false; toast('تم الحفظ'); last = 0; draw(); }, function (e) { t.disabled = false; msg(e.message, true); });
      return;
    }
    if (ready) { location.reload(); return; }
    t.disabled = true; msg('جارٍ التحقق…');
    call('updateInfo', tok()).then(function (i) {
      return check(i.url).then(function (c) {
        if (!c.newer) { t.disabled = false; msg('النظام محدّث، لا يوجد تحديث جديد (النسخة ' + c.current + ').'); return; }
        if (hold(i, Number(c.latest) || 0)) { heldV = Number(c.latest) || 0; t.disabled = false; msg('يوجد تحديث جديد (النسخة ' + c.latest + ') يُتأكد منه الآن على جهاز مدير النظام، ويصل هذا الجهاز تلقائياً بعد ذلك.'); return; }
        msg('جارٍ تنزيل التحديث ' + c.latest + '…');
        return apply(i.url).then(function (r) { ready = r.v; msg('تم تنزيل التحديث، جارٍ التطبيق…'); setTimeout(function () { location.reload(); }, 600); });
      });
    }).catch(function (e) { t.disabled = false; msg(e.message, true); });
  });
})();

/* تثبيت عناوين الجداول تحت الشريط العلوي عند النزول في الصفحة (مع بقاء التمرير الأفقي للجدول) */
(function () {
  var topH = 0, queued = false;
  function setTop() { var t = document.querySelector('.top'); topH = t && t.offsetParent !== null ? t.offsetHeight : 0; if (topH) document.documentElement.style.setProperty('--topH', topH + 'px'); }
  function run() {
    queued = false;
    var wide = window.innerWidth > 720, heads = document.querySelectorAll('.tbl-wrap > table > thead, .gwrap > table > thead');
    for (var i = 0; i < heads.length; i++) {
      var hd = heads[i], tb = hd.parentNode, off = 0;
      if (wide && hd.offsetParent !== null) {
        var r = tb.getBoundingClientRect(), hh = hd.offsetHeight;
        off = Math.max(0, Math.min(topH - r.top, r.height - hh * 2));
      }
      if (hd._off === off) continue;
      hd._off = off;
      var ths = hd.querySelectorAll('th');
      for (var k = 0; k < ths.length; k++) { ths[k].style.transform = off ? 'translateY(' + Math.round(off) + 'px)' : ''; ths[k].classList.toggle('stk', off > 0); }
    }
  }
  function ask() { if (!queued) { queued = true; (window.requestAnimationFrame || setTimeout)(run); } }
  function hook() {
    var t = document.querySelector('.top'); if (!t) return setTimeout(hook, 500);
    setTop();
    if (window.ResizeObserver) new ResizeObserver(function () { setTop(); ask(); }).observe(t);
    window.addEventListener('resize', function () { setTop(); ask(); });
    window.addEventListener('scroll', ask, { passive: true });
    new MutationObserver(ask).observe(document.querySelector('#view') || document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
})();

/* ===== الإشعارات خارج التطبيق ===== */
(function () {
  'use strict';
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function isApp() { return !!(window.flutter_inappwebview && typeof window.flutter_inappwebview.callHandler === 'function'); }
  function nat() { return window.flutter_inappwebview.callHandler.apply(window.flutter_inappwebview, arguments); }
  function tok() { try { return typeof S !== 'undefined' && S && S.token || ''; } catch (e) { return ''; } }
  var UA = navigator.userAgent || '';
  var IOS = /iPhone|iPad|iPod/i.test(UA) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || ''));
  var WIN = isApp() && /Windows/i.test(UA);
  var AND = isApp() && /Android/i.test(UA);
  function lsG(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsS(k, v) { try { if (v == null || v === '') localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function myTok() { try { return JSON.parse(lsG('tamm_push_tok') || '""') || ''; } catch (e) { return ''; } }
  function setTok(t) { lsS('tamm_push_tok', t ? JSON.stringify(t) : ''); }
  var BELL = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';

  function loadJs(urls) {
    return new Promise(function (res, rej) {
      var i = 0;
      (function next() {
        if (i >= urls.length) return rej(new Error('تعذّر تحميل مكتبة الإشعارات. تحقق من الإنترنت.'));
        var s = document.createElement('script'); s.src = urls[i++];
        s.onload = function () { res(); }; s.onerror = function () { s.remove(); next(); };
        document.head.appendChild(s);
      })();
    });
  }
  function fb(n) { return ['vendor/firebase-' + n + '-compat.js', 'https://www.gstatic.com/firebasejs/10.14.1/firebase-' + n + '-compat.js']; }
  async function webToken(info, perm) {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      throw new Error(IOS ? 'في الآيفون تعمل الإشعارات فقط بعد إضافة النظام إلى الشاشة الرئيسية (زر المشاركة في Safari ← إضافة إلى الشاشة الرئيسية) وفتحه من الأيقونة، مع iOS 16.4 أو أحدث.' : 'هذا المتصفح لا يدعم الإشعارات.');
    }
    if (!info.web || !info.web.vapid) throw new Error('مفتاح إشعارات الآيفون لم يُضبط بعد. يضبطه مدير النظام من الإعدادات ← بطاقة الإشعارات.');
    var p = await perm;
    if (p !== 'granted') throw new Error('لم تسمح بالإشعارات. فعّلها من إعدادات الجهاز ← الإشعارات ← تم للتحويلات، ثم أعد المحاولة.');
    if (!window.firebase || !window.firebase.initializeApp) await loadJs(fb('app'));
    if (!window.firebase.messaging) await loadJs(fb('messaging'));
    var w = info.web, app = (window.firebase.apps || []).filter(function (a) { return a.name === 'tamm-push'; })[0] ||
      window.firebase.initializeApp({ apiKey: w.apiKey, projectId: w.projectId, messagingSenderId: w.messagingSenderId, appId: w.appId }, 'tamm-push');
    var reg = await navigator.serviceWorker.ready;
    var t = await window.firebase.messaging(app).getToken({ vapidKey: w.vapid, serviceWorkerRegistration: reg });
    if (!t) throw new Error('تعذّر تسجيل هذا الجهاز للإشعارات. أعد المحاولة.');
    return t;
  }
  var AERR = {
    NOCONFIG: 'إشعارات الأندرويد غير مجهّزة في هذه النسخة من التطبيق. ثبّت آخر نسخة من مدير النظام.',
    OLDAPP: 'حدّث تطبيق الأندرويد (ثبّت آخر نسخة) لتفعيل الإشعارات.',
    DENIED: 'لم تسمح بالإشعارات. فعّلها من إعدادات الجوال ← التطبيقات ← تم للتحويلات ← الإشعارات، ثم أعد المحاولة.',
    BUSY: 'انتظر قليلاً ثم أعد المحاولة.'
  };
  async function deviceToken(info, perm) {
    if (AND) {
      var r = await nat('pushToken');
      if (!r) throw new Error(AERR.OLDAPP);
      if (!r.ok) throw new Error(AERR[r.error] || ('تعذّر تفعيل الإشعارات على هذا الجوال' + (r.msg ? ': ' + r.msg : '.')));
      return { t: r.token, p: 'android' };
    }
    return { t: await webToken(info, perm), p: 'web' };
  }

  /* زر الجرس في الشريط العلوي */
  function addBell() {
    var pw = document.querySelector('#btnPw');
    if (!pw) return setTimeout(addBell, 600);
    if (document.querySelector('#btnBell')) return;
    var b = document.createElement('button');
    b.className = 'ibtn'; b.id = 'btnBell'; b.type = 'button'; b.title = 'الإشعارات'; b.setAttribute('aria-label', 'الإشعارات');
    b.innerHTML = BELL + '<span class="lb">الإشعارات</span>';
    b.hidden = !WIN;
    pw.parentNode.insertBefore(b, pw);
    b.addEventListener('click', open);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addBell); else addBell();

  var cache = null;
  function view(i) {
    var on = WIN ? lsG('tamm_win_notif') === '1' : !!i.mine, body = '';
    if (WIN) {
      body = '<p class="sec-s">في الكمبيوتر يظهر الإشعار في زاوية الشاشة عند وصول تحديث، والنظام مفتوح أو مصغّر.</p>';
    } else if (!i.on) {
      body = '<div class="note info" style="font-size:13px">الإشعارات غير مفعّلة في النظام بعد.' + (i.admin ? ' فعّلها من الإعدادات ← بطاقة «الإشعارات».' : ' يفعّلها مدير النظام.') + '</div>';
    } else {
      body = '<p class="sec-s">تصلك الحوالات والطلبات والرسائل الخاصة بك حتى والتطبيق مغلق، مثل إشعارات واتساب.' + (IOS && !isApp() ? ' في الآيفون يجب فتح النظام من أيقونته على الشاشة الرئيسية.' : '') + '</p>';
    }
    var can = WIN || i.on;
    return '<div class="sh-head"><div><h3>الإشعارات</h3><div class="m">' + (on ? 'مفعّلة على هذا الجهاز ✓' : 'غير مفعّلة على هذا الجهاز') + '</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="sh-body">' + body + '<div class="hint" id="pnMsg" style="margin:8px 0"></div><div class="acts">' +
      (can ? '<button class="btn ' + (on ? 'ghost' : 'primary') + '" type="button" id="pnTog">' + (on ? 'إيقاف على هذا الجهاز' : 'تفعيل الإشعارات على هذا الجهاز') + '</button>' : '') +
      (on ? '<button class="btn ghost" type="button" id="pnTest">إرسال إشعار تجربة</button>' : '') +
      '<button class="btn ghost" data-close type="button">إغلاق</button></div></div>';
  }
  function msg(t, bad) { var m = document.querySelector('#pnMsg'); if (m) { m.className = bad ? 'err' : 'hint'; m.textContent = t; } }
  function draw(i) {
    cache = i;
    openModal(view(i), true);
    var tg = document.querySelector('#pnTog'), ts = document.querySelector('#pnTest');
    if (tg) tg.onclick = function () { toggle(i, tg); };
    if (ts) ts.onclick = function () { test(ts); };
  }
  function open() {
    if (!tok()) return;
    if (cache) draw(cache);
    call('pushInfo', tok(), myTok()).then(draw, function (e) { toast(e.message, true); });
  }
  function toggle(i, btn) {
    var on = WIN ? lsG('tamm_win_notif') === '1' : !!i.mine;
    /* طلب الإذن يجب أن يبدأ مباشرة من ضغطة المستخدم (شرط الآيفون) */
    var perm = !AND && !WIN && 'Notification' in window ? (Notification.permission === 'default' ? Notification.requestPermission() : Promise.resolve(Notification.permission)) : Promise.resolve('granted');
    if (WIN) {
      if (on) { lsS('tamm_win_notif', ''); winHook(); return draw(i); }
      if (!('Notification' in window)) return msg('إشعارات الكمبيوتر غير مدعومة في هذا الجهاز.', true);
      var pw = Notification.permission === 'granted' ? Promise.resolve('granted') : Notification.requestPermission();
      return pw.then(function (p) {
        if (p !== 'granted') return msg('لم يُسمح بالإشعارات على هذا الجهاز.', true);
        lsS('tamm_win_notif', '1'); winHook();
        try { new Notification('تم للتحويلات', { body: 'ستظهر إشعارات النظام هنا ✓', dir: 'rtl', lang: 'ar' }); } catch (e) {}
        draw(i);
      });
    }
    btn.disabled = true; msg(on ? 'جارٍ الإيقاف…' : 'جارٍ التفعيل…');
    var job = on
      ? (lsS('tamm_push_want', ''), call('pushReg', tok(), { token: myTok(), platform: AND ? 'android' : 'web', on: false }))
      : deviceToken(i, perm).then(function (d) { setTok(d.t); lsS('tamm_push_want', '1'); return call('pushReg', tok(), { token: d.t, platform: d.p, on: true }); });
    job.then(function (r) { toast(on ? 'أُوقفت الإشعارات على هذا الجهاز' : 'فُعّلت الإشعارات على هذا الجهاز ✓'); draw(r); },
      function (e) { btn.disabled = false; msg(e.message, true); });
  }
  function test(btn) {
    if (WIN) { try { new Notification('تم للتحويلات', { body: 'تجربة إشعار ✓', dir: 'rtl', lang: 'ar' }); msg('أُرسل إشعار التجربة.'); } catch (e) { msg('تعذّر إظهار الإشعار.', true); } return; }
    btn.disabled = true; msg('جارٍ الإرسال…');
    call('pushTest', tok()).then(function () { btn.disabled = false; msg('أُرسل إشعار التجربة. إن لم يظهر خلال دقيقة، أغلق التطبيق وانتظر قليلاً.'); },
      function (e) { btn.disabled = false; msg(e.message, true); });
  }

  /* يظهر زر الجرس في الجوال فقط بعد تفعيل الإشعارات في النظام */
  var shownFor = '';
  setInterval(function () {
    var t = tok(), b = document.querySelector('#btnBell');
    if (!t || !b || WIN || shownFor === t) return;
    shownFor = t;
    call('pushInfo', t, myTok()).then(function (i) { cache = i; b.hidden = !i.on; window.__pushOn = !!i.on; }).catch(function () { shownFor = ''; });
  }, 3000);
  /* بعد الدخول: تحديث رمز الجهاز إن تغيّر (بدون أي سؤال للمستخدم) */
  var refreshed = '';
  setInterval(function () {
    var t = tok(), old = myTok();
    if (!t || refreshed === t || WIN) return;
    refreshed = t;
    if (!AND && !('Notification' in window && Notification.permission === 'granted')) return;
    call('pushInfo', t, old).then(function (i) {
      cache = i;
      /* التفعيل يبقى حتى يوقفه المستخدم بنفسه: إن سقط رمز الجهاز (تحديث، إعادة تثبيت، انتهاء الرمز) يُعاد تسجيله تلقائياً */
      var want = i.mine || lsG('tamm_push_want') === '1' || (i.want && !!old);
      if (!i.on || !want) return;
      if (i.mine && lsG('tamm_push_want') !== '1') lsS('tamm_push_want', '1');
      return deviceToken(i, Promise.resolve('granted')).then(function (d) {
        if (d.t === old && i.mine) return;
        setTok(d.t);
        return call('pushReg', t, { token: d.t, platform: d.p, on: true }).then(function () { if (old && old !== d.t) return call('pushReg', t, { token: old, platform: d.p, on: false, keep: true }); });
      });
    }).catch(function () {});
  }, 4000);

  /* الكمبيوتر: إشعار في زاوية الشاشة عند وصول تحديث والنافذة ليست في المقدمة */
  var hooked = false;
  function winText(list) {
    var NT = { 'تسجيل حوالة': 'حوالة واردة', 'تسجيل التحويل': 'حوالة واردة', 'رفع الطلب': 'طلب تحويل جديد', 'رسالة من الفرع': 'رسالة جديدة', 'رسالة من المسؤول': 'رسالة جديدة', 'إرجاع للفرع': 'طلب مُعاد للتعديل' };
    var k = list.map(function (d) { return NT[d.k] || d.k; }), same = k.every(function (x) { return x === k[0]; });
    var b = list.map(function (d) { return d.b; }).filter(function (x, n, a) { return x && a.indexOf(x) === n; });
    var items = list.map(function (d) { return String(d.x || '').replace(/\.00(?=\s*ر\.س)/g, '').replace(/\s*ر\.س/g, '').replace(/\s+—\s+/g, ' '); }).filter(Boolean);
    return { title: (same ? (list.length > 1 && k[0] === 'حوالة واردة' ? list.length + ' حوالات واردة' : k[0]) : list.length + ' تحديثات جديدة') + (b.length === 1 ? ' — ' + b[0] : ''),
      body: items.slice(0, 4).join(' · ') + (items.length > 4 ? ' · +' + (items.length - 4) + ' أخرى' : '') };
  }
  function winHook() {
    if (!WIN || hooked || lsG('tamm_win_notif') !== '1') return;
    /* إذن الإشعارات قد يُنسى بعد إعادة تشغيل البرنامج أو تحديثه: يُطلب من جديد تلقائياً ما دام الخيار مفعّلاً */
    try { if ('Notification' in window && Notification.permission !== 'granted') Notification.requestPermission().catch(function () {}); } catch (e) {}
    if (typeof window.notifyNews !== 'function') return setTimeout(winHook, 1000);
    hooked = true;
    var orig = window.notifyNews;
    window.notifyNews = function (list) {
      orig.apply(this, arguments);
      try {
        if (lsG('tamm_win_notif') !== '1' || !('Notification' in window) || document.hasFocus() || !list || !list.length) return;
        if (Notification.permission !== 'granted') { try { Notification.requestPermission().catch(function () {}); } catch (e) {} return; }
        var m = winText(list), n = new Notification(m.title, { body: m.body, tag: 'tamm-' + Date.now(), dir: 'rtl', lang: 'ar', icon: 'icons/icon-192.png' });
        n.onclick = function () { try { window.focus(); } catch (e) {} n.close(); };
      } catch (e) {}
    };
    /* حتى والنافذة مصغّرة يستمر النظام بفحص التحديثات */
    try { Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return false; } }); } catch (e) {}
  }
  winHook();

  /* بطاقة الإعداد لمدير النظام */
  window.pushCard = function () { return '<div class="card" id="pnCard"><h3 class="sec-t" style="font-size:14px">الإشعارات خارج التطبيق</h3><div id="pnBody"><div class="hint">…</div></div></div>'; };
  function card() {
    var box = document.querySelector('#pnBody');
    if (!box || !tok()) return;
    call('pushInfo', tok(), myTok()).then(function (i) {
      cache = i;
      if (!i.admin) { var c = document.querySelector('#pnCard'); if (c) c.remove(); return; }
      var html = '<p class="sec-s">تصل للمستخدمين إشعارات الحوالات والطلبات والرسائل حتى والتطبيق مغلق (أندرويد والآيفون). كل مستخدم يفعّلها أو يوقفها من زر الجرس 🔔 في الأعلى.</p>' +
        '<div class="hint" style="margin-bottom:10px">' + (i.on ? '<b style="color:var(--ok)">مفعّلة</b>' : 'غير مفعّلة') + (i.bridge < 5 ? ' — كود الربط في Google يحتاج تحديثاً (انسخه من بطاقة Google Drive وانشره كإصدار جديد).' : '') + '</div>' +
        (i.err ? '<div class="err" style="margin-bottom:10px">آخر خطأ في الإرسال: ' + h(i.err) + '</div>' : '') +
        '<label class="lbl" for="pnSa">ملف مفتاح حساب الخدمة (Firebase ← إعدادات المشروع ← حسابات الخدمة ← إنشاء مفتاح خاص جديد)</label>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start"><textarea class="field mono" dir="ltr" id="pnSa" rows="3" style="flex:1;min-width:220px" placeholder="' + (i.on ? 'محفوظ — اتركه فارغاً للإبقاء عليه' : '{ "type": "service_account", … }') + '"></textarea>' +
        '<label class="btn ghost" style="cursor:pointer">اختيار الملف<input type="file" id="pnFile" accept=".json,application/json" hidden></label></div>' +
        '<label class="lbl" for="pnVap" style="margin-top:10px">مفتاح إشعارات الآيفون (Firebase ← Cloud Messaging ← Web Push certificates ← Key pair)</label>' +
        '<input class="field mono" dir="ltr" id="pnVap" value="' + h(i.web && i.web.vapid || '') + '" placeholder="B…">' +
        '<div class="acts" style="margin-top:12px"><button class="btn primary" type="button" id="pnSave">' + (i.on ? 'حفظ' : 'حفظ وتفعيل') + '</button>' +
        (i.on ? '<button class="btn ghost" type="button" id="pnOff">إيقاف الإشعارات للجميع</button>' : '') + '</div>' +
        '<div class="hint" id="pnCMsg" style="margin-top:8px"></div>' +
        '<div class="hint" style="margin-top:8px">لإشعارات الأندرويد: ضع ملف google-services.json في مجلد هذه النسخة على الكمبيوتر، ثم شغّل «تحديث تم» وثبّت ملف APK الجديد مرة واحدة.</div>';
      box.innerHTML = html;
      var f = box.querySelector('#pnFile');
      f.onchange = function () { var x = f.files && f.files[0]; if (!x) return; var r = new FileReader(); r.onload = function () { box.querySelector('#pnSa').value = String(r.result || ''); }; r.readAsText(x); };
      var cm = function (t, bad) { var m = box.querySelector('#pnCMsg'); m.className = bad ? 'err' : 'hint'; m.textContent = t; };
      box.querySelector('#pnSave').onclick = function () {
        var b = this; b.disabled = true; cm('جارٍ الحفظ والاختبار…');
        call('pushSetup', tok(), { sa: box.querySelector('#pnSa').value, vapid: box.querySelector('#pnVap').value }).then(function () { b.disabled = false; toast('فُعّلت الإشعارات ✓ — فعّلها كل مستخدم من زر الجرس'); card(); }, function (e) { b.disabled = false; cm(e.message, true); });
      };
      var off = box.querySelector('#pnOff');
      if (off) off.onclick = function () { off.disabled = true; call('pushSetup', tok(), { off: true }).then(function () { toast('أُوقفت الإشعارات'); card(); }, function (e) { off.disabled = false; cm(e.message, true); }); };
    }, function () {});
  }
  var seen = null;
  new MutationObserver(function () { var c = document.querySelector('#pnBody'); if (!c || c === seen) return; seen = c; card(); })
    .observe(document.documentElement, { childList: true, subtree: true });
})();

/* الجوال: لا يُخفى زر «رفع الكشف» والشريط السفلي إلا ولوحة المفاتيح ظاهرة فعلاً
   (كان يبقى مخفياً إذا أُغلقت لوحة المفاتيح والخانة ما زالت محددة) */
(function () {
  'use strict';
  var base = {};
  function vh() { return window.visualViewport ? window.visualViewport.height : window.innerHeight; }
  function key() { return window.innerWidth > window.innerHeight ? 'l' : 'p'; }
  function open() {
    var k = key(), h = vh();
    base[k] = Math.max(base[k] || 0, h, window.innerHeight);
    return base[k] - h > 140;
  }
  function typing() { var a = document.activeElement; return !!(a && a.matches && a.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea,select')); }
  var miss = 0;
  function check() {
    var b = document.body; if (!b) return;
    if (open()) { miss = 0; if (typing()) b.classList.add('kb'); return; }
    if (b.classList.contains("kb") && ++miss >= 3) { b.classList.remove('kb'); miss = 0; }
  }
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { setTimeout(check, 120); });
  window.addEventListener('resize', function () { setTimeout(check, 120); });
  setInterval(function () { if (document.body && document.body.classList.contains('kb')) check(); }, 500);
})();

/* ===== مركز التنبيهات داخل النظام ===== */
(function () {
  'use strict';
  var MAX = 60, BELL = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
  var VLBL = { requests: 'الطلبات', moves: 'الحوالات', bills: 'سداد الفواتير' };
  function U() { try { return S && S.user ? S.user.username : ''; } catch (e) { return ''; } }
  function key() { return 'tamm_ntf_' + (window.tammEntK ? tammEntK() : '') + U(); }
  function load() { try { var o = JSON.parse(localStorage.getItem(key()) || 'null'); return o && Array.isArray(o.items) ? o : { items: [], at: 0 }; } catch (e) { return { items: [], at: 0 }; } }
  function save(o) { try { localStorage.setItem(key(), JSON.stringify(o)); } catch (e) {} }
  function has(v) { try { return navItems().some(function (r) { return r[0] === v; }); } catch (e) { return false; } }
  function billKind() { try { return S.C && S.C.BILL_KIND || 'سداد فواتير'; } catch (e) { return 'سداد فواتير'; } }
  function target(d) {
    var v = 'requests';
    if (d.k === 'تسجيل حوالة') v = String(d.x || '').indexOf(billKind()) === 0 ? 'bills' : 'moves';
    if (!has(v)) { try { v = has('moves') && v === 'bills' ? 'moves' : navItems()[0][0]; } catch (e) {} }
    return v;
  }
  function label(d) {
    if (d.k === 'تسجيل حوالة') return d.v === 'bills' ? 'سداد فاتورة جديد' : 'حوالة جديدة مع الإيصال';
    if (d.k === 'تسجيل التحويل') return 'تم تحويل طلبك — الإيصال جاهز';
    if (d.k === 'تذكير المسؤول') return 'تذكير من الفرع — طلب لم يُحوَّل';
    try { return NEWS_TXT[d.k] || d.k; } catch (e) { return d.k; }
  }
  function detail(d) {
    var x = String(d.x || '');
    if (d.k === 'تسجيل حوالة') { var p = x.split(' — '); if (p.length > 2) x = p.slice(1).join(' — '); }
    return x;
  }
  function icon(v) { return v === 'bills' ? 'receipt' : v === 'moves' ? 'arrows' : 'file'; }
  function chat(d) { return /^رسالة من/.test(d.k || ''); }

  /* إضافة التنبيهات الواردة */
  window.ntfAdd = function (list, away) {
    if (!U() || !list || !list.length) return 0;
    var o = load(), seen = {}, n = 0;
    o.items.forEach(function (i) { seen[i.t + '|' + i.k + '|' + i.id + '|' + i.x] = 1; });
    list.forEach(function (d) {
      if (chat(d)) return;
      var id = d.t + '|' + d.k + '|' + (d.id || '') + '|' + (d.x || '');
      if (seen[id]) return; seen[id] = 1;
      var it = { t: Number(d.t) || Date.now(), k: d.k, id: d.id || '', x: d.x || '', b: d.b || '', r: 0 };
      it.v = target(it); o.items.unshift(it); n++;
    });
    if (!n) return 0;
    o.items.sort(function (a, b) { return b.t - a.t; });
    o.items = o.items.slice(0, MAX); save(o); paint(true);
    if (away) {
      var t = document.querySelector('#toast');
      if (t) { t.textContent = 'لديك ' + n + (n > 2 && n < 11 ? ' تنبيهات جديدة' : ' تنبيه جديد') + ' — اضغط للعرض'; t.className = 'toast news'; t.dataset.go = 'ntf'; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 7000); }
    }
    return n;
  };
  window.ntfAt = function (at) { if (!U() || !at) return; var o = load(); o.at = Number(at) || o.at; save(o); };
  window.ntfSince = function () { return U() ? Number(load().at) || 0 : 0; };
  function unread(v) { return load().items.filter(function (i) { return !i.r && (!v || i.v === v); }).length; }
  function markView(v) { var o = load(), ch = 0; o.items.forEach(function (i) { if (!i.r && i.v === v) { i.r = 1; ch = 1; } }); if (ch) { save(o); paint(); } }
  function markAll() { var o = load(); o.items.forEach(function (i) { i.r = 1; }); save(o); paint(); }

  /* الشارات على التبويبات والجرس */
  function paint(fresh) {
    var cur = ''; try { cur = S.view; } catch (e) {}
    document.querySelectorAll('#tabs .tab[data-v]').forEach(function (b) {
      var v = b.getAttribute('data-v'), c = v === cur ? 0 : unread(v), s = b.querySelector('.nb');
      if (!c) { if (s) s.remove(); return; }
      if (!s) { s = document.createElement('span'); s.className = 'nb num'; b.appendChild(s); }
      s.textContent = c > 9 ? '9+' : c;
    });
    var bt = document.querySelector('#btnNtf'); if (!bt) return;
    var n = unread(), bd = bt.querySelector('.nbb');
    bd.hidden = !n; bd.textContent = n > 99 ? '99+' : n;
    bt.classList.toggle('has', !!n);
    if (fresh) { bt.classList.remove('ring'); void bt.offsetWidth; bt.classList.add('ring'); }
  }
  window.ntfPaint = paint;

  function ago(t) {
    var s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return 'الآن';
    if (s < 3600) return 'قبل ' + Math.floor(s / 60) + ' د';
    if (s < 86400) return 'قبل ' + Math.floor(s / 3600) + ' س';
    var d = new Date(t); return d.getDate() + '/' + (d.getMonth() + 1);
  }
  function esc2(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function openTo(it) {
    closeModal();
    if (!it) return;
    try { go(it.v); } catch (e) { return; }
    markView(it.v);
    if (it.v === 'requests' && it.id) setTimeout(function () {
      var q = document.querySelector('#fq'); if (!q) return;
      q.value = it.id; q.dispatchEvent(new Event('input', { bubbles: true }));
    }, 250);
  }
  function panel() {
    var tt = document.querySelector('#toast'); if (tt) tt.hidden = true;
    var o = load(), n = unread(), WIN = /Windows/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);
    var ext = document.querySelector('#btnBell') && (WIN || window.__pushOn);
    if (!ext && document.querySelector('#btnBell') && !panel._chk) {
      panel._chk = 1;
      call('pushInfo', S.token, '').then(function (i) { panel._chk = 0; if (i && i.on) { window.__pushOn = true; var bb = document.querySelector('#btnBell'); bb && (bb.hidden = false); if (document.querySelector('#sheet .ntf-list')) panel(); } }, function () { panel._chk = 0; });
    }
    var list = o.items.length ? o.items.map(function (it, i) {
      var rem = it.k === 'تذكير المسؤول';
      return '<button class="ntf-it' + (it.r ? '' : ' un') + ' v-' + it.v + (rem ? ' v-rem' : '') + '" data-i="' + i + '" type="button"><span class="ntf-ic">' + (rem ? BELL : ico(icon(it.v))) + '</span><span class="ntf-tx"><b>' + esc2(label(it)) + '</b>' +
        (it.x ? '<span class="ntf-x num">' + esc2(detail(it)) + '</span>' : '') + '<span class="ntf-m">' + esc2(VLBL[it.v] || '') + (it.b ? ' · ' + esc2(it.b) : '') + ' · ' + ago(it.t) + '</span></span>' + (it.r ? '' : '<span class="ntf-dot"></span>') + '</button>';
    }).join('') : '<div class="ntf-empty">' + BELL + '<b>لا توجد تنبيهات</b><span>تظهر هنا الإيصالات والحوالات وسداد الفواتير فور إرسالها.</span></div>';
    openModal('<div class="sh-head"><div><h3>التنبيهات</h3><div class="m">' + (n ? n + ' غير مقروء' : 'لا جديد') + '</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="sh-body"><div class="ntf-list">' + list + '</div><div class="acts">' +
      (n ? '<button class="btn ghost" type="button" id="ntfAll">تعليم الكل كمقروء</button>' : '') +
      (ext ? '<button class="btn ghost" type="button" id="ntfExt">إشعارات خارج النظام</button>' : '') +
      '<button class="btn ghost" data-close type="button">إغلاق</button></div></div>', true);
    document.querySelectorAll('#sheet .ntf-it').forEach(function (b) {
      b.onclick = function () { var x = load(), it = x.items[Number(b.getAttribute('data-i'))]; if (it) { it.r = 1; save(x); paint(); } openTo(it); };
    });
    var a = document.querySelector('#ntfAll'); if (a) a.onclick = function () { markAll(); panel(); };
    var e = document.querySelector('#ntfExt'); if (e) e.onclick = function () { closeModal(); document.querySelector('#btnBell').click(); };
  }
  window.ntfOpen = panel;

  function addBtn() {
    var pw = document.querySelector('#btnPw');
    if (!pw) return setTimeout(addBtn, 600);
    if (document.querySelector('#btnNtf')) return;
    var b = document.createElement('button');
    b.className = 'ibtn'; b.id = 'btnNtf'; b.type = 'button'; b.title = 'التنبيهات'; b.setAttribute('aria-label', 'التنبيهات');
    b.innerHTML = BELL + '<span class="lb">التنبيهات</span><span class="nbb num" hidden></span>';
    pw.parentNode.insertBefore(b, pw);
    b.addEventListener('click', panel);
    paint();
    var tabs = document.querySelector('#tabs');
    if (tabs && window.MutationObserver) new MutationObserver(function () { paint(); }).observe(tabs, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addBtn); else addBtn();

  /* ربط مع الواجهة: التنبيه الفوري، التنقل، والنقر على الشريط المنبثق */
  function hook() {
    if (typeof window.notifyNews !== 'function' || typeof window.go !== 'function' || typeof window.toast !== 'function') return setTimeout(hook, 800);
    var nn = window.notifyNews;
    window.notifyNews = function (list) {
      var r = nn.apply(this, arguments);
      try {
        var real = (list || []).filter(function (d) { return !chat(d); });
        var c = real.length ? window.ntfAdd(real) : 0, t = document.querySelector('#toast');
        if (c && t) {
          var o = load().items.slice(0, c);
          if (c === 1) { t.textContent = label(o[0]) + (o[0].x ? ' — ' + detail(o[0]) : ''); t.dataset.go = o[0].v; }
          else { t.textContent = c + (c < 11 ? ' تنبيهات جديدة' : ' تنبيهاً جديداً') + ' — اضغط للعرض'; t.dataset.go = 'ntf'; }
        }
      } catch (e) {}
      return r;
    };
    var g0 = window.go;
    window.go = function (v) { var r = g0.apply(this, arguments); try { markView(v); } catch (e) {} return r; };
    var t0 = window.toast;
    window.toast = function () { var t = document.querySelector('#toast'); if (t) delete t.dataset.go; return t0.apply(this, arguments); };
    var el = document.querySelector('#toast');
    if (el) el.addEventListener('click', function () {
      var v = el.dataset.go; if (!v) return;
      el.hidden = true; delete el.dataset.go;
      if (v === 'ntf') return panel();
      var o = load(), it = o.items.find(function (i) { return i.v === v && !i.r; }) || { v: v };
      openTo(it);
    });
  }
  hook();
  setInterval(function () { try { if (S.user) paint(); } catch (e) {} }, 30000);
})();

/* ===== الضوابط والتقارير والأدوات المحاسبية ===== */
(function () {
  'use strict';
  var OFFICE = ['admin', 'officer', 'accmgr', 'cfo'];
  function R() { try { return role(); } catch (e) { return ''; } }
  function isOff() { return OFFICE.indexOf(R()) >= 0; }
  function PRO() { try { return S.settings && S.settings.pro || {}; } catch (e) { return {}; } }
  function e2(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function m2(v) { try { return money(v); } catch (e) { return String(v); } }
  function d0() { return todayStr(); }
  function monStart() { return d0().slice(0, 8) + '01'; }
  function addDays(d, n) { var t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function ready(f) { var t = setInterval(function () { if (typeof window.call === 'function' && typeof window.openModal === 'function' && typeof window.renderShell === 'function') { clearInterval(t); f(); } }, 400); }

  /* ---------- ملف PDF جدولي ---------- */
  async function tablePdf(title, sub, header, rows, name, opt) {
    opt = opt || {};
    var W = 2000, H = 1414, M = 64, RH = 46, font = getComputedStyle(document.body).fontFamily || 'sans-serif';
    var wts = opt.w || header.map(function () { return 1; }), sw = wts.reduce(function (a, b) { return a + b; }, 0), avail = W - 2 * M;
    var cols = [], x = W - M;
    wts.forEach(function (w) { var cw = avail * w / sw; cols.push({ r: x, l: x - cw, w: cw }); x -= cw; });
    var top0 = M + 120, perPage = Math.floor((H - top0 - M - 80) / RH) - 1, pages = [], all = rows.slice();
    if (opt.total) all.push(opt.total);
    for (var i = 0; i < Math.max(1, all.length); i += perPage) pages.push(all.slice(i, i + perPage));
    var shots = [];
    for (var pg = 0; pg < pages.length; pg++) {
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.textBaseline = 'middle'; c.direction = 'rtl';
      var F = function (wt, sz) { c.font = wt + ' ' + sz + 'px ' + font; };
      var fit = function (s, w) { s = String(s == null ? '' : s); if (c.measureText(s).width <= w) return s; while (s.length > 1 && c.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; };
      c.fillStyle = '#0B1F3A'; F('800', 40); c.textAlign = 'right'; c.fillText(title, W - M, M + 26);
      c.fillStyle = '#5b6470'; F('500', 24); c.fillText(sub || '', W - M, M + 76);
      var y = top0;
      c.fillStyle = '#0B1F3A'; c.fillRect(M, y, W - 2 * M, RH + 6);
      c.fillStyle = '#fff'; F('700', 22);
      header.forEach(function (h, k) { c.textAlign = 'center'; c.fillText(fit(h, cols[k].w - 12), (cols[k].l + cols[k].r) / 2, y + (RH + 6) / 2); });
      y += RH + 6;
      pages[pg].forEach(function (row, n) {
        var tot = opt.total && row === opt.total;
        c.fillStyle = tot ? '#E3F4EC' : n % 2 ? '#F5F7FA' : '#fff'; c.fillRect(M, y, W - 2 * M, RH);
        c.strokeStyle = '#E4E9F0'; c.lineWidth = 1; c.beginPath(); c.moveTo(M, y + RH); c.lineTo(W - M, y + RH); c.stroke();
        c.fillStyle = tot ? '#0A7D5A' : '#14181d'; F(tot ? '800' : '500', 21);
        row.forEach(function (v, k) {
          var num = typeof v === 'number', s = num ? (opt.int && opt.int.indexOf(k) >= 0 ? String(v) : m2(v)) : v;
          c.textAlign = num ? 'center' : 'right';
          c.fillText(fit(s, cols[k].w - 16), num ? (cols[k].l + cols[k].r) / 2 : cols[k].r - 10, y + RH / 2);
        });
        y += RH;
      });
      c.fillStyle = '#5b6470'; F('500', 19); c.strokeStyle = '#cfd5db'; c.beginPath(); c.moveTo(M, H - M - 34); c.lineTo(W - M, H - M - 34); c.stroke();
      c.textAlign = 'right'; c.fillText('إعداد: أصيل أمين', W - M, H - M - 8);
      c.textAlign = 'left'; c.fillText('صفحة ' + (pg + 1) + ' من ' + pages.length, M, H - M - 8);
      var b = await new Promise(function (r) { cv.toBlob(r, 'image/jpeg', 0.9); });
      shots.push({ w: W, h: H, data: new Uint8Array(await b.arrayBuffer()) });
    }
    var blob = pdfBuild(shots, 841.89, 595.28), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name + '.pdf'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 8000);
    toast('نُزّل ملف PDF ✓');
  }
  window.tablePdf = tablePdf;

  /* ---------- الملخص اليومي ---------- */
  var DS_H = ['الفرع', 'رُفعت اليوم', 'مبلغها', 'حُوّلت اليوم', 'مبلغها', 'معلّقة', 'مبلغها', 'متأخرة', 'بانتظار التأكيد', 'فواتير اليوم', 'مبلغها'];
  function dsRow(r) { return [r.branch, r.upN, r.upA, r.paidN, r.paidA, r.openN, r.openA, r.lateN, r.waitN, r.billN, r.billA]; }
  async function daySum(kind, btn) {
    var d = ($('#prDay') || {}).value || d0();
    busy(btn, true, '…');
    try {
      var r = await call('daySummary', S.token, d);
      if (!r.rows.length) { toast('لا توجد حركة في هذا اليوم', true); return; }
      var rows = r.rows.map(dsRow);
      if (kind === 'pdf') await tablePdf('الملخص اليومي — ' + (r.company || ''), 'تاريخ ' + r.date + ' · ' + r.rows.length + ' فرع', DS_H, rows, 'الملخص_اليومي_' + r.date, { w: [2.2, 1, 1.4, 1, 1.4, 1, 1.4, 1, 1.2, 1, 1.4], total: dsRow(r.total), int: [1, 3, 5, 7, 8, 9] });
      else downloadXlsx('الملخص_اليومي_' + r.date, [{ name: 'الملخص', header: DS_H, rows: rows.concat([dsRow(r.total)]) }]);
    } catch (e) { toast(e.message, true); } finally { busy(btn, false); }
  }

  /* ---------- مدة التحويل ---------- */
  async function loadDur() {
    var box = $('#prDur'); if (!box) return;
    var n = Number(($('#prDurN') || {}).value || 90);
    box.innerHTML = '<div class="hint">جارٍ الحساب…</div>';
    try {
      var r = await call('durations', S.token, n);
      if (!r.count) { box.innerHTML = '<div class="hint">لا توجد تحويلات منفّذة في هذه الفترة.</div>'; return; }
      var tb = function (list, h) { return '<div class="pro-tw"><table class="pro-t"><thead><tr><th>' + h + '</th><th>عدد</th><th>متوسط (يوم)</th><th>أطول (يوم)</th></tr></thead><tbody>' + list.map(function (x) { var cls = x.avg >= 3 ? ' class="bad"' : x.avg >= 1.5 ? ' class="warn"' : ''; return '<tr><td>' + e2(x.name) + '</td><td class="num">' + x.n + '</td><td class="num"><b' + cls + '>' + x.avg + '</b></td><td class="num">' + x.max + '</td></tr>'; }).join('') + '</tbody></table></div>'; };
      box.innerHTML = '<div class="pro-big"><b class="num">' + r.avg + '</b> يوم متوسط المدة من رفع الطلب حتى التحويل · <span class="num">' + r.count + '</span> تحويل</div>' +
        tb(r.branches, 'الفرع') + (r.vendors.length ? '<h4 class="pro-h4">الموردون الأبطأ (تحويلان فأكثر)</h4>' + tb(r.vendors, 'المورد') : '');
    } catch (e) { box.innerHTML = '<div class="err">' + e2(e.message) + '</div>'; }
  }

  /* ---------- كشف حساب مورد ---------- */
  function vendorPool() {
    var m = {};
    try { (S.vendors || []).forEach(function (v) { v.key && (m[v.key] = v.name); }); } catch (e) {}
    try { (S.data || []).forEach(function (t) { t.vendorKey && !m[t.vendorKey] && (m[t.vendorKey] = t.vendorName); }); } catch (e) {}
    return Object.keys(m).map(function (k) { return { key: k, name: m[k] }; }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
  }
  async function vStatement(kind, btn) {
    var nm = String(($('#prVen') || {}).value || '').trim(), pool = vendorPool(), v = pool.find(function (x) { return x.name === nm; }) || pool.find(function (x) { return String(x.name).indexOf(nm) >= 0; });
    if (!nm || !v) return toast('اختر المورد من القائمة', true);
    busy(btn, true, '…');
    try {
      var r = await call('vendorStatement', S.token, v.key, ($('#prVf') || {}).value || '', ($('#prVt') || {}).value || '');
      if (!r.rows.length) { toast('لا توجد حركات لهذا المورد في الفترة', true); return; }
      var H = ['التاريخ', 'رقم الطلب', 'الفرع', 'الفاتورة', 'السبب', 'المبلغ', 'الحالة', 'تاريخ التحويل', 'المحوّل', 'مرجع البنك'];
      var rows = r.rows.map(function (x) { return [x.date, x.id, x.branch, x.invoiceRef || '—', x.reason, x.amount, x.status, x.transferDate || '—', x.paid, x.bankRef || '—']; });
      var tot = ['الإجمالي', '', '', '', '', r.requested, '', '', r.paid, 'المتبقي ' + m2(r.open)];
      var per = (r.from || 'البداية') + ' ← ' + (r.to || 'اليوم');
      if (kind === 'pdf') await tablePdf('كشف حساب مورد — ' + r.vendor.name, 'رقم المورد ' + (r.vendor.code || '—') + ' · الفترة ' + per + ' · ' + r.rows.length + ' عملية', H, rows, 'كشف_حساب_' + r.vendor.name.replace(/\s+/g, '_'), { w: [1.1, 1.2, 1.4, 1.2, 1, 1.3, 1.2, 1.1, 1.3, 1.2], total: tot });
      else downloadXlsx('كشف_حساب_' + r.vendor.name.replace(/\s+/g, '_'), [{ name: 'كشف الحساب', header: H, rows: rows.concat([tot]) }]);
    } catch (e) { toast(e.message, true); } finally { busy(btn, false); }
  }

  /* ---------- قيود أونكس ---------- */
  async function journal(btn) {
    busy(btn, true, '…');
    try {
      var f = ($('#prJf') || {}).value || monStart(), t = ($('#prJt') || {}).value || d0();
      var r = await call('journalExport', S.token, f, t);
      if (!r.entries) { toast('لا توجد تحويلات منفّذة في هذه الفترة', true); return; }
      downloadXlsx('قيود_' + f + '_' + t, [{ name: 'القيود', header: r.header, rows: r.rows }]);
    } catch (e) { toast(e.message, true); } finally { busy(btn, false); }
  }

  /* ---------- مطابقة كشف البنك ---------- */
  function numOf(v) { if (typeof v === 'number') return v; var s = String(v || '').replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[,\s]|SAR|ر\.س/gi, ''); var neg = /^\(.*\)$/.test(s) || /-$/.test(s); s = s.replace(/[()]/g, '').replace(/-$/, ''); var n = parseFloat(s); return isNaN(n) ? 0 : neg ? -Math.abs(n) : n; }
  function dateOf(v) {
    if (v instanceof Date && !isNaN(v)) return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
    var s = String(v || '').trim().replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }), m;
    if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/))) { var y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); }
    return '';
  }
  function parseStatement(aoa) {
    var hi = -1, H = [];
    for (var i = 0; i < Math.min(40, aoa.length); i++) {
      var row = aoa[i].map(function (x) { return String(x == null ? '' : x).trim(); });
      if (row.some(function (x) { return /تاريخ|date/i.test(x); }) && row.some(function (x) { return /مدين|debit|withdraw|سحب|المبلغ|amount|خصم/i.test(x); })) { hi = i; H = row; break; }
    }
    if (hi < 0) throw new Error('لم أجد صف العناوين في الكشف (التاريخ والمبلغ أو المدين).');
    var f = function (re) { for (var k = 0; k < H.length; k++) if (re.test(H[k])) return k; return -1; };
    var cD = f(/تاريخ العملية|تاريخ القيد|transaction date|posting date/i); cD < 0 && (cD = f(/تاريخ|date/i));
    var cDr = f(/مدين|debit|withdraw|سحب/i), cCr = f(/دائن|credit|deposit|إيداع/i), cA = f(/^المبلغ$|amount/i), cX = f(/البيان|الوصف|التفاصيل|بيان|description|details|narrative/i), cR = f(/المرجع|رقم المرجع|reference|ref/i);
    var out = [];
    aoa.slice(hi + 1).forEach(function (row, n) {
      var d = dateOf(row[cD]); if (!d) return;
      var amt = 0;
      if (cDr >= 0) amt = Math.abs(numOf(row[cDr]));
      else if (cA >= 0) { var v = numOf(row[cA]); amt = v < 0 ? -v : 0; }
      if (!(amt > 0)) return;
      out.push({ line: hi + n + 2, date: d, amount: Math.round(amt * 100) / 100, desc: cX >= 0 ? String(row[cX] || '') : '', ref: cR >= 0 ? String(row[cR] || '') : '' });
    });
    if (!out.length) throw new Error('لم أجد عمليات خصم (مدين) في الكشف.');
    return out;
  }
  async function bankMatch(file, branch) {
    window.XLSX || await loadScript(XLSXJS);
    var wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    var aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
    return bankCore(aoa, branch);
  }
  async function bankCore(aoa, branch) {
    var st = parseStatement(aoa), dates = st.map(function (x) { return x.date; }).sort(), from = dates[0], to = dates[dates.length - 1];
    var mv = (await call('bankMovements', S.token, addDays(from, -5), addDays(to, 5))).filter(function (m) { return m.kind !== 'إيداع وارد' && (!branch || m.branch === branch); });
    var used = {}, dd = function (a, b) { return Math.abs((new Date(a) - new Date(b)) / 864e5); };
    st.forEach(function (s) {
      var best = null, score = 1e9;
      mv.forEach(function (m) {
        if (used[m.id] || Math.abs(m.amount - s.amount) > 0.01) return;
        var g = dd(m.date, s.date); if (g > 3) return;
        var refHit = m.ref && (s.desc.indexOf(m.ref) >= 0 || s.ref.indexOf(m.ref) >= 0 || (s.ref && m.ref.indexOf(s.ref) >= 0)) ? -10 : 0;
        if (g + refHit < score) { score = g + refHit; best = m; }
      });
      if (best) { used[best.id] = 1; s.m = best; }
    });
    var inRange = function (m) { return m.date >= from && m.date <= to; };
    return { from: from, to: to, lines: st, ok: st.filter(function (s) { return s.m; }), miss: st.filter(function (s) { return !s.m; }), extra: mv.filter(function (m) { return !used[m.id] && inRange(m); }) };
  }
  function bankModal() {
    var brs = []; try { brs = (S.settings.branches || []).filter(function (b) { return b.active !== false; }); } catch (e) {}
    openModal('<div class="sh-head"><div><h3>مطابقة كشف البنك</h3><div class="m">ارفع كشف الحساب (Excel أو CSV) والنظام يطابق كل خصم بحوالته المسجّلة</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="sh-body"><label class="lbl">حساب الكشف</label><select class="field" id="bkBr"><option value="">كل الحسابات</option>' + brs.map(function (b) { return '<option value="' + e2(b.name) + '">' + e2(b.name) + (b.accountNo ? ' · ' + e2(b.accountNo) : '') + '</option>'; }).join('') + '</select>' +
      '<label class="lbl" style="margin-top:10px">ملف الكشف</label><input class="field" id="bkF" type="file" accept=".xlsx,.xls,.csv">' +
      '<div class="hint" style="margin-top:8px">المطابقة بالمبلغ نفسه وتاريخ قريب (±3 أيام)، ويُقدَّم ما يطابق مرجع البنك.</div><div id="bkOut"></div>' +
      '<div class="acts"><button class="btn primary" id="bkGo" type="button">مطابقة</button><button class="btn ghost" data-close type="button">إغلاق</button></div></div>');
    $('#bkGo').onclick = async function () {
      var f = $('#bkF').files[0], out = $('#bkOut'), btn = this; if (!f) return toast('اختر ملف الكشف', true);
      busy(btn, true, 'جارٍ المطابقة…');
      try {
        var r = await bankMatch(f, $('#bkBr').value), sum = function (l, k) { return l.reduce(function (a, x) { return a + (k ? x[k] : x.amount); }, 0); };
        var li = function (l, fn) { return l.slice(0, 60).map(fn).join('') + (l.length > 60 ? '<div class="hint">+' + (l.length - 60) + ' أخرى في ملف الإكسل</div>' : ''); };
        out.innerHTML = '<div class="pro-kpis"><div class="ok"><b class="num">' + r.ok.length + '</b><span>مطابقة</span></div><div class="bad"><b class="num">' + r.miss.length + '</b><span>في الكشف وغير مسجّلة · ' + m2(sum(r.miss)) + '</span></div><div class="warn"><b class="num">' + r.extra.length + '</b><span>مسجّلة وليست في الكشف · ' + m2(sum(r.extra)) + '</span></div></div>' +
          '<div class="hint">الفترة ' + r.from + ' ← ' + r.to + ' · ' + r.lines.length + ' عملية خصم</div>' +
          (r.miss.length ? '<h4 class="pro-h4">خصومات في الكشف بدون حوالة مسجّلة</h4><div class="pro-l">' + li(r.miss, function (s) { return '<div><span class="num">' + s.date + '</span><b class="num">' + m2(s.amount) + '</b><span>' + e2(s.desc || s.ref).slice(0, 70) + '</span></div>'; }) + '</div>' : '') +
          (r.extra.length ? '<h4 class="pro-h4">حوالات مسجّلة لم تظهر في الكشف</h4><div class="pro-l">' + li(r.extra, function (m) { return '<div><span class="num">' + m.date + '</span><b class="num">' + m2(m.amount) + '</b><span>' + e2(m.kind + ' — ' + m.name) + '</span></div>'; }) + '</div>' : '') +
          '<div class="acts" style="margin-top:10px"><button class="btn ghost" id="bkX" type="button">تنزيل النتيجة Excel</button></div>';
        $('#bkX').onclick = function () {
          downloadXlsx('مطابقة_كشف_البنك_' + r.from + '_' + r.to, [
            { name: 'مطابقة', header: ['سطر الكشف', 'التاريخ', 'المبلغ', 'البيان', 'رقم الحوالة', 'النوع', 'المستفيد', 'رقم الطلب', 'مرجع النظام'], rows: r.ok.map(function (s) { return [s.line, s.date, s.amount, s.desc, s.m.id, s.m.kind, s.m.name, s.m.requestId, s.m.ref]; }) },
            { name: 'غير مسجّلة بالنظام', header: ['سطر الكشف', 'التاريخ', 'المبلغ', 'البيان', 'المرجع'], rows: r.miss.map(function (s) { return [s.line, s.date, s.amount, s.desc, s.ref]; }) },
            { name: 'ليست في الكشف', header: ['رقم الحوالة', 'التاريخ', 'المبلغ', 'النوع', 'المستفيد', 'الفرع', 'رقم الطلب', 'المرجع'], rows: r.extra.map(function (m) { return [m.id, m.date, m.amount, m.kind, m.name, m.branch, m.requestId, m.ref]; }) }]);
        };
      } catch (e) { out.innerHTML = '<div class="err" style="margin-top:8px">' + e2(e.message) + '</div>'; } finally { busy(btn, false); }
    };
  }
  window.bankCoreTest = bankCore;

  /* ---------- بطاقات التقارير ---------- */
  function reportsCard() {
    var v = $('#view'); if (!v || $('#proRep')) return;
    var off = isOff(), pool = vendorPool();
    var html = '<div class="card pro-card" id="proRep"><h3 class="sec-t">تقارير سريعة</h3>' +
      '<div class="pro-row"><div class="pro-cell"><span class="lbl">الملخص اليومي</span><div class="pro-in"><input class="field num" id="prDay" type="date" value="' + d0() + '"><button class="btn primary" id="prDsP" type="button">PDF</button><button class="btn ghost" id="prDsX" type="button">Excel</button></div></div>' +
      '<div class="pro-cell"><span class="lbl">كشف حساب مورد</span><div class="pro-in"><input class="field" id="prVen" list="prVenL" placeholder="اسم المورد"><datalist id="prVenL">' + pool.map(function (x) { return '<option value="' + e2(x.name) + '">'; }).join('') + '</datalist></div>' +
      '<div class="pro-in"><input class="field num" id="prVf" type="date" title="من"><input class="field num" id="prVt" type="date" title="إلى"><button class="btn primary" id="prVP" type="button">PDF</button><button class="btn ghost" id="prVX" type="button">Excel</button></div></div></div>' +
      (off ? '<div class="pro-row"><div class="pro-cell"><span class="lbl">قيود محاسبية لأونكس (Excel)</span><div class="pro-in"><input class="field num" id="prJf" type="date" value="' + monStart() + '"><input class="field num" id="prJt" type="date" value="' + d0() + '"><button class="btn primary" id="prJ" type="button">تصدير القيود</button></div></div>' +
        '<div class="pro-cell"><span class="lbl">مطابقة كشف البنك</span><div class="pro-in"><button class="btn primary" id="prBk" type="button">رفع كشف البنك ومطابقته</button></div></div></div>' : '') +
      '<div class="pro-cell"><span class="lbl">ملخص وتحليل للإدارة</span><div class="pro-in"><button class="btn primary" id="prBrD" type="button">ملخص اليوم</button><button class="btn ghost" id="prBrW" type="button">ملخص الأسبوع</button><span>نص مكتوب جاهز للإرسال أو التنزيل PDF</span></div></div>' +
      '<div class="pro-cell"><div class="pro-in" style="justify-content:space-between"><span class="lbl" style="margin:0">مدة التحويل حسب الفرع والمورد</span><select class="field" id="prDurN" style="max-width:150px"><option value="30">آخر 30 يوم</option><option value="90" selected>آخر 90 يوم</option><option value="180">آخر 180 يوم</option></select></div><div id="prDur"></div></div></div>';
    v.insertAdjacentHTML('afterbegin', html);
    $('#prDsP').onclick = function () { daySum('pdf', this); };
    $('#prDsX').onclick = function () { daySum('x', this); };
    $('#prVP').onclick = function () { vStatement('pdf', this); };
    $('#prVX').onclick = function () { vStatement('x', this); };
    if (off) { $('#prJ').onclick = function () { journal(this); }; $('#prBk').onclick = bankModal; }
    $('#prBrD').onclick = function () { brief('day', this); }; $('#prBrW').onclick = function () { brief('week', this); };
    $('#prDurN').onchange = loadDur;
    loadDur();
  }

  /* ---------- بطاقة الضوابط والحماية (مدير النظام) ---------- */
  function sw(id, on) { return '<label class="pro-sw"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '><span></span></label>'; }
  async function controlsCard() {
    var v = $('#view'); if (!v || R() !== 'admin' || $('#proCtl')) return;
    v.insertAdjacentHTML('afterbegin', '<div class="card pro-card" id="proCtl"><h3 class="sec-t">الضوابط والحماية</h3><div class="hint">جارٍ التحميل…</div></div>');
    var info;
    try { info = await call('proInfo', S.token); } catch (e) { $('#proCtl').innerHTML = '<div class="err">' + e2(e.message) + '</div>'; return; }
    var p = info.pro, a = info.approval;
    var row = function (title, desc, ctl, extra) { return '<div class="pro-opt"><div class="pro-ot"><b>' + title + '</b><span>' + desc + '</span>' + (extra || '') + '</div>' + ctl + '</div>'; };
    $('#proCtl').innerHTML = '<div class="head-row"><div><h3 class="sec-t">الضوابط والحماية</h3><p class="sec-s" style="margin:0">كل ضابط يعمل فقط إذا فعّلته</p></div><button class="btn ghost" id="pcWiz" type="button">تجهيز سريع للفروع والمستخدمين</button></div>' +
      row('حماية تغيير حساب المورد', 'إذا طُلب تحويل لمورد على آيبان لم يُحوَّل له من قبل، يحتاج اعتماد المدير المالي أو مدير النظام قبل التنفيذ.', sw('pcIb', p.ibanGuard)) +
      row('حد مبلغ يحتاج اعتماد المدير المالي', 'الطلبات من هذا المبلغ فأكثر تنتظر الاعتماد قبل أن يحوّلها المسؤول.', sw('pcAp', a.on), '<div class="pro-in"><input class="field num" id="pcApM" type="number" min="0" step="1000" value="' + (a.min || 0) + '"><span>ر.س فأكثر</span><label class="pro-chk"><input type="checkbox" id="pcApN"' + (a.newAcct ? ' checked' : '') + '> ويشمل المورد الجديد</label></div>') +
      row('الفاتورة إلزامية', 'الطلب من هذا المبلغ فأكثر بدون صورة فاتورة يُعاد للفرع تلقائياً لإرفاقها.', sw('pcIv', p.invReq.on), '<div class="pro-in"><input class="field num" id="pcIvM" type="number" min="0" step="1000" value="' + p.invReq.min + '"><span>ر.س فأكثر</span></div>') +
      row('إقفال الشهر', 'بعد الإقفال لا يمكن تسجيل أو تعديل تحويلات بتاريخ هذا الشهر أو ما قبله.', '', '<div class="pro-in"><input class="field num" id="pcCm" type="month" value="' + e2(p.closeMonth) + '" max="' + d0().slice(0, 7) + '"><span>' + (p.closeMonth ? 'مقفل حتى نهاية ' + e2(p.closeMonth) : 'لا يوجد شهر مقفل') + '</span>' + (p.closeMonth ? '<button class="btn ghost sm" id="pcCmX" type="button">إعادة فتح</button>' : '') + '</div>') +
      row('تذكير تأكيد الاستلام', (S.settings && S.settings.requireConfirm === false ? 'لا يعمل الآن: «تأكيد محاسب الفرع لاستلام الإيصال» موقوف في الإعدادات العامة، والطلب يُغلق عند التحويل.' : 'يذكّر الفرع إذا لم يؤكد استلام الإيصال، ثم يُبلَّغ مدير الفرع والمسؤول عند التأخر أكثر.'), sw('pcRm', p.remind.on), '<div class="pro-in"><span>تذكير بعد</span><input class="field num" id="pcRmD" type="number" min="1" max="30" value="' + p.remind.days + '"><span>يوم · تصعيد بعد</span><input class="field num" id="pcRmE" type="number" min="2" max="60" value="' + p.remind.esc + '"><span>يوم</span></div>') +
      row('القفل التلقائي', 'يخرج المستخدم تلقائياً إذا ترك النظام مفتوحاً بدون استخدام.', sw('pcId', p.idle.on), '<div class="pro-in"><span>بعد</span><input class="field num" id="pcIdM" type="number" min="3" max="240" value="' + p.idle.min + '"><span>دقيقة</span></div>') +
      row('اعتماد مباشر للإيصالات بدون طلب', 'الإيصال المسحوب من مجلدات الكمبيوتر وليس له طلب مرفوع يُسجَّل مباشرة في حوالات فرعه. عند إيقافه ينتظر تعميد مسؤول التحويلات في «مطابقة الإيصالات».', sw('pcRd', !!p.rcDirect), '') +
      row('شريط «خصومات لم تُنزَّل» أعلى الطلبات', 'عند إيقافه يبقى تذكير الخصومات متاحاً من زر «٪» في شريط الطلبات.', sw('pcBd', !!(p.bars && p.bars.disc)), '') +
      row('شريط «فحص المخاطر» أعلى الطلبات', 'طلبات تحتاج مراجعة قبل التحويل.', sw('pcBr', !!(p.bars && p.bars.risk)), '') +
      row('شريط «تذكيرات من الفروع» أعلى الطلبات', 'طلبات ذكّرت بها الفروع. التذكير نفسه يبقى ظاهراً على الطلب.', sw('pcBm', !!(p.bars && p.bars.rem)), '') +
      row('اعتماد الأجهزة الجديدة', 'إذا دخل مستخدم من جهاز لأول مرة يحتاج موافقتك. أول جهاز لكل مستخدم يُعتمد تلقائياً، ومدير النظام مستثنى.', sw('pcDv', p.devAppr), '<div id="pcDvL"></div>') +
      '<details class="pro-det"><summary>إعداد قيود أونكس</summary><div class="pro-grid"><label><span class="lbl">رقم حساب البنك في الدليل</span><input class="field num" id="pcOb" value="' + e2(p.onyx.bank) + '" placeholder="يُستخدم رقم حساب الفرع إن تُرك فارغاً"></label><label><span class="lbl">اسم حساب البنك</span><input class="field" id="pcObn" value="' + e2(p.onyx.bankName) + '"></label><label><span class="lbl">بادئة حساب المورد</span><input class="field num" id="pcOv" value="' + e2(p.onyx.vendorPrefix) + '" placeholder="مثال: 2101"></label><label><span class="lbl">حساب مصروف الفواتير</span><input class="field num" id="pcOx" value="' + e2(p.onyx.billAcct) + '"></label></div></details>' +
      '<div class="err" id="pcE" hidden></div><div class="acts"><button class="btn primary" id="pcS" type="button">حفظ الضوابط</button></div>';
    $('#proCtl').classList.remove('set-sec'); try { setWrap(); } catch (e) {}
    var val = function (id) { return ($('#' + id) || {}).value; }, chk = function (id) { return !!($('#' + id) || {}).checked; };
    var save = async function (extra) {
      var b = $('#pcS'), er = $('#pcE'); er.hidden = true; busy(b, true);
      try {
        var r = await call('proSet', S.token, Object.assign({ ibanGuard: chk('pcIb'), approval: { on: chk('pcAp'), min: Number(val('pcApM')) || 0, newAcct: chk('pcApN') }, invReq: { on: chk('pcIv'), min: Number(val('pcIvM')) || 0 }, closeMonth: val('pcCm') || '', remind: { on: chk('pcRm'), days: Number(val('pcRmD')), esc: Number(val('pcRmE')) }, idle: { on: chk('pcId'), min: Number(val('pcIdM')) }, devAppr: chk('pcDv'), rcDirect: chk('pcRd'), bars: { disc: chk('pcBd'), risk: chk('pcBr'), rem: chk('pcBm') }, onyx: { bank: val('pcOb'), bankName: val('pcObn'), vendorPrefix: val('pcOv'), billAcct: val('pcOx') } }, extra || {}));
        S.settings.pro = r.pro; S.settings.approval = r.approval; toast('حُفظت الضوابط ✓');
        $('#proCtl').remove(); controlsCard();
      } catch (e) { er.textContent = e.message; er.hidden = false; busy(b, false); }
    };
    $('#pcS').onclick = function () { save(); };
    if ($('#pcCmX')) $('#pcCmX').onclick = function () { $('#pcCm').value = ''; save({ closeMonth: '' }); };
    $('#pcWiz').onclick = wizard;
    devBox();
  }
  async function devBox() {
    var box = $('#pcDvL'); if (!box) return;
    try {
      var d = await call('devList', S.token);
      box.innerHTML = (d.pending.length ? '<div class="pro-dev">' + d.pending.map(function (x) { return '<div><span><b>' + e2(x.name || x.u) + '</b> · ' + e2(x.n) + ' · <span class="num">' + e2(x.at) + '</span></span><span><button class="btn primary sm" data-dok="1" data-u="' + e2(x.u) + '" data-i="' + e2(x.id) + '" type="button">موافقة</button><button class="btn ghost sm" data-dok="0" data-u="' + e2(x.u) + '" data-i="' + e2(x.id) + '" type="button">رفض</button></span></div>'; }).join('') + '</div>' : '') +
        (d.users.length ? '<div class="hint">' + d.users.length + ' مستخدم لديهم أجهزة معتمدة · <a href="#" id="pcDvU">عرض</a></div>' : '');
      box.querySelectorAll('[data-dok]').forEach(function (b) { b.onclick = async function () { busy(b, true, '…'); try { await call('devDecide', S.token, b.dataset.u, b.dataset.i, b.dataset.dok === '1'); toast(b.dataset.dok === '1' ? 'اعتُمد الجهاز ✓' : 'رُفض الجهاز'); devBox(); } catch (e) { toast(e.message, true); busy(b, false); } }; });
      var lk = $('#pcDvU'); if (lk) lk.onclick = function (ev) {
        ev.preventDefault();
        openModal('<div class="sh-head"><div><h3>الأجهزة المعتمدة</h3></div><button class="x" data-close type="button">×</button></div><div class="sh-body"><div class="pro-dev">' + d.users.map(function (u) { return u.devices.map(function (x) { return '<div><span><b>' + e2(u.name) + '</b> · ' + e2(x.n) + ' · <span class="num">' + e2(x.at) + '</span></span><button class="btn ghost sm" data-rm="1" data-u="' + e2(u.u) + '" data-i="' + e2(x.id) + '" type="button">إزالة</button></div>'; }).join(''); }).join('') + '</div><div class="acts"><button class="btn ghost" data-close type="button">إغلاق</button></div></div>', true);
        document.querySelectorAll('#sheet [data-rm]').forEach(function (b) { b.onclick = async function () { try { await call('devRemove', S.token, b.dataset.u, b.dataset.i); b.closest('div').remove(); toast('أُزيل الجهاز'); } catch (e) { toast(e.message, true); } }; });
      };
    } catch (e) { box.innerHTML = ''; }
  }

  /* ---------- تجهيز سريع ---------- */
  var ROLE_AR = { 'مدير النظام': 'admin', 'المدير المالي': 'cfo', 'مدير الحسابات': 'accmgr', 'المحاسب المركزي': 'central', 'مسؤول التحويلات': 'officer', 'محاسب فرع': 'branch', 'مشرف حلويات': 'brsup', 'مراجع': 'viewer', 'مشرف فروع': 'supervisor', 'مدير فرع': 'brmgr' };
  function cells(line) { return (line.indexOf('\t') >= 0 ? line.split('\t') : line.split(/[,،;|]/)).map(function (x) { return x.trim(); }); }
  function genPw() { var a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz', s = ''; for (var i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)]; return s + (10 + Math.floor(Math.random() * 89)); }
  function wizard() {
    openModal('<div class="sh-head"><div><h3>تجهيز سريع</h3><div class="m">انسخ الصفوف من الإكسل والصقها هنا — كل صف في سطر</div></div><button class="x" data-close type="button">×</button></div><div class="sh-body">' +
      '<label class="lbl">الفروع: اسم الفرع | النوع (فرع/مستودع/مركز) | الآيبان | رقم الحساب</label><textarea class="field" id="wzB" rows="4" placeholder="أمازون الدمام	فرع	SA..	123456789000"></textarea>' +
      '<label class="lbl" style="margin-top:10px">المستخدمون: اسم الدخول | الاسم | الصلاحية | الفرع | كلمة المرور (اختياري)</label><textarea class="field" id="wzU" rows="5" placeholder="dammam1	محمد أحمد	محاسب فرع	أمازون الدمام"></textarea>' +
      '<div class="hint">الصلاحيات: ' + Object.keys(ROLE_AR).join('، ') + '. لأكثر من فرع افصل بينها بـ «/». إذا تُركت كلمة المرور فارغة يُنشئ النظام واحدة وتظهر لك بعد الحفظ.</div><div id="wzO"></div>' +
      '<div class="acts"><button class="btn primary" id="wzGo" type="button">إضافة</button><button class="btn ghost" data-close type="button">إغلاق</button></div></div>');
    $('#wzGo').onclick = async function () {
      var btn = this, out = $('#wzO'), errs = [], done = [], pw = [];
      var bl = $('#wzB').value.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean).map(cells);
      var ul = $('#wzU').value.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean).map(cells);
      if (!bl.length && !ul.length) return toast('الصق الفروع أو المستخدمين أولاً', true);
      busy(btn, true, 'جارٍ الإضافة…');
      try {
        if (bl.length) {
          var cur = (S.settings.branches || []).map(function (b) { return Object.assign({ oldName: b.name }, b); }), names = {};
          cur.forEach(function (b) { names[b.name] = 1; });
          bl.forEach(function (c) { if (!c[0] || names[c[0]]) return; names[c[0]] = 1; cur.push({ name: c[0], type: ['فرع', 'مستودع', 'مركز'].indexOf(c[1]) >= 0 ? c[1] : 'فرع', iban: (c[2] || '').replace(/\s/g, '').toUpperCase(), accountNo: (c[3] || '').replace(/\D/g, ''), active: true }); });
          try { await call('saveBranches', S.token, cur); done.push((cur.length - (S.settings.branches || []).length) + ' فرع'); } catch (e) { errs.push('الفروع: ' + e.message); }
          try { await loadData(true); } catch (e) {}
        }
        for (var i = 0; i < ul.length; i++) {
          var c = ul[i], rl = ROLE_AR[c[2]] || (Object.values(ROLE_AR).indexOf(c[2]) >= 0 ? c[2] : ''), p = c[4] || genPw();
          if (!c[0] || !rl) { errs.push('سطر ' + (i + 1) + ': ' + (!c[0] ? 'اسم الدخول ناقص' : 'الصلاحية غير معروفة «' + (c[2] || '') + '»')); continue; }
          try {
            await call('saveUser', S.token, { isNew: true, username: c[0].toLowerCase(), fullName: c[1] || c[0], role: rl, branches: (c[3] || '').split('/').map(function (x) { return x.trim(); }).filter(Boolean), password: p, active: true });
            if (!c[4]) pw.push([c[0].toLowerCase(), c[1] || '', p]);
            done.push(c[0]);
          } catch (e) { errs.push('سطر ' + (i + 1) + ' (' + c[0] + '): ' + e.message); }
        }
        out.innerHTML = '<div class="note info" style="margin-top:10px">أُضيف: ' + (done.length ? e2(done.join('، ')) : 'لا شيء') + '</div>' +
          (pw.length ? '<div class="pro-dev">' + pw.map(function (x) { return '<div><span><b>' + e2(x[0]) + '</b> ' + e2(x[1]) + '</span><span class="mono">' + e2(x[2]) + '</span></div>'; }).join('') + '</div><div class="hint">أرسل كلمة المرور لكل موظف برسالة خاصة، ويغيّرها من «حسابي».</div>' : '') +
          (errs.length ? '<div class="err" style="margin-top:8px">' + errs.map(e2).join('<br>') + '</div>' : '');
      } finally { busy(btn, false); }
    };
  }


  /* ---------- الإعدادات: أقسام مطوية + المستخدمون ضمنها ---------- */
  var SET_OPEN = {}, SET_META = [
    ['users', /^$/, 'المستخدمون والصلاحيات', 'إضافة المستخدمين وتحديد صلاحياتهم وفروعهم', 'users'],
    ['branches', /^الفروع/, 'الفروع', 'إضافة الفروع وحساباتها البنكية وصورها', 'building'],
    ['ents', /^الكيانات/, 'الشركات والكيانات', 'شركة ثانية بحسابات ومستخدمين مستقلين، ومسؤول تحويلات مشترك', 'building'],
    ['bankic', /^أيقونات البنوك/, 'أيقونات البنوك', 'شعار الراجحي والبنوك المحلية على بطاقات الحوالات', 'building'],
    ['controls', /^الضوابط/, 'الضوابط والحماية', 'حد الاعتماد، إقفال الشهر، الفاتورة الإلزامية، الأجهزة، القفل التلقائي', 'key'],
    ['general', /^الإعدادات العامة/, 'الإعدادات العامة', 'اسم الشركة، مدد التحويل، المجموعات، واتساب', 'sliders'],
    ['plan', /^التنبيهات والمخطط/, 'التنبيهات والمخطط المالي', '', 'calendar'],
    ['digest', /^الملخص اليومي/, 'الملخص اليومي للمتأخرات', '', 'clock'],
    ['drive', /Google Drive/, 'حفظ الإيصالات وقراءتها', 'الربط مع Google Drive', 'file'],
    ['ai', /^المساعد الذكي/, 'المساعد الذكي', '', 'gem'],
    ['push', /^الإشعارات خارج/, 'الإشعارات خارج التطبيق', '', 'send'],
    ['archive', /^أرشيف/, 'أرشيف السجلات القديمة', '', 'warehouse'],
    ['update', /^تحديث النظام/, 'تحديث النظام', '', 'upload'],
    ['devices', /^الأجهزة والاستهلاك/, 'الأجهزة والاستهلاك', 'نسخة كل جهاز وآخر ظهور، واستهلاك اليوم', 'users'],
    ['errors', /^سجل الأعطال/, 'سجل الأعطال', 'أخطاء المستخدمين تصلك هنا', 'file'],
    ['license', /^الترخيص/, 'الترخيص', '', 'crown']
  ];
  function setWrap() {
    var v = $('#view'); if (!v) return;
    var on = false; try { on = S.view === 'settings'; } catch (e) {}
    v.classList.toggle('set-mode', on);
    if (!on) return;
    if (!v.querySelector('.set-sec[data-k="users"]') && R() === 'admin') {
      var u = document.createElement('div'); u.className = 'card set-sec set-nav'; u.dataset.k = 'users'; u.style.order = 0;
      u.innerHTML = '<button class="set-h" type="button"><span class="set-ic">' + ico('users') + '</span><span class="set-tt"><b>' + SET_META[0][2] + '</b><span>' + SET_META[0][3] + '</span></span><span class="set-ch">‹</span></button>';
      v.insertBefore(u, v.firstChild);
      u.firstChild.onclick = function () { go('users'); };
    }
    Array.prototype.forEach.call(v.children, function (c) {
      if (!c.classList || !c.classList.contains('card') || c.classList.contains('set-sec')) return;
      var h = c.querySelector('h2,h3'), t = h ? h.textContent.trim() : '', idx = -1;
      for (var i = 1; i < SET_META.length; i++) if (SET_META[i][1].test(t)) { idx = i; break; }
      var m = idx >= 0 ? SET_META[idx] : ['x' + t, null, t || 'إعدادات أخرى', '', 'sliders'];
      c.classList.add('set-sec'); c.dataset.k = m[0]; c.style.order = idx >= 0 ? idx : 50;
      if (h) { var hr = h.closest('.head-row'); if (hr && hr.parentNode === c) { h.classList.add('set-orig'); var sb = hr.querySelector('.sec-s'); sb && sb.classList.add('set-orig'); } else { h.classList.add('set-orig'); } }
      var b = document.createElement('button'); b.type = 'button'; b.className = 'set-h';
      b.innerHTML = '<span class="set-ic">' + ico(m[4]) + '</span><span class="set-tt"><b>' + e2(m[2]) + '</b>' + (m[3] ? '<span>' + e2(m[3]) + '</span>' : '') + '</span><span class="set-ch">⌄</span>';
      c.insertBefore(b, c.firstChild);
      if (SET_OPEN[m[0]]) c.classList.add('open');
      b.onclick = function () { var o = c.classList.toggle('open'); SET_OPEN[m[0]] = o; if (o) setTimeout(function () { try { c.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} }, 60); };
    });
  }
  function usersBack() {
    var v = $('#view'); if (!v || $('#setBack')) return;
    v.insertAdjacentHTML('afterbegin', '<button class="btn ghost" id="setBack" type="button" style="margin-bottom:12px">› رجوع للإعدادات</button>');
    $('#setBack').onclick = function () { go('settings'); };
  }

  /* ---------- ملف نصي PDF (ملخص الإدارة) ---------- */
  var HEADS = ['الخلاصة', 'أين التأخير', 'أبرز الموردين', 'أكبر الموردين تحويلاً', 'المخاطر', 'السيولة', 'التوصيات'];
  async function textPdf(title, text, name) {
    var W = 1240, H = 1754, M = 90, font = getComputedStyle(document.body).fontFamily || 'sans-serif', pages = [], cv, c, y;
    var page = function () {
      cv = document.createElement('canvas'); cv.width = W; cv.height = H; c = cv.getContext('2d'); pages.push(cv);
      c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.direction = 'rtl'; c.textAlign = 'right'; c.textBaseline = 'middle';
      c.fillStyle = '#0B1F3A'; c.fillRect(0, 0, W, 14); y = M;
    };
    page();
    c.fillStyle = '#0B1F3A'; c.font = '800 38px ' + font; c.fillText(title, W - M, y + 20); y += 62;
    c.fillStyle = '#5b6470'; c.font = '500 22px ' + font; var co = ''; try { co = S.settings.companyName || ''; } catch (e) {} c.fillText(co, W - M, y + 8); y += 50;
    c.strokeStyle = '#C9A24C'; c.lineWidth = 3; c.beginPath(); c.moveTo(M, y); c.lineTo(W - M, y); c.stroke(); y += 34;
    String(text || '').replace(/[*#`]/g, '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim(); if (!line) { y += 14; return; }
      var head = HEADS.indexOf(line.replace(/[:：]$/, '')) >= 0, bullet = /^[-•]\s*/.test(line);
      if (bullet) line = line.replace(/^[-•]\s*/, '');
      c.font = (head ? '800 28px ' : '500 24px ') + font;
      var maxW = W - 2 * M - (bullet ? 34 : 0), words = line.split(/\s+/), cur = '', rows = [];
      words.forEach(function (w) { var t = cur ? cur + ' ' + w : w; if (c.measureText(t).width > maxW && cur) { rows.push(cur); cur = w; } else cur = t; });
      cur && rows.push(cur);
      if (head) y += 18;
      rows.forEach(function (r, k) {
        if (y > H - M - 70) { page(); c.font = (head ? '800 28px ' : '500 24px ') + font; }
        if (head) { c.fillStyle = '#0A7D5A'; c.fillRect(W - M + 14, y - 16, 6, 32); c.fillStyle = '#0B1F3A'; }
        else c.fillStyle = '#14181d';
        if (bullet && k === 0) { c.beginPath(); c.arc(W - M - 10, y, 5, 0, 7); c.fillStyle = '#0A7D5A'; c.fill(); c.fillStyle = '#14181d'; }
        c.fillText(r, W - M - (bullet ? 34 : 0), y); y += head ? 46 : 40;
      });
    });
    var shots = [];
    for (var i = 0; i < pages.length; i++) {
      var g = pages[i].getContext('2d'); g.direction = 'rtl'; g.textBaseline = 'middle'; g.fillStyle = '#5b6470'; g.font = '500 18px ' + font;
      g.textAlign = 'right'; g.fillText('إعداد: أصيل أمين', W - M, H - 50); g.textAlign = 'left'; g.fillText('صفحة ' + (i + 1) + ' من ' + pages.length, M, H - 50);
      var b = await new Promise(function (r) { pages[i].toBlob(r, 'image/jpeg', 0.92); });
      shots.push({ w: W, h: H, data: new Uint8Array(await b.arrayBuffer()) });
    }
    var blob = pdfBuild(shots, 595.28, 841.89), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name + '.pdf'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 8000);
  }

  /* ---------- ملخص الإدارة ---------- */
  async function brief(period, btn) {
    busy(btn, true, 'جارٍ إعداد الملخص…');
    try {
      var r = await call('aiBrief', S.token, period);
      openModal('<div class="sh-head"><div><h3>' + e2(r.title) + '</h3><div class="m">' + (r.ai ? 'تحليل مكتوب من بيانات النظام' : 'ملخص من بيانات النظام') + '</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>' +
        '<div class="sh-body"><div class="pro-brief">' + String(r.text).split(/\r?\n/).map(function (l) { var t = l.trim(); if (!t) return ''; return HEADS.indexOf(t.replace(/[:：]$/, '')) >= 0 ? '<h4>' + e2(t) + '</h4>' : /^[-•]/.test(t) ? '<p class="li">' + e2(t.replace(/^[-•]\s*/, '')) + '</p>' : '<p>' + e2(t) + '</p>'; }).join('') + '</div>' +
        '<div class="acts"><button class="btn primary" id="brP" type="button">تنزيل PDF</button><button class="btn ghost" id="brC" type="button">نسخ النص</button><button class="btn ghost" data-close type="button">إغلاق</button></div></div>');
      $('#brP').onclick = function () { textPdf(r.title, r.text, r.title.replace(/[^؀-ۿ0-9A-Za-z]+/g, '_')).then(function () { toast('نُزّل ملف PDF ✓'); }); };
      $('#brC').onclick = function () { var b = this; (navigator.clipboard ? navigator.clipboard.writeText(r.title + '\n\n' + r.text) : Promise.reject()).then(function () { b.textContent = 'تم النسخ ✓'; }, function () { toast('تعذّر النسخ', true); }); };
    } catch (e) { toast(e.message, true); } finally { busy(btn, false); }
  }

  /* ---------- ملفات يطلبها المستخدم من المساعد ---------- */
  window.aiFileGet = async function (a) {
    var pdf = a.format === 'pdf', x = a.args || {};
    if (a.report === 'brief') { var b = await call('aiBrief', S.token, x.period === 'week' ? 'week' : 'day'); return textPdf(b.title, b.text, b.title.replace(/[^؀-ۿ0-9A-Za-z]+/g, '_')); }
    if (a.report === 'day') {
      var d = await call('daySummary', S.token, /^\d{4}-\d{2}-\d{2}$/.test(x.date || '') ? x.date : d0());
      if (!d.rows.length) throw new Error('لا توجد حركة في هذا اليوم.');
      var dr = d.rows.map(dsRow);
      return pdf ? tablePdf('الملخص اليومي — ' + (d.company || ''), 'تاريخ ' + d.date, DS_H, dr, 'الملخص_اليومي_' + d.date, { w: [2.2, 1, 1.4, 1, 1.4, 1, 1.4, 1, 1.2, 1, 1.4], total: dsRow(d.total), int: [1, 3, 5, 7, 8, 9] }) : downloadXlsx('الملخص_اليومي_' + d.date, [{ name: 'الملخص', header: DS_H, rows: dr.concat([dsRow(d.total)]) }]);
    }
    if (a.report === 'vendor') {
      var v = await call('vendorStatement', S.token, a.key, x.from || '', x.to || '');
      if (!v.rows.length) throw new Error('لا توجد حركات لهذا المورد في الفترة.');
      var VH = ['التاريخ', 'رقم الطلب', 'الفرع', 'الفاتورة', 'السبب', 'المبلغ', 'الحالة', 'تاريخ التحويل', 'المحوّل', 'مرجع البنك'];
      var vr = v.rows.map(function (q) { return [q.date, q.id, q.branch, q.invoiceRef || '—', q.reason, q.amount, q.status, q.transferDate || '—', q.paid, q.bankRef || '—']; }), vt = ['الإجمالي', '', '', '', '', v.requested, '', '', v.paid, 'المتبقي ' + m2(v.open)], nm = 'كشف_حساب_' + v.vendor.name.replace(/\s+/g, '_');
      return pdf ? tablePdf('كشف حساب مورد — ' + v.vendor.name, v.rows.length + ' عملية', VH, vr, nm, { w: [1.1, 1.2, 1.4, 1.2, 1, 1.3, 1.2, 1.1, 1.3, 1.2], total: vt }) : downloadXlsx(nm, [{ name: 'كشف الحساب', header: VH, rows: vr.concat([vt]) }]);
    }
    var f = await call('aiFile', S.token, { report: a.report, format: a.format, args: x });
    if (pdf && f.rows.length <= 600) return tablePdf(f.title, f.sub, f.header, f.rows, f.name + '_' + d0(), { w: f.w, total: f.total, int: f.int });
    return downloadXlsx(f.name, [{ name: f.title.slice(0, 28), header: f.header, rows: f.total ? f.rows.concat([f.total]) : f.rows }]);
  };

  /* ---------- فحص المخاطر قبل التحويل ---------- */
  var RK = { at: 0, data: null, busy: false, rev: '' };
  function riskCan() { return isOff(); }
  async function riskLoad(force) {
    if (!riskCan() || RK.busy) return RK.data;
    var rev = ''; try { rev = String(S.rev || '') + '|' + (S.data ? S.data.length : 0); } catch (e) {}
    if (!force && RK.data && RK.rev === rev && Date.now() - RK.at < 120000) return RK.data;
    RK.busy = true;
    try { RK.data = await call('riskScan', S.token); RK.at = Date.now(); RK.rev = rev; } catch (e) {} finally { RK.busy = false; }
    return RK.data;
  }
  function riskOf(id) { return RK.data && RK.data.rows.find(function (r) { return r.id === id; }); }
  async function riskBar() {
    var v = $('#view'); try { if (!v || S.view !== 'requests' || !riskCan()) return; /* الشريط مخفي من الإعدادات: لا داعي لفحص كل الطلبات في الخلفية */ if (!(S.settings && S.settings.pro && S.settings.pro.bars && S.settings.pro.bars.risk)) { var ob = $('#rkBar'); ob && ob.remove(); return; } } catch (e) { return; }
    var d = await riskLoad(); if (!d || !v || S.view !== 'requests') return;
    var old = $('#rkBar'); if (!d.rows.length) { old && old.remove(); return; }
    var html = '<span class="rk-dot"></span><span class="rk-t"><b>فحص المخاطر:</b> ' + (d.high ? '<b class="num">' + d.high + '</b> طلب عالي الخطورة' + (d.med ? ' و' : '') : '') + (d.med ? '<b class="num">' + d.med + '</b> يحتاج مراجعة' : '') + ' قبل التحويل</span><span class="rk-go">عرض ‹</span>';
    if (old) { if (old.dataset.k !== d.high + '-' + d.med) { old.innerHTML = html; old.dataset.k = d.high + '-' + d.med; old.className = 'rk-bar' + (d.high ? ' hi' : ''); } return; }
    var b = document.createElement('button'); b.type = 'button'; b.id = 'rkBar'; b.className = 'rk-bar' + (d.high ? ' hi' : ''); b.dataset.k = d.high + '-' + d.med; b.innerHTML = html;
    var anchor = v.querySelector('#stats'); anchor && anchor.parentNode === v ? v.insertBefore(b, anchor.nextSibling) : v.insertBefore(b, v.firstChild);
    b.onclick = riskModal;
  }
  function riskModal() {
    var d = RK.data; if (!d) return;
    openModal('<div class="sh-head"><div><h3>طلبات تحتاج مراجعة قبل التحويل</h3><div class="m">' + d.rows.length + ' طلب · يُحدَّث تلقائياً مع كل طلب جديد</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="sh-body"><div id="rkAi"></div><div class="rk-list">' + d.rows.map(function (r) { return '<button type="button" class="rk-it ' + r.level + '" data-id="' + e2(r.id) + '"><span class="rk-h"><b>' + e2(r.vendor) + '</b><span class="num">' + m2(r.amount) + ' ر.س</span></span><span class="rk-m"><span class="rk-lv">' + (r.level === 'high' ? 'خطورة عالية' : 'مراجعة') + '</span>' + e2(r.id) + ' · ' + e2(r.branch) + ' · ' + e2(r.status) + '</span>' + r.reasons.map(function (x) { return '<span class="rk-r">' + e2(x) + '</span>'; }).join('') + '</button>'; }).join('') + '</div>' +
      '<div class="acts">' + (d.ai ? '<button class="btn primary" id="rkAsk" type="button">رأي المساعد «تم»</button>' : '') + '<button class="btn ghost" id="rkX" type="button">تنزيل Excel</button><button class="btn ghost" data-close type="button">إغلاق</button></div></div>');
    document.querySelectorAll('#sheet .rk-it').forEach(function (b) { b.onclick = function () { openDetails(b.dataset.id); }; });
    $('#rkX').onclick = function () { window.aiFileGet({ report: 'risk', format: 'excel', args: {} }).catch(function (e) { toast(e.message, true); }); };
    if ($('#rkAsk')) $('#rkAsk').onclick = async function () {
      var b = this; busy(b, true, 'يحلّل…');
      try { var r = await call('aiRiskNote', S.token); $('#rkAi').innerHTML = '<div class="note info rk-note">' + e2(r.text).replace(/\n/g, '<br>') + '</div>'; b.remove(); } catch (e) { toast(e.message, true); busy(b, false); }
    };
  }
  function riskDetail(id) {
    var r = riskOf(id), body = document.querySelector('#sheet .sh-body') || document.querySelector('#sheet');
    if (!r || !body || body.querySelector('.rk-in')) return;
    var st = body.querySelector('.stamp') || body.firstElementChild;
    var el = document.createElement('div'); el.className = 'note ' + (r.level === 'high' ? 'bad' : 'warn') + ' rk-in';
    el.innerHTML = '<h4>' + (r.level === 'high' ? 'تنبيه: خطورة عالية — تحقّق قبل التحويل' : 'ملاحظات للمراجعة قبل التحويل') + '</h4>' + r.reasons.map(function (x) { return '<div>• ' + e2(x) + '</div>'; }).join('');
    st && st.parentNode ? st.parentNode.insertBefore(el, st) : body.insertBefore(el, body.firstChild);
  }

  /* ---------- قراءة الفواتير التي ليس عليها رمز QR ---------- */
  var INV = { on: null, lists: [], map: {}, n: 0 };
  function invHook() {
    var fc = window.fileCanvases, qr = window.qrFromCanvas, ri = window.readInvoices;
    if (typeof fc !== 'function' || typeof qr !== 'function' || typeof ri !== 'function') return;
    window.fileCanvases = async function () { var l = await fc.apply(this, arguments); try { INV.lists.push(l); INV.lists.length > 40 && INV.lists.shift(); } catch (e) {} return l; };
    window.qrFromCanvas = async function (cv) {
      var d = await qr.apply(this, arguments);
      if (d || !INV.on) return d;
      try {
        var l = INV.lists.filter(function (x) { return x.indexOf(cv) >= 0; })[0];
        if (l && l[l.length - 1] !== cv) return d;
        var src = l ? l[0] : cv, k = Math.min(1, 1800 / Math.max(src.width, src.height)), t = document.createElement('canvas');
        t.width = Math.round(src.width * k); t.height = Math.round(src.height * k); t.getContext('2d').drawImage(src, 0, 0, t.width, t.height);
        var txt = await call('ocrBatch', S.token, [{ mime: 'image/jpeg', data: t.toDataURL('image/jpeg', 0.85).split(',')[1] }], 'ar');
        var r = await call('aiInvoiceFromText', S.token, txt && txt[0] || '');
        if (!r) return null;
        var key = (r.vat || 'x') + '|' + (r.date || r.invoiceNo) + '|' + r.total.toFixed(2);
        INV.map[key] = r; INV.n++;
        return { seller: r.seller, vat: r.vat, time: r.date || '', total: r.total, tax: r.tax };
      } catch (e) { return null; }
    };
    window.readInvoices = async function () {
      INV.n = 0; INV.map = {}; INV.lists = [];
      try { INV.on = !!(await call('aiInfo', S.token)).on; } catch (e) { INV.on = false; }
      var r = await ri.apply(this, arguments);
      try {
        if (INV.n) {
          (S.grid || []).forEach(function (g) {
            if (!g.invKey) return; var p = g.invKey.split('|'), hit = null;
            Object.keys(INV.map).forEach(function (k) { var m = INV.map[k]; if ((m.vat || '') === p[0] && m.total.toFixed(2) === p[2]) hit = m; });
            if (hit && hit.invoiceNo && !g.inv) g.inv = hit.invoiceNo;
          });
          if (typeof saveDraft === 'function') saveDraft(); if (typeof drawGrid === 'function') drawGrid();
          setTimeout(function () { toast('قُرئت ' + INV.n + ' فاتورة بدون رمز QR بالمساعد — راجع المورد والمبلغ قبل الإرسال'); }, 3200);
        }
      } catch (e) {}
      return r;
    };
  }

  /* ---------- إرسال الإيصال للمورد: الرسالة أولاً ثم الإيصال (أندرويد وويندوز) ---------- */
  function copyAny(t) {
    var fb = function () { var a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) {} a.remove(); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(fb); } catch (e) {}
    fb(); return Promise.resolve();
  }
  function waSend(t) {
    var msg = waMsg(t), ph = waPhone(t.phone || ''), okPh = /^9665\d{8}$/.test(ph), link = 'https://wa.me/' + (okPh ? ph : '') + '?text=' + encodeURIComponent(msg), phone = false, done = { m: false, f: false };
    try { phone = IS_PHONE; } catch (e) {}
    copyAny(msg);
    openModal('<div class="sh-head"><div><h3>إرسال الإيصال للمورد</h3><div class="m">' + e2(t.vendorName || '') + ' · ' + m2(t.amount) + ' ر.س</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="sh-body"><div class="note info ws-msg">' + e2(msg) + '</div>' +
      '<div class="ws-steps"><button class="btn primary" id="wsM" type="button"><span class="ws-n">1</span>إرسال الرسالة في واتساب</button><button class="btn primary" id="wsF" type="button"><span class="ws-n">2</span>' + (phone ? 'إرسال الإيصال' : 'تنزيل الإيصال لإرفاقه') + '</button></div>' +
      '<div class="hint" id="wsH">' + (okPh ? 'تُفتح محادثة المورد والرسالة مكتوبة جاهزة — اضغط إرسال، ثم ارجع هنا للخطوة 2.' : 'لا يوجد جوال مسجّل للمورد: اختر المحادثة من واتساب والرسالة مكتوبة جاهزة.') + ' الرسالة منسوخة أيضاً للّصق.</div>' +
      '<div class="acts"><button class="btn ghost" id="wsC" type="button">نسخ الرسالة</button><button class="btn ghost" data-close type="button">إغلاق</button></div></div>', true);
    var mark = function () { if (done.k) return; done.k = true; Promise.resolve().then(function () { return t.mark(okPh ? ph : ''); }).then(function () { t.after && t.after(); }).catch(function () {}); };
    $('#wsM').onclick = function () { try { var w = window.open(link, '_blank'); if (w) try { w.opener = null; } catch (e) {} } catch (e) {} done.m = true; this.classList.add('ok'); };
    $('#wsC').onclick = function () { copyAny(msg).then(function () { toast('نُسخت الرسالة — الصقها في محادثة المورد'); }); };
    $('#wsF').onclick = async function () {
      var b = this; busy(b, true, 'جارٍ تجهيز الإيصال…');
      try {
        var f = await waFile(t);
        if (phone && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], text: msg }); } catch (e) { if (!e || e.name !== 'AbortError') saveFile(f); } }
        else { saveFile(f); var hh = $('#wsH'); if (hh) hh.textContent = 'نُزّل الإيصال على جهازك — اسحبه إلى محادثة المورد في واتساب أو أرفقه بزر المشبك.'; }
        busy(b, false); b.classList.add('ok'); done.f = true; mark();
      } catch (e) { busy(b, false); toast(e.message || 'تعذّر تجهيز الإيصال', true); }
    };
  }

  /* ---------- تذكيرات الفروع عند مسؤول التحويلات ---------- */
  var REM_ROLES = ['admin', 'officer', 'accmgr', 'cfo'];
  var BELL_I = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
  function remList() {
    try { var st = ST(); return (S.data || []).filter(function (t) { return Number(t.reminders) > 0 && (t.status === st.NEW || t.status === st.PROC); }).sort(function (a, b) { return ts(b.lastReminderAt) - ts(a.lastReminderAt); }); } catch (e) { return []; }
  }
  function since(v) {
    var t = 0; try { t = ts(v); } catch (e) {} if (!t) return '';
    var m = Math.max(0, (Date.now() - t) / 6e4);
    if (m < 1) return 'الآن';
    if (m < 60) { var k = Math.floor(m); return 'قبل ' + (k === 1 ? 'دقيقة' : k === 2 ? 'دقيقتين' : k + (k <= 10 ? ' دقائق' : ' دقيقة')); }
    var h = m / 60; if (h < 24) { var q = Math.floor(h); return 'قبل ' + (q === 1 ? 'ساعة' : q === 2 ? 'ساعتين' : q + (q <= 10 ? ' ساعات' : ' ساعة')); }
    var d = Math.floor(h / 24); return 'قبل ' + (d === 1 ? 'يوم' : d === 2 ? 'يومين' : d + (d <= 10 ? ' أيام' : ' يوماً'));
  }
  function remRows() {
    var v = $('#view'); if (!v) return;
    v.querySelectorAll('.row[data-id]').forEach(function (r) {
      var b = r.querySelector('.bell');
      if (!b) { r.classList.remove('rem'); return; }
      if (b.dataset.done) return;
      var t = (S.data || []).find(function (x) { return x.id === r.dataset.id; }); if (!t) return;
      r.classList.add('rem'); b.dataset.done = '1';
      b.innerHTML = BELL_I + '<span>تذكير الفرع ×' + Number(t.reminders) + (t.lastReminderAt ? ' · ' + e2(since(t.lastReminderAt)) : '') + '</span>';
    });
  }
  function remBar() {
    var v = $('#view'); try { if (!v || S.view !== 'requests' || REM_ROLES.indexOf(R()) < 0) return; } catch (e) { return; }
    var l = remList(), old = $('#remBar');
    if (!l.length) { old && old.remove(); return; }
    var amt = l.reduce(function (a, t) { return a + (Number(t.netAmount) || Number(t.amount) || 0); }, 0);
    var html = '<span class="rm-ic">' + BELL_I + '<b class="num">' + l.length + '</b></span><span class="rk-t"><b>تذكيرات من الفروع:</b> ' + l.length + ' طلب ينتظر التحويل بمبلغ <span class="num">' + m2(amt) + '</span> ر.س · آخرها ' + e2(since(l[0].lastReminderAt)) + ' من ' + e2(l[0].branch) + '</span><span class="rk-go">عرض ‹</span>';
    if (old) { if (old.dataset.k !== l.length + '|' + l[0].lastReminderAt) { old.innerHTML = html; old.dataset.k = l.length + '|' + l[0].lastReminderAt; } return; }
    var b = document.createElement('button'); b.type = 'button'; b.id = 'remBar'; b.className = 'rk-bar rm-bar'; b.dataset.k = l.length + '|' + l[0].lastReminderAt; b.innerHTML = html;
    var anchor = $('#rkBar') || v.querySelector('#stats');
    anchor && anchor.parentNode === v ? v.insertBefore(b, anchor.nextSibling) : v.insertBefore(b, v.firstChild);
    b.onclick = remModal;
  }
  function remModal() {
    var l = remList(); if (!l.length) return;
    openModal('<div class="sh-head"><div><h3>تذكيرات من الفروع</h3><div class="m">' + l.length + ' طلب لم يُحوَّل · الأحدث تذكيراً أولاً</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="sh-body"><div class="rk-list">' + l.map(function (t) {
        var late = false; try { late = isOverdue(t); } catch (e) {}
        return '<button type="button" class="rk-it rm-it' + (Number(t.reminders) > 1 || late ? ' high' : '') + '" data-id="' + e2(t.id) + '"><span class="rk-h"><b>' + e2(t.vendorName) + '</b><span class="num">' + m2(Number(t.netAmount) || Number(t.amount) || 0) + ' ر.س</span></span>' +
          '<span class="rk-m"><span class="rk-lv">' + BELL_I + ' تذكير ×' + Number(t.reminders) + '</span>' + e2(t.id) + ' · ' + e2(t.branch) + ' · ' + e2(t.status) + '</span>' +
          '<span class="rk-r">آخر تذكير ' + e2(since(t.lastReminderAt)) + ' · الطلب مرفوع ' + e2(since(t.createdAt)) + (late ? ' · <b style="color:#D8314B">تجاوز مدة التحويل</b>' : '') + '</span></button>';
      }).join('') + '</div><div class="acts"><button class="btn ghost" data-close type="button">إغلاق</button></div></div>', true);
    document.querySelectorAll('#sheet .rm-it').forEach(function (b) { b.onclick = function () { openDetails(b.dataset.id); }; });
  }
  function remDetail(id) {
    var t = (S.data || []).find(function (x) { return x.id === id; }), body = document.querySelector('#sheet .sh-body') || document.querySelector('#sheet');
    try { if (!t || !body || body.querySelector('.rm-in') || !(Number(t.reminders) > 0) || [ST().NEW, ST().PROC].indexOf(t.status) < 0 || REM_ROLES.indexOf(R()) < 0) return; } catch (e) { return; }
    var el = document.createElement('div'); el.className = 'note warn rm-in';
    el.innerHTML = '<h4>' + BELL_I + ' الفرع ذكّرك بهذا الطلب ' + (Number(t.reminders) > 1 ? Number(t.reminders) + ' مرات' : '') + '</h4>آخر تذكير ' + e2(since(t.lastReminderAt)) + '، والطلب مرفوع ' + e2(since(t.createdAt)) + '. يختفي التذكير تلقائياً عند تحويل الطلب.';
    var f = body.querySelector('.rk-in') || body.querySelector('.stamp') || body.firstElementChild;
    f && f.parentNode ? f.parentNode.insertBefore(el, f) : body.insertBefore(el, body.firstChild);
  }
  var remT = 0;
  function remTick() { try { homeHead(); } catch (e) {} clearTimeout(remT); remT = setTimeout(function () { try { homeHead(); remRows(); remBar(); avPaint(); } catch (e) {} }, 60); }

  /* ---------- الصورة الشخصية ---------- */
  var AV = {}, AVt = 0, AVdet = '';
  async function avLoad(force) {
    try { if (!S.token) return; } catch (e) { return; }
    if (!force && Date.now() - AVt < 4000) return;
    AVt = Date.now();
    try { AV = (await call('avatars', S.token)) || {}; } catch (e) {}
    avPaint();
  }
  function avOf(u) { return u && AV[u] ? AV[u].d : ''; }
  function avByName(nm) { nm = String(nm || '').trim(); if (!nm) return ''; for (var k in AV) if (AV[k].n === nm) return AV[k].d; return ''; }
  function avTag(src, cls) { return '<img class="uav ' + (cls || '') + '" src="' + src + '" alt="" loading="lazy">'; }
  function avSet(el, src, cls) {
    if (!el) return;
    var cur = el.querySelector(':scope > img.uav');
    if (!src) { cur && cur.remove(); return; }
    if (cur) { if (cur.getAttribute('src') !== src) cur.setAttribute('src', src); return; }
    el.insertAdjacentHTML('afterbegin', avTag(src, cls));
  }
  function avPaint() {
    try { if (!S.user) return; } catch (e) { return; }
    var me = $('#meAv'), mine = avOf(S.user.username);
    if (me) {
      if (mine) { if (me.dataset.src !== mine) { me.style.backgroundImage = 'url("' + mine + '")'; me.dataset.src = mine; me.textContent = ''; me.classList.add('has-img'); } }
      else if (me.dataset.src) { me.style.backgroundImage = ''; delete me.dataset.src; me.classList.remove('has-img'); me.textContent = String(S.user.fullName || '').trim().charAt(0); }
    }
    var v = $('#view');
    if (v) {
      var rows = v.querySelectorAll('.row[data-id]'), idm = null;
      /* فهرس بالرقم بدل البحث في كل الطلبات لكل صف (كان يبطّئ فتح الطلبات مع كثرة البيانات) */
      if (rows.length) { idm = {}; (S.data || []).forEach(function (x) { idm[x.id] = x; }); }
      rows.forEach(function (r) {
        var t = idm[r.dataset.id];
        avSet(r.querySelector('.c1 .m'), t ? avOf(t.createdBy) || (t.createdBy ? '' : avByName(t.createdByName)) : '', 'xs');
      });
      v.querySelectorAll('tr [data-u]').forEach(function (b) { avSet(b.closest('tr').querySelector('td'), avOf(b.dataset.u), 'sm'); });
    }
    document.querySelectorAll('#chat .cm .who').forEach(function (w) {
      var src = avByName(w.textContent.replace(/\s+/g, ' ').trim()); if (!src || w.querySelector('img.uav')) return;
      w.insertAdjacentHTML('afterbegin', avTag(src, 'xs'));
    });
    var sh = document.querySelector('#sheet');
    if (sh && AVdet) {
      var t = (S.data || []).find(function (x) { return x.id === AVdet; });
      if (t) sh.querySelectorAll('.k').forEach(function (k) {
        var lb = k.textContent.trim(), u = lb === 'رفع بواسطة' ? t.createdBy : lb === 'أكّد الاستلام' ? t.confirmedBy : lb === 'سجّل التحويل' || lb === 'حوّل بواسطة' ? t.paidBy : '';
        if (!u && lb === 'رفع بواسطة') { var s0 = avByName(t.createdByName); s0 && avSet(k.nextElementSibling, s0, 'sm'); return; }
        if (u) avSet(k.nextElementSibling, avOf(u), 'sm');
      });
    }
  }
  function avPick(file) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        try {
          var s = Math.min(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas'), q = 0.84, out;
          c.width = c.height = 128;
          var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
          g.drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, 128, 128);
          do { out = c.toDataURL('image/jpeg', q); q -= 0.12; } while (out.length > 55000 && q > 0.3);
          URL.revokeObjectURL(url); ok(out);
        } catch (e) { URL.revokeObjectURL(url); no(e); }
      };
      im.onerror = function () { URL.revokeObjectURL(url); no(new Error('تعذّر قراءة الصورة — جرّب صورة JPG أو PNG.')); };
      im.src = url;
    });
  }
  function avEditor() {
    var body = document.querySelector('#sheet .sh-body'); if (!body || body.querySelector('.av-ed')) return;
    var draw = function () {
      var src = avOf(S.user.username), box = body.querySelector('.av-ed');
      var html = '<span class="av-big">' + (src ? avTag(src) : e2(String(S.user.fullName || '').trim().charAt(0))) + '</span>' +
        '<div class="av-tx"><b>الصورة الشخصية</b><span>تظهر بجانب اسمك عند مسؤول التحويلات والمدير وفي المراسلات وعلى الطلبات التي ترفعها.</span>' +
        '<div class="av-btns"><label class="btn primary sm">' + (src ? 'تغيير الصورة' : 'اختيار صورة') + '<input type="file" accept="image/*" id="avF" hidden></label>' + (src ? '<button class="btn ghost sm" type="button" id="avX">إزالة</button>' : '') + '</div></div>';
      if (box) box.innerHTML = html; else body.insertAdjacentHTML('afterbegin', '<div class="av-ed">' + html + '</div>');
      $('#avF').onchange = async function () {
        var f = this.files && this.files[0]; if (!f) return;
        var lb = this.parentNode; lb.classList.add('busy');
        try { var d = await avPick(f); await call('avatarSet', S.token, d); AV[S.user.username] = { n: S.user.fullName, d: d }; avPaint(); draw(); toast('حُفظت صورتك ✓'); }
        catch (e) { toast(e.message || 'تعذّر حفظ الصورة', true); lb.classList.remove('busy'); }
      };
      var x = $('#avX'); if (x) x.onclick = async function () {
        busy(x, true, '…');
        try { await call('avatarSet', S.token, ''); delete AV[S.user.username]; avPaint(); draw(); toast('أُزيلت الصورة'); } catch (e) { toast(e.message, true); busy(x, false); }
      };
    };
    draw();
  }

  /* ---------- المراسلة المباشرة بين المستخدمين ---------- */
  var DM = { un: 0, open: '', mode: '', tab: 'u', list: null, q: '', seen: 0 }, chatOpen0 = null, chatList0 = null;
  function cRole() { try { return chatRole(); } catch (e) { return ''; } }
  function dmFace(u, name, cls) {
    var src = avOf(u); if (src) return avTag(src, cls || 'dm-av');
    var ch = String(name || '?').trim().charAt(0), h = 0; for (var i = 0; i < String(u).length; i++) h = (h * 31 + String(u).charCodeAt(i)) % 360;
    return '<span class="dm-av dm-ini" style="background:hsl(' + h + ',45%,42%)">' + e2(ch) + '</span>';
  }
  function dmTime(at) { if (!at) return ''; var d = new Date(Number(at)), now = new Date(); try { return d.toDateString() === now.toDateString() ? chatTime(at) : (d.getDate() + '/' + (d.getMonth() + 1)); } catch (e) { return ''; } }
  function dmTabs() {
    if (!cRole()) return '';
    var bu = Number(S.chatUn) || 0;
    return '<div class="dm-tabs"><button type="button" data-dt="u" class="' + (DM.tab === 'u' ? 'on' : '') + '">المستخدمون' + (DM.un ? '<b class="num">' + DM.un + '</b>' : '') + '</button><button type="button" data-dt="b" class="' + (DM.tab === 'b' ? 'on' : '') + '">' + (cRole() === 'b' ? 'مسؤول التحويلات' : 'الفروع') + (bu ? '<b class="num">' + bu + '</b>' : '') + '</button></div>';
  }
  function bindTabs(box) {
    box.querySelectorAll('[data-dt]').forEach(function (b) { b.onclick = function () { DM.tab = b.dataset.dt; DM.open = ''; if (DM.tab === 'b') { DM.mode = 'b'; window.chatOpen(); } else dmList(); }; });
  }
  function injectTabs() {
    var box = $('#chat'); if (!box || box.hidden || DM.mode !== 'b' || !cRole() || box.querySelector('.dm-tabs')) return;
    var h = box.querySelector('.chat-h'); if (!h) return;
    h.insertAdjacentHTML('afterend', dmTabs()); bindTabs(box);
  }
  function shell(head) {
    var box = $('#chat'); box.hidden = false; $('#chatFab').hidden = true;
    var tt = $('#toast'); if (tt && tt.dataset.dmt) { tt.hidden = true; delete tt.dataset.dmt; }
    S.chat = null; clearInterval(S.chatT); S.chatT = setInterval(function () { try { pulseTick(); } catch (e) {} }, 2500);
    box.innerHTML = head + dmTabs() + '<div class="chat-b" id="chB"><div class="chat-e"><span class="spin"></span></div></div>';
    bindTabs(box);
    $('#chX').onclick = function () { DM.open = ''; DM.mode = ''; chatClose(); };
    return box;
  }
  async function dmList() {
    DM.mode = 'u'; DM.open = ''; DM.tab = 'u';
    var box = shell('<div class="chat-h"><b>المراسلات</b><button type="button" id="chX" aria-label="إغلاق">×</button></div>');
    $('#chB').insertAdjacentHTML('beforebegin', '<div class="dm-q"><input id="dmQ" type="search" placeholder="ابحث باسم المستخدم أو الفرع…" value="' + e2(DM.q) + '" autocomplete="off"></div>');
    $('#dmQ').oninput = function () { DM.q = this.value; drawList(); };
    if (DM.list) drawList();
    try { var r = await call('dmContacts', S.token); DM.list = r.users; DM.un = r.unread; chatBadge(); if (DM.mode === 'u') drawList(); }
    catch (e) { var b = $('#chB'); b && (b.innerHTML = '<div class="chat-e">' + e2(e.message) + '</div>'); }
  }
  function drawList() {
    var b = $('#chB'); if (!b || !DM.list) return;
    var q = String(DM.q || '').trim(), L = DM.list.filter(function (x) { return !q || (x.name + ' ' + x.role + ' ' + x.branch).indexOf(q) >= 0; });
    b.innerHTML = L.length ? L.map(function (x) {
      return '<button class="ct dm-ct' + (x.unread ? ' un' : '') + '" type="button" data-dm="' + e2(x.u) + '">' + dmFace(x.u, x.name) +
        '<span class="dm-tx"><span class="dm-r1"><b>' + e2(x.name) + '</b><small class="num">' + dmTime(x.lastAt) + '</small></span>' +
        '<span class="l">' + (x.n ? e2((x.mine ? 'أنت: ' : '') + x.last) : e2(x.role + (x.branch ? ' · ' + x.branch : ''))) + '</span></span>' +
        (x.unread ? '<span class="u num">' + x.unread + '</span>' : '') + '</button>';
    }).join('') : '<div class="chat-e">' + (q ? 'لا يوجد مستخدم بهذا الاسم.' : 'لا يوجد مستخدمون آخرون.') + '</div>';
    b.querySelectorAll('[data-dm]').forEach(function (x) { x.onclick = function () { dmOpen(x.dataset.dm); }; });
  }
  async function dmOpen(u) {
    var it = (DM.list || []).find(function (x) { return x.u === u; }) || { u: u, name: '', role: '', branch: '' };
    DM.mode = 'd'; DM.open = u; DM.tab = 'u'; DM.msgs = null;
    shell('<div class="chat-h dm-h"><button type="button" id="chBack" aria-label="رجوع">›</button>' + dmFace(u, it.name, 'dm-av sm') + '<span class="dm-who"><b id="dmN">' + e2(it.name) + '</b><small id="dmR">' + e2(it.role + (it.branch ? ' · ' + it.branch : '')) + '</small></span><button type="button" id="chX" aria-label="إغلاق">×</button></div>');
    var box = $('#chat'), tb = box.querySelector('.dm-tabs'); tb && tb.remove();
    box.insertAdjacentHTML('beforeend', '<div class="chat-f"><textarea id="chT" maxlength="1500" placeholder="اكتب رسالتك…" aria-label="الرسالة"></textarea><button type="button" id="chS">إرسال</button></div>');
    $('#chBack').onclick = dmList;
    var ta = $('#chT'), send = async function () {
      var t = ta.value.trim(); if (!t) return;
      ta.value = ''; DM.msgs = (DM.msgs || []).concat([{ at: Date.now(), mine: true, text: t, wait: true }]); dmDraw(true);
      try { var r = await call('dmSend', S.token, u, t); if (DM.open === u) { DM.msgs = r.msgs; dmDraw(true); } }
      catch (e) { toast(e.message, true); DM.msgs = DM.msgs.filter(function (m) { return !m.wait; }); dmDraw(); ta.value = t; }
    };
    $('#chS').onclick = send;
    ta.addEventListener('keydown', function (ev) { var ph = false; try { ph = IS_PHONE; } catch (e) {} if (ev.key === 'Enter' && !ev.shiftKey && !ph) { ev.preventDefault(); send(); } });
    try { ta.focus({ preventScroll: true }); } catch (e) {}
    dmLoad(true);
  }
  async function dmLoad(scroll) {
    var u = DM.open; if (!u) return;
    try {
      var r = await call('dmGet', S.token, u, true); if (DM.open !== u) return;
      DM.msgs = r.msgs; DM.un = r.unread; chatBadge();
      var n = $('#dmN'), ro = $('#dmR'); n && (n.textContent = r.name); ro && (ro.textContent = r.role + (r.branch ? ' · ' + r.branch : ''));
      dmDraw(scroll);
    } catch (e) { var b = $('#chB'); b && (b.innerHTML = '<div class="chat-e">' + e2(e.message) + '</div>'); }
  }
  function dmDraw(force) {
    var b = $('#chB'); if (!b || !DM.msgs) return;
    var near = b.scrollHeight - b.scrollTop - b.clientHeight < 80, last = '';
    b.innerHTML = DM.msgs.length ? DM.msgs.map(function (m) {
      var d = '', day = ''; try { day = chatDay(m.at); if (day !== last) d = '<div class="chat-day">' + e2(dayLabel(day)) + '</div>'; } catch (e) {}
      last = day;
      return d + (window.msgBubble ? msgBubble(m, 'd') : '<div class="cm' + (m.mine ? ' me' : '') + '">' + e2(m.text) + '</div>');
    }).join('') : '<div class="chat-e">ابدأ المحادثة — تصل رسالتك فوراً ولا يراها غيركما.</div>';
    if (force || near) b.scrollTop = b.scrollHeight;
    window.msgAfter && msgAfter(b, force || near);
  }
  window.dmApi = { st: function () { return DM; }, load: function (s) { return dmLoad(s); }, draw: function (f) { return dmDraw(f); } };
  function dmToast(n) {
    var t = $('#toast'); if (!t) return;
    t.textContent = n.x ? n.x : 'رسالة خاصة جديدة'; t.className = 'toast news'; t.dataset.dmt = n.from || '*'; delete t.dataset.go; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 7000);
  }
  function dmPulse(d) {
    if (!d) return;
    var prev = DM.un; DM.un = Number(d.un) || 0;
    var sch = false; if (d.sig) { sch = !!DM.sig && DM.sig !== d.sig; DM.sig = d.sig; }
    var news = (d.news || []).filter(function (x) { return x.t > DM.seen; });
    news.forEach(function (x) { DM.seen = Math.max(DM.seen, x.t); });
    var inOpen = news.some(function (x) { return x.from === DM.open; });
    if (DM.mode === 'd' && DM.open && (inOpen || DM.un !== prev || sch)) dmLoad(false);
    else if (DM.mode === 'u' && (news.length || DM.un !== prev || sch)) dmList();
    var other = news.filter(function (x) { return x.from !== DM.open || $('#chat').hidden; });
    if (other.length) dmToast(other[other.length - 1]);
    else if (!news.length && DM.un > prev && (DM.mode !== 'd')) dmToast({});
    chatBadge();
  }

  /* ---------- الكيانات: شركات مستقلة على النظام نفسه ---------- */
  var ENT_IC = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h11l-3-3"/><path d="M17 17H6l3 3"/></svg>';
  function lsJ(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsW(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function entKnown() { var l = lsJ('tamm_ents', []); return Array.isArray(l) ? l.filter(function (x) { return x && typeof x.id === 'string'; }) : []; }
  function entRemember(id, name, user) {
    var l = entKnown(), it = l.find(function (x) { return x.id === id; });
    if (!it) { it = { id: id, name: name || (id ? 'شركة ' + id.toUpperCase() : 'الشركة الرئيسية'), users: [] }; l.push(it); }
    if (name) it.name = name;
    it.users = Array.isArray(it.users) ? it.users : [];
    if (user && it.users.indexOf(user) < 0) it.users.push(user);
    lsW('tamm_ents', l);
  }
  function entMine() {
    var cur = tammEnt(), u = '', ad = false; try { u = S.user.username; ad = R() === 'admin'; } catch (e) {}
    return entKnown().filter(function (x) { return x.id !== cur && (ad || (x.users || []).indexOf(u) >= 0); });
  }
  function entCurName() { var c = tammEnt(), it = entKnown().find(function (x) { return x.id === c; }); try { if (S.settings && S.settings.companyName) return S.settings.companyName; } catch (e) {} return it ? it.name : ''; }
  function entGo(id) {
    id = String(id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    var cur = tammEnt(); if (id === cur) { closeModal(); return; }
    entRemember(cur, entCurName());
    entRemember(id, '');
    /* الجلسة تُستعاد فقط لنفس الشخص المسجّل الآن — من شاشة الدخول لا تُستعاد أي جلسة */
    var tok = lsJ('tamm_ent_tok', {}) || {}, TKN = 'vendor_transfers_token', me = '';
    try { me = S.user && S.token ? S.user.username : ''; } catch (e) {}
    try {
      if (me) tok[cur] = { t: localStorage.getItem(TKN) || '', u: me }; else delete tok[cur];
      var sv = tok[id], nt = me && sv && sv.u === me ? sv.t : '';
      nt ? localStorage.setItem(TKN, nt) : localStorage.removeItem(TKN);
    } catch (e) {}
    lsW('tamm_ent_tok', tok); lsW('tamm_ent', id);
    try { document.body.insertAdjacentHTML('beforeend', '<div class="ent-wait"><span class="spin"></span><b>جارٍ فتح الشركة…</b></div>'); } catch (e) {}
    setTimeout(function () { location.reload(); }, 150);
  }
  window.tammEntGo = entGo;
  function entModal() {
    var cur = tammEnt(), inApp = false; try { inApp = !!S.user; } catch (e) {}
    var L = inApp ? [{ id: cur, name: entCurName() || 'الشركة الحالية' }].concat(entMine()) : entKnown();
    if (!L.some(function (x) { return x.id === cur; })) L.unshift({ id: cur, name: entCurName() || 'الشركة الحالية' });
    openModal('<div class="sh-head"><div><h3>التبديل بين الشركات</h3><div class="m">كل شركة لها حساباتها ومستخدموها، وتحتاج حساباً فيها</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="sh-body"><div class="ent-list">' + L.map(function (x) {
        return '<button type="button" class="ent-it' + (x.id === cur ? ' on' : '') + '" data-ent="' + e2(x.id) + '"><span class="ent-ic">' + e2(String(x.name || '؟').trim().charAt(0)) + '</span><span class="ent-tx"><b>' + e2(x.name) + '</b><small>' + (x.id === cur ? 'مفتوحة الآن' : x.id ? 'كود ' + e2(x.id.toUpperCase()) : 'الشركة الرئيسية') + '</small></span>' + (x.id === cur ? '<span class="ent-ok">✓</span>' : '<span class="ent-go">فتح ‹</span>') + '</button>';
      }).join('') + '</div>' +
      '<details class="pro-det"><summary>فتح شركة أخرى بالكود</summary><div class="pro-in"><input class="field num" id="entCode" maxlength="6" placeholder="كود من 6 خانات" dir="ltr" style="text-transform:uppercase"><button class="btn primary" id="entCodeGo" type="button">فتح</button></div><div class="hint">الكود يعطيك إياه مدير النظام.</div></details>' +
      '<div class="acts"><button class="btn ghost" data-close type="button">إغلاق</button></div></div>', true);
    document.querySelectorAll('#sheet [data-ent]').forEach(function (b) { b.onclick = function () { entGo(b.dataset.ent); }; });
    $('#entCodeGo').onclick = function () { window.entCodeOpen($('#entCode').value, this); };
  }
  window.tammEntModal = entModal;
  function entHeader() {
    var many = entMine().length > 0;
    var b = $('#btnEnt');
    if (!many) { b && b.remove(); return; }
    if (!b) {
      var pw = $('#btnNtf') || $('#btnPw'); if (!pw) return;
      pw.insertAdjacentHTML('beforebegin', '<button class="ibtn" id="btnEnt" type="button" title="التبديل بين الشركات" aria-label="التبديل بين الشركات">' + ENT_IC + '<span class="lb">الشركات</span></button>');
      b = $('#btnEnt'); b.onclick = entModal;
    }
  }
  async function entCard() {
    var v = $('#view'); try { if (!v || S.view !== 'settings' || R() !== 'admin' || $('#entCard')) return; } catch (e) { return; }
    v.insertAdjacentHTML('beforeend', '<div class="card" id="entCard"><h3 class="sec-t">الكيانات والشركات الأخرى</h3><div class="hint">جارٍ التحميل…</div></div>');
    var info; try { info = await call('entInfo', S.token); } catch (e) { return; }
    var box = $('#entCard'); if (!box) return;
    var body = '<p class="sec-s" style="margin-top:0">أنشئ شركة ثانية بحسابات ومستخدمين وفروع مستقلة تماماً — لا يراها مستخدمو هذه الشركة (لا المدير المالي ولا مدير الحسابات). من له حساب في الشركتين، مثل مسؤول التحويلات، يتنقل بينهما من زر «الشركات» أعلى الشاشة.</p>' +
      (info.list.length ? '<div class="ent-list">' + info.list.map(function (x) { return '<div class="ent-it"><span class="ent-ic">' + e2(x.name.charAt(0)) + '</span><span class="ent-tx"><b>' + e2(x.name) + '</b><small>كود الدخول: <b class="mono">' + e2(x.id.toUpperCase()) + '</b> · أُنشئت <bdi dir="ltr" style="white-space:nowrap">' + e2(String(x.at || '').slice(0, 10)) + '</bdi></small></span><button class="btn primary sm" type="button" data-eo="' + e2(x.id) + '">فتح</button></div>'; }).join('') + '</div>' : '') +
      '<div class="pro-in" style="margin-top:12px"><input class="field" id="entNm" placeholder="اسم الشركة الجديدة، مثال: أسواق أمازون العربية"><button class="btn primary" id="entNew" type="button">إنشاء الشركة</button></div><div class="err" id="entE" hidden></div>' +
      '<details class="pro-det"><summary>كيف أجهّزها؟</summary><ol class="ent-steps"><li>اكتب اسم الشركة واضغط «إنشاء الشركة» ثم «فتح» — يُطلب منك إنشاء مدير النظام لها (يمكن بنفس اسم دخولك).</li><li>من إعداداتها أضف فروعها ومستخدميها: محاسب الفرع، ومسؤول التحويلات، ومديرها المالي إن وُجد.</li><li>المستخدمون يدخلون من شاشة الدخول المعتادة باسمهم وكلمة مرورهم، والنظام يفتح شركتهم تلقائياً. ومن له حساب في الشركتين يختار الشركة مرة واحدة على جهازه.</li><li>الترخيص وربط Google Drive والمساعد الذكي تُنسخ تلقائياً من هذه الشركة عند فتحها أول مرة من هذا الجهاز.</li></ol></details>';
    box.classList.remove('set-sec'); box.innerHTML = '<h3 class="sec-t">الكيانات والشركات الأخرى</h3>' + body;
    box.querySelectorAll('[data-eo]').forEach(function (b) { b.onclick = function () { var it = info.list.find(function (x) { return x.id === b.dataset.eo; }); it && entRemember(it.id, it.name); entGo(b.dataset.eo); }; });
    $('#entNew').onclick = async function () {
      var b = this, er = $('#entE'); er.hidden = true; busy(b, true);
      try {
        var r = await call('entCreate', S.token, $('#entNm').value);
        lsW('tamm_ent_seed_' + r.id, r.seed); entRemember(tammEnt(), entCurName()); entRemember(r.id, r.name);
        toast('أُنشئت «' + r.name + '» — كود الدخول ' + r.id.toUpperCase());
        box.remove(); entCard(); entHeader();
      } catch (e) { er.textContent = e.message; er.hidden = false; busy(b, false); }
    };
    try { setWrap(); } catch (e) {}
  }

  /* ---------- ترويسة شاشة الفروع (مسؤول التحويلات) ---------- */
  var BANK_I = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10l9-6 9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3 20h18"/></svg>';
  var STACK_I = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v5M17.5 9.5v5"/></svg>';
  function bankImg(k) { try { var d = (S.settings.bankIcons || {})[k]; return d && /^data:image\//.test(d) ? '<img src="' + d + '" alt="">' : ''; } catch (e) { return ''; } }
  function shrinkImg(file, size) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        try {
          var c = document.createElement('canvas'), k = Math.min(1, size / Math.max(im.naturalWidth, im.naturalHeight));
          c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          var out = c.toDataURL('image/png'); if (out.length > 78000) out = c.toDataURL('image/jpeg', 0.85);
          URL.revokeObjectURL(url); ok(out);
        } catch (e) { URL.revokeObjectURL(url); no(e); }
      };
      im.onerror = function () { URL.revokeObjectURL(url); no(new Error('تعذّر قراءة الصورة — جرّب PNG أو JPG.')); };
      im.src = url;
    });
  }
  function bankIconCard() {
    var v = $('#view'); try { if (!v || S.view !== 'settings' || R() !== 'admin' || $('#bkIcCard')) return; } catch (e) { return; }
    var slot = function (k, lbl) { var im = bankImg(k); return '<div class="bk-slot"><span class="bk-prev">' + (im || BANK_I) + '</span><span class="ent-tx"><b>' + lbl + '</b><small>' + (im ? 'الصورة المرفوعة' : 'أيقونة افتراضية') + '</small></span><label class="btn primary sm">' + (im ? 'تغيير' : 'رفع صورة') + '<input type="file" accept="image/*" hidden data-bk="' + k + '"></label>' + (im ? '<button class="btn ghost sm" type="button" data-bkx="' + k + '">إزالة</button>' : '') + '</div>'; };
    v.insertAdjacentHTML('beforeend', '<div class="card" id="bkIcCard"><h3 class="sec-t">أيقونات البنوك</h3><p class="sec-s" style="margin-top:0">ارفع صورة شعار كل بنك لتظهر على بطاقات الحوالات في شاشة الفروع. يُفضّل صورة مربعة بخلفية بيضاء أو شفافة.</p>' + slot('rj', 'حوالات الراجحي') + slot('lc', 'الحوالات المحلية') + '</div>');
    var save = async function (k, d) {
      try { await call('bankIconSet', S.token, k, d); S.settings.bankIcons = S.settings.bankIcons || {}; S.settings.bankIcons[k] = d; toast(d ? 'حُفظت الأيقونة ✓' : 'أُزيلت الأيقونة'); var c = $('#bkIcCard'), op = c && c.classList.contains('open'); c && c.remove(); bankIconCard(); var n2 = $('#bkIcCard'); op && n2 && n2.classList.add('open'); }
      catch (e) { toast(e.message, true); }
    };
    v.querySelectorAll('#bkIcCard [data-bk]').forEach(function (i) { i.onchange = async function () { var f = i.files && i.files[0]; if (!f) return; try { save(i.dataset.bk, await shrinkImg(f, 160)); } catch (e) { toast(e.message, true); } }; });
    v.querySelectorAll('#bkIcCard [data-bkx]').forEach(function (b) { b.onclick = function () { save(b.dataset.bkx, ''); }; });
    try { setWrap(); } catch (e) {}
  }
  function homeHead() {
    var v = $('#view'); try { if (!v || S.view !== 'home' || v.querySelector('.oh')) return; } catch (e) { return; }
    var hr = v.querySelector(':scope > .head-row'), st = v.querySelector(':scope > .stats'), ds = v.querySelector(':scope > .dstrip');
    if (!hr) return;
    var sum = function (l) { return l.reduce(function (a, t) { return a + netOf(t); }, 0); };
    var all = S.data.filter(function (t) { return !t.shareOnly; }), r = all.filter(isPending), td = r.filter(function (t) { return String(t.createdAt).slice(0, 10) === todayStr(); }), late = all.filter(isOverdue);
    var rj = r.filter(function (t) { return isRajhi(t.iban); }), lc = r.filter(function (t) { return !isRajhi(t.iban); });
    var dy = S.daily, cap = '';
    if (dy && canBalance()) {
      var on = !!dy.reached, auto = dy.auto && on && !dy.manual, tip = 'المحوّل اليوم ' + m2(dy.total) + (dy.limit ? ' من ' + m2(dy.limit) : '') + ' ر.س';
      cap = '<button type="button" class="oh-sw' + (on ? ' on' : '') + (auto ? ' auto' : '') + '" id="ohCap" title="' + e2(tip) + '" aria-pressed="' + on + '"' + (auto ? ' disabled' : '') + '><span class="oh-k"></span><span class="oh-l">' + (on ? 'الحد مقفل' : 'الحد مفتوح') + '</span></button>';
    }
    var acts = (isOfficer() ? '<button class="oh-b pri" id="ohPdf" type="button">كل الحوالات PDF</button>' : '') + '<button class="oh-b" id="ohAll" type="button">كل التحويلات</button>' + cap;
    var card = function (cls, ic, big, sub, k) { return '<button type="button" class="oh-c ' + cls + '" data-k="' + k + '">' + (ic ? '<span class="oh-ic">' + ic + '</span>' : '') + '<span class="oh-t"><b>' + big + '</b><span class="num">' + sub + '</span></span></button>'; };
    var pill = function (cls, cnt, lbl, amt, k) { return '<button type="button" class="oh-p ' + cls + (cnt ? '' : ' zero') + '" data-k="' + k + '"><span class="oh-n num">' + cnt + '</span><span class="oh-t"><b>' + lbl + '</b><span class="num">' + m2(amt) + '</span></span></button>'; };
    var dcap = dy && dy.limit ? '<div class="oh-cap"><span>المحوّل اليوم <b class="num">' + m2(dy.total) + '</b> من <span class="num">' + m2(dy.limit) + '</span> ر.س</span><i><s style="width:' + Math.min(100, dy.total / dy.limit * 100).toFixed(1) + '%"></s></i></div>' : '';
    var html = '<div class="oh"><div class="oh-a">' + acts + '</div>' +
      '<div class="oh-r1">' + card('tot', STACK_I, 'الحوالات المرفوعة', m2(sum(r)) + ' ر.س · ' + r.length + ' حوالة', 'pending') + card('rj', bankImg('rj') || BANK_I, '<span class="num">' + rj.length + '</span> حوالة راجحي', m2(sum(rj)) + ' ر.س', 'rj') + card('lc', bankImg('lc') || BANK_I, '<span class="num">' + lc.length + '</span> حوالة محلية', m2(sum(lc)) + ' ر.س', 'lc') + '</div>' +
      '<div class="oh-r2">' + pill('bad', late.length, 'تجاوزت المدة', sum(late), 'overdue') + pill('ok', td.length, 'رُفعت اليوم', sum(td), 'today') + pill('info', r.length, 'بانتظار التحويل', sum(r), 'pending') + '</div>' + dcap + '</div>';
    hr.insertAdjacentHTML('beforebegin', html);
    [hr, st, ds].forEach(function (x) { x && x.classList.add('oh-hide'); });
    var go2 = function (k) { S.sel.clear(); S.f.branch = ''; S.f.bank = k === 'rj' ? 'راجحي' : k === 'lc' ? 'محلي' : ''; S.f.st = k === 'overdue' ? 'overdue' : k === 'today' ? '' : 'pending'; go('requests'); };
    v.querySelectorAll('.oh [data-k]').forEach(function (b) { b.onclick = function () { go2(b.dataset.k); }; });
    var hp = $('#hPdf'), ha = $('#hAll');
    $('#ohAll').onclick = function () { ha ? ha.click() : go2('pending'); };
    if ($('#ohPdf')) $('#ohPdf').onclick = function () { hp && hp.click(); };
    var cb = $('#ohCap'); if (cb) cb.onclick = function () { var x = $('#dsClose') || $('#dsOpen'); x ? x.click() : toast('الحد اليومي يُقفل تلقائياً عند الوصول للحد', true); };
  }
  /* ---------- فك ربط الإيصال + تنبيه تغيير الحساب في تفاصيل الطلب ---------- */
  function detailsExtra(id) {
    var t = (S.data || []).find(function (x) { return x.id === id; }), body = document.querySelector('#sheet .sh-body') || document.querySelector('#sheet');
    if (!t || !body || body.querySelector('.pro-unl,.pro-ibw')) return;
    var st = ST(), acts = body.querySelector('.acts');
    if (t.status === st.APPR && PRO().ibanGuard !== false && t.vendorKey) {
      var prev = (S.data || []).filter(function (x) { return x.vendorKey === t.vendorKey && x.id !== t.id && (x.status === st.PAID || x.status === st.DONE); });
      if (prev.length && !prev.some(function (x) { return x.iban === t.iban; }))
        (acts || body).insertAdjacentHTML('beforebegin', '<div class="note warn pro-ibw"><h4>تغيّر حساب المورد</h4>هذا الآيبان لم يُحوَّل له من قبل، وآخر تحويل للمورد كان على حساب آخر. تحقّق من المورد هاتفياً قبل الاعتماد.</div>');
    }
    if ((R() === 'officer' || R() === 'admin') && (t.status === st.PAID || t.status === st.DONE) && (t.hasReceipt || t.movementId)) {
      (acts || body).insertAdjacentHTML('beforebegin', '<details class="pro-unl"><summary>الإيصال مربوط بطلب خطأ؟ فك الربط</summary><textarea class="field" id="unlW" rows="2" placeholder="سبب فك الربط (مثال: الإيصال يخص مورداً آخر)"></textarea><div class="hint">يرجع الطلب إلى «قيد التنفيذ» وتبقى الحوالة في سجل الحوالات بدون ربط، ثم ترفع الإيصال الصحيح.</div><div class="acts"><button class="btn danger sm" id="unlGo" type="button">فك ربط الإيصال</button></div></details>');
      $('#unlGo').onclick = async function () {
        var b = this; busy(b, true, '…');
        try { await call('unlinkReceipt', S.token, t.id, $('#unlW').value); closeModal(); toast('فُك ربط الإيصال، والطلب الآن قيد التنفيذ ✓'); await loadData(true); }
        catch (e) { toast(e.message, true); busy(b, false); }
      };
    }
  }

  /* ---------- تذكير تأكيد الاستلام ---------- */
  function remindTick() {
    try {
      var p = PRO().remind; if (!S.user || !p || !p.on || !S.data || !window.ntfAdd) return;
      /* تأكيد الاستلام موقوف من الإعدادات: لا تذكير ولا تصعيد */
      if (S.settings && S.settings.requireConfirm === false) return;
      var r = R(), st = ST(), now = Date.now(), lim = r === 'branch' ? p.days : (r === 'brmgr' || isOff()) ? p.esc : 0;
      if (!lim) return;
      var list = S.data.filter(function (t) { return t.status === st.PAID && t.rcOk !== false && !t.shareOnly && t.paidAt && (now - ts(t.paidAt)) / 864e5 >= lim; });
      if (!list.length) return;
      var oldest = list.reduce(function (a, t) { return ts(t.paidAt) < ts(a.paidAt) ? t : a; }), day = new Date(d0() + 'T00:00:00+03:00').getTime();
      var brs = list.map(function (t) { return t.branch; }).filter(function (b, i, a) { return a.indexOf(b) === i; });
      window.ntfAdd([{ t: day + (r === 'branch' ? 1 : 2), k: r === 'branch' ? 'تذكير تأكيد الاستلام' : 'تأخر تأكيد الاستلام', id: '', b: brs.length === 1 ? brs[0] : '', x: list.length + ' إيصال بانتظار تأكيد ' + (r === 'branch' ? 'استلامك' : 'الفرع') + ' منذ أكثر من ' + lim + (lim > 2 ? ' أيام' : ' يوم') + ' — أقدمها ' + oldest.vendorName }]);
    } catch (e) {}
  }

  /* ---------- القفل التلقائي ---------- */
  setInterval(function () {
    try {
      var p = PRO().idle; if (!S.user || !S.token || !p || !p.on || !S.lastAct) return;
      if (Date.now() - S.lastAct > p.min * 6e4) { var b = $('#btnOut'); if (b) { b.click(); setTimeout(function () { toast('قُفل النظام تلقائياً لعدم الاستخدام — سجّل الدخول من جديد'); }, 400); } }
    } catch (e) {}
  }, 20000);

  ready(function () {
    var rs = window.renderSettings; window.renderSettings = function () { var r = rs.apply(this, arguments); try { controlsCard(); entCard(); bankIconCard(); setWrap(); } catch (e) {} return r; };
    var ru = window.renderUsers; window.renderUsers = function () { var r = ru.apply(this, arguments); try { usersBack(); } catch (e) {} return r; };
    var ni = window.navItems; window.navItems = function () { var l = ni.apply(this, arguments); try { if (R() === 'admin') l = l.filter(function (x) { return x[0] !== 'users'; }); } catch (e) {} return l; };
    var vw = $('#view'); if (vw && window.MutationObserver) new MutationObserver(function () { try { setWrap(); riskBar(); } catch (e) {} }).observe(vw, { childList: true });
    try { invHook(); } catch (e) {}
    if (vw && window.MutationObserver) new MutationObserver(remTick).observe(vw, { childList: true, subtree: true });
    var chEl = document.querySelector('#chat'); if (chEl && window.MutationObserver) new MutationObserver(remTick).observe(chEl, { childList: true, subtree: true });
    chatOpen0 = window.chatOpen; chatList0 = window.chatList;
    window.chatOpen = function (t) { if (t || (DM.mode === 'b' && cRole())) { DM.mode = 'b'; DM.tab = 'b'; var r = chatOpen0.apply(this, arguments); injectTabs(); return r; } return dmList(); };
    window.chatList = function () { var r = chatList0.apply(this, arguments); injectTabs(); return r; };
    window.chatBadge = function () {
      var t = $('#chatFab'); if (!t) return;
      var c = $('#chat'); t.hidden = !S.user || !(c && c.hidden);
      var e = $('#chatBadge'), k = (Number(S.chatUn) || 0) + (Number(DM.un) || 0); if (e) { e.hidden = !k; e.textContent = k > 99 ? '99+' : String(k); }
      var tb = c && c.querySelector('.dm-tabs'); if (tb && !c.hidden) { var bs = tb.querySelectorAll('button'); bs[0] && (bs[0].innerHTML = 'المستخدمون' + (DM.un ? '<b class="num">' + DM.un + '</b>' : '')); }
    };
    var cc = window.chatClose; window.chatClose = function () { DM.mode = ''; DM.open = ''; return cc.apply(this, arguments); };
    var tEl = $('#toast'); tEl && tEl.addEventListener('click', function () { var u = tEl.dataset.dmt; if (!u) return; delete tEl.dataset.dmt; tEl.hidden = true; u === '*' ? dmList() : (DM.list ? 0 : 0, dmOpen(u)); });
    setTimeout(function () { try { chatBadge(); } catch (e) {} }, 1500);
    var bo = $('#btnOut'); bo && bo.addEventListener('click', function () { try { var tk = lsJ('tamm_ent_tok', {}) || {}; delete tk[tammEnt()]; lsW('tamm_ent_tok', tk); } catch (e) {} }, true);
    setTimeout(function () { try { S.user && (entRemember(tammEnt(), (S.settings || {}).companyName || '', S.user && S.user.username), entHeader()); } catch (e) {} }, 600);
    var op = window.openPassword; window.openPassword = function () { var r = op.apply(this, arguments); try { avEditor(); } catch (e) {} return r; };
    var rsh = window.renderShell; window.renderShell = function () { var r = rsh.apply(this, arguments); try { var me = $('#meAv'); me && delete me.dataset.src; avPaint(); avLoad(); } catch (e) {} return r; };
    var wq = window.waQuick, isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || ''));
    if (typeof wq === 'function' && !isIos) window.waQuick = function (t, btn) { try { return Promise.resolve(waSend(t)); } catch (e) { return wq.apply(this, arguments); } };
    var rr = window.renderReports; window.renderReports = function () { var r = rr.apply(this, arguments); try { reportsCard(); } catch (e) {} return r; };
    var od = window.openDetails; window.openDetails = function (id) { var r = od.apply(this, arguments); try { detailsExtra(id); riskDetail(id); remDetail(id); AVdet = id; avPaint(); } catch (e) {} return r; };
    var sh = window.renderShell; window.renderShell = function () {
      var r = sh.apply(this, arguments);
      try { entRemember(tammEnt(), (S.settings || {}).companyName || '', S.user && S.user.username); entHeader(); } catch (x) {}
      try { if (S.view === 'users') { var stb = document.querySelector('#tabs .tab[data-v="settings"]'); stb && stb.classList.add('on'); } } catch (x) {}
      try { var t = S.lic || {}, e = $('#licBar'); if (R() !== 'admin' && t.plan !== 'تجريبي' && t.daysLeft != null && t.daysLeft <= 7 && e) { e.hidden = false; e.innerHTML = 'ينتهي اشتراك النظام بعد <b class="num">' + t.daysLeft + '</b> ' + (t.daysLeft === 1 ? 'يوم' : 'أيام') + ' · أبلغ مدير النظام للتجديد'; } } catch (x) {}
      return r;
    };
    var c0 = window.call; window.call = async function (fn) {
      var r = await c0.apply(this, arguments);
      if (fn === 'pulse' && r && r.dm) { try { dmPulse(r.dm); } catch (e) {} }
      if (fn === 'submitBatch' && r && r.needInvoice) setTimeout(function () { toast(r.needInvoice + ' طلب بمبلغ كبير بدون فاتورة — أُعيد لك لإرفاق صورة الفاتورة', true); }, 1800);
      return r;
    };
    var ld = window.loadData; window.loadData = async function () { var r = await ld.apply(this, arguments); setTimeout(remindTick, 1500); setTimeout(riskBar, 400); avLoad(); try { S.user && (entRemember(tammEnt(), (S.settings || {}).companyName || '', S.user && S.user.username), entHeader()); } catch (e) {} return r; };
    setInterval(remindTick, 5 * 6e4);
    try { NEWS_TXT['فك ربط الإيصال'] = 'فُك ربط إيصال من طلب'; NEWS_TXT['تذكير تأكيد الاستلام'] = 'تذكير: إيصالات بانتظار تأكيدك'; NEWS_TXT['تأخر تأكيد الاستلام'] = 'تأخر الفرع في تأكيد الاستلام'; } catch (e) {}
  });

})();

/* شاشة الدخول: زر الانتقال لشركة أخرى */
(function () {
  function t() { try { var f = document.querySelector('#loginForm'); if (f && window.tammEntModal) { if (!document.querySelector('#entLg')) { var cur = tammEnt(), L = []; try { L = JSON.parse(localStorage.getItem('tamm_ents') || '[]') || []; } catch (e) {} var other = L.filter(function (x) { return x && x.id !== cur; }); var nm = (L.find(function (x) { return x && x.id === cur; }) || {}).name; f.insertAdjacentHTML('afterend', '<div id="entLg" class="ent-lg">' + (cur ? '<span class="tag">' + String(nm || ('شركة ' + cur.toUpperCase())).replace(/[<>&"]/g, '') + '</span>' : '') + '<button type="button" class="btn ghost sm" id="entLgB">' + (other.length ? 'التبديل إلى شركة أخرى' : 'الدخول إلى شركة أخرى بالكود') + '</button></div>'); document.querySelector('#entLgB').onclick = function () { tammEntModal(); }; } } } catch (e) {} }
  setInterval(t, 1200); setTimeout(t, 300);
})();

/* chat lock */
(function(){var bd,q=0;function sync(){q=0;var c=document.getElementById('chat'),on=!!(c&&!c.hidden&&c.innerHTML.trim());document.documentElement.classList.toggle('chat-lock',on);
if(on&&!bd){bd=document.createElement('div');bd.id='chatBd';bd.addEventListener('click',function(){try{window.chatClose&&chatClose()}catch(e){}});
['touchmove','wheel'].forEach(function(t){bd.addEventListener(t,function(e){e.preventDefault()},{passive:false})});document.body.appendChild(bd)}}
function go(){if(!q){q=1;requestAnimationFrame(sync)}}
function start(){new MutationObserver(go).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});sync()}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',start):start()})();

/* ربط الإيصالات بالطلبات: إعادة المطابقة بعد قراءة الأسماء + ربط حوالات مسجلة بدون طلب */
(function () {
  function amtEq(a, t) { a = Number(a) || 0; return Math.abs(a - Number(t.amount)) < .01 || Math.abs(a - netOf(t)) < .01; }
  window.rcRematch = function () {
    try {
      const used = new Set(S.rc.filter(r => r.requestId).map(r => r.requestId));
      S.rc.forEach(r => {
        if (r.result || r.status !== 'none' || !r.parsed || r.incoming) return;
        const p = r.parsed;
        if (!p.toName && p.notesAr) p.toName = notesNm(p.notesAr);
        const m = matchReceipt(p), c = m.cands.find(o => !used.has(o.t.id));
        if (!c) return;
        used.add(c.t.id);
        const ok = amtEq(r.amount, c.t);
        r.requestId = c.t.id; r.force = !!c.weak;
        r.why = c.why.concat(ok ? [] : ['المبلغ مختلف']);
        r.status = c.s >= 8 && ok ? 'ok' : 'check'; r.include = r.status === 'ok';
      });
    } catch (e) {}
  };
  function mvName(m) { const n = cleanAr(m.toName || '').replace(/\?/g, '').trim(); return (n && !(window.rcJunk && rcJunk(n)) ? n : '') || notesNm(m.bankNotes); }
  function linkable(m) { return m && !m.requestId && (m.side || 'out') !== 'in' && !m.toBranch && m.kind !== mvBill() && m.kind !== 'تحويل بين الفروع' && m.kind !== 'إيداع وارد'; }
  /* المرشحون لحوالة: نفس المبلغ وبانتظار التحويل؛ قوي إذا طابق اسم المورد، ضعيف إذا لم يُقرأ الاسم وكان الفرع نفسه */
  function mvCands(m) {
    const nm = mvName(m), cn = coreName(nm), nv = nm ? vendorByName(nm) : null, out = [];
    /* سطر الحساب في بعض الإيصالات فيه اسم المستفيد كما سجّله البنك: «الاسم / رقم الحساب» */
    const pb = { toAccount: m.toAccount }; try { if (window.rcNorm) rcNorm(pb); } catch (e) {}
    const nmB = pb.toNameB || '', cnB = coreName(nmB), nvB = nmB ? vendorByName(nmB) : null, acc = pb.toNameB ? pb.toAccount : m.toAccount;
    (S.data || []).forEach(t => {
      if (!isPending(t) || t.shareOnly || !amtEq(m.amount, t)) return;
      /* الحوالة تُربط بطلب الفرع الذي حُوّلت من حسابه فقط */
      if (m.fromBranch && m.fromBranch !== t.branch && !(t.alloc || []).some(function (x) { return x.branch === m.fromBranch; })) return;
      const p = coreName(t.vendorName);
      /* نفس قواعد المطابقة في كل الشاشات: الفرع شرط، والاسم أو الحساب حسب طريقة المطابقة في الإعدادات */
      if (!m.fromBranch) return;
      const mode = (window.rcMatchCfg ? rcMatchCfg().mode : 'amt');
      const nmHit = !!(p.length >= 4 && cn.length >= 4 && (p.includes(cn) || cn.includes(p)) || nv && nv.key && nv.key === t.vendorKey || nm && window.rcSkHit && rcSkHit(t.vendorName, nm) ||
        p.length >= 4 && cnB.length >= 4 && (p.includes(cnB) || cnB.includes(p)) || nvB && nvB.key && nvB.key === t.vendorKey);
      let acHit = false; try { acHit = !!(acc && t.iban && acctEq(acctOf(t.iban), acc)); } catch (e) {}
      /* اسم مقروء بخطأ حرف: يُقترح فقط ولا يُربط تلقائياً */
      if (!nmHit && !acHit && window.nearName && (nearName(p, cn) || nearName(p, cnB))) { out.push({ t, strong: false, near: true }); return; }
      const hit = mode === 'iban' ? (nmHit && acHit) : (nmHit || acHit);
      if (hit) out.push({ t, strong: true });
      else if (nmHit || acHit || (cn.length < 4 && !m.toAccount)) out.push({ t, strong: false });
    });
    const st = out.filter(c => c.strong), wk = out.filter(c => !c.strong);
    /* اسم مقروء مختلف = مستفيد آخر: لا يُقترح. والمبلغ وحده لا يُقترح إلا لطلب واحد واسم غير مقروء */
    return st.length ? st : wk.length === 1 ? wk : [];
  }
  function autoList(list) {
    const used = new Set(), res = [];
    list.filter(linkable).forEach(m => {
      const c = mvCands(m).filter(x => !used.has(x.t.id) && x.strong);
      if (c.length === 1) { used.add(c[0].t.id); res.push({ m, c: c[0] }); }
    });
    return res;
  }
  async function doLink(m, t, force) {
    const r = await call('linkMovement', S.token, m.id, t.id, !!force);
    m.requestId = r.requestId; m.kind = r.kind; m.toName = r.toName;
    return r;
  }
  async function afterLink(n) {
    toast(n === 1 ? 'تم ربط الحوالة بالطلب وتسجيله كمحوَّل' : 'تم ربط ' + n + ' حوالة بطلباتها');
    try { await loadData(true); } catch (e) {}
    try { drawMoves(); } catch (e) {}
  }
  function row(m, t, strong, i) {
    return '<label class="lk-row"><input type="checkbox" data-lk="' + i + '" checked><span class="lk-t"><b>' + esc(t.vendorName) + '</b><span class="off"> · ' + esc(t.id) + ' · ' + esc(t.branch) + '</span><br><span class="mono off">' + esc(m.id) + ' · ' + esc(m.date) + '</span> — <b class="num">' + money(m.amount) + '</b>' + (strong ? '' : ' <span class="tag warn">مطابقة بالمبلغ والفرع فقط — تأكد</span>') + '</span></label>';
  }
  function bulkModal(items) {
    openModal('<div class="sh-head"><div><h3>ربط الحوالات بطلباتها</h3><div class="m">حوالات مسجلة بدون طلب، ووجد النظام طلبها بانتظار التحويل</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div><div class="sh-body"><div class="lk-list">' +
      items.map((x, i) => row(x.m, x.c.t, x.c.strong, i)).join('') + '</div><div style="display:flex;gap:8px;margin-top:14px"><button class="btn primary" id="lkGo" type="button">ربط المحدد</button><button class="btn ghost" data-close type="button">إلغاء</button></div></div>', true);
    $('#lkGo').onclick = async () => {
      const b = $('#lkGo'), pick = items.filter((x, i) => { const c = document.querySelector('[data-lk="' + i + '"]'); return c && c.checked; });
      if (!pick.length) return closeModal();
      b.disabled = true; let n = 0; const err = [];
      for (const x of pick) { b.textContent = 'جارٍ الربط ' + (n + err.length + 1) + ' / ' + pick.length; try { await doLink(x.m, x.c.t, true); n++; } catch (e) { err.push(x.m.id + ': ' + e.message); } }
      closeModal(); if (err.length) toast(err.join(' | '), true); if (n) afterLink(n); else drawMoves();
    };
  }
  function pickModal(m) {
    const c = mvCands(m), pend = (S.data || []).filter(t => isPending(t) && !t.shareOnly && !c.some(x => x.t.id === t.id) && (!m.fromBranch || t.branch === m.fromBranch)).slice(0, 60);
    const opt = t => '<option value="' + esc(t.id) + '">' + esc(t.id + ' — ' + t.vendorName + ' — ' + money(netOf(t))) + '</option>';
    openModal('<div class="sh-head"><div><h3>ربط الحوالة ' + esc(m.id) + ' بطلب</h3><div class="m">' + esc(mvName(m) || 'المستفيد غير مقروء') + ' — ' + money(m.amount) + ' — ' + esc(m.date) + '</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div><div class="sh-body">' +
      (c.length ? '' : '<div class="note warn" style="margin-bottom:10px">لا يوجد طلب بانتظار التحويل بنفس المبلغ — تأكد قبل الربط.</div>') +
      '<label class="k" for="lkSel">الطلب</label><select class="field" id="lkSel">' + (c.length ? '<optgroup label="بنفس المبلغ">' + c.map(x => opt(x.t)).join('') + '</optgroup>' : '') + (pend.length ? '<optgroup label="طلبات أخرى للفرع">' + pend.map(opt).join('') + '</optgroup>' : '') + '</select>' +
      '<div style="display:flex;gap:8px;margin-top:14px"><button class="btn primary" id="lkOne" type="button">ربط وتسجيل كمحوَّل</button><button class="btn ghost" data-close type="button">إلغاء</button></div></div>', true);
    $('#lkOne').onclick = async () => {
      const id = $('#lkSel').value, t = (S.data || []).find(x => x.id === id); if (!t) return;
      const b = $('#lkOne'); b.disabled = true; b.textContent = 'جارٍ الربط…';
      try { await doLink(m, t, true); closeModal(); afterLink(1); } catch (e) { b.disabled = false; b.textContent = 'ربط وتسجيل كمحوَّل'; toast(e.message, true); }
    };
  }
  function decorate() {
    const box = $('#mList'); if (!box || !isOfficer() || !S.mv) return;
    const list = S.mv.list || [], byId = {}; list.forEach(m => byId[m.id] = m);
    const ths = Array.from(box.querySelectorAll('thead th')).map(h => h.textContent.trim()), ri = ths.indexOf('الطلب');
    box.querySelectorAll('tbody tr').forEach(tr => {
      const idc = tr.querySelector('td.mono'), m = idc && byId[idc.textContent.trim()];
      if (!linkable(m) || ri < 0) return;
      const td = tr.children[ri]; if (!td || td.querySelector('[data-lkm]')) return;
      const c = mvCands(m);
      td.innerHTML = '<button class="btn ' + (c.length ? 'primary' : 'ghost') + ' sm" data-lkm="' + esc(m.id) + '" type="button">' + (c.length === 1 ? 'ربط بـ ' + esc(c[0].t.id) : 'ربط بطلب') + '</button>';
    });
    box.querySelectorAll('[data-lkm]').forEach(b => b.onclick = () => { const m = byId[b.dataset.lkm]; m && pickModal(m); });
    const auto = autoList(list);
    if (auto.length && !$('#lkBar')) {
      box.insertAdjacentHTML('afterbegin', '<div class="note info" id="lkBar" style="margin:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span>' + auto.length + ' حوالة مسجلة بدون طلب ووجدنا طلبها بانتظار التحويل.</span><button class="btn primary sm" id="lkAll" type="button">مراجعة وربط</button></div>');
      $('#lkAll').onclick = () => bulkModal(autoList(S.mv.list || []));
    }
  }
  function hook() {
    if (typeof window.drawMoves !== 'function' || window.drawMoves._lk) return !!(window.drawMoves && window.drawMoves._lk);
    const o = window.drawMoves;
    window.drawMoves = function () { const r = o.apply(this, arguments); try { decorate(); } catch (e) {} return r; };
    window.drawMoves._lk = 1; return true;
  }
  if (!hook()) { const iv = setInterval(() => { if (hook()) clearInterval(iv); }, 500); }
})();

/* ===== المراسلة: إرسال الوسائط، تعديل الرسالة (5 دقائق) وحذفها من الطرفين (30 دقيقة) ===== */
(function () {
  var EDIT_MS = 5 * 60 * 1000, DEL_MS = 30 * 60 * 1000, MAXB = 8 * 1024 * 1024;
  var URLS = {}, ST = { file: null, edit: null, key: '' }, Q = [], qBusy = false;
  var SV = function (p) { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
  var IC = {
    clip: SV('<path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"/>'),
    file: SV('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
    play: SV('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>'),
    aud: SV('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
    del: SV('<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>'),
    x: SV('<path d="M6 6l12 12M18 6L6 18"/>'),
    mic: SV('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
    pl: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    pa: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
  };
  var EXT = { pdf: 'application/pdf', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', amr: 'audio/amr',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', doc: 'application/msword', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel', csv: 'text/csv', txt: 'text/plain',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
  var ACCEPT = 'image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt';
  function dur(n) { n = Math.max(0, Math.round(Number(n) || 0)); return n ? Math.floor(n / 60) + ':' + ('0' + n % 60).slice(-2) : 'رسالة صوتية'; }
  function tm(at) { try { return chatTime(at); } catch (e) { return ''; } }
  function sz(n) { n = Number(n) || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' م.ب' : Math.max(1, Math.round(n / 1024)) + ' ك.ب'; }
  function fic(m) { m = m || ''; return /^video\//.test(m) ? IC.play : /^audio\//.test(m) ? IC.aud : IC.file; }
  function typ(m) { m = m || ''; return /^video\//.test(m) ? 'فيديو' : /^audio\//.test(m) ? 'صوت' : /pdf/.test(m) ? 'PDF' : /sheet|excel|csv/.test(m) ? 'Excel' : /word/.test(m) ? 'Word' : /^image\//.test(m) ? 'صورة' : 'ملف'; }
  function kindNow() { var D = window.dmApi && dmApi.st(); if (D && D.mode === 'd' && D.open) return 'd'; if (typeof S !== 'undefined' && S.chat && S.chat.branch) return 'c'; return ''; }
  function convKey() { var k = kindNow(); return k === 'd' ? 'd:' + dmApi.st().open : k === 'c' ? 'c:' + S.chat.branch : ''; }
  function list(k) { return k === 'd' ? (dmApi.st().msgs || []) : ((S.chat && S.chat.msgs) || []); }
  function reload(k) { return k === 'd' ? dmApi.load(false) : chatLoad(false); }

  window.msgBubble = function (m, k) {
    var who = k === 'c' && !m.mine && m.by ? '<span class="who">' + esc(m.by) + '</span>' : '';
    if (m.deleted) return '<div class="cm del' + (m.mine ? ' me' : '') + '">' + who + '<span class="cm-del">' + IC.del + (m.mine ? 'حذفت هذه الرسالة' : 'حُذفت هذه الرسالة') + '</span><small class="num">' + tm(m.at) + '</small></div>';
    var md = '';
    if (m.media) {
      var key = k + ':' + m.id, mm = m.media.mime || '';
      md = /^audio\//.test(mm)
        ? '<div class="cm-au" data-mk="' + k + '" data-aid="' + esc(m.id) + '"><button type="button" class="cm-pl" aria-label="تشغيل">' + IC.pl + '</button><span class="cm-wv"><i></i></span><small class="num">' + dur(m.media.dur) + '</small></div>'
        : /^image\//.test(mm)
        ? '<button type="button" class="cm-img" data-mk="' + k + '" data-mid="' + esc(m.id) + '" aria-label="عرض الصورة">' + (URLS[key] ? '<img src="' + URLS[key] + '" alt="">' : '<span class="cm-ph"><span class="spin"></span></span>') + '</button>'
        : '<button type="button" class="cm-fi" data-mk="' + k + '" data-mid="' + esc(m.id) + '"><span class="cm-fic">' + fic(mm) + '</span><span class="cm-fn"><b>' + esc(m.media.name) + '</b><small>' + typ(mm) + ' · ' + sz(m.media.size) + '</small></span></button>';
    } else if (m.wait && m.fname) md = '<span class="cm-fi"><span class="cm-fic">' + fic(m.fmime) + '</span><span class="cm-fn"><b>' + esc(m.fname) + '</b><small>جارٍ الرفع…</small></span></span>';
    var more = m.mine && !m.wait && m.id && Date.now() - (Number(m.at) || 0) < DEL_MS ? '<button type="button" class="cm-more" data-mk="' + k + '" data-mm="' + esc(m.id) + '" aria-label="خيارات الرسالة">⋮</button>' : '';
    var meta = tm(m.at) + (m.edited ? ' · عُدّلت' : '') + (m.mine ? (m.wait ? ' · جارٍ الإرسال' : m.read ? ' · قُرئت' : ' · أُرسلت') : '');
    return '<div class="cm' + (m.mine ? ' me' : '') + (m.wait ? ' wait' : '') + (md ? ' has-m' : '') + '">' + more + who + md + (m.text ? '<span class="cm-t">' + esc(m.text) + '</span>' : '') + '<small class="num">' + meta + '</small></div>';
  };
  function b64toUrl(r) {
    var s = atob(r.data), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return URL.createObjectURL(new Blob([u], { type: r.mime }));
  }
  async function getUrl(k, id) {
    var key = k + ':' + id; if (URLS[key]) return URLS[key];
    var r = await call('msgFile', S.token, k, id);
    URLS[key] = b64toUrl(r); URLS[key + ':n'] = r.name; URLS[key + ':m'] = r.mime;
    return URLS[key];
  }
  function pump() {
    if (qBusy || !Q.length) return; qBusy = true;
    var j = Q.shift();
    getUrl(j.k, j.id).then(function (u) {
      document.querySelectorAll('.cm-img[data-mk="' + j.k + '"][data-mid="' + j.id + '"]').forEach(function (b) {
        var im = new Image(); im.alt = ''; im.onload = function () { var c = $('#chB'); if (c && j.stick) c.scrollTop = c.scrollHeight; }; im.src = u; b.innerHTML = ''; b.appendChild(im);
      });
    }).catch(function () {
      document.querySelectorAll('.cm-img[data-mk="' + j.k + '"][data-mid="' + j.id + '"] .cm-ph').forEach(function (p) { p.innerHTML = IC.file; });
    }).then(function () { qBusy = false; pump(); });
  }
  window.msgAfter = function (box, stick) {
    box.querySelectorAll('.cm-img .cm-ph').forEach(function (p) {
      var b = p.parentNode, k = b.dataset.mk, id = b.dataset.mid;
      if (!Q.some(function (x) { return x.k === k && x.id === id; })) Q.push({ k: k, id: id, stick: stick });
    });
    pump();
    try { auPaint(); } catch (e) {}
  };
  /* رسائل المراسلة مع الفروع بنفس العرض */
  function chatDraw2(t) {
    var e = $('#chB'); if (!e || !S.chat || !S.chat.branch) return;
    var n = e.scrollHeight - e.scrollTop - e.clientHeight < 60, a = (S.chat.msgs || []).concat(S.chat.out || []), s = S.chat._n || 0, r = '';
    S.chat._n = a.length;
    e.innerHTML = a.length ? a.map(function (i) { var u = ''; try { u = chatDay(i.at); } catch (x) {} var o = u !== r ? '<div class="chat-day">' + esc(dayLabel(u)) + '</div>' : ''; r = u; return o + msgBubble(i, 'c'); }).join('')
      : '<div class="chat-e">' + (chatRole() === 'b' ? 'اكتب ملاحظتك أو استفسارك لمسؤول التحويلات، وتصله فوراً.' : 'لا توجد رسائل مع هذا الفرع بعد.') + '</div>';
    var st = t || n || a.length !== s; st && (e.scrollTop = e.scrollHeight);
    msgAfter(e, st);
  }
  function openMedia(k, id) {
    var m = list(k).find(function (x) { return x.id === id; }), md = m && m.media; if (!md) return;
    var key = k + ':' + id;
    var show = function (u) {
      var mm = md.mime || '', body = /^image\//.test(mm) ? '<img src="' + u + '" alt="">' : /^video\//.test(mm) ? '<video src="' + u + '" controls playsinline style="width:100%;max-height:70vh;border-radius:12px;background:#000"></video>' : /^audio\//.test(mm) ? '<audio src="' + u + '" controls style="width:100%"></audio>' : '<div class="note info">' + typ(mm) + ' — ' + sz(md.size) + '. نزّله لفتحه.</div>';
      openModal('<div class="sh-head"><div style="min-width:0"><h3>' + typ(mm) + '</h3><div class="m">' + esc(md.name) + '</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div><div class="sh-body viewer">' + body + '<div class="acts"><a class="btn primary" href="' + u + '" download="' + esc(md.name) + '">تنزيل الملف</a><button class="btn ghost" data-close type="button">رجوع</button></div></div>');
    };
    if (URLS[key]) return show(URLS[key]);
    toast('جارٍ تحميل المرفق…');
    getUrl(k, id).then(function (u) { $('#toast') && ($('#toast').hidden = true); show(u); }).catch(function (e) { toast(e.message, true); });
  }
  function menu(k, id) {
    var m = list(k).find(function (x) { return x.id === id; }); if (!m || m.deleted) return;
    var age = Date.now() - (Number(m.at) || 0), canE = age < EDIT_MS, canD = age < DEL_MS;
    if (!canD) return toast('انتهت مدة الحذف — يُسمح بالحذف خلال 30 دقيقة من الإرسال.', true);
    var left = function (ms) { var mn = Math.max(1, Math.ceil((ms - age) / 60000)); return mn === 1 ? 'دقيقة' : mn === 2 ? 'دقيقتان' : mn + (mn <= 10 ? ' دقائق' : ' دقيقة'); };
    var pv = m.text ? m.text.slice(0, 70) : (m.media ? m.media.name : '');
    openModal('<div class="sh-head"><div style="min-width:0"><h3>خيارات الرسالة</h3><div class="m">' + esc(pv) + '</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div><div class="sh-body"><div class="mm-acts">' +
      (canE ? '<button class="btn ghost" id="mmEd" type="button">تعديل الرسالة<small>متبقٍ ' + left(EDIT_MS) + '</small></button>' : '<div class="note" style="font-size:12.5px">انتهت مدة التعديل (5 دقائق من الإرسال).</div>') +
      '<button class="btn danger" id="mmDel" type="button">حذف من الطرفين<small>متبقٍ ' + left(DEL_MS) + '</small></button></div></div>', true);
    var ed = $('#mmEd'); ed && (ed.onclick = function () { closeModal(); startEdit(k, m); });
    var dl = $('#mmDel');
    dl.onclick = async function () {
      if (!dl.dataset.ok) { dl.dataset.ok = 1; dl.innerHTML = 'تأكيد الحذف — تختفي عند الطرفين'; return; }
      dl.disabled = true; dl.textContent = 'جارٍ الحذف…';
      try { await call('msgDelete', S.token, k, id); closeModal(); m.deleted = 1; m.text = ''; m.media = null; k === 'd' ? dmApi.draw() : chatDraw2(); reload(k); }
      catch (e) { closeModal(); toast(e.message, true); }
    };
  }
  function bar(html, id) {
    var f = document.querySelector('#chat .chat-f'); if (!f) return null;
    var o = $('#' + id); o && o.remove();
    f.insertAdjacentHTML('beforebegin', '<div class="ch-bar" id="' + id + '">' + html + '</div>');
    return $('#' + id);
  }
  function clearEdit() { ST.edit = null; var b = $('#chEd'); b && b.remove(); var s = $('#chS'); s && (s.textContent = 'إرسال'); }
  function clearFile() { ST.file = null; var b = $('#chFp'); b && b.remove(); }
  function startEdit(k, m) {
    clearFile(); ST.edit = { k: k, id: m.id, at: Number(m.at) || 0 };
    var b = bar('<span class="cm-fic">✎</span><b>تعديل الرسالة</b><button type="button" id="chEdX" aria-label="إلغاء التعديل">' + IC.x + '</button>', 'chEd');
    b && ($('#chEdX').onclick = function () { clearEdit(); var t = $('#chT'); t && (t.value = ''); });
    var t = $('#chT'), s = $('#chS'); s && (s.textContent = 'حفظ');
    if (t) { t.value = m.text || ''; try { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } catch (e) {} }
  }
  function readAny(f) {
    return new Promise(function (ok, no) {
      var ext = String(f.name || '').split('.').pop().toLowerCase(), mime = f.type || EXT[ext] || '';
      if (/^image\//.test(mime) && !/gif/.test(mime)) return readFile(f).then(function (r) { r.size = Math.floor(r.data.length * 3 / 4); ok(r); }, no);
      if (f.size > MAXB) return no(new Error('حجم الملف أكبر من 8 ميجابايت' + (/^video\//.test(mime) ? ' — أرسل مقطعاً أقصر.' : '.')));
      if (!mime) return no(new Error('نوع الملف غير مدعوم. المسموح: صور، فيديو، صوت، PDF، Word، Excel.'));
      f.arrayBuffer().then(function (a) { ok({ name: f.name, mime: mime, data: b64(a), size: f.size }); }, function () { no(new Error('تعذّرت قراءة الملف.')); });
    });
  }
  async function pick(input) {
    var f = input.files && input.files[0]; input.value = ''; if (!f) return;
    clearEdit();
    try {
      var r = await readAny(f); ST.file = r;
      var th = /^image\//.test(r.mime) ? '<img src="data:' + r.mime + ';base64,' + r.data + '" alt="">' : '<span class="cm-fic">' + fic(r.mime) + '</span>';
      var b = bar(th + '<b>' + esc(r.name) + '</b><small class="num">' + sz(r.size) + '</small><button type="button" id="chFpX" aria-label="إزالة المرفق">' + IC.x + '</button>', 'chFp');
      b && ($('#chFpX').onclick = clearFile);
      var t = $('#chT'); t && (t.placeholder = 'أضف تعليقاً (اختياري)…');
      try { t && !IS_PHONE && t.focus(); } catch (e) {}
    } catch (e) { toast(e.message, true); }
  }
  async function doEdit() {
    var e = ST.edit, t = $('#chT'); if (!e || !t) return;
    var tx = t.value.trim(), s = $('#chS');
    if (Date.now() - e.at > EDIT_MS) { clearEdit(); t.value = ''; return toast('انتهت مدة التعديل — يُسمح بالتعديل خلال 5 دقائق من الإرسال.', true); }
    s && (s.disabled = true);
    try { await call('msgEdit', S.token, e.k, e.id, tx); clearEdit(); t.value = ''; t.style.height = ''; reload(e.k); }
    catch (x) { toast(x.message, true); if (/انتهت|محذوفة/.test(x.message)) { clearEdit(); t.value = ''; } }
    s && (s.disabled = false);
  }
  async function doFile() {
    var f = ST.file, t = $('#chT'), k = kindNow(); if (!f || !k) return;
    var tx = t ? t.value.trim() : '', p = { at: Date.now(), text: tx, mine: true, wait: true, fname: f.name, fmime: f.mime };
    clearFile(); t && (t.value = '', t.style.height = '', t.placeholder = 'اكتب رسالتك…');
    if (k === 'c') {
      var br = S.chat.branch; S.chat.out.push(p); chatDraw2(true);
      try { var o = await call('chatSend', S.token, br, tx, f); if (!S.chat || S.chat.branch !== br) return; S.chat.out = S.chat.out.filter(function (d) { return d !== p; }); S.chatUn = o.unread; S.chat.msgs = o.msgs; try { vcPut('chat', br, o.msgs); } catch (x) {} chatDraw2(true); }
      catch (x) { toast(x.message, true); if (S.chat) { S.chat.out = S.chat.out.filter(function (d) { return d !== p; }); chatDraw2(true); } }
    } else {
      var D = dmApi.st(), u = D.open; D.msgs = (D.msgs || []).concat([p]); dmApi.draw(true);
      try { var r = await call('dmSend', S.token, u, tx, f); if (D.open === u) { D.msgs = r.msgs; dmApi.draw(true); } }
      catch (x) { toast(x.message, true); D.msgs = (D.msgs || []).filter(function (m) { return m !== p; }); dmApi.draw(); }
    }
  }
  function ensure() {
    var c = $('#chat'); if (!c) return;
    var k = convKey(); if (k !== ST.key) { ST.key = k; ST.file = null; ST.edit = null; REC && recEnd(); }
    var f = c.querySelector('.chat-f'); if (!f || f.querySelector('#chA')) return;
    f.insertAdjacentHTML('afterbegin', '<button type="button" id="chA" aria-label="إرفاق صورة أو ملف" title="إرفاق صورة أو فيديو أو ملف">' + IC.clip + '</button><input type="file" id="chAF" hidden accept="' + ACCEPT + '">');
    var sb = f.querySelector('#chS'); sb && sb.insertAdjacentHTML('beforebegin', '<button type="button" id="chM" aria-label="تسجيل رسالة صوتية" title="تسجيل رسالة صوتية">' + IC.mic + '</button>');
    $('#chA').onclick = function () { $('#chAF').click(); };
    $('#chAF').onchange = function () { pick(this); };
  }
  function hook() {
    if (typeof window.chatDraw !== 'function' || !window.dmApi) return false;
    if (!window.chatDraw._m) { window.chatDraw = chatDraw2; chatDraw2._m = 1; }
    var cc = window.chatClose; if (cc && !cc._m) { window.chatClose = function () { clearEdit(); clearFile(); REC && recEnd(); AU.el && AU.el.pause(); ST.key = ''; return cc.apply(this, arguments); }; window.chatClose._m = 1; }
    return true;
  }
  /* ---------- تشغيل الرسائل الصوتية داخل المحادثة ---------- */
  var AU = { el: null, k: '', id: '' }, MAXREC = 180, REC = null;
  function clk(n) { n = Math.max(0, Math.floor(Number(n) || 0)); return Math.floor(n / 60) + ':' + ('0' + n % 60).slice(-2); }
  function auNodes(k, id) { return document.querySelectorAll('.cm-au[data-mk="' + k + '"][data-aid="' + id + '"]'); }
  function auPaint() {
    document.querySelectorAll('.cm-au.on').forEach(function (n) { if (n.dataset.aid !== AU.id || n.dataset.mk !== AU.k) { n.classList.remove('on'); n.querySelector('.cm-pl').innerHTML = IC.pl; n.querySelector('.cm-wv i').style.width = '0'; } });
    if (!AU.id) return;
    var a = AU.el, play = !!(a && !a.paused), d = a && isFinite(a.duration) ? a.duration : 0, p = d ? Math.min(1, a.currentTime / d) : 0;
    auNodes(AU.k, AU.id).forEach(function (n) {
      n.classList.toggle('on', play || p > 0);
      n.querySelector('.cm-pl').innerHTML = AU.wait ? '<span class="spin"></span>' : play ? IC.pa : IC.pl;
      n.querySelector('.cm-wv i').style.width = (p * 100) + '%';
      if (d && (play || p > 0)) n.querySelector('small').textContent = clk(play ? d - a.currentTime : d);
    });
  }
  async function auToggle(k, id) {
    if (AU.el && AU.k === k && AU.id === id) { AU.el.paused ? AU.el.play().catch(function () {}) : AU.el.pause(); return; }
    if (AU.el) { try { AU.el.pause(); } catch (e) {} AU.el = null; }
    AU.k = k; AU.id = id; AU.wait = true; auPaint();
    try {
      var u = await getUrl(k, id); if (AU.id !== id || AU.k !== k) return;
      var a = new Audio(u); AU.el = a; AU.wait = false;
      a.ontimeupdate = a.onplay = a.onpause = a.onloadedmetadata = auPaint;
      a.onended = function () { a.currentTime = 0; auPaint(); };
      await a.play();
    } catch (e) { AU.wait = false; AU.id = ''; auPaint(); toast(e && e.message ? e.message : 'تعذّر تشغيل التسجيل.', true); }
    AU.wait = false; auPaint();
  }
  function auSeek(n, x) {
    if (!AU.el || n.dataset.aid !== AU.id || !isFinite(AU.el.duration)) return;
    var r = n.querySelector('.cm-wv').getBoundingClientRect(), f = Math.min(1, Math.max(0, (r.right - x) / r.width));
    AU.el.currentTime = f * AU.el.duration; auPaint();
  }
  /* ---------- تسجيل رسالة صوتية (WAV أحادي 16 كيلوهرتز: يعمل على كل الأجهزة) ---------- */
  function wav(chunks, rate) {
    var total = 0; chunks.forEach(function (c) { total += c.length; });
    var out = 16000, ratio = rate / out, len = Math.floor(total / ratio), buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf);
    var all = new Float32Array(total), o = 0; chunks.forEach(function (c) { all.set(c, o); o += c.length; });
    var w = function (p, s) { for (var i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, out, true); v.setUint32(28, out * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, len * 2, true);
    var peak = 0; for (var j = 0; j < total; j++) { var q = Math.abs(all[j]); q > peak && (peak = q); }
    var g = peak > 0 && peak < .5 ? Math.min(4, .9 / peak) : 1;
    for (var i = 0; i < len; i++) {
      var a = Math.floor(i * ratio), b = Math.min(total, Math.floor((i + 1) * ratio)), sum = 0;
      for (var k = a; k < b; k++) sum += all[k];
      var sm = Math.max(-1, Math.min(1, (b > a ? sum / (b - a) : 0) * g));
      v.setInt16(44 + i * 2, sm < 0 ? sm * 0x8000 : sm * 0x7fff, true);
    }
    return buf;
  }
  function recEnd() {
    var r = REC; if (!r) return null; REC = null;
    clearInterval(r.timer);
    try { r.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { r.pr.disconnect(); r.src.disconnect(); r.ctx.close(); } catch (e) {}
    var b = $('#chRec'); b && b.remove(); var m = $('#chM'); m && m.classList.remove('on');
    return r;
  }
  async function recStart() {
    if (REC) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return toast('التسجيل الصوتي يحتاج تحديث التطبيق على هذا الجهاز.', true);
    clearEdit(); clearFile();
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { return toast(/NotAllowed|Permission|Security|denied/i.test((e && e.name) + ' ' + (e && e.message)) ? 'اسمح للتطبيق باستخدام المايكروفون من إعدادات الجهاز، ثم حاول مرة أخرى.' : /NotFound|DevicesNotFound/i.test(e && e.name) ? 'لا يوجد مايكروفون متصل بهذا الجهاز.' : 'تعذّر تشغيل المايكروفون.', true); }
    var AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(), src = ctx.createMediaStreamSource(stream), pr = ctx.createScriptProcessor(4096, 1, 1);
    REC = { stream: stream, ctx: ctx, src: src, pr: pr, chunks: [], n: 0, rate: ctx.sampleRate, t0: Date.now(), timer: null };
    var rr = REC;
    pr.onaudioprocess = function (ev) { if (REC !== rr) return; var d = ev.inputBuffer.getChannelData(0); rr.chunks.push(new Float32Array(d)); rr.n += d.length; };
    src.connect(pr); pr.connect(ctx.destination);
    try { await ctx.resume(); } catch (e) {}
    var b = bar('<span class="rec-dot"></span><b class="num" id="recT">0:00</b><small>جارٍ التسجيل — اضغط «إرسال» عند الانتهاء</small><button type="button" id="recX" aria-label="إلغاء التسجيل">' + IC.x + '</button>', 'chRec');
    b && ($('#recX').onclick = function () { recEnd(); });
    var m = $('#chM'); m && m.classList.add('on');
    rr.timer = setInterval(function () {
      var sec = (Date.now() - rr.t0) / 1000, t = $('#recT'); t && (t.textContent = clk(sec));
      if (sec >= MAXREC) { toast('وصلت للحد الأقصى للتسجيل (3 دقائق) — أُرسل التسجيل.'); recStop(); }
    }, 250);
  }
  function recStop() {
    var r = recEnd(); if (!r) return;
    var secs = r.n / r.rate;
    if (secs < 1) return toast('التسجيل قصير جداً — اضغط المايكروفون وتكلم ثم اضغط «إرسال».', true);
    var buf = wav(r.chunks, r.rate);
    ST.file = { name: 'رسالة صوتية.wav', mime: 'audio/wav', data: b64(buf), size: buf.byteLength, dur: Math.round(secs) };
    doFile();
  }
  window.msgRec = { start: recStart, stop: recStop, cancel: recEnd, on: function () { return !!REC; } };
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (t.closest && t.closest('#chS') && REC) { ev.preventDefault(); ev.stopImmediatePropagation(); recStop(); return; }
    if (t.closest && t.closest('#chS') && (ST.edit || ST.file)) { ev.preventDefault(); ev.stopImmediatePropagation(); ST.edit ? doEdit() : doFile(); return; }
    if (t.closest && t.closest('#chM')) { ev.preventDefault(); REC ? recStop() : recStart(); return; }
    var au = t.closest && t.closest('.cm-au');
    if (au) { ev.preventDefault(); if (t.closest('.cm-wv')) auSeek(au, ev.clientX); else auToggle(au.dataset.mk, au.dataset.aid); return; }
    var mm = t.closest && t.closest('[data-mm]'); if (mm) { ev.preventDefault(); menu(mm.dataset.mk, mm.dataset.mm); return; }
    var md = t.closest && t.closest('.cm-img[data-mid],.cm-fi[data-mid]'); if (md && md.closest('#chat')) { ev.preventDefault(); openMedia(md.dataset.mk, md.dataset.mid); }
  }, true);
  document.addEventListener('keydown', function (ev) {
    if (ev.target && ev.target.id === 'chT' && ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && (ST.edit || ST.file)) {
      var ph = false; try { ph = IS_PHONE; } catch (e) {}
      if (ph) return;
      ev.preventDefault(); ev.stopImmediatePropagation(); ST.edit ? doEdit() : doFile();
    }
  }, true);
  function start() {
    if (!hook()) { var iv = setInterval(function () { if (hook()) clearInterval(iv); }, 400); }
    var q = 0; new MutationObserver(function () { if (!q) { q = 1; requestAnimationFrame(function () { q = 0; ensure(); }); } }).observe(document.body, { childList: true, subtree: true });
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();

/* ===== مجلد الإيصالات التلقائي (برنامج ويندوز): كل إيصال يُحفظ في المجلد يُسحب ويُطابق ويُسجّل ===== */
(function () {
  function isApp() { return !!(window.flutter_inappwebview && typeof window.flutter_inappwebview.callHandler === 'function'); }
  function nat() { return window.flutter_inappwebview.callHandler.apply(window.flutter_inappwebview, arguments); }
  var IB = { ok: false, dirs: [], on: false, open: false, busy: false, again: false, seen: {}, path: {}, last: null };
  var AUTO_K = 'tamm_inbox_auto';
  function auto() { try { return localStorage.getItem(AUTO_K) !== '0'; } catch (e) { return true; } }
  function can() { try { return !!(S.token && isOfficer()); } catch (e) { return false; } }
  /* الميزة تعمل فقط في برنامج ويندوز الذي يدعمها (يُعلن ذلك بعد اكتمال فتح الصفحة)، ولا يُستدعى التطبيق أبداً أثناء الفتح */
  function caps() { return !!(window.__tammCaps && window.__tammCaps.inbox === true); }
  var TRY_K = 'tamm_inbox_try';
  function tripped() { try { return !!localStorage.getItem(TRY_K); } catch (e) { return false; } }
  function e2(s) { return esc(s); }
  function ago(t) { var s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'قبل لحظات' : s < 3600 ? 'قبل ' + Math.round(s / 60) + ' د' : 'قبل ' + Math.round(s / 3600) + ' س'; }
  async function status() {
    if (!isApp() || !caps() || IB.blocked) return;
    try {
      var r = await nat('inboxStatus');
      IB.ok = !!(r && r.ok); IB.dirs = (r && r.dirs) || [];
      IB.on = IB.ok && IB.dirs.some(function (d) { return d.exists; });
    } catch (e) { IB.ok = false; }
    paint();
  }
  function paint() {
    var host = $('#ibBar');
    var inMatch = false; try { inMatch = S.view === 'match'; } catch (e) {}
    if (!inMatch || !(IB.ok || IB.blocked) || !can()) { host && host.remove(); return; }
    if (!host) { var d = $('#drop'); if (!d) return; d.insertAdjacentHTML('afterend', '<div class="ib-bar" id="ibBar"></div>'); host = $('#ibBar'); }
    if (IB.blocked) {
      host.className = 'ib-bar off';
      host.innerHTML = '<div class="ib-top"><span class="ib-tx"><b>السحب التلقائي من المجلدات متوقف</b><small>أُوقف احتياطاً بعد إغلاق مفاجئ للبرنامج. اسحب الإيصالات يدوياً، أو أعد تشغيله.</small></span><button class="btn ghost sm" id="ibRetry" type="button">إعادة التشغيل</button></div>';
      $('#ibRetry').onclick = function () { try { localStorage.removeItem(TRY_K); } catch (e) {} IB.blocked = false; boot(); };
      return;
    }
    var FOLD = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
    var D = IB.dirs || [], miss = D.filter(function (d) { return !d.exists; }).length, subs = D.reduce(function (a, d) { return a + (d.exists ? d.subs || 0 : 0); }, 0);
    if (!D.length) {
      host.className = 'ib-bar off';
      host.innerHTML = '<div class="ib-top"><span class="ib-ic">' + FOLD + '</span><span class="ib-tx"><b>السحب التلقائي من مجلدات هذا الكمبيوتر</b><small>اختر المجلد الذي تحفظ فيه إيصالات الراجحي — أو المجلد الرئيسي الذي فيه مجلد لكل فرع. الإيصالات السابقة فيه لا تُسحب، وكل إيصال جديد يُحفظ بعدها يُسحب هنا ويُطابق تلقائياً.</small></span><button class="btn primary sm" id="ibPick" type="button">اختيار مجلد</button></div>';
    } else {
      host.className = 'ib-bar on' + (miss === D.length ? ' warn' : '');
      var cw = function (n, one, two, few, many) { return n === 1 ? one : n === 2 ? two : n + (n <= 10 ? few : many); };
      var sum = cw(D.length, 'مجلداً واحداً', 'مجلدين', ' مجلدات', ' مجلداً') + (subs ? ' وبداخلها ' + cw(subs, 'مجلد فرعي', 'مجلدان فرعيان', ' مجلدات فرعية', ' مجلداً فرعياً') : '') + (miss ? ' — ' + cw(miss, 'واحد', 'اثنان', '', '') + ' غير موجود' : '');
      host.innerHTML = '<div class="ib-top"><span class="ib-ic">' + FOLD + '</span><span class="ib-tx"><b>السحب التلقائي مفعّل' + (IB.busy ? ' — <span class="spin"></span> جارٍ السحب…' : '') + '</b><small>يراقب ' + sum + '</small>' +
        (IB.last ? '<small>آخر سحب ' + ago(IB.last.t) + ': ' + IB.last.n + ' إيصال' + (IB.last.done ? ' — سُجّل ' + IB.last.done + ' تلقائياً' : '') + (IB.last.rev ? ' — ' + IB.last.rev + ' للمراجعة' : '') + (IB.last.dup ? ' — ' + IB.last.dup + ' مرفوع مسبقاً' : '') + '</small>' : '') + '</span>' +
        '<label class="ib-sw" title="الإيصالات المطابقة للطلب (المورد والمبلغ والفرع) تُسجّل وتوزّع على الفروع بدون ضغط «اعتماد»"><input type="checkbox" id="ibAuto"' + (auto() ? ' checked' : '') + '><span>اعتماد المطابق تلقائياً</span></label>' +
        '<button class="btn ghost sm" id="ibLog" type="button">سجل الجلب</button><button class="btn ghost sm" id="ibList" type="button">المجلدات ' + (IB.open ? '▴' : '▾') + '</button><button class="btn primary sm" id="ibPick" type="button">+ إضافة مجلد</button></div>' +
        (IB.open ? '<div class="ib-list">' + D.map(function (d, i) { return '<div class="ib-row' + (d.exists ? '' : ' miss') + '"><span class="ib-p" dir="ltr" title="' + e2(d.path) + '">' + e2(d.path) + '</span><small>' + (d.exists ? (d.subs ? 'ومجلداته الفرعية (' + d.subs + ')' : '') : 'غير موجود') + '</small><select class="field sm ib-k" data-ibk="' + i + '" aria-label="نوع المجلد"><option value="">إيصالات الموردين والحوالات</option><option value="bill"' + (window.ibKind && ibKind(d.path) === 'bill' ? ' selected' : '') + '>إقامات وفواتير (اسم الملف عنوان)</option></select><button type="button" class="ib-x" data-ibx="' + i + '" aria-label="إزالة المجلد">×</button></div>'; }).join('') +
          '<div class="ib-note">يُسحب فقط ما يُحفظ بعد إضافة المجلد — الإيصالات السابقة فيه تبقى كما هي. يشمل المجلدات التي بداخله مباشرة (مثل مجلد لكل فرع). الإيصال يبقى في مجلده كما هو بعد التسجيل، ولا يُسحب مرة ثانية.</div><button class="btn ghost sm" id="ibOff" type="button">إيقاف السحب وإزالة كل المجلدات</button></div>' : '');
      $('#ibAuto').onchange = function () { try { localStorage.setItem(AUTO_K, this.checked ? '1' : '0'); } catch (e) {} toast(this.checked ? 'الإيصالات المطابقة تُسجّل تلقائياً' : 'الإيصالات تُسحب وتنتظر ضغطك «اعتماد وتسجيل»'); };
      $('#ibList').onclick = function () { IB.open = !IB.open; paint(); };
      $('#ibLog').onclick = logOpen;
      host.querySelectorAll('[data-ibk]').forEach(function (s) { s.onchange = function () { var d = D[Number(s.dataset.ibk)]; if (!d || !window.ibKindSet) return; ibKindSet(d.path, s.value); toast(s.value === 'bill' ? 'المجلد صار للإقامات والفواتير — اسم الملف يصير عنوان الإيصال' : 'المجلد صار لإيصالات الموردين والحوالات'); }; });
      host.querySelectorAll('[data-ibx]').forEach(function (b) { b.onclick = async function () { var d = D[Number(b.dataset.ibx)]; if (!d) return; try { await nat('inboxRemove', d.path); } catch (e) {} await status(); toast('أُزيل المجلد من السحب التلقائي'); }; });
      var off = $('#ibOff'); off && (off.onclick = async function () { if (!off.dataset.ok) { off.dataset.ok = 1; off.textContent = 'تأكيد الإيقاف'; return; } try { await nat('inboxRemove', ''); } catch (e) {} IB.open = false; await status(); toast('أُوقف السحب التلقائي'); });
    }
    $('#ibPick').onclick = async function () {
      var b = this; busy(b, true, '…');
      try { var r = await nat('inboxPick'); if (r && r.error) toast(r.error, true); else if (r && !r.cancel) toast('أُضيف المجلد' + (r.skipped ? ' — تُرك ' + r.skipped + ' إيصال سابق فيه، ويُسحب فقط ما يُحفظ من الآن' : ' — يُسحب منه كل إيصال يُحفظ من الآن')); } catch (e) { toast('تعذّر فتح اختيار المجلد.', true); }
      busy(b, false); await status(); IB.on && tick();
    };
  }
  /* الإيصال المسجَّل يبقى في مجلده كما هو (مجلد كل فرع يبقى أرشيفه)، ويُحفظ هنا أنه سُحب حتى لا يُسحب مرة أخرى */
  /* سجل الجلب: كل ملف سُحب من المجلدات وحالته وسببها (محفوظ على هذا الكمبيوتر) */
  var LOG_K = 'tamm_inbox_log', LOG = null; IB.src = {};
  function logAll() { if (!LOG) { try { LOG = JSON.parse(localStorage.getItem(LOG_K) || '[]'); } catch (e) { LOG = []; } Array.isArray(LOG) || (LOG = []); } return LOG; }
  function logSave() { try { var L = logAll(); L.length > 500 && L.splice(0, L.length - 500); localStorage.setItem(LOG_K, JSON.stringify(L)); } catch (e) {} }
  function logSet(h, path, st, x) {
    var L = logAll(), it = null;
    for (var i = L.length - 1; i >= 0; i--) if (L[i].h === h) { it = L[i]; break; }
    if (!it) { var p = String(path || ''), k = Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/')); it = { h: h, t: Date.now(), name: k >= 0 ? p.slice(k + 1) : p, dir: k >= 0 ? p.slice(0, k) : '' }; L.push(it); }
    it.st = st; it.x = String(x || '').slice(0, 220); it.u = Date.now();
  }
  function logOf(r) {
    if (r.result === 'done') return ['ok', r.requestId ? 'سُجّل على الطلب ' + r.requestId : 'سُجّل في حوالات الفرع (بدون طلب)'];
    if (r.status === 'dup') return ['dup', 'مكرر: نفس إيصال سبق سحبه أو رفعه — لم يُسجّل مرة ثانية'];
    if (r.result) return ['bad', 'رُفض: ' + r.result];
    if (r.status === 'unread') return ['bad', 'تعذّرت قراءة بيانات الإيصال — راجعه في «مطابقة الإيصالات»'];
    if (r.status === 'none') return ['wait', 'لا يوجد طلب مطابق — ينتظر مراجعتك'];
    if (r.status === 'check') return ['wait', 'يحتاج مراجعة' + (r.why && r.why.length ? ': ' + r.why.join('، ') : '')];
    if (r.status === 'ok') return ['wait', 'مطابق للطلب ' + (r.requestId || '') + ' — ينتظر الاعتماد'];
    if (r.status === 'in') return ['wait', 'حوالة واردة — تنتظر الاعتماد'];
    if (r.status === 'pair') return ['wait', 'الطرف الثاني لتحويل بين فرعين'];
    return ['wait', 'ينتظر المراجعة'];
  }
  function logSync() {
    var ch = false;
    var cnt = {};
    (S.rc || []).forEach(function (r) {
      if (!r.hash || !IB.src[r.hash]) return;
      var k = cnt[r.hash] = (cnt[r.hash] || 0) + 1, path = IB.src[r.hash][k - 1]; if (!path) return;
      var o = logOf(r); logSet(r.hash + '#' + k, path, o[0], o[1]); ch = true;
    });
    ch && logSave();
  }
  function logOpen() {
    var L = logAll().slice().reverse(), q = '', f = '';
    var NM = { ok: 'سُجّل', dup: 'مكرر', wait: 'ينتظر', bad: 'لم يُسجّل' };
    function dt(t) { var d = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
    function body() {
      var R = L.filter(function (x) { return (!f || x.st === f) && (!q || (x.name + ' ' + x.dir + ' ' + x.x).toLowerCase().indexOf(q) >= 0); });
      return R.length ? R.slice(0, 300).map(function (x) { return '<div class="ibl-r"><span class="ibl-s ' + e2(x.st) + '">' + (NM[x.st] || '') + '</span><div class="ibl-m"><b dir="auto">' + e2(x.name) + '</b><small>' + e2(x.x) + '</small><small class="ibl-d"><span dir="ltr">' + e2(x.dir) + '</span> · <span class="num">' + dt(x.t) + '</span></small></div></div>'; }).join('') : '<div class="empty"><b>لا توجد ملفات بهذه التصفية</b></div>';
    }
    function chips() { return [['', 'الكل'], ['ok', 'سُجّل'], ['wait', 'ينتظر'], ['dup', 'مكرر'], ['bad', 'لم يُسجّل']].map(function (c) { var n = c[0] ? L.filter(function (x) { return x.st === c[0]; }).length : L.length; return '<button type="button" class="chip' + (f === c[0] ? ' on' : '') + '" data-iblf="' + c[0] + '">' + c[1] + '<span class="c num">' + n + '</span></button>'; }).join(''); }
    openModal('<div class="sh-head"><div><h3>سجل الجلب من المجلدات</h3><div class="m">كل ملف سُحب على هذا الكمبيوتر وحالته — آخر 500 ملف</div></div><button class="x" data-close type="button">×</button></div><div class="sh-body"><input class="field" id="iblQ" type="search" placeholder="بحث باسم الملف أو المجلد أو رقم الطلب…"><div class="chips" id="iblC" style="margin:10px 0"></div><div id="iblL"></div></div>');
    function draw() {
      $('#iblC').innerHTML = chips(); $('#iblL').innerHTML = body();
      document.querySelectorAll('#iblC [data-iblf]').forEach(function (b) { b.onclick = function () { f = b.dataset.iblf; draw(); }; });
    }
    $('#iblQ').oninput = function () { q = this.value.trim().toLowerCase(); $('#iblL').innerHTML = body(); };
    draw();
  }
  window.tammInboxLog = { all: logAll, set: logSet, of: logOf, open: logOpen };
  var DONE_K = 'tamm_inbox_done', DONE = null;
  function fkey(f) { var s = String(f.path).toLowerCase() + '|' + f.size + '|' + f.mtime, h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); }
  function doneSet() { if (!DONE) { DONE = {}; try { (localStorage.getItem(DONE_K) || '').split(',').forEach(function (k) { k && (DONE[k] = 1); }); } catch (e) {} } return DONE; }
  function markDone(k) { if (!k) return; doneSet()[k] = 1; try { IB.nk && IB.nk[k] && MARKQ.push(IB.nk[k]); } catch (e) {} }
  function saveDone() { try { var a = Object.keys(doneSet()); a.length > 40000 && (a = a.slice(-40000)); localStorage.setItem(DONE_K, a.join(',')); } catch (e) {} }
  /* إيصال حذفه مسؤول التحويلات من قائمة المطابقة: يُعلَّم منتهياً فلا يُسحب من المجلد مرة أخرى */
  window.ibDone = function (h) { var k = IB.path[h]; if (!k) return; markDone(k); delete IB.path[h]; saveDone(); };
  async function toFile(f) {
    var r = await nat('inboxRead', f.path); if (!r || !r.ok || !r.data) return null;
    var s = atob(r.data), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return { file: new File([u], r.name, { type: r.mime }), hash: await sha256(u.buffer) };
  }
  /* ===== سحب الإيصالات من المجلد: دفعات متتالية حتى ينتهي كل الجديد، ولا يُترك ملف بسبب خطأ عابر ===== */
  var BATCH = 40, TRIES = {}, MARKQ = [], STALE_T = 0;
  function sk(f) { return f.path + '|' + f.size + '|' + f.mtime; }
  function capsV2() { return !!(window.__tammCaps && window.__tammCaps.inboxV >= 2); }
  function lim(pr, ms) { return Promise.race([pr, new Promise(function (ok, no) { setTimeout(function () { no(new Error('timeout')); }, ms); })]); }
  async function flushMarks() {
    if (!MARKQ.length || !capsV2()) { MARKQ.length = 0; return; }
    var q = MARKQ.splice(0, MARKQ.length);
    try { for (var i = 0; i < q.length; i += 500) await lim(nat('inboxMark', q.slice(i, i + 500)), 20000); } catch (e) {}
  }
  IB.nk = {};
  async function tick() {
    if (!IB.on || !can() || !caps() || IB.blocked) return;
    if (IB.busy) { if (Date.now() - (IB.busyAt || 0) > 15 * 60000) IB.busy = false; else { IB.again = true; return; } }
    IB.busy = true; IB.busyAt = Date.now();
    var more = false, batch = [];
    try {
      var L = (await lim(nat('inboxList'), 60000)) || [];
      var dn = doneSet(), v2 = capsV2();
      /* البرنامج يتعلّم ما انتهى أمره فلا يعيده في القائمة */
      if (v2) { L.forEach(function (f) { if (f.key && dn[fkey(f)]) MARKQ.push(f.key); }); await flushMarks(); }
      var all = L.filter(function (f) { return !IB.seen[sk(f)] && !dn[fkey(f)]; });
      IB.left = all.length;
      /* نسخة ويندوز قديمة ترى أقدم 60 ملفاً فقط: إن كانت كلها منتهية فالجديد محجوب خلفها */
      if (!v2 && L.length >= 60 && !all.length && Date.now() - STALE_T > 6 * 3600000) { STALE_T = Date.now(); toast('مجلد الإيصالات فيه ملفات قديمة كثيرة، ونسخة ويندوز الحالية لا ترى الجديد خلفها. ثبّت نسخة ويندوز الجديدة ليكتمل السحب.', true); }
      var fresh = all.slice(0, BATCH); more = all.length > BATCH;
      if (!fresh.length) return;
      paint();
      var files = [], hs = {};
      for (var i = 0; i < fresh.length; i++) {
        var f = fresh[i], k = sk(f), x = null;
        try { x = await lim(toFile(f), 45000); } catch (e) { x = null; }
        if (!x) {
          /* ملف مقفول أو ما زال يُحفظ: يُعاد في المرة القادمة، وبعد خمس محاولات يُسجَّل تعذّره */
          TRIES[k] = (TRIES[k] || 0) + 1;
          if (TRIES[k] >= 5) { IB.seen[k] = 1; logSet('f:' + fkey(f), f.path, 'bad', 'تعذّرت قراءة الملف من المجلد'); }
          continue;
        }
        IB.seen[k] = 1; batch.push(k);
        try { if (window.ibFileKind && ibFileKind(f.path) === 'bill') { IB.billH = IB.billH || {}; IB.billH[x.hash] = ibTitle(f.path); } } catch (e) {}
        files.push(x.file); IB.path[x.hash] = fkey(f); IB.nk[fkey(f)] = f.key || ''; (IB.src[x.hash] = IB.src[x.hash] || []).push(f.path); hs[x.hash] = 1;
      }
      if (!files.length) { logSave(); return; }
      var tmp = null;
      if (!$('#rcOut')) { tmp = document.createElement('div'); tmp.id = 'rcOut'; tmp.hidden = true; document.body.appendChild(tmp); }
      var before = S.rc.length;
      try { await lim(addReceipts(files), 12 * 60000); }
      catch (e) {
        /* القراءة لم تكتمل: ما لم يدخل القائمة يُعاد سحبه في الدورة القادمة (ثلاث مرات على الأكثر) */
        if (S.rc.length === before) batch.forEach(function (k) { TRIES[k] = (TRIES[k] || 0) + 1; if (TRIES[k] < 3) delete IB.seen[k]; });
        more = true; return;
      }
      finally { tmp && tmp.remove(); }
      var mine = S.rc.filter(function (r) { return hs[r.hash]; });
      if (!mine.length) {
        /* القراءة لم تبدأ (مثلاً تعذّر تحميل قارئ PDF لانقطاع عابر في النت): لا يُعدّ الملف مسحوباً، ويُعاد في الدورة القادمة */
        batch.forEach(function (k) { delete IB.seen[k]; });
        return;
      }
      /* إيصالات مجلد الإقامات والفواتير: سداد فاتورة عنوانه اسم الملف، ولا تُطابق مع طلبات الموردين */
      try { var bl = 0; mine.forEach(function (r) { if (IB.billH && IB.billH[r.hash] && r.status !== 'dup' && !r.result && window.billFromFolder && billFromFolder(r, IB.billH[r.hash])) bl++; }); if (bl) { autoMatch(); } } catch (e) {}
      /* اسم المستفيد يُقرأ من الإيصال قبل التسجيل التلقائي، حتى لا تُسجَّل الحوالة بلا اسم */
      try {
        if (typeof needsName === 'function' && typeof enrichNames === 'function' && mine.some(function (r) { try { return needsName(r); } catch (e) { return false; } })) {
          try { await enrichNames(); } catch (e) {}
          for (var w = 0; w < 240 && S.arBusy; w++) await new Promise(function (ok) { setTimeout(ok, 500); });
        }
      } catch (e) {}
      // ما رُفع سابقاً: يُنقل من المجلد ولا يبقى في القائمة
      var dups = mine.filter(function (r) { return r.status === 'dup'; });
      for (var d = 0; d < dups.length; d++) { markDone(IB.path[dups[d].hash]); delete IB.path[dups[d].hash]; }
      saveDone();
      // تبقى ظاهرة في القائمة بحالة «مرفوع مسبقاً» حتى يُعرف لماذا لم تُسجّل
      var done = 0;
      if (auto()) {
        var ok = mine.filter(function (r) { if (r.status !== 'ok' || !r.include || r.result) return false; try { var q = nmIssue(r); return !q || q.same; } catch (e) { return true; } });
        /* إعداد «اعتماد مباشر للإيصالات بدون طلب»: ما عُرف فرعه ومبلغه وليس له طلب يُسجَّل في حوالات الفرع دون تعميد */
        var direct = false; try { direct = !!(S.settings.pro && S.settings.pro.rcDirect); } catch (e) {}
        if (direct) ok = ok.concat(mine.filter(function (r) { return r.status === 'none' && !r.result && !r.requestId && !r.incoming && r.fromB && r.amount > 0 && r.parsed; }));
        /* الإيداع الوارد لحساب فرع معروف (مثل إيداع الشبكات) ليس له طلب أصلاً: يُسجَّل مباشرة كبقية الإيصالات دون تعميد */
        ok = ok.concat(mine.filter(function (r) { return r.status === 'in' && !r.result && r.incoming && r.ownB && !r.otherB && r.amount > 0 && r.parsed && ok.indexOf(r) < 0; }));
        ok = ok.concat(mine.filter(function (r) { return IB.billH && IB.billH[r.hash] && r.parsed && r.parsed.bill && !r.result && r.status !== 'dup' && r.fromB && r.amount > 0 && ok.indexOf(r) < 0; }));
        ok = ok.filter(function (r) { return !(window.rcOld && window.rcOld(r)); });
        done = await applyAuto(ok);
      }
      var rev = mine.filter(function (r) { return !r.result && r.status !== 'dup'; }).length;
      var olds = mine.filter(function (r) { return window.rcOld && window.rcOld(r); }).length;
      try { logSync(); } catch (e) {}
      IB.last = { t: Date.now(), n: files.length, done: done, rev: rev, dup: dups.length };
      try { S.view === 'match' && drawReceipts(); } catch (e) {}
      toast('سُحب ' + files.length + ' إيصال من المجلد' + (done ? ' — سُجّل ' + done + ' تلقائياً' : '') + (rev ? ' — ' + rev + ' بانتظار مراجعتك في «مطابقة الإيصالات»' : '') + (dups.length ? ' — ' + dups.length + ' مرفوع مسبقاً في النظام فلم يُسجّل مرة ثانية' : '') + (olds ? ' — ' + olds + ' إيصال قديم (أكثر من 30 يوماً) بانتظار تأكيد مسؤول التحويلات' : ''), !done && !rev);
      try { window.ntfAdd && rev && ntfAdd([{ k: 'إيصالات للمراجعة', x: rev + ' إيصال سُحب من المجلد وينتظر المراجعة', t: Date.now() }]); } catch (e) {}
    } catch (e) {
    } finally {
      try { await flushMarks(); } catch (e) {}
      IB.busy = false; paint();
      if (IB.again || more) { IB.again = false; setTimeout(tick, more ? 800 : 400); }
    }
  }
  async function applyAuto(list) {
    if (!list.length) return 0;
    var n = 0, ids = [];
    for (var i = 0; i < list.length; i += 10) {
      var part = list.slice(i, i + 10);
      try {
        var res = await call('applyReceipts', S.token, part.map(function (r) { return { i: S.rc.indexOf(r), auto: 1, file: { name: r.name, mime: r.mime || 'application/pdf', data: b64(r.buf) }, hash: r.hash, parsed: rcPayload(r.parsed), requestId: r.requestId, force: !!r.force, paidAmount: r.amount, transferDate: r.date, bankRef: r.ref }; }));
        res.forEach(function (x) { var f = S.rc[x.i]; if (!f) return; if (x.ok) { f.result = 'done'; f.include = false; n++; f.hash && S.hashes.push(f.hash); x.requestId && ids.push(x.requestId); } else { f.result = x.error; f.include = false; } });
      } catch (e) { toast('توقف التسجيل التلقائي: ' + e.message, true); break; }
    }
    if (ids.length) { try { await call('notifyPaidBatch', S.token, ids); } catch (e) {} }
    await moveDone();
    try { await loadData(true); } catch (e) {}
    return n;
  }
  /* كل إيصال سُجّل (تلقائياً أو بضغط «اعتماد وتسجيل») يُنقل إلى «تم الرفع» */
  async function moveDone() {
    var L = (S.rc || []).filter(function (r) { return r.result === 'done' && IB.path[r.hash]; });
    for (var i = 0; i < L.length; i++) { markDone(IB.path[L[i].hash]); delete IB.path[L[i].hash]; }
    L.length && saveDone();
    try { await flushMarks(); } catch (e) {}
  }
  function hook() {
    if (typeof window.renderMatch !== 'function' || typeof window.applyReceipts !== 'function') return false;
    if (!window.renderMatch._ib) { var rm = window.renderMatch; window.renderMatch = function () { var r = rm.apply(this, arguments); try { paint(); } catch (e) {} return r; }; window.renderMatch._ib = 1; }
    if (!window.applyReceipts._ib) { var ap = window.applyReceipts; window.applyReceipts = async function () { var r = await ap.apply(this, arguments); try { logSync(); } catch (e) {} try { await moveDone(); } catch (e) {} return r; }; window.applyReceipts._ib = 1; }
    return true;
  }
  window.tammInboxPing = function () { IB.ready && tick(); };
  /* أول استدعاء للتطبيق: بعد الدخول، وبعلامة أمان تُمسح عند نجاحه — فإن أُغلق البرنامج عنده لا يُعاد تلقائياً */
  async function boot() {
    if (!isApp() || !caps() || !can()) return;
    var proven = false; try { proven = localStorage.getItem('tamm_inbox_ok') === '1'; } catch (e) {}
    if (!proven) {
      if (tripped()) { IB.blocked = true; paint(); return; }
      try { localStorage.setItem(TRY_K, String(Date.now())); } catch (e) {}
      await new Promise(function (r) { setTimeout(r, 6000); });
    }
    await status();
    try { localStorage.removeItem(TRY_K); IB.ok && localStorage.setItem('tamm_inbox_ok', '1'); } catch (e) {}
    IB.ready = true;
    tick();
  }
  function start() {
    if (!isApp()) return;
    var iv = setInterval(function () { if (hook()) clearInterval(iv); }, 500);
    setInterval(function () { IB.ready && IB.on && can() && tick(); }, 30000);
    var w = setInterval(function () { if (caps() && can()) { clearInterval(w); boot(); } }, 2000);
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();

/* ===== القوائم الطويلة: تُرسم على دفعات بدل آلاف الصفوف مرة واحدة (سرعة الجوال مع تراكم البيانات) ===== */
(function () {
  'use strict';
  function base(key) { var m = window.innerWidth < 760; return String(key).indexOf('b:') === 0 ? (m ? 25 : 60) : (m ? 80 : 200); }
  function cap(key) { try { return (S._cap && S._cap[key]) || base(key); } catch (e) { return base(key); } }
  var idSet = null, idSrc = null;
  window.tIdSet = function () { if (idSrc !== S.data) { idSrc = S.data; idSet = new Set((S.data || []).map(function (t) { return t.id; })); } return idSet; };
  window.capRows = function (rows, key) { var n = cap(key); return rows.length > n + 20 ? rows.slice(0, n) : rows; };
  window.moreBtn = function (rows, key) {
    var n = cap(key);
    if (rows.length <= n + 20) return '';
    var k = String(key).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
    return '<button type="button" class="btn ghost more-rows" data-more="' + k + '">عرض المزيد — باقي ' + (rows.length - n) + '</button>';
  };
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-more]') : null;
    if (!b) return;
    try {
      var key = b.getAttribute('data-more'), y = window.scrollY;
      S._cap = S._cap || {}; S._cap[key] = cap(key) + (window.innerWidth < 760 ? 160 : 400);
      if (key.indexOf('mv') === 0 && typeof window.drawMoves === 'function') window.drawMoves(); else if (typeof refreshRequests === 'function') refreshRequests();
      window.scrollTo(0, y);
    } catch (e) {}
  });
})();

/* ===== fix54: حماية التعديل المتزامن، سجل الأعطال، الأجهزة والاستهلاك، الإيصالات المعلّقة، الأسماء المتعلَّمة ===== */
(function () {
  'use strict';
  var iv = setInterval(function () { var ok = false; try { ok = typeof window.call === 'function' && typeof S !== 'undefined' && !!S; } catch (e) {} if (ok) { clearInterval(iv); boot54(); } }, 150);
  function boot54() {
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function tok() { try { return typeof S !== 'undefined' && S && S.token || ''; } catch (e) { return ''; } }
  function role() { try { return S.user && (S.user._role || S.user.role) || ''; } catch (e) { return ''; } }
  function remote() { try { return !!API; } catch (e) { return false; } }
  var call0 = window.call;

  /* ---------- سجل الأعطال: يُلتقط الخطأ ويُرسل لمدير النظام ---------- */
  var EQ_K = 'tamm_errq', ED_K = 'tamm_errd', seenMsg = {};
  window.__tammErrN = 0;
  function day() { return new Date().toISOString().slice(0, 10); }
  function noise(m) { return !m || /ResizeObserver|Script error\.?$|Failed to fetch|Load failed|NetworkError|تعذّر الاتصال|AbortError|NotAllowedError|The operation was aborted|interrupted by|play\(\) request/i.test(m); }
  function queue() { try { var q = JSON.parse(localStorage.getItem(EQ_K) || '[]'); return Array.isArray(q) ? q : []; } catch (e) { return []; } }
  function capture(msg, where) {
    try {
      msg = String(msg || '').slice(0, 400);
      if (noise(msg)) return;
      window.__tammErrN++;
      if (seenMsg[msg]) return; seenMsg[msg] = 1;
      var d = (localStorage.getItem(ED_K) || '').split('|'), n = d[0] === day() ? Number(d[1]) || 0 : 0;
      if (n >= 15) return;
      localStorage.setItem(ED_K, day() + '|' + (n + 1));
      var q = queue(); var v = ''; try { v = S.view || ''; } catch (e) {}
      q.push({ msg: msg, where: where || v, v: window.__tammVer || '', t: Date.now() });
      localStorage.setItem(EQ_K, JSON.stringify(q.slice(-20)));
      setTimeout(flushErr, 3000);
    } catch (e) {}
  }
  window.tammErr = capture;
  var sending = false;
  function flushErr() {
    if (sending || !tok() || remote()) return;
    var q = queue(); if (!q.length) return;
    sending = true;
    call0('errReport', tok(), q).then(function () { try { localStorage.removeItem(EQ_K); } catch (e) {} sending = false; }, function () { sending = false; });
  }
  window.addEventListener('error', function (ev) {
    if (ev && ev.target && ev.target !== window && ev.target.tagName) return;   /* صورة أو ملف لم يُحمَّل: ليس عطلاً برمجياً */
    var f = ev && ev.filename ? String(ev.filename).split('/').pop().split('?')[0] + ':' + (ev.lineno || 0) : '';
    capture((ev && ev.message || 'خطأ') + (f ? ' @ ' + f : ''));
  }, true);
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev && ev.reason, msg = r && r.message || String(r || '');
    if (!(r && /^(TypeError|ReferenceError|RangeError|SyntaxError)$/.test(r.name || '')) && !BUG.test(msg)) return;   /* رسائل النظام للمستخدم ليست أعطالاً */
    capture((r && r.name ? r.name + ': ' : '') + msg + (r && r.stack ? ' @ ' + String(r.stack).split('\n').slice(1, 2).join('').trim().slice(0, 120) : ''));
  });
  var BUG = /is not a function|is not defined|Cannot read prop|Cannot set prop|undefined is not|null is not|Unexpected token|Maximum call stack|is not iterable|Cannot access/;

  /* ---------- منع تضارب التعديل: قبل أي إجراء على طلب يُتحقق أنه لم يتغيّر منذ عُرض ---------- */
  var GUARD = { resubmitTransfer: 1, markPaid: 1, cancelTransfer: 1, returnTransfer: 1, rejectApproval: 1, approveTransfer: 1, startTransfer: 1, confirmReceipt: 1, unlinkReceipt: 1 };
  var seen = {};
  function modalOpen() { var m = document.querySelector('#modal'); return !!m && !m.hidden; }
  function baseOf(fn, id) {
    try {
      if (fn === 'resubmitTransfer' && S.edit && S.edit.id === id && S.edit.fp != null) return S.edit.fp;
      if (modalOpen() && seen[id] != null) return seen[id];
      var t = (S.data || []).find(function (x) { return x.id === id; });
      return t && t.fp != null ? t.fp : null;
    } catch (e) { return null; }
  }
  function hookDetails() {
    if (typeof window.openDetails !== 'function' || window.openDetails._fp) return;
    var od = window.openDetails;
    window.openDetails = function (id) {
      try { var t = (S.data || []).find(function (x) { return x.id === id; }); if (t && t.fp != null) seen[id] = t.fp; } catch (e) {}
      return od.apply(this, arguments);
    };
    window.openDetails._fp = 1;
  }
  hookDetails(); document.addEventListener('DOMContentLoaded', hookDetails); setTimeout(hookDetails, 1500);
  function run(fn, args) {
    var p = call0.apply(window, [fn].concat(args));
    if (fn === 'getData') p = p.then(function (d) { try { if (d && d.stale) { S.stale = d.stale; setTimeout(staleDraw, 60); } else if (d && d.transfers) S.stale = null; } catch (e) {} return d; });
    return p.catch(function (e) { try { if (e && BUG.test(e.message || '')) capture(e.message, 'call:' + fn); } catch (x) {} throw e; });
  }
  window.call = function (fn) {
    var args = [].slice.call(arguments, 1);
    if (!GUARD[fn] || remote() || !args[0]) return run(fn, args);
    var ids = [].concat(args[1] || []).filter(function (x) { return typeof x === 'string'; });
    var list = ids.map(function (id) { return { id: id, fp: baseOf(fn, id) }; }).filter(function (x) { return x.fp != null; });
    if (!list.length) return run(fn, args);
    return call0('editCheck', args[0], list).then(function () { return run(fn, args); }, function (e) {
      var m = String(e && e.message || '');
      if (m.indexOf('CONFLICT:') < 0) return run(fn, args);
      m = m.slice(m.indexOf('CONFLICT:') + 9);
      try {
        var open = modalOpen() && ids.length === 1 && fn !== 'resubmitTransfer' ? ids[0] : '';
        Promise.resolve(loadData(true)).then(function () {
          try { if (open && (S.data || []).some(function (x) { return x.id === open; })) window.openDetails(open); else if (S.view !== 'edit') { modalOpen() && closeModal(); typeof render === 'function' && render(); } } catch (x) {}
          try { toast(m, true); } catch (x) {}
        }, function () {});
      } catch (x) {}
      throw new Error(m);
    });
  };

  /* ---------- الاسم المتعلَّم من ربط يدوي سابق ---------- */
  window.akaVendor = function (name) {
    try {
      var k = nameKeyV(String(name || '').replace(/[?؟]/g, '')); if (k.length < 4) return null;
      var c = coreName(name);
      var hit = (S.vendors || []).filter(function (v) { return (v.aka || []).some(function (a) { return nameKeyV(a) === k || (c.length >= 4 && coreName(a) === c); }); });
      return hit.length === 1 ? hit[0] : null;
    } catch (e) { return null; }
  };

  /* ---------- إيصالات بلا طلب منذ أكثر من يومين ---------- */
  var SH_K = 'tamm_stale_hide';
  function hidden() { try { var a = JSON.parse(localStorage.getItem(SH_K) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function staleLeft() { try { var st = S.stale; if (!st || !st.n) return []; var hd = {}; hidden().forEach(function (x) { hd[x] = 1; }); return (st.ids || []).filter(function (x) { return !hd[x]; }); } catch (e) { return []; } }
  function staleDraw() {
    try {
      var old = document.querySelector('#staleBar'), v = S.view, ids = staleLeft();
      /* أُوقف تنبيه الإيصالات التي بلا طلب بطلب العميل: تبقى ظاهرة في الحوالات ومطابقة الإيصالات فقط */
      old && old.remove(); return;
      if (!ids.length || (v !== 'home' && v !== 'requests' && v !== 'moves') || !/^(officer|admin)$/.test(role())) { old && old.remove(); return; }
      var host = document.querySelector('#view'); if (!host) return;
      var html = '<span class="sb-t"><b>' + ids.length + (ids.length === 1 ? ' إيصال' : ' إيصالات') + ' بلا طلب منذ أكثر من يومين</b><small>حوالات سُجّلت من إيصالاتها ولم تُربط بطلب — اربطها بطلبها أو صنّفها حتى لا تُنسى.</small></span>' +
        (v === 'moves' ? '' : '<button type="button" class="btn primary sm" id="sbGo">عرض الحوالات</button>') + '<button type="button" class="btn ghost sm" id="sbHide">إخفاء</button>';
      if (!old) { old = document.createElement('div'); old.id = 'staleBar'; old.className = 'stale-bar'; host.insertBefore(old, host.firstChild); }
      else if (old.parentNode !== host || host.firstChild !== old) host.insertBefore(old, host.firstChild);
      if (old._n !== ids.length + v) { old._n = ids.length + v; old.innerHTML = html; }
      var g = old.querySelector('#sbGo'); g && (g.onclick = function () { try { S.mv && (S.mv.cat = 'vendor'); go('moves'); } catch (e) {} });
      old.querySelector('#sbHide').onclick = function () { try { localStorage.setItem(SH_K, JSON.stringify(hidden().concat(ids).slice(-600))); } catch (e) {} old.remove(); };
      var nk = 'tamm_stale_ntf', d = day();
      if (localStorage.getItem(nk) !== d && window.ntfAdd) { localStorage.setItem(nk, d); ntfAdd([{ k: 'إيصالات بلا طلب', x: ids.length + ' إيصال مضى عليه أكثر من يومين دون ربطه بطلب', t: Date.now() }]); }
    } catch (e) {}
  }
  window.staleDraw = staleDraw;
  var sq = 0;
  function startObs() { try { new MutationObserver(function () { if (!sq) { sq = 1; setTimeout(function () { sq = 0; staleDraw(); sysDraw(); }, 120); } }).observe(document.querySelector('#view') || document.body, { childList: true }); } catch (e) {} }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', startObs) : startObs();

  /* ---------- نبض الجهاز (النسخة وآخر ظهور والاستهلاك) + تنبيه الاستهلاك للمدير ---------- */
  function beat() { if (!tok() || remote()) return; call0('hbBeat', tok(), { v: window.__tammVer || 0 }).catch(function () {}); flushErr(); }
  var useBar = null;
  function useCheck() {
    if (!tok() || remote() || role() !== 'admin') return;
    call0('devOverview', tok(), true).then(function (o) {
      var u = o && o.usage; if (!u) return;
      var k = 'tamm_use_warn';
      if (u.pct < 80 || localStorage.getItem(k) === u.day || useBar) return;
      localStorage.setItem(k, u.day);
      useBar = document.createElement('div'); useBar.className = 'use-warn'; useBar.setAttribute('dir', 'rtl');
      useBar.innerHTML = '<span><b>استهلاك اليوم من السحابة وصل ' + u.pct + '%</b> من الحد المجاني (قراءات ' + u.r.toLocaleString('en') + ' من ' + u.maxR.toLocaleString('en') + '، كتابات ' + u.w.toLocaleString('en') + ' من ' + u.maxW.toLocaleString('en') + '). عند بلوغ الحد تتوقف المزامنة حتى اليوم التالي — يُنصح بترقية حساب السحابة.</span><button type="button" class="btn ghost sm">حسناً</button>';
      document.body.appendChild(useBar);
      useBar.querySelector('button').onclick = function () { useBar.remove(); useBar = null; };
    }).catch(function () {});
  }
  var started = '';
  setInterval(function () {
    var t = tok();
    if (!t) { started = ''; return; }
    if (started !== t) { started = t; setTimeout(beat, 9000); setTimeout(useCheck, 40000); }
  }, 5000);
  setInterval(beat, 10 * 60000); setInterval(useCheck, 60 * 60000);

  /* ---------- بطاقتا «الأجهزة والاستهلاك» و«سجل الأعطال» في الإعدادات (لمدير النظام) ---------- */
  window.sysCards = function () {
    if (role() !== 'admin' || remote()) return '';
    return '<div class="card" id="sysDev"><h3 class="sec-t" style="font-size:14px">الأجهزة والاستهلاك</h3><p class="sec-s">كل جهاز فتح النظام: مستخدمه ونسخته وآخر ظهور له، واستهلاك اليوم من السحابة.</p><div id="sysDevB"><div class="hint">…</div></div></div>' +
      '<div class="card" id="sysErr"><h3 class="sec-t" style="font-size:14px">سجل الأعطال</h3><p class="sec-s">أي خطأ برمجي يظهر عند أي مستخدم يصل هنا تلقائياً.</p><div id="sysErrB"><div class="hint">…</div></div></div>';
  };
  function ago(t) { if (!t) return '—'; var s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 90 ? 'الآن' : s < 3600 ? 'قبل ' + Math.round(s / 60) + ' د' : s < 86400 ? 'قبل ' + Math.round(s / 3600) + ' س' : 'قبل ' + Math.round(s / 86400) + ' يوم'; }
  function bar(lbl, v, max) { var p = Math.min(100, Math.round(v / max * 100)); return '<div class="use-row"><span>' + lbl + '</span><div class="use-tr"><i class="' + (p >= 80 ? 'bad' : p >= 50 ? 'mid' : '') + '" style="width:' + Math.max(2, p) + '%"></i></div><span class="num">' + v.toLocaleString('en') + ' / ' + max.toLocaleString('en') + ' (' + p + '%)</span></div>'; }
  var devSeen = null, errSeen = null;
  function sysDraw() {
    var a = document.querySelector('#sysDevB'), b = document.querySelector('#sysErrB');
    if (a && a !== devSeen) { devSeen = a; drawDev(a); }
    if (b && b !== errSeen) { errSeen = b; drawErr(b); }
  }
  function drawDev(box) {
    call0('devOverview', tok()).then(function (o) {
      var u = o.usage, L = o.devices || [], latest = Number(o.latest) || 0, oldN = 0;
      var rows = L.map(function (d) {
        var v = Number(d.v) || 0, old = latest && v && v < latest; old && oldN++;
        return '<tr><td><b>' + h(d.name || d.user) + '</b><div class="off" style="font-size:11.5px">' + h(d.user) + '</div></td><td>' + h(d.n) + (d.dev === o.me ? ' <span class="off">(هذا الجهاز)</span>' : '') + '</td><td class="num">' + (v ? '<span class="ver' + (old ? ' old' : '') + '">' + v + '</span>' + (old ? ' <span class="off" style="font-size:11.5px">لم يحدّث</span>' : '') : '—') + '</td><td class="num">' + ago(d.at) + '</td></tr>';
      }).join('');
      box.innerHTML = '<div class="use-box"><div class="use-h">استهلاك اليوم (تقديري من ' + u.n + ' جهاز) — الحد المجاني اليومي</div>' + bar('القراءات', u.r, u.maxR) + bar('الكتابات', u.w, u.maxW) + '</div>' +
        '<div class="hint" style="margin:10px 0 6px">' + (latest ? 'أحدث نسخة: <b class="num">' + latest + '</b>' + (Number(o.ok) >= latest ? ' — مؤكدة لكل الأجهزة' : ' — بانتظار تأكيدها على جهاز المدير') + ' · ' : '') + L.length + ' جهاز' + (oldN ? ' · <b style="color:var(--bad,#c0392b)">' + oldN + ' لم يحدّث</b>' : '') + '</div>' +
        (L.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>المستخدم</th><th>الجهاز</th><th>النسخة</th><th>آخر ظهور</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="hint">تظهر الأجهزة هنا بعد أن تفتح النظام بهذا التحديث.</div>') +
        '<div class="hint" style="margin-top:6px">العدّاد تقديري: يجمع ما سجّلته الأجهزة، ويتأخر تحديثه حتى ثلاث ساعات.</div>';
    }).catch(function (e) { box.innerHTML = '<div class="hint">' + h(e.message) + '</div>'; });
  }
  function drawErr(box) {
    call0('errList', tok()).then(function (L) {
      box.innerHTML = L.length ? '<div class="err-list">' + L.slice(0, 60).map(function (x) { return '<div class="err-r"><div><b>' + h(x.name || x.user) + '</b> · ' + h(x.n) + (x.v ? ' · نسخة <span class="num">' + h(x.v) + '</span>' : '') + (x.where ? ' · ' + h(x.where) : '') + ' · <span class="num">' + h(x.time) + '</span></div><code dir="ltr">' + h(x.msg) + '</code></div>'; }).join('') + '</div><div class="acts" style="margin-top:10px"><button type="button" class="btn ghost sm" id="errCp">نسخ الكل</button><button type="button" class="btn ghost sm" id="errCl">مسح السجل</button></div>'
        : '<div class="hint">لا توجد أعطال مسجّلة ✓</div>';
      var cp = box.querySelector('#errCp'), cl = box.querySelector('#errCl');
      cp && (cp.onclick = function () { var t = L.map(function (x) { return x.time + ' | ' + (x.name || x.user) + ' | ' + x.n + ' | v' + x.v + ' | ' + x.where + ' | ' + x.msg; }).join('\n'); try { navigator.clipboard.writeText(t).then(function () { toast('نُسخ السجل'); }); } catch (e) { toast('تعذّر النسخ', true); } });
      cl && (cl.onclick = function () { if (!cl.dataset.ok) { cl.dataset.ok = 1; cl.textContent = 'تأكيد المسح'; return; } call0('errClear', tok()).then(function () { drawErr(box); toast('مُسح السجل'); }, function (e) { toast(e.message, true); }); });
    }).catch(function (e) { box.innerHTML = '<div class="hint">' + h(e.message) + '</div>'; });
  }
  }
})();

/* ===== الطابع الوطني: مرور 300 عام على تأسيس الدولة السعودية ===== */
(function () {
  'use strict';
  var ART = '<div class="nat-art" aria-hidden="true"><i class="nat-fort"></i><i class="nat-rose"></i></div><span class="nat-badge" aria-hidden="true"></span>';
  /* أُلغي الطابع الخاص بطلب العميل: يبقى شكل النظام الأصلي */
  return;
  function hook() {
    if (typeof window.heroHtml !== 'function') return false;
    if (window.heroHtml._nat) return true;
    var h0 = window.heroHtml;
    window.heroHtml = function () {
      var s = h0.apply(this, arguments);
      if (!s || s.indexOf('<section class="hero"') !== 0) return s;
      var i = s.indexOf('>');
      return '<section class="hero nat"' + s.slice(19, i + 1) + ART + s.slice(i + 1);
    };
    window.heroHtml._nat = 1;
    return true;
  }
  function decorate() {
    var o = document.querySelector('#view .oh:not(.nat)');
    if (o) { o.classList.add('nat'); o.insertAdjacentHTML('afterbegin', '<div class="nat-art" aria-hidden="true"><i class="nat-fort"></i><i class="nat-rose"></i></div><span class="nat-badge" aria-hidden="true"></span><span class="nat-tag" aria-hidden="true">مرور 300 عام على تأسيس<br>الدولة السعودية</span>'); }
  }
  if (!hook()) { var iv = setInterval(function () { if (hook()) { clearInterval(iv); try { typeof render === 'function' && S && S.user && render(); } catch (e) {} } }, 200); }
  var q = 0;
  function obs() { try { new MutationObserver(function () { if (!q) { q = 1; requestAnimationFrame(function () { q = 0; decorate(); }); } }).observe(document.body, { childList: true, subtree: true }); } catch (e) {} }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', obs) : obs();
})();

/* ===== كشف الرفع: اختيار المورد من القائمة بضغطة واحدة، والانتقال بزر Enter خانة خانة ===== */
(function () {
  'use strict';
  function ready() { try { return typeof AC !== 'undefined' && typeof window.acPick === 'function' && typeof window.acDraw === 'function'; } catch (e) { return false; } }
  /* عند امتلاء آخر صف يُعاد رسم الجدول فيُستبدل حقل المورد بحقل جديد؛ القائمة كانت تبقى مرتبطة بالحقل القديم فلا يُستجاب للضغط */
  function live(inp) {
    if (!inp || inp.isConnected) return inp;
    try {
      var tr = inp.closest('tr[data-i]'), k = inp.getAttribute('data-k');
      if (tr && k) { var n = document.querySelector('#gbody tr[data-i="' + tr.getAttribute('data-i') + '"] [data-k="' + k + '"]'); if (n) return n; }
      if (inp.id) return document.getElementById(inp.id) || inp;
    } catch (e) {}
    return inp;
  }
  function where(el) { try { var tr = el.closest('#gbody tr[data-i]'); return tr ? { i: Number(tr.getAttribute('data-i')), k: el.getAttribute('data-k') } : null; } catch (e) { return null; } }
  function fields(i) {
    var tr = document.querySelector('#gbody tr[data-i="' + i + '"]'); if (!tr) return [];
    return [].slice.call(tr.querySelectorAll('input[data-k],select[data-k]')).filter(function (x) { return !x.disabled && !x.readOnly && x.offsetParent !== null; });
  }
  function focusAt(i, k) {
    var L = fields(i), el = L.filter(function (x) { return x.getAttribute('data-k') === k; })[0] || L[0];
    if (!el) return false;
    el.focus(); try { el.select && el.type !== 'select-one' && el.select(); } catch (e) {}
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
    return true;
  }
  /* الخانة التالية في نفس الصف، وبعد آخر خانة: أول خانة في الصف الذي تحته (ويُضاف صف جديد عند الحاجة) */
  function next(pos) {
    if (!pos) return;
    setTimeout(function () {
      var L = fields(pos.i), ks = L.map(function (x) { return x.getAttribute('data-k'); }), ix = ks.indexOf(pos.k);
      if (ix >= 0 && ix < L.length - 1) { focusAt(pos.i, ks[ix + 1]); return; }
      if (fields(pos.i + 1).length) { focusAt(pos.i + 1, 'vendor'); return; }
      try { if (S.grid && pos.i === S.grid.length - 1) { S.grid.push(emptyRow()); saveDraft(); drawGrid({ i: pos.i + 1, k: 'vendor' }); return; } } catch (e) {}
    }, 0);
  }
  function boot() {
    var pick0 = window.acPick, draw0 = window.acDraw;
    window.acPick = function (t) {
      AC.inp = live(AC.inp);
      var pos = AC.inp ? where(AC.inp) : null, r = pick0.apply(this, arguments);
      if (pos) next(pos);
      return r;
    };
    window.acDraw = function () { AC.inp = live(AC.inp); return draw0.apply(this, arguments); };
    /* بعد إعادة رسم الجدول أثناء الكتابة يبقى المؤشر في آخر النص (كان يرجع لأوله فتنعكس الحروف) */
    if (typeof window.drawGrid === 'function' && !window.drawGrid._caret) {
      var dg0 = window.drawGrid;
      window.drawGrid = function () {
        var r = dg0.apply(this, arguments), a = document.activeElement;
        try { if (a && a.matches && a.matches('#gbody input[data-k]') && typeof a.value === 'string' && a.type !== 'number') { var n = a.value.length; a.setSelectionRange(n, n); } } catch (e) {}
        return r;
      };
      window.drawGrid._caret = 1;
    }
    /* الاختيار بالفأرة أو القلم ينفّذ فور الضغط، وباللمس عند رفع الإصبع (حتى يمكن تمرير القائمة) */
    var tp = null;
    document.addEventListener('pointerdown', function (ev) {
      var it = ev.target && ev.target.closest ? ev.target.closest('.ac .ac-it') : null;
      if (!it) return;
      ev.preventDefault();
      if (ev.pointerType === 'touch') { tp = { k: +it.dataset.k, x: ev.clientX, y: ev.clientY }; return; }
      window.acPick(+it.dataset.k);
    }, true);
    document.addEventListener('pointerup', function (ev) {
      if (!tp || ev.pointerType !== 'touch') return;
      var p = tp; tp = null;
      if (Math.abs(ev.clientX - p.x) > 12 || Math.abs(ev.clientY - p.y) > 12) return;
      var it = ev.target && ev.target.closest ? ev.target.closest('.ac .ac-it') : null;
      if (it && +it.dataset.k === p.k) { ev.preventDefault(); window.acPick(p.k); }
    }, true);
    /* Enter في كشف الرفع: ينتقل للخانة التي بجانبه */
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' || ev.defaultPrevented || ev.isComposing || ev.shiftKey || ev.altKey || ev.ctrlKey) return;
      var el = ev.target; if (!el || !el.matches || !el.matches('#gbody input[data-k],#gbody select[data-k]')) return;
      if (AC.inp && live(AC.inp) === el && AC.el && !AC.el.hidden && AC.i >= 0) return;   /* القائمة مفتوحة: Enter يختار المورد (ثم ينتقل) */
      ev.preventDefault(); ev.stopPropagation();
      next(where(el));
    }, true);
  }
  var iv = setInterval(function () { if (ready()) { clearInterval(iv); boot(); } }, 200);
})();

/* ===== استجابة الضغطة الأولى: لا يُعاد رسم الشاشة أثناء ضغط المستخدم على زر =====
   التحديث اللحظي (وصول بيانات من الأجهزة الأخرى) كان يعيد رسم الأزرار بين لحظة الضغط ولحظة الرفع،
   فيضيع الضغط ويحتاج المستخدم للضغط مرتين أو ثلاثاً. الآن يُؤجَّل الرسم حتى يرفع إصبعه أو يفلت الزر. */
(function () {
  'use strict';
  var down = 0, q = {}, order = [], safety = null;
  var NAMES = ['renderShell', 'render', 'renderHome', 'refreshRequests', 'renderMoves', 'drawMoves', 'renderPlan', 'upBar', 'chatBadge'];
  function flush() {
    down = 0; clearTimeout(safety);
    var L = order; order = []; var Q = q; q = {};
    L.forEach(function (n) { try { window[n].__orig.apply(null, Q[n]); } catch (e) {} });
  }
  function wrap(n) {
    var f = window[n];
    if (typeof f !== 'function' || f.__press) return;
    var g = function () {
      if (down) { if (!(n in q)) order.push(n); q[n] = arguments; return; }
      return f.apply(this, arguments);
    };
    try { Object.keys(f).forEach(function (k) { g[k] = f[k]; }); } catch (e) {}
    g.__press = 1; g.__orig = f;
    window[n] = g;
  }
  function hookAll() { NAMES.forEach(wrap); }
  document.addEventListener('pointerdown', function (ev) {
    if (ev.button > 0) return;
    hookAll();
    down = 1; clearTimeout(safety);
    safety = setTimeout(flush, 1500);   /* ضغط مطوّل: لا يُؤجَّل التحديث أكثر من ثانية ونصف */
  }, true);
  function up() { if (!down) return; setTimeout(flush, 0); }
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
  window.addEventListener('blur', up);
  /* الدوال قد تُستبدل لاحقاً بوحدات أخرى: يُعاد ربطها دورياً */
  setTimeout(hookAll, 3000); setInterval(hookAll, 15000);
})();

/* ===== زر الحذف في نافذتي المستخدم والمورد + إجمالي أرصدة الفروع ===== */
(function () {
  'use strict';
  function addDel(form, id, label, fn) {
    var acts = form.querySelector('.acts'); if (!acts || form.querySelector('#' + id)) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'btn danger'; b.textContent = label; b.style.marginInlineStart = 'auto';
    acts.appendChild(b);
    b.onclick = function () {
      if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'تأكيد الحذف نهائياً'; setTimeout(function () { if (b.isConnected) { delete b.dataset.ok; b.textContent = label; } }, 5000); return; }
      busy(b, true);
      fn().catch(function (e) {
        busy(b, false); delete b.dataset.ok; b.textContent = label;
        var er = form.querySelector('.err'); if (er) { er.textContent = e.message; er.hidden = false; } else toast(e.message, true);
      });
    };
  }
  function hook() {
    if (typeof window.userForm !== 'function' || typeof window.vendorForm !== 'function') return false;
    if (!window.userForm._del) {
      var uf = window.userForm;
      window.userForm = function (t) {
        var r = uf.apply(this, arguments);
        try {
          if (t && t.username && S.user && S.user.role === 'admin' && t.username !== S.user.username) addDel(document.querySelector('#uf'), 'ufDel', 'حذف المستخدم', function () {
            return call('deleteUser', S.token, t.username).then(function (L) { S.users = L; closeModal(); toast('حُذف المستخدم ' + (t.fullName || t.username)); renderUsers(); });
          });
        } catch (e) {}
        return r;
      };
      window.userForm._del = 1;
    }
    if (!window.vendorForm._del) {
      var vf = window.vendorForm;
      window.vendorForm = function (t, n) {
        var r = vf.apply(this, arguments);
        try {
          if (t && t.key && canEditVendors()) addDel(document.querySelector('#vf'), 'vfDel', 'حذف المورد', function () {
            return call('deleteVendor', S.token, t.key).then(function (L) { S.vendors = L; try { _ibIdx = null; _vIdx = null; } catch (e) {} closeModal(); toast('حُذف المورد ' + t.name); typeof n === 'function' ? n() : (S.view === 'vendors' && renderVendors()); });
          });
        } catch (e) {}
        return r;
      };
      window.vendorForm._del = 1;
    }
    return true;
  }
  var iv = setInterval(function () { if (hook()) clearInterval(iv); }, 300);

  /* إجمالي أرصدة الفروع: لمن يرى كل الفروع أو أكثر من فرع */
  function m2(n) { return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function total() {
    try {
      if (oneBr()) return;
      var o = document.querySelector('#view .oh'); if (!o) return;
      var bal = S.bal || {}, names = branchList().map(function (b) { return b.name; }), sum = 0, n = 0;
      names.forEach(function (k) { var x = bal[k]; if (x && x.amount !== '' && x.amount != null && isFinite(Number(x.amount))) { sum += Number(x.amount); n++; } });
      var el = o.querySelector('.oh-tot');
      if (names.length < 2 || !n) { el && el.remove(); return; }
      var html = '<span class="oh-tot-k"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v10a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1V10a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14" r="1.2"/></svg>إجمالي أرصدة الفروع</span><b class="num' + (sum < 0 ? ' neg' : '') + '"><bdi dir="ltr">' + m2(sum) + '</bdi> <small>ر.س</small></b><span class="oh-tot-s">(' + n + ' من ' + names.length + ' فرع له رصيد مسجَّل)</span>';
      var a = o.querySelector('.oh-a');
      if (!el) { el = document.createElement('div'); el.className = 'oh-tot'; }
      if (el.parentNode !== (a || o)) (a || o).appendChild(el);
      if (el._h !== html) { el._h = html; el.innerHTML = html; }
    } catch (e) {}
  }
  var q = 0;
  function obs() { try { new MutationObserver(function () { if (!q) { q = 1; setTimeout(function () { q = 0; total(); }, 150); } }).observe(document.querySelector('#view') || document.body, { childList: true, subtree: true }); } catch (e) {} }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', obs) : obs();
})();

/* ===== تذكير إنزال الخصومات في النظام المحاسبي ===== */
(function () {
  'use strict';
  var DAYS = 30, tab = 'p', armed = 0;
  function $1(s, r) { return (r || document).querySelector(s); }
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function R() { try { return typeof role === 'function' ? role() : ''; } catch (e) { return ''; } }
  function can() { try { var p = S.user && S.user.perms; if (p && !p.disc) return false; } catch (e) {} return ['branch', 'central', 'accmgr', 'admin'].indexOf(R()) >= 0; }
  function label(t) {
    var pct = Number(t.discountPct) || 0, rs = String(t.reason || '').trim(), nt = String(t.notes || '');
    var m = /خصم[^\n،,.;:()]{0,22}/.exec(nt), lab = m ? m[0].replace(/\s+/g, ' ').trim() : (/خصم/.test(rs) ? rs : '');
    if (!lab && !pct) return '';
    if (!lab) lab = 'خصم' + (/تصفي|سداد|كاش|نقد|تعجيل|تأجيل/.test(rs) ? ' ' + rs : '');
    if (pct && !/[%٪]/.test(lab)) lab += ' ' + pct + '%';
    return lab;
  }
  function when(t) { return String(t.transferDate || t.paidAt || t.updatedAt || '').slice(0, 10); }
  function ago(d) {
    if (!d) return ''; var n = Math.floor((Date.now() - new Date(d + 'T00:00:00+03:00').getTime()) / 864e5);
    return n <= 0 ? 'اليوم' : n === 1 ? 'أمس' : n === 2 ? 'قبل يومين' : n <= 10 ? 'قبل ' + n + ' أيام' : 'قبل ' + n + ' يوماً';
  }
  function list() {
    var out = { p: [], d: [] };
    try {
      if (!can() || !S.data) return out;
      var st = ST(), lim = Date.now() - DAYS * 864e5;
      S.data.forEach(function (t) {
        if (t.shareOnly || (t.status !== st.PAID && t.status !== st.DONE)) return;
        var lab = label(t); if (!lab) return;
        var d = when(t); if (!d || new Date(d + 'T00:00:00+03:00').getTime() < lim) return;
        (t.discPostedAt ? out.d : out.p).push({ t: t, lab: lab, d: d });
      });
      var by = function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : String(a.t.vendorName).localeCompare(String(b.t.vendorName), 'ar'); };
      out.p.sort(by); out.d.sort(function (a, b) { return -by(a, b); });
    } catch (e) {}
    return out;
  }
  function amt(t) { return money(Number(t.paidAmount) || netOf(t)); }

  function banner() {
    try {
      var v = $1('#view'); if (!v) return;
      var old = $1('#dcBan'), show = S && S.user && (S.view === 'home' || S.view === 'requests') && can(), n = show ? list().p.length : 0;
      if (!n) { old && old.remove(); return; }
      if (old && old.dataset.n === String(n) && old.parentNode === v) return;
      old && old.remove();
      var b = document.createElement('button'); b.type = 'button'; b.id = 'dcBan'; b.className = 'dc-ban'; b.dataset.n = n;
      b.innerHTML = '<span class="dc-ic">٪</span><span class="dc-t"><b>خصومات لم تُنزَّل في النظام المحاسبي</b><span>حوالات تمّت وعليها خصم — اضغط للمراجعة</span></span><span class="dc-n num">' + n + '</span>';
      b.onclick = function () { tab = 'p'; open(); };
      var hero = $1('.hero, .oh', v);
      hero && hero.parentNode === v ? hero.insertAdjacentElement('afterend', b) : v.insertBefore(b, v.firstChild);
    } catch (e) {}
  }

  function card(x) {
    var t = x.t, multi = false; try { multi = !oneBr(); } catch (e) {}
    return '<div class="dc-cd"><div class="dc-h"><b>' + h(t.vendorName) + '</b><span class="mono">' + h(t.id) + (multi ? ' · ' + h(t.branch) : '') + '</span></div>' +
      '<div class="dc-rw"><div>المبلغ المحوَّل<b class="num">' + amt(t) + '</b></div><div class="dc-dd">الخصم<span class="dc-chip">' + h(x.lab) + '</span></div></div>' +
      '<div class="dc-ft"><span>' + (t.discPostedAt ? 'أُنزل ' + h(String(t.discPostedAt).slice(0, 16)) : 'حُوّل ' + h(ago(x.d))) + '</span>' +
      (t.discPostedAt ? '<button type="button" class="btn ghost sm" data-dcu="' + h(t.id) + '">تراجع</button>' : '<button type="button" class="btn primary sm" data-dcd="' + h(t.id) + '">✓ تم إنزال الخصم</button>') + '</div></div>';
  }
  function open() {
    var L = list(), cur = tab === 'd' ? L.d : L.p; armed = 0;
    var html = '<div class="sh-head"><div><h3>تذكير الخصومات</h3><div class="m">حوالات آخر ' + DAYS + ' يوماً التي عليها خصم</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div><div class="sh-body dc">' +
      '<div class="dc-tabs"><button type="button" data-dct="p"' + (tab === 'p' ? ' class="on"' : '') + '>لم تُنزَّل (' + L.p.length + ')</button><button type="button" data-dct="d"' + (tab === 'd' ? ' class="on"' : '') + '>تم إنزالها (' + L.d.length + ')</button></div>' +
      (tab === 'p' && L.p.length ? '<div class="dc-acts"><button type="button" class="btn ghost sm" id="dcPdf">حفظ PDF</button><button type="button" class="btn ghost sm" id="dcAll">تحديد الكل كمنزَّل</button></div>' : '') +
      (cur.length ? cur.map(card).join('') : '<div class="empty" style="padding:28px 8px"><b>' + (tab === 'p' ? 'لا توجد خصومات معلّقة' : 'لا يوجد شيء بعد') + '</b></div>') +
      '<div id="dcE" class="err" hidden></div></div>';
    openModal(html, !0);
    var sh = $1('#sheet');
    [].forEach.call(sh.querySelectorAll('[data-dct]'), function (b) { b.onclick = function () { tab = b.dataset.dct; open(); }; });
    [].forEach.call(sh.querySelectorAll('[data-dcd]'), function (b) { b.onclick = function () { post([b.dataset.dcd], true, b); }; });
    [].forEach.call(sh.querySelectorAll('[data-dcu]'), function (b) { b.onclick = function () { post([b.dataset.dcu], false, b); }; });
    var all = $1('#dcAll', sh);
    if (all) all.onclick = function () {
      if (!armed) { armed = 1; all.textContent = 'تأكيد: تم إنزال ' + L.p.length + ' خصم'; all.classList.remove('ghost'); all.classList.add('primary'); return; }
      post(L.p.map(function (x) { return x.t.id; }), true, all);
    };
    var pdf = $1('#dcPdf', sh); if (pdf) pdf.onclick = function () { makePdf(L.p, pdf); };
  }
  function post(ids, on, btn) {
    try { busy(btn, !0, '…'); } catch (e) {}
    call('discPost', S.token, ids, on).then(function (r) {
      var set = {}; ids.forEach(function (i) { set[i] = 1; });
      (S.data || []).forEach(function (t) { if (set[t.id]) { t.discPostedAt = on ? (r && r.at) || '1' : ''; t.discPostedBy = on ? (r && r.by) || '' : ''; } });
      try { toast(on ? (ids.length > 1 ? 'تم تسجيل إنزال ' + ids.length + ' خصم' : 'تم تسجيل إنزال الخصم') : 'أُعيد إلى «لم تُنزَّل»'); } catch (e) {}
      open(); banner();
    }).catch(function (e) {
      try { busy(btn, !1); } catch (x) {}
      var b = $1('#dcE'); if (b) { b.textContent = (e && e.message) || 'تعذّر الحفظ'; b.hidden = !1; }
    });
  }

  function makePdf(rows, btn) {
    if (!rows.length) return;
    var keep = btn.innerHTML; try { busy(btn, !0, '…'); } catch (e) {}
    setTimeout(function () {
      (async function () {
        var W = 2000, H = 1414, M = 64, ff = getComputedStyle(document.body).fontFamily || 'sans-serif', ink = '#14181d', sub = '#5b6470', line = '#cfd5db';
        var multi = false; try { multi = !oneBr(); } catch (e) {}
        var cols = [['chk', 'تم', 80], ['n', 'م', 64], ['name', 'المورد', 0], ['id', 'رقم الطلب', 190]].concat(multi ? [['br', 'الفرع', 200]] : []).concat([['amt', 'المبلغ المحوَّل', 210], ['disc', 'الخصم', 270], ['dt', 'تاريخ التحويل', 170]]);
        var fixed = cols.reduce(function (a, c) { return a + c[2]; }, 0); cols[2][2] = W - 2 * M - fixed;
        var xr = W - M; cols.forEach(function (c) { c.r = xr; xr -= c[2]; c.l = xr; });
        var RH = 62, HH = 54, pages = [], cv, p, y;
        var F = function (w, s) { p.font = w + ' ' + s + 'px ' + ff; };
        var fit = function (s, w) { s = String(s == null ? '' : s); if (p.measureText(s).width <= w) return s; while (s.length > 1 && p.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; };
        var C = function (s, x, yy) { p.direction = 'rtl'; p.textAlign = 'center'; p.fillText(s, x, yy); };
        var Rt = function (s, x, yy) { p.direction = 'rtl'; p.textAlign = 'right'; p.fillText(s, x, yy); };
        var stamp = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 16).replace('T', ' ');
        var brs = []; rows.forEach(function (x) { if (brs.indexOf(x.t.branch) < 0) brs.push(x.t.branch); });
        var head = function () {
          p.fillStyle = '#2b323a'; p.fillRect(M, y, W - 2 * M, HH); p.fillStyle = '#fff'; F(700, 22);
          cols.forEach(function (c) { C(c[1], (c.l + c.r) / 2, y + HH / 2 + 1); }); y += HH;
        };
        var page = function () {
          cv = document.createElement('canvas'); cv.width = W; cv.height = H; p = cv.getContext('2d'); pages.push(cv);
          p.fillStyle = '#fff'; p.fillRect(0, 0, W, H); p.textBaseline = 'middle';
          p.fillStyle = ink; F(700, 38); Rt('كشف الخصومات غير المنزَّلة', W - M, M + 20);
          p.fillStyle = sub; F(500, 23); Rt((S.settings.companyName || '') + (brs.length ? ' — ' + brs.join('، ') : ''), W - M, M + 66);
          F(500, 21); p.direction = 'rtl'; p.textAlign = 'left';
          p.fillText('التاريخ: ' + stamp, M, M + 14); p.fillText('العدد: ' + rows.length, M, M + 46); p.fillText('أعدّه: ' + (S.user.fullName || S.user.username), M, M + 78);
          p.strokeStyle = '#6d5bd0'; p.lineWidth = 4; p.beginPath(); p.moveTo(M, M + 108); p.lineTo(W - M, M + 108); p.stroke();
          y = M + 128; head();
        };
        page();
        rows.forEach(function (x, i) {
          if (y + RH > H - M - 70) page();
          var t = x.t, my = y + RH / 2 + 1;
          p.strokeStyle = line; p.lineWidth = 1.5; p.strokeRect(M, y, W - 2 * M, RH);
          cols.forEach(function (c) { p.beginPath(); p.moveTo(c.l, y); p.lineTo(c.l, y + RH); p.stroke(); });
          cols.forEach(function (c) {
            var mx = (c.l + c.r) / 2, w = c[2] - 16; p.fillStyle = ink;
            if (c[0] === 'chk') { p.strokeStyle = ink; p.lineWidth = 2.5; p.strokeRect(mx - 15, y + RH / 2 - 15, 30, 30); }
            else if (c[0] === 'n') { F(500, 21); C(String(i + 1), mx, my); }
            else if (c[0] === 'name') { F(600, 23); Rt(fit(t.vendorName, w - 8), c.r - 12, my); }
            else if (c[0] === 'id') { F(500, 20); C(fit(t.id, w), mx, my); }
            else if (c[0] === 'br') { F(500, 20); C(fit(t.branch, w), mx, my); }
            else if (c[0] === 'amt') { F(700, 23); p.direction = 'ltr'; p.textAlign = 'center'; p.fillText(amt(t), mx, my); }
            else if (c[0] === 'disc') { F(700, 22); C(fit(x.lab, w), mx, my); }
            else if (c[0] === 'dt') { F(500, 20); p.direction = 'ltr'; p.textAlign = 'center'; p.fillText(x.d, mx, my); }
          });
          y += RH;
        });
        pages.forEach(function (c, i) {
          p = c.getContext('2d'); p.textBaseline = 'middle'; p.fillStyle = sub; F(500, 20);
          p.strokeStyle = line; p.lineWidth = 1.5; p.beginPath(); p.moveTo(M, H - M - 34); p.lineTo(W - M, H - M - 34); p.stroke();
          Rt('إعداد: أصيل أمين', W - M, H - M - 8); C('ضع علامة ✓ في خانة «تم» بعد إنزال الخصم في النظام المحاسبي', W / 2, H - M - 8);
          p.direction = 'rtl'; p.textAlign = 'left'; p.fillText('صفحة ' + (i + 1) + ' من ' + pages.length, M, H - M - 8);
        });
        var imgs = [];
        for (var k = 0; k < pages.length; k++) {
          var bl = await new Promise(function (res) { pages[k].toBlob(res, 'image/jpeg', 0.9); });
          imgs.push({ w: W, h: H, data: new Uint8Array(await bl.arrayBuffer()) });
        }
        var pdf = pdfBuild(imgs, 841.89, 595.28), a = document.createElement('a');
        a.href = URL.createObjectURL(pdf); a.download = 'خصومات_غير_منزلة_' + todayStr() + '.pdf';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 8000);
        window._dcPdf = { pages: pages.length, rows: rows.length, size: pdf.size, name: a.download };
        toast('تم حفظ ' + rows.length + ' خصم في ' + pages.length + (pages.length === 1 ? ' صفحة' : ' صفحات'));
      })().catch(function (e) { try { toast((e && e.message) || 'تعذّر إنشاء الملف', !0); } catch (x) {} }).then(function () { try { busy(btn, !1); btn.innerHTML = keep; } catch (e) {} });
    }, 30);
  }

  window.tammDisc = { list: list, label: label, open: open };
  var q = 0;
  function obs() { try { new MutationObserver(function () { if (!q) { q = 1; setTimeout(function () { q = 0; banner(); }, 200); } }).observe(document.querySelector('#view') || document.body, { childList: true, subtree: true }); } catch (e) {} }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', obs) : obs();
})();

/* ===== صلاحيات اختيارية لكل مستخدم + مسمّى مخصص ===== */
(function () {
  'use strict';
  var KEYS = [['up', 'رفع الحوالات وتعديلها'], ['over', 'الرفع فوق رصيد الفرع'], ['rc', 'الاطلاع على الإيصالات'], ['bal', 'رؤية رصيد الفرع'], ['conf', 'تأكيد استلام الإيصال'], ['disc', 'تذكير الخصومات'], ['chat', 'المراسلة مع مسؤول التحويلات']];
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function DEF() { try { return (S.C && S.C.PERM_DEF) || {}; } catch (e) { return {}; } }
  var extra = null;

  function mount(t) {
    var f = document.querySelector('#uf'), sel = f && f.querySelector('#ufRole'), acts = f && f.querySelector('.acts');
    if (!f || !sel || !acts || f.querySelector('#pmBox')) return;
    var up = f.querySelector('#ufUpW'); if (up) up.style.display = 'none';
    var w = document.createElement('div'); w.id = 'pmBox'; w.style.gridColumn = '1 / -1';
    w.innerHTML = '<div><label class="lbl" for="pmTitle">مسمّى مخصص <span style="font-weight:400;color:var(--ink-3)">(اختياري — يظهر بدل اسم الصلاحية)</span></label><input class="field" id="pmTitle" maxlength="40" placeholder="مثال: مشرف خضار" value="' + h((t && t.title) || '') + '"></div>' +
      '<div id="pmW" hidden><div class="pm-h"><b>ما يقدر يسويه</b><span class="pm-tag" id="pmTag" hidden>معدَّل عن الافتراضي</span><button type="button" class="btn ghost sm" id="pmRst">↺ إرجاع للافتراضي</button></div><div class="pm-l" id="pmL"></div></div>';
    acts.parentNode.insertBefore(w, acts);
    var cur = {};
    function draw() {
      var d = DEF()[sel.value], box = w.querySelector('#pmW');
      box.hidden = !d; if (!d) return;
      var diff = false;
      w.querySelector('#pmL').innerHTML = KEYS.map(function (k) {
        var on = !!cur[k[0]], ch = on !== !!d[k[0]]; if (ch) diff = true;
        return '<label class="pm-r"><span>' + k[1] + (ch ? '<em>● معدَّل</em><small>الافتراضي لهذه الصلاحية: ' + (d[k[0]] ? 'نعم' : 'لا') + '</small>' : '') + '</span><input type="checkbox" class="pm-sw" data-pm="' + k[0] + '"' + (on ? ' checked' : '') + '></label>';
      }).join('');
      w.querySelector('#pmTag').hidden = !diff; w.querySelector('#pmRst').hidden = !diff;
      [].forEach.call(w.querySelectorAll('[data-pm]'), function (c) { c.onchange = function () { cur[c.dataset.pm] = c.checked ? 1 : 0; draw(); }; });
    }
    function reset() { cur = Object.assign({}, DEF()[sel.value] || {}); draw(); }
    if (t && t.perms && DEF()[t.role]) { cur = Object.assign({}, t.perms); draw(); } else reset();
    sel.addEventListener('change', reset);
    w.querySelector('#pmRst').onclick = reset;
    extra = function () {
      if (!w.isConnected) return null;
      var o = { title: w.querySelector('#pmTitle').value };
      if (DEF()[sel.value]) o.perms = Object.assign({}, cur);
      return o;
    };
  }
  function hook() {
    if (typeof window.userForm !== 'function' || typeof window.call !== 'function') return false;
    if (!window.userForm._pm) {
      var u0 = window.userForm;
      window.userForm = function (t) { var r = u0.apply(this, arguments); try { mount(t); } catch (e) {} return r; };
      for (var k in u0) try { window.userForm[k] = u0[k]; } catch (e) {}
      window.userForm._pm = 1;
    }
    if (!window.call._pm) {
      var c0 = window.call;
      window.call = function (fn, tok, a) {
        if (fn === 'saveUser' && a && typeof a === 'object' && extra) { try { var x = extra(); if (x) arguments[2] = Object.assign({}, a, x); } catch (e) {} }
        return c0.apply(this, arguments);
      };
      for (var j in c0) try { window.call[j] = c0[j]; } catch (e) {}
      window.call._pm = 1;
    }
    return true;
  }
  /* إخفاء ما أُطفئ للمستخدم الحالي */
  function apply() {
    try {
      var p = S && S.user && S.user.perms, c = document.documentElement.classList;
      c.toggle('np-up', !!p && !p.up); c.toggle('np-bal', !!p && !p.bal); c.toggle('np-chat', !!p && !p.chat);
    } catch (e) {}
  }
  var iv = setInterval(function () { if (hook()) clearInterval(iv); }, 250);
  setInterval(apply, 1500);
  window.tammPerm = function (k) { try { var p = S.user && S.user.perms; return !p || !!p[k]; } catch (e) { return true; } };
})();

/* ===== شريط الطلبات المختصر: الحالة / اليوم / تصفية / تصدير في أزرار، وإخفاء الأشرطة العلوية حسب الإعدادات ===== */
(function () {
  'use strict';
  function $1(s, r) { return (r || document).querySelector(s); }
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var openPop = null;
  function close() { if (openPop) { openPop.hidden = true; openPop = null; } }
  function toggle(p) {
    var was = openPop === p; close(); if (was) return;
    p.hidden = false; openPop = p; p.style.transform = '';
    try { if (getComputedStyle(p).position !== 'fixed') { var r = p.getBoundingClientRect(), dx = r.left < 8 ? 8 - r.left : (r.right > innerWidth - 8 ? innerWidth - 8 - r.right : 0); if (dx) p.style.transform = 'translateX(' + Math.round(dx) + 'px)'; } } catch (e) {}
  }
  document.addEventListener('click', function (e) { if (openPop && !e.target.closest('.tb-w')) close(); }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

  function wrap(id, label) {
    var w = document.createElement('div'); w.className = 'tb-w';
    w.innerHTML = '<button type="button" class="tb-b" id="' + id + '">' + label + '</button><div class="tb-pop" hidden></div>';
    var b = w.firstChild, p = w.lastChild;
    b.onclick = function () { if (b._fill) b._fill(p); toggle(p); };
    return w;
  }
  function chipText(c) { var n = c.querySelector('.c'); return [(c.firstChild && c.firstChild.nodeType === 3 ? c.firstChild.nodeValue : c.textContent.replace(n ? n.textContent : '', '')).trim(), n ? n.textContent.trim() : '']; }
  function listPop(hostSel, itemSel) {
    return function (p) {
      var items = [].slice.call(document.querySelectorAll(hostSel + ' ' + itemSel));
      p.className = 'tb-pop tb-list';
      p.innerHTML = items.map(function (c, i) { var t = chipText(c); return '<button type="button" data-i="' + i + '"' + (c.classList.contains('on') ? ' class="on"' : '') + '><span>' + h(t[0]) + '</span><b class="num">' + h(t[1]) + '</b></button>'; }).join('');
      [].forEach.call(p.children, function (b) { b.onclick = function () { close(); var c = items[Number(b.dataset.i)]; c && c.click(); }; });
    };
  }
  function build() {
    var bar = $1('#reqView .bar'); if (!bar || bar.dataset.tb || !$1('#fq', bar)) return;
    bar.dataset.tb = 1; bar.classList.add('tb2');
    var fn = $1('#fn', bar), fq = $1('#fq', bar);
    var st = wrap('tbSt', ''), dy = wrap('tbDay', ''), fl = wrap('tbF', ''), ex = wrap('tbX', 'تصدير <i>▾</i>');
    st.firstChild._fill = listPop('#chips', '.chip'); dy.firstChild._fill = listPop('#days', 'button');
    var fp = fl.lastChild; fp.className = 'tb-pop tb-form';
    fp.innerHTML = '<div class="tb-fh"><b>تصفية</b><button type="button" class="tb-clr" id="tbClr">مسح الكل</button></div><div class="tb-g"></div>';
    var g = fp.lastChild;
    ['#fbank', '#fb', '#fg', '#fr', '#fu', '#fo', '#fa', '#fd', '#fs'].forEach(function (s) { var e = $1(s, bar); if (e) { if (s === '#fa') e.style.width = ''; g.appendChild(e); } });
    $1('#tbClr', fp).onclick = function () {
      try { ['branch', 'group', 'reason', 'by', 'bank', 'sort', 'aop', 'aval'].forEach(function (k) { if (k in S.f || k === 'by') S.f[k] = ''; }); S.sel.clear(); close(); renderRequests(); } catch (e) {}
    };
    var xp = ex.lastChild; xp.className = 'tb-pop tb-list tb-x';
    ['#fp', '#fx'].forEach(function (s) { var e = $1(s, bar); if (e) { e.className = ''; xp.appendChild(e); e.addEventListener('click', function () { setTimeout(close, 50); }); } });
    var dc = document.createElement('button'); dc.type = 'button'; dc.id = 'tbD'; dc.className = 'tb-b tb-dc'; dc.title = 'تذكير الخصومات'; dc.hidden = true;
    dc.onclick = function () { try { window.tammDisc.open(); } catch (e) {} };
    [st, dy, fl, ex, dc].forEach(function (w) { bar.insertBefore(w, fn || null); });
    if (fq.nextSibling !== st) bar.insertBefore(fq, st);
    sync();
  }
  function sync() {
    var bar = $1('#reqView .bar.tb2'); if (!bar) return;
    try {
      var on = $1('#chips .chip.on'), b = $1('#tbSt', bar), t = on ? chipText(on) : ['الكل', ''], k = 'الحالة: ' + t[0] + '|' + t[1];
      if (b && b.dataset.k !== k) { b.dataset.k = k; b.innerHTML = 'الحالة: ' + h(t[0]) + (t[1] ? ' <small class="num">' + h(t[1]) + '</small>' : '') + ' <i>▾</i>'; }
      var days = document.querySelectorAll('#days button'), d = $1('#tbDay', bar), don = $1('#days button.on'), dt = don ? chipText(don) : ['كل الأيام', ''];
      if (d) { d.parentNode.hidden = !days.length; var dk = dt[0]; if (d.dataset.k !== dk) { d.dataset.k = dk; d.innerHTML = 'اليوم: ' + h(dt[0]) + ' <i>▾</i>'; d.classList.toggle('act', !!don && don !== days[0]); } }
      var f = S.f || {}, n = ['branch', 'group', 'reason', 'by', 'bank', 'sort', 'aop'].filter(function (x) { return !!f[x]; }).length, fb = $1('#tbF', bar);
      if (fb && fb.dataset.k !== String(n)) { fb.dataset.k = n; fb.innerHTML = '<span class="tb-gear">⚙</span> تصفية' + (n ? ' <small class="num">' + n + '</small>' : '') + ' <i>▾</i>'; fb.classList.toggle('act', !!n); }
      var dc = $1('#tbD', bar), L = window.tammDisc ? window.tammDisc.list() : { p: [], d: [] }, show = (L.p.length + L.d.length) > 0;
      if (dc) { dc.hidden = !show; var ck = String(L.p.length); if (dc.dataset.k !== ck) { dc.dataset.k = ck; dc.innerHTML = '٪' + (L.p.length ? ' <small class="num gold">' + L.p.length + '</small>' : ''); } }
    } catch (e) {}
  }
  function flags() {
    try {
      var b = (S.settings && S.settings.pro && S.settings.pro.bars) || {}, c = document.documentElement.classList;
      c.toggle('nb-disc', !b.disc); c.toggle('nb-risk', !b.risk); c.toggle('nb-rem', !b.rem);
    } catch (e) {}
  }
  var q = 0;
  function tick() { flags(); build(); sync(); }
  function obs() { try { new MutationObserver(function () { if (!q) { q = 1; setTimeout(function () { q = 0; tick(); }, 60); } }).observe(document.querySelector('#view') || document.body, { childList: true, subtree: true }); } catch (e) {} tick(); }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', obs) : obs();
  setInterval(flags, 2000);
})();

/* ===== ملخص الفرع عند فتحه من شاشة الفروع ===== */
(function () {
  'use strict';
  var per = 'month', mon = '', tile = '', cache = {}, loading = '';
  function $1(s, r) { return (r || document).querySelector(s); }
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ymd(d) { return new Date(d.getTime() + 3 * 36e5).toISOString().slice(0, 10); }
  function range() {
    var now = new Date(), t = ymd(now), y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7));
    var mEnd = function (yy, mm) { return yy + '-' + String(mm).padStart(2, '0') + '-' + String(new Date(Date.UTC(yy, mm, 0)).getUTCDate()).padStart(2, '0'); };
    if (per === 'day') return [t, t];
    if (per === 'week') { var dow = new Date(t + 'T12:00:00Z').getUTCDay(); return [ymd(new Date(now.getTime() - dow * 864e5)), t]; }
    if (per === 'last') { var ly = m === 1 ? y - 1 : y, lm = m === 1 ? 12 : m - 1; return [ly + '-' + String(lm).padStart(2, '0') + '-01', mEnd(ly, lm)]; }
    if (per === 'pick' && /^\d{4}-\d{2}$/.test(mon)) return [mon + '-01', mEnd(Number(mon.slice(0, 4)), Number(mon.slice(5, 7)))];
    return [t.slice(0, 8) + '01', t];
  }
  function months() {
    var out = [], t = ymd(new Date()), y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7));
    for (var i = 0; i < 5; i++) { out.push(y + '-' + String(m).padStart(2, '0')); m--; if (!m) { m = 12; y--; } }
    return out;
  }
  function mName(k) { try { return new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(k + '-15T00:00:00Z')); } catch (e) { return k; } }
  function sum(a) { return a.reduce(function (s, x) { return s + (Number(x.amount) || 0); }, 0); }
  function show() { try { return S.view === 'requests' && S.f && S.f.branch && typeof hasHome === 'function' && hasHome(); } catch (e) { return false; } }

  function draw() {
    var host = $1('#reqView'), old = $1('#brSum');
    if (!host || !show()) { old && old.remove(); return; }
    var br = S.f.branch, r = range(), key = br + '|' + r[0] + '|' + r[1], d = cache[key];
    if (!old) {
      old = document.createElement('section'); old.id = 'brSum'; old.className = 'bs';
      var cr = $1('.crumb', host); cr ? cr.insertAdjacentElement('afterend', old) : host.insertBefore(old, host.firstChild);
    }
    if (!d || Date.now() - d.at > 60000) {
      if (loading !== key) {
        loading = key;
        call('branchSummary', S.token, br, r[0], r[1]).then(function (x) { x.at = Date.now(); cache[key] = x; loading = ''; draw(); })
          .catch(function (e) { loading = ''; cache[key] = { at: Date.now(), err: (e && e.message) || 'تعذّر التحميل', up: [], paid: [] }; draw(); });
      }
      if (!d) { if (old.dataset.k !== 'load' + key) { old.dataset.k = 'load' + key; old.innerHTML = head(r) + '<div class="bs-ld"><span class="spin"></span></div>'; bind(old); } return; }
    }
    var st = ST(), mine = (S.data || []).filter(function (t) { return t.branch === br && !t.shareOnly; });
    var pend = mine.filter(isPending), late = mine.filter(isOverdue), conf = d.paid.filter(function (x) { return x.conf; }), withReq = d.paid.filter(function (x) { return x.req; });
    var ret = d.up.filter(function (x) { return x.status === st.RET || x.status === st.CANC; }), done = d.up.filter(function (x) { return x.status === st.PAID || x.status === st.DONE; });
    var pct = d.up.length ? Math.round(done.length / d.up.length * 100) : 0;
    var sig = [key, d.at, tile, pend.length, late.length].join('|');
    if (old.dataset.k === sig) return; old.dataset.k = sig;
    var T = [['up', '⬆', 'رُفعت', d.up.length, money(sum(d.up)) + ' ر.س', 'b1'], ['paid', '✓', 'تم تحويلها', d.paid.length, money(sum(d.paid)) + ' ر.س' + (d.paid.length - withReq.length ? ' · ' + (d.paid.length - withReq.length) + ' بدون طلب' : ''), 'b2'],
      ['pend', '⏳', 'بانتظار التحويل الآن', pend.length, money(pend.reduce(function (s, t) { return s + netOf(t); }, 0)) + ' ر.س', 'b3'], ['late', '!', 'متأخرة الآن', late.length, money(late.reduce(function (s, t) { return s + netOf(t); }, 0)) + ' ر.س', 'b4'],
      ['conf', '☑', 'أُكّد استلامها', conf.length, 'من ' + withReq.length + ' محوّلة بطلب', 'b5'], ['ret', '↩', 'معادة / ملغاة', ret.length, money(sum(ret)) + ' ر.س', 'b6']];
    var L = tile === 'up' ? d.up : tile === 'paid' ? d.paid : tile === 'conf' ? conf : tile === 'ret' ? ret : null, isPaid = tile === 'paid' || tile === 'conf';
    var html = head(r) + (d.err ? '<div class="err">' + h(d.err) + '</div>' : '') +
      '<div class="bs-g">' + T.map(function (x) { return '<button type="button" class="bs-c' + (tile === x[0] ? ' on' : '') + '" data-bt="' + x[0] + '"><i class="' + x[5] + '">' + x[1] + '</i><span>' + x[2] + '</span><b class="num">' + x[3] + '</b><small class="num">' + h(x[4]) + '</small></button>'; }).join('') + '</div>' +
      (d.up.length ? '<div class="bs-pr"><u style="width:' + pct + '%"></u></div><div class="bs-lg"><span>تحوّل ' + pct + '% من المرفوع في الفترة</span>' + (d.avg != null ? '<span>متوسط مدة التحويل: ' + d.avg + ' يوم</span>' : '') + '</div>' : '');
    if (L) {
      var ttl = { up: 'رُفعت', paid: 'تم تحويلها', conf: 'أُكّد استلامها', ret: 'معادة / ملغاة' }[tile];
      html += '<div class="bs-t"><div class="bs-th"><b>' + ttl + '</b><span class="num">' + L.length + ' · ' + money(sum(L)) + ' ر.س</span></div>' +
        (L.length ? L.slice(0, 300).map(function (x, i) {
          return '<button type="button" class="bs-r" data-bi="' + i + '"><span class="bs-v"><b>' + h(x.name || '—') + '</b><small>' + (isPaid ? (x.req ? '<em class="rq">بطلب</em> ' + h(x.req) + (x.by ? ' · رفعه ' + h(x.by) : '') : '<em class="nr">بدون طلب</em> ' + h(x.id)) : h(x.id) + (x.by ? ' · رفعه ' + h(x.by) : '')) + '</small></span>' +
            '<b class="num">' + money(x.amount) + '</b><span class="num bs-d">' + h(x.date.slice(8, 10) + '/' + x.date.slice(5, 7) + '/' + x.date.slice(0, 4)) + '</span>' +
            '<span class="bs-s">' + (isPaid ? (x.req ? (x.conf ? '<i class="ok">أُكّد الاستلام</i>' : '<i class="wt">بانتظار التأكيد</i>') : '') : h(x.status)) + '</span></button>';
        }).join('') + (L.length > 300 ? '<div class="bs-more">يُعرض أول 300 من ' + L.length + '</div>' : '') : '<div class="bs-more">لا توجد حوالات في هذه الفترة</div>') + '</div>';
    }
    old.innerHTML = html; bind(old, L, isPaid);
  }
  function head(r) {
    var P = [['day', 'اليوم'], ['week', 'هذا الأسبوع'], ['month', 'هذا الشهر'], ['last', 'الشهر الماضي']];
    return '<div class="bs-h"><span class="bs-tt">ملخص الفرع <small class="num">' + h(r[0].slice(8) + '/' + r[0].slice(5, 7)) + ' — ' + h(r[1].slice(8) + '/' + r[1].slice(5, 7) + '/' + r[1].slice(0, 4)) + '</small></span><div class="bs-p">' +
      P.map(function (p) { return '<button type="button" data-bp="' + p[0] + '"' + (per === p[0] ? ' class="on"' : '') + '>' + p[1] + '</button>'; }).join('') + '</div>' +
      '<select class="field bs-m" id="bsMon"><option value="">شهر محدد…</option>' + months().map(function (k) { return '<option value="' + k + '"' + (per === 'pick' && mon === k ? ' selected' : '') + '>' + h(mName(k)) + '</option>'; }).join('') + '</select></div>';
  }
  function bind(el, L, isPaid) {
    [].forEach.call(el.querySelectorAll('[data-bp]'), function (b) { b.onclick = function () { per = b.dataset.bp; mon = ''; draw(); }; });
    var ms = $1('#bsMon', el); if (ms) ms.onchange = function () { if (ms.value) { per = 'pick'; mon = ms.value; } else per = 'month'; draw(); };
    [].forEach.call(el.querySelectorAll('[data-bt]'), function (b) {
      b.onclick = function () {
        var k = b.dataset.bt;
        if (k === 'pend' || k === 'late') {
          tile = ''; var c = $1('#chips .chip[data-k="' + (k === 'pend' ? 'pending' : 'overdue') + '"]'); c && c.click();
          setTimeout(function () { var l = $1('#list'); l && l.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 150); draw(); return;
        }
        tile = tile === k ? '' : k; draw();
      };
    });
    [].forEach.call(el.querySelectorAll('[data-bi]'), function (b) {
      b.onclick = function () {
        var x = L && L[Number(b.dataset.bi)]; if (!x) return;
        var rid = isPaid ? x.req : x.id;
        try {
          if (rid && (S.data || []).some(function (t) { return t.id === rid; })) return openDetails(rid);
          if (isPaid && x.rc) return viewFile('getMovementFile', [x.id], 'إيصال التحويل', null, b);
          if (rid) return viewFile('getFile', [rid, 'receipt'], 'إيصال التحويل', null, b);
          toast('لا يوجد إيصال مرفق لهذه الحوالة');
        } catch (e) {}
      };
    });
  }
  var q = 0;
  function obs() { try { new MutationObserver(function (m) { if (q) return; if (m.every(function (x) { return x.target.closest && x.target.closest('#brSum'); })) return; q = 1; setTimeout(function () { q = 0; draw(); }, 120); }).observe(document.querySelector('#view') || document.body, { childList: true, subtree: true }); } catch (e) {} }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', obs) : obs();
  window.tammBrSum = { draw: draw, reset: function () { cache = {}; } };
})();

/* شريط التنقل السفلي على الجوال: يُنقل خارج الترويسة اللاصقة حتى لا يتحرك مع التمرير في سفاري */
(function () {
  if (window.__navOut) return; window.__navOut = 1;
  var mq = window.matchMedia('(max-width:720px)');
  function place() {
    var nav = document.getElementById('tabs'), top = document.querySelector('header.top'); if (!nav || !top) return;
    var host = top.parentNode;
    if (mq.matches) { if (nav.parentNode !== host) host.appendChild(nav); }
    else if (nav.parentNode !== top) top.appendChild(nav);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place); else place();
  try { mq.addEventListener('change', place); } catch (e) { try { mq.addListener(place); } catch (x) {} }
  setTimeout(place, 800); setTimeout(place, 3000);
})();

/* ===== شاشة الحوالات على الجوال: سطر مختصر لكل حوالة (الاسم والمبلغ + إرسال وطباعة)، والتفاصيل عند الطلب ===== */
(function () {
  if (window.__mvCompact) return; window.__mvCompact = 1;
  var mq = window.matchMedia('(max-width:720px)'), openIds = {};
  function esc2(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mvOf(id) { try { return ((S.mv && S.mv.list) || []).find(function (x) { return x.id === id; }) || null; } catch (e) { return null; } }
  function tell(m, bad) { try { toast(m, !!bad); } catch (e) {} }
  async function fileOf(id) {
    var r = await call('getMovementFile', S.token, id), bin = atob(r.data), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new File([u], r.name || (id + '.pdf'), { type: r.mime || 'application/octet-stream' });
  }
  function download(f) { var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500); }
  async function send(id, tr, btn) {
    var wa = tr.querySelector('[data-mwa]'); if (wa) return wa.click();
    btn.disabled = true;
    try {
      var f = await fileOf(id), m = mvOf(id), txt = m ? 'إيصال حوالة ' + id + ' · ' + (Number(m.amount) || 0).toLocaleString('en-US', { minimumFractionDigits: 2 }) + ' ر.س' : 'إيصال حوالة ' + id;
      if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], text: txt }); } catch (e) { if (!e || e.name !== 'AbortError') download(f); } }
      else { download(f); tell('نُزّل الإيصال على الجهاز لترسله.'); }
    } catch (e) { tell((e && e.message) || 'تعذّر تجهيز الإيصال.', true); }
    btn.disabled = false;
  }
  async function print(id, btn) {
    btn.disabled = true;
    try {
      var f = await fileOf(id), url = URL.createObjectURL(f);
      if (/^image\//.test(f.type)) {
        var box = document.createElement('div'); box.id = 'mvPrint'; box.innerHTML = '<img alt="">';
        var img = box.firstChild; document.body.appendChild(box);
        await new Promise(function (ok) { img.onload = ok; img.onerror = ok; img.src = url; });
        document.documentElement.classList.add('mv-printing');
        var done = function () { document.documentElement.classList.remove('mv-printing'); box.remove(); window.removeEventListener('afterprint', done); };
        window.addEventListener('afterprint', done); setTimeout(done, 60000);
        window.print();
      } else {
        var fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0'; fr.src = url; document.body.appendChild(fr);
        var okp = false;
        await new Promise(function (ok) { fr.onload = ok; setTimeout(ok, 2500); });
        try { fr.contentWindow.focus(); fr.contentWindow.print(); okp = true; } catch (e) {}
        setTimeout(function () { fr.remove(); }, 60000);
        if (!okp) { download(f); tell('الإيصال ملف PDF: نُزّل على الجهاز لتطبعه.'); }
      }
    } catch (e) { tell((e && e.message) || 'تعذّرت طباعة الإيصال.', true); }
    btn.disabled = false;
  }
  function undo() { document.querySelectorAll('#mList tr.mvc').forEach(function (tr) { var h = tr.querySelector('td.mvc-h'); h && h.remove(); tr.classList.remove('mvc', 'open'); }); }
  function run() {
    var list = document.getElementById('mList'); if (!list) return;
    if (!mq.matches) return undo();
    list.querySelectorAll('table.tbl tbody tr:not(.mv-day):not(.mv-rec):not(.mvc)').forEach(function (tr) {
      var idc = tr.querySelector('td.mono'); if (!idc) return;
      var id = idc.textContent.trim(); if (!/^M-/.test(id)) return;
      var m = mvOf(id), nb = tr.querySelector('td.wrap b'), ab = tr.querySelector('td.num b'), has = !!tr.querySelector('[data-mf]');
      var dir = 'out'; try { dir = S.mv.dir || 'out'; } catch (e) {}
      var br = m ? (dir === 'out' ? m.fromBranch : m.toBranch) || '' : '', d = m ? String(m.date || '').slice(0, 10) : '', dm = d ? d.slice(8, 10) + '-' + d.slice(5, 7) : '';
      var td = document.createElement('td'); td.className = 'mvc-h'; td.setAttribute('data-l', '');
      var gd = false; try { gd = S.mv.cat === 'gd'; } catch (e) {}
      td.innerHTML = (gd ? '<span class="mvc-i gd">B2B</span>' : '<span class="mvc-i"><svg class="ic"><use href="#i-receipt"/></svg></span>') +
        '<span class="mvc-m"><b>' + esc2(nb ? nb.textContent.trim() : (m && m.toName) || 'حوالة') + '</b><span class="mvc-a num">' + esc2(ab ? ab.textContent.trim() : '') + ' <small>ر.س</small></span><span class="mvc-x">' + esc2([br, dm].filter(Boolean).join(' · ')) + '</span></span>' +
        '<span class="mvc-b">' + (has ? '<button type="button" class="btn ghost sm" data-mvs>إرسال</button><button type="button" class="btn ghost sm" data-mvp>طباعة</button>' : '') + '<button type="button" class="btn ghost sm mvc-t" data-mvt aria-label="التفاصيل">⌄</button></span>';
      tr.appendChild(td); tr.classList.add('mvc'); if (openIds[id]) tr.classList.add('open');
      var s = td.querySelector('[data-mvs]'), p = td.querySelector('[data-mvp]'), t = td.querySelector('[data-mvt]');
      s && (s.onclick = function () { send(id, tr, s); });
      p && (p.onclick = function () { print(id, p); });
      t.onclick = function () { var on = tr.classList.toggle('open'); if (on) openIds[id] = 1; else delete openIds[id]; t.textContent = on ? '⌃' : '⌄'; };
      if (openIds[id]) t.textContent = '⌃';
    });
  }
  var st = document.createElement('style');
  st.textContent = '@media(max-width:720px){#mList .tbl tr.mvc{display:flex;flex-direction:column;padding:9px 12px}#mList .tbl tr.mvc>td:not(.mvc-h){display:none}#mList .tbl tr.mvc.open>td:not(.mvc-h){display:flex}' +
    '#mList .tbl tr.mvc>td.mvc-h{order:-1;display:flex;align-items:center;gap:10px;padding:0;justify-content:flex-start;text-align:start}#mList .tbl tr.mvc.open>td.mvc-h{padding-bottom:8px;margin-bottom:6px;border-bottom:1px dashed var(--line)}' +
    '.mvc-i{flex:none;width:40px;height:40px;border-radius:11px;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent)}.mvc-i .ic{width:20px;height:20px}.mvc-i.gd{background:#0f3d2e!important;color:#5fe0b0!important;font:800 11px inherit;font-family:inherit;border:1px solid #1f7a5a}#mCat{flex-wrap:nowrap;overflow-x:auto;max-width:100%}#mCat button{white-space:nowrap}html[data-theme=dark] .mvc-i{background:rgba(71,198,255,.1);color:var(--glow)}' +
    '.mvc-m{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;text-align:start}.mvc-m b{font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mvc-a{font-weight:700;font-size:14px}.mvc-a small{font-weight:400;font-size:10.5px;color:var(--ink-3)}.mvc-x{font-size:10.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.mvc-b{flex:none;display:flex;gap:4px}.mvc-b .btn{padding:6px 8px;min-height:0;font-size:12px}.mvc-b .mvc-t{padding:6px 10px}}' +
    '#mvPrint{display:none}@media print{html.mv-printing body>*{display:none!important}html.mv-printing #mvPrint{display:block!important}html.mv-printing #mvPrint img{max-width:100%;max-height:100vh;display:block;margin:0 auto}}';
  document.head.appendChild(st);
  function hook() {
    var v = document.getElementById('view'); if (!v) return setTimeout(hook, 500);
    var tm = 0; new MutationObserver(function () { clearTimeout(tm); tm = setTimeout(run, 60); }).observe(v, { childList: true, subtree: true });
    run();
  }
  hook();
  try { mq.addEventListener('change', run); } catch (e) {}
})();

/* ===== الحوالات المسجلة بلا اسم مستفيد: تُقرأ أسماؤها من الإيصالات تلقائياً على جهاز المسؤول (مرة لكل حوالة) ===== */
(function () {
  if (window.__mvAutoNames) return; window.__mvAutoNames = 1;
  var tried = {}, last = 0;
  function run() {
    try {
      var b = document.getElementById('mvRead'); if (!b || b.disabled || S.mvReading || Date.now() - last < 20000) return;
      var list = ((S.mv && S.mv.list) || []).filter(function (u) { return !u.toBranch && u.hasReceipt && !tried[u.id]; });
      var G = /^(?:[A-Za-z]{1,2}\s+){2,}[A-Za-z]{1,2}$/;
      var need = list.filter(function (u) { var n = String(u.toName || '').replace(/[?\s]/g, ''); return !n || G.test(String(u.toName || '').trim()); });
      if (!need.length) return;
      need.forEach(function (u) { tried[u.id] = 1; });
      last = Date.now(); b.click();
    } catch (e) {}
  }
  setInterval(run, 2500);
})();


/* ===== بطاقة المستخدم: المجموعة التي يطّلع عليها (الكل أو مجموعة واحدة) ===== */
(function () {
  if (window.__tammGrp) return; window.__tammGrp = 1;
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var st = document.createElement('style');
  st.textContent = 'html.np-grp #tabs .tab[data-v=reports]{display:none!important}#ugBox{margin-top:12px}#ugBox .sec-s{margin:6px 0 0}';
  document.head.appendChild(st);
  var extra = null;
  function mount(t) {
    var f = document.querySelector('#uf'), sel = f && f.querySelector('#ufRole'); if (!f || !sel || f.querySelector('#ugBox')) return;
    var groups = []; try { groups = (S.settings && S.settings.vendorGroups) || []; } catch (e) {}
    var cur = (t && t.grp) || '';
    var box = document.createElement('div'); box.id = 'ugBox';
    box.innerHTML = '<label class="lbl" for="ugSel">المجموعة التي يطّلع عليها</label><select class="field" id="ugSel"><option value="">الكل</option>' +
      groups.concat(cur && groups.indexOf(cur) < 0 ? [cur] : []).map(function (g) { return '<option' + (g === cur ? ' selected' : '') + '>' + h(g) + '</option>'; }).join('') + '</select><p class="sec-s" id="ugHint"></p>';
    var pm = f.querySelector('#pmBox'); if (pm) pm.parentNode.insertBefore(box, pm); else { var acts = f.querySelector('.modal-foot') || f.lastElementChild; f.insertBefore(box, acts); }
    var s = box.querySelector('#ugSel'), hint = box.querySelector('#ugHint');
    function draw() {
      var on = !!(S.C.PERM_DEF && S.C.PERM_DEF[sel.value]); box.hidden = !on;
      hint.textContent = s.value ? 'يشوف طلبات وحوالات وإيصالات موردي «' + s.value + '» في فرعه فقط، ويرفع لهم فقط. التقارير لا تظهر له.' : 'الكل = يشوف كل مجموعات فرعه.';
    }
    s.onchange = draw; sel.addEventListener('change', draw); draw();
    extra = function () { return box.isConnected ? { grp: box.hidden ? '' : s.value } : null; };
  }
  function hook() {
    if (typeof window.userForm !== 'function' || typeof window.call !== 'function' || !window.tammPerm) return false;
    if (!window.userForm._ug) {
      var u0 = window.userForm;
      window.userForm = function (t) { var r = u0.apply(this, arguments); try { mount(t); } catch (e) {} return r; };
      for (var k in u0) try { window.userForm[k] = u0[k]; } catch (e) {}
      window.userForm._ug = 1;
    }
    if (!window.call._ug) {
      var c0 = window.call;
      window.call = function (fn, tok, a) {
        if (fn === 'saveUser' && a && typeof a === 'object' && extra) { try { var x = extra(); if (x) arguments[2] = Object.assign({}, a, x); } catch (e) {} }
        return c0.apply(this, arguments);
      };
      for (var j in c0) try { window.call[j] = c0[j]; } catch (e) {}
      window.call._ug = 1;
    }
    return true;
  }
  var iv = setInterval(function () { if (hook()) clearInterval(iv); }, 300);
  setInterval(function () { try { document.documentElement.classList.toggle('np-grp', !!(S.user && S.user.grp)); } catch (e) {} }, 1200);
})();

/* ===== محاسب أكثر من فرع: زر واحد في بطاقة الرصيد يختار منه «الإجمالي» أو فرعاً بعينه ===== */
(function () {
  if (window.__heroPick) return; window.__heroPick = 1;
  var st = document.createElement('style');
  st.textContent = '.hero-pick{display:flex;justify-content:center;margin:12px 0 0}' +
    '.hero-pick label{display:inline-flex;align-items:center;gap:7px;max-width:100%;border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.08);border-radius:99px;padding:0 12px 0 6px;cursor:pointer}' +
    '.hero-pick .ic{width:16px;height:16px;flex:none;opacity:.9}' +
    '.hero-pick select{appearance:auto;-webkit-appearance:menulist;border:0;background:transparent;color:inherit;font:600 13px inherit;font-family:inherit;padding:7px 2px;max-width:240px;min-width:0;cursor:pointer;outline:0}' +
    '.hero-pick select option{color:#0B1F3A;background:#fff}';
  document.head.appendChild(st);
  document.addEventListener('change', function (ev) {
    var b = ev.target && ev.target.matches && ev.target.matches('.hero-pick select[data-hbs]') ? ev.target : null; if (!b) return;
    try {
      S.heroBr = b.value || '';
      var sec = b.closest('section.hero'); if (sec && typeof heroHtml === 'function') sec.outerHTML = heroHtml();
    } catch (e) {}
  });
})();

/* ===== جدول المستخدمين: من له أكثر من فرع يظهر أول فرع وزر بعدد الباقي يفتح القائمة كاملة ===== */
(function () {
  if (window.__ubrPop) return; window.__ubrPop = 1;
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var st = document.createElement('style');
  st.textContent = '.ubr-more{border:1px solid var(--line);background:transparent;color:var(--accent);border-radius:99px;padding:2px 9px;font:700 11.5px inherit;font-family:inherit;cursor:pointer;white-space:nowrap;margin-inline-start:4px}html[data-theme=dark] .ubr-more{color:var(--glow)}' +
    '#ubrPop{position:fixed;z-index:350;width:min(320px,calc(100vw - 24px));max-height:60vh;overflow:auto;background:var(--card,#fff);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:12px 14px;box-shadow:0 14px 40px rgba(0,0,0,.28)}' +
    '#ubrPop b{display:block;font-size:13px;margin-bottom:8px}#ubrPop span{display:inline-block;border:1px solid var(--line);border-radius:99px;padding:4px 10px;font-size:12px;margin:3px}';
  document.head.appendChild(st);
  function close() { var p = document.getElementById('ubrPop'); p && p.remove(); }
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-ubr]') : null;
    if (!b) { if (!(ev.target && ev.target.closest && ev.target.closest('#ubrPop'))) close(); return; }
    ev.preventDefault(); ev.stopPropagation();
    var open = document.getElementById('ubrPop'); if (open && open.dataset.u === b.getAttribute('data-ubr')) return close();
    close();
    var u = null; try { u = (S.users || []).find(function (x) { return x.username === b.getAttribute('data-ubr'); }); } catch (e) {}
    if (!u) return;
    var list = String(u.branch || '').split(/\s*[،|]\s*/).filter(Boolean);
    var p = document.createElement('div'); p.id = 'ubrPop'; p.dataset.u = u.username;
    p.innerHTML = '<b>فروع ' + h(u.fullName || u.username) + ' (' + list.length + ')</b>' + list.map(function (x) { return '<span>' + h(x) + '</span>'; }).join('');
    document.body.appendChild(p);
    var r = b.getBoundingClientRect(), w = p.offsetWidth, ht = p.offsetHeight;
    var left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), window.innerWidth - w - 12), top = r.bottom + 8;
    if (top + ht > window.innerHeight - 12) top = Math.max(12, r.top - ht - 8);
    p.style.left = left + 'px'; p.style.top = top + 'px';
  }, true);
  window.addEventListener('scroll', function (e) { if (e.target && e.target.id === 'ubrPop') return; close(); }, true);
  window.addEventListener('resize', close);
})();

/* ===== تحديث أرصدة الفروع من صورة كشف الأرصدة ===== */
(function () {
  'use strict';
  var ROLES = ['officer', 'admin', 'accmgr'], MAXF = 4, st = null;
  var CAM = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.4"/></svg>';
  var PIC = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg>';
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function m2(n) { return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function lat(s) { return String(s == null ? '' : s).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); }); }
  function dg(s) { return lat(s).replace(/\D/g, ''); }
  function can() { try { return !!(S && S.user && ROLES.indexOf(S.user.role) >= 0 && ((S.settings || {}).branches || []).length); } catch (e) { return false; } }
  function body() { return document.getElementById('biBody'); }

  /* ---------- قراءة النص: أرقام الحسابات والأرصدة ---------- */
  function parse(text) {
    var s = lat(text).replace(/٫/g, '.').replace(/[٬،]/g, ',').replace(/[−–—]/g, '-'), toks = [];
    s = s.replace(/[0-9OoIl|.,]{4,}/g, function (w) { return (w.match(/\d/g) || []).length >= 3 ? w.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1') : w; });
    s.split(/[^0-9.,\-]+/).forEach(function (w) {
      if (!w) return;
      var neg = /^-\d/.test(w); w = w.replace(/^[-.,]+|[-.,]+$/g, '');
      if (!w) return;
      if (/^\d{12,26}$/.test(w)) { toks.push({ k: 'A', v: w }); return; }
      if (/^\d{1,3}([.,]\d{3})*[.,]\d{2}$/.test(w) || /^\d+[.,]\d{2}$/.test(w)) toks.push({ k: 'M', v: (neg ? -1 : 1) * Number(w.replace(/[.,]/g, '')) / 100 });
    });
    var runs = [];
    toks.forEach(function (t) { var l = runs[runs.length - 1]; if (l && l.k === t.k) l.v.push(t.v); else runs.push({ k: t.k, v: [t.v] }); });
    var out = { rows: [], unsure: false };
    if (!runs.some(function (r) { return r.k === 'A'; })) return out;
    var first = runs[0].k, last = runs[runs.length - 1].k, after;
    if (first === 'A') after = true;
    else if (last === 'A') after = false;
    else {
      var aRuns = runs.filter(function (r) { return r.k === 'A'; });
      if (aRuns.length === 1) {
        var n1 = aRuns[0].v.length, fa = runs[0].v.length, la = runs[runs.length - 1].v.length;
        var okB = fa >= n1 && fa % n1 === 0, okA = la >= n1 && la % n1 === 0;
        after = okA || !okB; if (okA === okB) out.unsure = true;
      } else {
        var mid = runs.slice(1, -1).filter(function (r) { return r.k === 'M'; }).map(function (r) { return r.v.length; }), typ0 = mode(mid);
        var fB = runs[0].v.length === typ0, lA = runs[runs.length - 1].v.length === typ0;
        after = lA || !fB; if (fB === lA) out.unsure = true;
      }
    }
    var single = [];
    runs.forEach(function (r, i) { if (r.k === 'A' && r.v.length === 1) { var m = runs[after ? i + 1 : i - 1]; if (m && m.k === 'M') single.push(m.v.length); } });
    var typ = mode(single);
    /* عمود كامل انفصل عن صفوفه: إن كان المنفصل هو الرصيد (والملتصق ثابت القيمة) يؤخذ المنفصل بترتيبه */
    var edgeOk = null;
    var nA = toks.filter(function (t) { return t.k === 'A'; }).length, allSingle = runs.every(function (r) { return r.k !== 'A' || r.v.length === 1; });
    if (allSingle && nA > 1 && typ != null) {
      var edge = runs[after ? runs.length - 1 : 0];
      if (edge.k === 'M' && edge.v.length - typ >= nA) {
        var blk = after ? edge.v.slice(typ) : edge.v.slice(0, edge.v.length - typ), near = [];
        blk = after ? blk.slice(0, nA) : blk.slice(-nA);
        runs.forEach(function (r, i) { if (r.k === 'A') { var m = runs[after ? i + 1 : i - 1]; if (m && m.k === 'M') near.push(after ? m.v[0] : m.v[m.v.length - 1]); } });
        var vary = function (a) { return a.some(function (x) { return x !== a[0]; }); };
        if (!vary(blk)) edgeOk = edge;
        if (vary(blk)) {
          out.unsure = true;
          if (!vary(near)) { var j0 = 0; runs.forEach(function (r) { if (r.k === 'A') out.rows.push({ acct: r.v[0], amount: blk[j0++], unsure: false }); }); return out; }
        }
      }
    }
    runs.forEach(function (r, i) {
      if (r.k !== 'A') return;
      var m = runs[after ? i + 1 : i - 1], n = r.v.length;
      if (!m || m.k !== 'M') { out.unsure = true; out.lost = (out.lost || 0) + n; r.v.forEach(function (a) { out.rows.push({ acct: a, amount: null, unsure: true }); }); return; }
      if (n === 1) { var bad1 = m.v.length !== typ && m !== edgeOk; out.rows.push({ acct: r.v[0], amount: bad1 ? null : (after ? m.v[0] : m.v[m.v.length - 1]), unsure: bad1 }); return; }
      if (m.v.length < n || m.v.length % n !== 0) { out.unsure = true; out.lost = (out.lost || 0) + n; r.v.forEach(function (a) { out.rows.push({ acct: a, amount: null, unsure: true }); }); return; }
      var vals = after ? m.v.slice(0, n) : m.v.slice(-n);
      r.v.forEach(function (a, j) { out.rows.push({ acct: a, amount: vals[j], unsure: false }); });
    });
    return out;
  }
  function mode(a) { var c = {}, b = null; a.forEach(function (x) { c[x] = (c[x] || 0) + 1; if (b === null || c[x] > c[b]) b = x; }); return b === null ? null : Number(b); }

  /* ---------- مطابقة الحسابات مع الفروع ---------- */
  function nz(x) { return dg(x).replace(/^0+/, ''); }
  function eq(a, b) {
    var t = nz(a), r = nz(b); if (!t || !r) return false;
    if (t === r || Math.min(t.length, r.length) >= 10 && (t.slice(-r.length) === r || r.slice(-t.length) === t)) return true;
    var k = function (x) { return x.length >= 13 && x.length <= 21 ? x.slice(0, 3) + x.slice(-7) : ''; };
    return !!k(t) && k(t) === k(r);
  }
  function accts(b) {
    var l = [];
    if (dg(b.accountNo)) l.push(dg(b.accountNo));
    if (/^SA/i.test(String(b.iban || ''))) l.push(dg(String(b.iban).slice(6)));
    String(b.extra || '').split(/[\s,،;|]+/).forEach(function (x) { if (x) l.push(dg(/^SA/i.test(x) ? x.slice(6) : x)); });
    return l.filter(String);
  }
  function regCount(b) { var u = [], l = accts(b); if (dg(b.accountNo) && /^SA/i.test(String(b.iban || ''))) l.splice(1, 1); l.forEach(function (a) { if (!u.some(function (x) { return eq(x, a); })) u.push(a); }); return u.length; }
  function build(rows) {
    var brs = ((S.settings || {}).branches || []).filter(function (b) { return b.active !== false; }), bal = S.bal || {};
    var uniq = [];
    rows.forEach(function (r) { var i = -1; uniq.forEach(function (x, j) { if (nz(x.acct) === nz(r.acct)) i = j; }); if (i >= 0) uniq[i] = r; else uniq.push(r); });
    var by = {}, unknown = [];
    uniq.forEach(function (r) {
      var b = brs.filter(function (x) { return accts(x).some(function (a) { return nz(a) === nz(r.acct); }); })[0] ||
        brs.filter(function (x) { return eq(x.accountNo, r.acct); })[0] ||
        brs.filter(function (x) { return accts(x).some(function (a) { return eq(a, r.acct); }); })[0];
      if (!b) { unknown.push(r); return; }
      (by[b.name] = by[b.name] || []).push(r);
    });
    var list = [], missing = [];
    brs.forEach(function (b) {
      var l = by[b.name]; if (!l) { if (accts(b).length) missing.push(b.name); return; }
      var reg = regCount(b), o = bal[b.name], part = l.length < reg, uns = l.some(function (x) { return x.amount == null; }), chk = l.some(function (x) { return x.check; });
      var sum = part || uns ? null : Math.round(l.reduce(function (p, x) { return p + x.amount; }, 0) * 100) / 100;
      list.push({ name: b.name, b: b, accts: l, amount: sum, old: o ? Number(o.amount) || 0 : null, reg: reg, part: part, unsure: uns, check: chk && !part && !uns });
    });
    return { list: list, unknown: unknown, missing: missing, nAcc: uniq.length };
  }

  /* ---------- تجهيز الصورة: كل صف من الجدول في سطر واحد متقارب ---------- */
  function bands(sum, minLen, join, thr) {
    var out = [], i = 0, n = sum.length;
    while (i < n) {
      if (sum[i] > thr) { var j = i; while (j < n && sum[j] > thr) j++; if (out.length && i - out[out.length - 1][1] <= join) out[out.length - 1][1] = j; else out.push([i, j]); i = j; } else i++;
    }
    return out.filter(function (b) { return b[1] - b[0] >= minLen; });
  }
  function skew(g, ink, W, H) {
    var pts = [], step = Math.max(1, Math.round(W * H / 1500000)), x, y, best = 0, bs = -1;
    for (y = 0; y < H; y++) for (x = 1 + (y % step); x < W; x += step) if (ink[y * W + x]) pts.push(x, y);
    if (pts.length < 400) return 0;
    for (var a = -6; a <= 6.001; a += 0.25) {
      var t = Math.tan(a * Math.PI / 180), hs = new Float32Array(H + 2 * W), sc = 0, i;
      for (i = 0; i < pts.length; i += 2) hs[Math.round(pts[i + 1] + pts[i] * t) + W]++;
      for (i = 0; i < hs.length; i++) sc += hs[i] * hs[i];
      if (sc > bs) { bs = sc; best = a; }
    }
    return best;
  }
  function inkOf(cv) {
    var W = cv.width, H = cv.height, d = cv.getContext('2d').getImageData(0, 0, W, H).data, g = new Uint8Array(W * H), i, x, y;
    for (i = 0; i < W * H; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
    var hist = new Uint32Array(256); for (i = 0; i < W * H; i += 7) hist[g[i]]++;
    var tot = 0, c = 0, p5 = 0, p95 = 255; for (i = 0; i < 256; i++) tot += hist[i];
    for (i = 0; i < 256; i++) { c += hist[i]; if (c >= tot * 0.05) { p5 = i; break; } }
    for (c = 0, i = 0; i < 256; i++) { c += hist[i]; if (c >= tot * 0.95) { p95 = i; break; } }
    var T = Math.max(18, Math.round((p95 - p5) * 0.16)), ink = new Uint8Array(W * H), rs = new Uint32Array(H);
    for (y = 0; y < H; y++) for (x = 1; x < W - 1; x++) { i = y * W + x; if (Math.abs(g[i + 1] - g[i - 1]) > T) { ink[i] = 1; rs[y]++; } }
    return { g: g, ink: ink, rs: rs };
  }
  function straighten(cv) {
    try {
      var q = inkOf(cv), a = skew(q.g, q.ink, cv.width, cv.height);
      if (Math.abs(a) < 0.3) return { cv: cv, q: q };
      var o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height;
      var cx = o.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, o.width, o.height);
      cx.translate(o.width / 2, o.height / 2); cx.rotate(a * Math.PI / 180); cx.drawImage(cv, -cv.width / 2, -cv.height / 2);
      return { cv: o, q: inkOf(o) };
    } catch (e) { try { console.log('bi-straighten', e && e.message); } catch (x) {} return { cv: cv, q: null }; }
  }
  function pack(cv0, opt) {
    opt = opt || {};
    try {
      var S0 = opt.S0 || straighten(cv0), cv = S0.cv, Q0 = S0.q || inkOf(cv), Q = { ink: new Uint8Array(Q0.ink), rs: new Uint32Array(Q0.rs) };
      var W = cv.width, H = cv.height, ink = Q.ink, rs = Q.rs;
      var c0 = new Uint32Array(W), x, y;
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (ink[y * W + x]) c0[x]++;
      for (x = 0; x < W; x++) {
        if (c0[x] < H * 0.12) continue;
        var run = 0, gapN = 0, top = 0;
        for (y = 0; y < H; y++) { if (ink[y * W + x]) { run += gapN + 1; gapN = 0; if (run > top) top = run; } else if (run && ++gapN > 3) { run = 0; gapN = 0; } }
        if (top > H * 0.12) for (y = 0; y < H; y++) if (ink[y * W + x]) { ink[y * W + x] = 0; rs[y]--; }
      }
      var rb = bands(rs, 6, 2, Math.max(1, Math.round(W * 0.002)));
      if (rb.length < 2 || rb.length > 120) return null;
      if (rb.some(function (b) { return b[1] - b[0] > H * 0.2; })) return null;
      var hs = rb.map(function (b) { return b[1] - b[0]; }).sort(function (a, b) { return a - b; }), med = hs[hs.length >> 1];
      var strips = [], maxW = 0, totH = 0;
      rb.forEach(function (b) {
        var hh = b[1] - b[0], pad = Math.max(3, Math.round(hh / 3)), Y0 = Math.max(0, b[0] - pad), Y1 = Math.min(H, b[1] + pad), cs = new Uint32Array(W);
        for (var yy = b[0]; yy < b[1]; yy++) for (var xx = 0; xx < W; xx++) if (ink[yy * W + xx]) cs[xx]++;
        var cb = bands(cs, 1, Math.max(2, Math.round(Math.max(hh, med) * 0.9)), 0); if (!cb.length) return;
        var gap = Math.max(4, Math.round(Math.max(hh, med) * 0.7)), w = 0;
        cb = cb.filter(function (s) { return s[1] - s[0] >= Math.max(3, med * 0.3); }); if (!cb.length) return;
        cb.forEach(function (s) { s[0] = Math.max(0, s[0] - 2); s[1] = Math.min(W, s[1] + 2); w += s[1] - s[0] + gap; });
        strips.push({ Y0: Y0, Y1: Y1, cb: cb, gap: gap }); maxW = Math.max(maxW, w); totH += Y1 - Y0;
      });
      if (strips.length < 2) return null;
      if (strips.filter(function (s) { return s.cb.length < 2; }).length > strips.length * 0.35) return null;
      var k = Math.max(1, Math.min(3.6, 26 / Math.max(6, med) * (opt.mul || 1))), mg = 14, o = document.createElement('canvas');
      if ((maxW + 40) * k > 4000) k = Math.max(1, 4000 / (maxW + 40));
      o.width = Math.round((maxW + 40) * k); o.height = Math.round((totH + mg * (strips.length + 1)) * k);
      if (o.height > 8000) return null;
      var cx = o.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, o.width, o.height); cx.imageSmoothingEnabled = true; try { cx.imageSmoothingQuality = 'high'; } catch (e) {}
      var oy = mg;
      strips.forEach(function (s) {
        var ox = 20, sh = s.Y1 - s.Y0;
        (opt.rev ? s.cb.slice().reverse() : s.cb).forEach(function (q) {
          var w = q[1] - q[0], dx = Math.round(ox * k), dy = Math.round(oy * k), dw = Math.round(w * k), dh = Math.round(sh * k);
          cx.drawImage(cv, q[0], s.Y0, w, sh, dx, dy, dw, dh); ox += w + s.gap;
          try {
            var im = cx.getImageData(dx, dy, dw, dh), p = im.data, hg = new Uint32Array(256), n = p.length / 4, j, l, c = 0, bg = 255;
            for (j = 0; j < n; j++) hg[(p[j * 4] * 77 + p[j * 4 + 1] * 150 + p[j * 4 + 2] * 29) >> 8]++;
            for (l = 255; l >= 0; l--) { c += hg[l]; if (c >= n * 0.35) { bg = l; break; } }
            if (bg < 110) { for (j = 0; j < p.length; j += 4) { p[j] = 255 - p[j]; p[j + 1] = 255 - p[j + 1]; p[j + 2] = 255 - p[j + 2]; } bg = 255 - bg; }
            var lo = bg * 0.45, f = 255 / Math.max(1, bg * 0.92 - lo);
            for (j = 0; j < p.length; j += 4) { l = (p[j] * 77 + p[j + 1] * 150 + p[j + 2] * 29) >> 8; l = Math.max(0, Math.min(255, Math.round((l - lo) * f))); p[j] = p[j + 1] = p[j + 2] = l; }
            cx.putImageData(im, dx, dy);
          } catch (e) {}
        });
        oy += sh + mg;
      });
      return o;
    } catch (e) { return null; }
  }
  function toCanvas(file) {
    var draw = function (img, w, h) {
      var k = Math.min(1, 2400 / Math.max(w, h)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
      var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
      return cv;
    };
    if (typeof createImageBitmap === 'function') return createImageBitmap(file).then(function (b) { var cv = draw(b, b.width, b.height); b.close && b.close(); return cv; });
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { var cv = draw(img, img.naturalWidth, img.naturalHeight); URL.revokeObjectURL(url); res(cv); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('تعذّر فتح الصورة.')); };
      img.src = url;
    });
  }
  function enc(cv) {
    var data = cv.toDataURL('image/png').split(',')[1], mime = 'image/png';
    if (data.length > 2500000) { data = cv.toDataURL('image/jpeg', 0.88).split(',')[1]; mime = 'image/jpeg'; }
    return { mime: mime, data: data };
  }
  function ocr(list) { return call('ocrBatch', S.token, list.map(enc), 'en').then(function (t) { return list.map(function (x, i) { return t && t[i] || ''; }); }); }
  /* قراءة واحدة للصورة ثم ربطان مستقلان للحساب برصيده: المساعد، وقواعد ترتيب الصفوف. الرقم لا يُعرض إلا إذا اتفقا، وإلا يُترك فارغاً ليُكتب يدوياً */
  async function readOne(file) {
    var cv = await toCanvas(file), pk = pack(cv), t = (await ocr([pk || cv]))[0], p = parse(t);
    if (pk && !p.rows.length) { t = (await ocr([cv]))[0]; p = parse(t); }
    var out = { rows: [], raw: t, ai: false, lost: p.lost || 0 };
    if (!p.rows.length) return out;
    var m = null;
    try { var r0 = await call('aiBalancesFromText', S.token, t); if (r0 && r0.rows) { m = {}; r0.rows.forEach(function (x) { m[nz(x.acct)] = x.amount; }); } } catch (e) { out.aiErr = String(e && e.message || e); }
    out.ai = !!m;
    p.rows.forEach(function (r) {
      var pv = r.amount, a = m ? m[nz(r.acct)] : null, row = { acct: r.acct, amount: null, check: false };
      if (!m) { row.amount = pv; row.check = pv != null; }
      else if (a != null && pv != null && Math.abs(a - pv) < 0.005) row.amount = pv;
      out.rows.push(row);
    });
    return out;
  }

  /* ---------- الواجهة ---------- */
  function place() {
    try {
      var o = document.querySelector('#view .oh'), old = document.getElementById('balImgBtn');
      if (!o || !can()) { old && old.remove(); return; }
      var t = o.querySelector('.oh-tot'), a = o.querySelector('.oh-a');
      if (old && (t ? old.parentNode === t : old.parentNode === a)) return;
      old && old.remove();
      var b = document.createElement('button'); b.type = 'button'; b.id = 'balImgBtn'; b.title = 'تحديث أرصدة الفروع من صورة'; b.setAttribute('aria-label', b.title);
      if (t) { b.className = 'bi-cam'; b.innerHTML = CAM; t.appendChild(b); }
      else if (a) { b.className = 'oh-b bi-wide'; b.innerHTML = CAM + '<span>تحديث الأرصدة من صورة</span>'; a.appendChild(b); }
    } catch (e) {}
  }
  function openPick() {
    if (!can()) return;
    st = { step: 'pick' };
    openModal('<div class="sh-head"><h3>تحديث الأرصدة من صورة</h3><button class="x" data-close type="button" aria-label="إغلاق">×</button></div><div class="sh-body bi" id="biBody"></div>', true);
    drawPick('');
  }
  function drawPick(err) {
    var el = body(); if (!el) return;
    var touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    el.innerHTML = '<p class="bi-lead">صوّر شاشة أرصدة الحسابات في الراجحي أو اختر لقطة لها. تُعرض عليك الأرصدة للمراجعة قبل التحديث.</p>' +
      '<div class="bi-pick">' + (touch ? '<button class="bi-opt" id="biCam" type="button">' + CAM + '<b>تصوير</b></button>' : '') + '<button class="bi-opt" id="biFile" type="button">' + PIC + '<b>اختيار صورة</b></button></div>' +
      (touch ? '' : '<div class="hint" style="margin:0">أو الصق لقطة الشاشة هنا مباشرة (Ctrl+V).</div>') +
      '<div id="biE" class="err"' + (err ? '' : ' hidden') + '>' + h(err) + '</div>' +
      '<input type="file" id="biInCam" accept="image/*" capture="environment" hidden><input type="file" id="biIn" accept="image/*" multiple hidden>';
    var pick = function (inp) { inp.onchange = function () { var f = [].slice.call(inp.files || []); inp.value = ''; if (f.length) read(f); }; };
    pick(el.querySelector('#biIn')); pick(el.querySelector('#biInCam'));
    el.querySelector('#biFile').onclick = function () { el.querySelector('#biIn').click(); };
    if (el.querySelector('#biCam')) el.querySelector('#biCam').onclick = function () { el.querySelector('#biInCam').click(); };
  }
  async function read(files) {
    if (!st || st.step !== 'pick' || !body()) return;
    files = files.filter(function (f) { return /^image\//.test(f.type || ''); }).slice(0, MAXF);
    if (!files.length) { drawPick('اختر ملف صورة.'); return; }
    var me = st = { step: 'busy' };
    body().innerHTML = '<div class="bi-busy"><span class="spin"></span><span>جارٍ قراءة الصورة…</span></div>';
    try {
      var rows = [], lost = 0, noAi = false, raw = '';
      for (var i = 0; i < files.length; i++) { var r = await readOne(files[i]); rows = rows.concat(r.rows); lost += r.lost || 0; noAi = noAi || (r.rows.length && !r.ai); raw += (raw ? '\n----\n' : '') + (r.raw || ''); }
      if (st !== me || !body()) return;
      var res = build(rows);
      if (!rows.length) { st = { step: 'pick', raw: raw }; drawPick(lost ? 'الصورة غير واضحة كفاية لربط كل حساب برصيده. صوّر الشاشة باستقامة ومن قرب، أو استعمل لقطة شاشة.' : 'لم تُقرأ أرقام حسابات وأرصدة من الصورة. تأكد أنها واضحة وتُظهر عمودي الحساب والرصيد.'); return; }
      if (!res.list.length) { st = { step: 'pick' }; drawPick('قُرئ ' + res.nAcc + ' حساباً لكن لا أحد منها مسجَّل في بطاقات الفروع. أضف رقم حساب الراجحي لكل فرع من بطاقته ثم أعد المحاولة.'); return; }
      st = { step: 'review', res: res, lost: lost, noAi: noAi, raw: raw }; drawReview();
    } catch (e) { if (st !== me || !body()) return; st = { step: 'pick' }; drawPick(String(e && e.message || e)); }
  }
  function tile(b) { try { return brTile(b, !0); } catch (e) { return ''; } }
  function ready() { return st.res.list.filter(function (r) { return r.amount != null; }); }
  function drawReview() {
    var el = body(); if (!el || !st || st.step !== 'review') return;
    var R = st.res, n = ready().length, nb = R.list.length - n;
    var row = function (r, i) {
      var none = r.amount == null, same = !none && r.old != null && Math.abs(r.amount - r.old) < 0.005, sub = r.accts.length === 1 ? '<span class="mono">' + h(r.accts[0].acct) + '</span>' : (r.accts.length === 2 ? 'حسابان' : r.accts.length + ' حسابات');
      var note = !none ? (r.check ? '<span class="bi-w">تحقق من الرقم</span>' : '') : r.part ? '<span class="bi-w">في الصورة ' + r.accts.length + ' من ' + r.reg + ' حسابات</span>' : '<span class="bi-w">لم يُقرأ الرصيد بثقة</span>';
      return '<div class="bi-r"><div class="bi-ic">' + tile(r.b) + '</div><div class="bi-n"><b>' + h(r.name) + '</b><span>' + sub + '</span>' + note + '</div>' +
        '<div class="bi-v">' + (none ? '<button type="button" class="bi-amt chk" data-i="' + i + '">اكتب الرصيد</button><span>لن يُحدَّث</span>' :
        '<button type="button" class="bi-amt num' + (r.amount < 0 ? ' neg' : '') + (r.check ? ' chk2' : '') + '" data-i="' + i + '" title="اضغط للتصحيح"><bdi dir="ltr">' + m2(r.amount) + '</bdi></button>' +
        '<span class="num ' + (r.old == null ? '' : same ? '' : r.amount > r.old ? 'up' : 'dn') + '">' + (r.old == null ? 'لم يُسجَّل من قبل' : same ? 'بلا تغيير' : 'كان <bdi dir="ltr">' + m2(r.old) + '</bdi>') + '</span>') + '</div></div>';
    };
    var unk = R.unknown.map(function (u) {
      return '<div class="bi-r unk"><div class="bi-ic"><span class="bi-q">؟</span></div><div class="bi-n"><b>حساب غير مسجّل لأي فرع</b><span class="mono">' + h(u.acct) + '</span></div><div class="bi-v"><span class="bi-amt off num"><bdi dir="ltr">' + (u.amount == null ? '—' : m2(u.amount)) + '</bdi></span><span>لن يُحدَّث</span></div></div>';
    }).join('');
    var cnt = function (k, one, two, few, many) { return k === 1 ? one : k === 2 ? two : k + ' ' + (k > 10 ? many : few); };
    el.innerHTML = '<div class="bi-tags"><span class="bi-t ok">قُرئ ' + R.nAcc + ' ' + (R.nAcc > 10 ? 'حساباً' : R.nAcc > 2 ? 'حسابات' : 'حساب') + '</span><span class="bi-t">' + R.list.length + ' ' + (R.list.length > 10 ? 'فرعاً' : R.list.length > 2 ? 'فروع' : 'فرع') + '</span>' + (R.unknown.length ? '<span class="bi-t warn">' + (R.unknown.length === 1 ? 'حساب غير مسجّل' : R.unknown.length + ' حسابات غير مسجّلة') + '</span>' : '') + '</div>' +
      (st.noAi ? '<div class="bi-al">المساعد غير متاح الآن، فلم تُراجَع القراءة مرتين. طابق كل رصيد مع الصورة قبل الاعتماد.</div>' : '') + (nb ? '<div class="bi-al">' + cnt(nb, 'فرع واحد لم يُقرأ رصيده', 'فرعان لم يُقرأ رصيدهما', 'فروع لم تُقرأ أرصدتها', 'فرعاً لم تُقرأ أرصدتها') + ' بثقة. اكتب الرصيد يدوياً أو اتركه بلا تحديث.</div>' : '') +
      '<div class="bi-list">' + R.list.map(row).join('') + unk + '</div>' +
      (R.missing.length ? '<div class="hint" style="margin:0">ليست في الصورة ولن تتغير: ' + h(R.missing.join('، ')) + '</div>' : '') +
      '<div class="hint" style="margin:0">راجع الأرقام قبل الاعتماد. اضغط أي رقم لتصحيحه.' + (st.raw ? ' <button type="button" class="bi-lnk" id="biRaw">نسخ النص المقروء</button>' : '') + '</div><div id="biE" class="err" hidden></div>' +
      '<div class="acts"><button class="btn primary" id="biGo" type="button"' + (n ? '' : ' disabled') + '>' + (n ? 'اعتماد تحديث ' + cnt(n, 'فرع واحد', 'فرعين', 'فروع', 'فرعاً') : 'لا يوجد رصيد للاعتماد') + '</button><button class="btn ghost" id="biBack" type="button">صورة أخرى</button></div>';
    [].forEach.call(el.querySelectorAll('button.bi-amt'), function (b) { b.onclick = function () { edit(b); }; });
    el.querySelector('#biBack').onclick = function () { st = { step: 'pick' }; drawPick(''); };
    el.querySelector('#biGo').onclick = save;
    if (el.querySelector('#biRaw')) el.querySelector('#biRaw').onclick = function () {
      var done = function () { try { toast('تم نسخ النص'); } catch (e) {} };
      try { navigator.clipboard.writeText(st.raw).then(done, function () { fall(); }); } catch (e) { fall(); }
      function fall() { try { var t = document.createElement('textarea'); t.value = st.raw; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); done(); } catch (e) {} }
    };
  }
  function edit(btn) {
    var r = st.res.list[Number(btn.dataset.i)], inp = document.createElement('input');
    inp.className = 'field num bi-in'; inp.setAttribute('inputmode', 'decimal'); inp.setAttribute('autocomplete', 'off'); inp.dir = 'ltr'; inp.value = r.amount == null ? '' : m2(r.amount);
    btn.parentNode.replaceChild(inp, btn); inp.focus(); inp.select();
    var done = function () {
      var raw = lat(inp.value).replace(/[,\s]/g, ''), v = Number(raw);
      if (raw !== '' && isFinite(v) && Math.abs(v) <= 1e11) { r.amount = Math.round(v * 100) / 100; r.unsure = false; r.part = false; r.check = false; }
      drawReview();
    };
    inp.onblur = done; inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } };
  }
  async function save() {
    var go = body().querySelector('#biGo'), er = body().querySelector('#biE'), L = ready(); er.hidden = true;
    if (!L.length) return;
    try { busy(go, !0); } catch (e) {}
    try {
      S.bal = await call('setBalances', S.token, L.map(function (r) { return { branch: r.name, amount: r.amount }; }));
      var n = L.length; st = null; closeModal();
      toast('تم تحديث ' + (n === 1 ? 'رصيد فرع واحد' : n === 2 ? 'رصيد فرعين' : 'أرصدة ' + n + (n > 10 ? ' فرعاً' : ' فروع')));
      try { if (S.view === 'home' || !S.view) render(); } catch (e) {}
    } catch (e) { er.textContent = String(e && e.message || e); er.hidden = false; try { busy(go, !1); } catch (x) {} }
  }

  document.addEventListener('click', function (ev) { var b = ev.target && ev.target.closest ? ev.target.closest('#balImgBtn') : null; if (b) { ev.preventDefault(); ev.stopPropagation(); openPick(); } }, true);
  window.addEventListener('paste', function (ev) {
    if (!st || st.step !== 'pick' || !body()) return;
    var it = (ev.clipboardData && ev.clipboardData.items) || [], f = [];
    for (var i = 0; i < it.length; i++) if (it[i].kind === 'file' && /^image\//.test(it[i].type)) { var x = it[i].getAsFile(); x && f.push(x); }
    if (f.length) { ev.preventDefault(); ev.stopImmediatePropagation(); read(f); }
  }, true);
  var css = document.createElement('style');
  css.textContent =
    '.bi-cam{flex:none;margin-inline-start:auto;width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.34);background:rgba(255,255,255,.12);color:#fff;display:grid;place-items:center;cursor:pointer;padding:0}' +
    '.bi-cam:hover{background:rgba(255,255,255,.22)}.oh-tot .oh-tot-s+.bi-cam{margin-inline-start:0}.oh-b.bi-wide{gap:8px}' +
    '@media(max-width:760px){.oh-tot{padding-inline:12px 6px!important;gap:6px!important}.oh-tot .oh-tot-k{font-size:12.5px;gap:5px;flex:0 1 auto;min-width:0;overflow:hidden;white-space:nowrap}.oh-tot .oh-tot-k svg{flex:none;width:16px;height:16px}.oh-tot .bi-cam{margin-inline-start:auto;width:30px;height:30px}}' +
    '.bi{gap:12px!important}.bi-lead{margin:0;font-size:13.5px;color:var(--ink-2);line-height:1.7}' +
    '.bi-pick{display:flex;gap:10px}.bi-opt{flex:1;display:flex;flex-direction:column;align-items:center;gap:8px;padding:18px 10px;border-radius:12px;border:1px solid var(--line-2);background:var(--surface);color:var(--accent);font:inherit;cursor:pointer}' +
    '.bi-opt svg{width:26px;height:26px}.bi-opt b{font-size:14px;color:var(--ink)}.bi-opt:hover{border-color:var(--accent)}' +
    '.bi-busy{display:flex;align-items:center;justify-content:center;gap:10px;padding:34px 0;color:var(--ink-2);font-size:14px}' +
    '.bi-tags{display:flex;flex-wrap:wrap;gap:8px}.bi-t{font-size:12.5px;font-weight:700;padding:3px 10px;border-radius:8px;background:var(--line);color:var(--ink-2)}.bi-t.ok{background:#e7f6ec;color:#15803d}.bi-t.warn{background:#fff4e5;color:#b45309}' +
    '.bi-al{background:#fff4e5;color:#92400e;border-radius:8px;padding:9px 12px;font-size:13px;line-height:1.6}' +
    '.bi-list{max-height:52vh;overflow:auto;margin:0 -4px;padding:0 4px}.bi-r{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)}.bi-r:last-child{border-bottom:0}' +
    '.bi-ic{flex:none}.bi-q{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:#fff4e5;color:#b45309;font-weight:800}' +
    '.bi-n{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}.bi-n b{font-size:14px}.bi-n span{font-size:11.5px;color:var(--ink-3)}.bi-n .mono{direction:ltr;text-align:right;overflow:hidden;text-overflow:ellipsis}.bi-n .bi-w{color:#b45309;font-weight:700}.bi-r.unk .bi-n b{color:#b45309}' +
    '.bi-v{flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:1px;text-align:left}.bi-v>span{font-size:11.5px;color:var(--ink-3)}.bi-v>span.up{color:#15803d}.bi-v>span.dn{color:#b42318}' +
    '.bi-amt{border:0;background:none;padding:0;font:inherit;font-weight:800;font-size:15px;color:var(--ink);cursor:pointer;border-bottom:1px dashed var(--line-2)}.bi-amt.neg{color:#b42318}.bi-amt.chk{color:#b45309;font-size:13.5px}.bi-amt.chk2{color:#b45309}.bi-lnk{border:0;background:none;padding:0;font:inherit;color:var(--accent);cursor:pointer;text-decoration:underline}.bi-amt.off{color:var(--ink-3);cursor:default;border-bottom:0}' +
    '.bi-in{width:132px;padding:5px 8px;font-size:14px;font-weight:700;text-align:left}';
  document.head.appendChild(css);
  var q = 0;
  function obs() { try { new MutationObserver(function () { if (!q) { q = 1; setTimeout(function () { q = 0; place(); }, 180); } }).observe(document.querySelector('#view') || document.body, { childList: true, subtree: true }); place(); } catch (e) {} }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', obs) : obs();
  window.balImg = { parse: parse, pack: pack, build: build, read: function (f) { return read(f); } };
})();

/* ===== الإيصال الأقدم من 30 يوماً: لا يُسجَّل حتى يؤكده مسؤول التحويلات ===== */
(function () {
  'use strict';
  var MAXD = 30;
  function age(r) {
    try {
      var d = String(r && r.parsed && r.parsed.date || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return 0;
      var t = Date.parse(d + 'T00:00:00+03:00'), t0 = Date.parse(todayStr() + 'T00:00:00+03:00');
      return isNaN(t) ? 0 : Math.floor((t0 - t) / 864e5);
    } catch (e) { return 0; }
  }
  function old(r) { return !!r && !r.result && r.status !== 'dup' && r.status !== 'unread' && !!r.parsed && !r.parsed.oldOk && age(r) > MAXD; }
  function officer() { try { return S.user.role === 'officer'; } catch (e) { return false; } }
  function hold() { try { (S.rc || []).forEach(function (r) { if (old(r)) r.include = false; }); } catch (e) {} }
  function deco() {
    var t = document.getElementById('rcOut'); if (!t) return;
    [].forEach.call(t.querySelectorAll('input[data-inc]'), function (ck) {
      var i = Number(ck.dataset.inc), r = S.rc[i]; if (!old(r)) return;
      var tr = ck.closest('tr'); if (!tr) return;
      ck.checked = false; ck.disabled = true; tr.classList.add('rc-old');
      var td = tr.lastElementChild; if (!td) return;
      td.innerHTML = '<div class="rc-oldc"><span class="tag warn">قديم · ' + age(r) + ' يوماً</span>' +
        (officer() ? '<button class="btn ghost sm" type="button" data-oldok="' + i + '">تأكيد</button>' : '<span class="rc-oldn">بانتظار تأكيد مسؤول التحويلات</span>') + '</div>';
    });
    [].forEach.call(t.querySelectorAll('[data-oldok]'), function (b) {
      b.onclick = function () {
        var r = S.rc[Number(b.dataset.oldok)]; if (!r || !r.parsed || !officer()) return;
        r.parsed.oldOk = true; r.include = r.status === 'ok' || ((r.status === 'none' || r.status === 'in') && !!r.ownB);
        drawReceipts();
      };
    });
  }
  function wrap() {
    if (typeof window.drawReceipts !== 'function' || typeof window.autoMatch !== 'function' || typeof window.rcPayload !== 'function' || typeof window.applyReceipts !== 'function') return false;
    if (!window.drawReceipts._old) { var d0 = window.drawReceipts; window.drawReceipts = function () { hold(); var r = d0.apply(this, arguments); try { deco(); } catch (e) {} return r; }; window.drawReceipts._old = 1; }
    if (!window.autoMatch._old) { var a0 = window.autoMatch; window.autoMatch = function () { var r = a0.apply(this, arguments); hold(); return r; }; window.autoMatch._old = 1; }
    if (!window.rcPayload._old) { var p0 = window.rcPayload; window.rcPayload = function (t) { var o = p0.apply(this, arguments); if (t && t.oldOk === true) o.oldOk = true; return o; }; window.rcPayload._old = 1; }
    if (!window.applyReceipts._old) { var x0 = window.applyReceipts; var w = function () { hold(); return x0.apply(this, arguments); }; w._old = 1; if (x0._ib) w._ib = 1; window.applyReceipts = w; }
    return true;
  }
  window.rcOld = old; window.rcOldAge = age;
  var css = document.createElement('style');
  css.textContent = 'tr.rc-old>td{background:#fffaf2}.rc-oldc{display:flex;flex-direction:column;align-items:flex-start;gap:6px}.rc-oldc .btn{padding:5px 12px;font-size:12.5px}.rc-oldn{font-size:11.5px;color:#b45309}';
  document.head.appendChild(css);
  var iv = setInterval(function () { if (wrap()) clearInterval(iv); }, 400);
})();

/* ===== حوالات الراجحي في المقدمة دائماً مهما كانت التصفية أو الترتيب ===== */
(function () {
  'use strict';
  function wrap() {
    if (typeof window.filtered !== 'function' || typeof window.isRajhi !== 'function') return false;
    if (window.filtered._rj) return true;
    var f0 = window.filtered;
    var w = function () {
      var l = f0.apply(this, arguments);
      try { if (!Array.isArray(l) || l.length < 2) return l; var a = [], b = []; l.forEach(function (t) { (isRajhi(t.iban) ? a : b).push(t); }); return a.concat(b); } catch (e) { return l; }
    };
    w._rj = 1; window.filtered = w; return true;
  }
  var iv = setInterval(function () { if (wrap()) clearInterval(iv); }, 300);
})();

/* ===== مطابقة الإيصالات بالطلبات: شرط التاريخ وطريقة المطابقة من الإعدادات ===== */
(function () {
  'use strict';
  var EARLY = 2;
  function cfg() {
    var m = {}; try { m = (S.settings.pro || {}).rcMatch || {}; } catch (e) {}
    var t = Number(m.tol);
    return { mode: ['name', 'amt', 'iban'].indexOf(m.mode) >= 0 ? m.mode : 'amt', tol: isFinite(t) && t >= 0 ? t : 10, tols: m.tols && typeof m.tols === 'object' ? m.tols : {} };
  }
  function tolFor(c, t) { var g = ''; try { g = (t && (t.group || t.vendorGroup)) || ''; } catch (e) {} var v = g && c.tols[g] != null ? Number(c.tols[g]) : NaN; return isFinite(v) && v >= 0 ? v : c.tol; }
  function day(s) { s = String(s || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN; return Date.parse(s + 'T00:00:00+03:00'); }
  function tooEarly(rcDate, t) { var d = day(rcDate), c = day(t && t.createdAt); return !isNaN(d) && !isNaN(c) && d < c - EARLY * 864e5; }
  function diff(amount, t) { try { return Math.min(Math.abs(amount - netOf(t)), Math.abs(amount - Number(t.amount))); } catch (e) { return Math.abs(amount - Number(t.amount)); } }
  function wrap() {
    if (typeof window.matchReceipt !== 'function' || typeof window.autoMatch !== 'function' || typeof window.drawReceipts !== 'function') return false;
    if (!window.matchReceipt._mm) {
      var m0 = window.matchReceipt;
      var mw = function (p) {
        var r = m0.apply(this, arguments);
        try {
          if (r && r.cands && r.cands.length && p && !p.incoming) {
            var late = r.cands.filter(function (c) { return tooEarly(p.date, c.t) && !(p.trId && p.trId === c.t.id); });
            if (late.length) { r.cands = r.cands.filter(function (c) { return late.indexOf(c) < 0; }); r.late = late[0].t.id; }
            var amt = Number(p.amount) || 0;
            r.cands = r.cands.map(function (c, i) { return { c: c, i: i }; }).sort(function (a, b) { return (b.c.s - a.c.s) || (diff(amt, a.c.t) - diff(amt, b.c.t)) || (a.i - b.i); }).map(function (x) { return x.c; });
          }
        } catch (e) {}
        return r;
      };
      mw._mm = 1; window.matchReceipt = mw;
    }
    if (!window.autoMatch._mm) {
      var a0 = window.autoMatch;
      var aw = function () {
        var r = a0.apply(this, arguments);
        try {
          var c = cfg();
          (S.rc || []).forEach(function (a) {
            if (a.result || !a.parsed || a.incoming || a.status === 'dup' || a.status === 'unread' || a.status === 'pair') return;
            a.lateReq = '';
            if (!a.requestId) { try { var q = window.matchReceipt(a.parsed); a.lateReq = q && q.late || ''; } catch (e) {} return; }
            if (a.status !== 'ok' && a.status !== 'check') return;
            var t = (S.data || []).find(function (x) { return x.id === a.requestId; }); if (!t) return;
            var why = a.why || [], byId = why.indexOf('رقم الطلب') >= 0, nm = why.indexOf('الاسم') >= 0, ac = why.indexOf('حساب المستفيد') >= 0, weak = why.indexOf('تأكد من المستفيد') >= 0;
            var d = diff(a.amount, t), eq = d < 0.01;
            if (byId || weak) return;
            if (c.mode === 'name') {
              if (a.status === 'check' && (nm || ac) && why.indexOf('الفرع') >= 0 && d <= tolFor(c, t) + 0.004) { a.status = 'ok'; a.include = true; if (!eq) a.why = why.filter(function (w) { return w !== 'المبلغ مختلف'; }).concat(['فرق المبلغ ' + d.toFixed(2)]); }
            } else if (c.mode === 'iban') {
              if (a.status === 'ok' && !(nm && ac && eq)) { a.status = 'check'; a.include = false; a.why = why.concat([!ac ? 'الآيبان غير مطابق' : !nm ? 'الاسم غير مطابق' : 'المبلغ مختلف']); }
            } else {
              if (a.status === 'ok' && !(nm || ac)) { a.status = 'check'; a.include = false; }
            }
          });
        } catch (e) {}
        return r;
      };
      aw._mm = 1; if (a0._old) aw._old = 1; window.autoMatch = aw;
    }
    if (!window.drawReceipts._mm) {
      var d0 = window.drawReceipts;
      var dw = function () {
        var r = d0.apply(this, arguments);
        try {
          var t = document.getElementById('rcOut');
          t && [].forEach.call(t.querySelectorAll('input[data-inc]'), function (ck) {
            var a = S.rc[Number(ck.dataset.inc)]; if (!a || !a.lateReq || a.requestId || a.result) return;
            var td = ck.closest('tr') && ck.closest('tr').lastElementChild; if (!td || td.querySelector('.rc-late')) return;
            td.insertAdjacentHTML('beforeend', '<div class="rc-late">الطلب ' + String(a.lateReq).replace(/[<>&"]/g, '') + ' رُفع بعد الحوالة بأكثر من يومين</div>');
          });
        } catch (e) {}
        return r;
      };
      dw._mm = 1; if (d0._old) dw._old = 1; window.drawReceipts = dw;
    }
    return true;
  }
  /* ---------- خانة الإعداد في «الضوابط والحماية» ---------- */
  function esc2(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function setRow() {
    var rd = document.getElementById('pcRd'); if (!rd || document.getElementById('pcMm')) return;
    var host = rd.closest('.pro-opt'); if (!host) return;
    var c = cfg(), n = document.createElement('div'), gs = []; n.className = 'pro-opt';
    try { gs = (S.settings.vendorGroups || []).slice(0, 30); } catch (e) {}
    n.innerHTML = '<div class="pro-ot"><b>مطابقة الإيصالات بالطلبات</b><span>الإيصال المسحوب يُطابَق مع طلب المورد ويُغلق الطلب تلقائياً حسب الاختيار. يُشترط أن يكون تاريخ الحوالة من يوم رفع الطلب أو بعده، أو قبله بيومين كحد أقصى.</span>' +
      '<div class="pro-in" style="margin-top:10px;flex-wrap:wrap;gap:8px"><select class="field" id="pcMm" style="flex:none;width:auto;min-width:250px;max-width:100%">' +
      [['name', 'اسم المورد'], ['amt', 'اسم المورد والمبلغ'], ['iban', 'اسم المورد والمبلغ والآيبان']].map(function (o) { return '<option value="' + o[0] + '"' + (c.mode === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select></div><div class="pc-mt pc-tl"><span class="pc-th">فرق المبلغ المسموح (ر.س)</span>' +
      gs.map(function (g, i) { var v = c.tols[g] != null ? c.tols[g] : c.tol; return '<label><span>' + esc2(g) + '</span><input class="field num" type="number" min="0" step="1" data-pcg="' + esc2(g) + '" value="' + esc2(v) + '"></label>'; }).join('') +
      '<label><span>بدون مجموعة</span><input class="field num" id="pcMt" type="number" min="0" step="1" value="' + esc2(c.tol) + '"></label></div></div>';
    host.parentNode.insertBefore(n, host);
    var sync = function () { var on = n.querySelector('#pcMm').value === 'name'; [].forEach.call(n.querySelectorAll('.pc-mt'), function (e) { e.style.display = on ? '' : 'none'; }); };
    n.querySelector('#pcMm').onchange = sync; sync();
  }
  function hookCall() {
    if (typeof window.call !== 'function' || window.call._mm) return;
    var c0 = window.call;
    var cw = function (fn) {
      try {
        if (fn === 'proSet' && arguments[2] && typeof arguments[2] === 'object' && !arguments[2].rcMatch) {
          var m = document.getElementById('pcMm'), t = document.getElementById('pcMt');
          if (m) { var tl = {}; [].forEach.call(document.querySelectorAll('[data-pcg]'), function (e) { if (e.value !== '') tl[e.dataset.pcg] = Number(e.value) || 0; }); arguments[2].rcMatch = { mode: m.value, tol: Number(t && t.value) || 0, tols: tl }; }
        }
      } catch (e) {}
      return c0.apply(this, arguments);
    };
    cw._mm = 1; window.call = cw;
  }
  var css = document.createElement('style');
  css.textContent = '.pc-tl{display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px 14px;margin-top:12px}.pc-tl .pc-th{flex-basis:100%;font-size:12.5px;color:var(--ink-2)}.pc-tl label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:700;color:var(--ink)}.pc-tl label input{width:112px}.rc-late{font-size:11.5px;color:#b45309;margin-top:4px;max-width:190px;white-space:normal;line-height:1.5}';
  document.head.appendChild(css);
  var iv = setInterval(function () { hookCall(); if (wrap()) clearInterval(iv); }, 350);
  var q = 0;
  function obs() { try { new MutationObserver(function () { if (!q) { q = 1; setTimeout(function () { q = 0; try { hookCall(); setRow(); } catch (e) {} }, 200); } }).observe(document.querySelector('#view') || document.body, { childList: true, subtree: true }); } catch (e) {} }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', obs) : obs();
  window.rcMatchCfg = cfg;
})();

/* ===== زر واحد للحوالات التي ذكّرت بها الفروع، بدل العلامات والأشرطة ===== */
(function () {
  'use strict';
  var ROLES = ['admin', 'officer', 'accmgr', 'cfo'];
  var BELL = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
  function can() { try { return ROLES.indexOf(S.user.role) >= 0; } catch (e) { return false; } }
  function isRem(t) { try { var s = ST(); return Number(t.reminders) > 0 && (t.status === s.NEW || t.status === s.PROC) && !t.shareOnly; } catch (e) { return false; } }
  function list() { try { return (S.data || []).filter(isRem); } catch (e) { return []; } }
  function wrap() {
    if (typeof window.filtered !== 'function') return false;
    if (window.filtered._rm) return true;
    var f0 = window.filtered;
    var w = function () { var l = f0.apply(this, arguments); try { if (S.f && S.f.rem && can() && Array.isArray(l)) return l.filter(isRem); } catch (e) {} return l; };
    w._rm = 1; if (f0._rj) w._rj = 1; window.filtered = w; return true;
  }
  function redraw() { try { refreshRequests(); } catch (e) { try { render(); } catch (x) {} } }
  function setOn(on) {
    if (!S.f) return;
    if (on) { S._remSt = S.f.st; S.f.st = 'active'; S.f.rem = true; }
    else { S.f.rem = false; if (S._remSt != null) { S.f.st = S._remSt; S._remSt = null; } }
    redraw();
  }
  function place() {
    try {
      var st = document.getElementById('tbSt'), old = document.getElementById('tbRem'), n = can() ? list().length : 0;
      if (S.f && S.f.rem && !n) { S.f.rem = false; if (S._remSt != null) { S.f.st = S._remSt; S._remSt = null; } old && old.remove(); redraw(); return; }
      if (!st || !n) { old && old.remove(); return; }
      var on = !!(S.f && S.f.rem), key = n + '|' + (on ? 1 : 0);
      if (old && old.dataset.k === key && old.previousElementSibling === st) return;
      old && old.remove();
      var b = document.createElement('button'); b.type = 'button'; b.id = 'tbRem'; b.dataset.k = key;
      var ref = document.getElementById('tbF'); b.className = (ref ? ref.className : 'btn ghost') + ' tb-rem' + (on ? ' on' : '');
      b.title = on ? 'عرض كل الطلبات' : 'عرض الحوالات التي ذكّرت بها الفروع فقط';
      b.innerHTML = BELL + '<span>تذكيرات</span><b>' + n + '</b>';
      st.parentNode.insertBefore(b, st.nextSibling);
    } catch (e) {}
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target && ev.target.closest ? ev.target : null; if (!t) return;
    if (t.closest('#tbRem')) { ev.preventDefault(); ev.stopPropagation(); setOn(!(S.f && S.f.rem)); return; }
    if (t.closest('#tbClr') && S.f && S.f.rem) { S.f.rem = false; S._remSt = null; }
  }, true);
  var css = document.createElement('style');
  css.textContent = '#remBar{display:none!important}.row .bell,.row.rem .bell{display:none!important}.row.rem{box-shadow:none!important;background:none!important}' +
    '.tb-rem{display:inline-flex;align-items:center;gap:7px}.tb-rem svg{color:#b45309;flex:none}.tb-rem b{display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:#b45309;color:#fff;font-size:12.5px;font-weight:700}' +
    '.tb-rem.on{border-color:#b45309!important;background:#fff4e5!important;color:#92400e!important}';
  document.head.appendChild(css);
  var iv = setInterval(function () { if (wrap()) clearInterval(iv); }, 300);
  var q = 0;
  function tick() { if (!q) { q = 1; setTimeout(function () { q = 0; place(); try { var x = document.getElementById('pcBm'); x && x.closest('.pro-opt') && (x.closest('.pro-opt').style.display = 'none'); } catch (e) {} }, 220); } }
  function obs() { try { new MutationObserver(tick).observe(document.querySelector('#view') || document.body, { childList: true, subtree: true }); tick(); } catch (e) {} }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', obs) : obs();
})();

/* ===== شاشة الموردين على الجوال: سطر مختصر لكل مورد بدل البطاقة الطويلة ===== */
(function () {
  'use strict';
  var BANK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/></svg>';
  var openIds = {};
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function txt(td) { return td ? String(td.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function run() {
    try {
      if (!S || S.view !== 'vendors') return;
      var rows = document.querySelectorAll('#view .tbl-wrap.cards table.tbl tbody tr');
      [].forEach.call(rows, function (tr) {
        if (tr.classList.contains('vnc')) return;
        var eb = tr.querySelector('[data-vk]'); if (!eb || tr.children.length < 6) return;
        var c = tr.children, id = eb.dataset.vk, name = txt(c[1]), grp = txt(c[2]), acc = txt(c[3]).replace(/\s/g, ''), bank = txt(c[4]), rj = /راجحي/.test(bank);
        grp = /^[—\-–]*$/.test(grp) ? '' : grp; acc = /^[—\-–]*$/.test(acc) ? '' : acc;
        var sub = [bank && !/^[—\-–]*$/.test(bank) ? (rj ? 'الراجحي' : bank) : '', acc ? 'ينتهي بـ ' + acc.slice(-4) : 'بدون آيبان', grp].filter(String).join(' · ');
        var td = document.createElement('td'); td.className = 'vnc-h'; td.setAttribute('data-l', '');
        td.innerHTML = '<span class="vnc-i' + (acc ? (rj ? '' : ' lc') : ' no') + '">' + BANK + '</span><span class="vnc-m"><b>' + h(name) + '</b><span class="vnc-x">' + h(sub) + '</span></span>' +
          '<span class="vnc-b"><button type="button" class="btn ghost sm" data-vne>تعديل</button><button type="button" class="btn ghost sm vnc-t" data-vnt aria-label="التفاصيل">' + (openIds[id] ? '⌃' : '⌄') + '</button></span>';
        tr.appendChild(td); tr.classList.add('vnc'); if (openIds[id]) tr.classList.add('open');
        td.querySelector('[data-vne]').onclick = function (e) { e.stopPropagation(); eb.click(); };
        var t = td.querySelector('[data-vnt]');
        t.onclick = function (e) { e.stopPropagation(); var on = tr.classList.toggle('open'); if (on) openIds[id] = 1; else delete openIds[id]; t.textContent = on ? '⌃' : '⌄'; };
      });
    } catch (e) {}
  }
  var st = document.createElement('style');
  st.textContent = '.tbl tr.vnc>td.vnc-h{display:none}' +
    '@media(max-width:720px){.cards table.tbl tr.vnc{display:flex;flex-direction:column;padding:10px 14px}.cards table.tbl tr.vnc>td:not(.vnc-h){display:none}.cards table.tbl tr.vnc.open>td:not(.vnc-h){display:flex}' +
    '.cards table.tbl tr.vnc>td.vnc-h{order:-1;display:flex;align-items:center;gap:10px;padding:0;border:0;justify-content:flex-start;text-align:start}.cards table.tbl tr.vnc>td.vnc-h:before{display:none}' +
    '.cards table.tbl tr.vnc.open>td.vnc-h{padding-bottom:8px;margin-bottom:6px;border-bottom:1px dashed var(--line)}.cards table.tbl tr.vnc.open>td:last-of-type:not(.vnc-h){}' +
    '.vnc-i{flex:none;width:40px;height:40px;border-radius:11px;display:grid;place-items:center;background:var(--accent-soft,#E6ECF5);color:var(--accent)}.vnc-i.lc{background:#FFF4E5;color:#B45309}.vnc-i.no{background:#FDECEC;color:#B42318}' +
    '.vnc-m{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;text-align:start}.vnc-m b{font-size:14.5px;line-height:1.4;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}' +
    '.vnc-x{font-size:11.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.vnc-b{flex:none;display:flex;gap:4px}.vnc-t{padding:6px 10px}}';
  document.head.appendChild(st);
  var q = 0;
  function obs() { try { new MutationObserver(function () { if (!q) { q = 1; setTimeout(function () { q = 0; run(); }, 160); } }).observe(document.querySelector('#view') || document.body, { childList: true, subtree: true }); run(); } catch (e) {} }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', obs) : obs();
})();

/* ===== مطالبة على فرع: شاشة الرفع، بنود المطالبة في التفاصيل، وتنبيه الفرع المطالَب ===== */
(function () {
  'use strict';
  var ROLES = ['branch', 'accmgr', 'cfo', 'admin'];
  var NAMES = ['كهرباء', 'مياه', 'جوال', 'رواتب', 'صيانة', 'إصلاحات', 'نقل', 'كفالة', 'غذاء', 'إكرامية', 'أتعاب', 'إيجار'];
  var css = '.clm-r{display:grid;grid-template-columns:1fr 120px 34px;gap:8px;margin-bottom:8px;align-items:center}' +
    '.clm-r .field{min-width:0;width:100%;max-width:100%}.clm-x{border:0;background:none;color:var(--ink-3,#8a8f98);font-size:20px;line-height:1;cursor:pointer;padding:4px}' +
    '.clm-tot{display:flex;justify-content:space-between;align-items:center;padding:11px 13px;border-radius:10px;background:var(--t-ib);color:var(--ink);margin:12px 0;font-weight:700}' +
    '.clm-tot b{font-size:18px}.clm-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.clm-add{margin-top:2px}' +
    '.clm-d{border:1px solid var(--line-2,#dfe3e8);border-radius:12px;padding:12px 14px;margin-bottom:12px}' +
    '.clm-d h4{margin:0 0 8px;font-size:14px}.clm-d .ln{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dashed var(--line-2,#dfe3e8);font-size:13.5px}' +
    '.clm-d .ln:last-of-type{border-bottom:0}.clm-d .sum{display:flex;justify-content:space-between;margin-top:8px;padding-top:9px;border-top:1px solid var(--line-2,#dfe3e8);font-weight:700}' +
    '#clmBar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:11px 13px;border-radius:12px;background:var(--t-wb);color:var(--ink);border:1px solid var(--t-wbd);margin-bottom:12px;font-size:13.5px}' +
    '#clmBar .tx{flex:1;min-width:180px}#clmBar .tx span{display:block;color:var(--ink-2,#555);font-size:12.5px;margin-top:2px}' +
    '@media(max-width:720px){.clm-r{grid-template-columns:1fr 96px 30px}.clm-acts .btn{flex:1}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  if (!document.getElementById('tamm-theme-vars')) { var tv = document.createElement('style'); tv.id = 'tamm-theme-vars'; tv.textContent = ':root{--t-wb:#fff7e8;--t-wbd:#efd3a0;--t-wink:#7a4f0e;--t-ob:#eaf6ef;--t-obd:#bfe0cc;--t-oink:#17603d;--t-rb:#fdecea;--t-rbd:#efc1bb;--t-rink:#b3261e;--t-ib:#eef3fb}html[data-theme=dark]{--t-wb:#2b2212;--t-wbd:#6b5223;--t-wink:#f3c779;--t-ob:#10291f;--t-obd:#24553d;--t-oink:#6fd9a4;--t-rb:#3a1717;--t-rbd:#6a2a2a;--t-rink:#ff9a9a;--t-ib:#13234a}@media(prefers-color-scheme:dark){html:not([data-theme=light]){--t-wb:#2b2212;--t-wbd:#6b5223;--t-wink:#f3c779;--t-ob:#10291f;--t-obd:#24553d;--t-oink:#6fd9a4;--t-rb:#3a1717;--t-rbd:#6a2a2a;--t-rink:#ff9a9a;--t-ib:#18223a}}.ufbr{background:var(--surface)!important;color:var(--ink)!important}'; document.head.insertBefore(tv, document.head.firstChild); }

  function can() { try { return ROLES.indexOf(S.user.role) >= 0; } catch (e) { return false; } }
  function brs() { try { return (S.settings.branches || []).filter(function (b) { return b.active; }).map(function (b) { return b.name; }); } catch (e) { return []; } }
  function mine() { try { return S.user.role === 'branch' ? (function () { try { var l = myBrs(); if (l.length) return l; } catch (e) {} return String(S.user.branch || '').split(/[|،,]/); })().map(function (x) { return String(x).trim(); }).filter(function (x) { return brs().indexOf(x) >= 0; }) : brs(); } catch (e) { return []; } }
  function num(v) { var n = Math.round((Number(String(v == null ? '' : v).replace(/,/g, '')) || 0) * 100) / 100; return n > 0 ? n : 0; }
  function opts(list, sel, ph) { return (ph ? '<option value="">' + ph + '</option>' : '') + list.map(function (x) { return '<option' + (x === sel ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join(''); }
  function state() {
    if (!S.clm) S.clm = { to: '', from: '', rows: [{ name: '', amount: '' }, { name: '', amount: '' }, { name: '', amount: '' }], note: '', split: false, sName: '', sTotal: '', sAmt: {} };
    var c = S.clm, m = mine();
    if (m.indexOf(c.to) < 0) c.to = m.length === 1 || S.user.role === 'branch' ? (m[0] || '') : '';
    if (c.from === c.to || brs().indexOf(c.from) < 0) c.from = '';
    return c;
  }
  function total(c) { return c.rows.reduce(function (s, r) { return s + num(r.amount); }, 0); }
  function others(c) { return brs().filter(function (b) { return b !== c.to; }); }
  function resplit(c) {
    var o = others(c), t = num(c.sTotal), each = o.length ? Math.floor(t / o.length * 100) / 100 : 0; c.sAmt = {};
    o.forEach(function (b, i) { c.sAmt[b] = t ? (i === o.length - 1 ? Math.round((t - each * (o.length - 1)) * 100) / 100 : each) : ''; });
  }
  function draw() {
    var c = state(), m = mine(), v = document.getElementById('view'); if (!v) return;
    var head = '<h2 class="sec-t">مطالبة على فرع</h2><p class="sec-s">عدة بنود برفعة واحدة، ويحوّلها مسؤول التحويلات دفعة واحدة إلى حساب الفرع المستفيد.</p>';
    var toSel = '<div><label class="lbl req" for="clTo">الفرع المستفيد</label><select class="field" id="clTo"' + (m.length <= 1 ? ' disabled' : '') + '>' + opts(m, c.to, m.length > 1 ? 'اختر الفرع' : '') + '</select></div>';
    var dl = '<datalist id="clNames">' + NAMES.map(function (n) { return '<option value="' + n + '">'; }).join('') + '</datalist>';
    var h;
    if (c.split) {
      var o = others(c);
      h = head + '<div class="grid2">' + toSel + '<div><label class="lbl req" for="clSN">البند</label><input class="field" id="clSN" list="clNames" value="' + esc(c.sName) + '" placeholder="مثال: كهرباء"></div></div>' +
        '<div style="margin-top:12px"><label class="lbl req" for="clST">المبلغ الإجمالي</label><input class="field num" id="clST" inputmode="decimal" value="' + esc(c.sTotal) + '" placeholder="يُقسم بالتساوي ثم عدّل ما تشاء"></div>' +
        '<div style="margin-top:14px"><label class="lbl">نصيب كل فرع</label>' + o.map(function (b) { return '<div class="clm-r" style="grid-template-columns:1fr 120px"><div>' + esc(b) + '</div><input class="field num" data-sb="' + esc(b) + '" inputmode="decimal" value="' + esc(c.sAmt[b] == null ? '' : c.sAmt[b]) + '"></div>'; }).join('') + '</div>' +
        '<div class="clm-tot"><span>مجموع التوزيع</span><b class="num" id="clSum">0.00</b></div>' +
        '<div class="clm-acts"><button class="btn primary" id="clGoS" type="button">رفع على الفروع</button><button class="btn ghost" id="clBack" type="button">رجوع</button></div>' + dl;
    } else {
      h = head + '<div class="grid2">' + toSel + '<div><label class="lbl req" for="clFrom">على فرع</label><select class="field" id="clFrom">' + opts(others(c), c.from, 'اختر الفرع المطالَب') + '</select></div></div>' +
        '<div style="margin-top:14px"><label class="lbl req">البنود</label><div id="clRows">' + c.rows.map(function (r, i) {
          return '<div class="clm-r"><input class="field" data-cn="' + i + '" list="clNames" value="' + esc(r.name) + '" placeholder="البند"><input class="field num" data-ca="' + i + '" inputmode="decimal" value="' + esc(r.amount) + '" placeholder="المبلغ"><button class="clm-x" data-cx="' + i + '" type="button" aria-label="حذف البند">×</button></div>';
        }).join('') + '</div><button class="btn ghost sm clm-add" id="clAdd" type="button">+ إضافة بند</button></div>' +
        '<div class="clm-tot"><span>إجمالي المطالبة</span><b class="num" id="clSum">0.00</b></div>' +
        '<label class="lbl" for="clNote">ملاحظة</label><input class="field" id="clNote" value="' + esc(c.note) + '" placeholder="اختياري">' +
        '<div class="clm-acts"><button class="btn primary" id="clGo" type="button">رفع المطالبة</button><button class="btn ghost" id="clSplit" type="button">توزيع بند على كل الفروع</button></div>' + dl;
    }
    v.innerHTML = '<div class="card" id="clmCard" style="max-width:640px">' + h + '</div>';
    bind(c);
  }
  function sum(c) {
    var e = document.getElementById('clSum'); if (!e) return;
    var t = c.split ? Object.keys(c.sAmt).reduce(function (s, k) { return s + num(c.sAmt[k]); }, 0) : total(c);
    e.textContent = money(t) + ' ر.س';
  }
  function bind(c) {
    var q = function (s) { return document.querySelector('#clmCard ' + s); }, qa = function (s) { return [].slice.call(document.querySelectorAll('#clmCard ' + s)); };
    var to = q('#clTo'); if (to) to.onchange = function () { c.to = to.value; if (c.split) resplit(c); draw(); };
    if (c.split) {
      q('#clSN').oninput = function () { c.sName = this.value; };
      q('#clST').oninput = function () { c.sTotal = this.value; resplit(c); qa('[data-sb]').forEach(function (i) { i.value = c.sAmt[i.dataset.sb]; }); sum(c); };
      qa('[data-sb]').forEach(function (i) { i.oninput = function () { c.sAmt[i.dataset.sb] = i.value; sum(c); }; });
      q('#clBack').onclick = function () { c.split = false; draw(); };
      q('#clGoS').onclick = function () { sendSplit(c, this); };
    } else {
      var fr = q('#clFrom'); fr.onchange = function () { c.from = fr.value; };
      qa('[data-cn]').forEach(function (i) { i.oninput = function () { c.rows[+i.dataset.cn].name = i.value; }; });
      qa('[data-ca]').forEach(function (i) { i.oninput = function () { c.rows[+i.dataset.ca].amount = i.value; sum(c); }; });
      qa('[data-cx]').forEach(function (b) { b.onclick = function () { c.rows.splice(+b.dataset.cx, 1); if (!c.rows.length) c.rows.push({ name: '', amount: '' }); draw(); }; });
      q('#clAdd').onclick = function () { c.rows.push({ name: '', amount: '' }); draw(); var l = qa('[data-cn]'); l.length && l[l.length - 1].focus(); };
      q('#clNote').oninput = function () { c.note = this.value; };
      q('#clSplit').onclick = function () { c.split = true; if (!c.sName) { var f = c.rows.filter(function (r) { return r.name; })[0]; if (f) { c.sName = f.name; c.sTotal = f.amount; } } resplit(c); draw(); };
      q('#clGo').onclick = function () { send(c, this); };
    }
    sum(c);
  }
  async function done(msg) { S.clm = null; toast(msg); try { await loadData(false); } catch (e) {} go('requests'); }
  async function send(c, btn) {
    var items = c.rows.filter(function (r) { return String(r.name).trim() || String(r.amount).trim(); });
    if (!c.to) return toast('اختر الفرع المستفيد.', true);
    if (!c.from) return toast('اختر الفرع المطالَب.', true);
    if (!items.length) return toast('أضف بنداً واحداً على الأقل.', true);
    busy(btn, true, 'جارٍ الرفع…');
    try { var r = await call('submitClaim', S.token, { to: c.to, from: c.from, items: items, note: c.note }); await done('رُفعت المطالبة ' + r.id + ' على ' + r.from + ' بمبلغ ' + money(r.amount) + ' ر.س'); }
    catch (e) { busy(btn, false); toast(e.message || String(e), true); }
  }
  async function sendSplit(c, btn) {
    var name = String(c.sName || '').trim(), list = Object.keys(c.sAmt).filter(function (b) { return num(c.sAmt[b]) > 0; });
    if (!c.to) return toast('اختر الفرع المستفيد.', true);
    if (!name) return toast('اكتب اسم البند.', true);
    if (!list.length) return toast('اكتب المبلغ الإجمالي.', true);
    busy(btn, true, 'جارٍ الرفع…');
    var ok = 0, bad = [];
    for (var i = 0; i < list.length; i++) {
      try { await call('submitClaim', S.token, { to: c.to, from: list[i], items: [{ name: name, amount: num(c.sAmt[list[i]]) }], note: '' }); ok++; }
      catch (e) { bad.push(list[i] + ': ' + (e.message || e)); }
    }
    if (bad.length && !ok) { busy(btn, false); return toast(bad[0], true); }
    await done('رُفع «' + name + '» على ' + ok + ' فرع' + (bad.length ? ' — تعذّر: ' + bad.join(' | ') : ''));
  }

  /* بنود المطالبة داخل تفاصيل الطلب */
  function block(t) {
    var it = t.claim.items || [];
    return '<div class="clm-d"><h4>مطالبة بين الفروع · <span class="num">' + esc(t.id) + '</span></h4><div class="ln"><span>' + esc(t.branch) + ' ← ' + esc(t.claim.to) + '</span><span class="off">تُحوَّل دفعة واحدة</span></div>' +
      it.map(function (i) { return '<div class="ln"><span>' + esc(i.name) + '</span><span class="num">' + money(i.amount) + '</span></div>'; }).join('') +
      '<div class="sum"><span>المطلوب تحويله</span><span class="num">' + money(t.amount) + ' ر.س</span></div></div>';
  }
  function details(id) {
    try {
      var t = (S.data || []).find(function (x) { return x.id === id; }), sh = document.getElementById('sheet');
      if (!t || !t.claim || !sh || sh.querySelector('.clm-d')) return;
      [].slice.call(sh.querySelectorAll('.note.info')).forEach(function (n) { if (/حصة الفرع من تحويل مركزي/.test(n.textContent)) n.remove(); });
      var at = sh.querySelector('.stamp, .note, .kv'), d = document.createElement('div'); d.innerHTML = block(t);
      if (at && at.parentNode) at.parentNode.insertBefore(d.firstChild, at); else sh.appendChild(d.firstChild);
    } catch (e) {}
  }

  /* تنبيه محاسب الفرع المطالَب بمطالبة جديدة عليه */
  function seenKey() { return 'tamm_clm_seen_' + (S.user && S.user.username || ''); }
  function seen() { try { return JSON.parse(localStorage.getItem(seenKey()) || '[]'); } catch (e) { return []; } }
  function markSeen(ids) { try { localStorage.setItem(seenKey(), JSON.stringify(seen().concat(ids).slice(-300))); } catch (e) {} }
  function fresh() {
    try {
      if (!S.user || S.user.role !== 'branch' || !S.data) return [];
      var s = seen(), n = ST();
      return S.data.filter(function (t) { return t.claim && !t.shareOnly && (t.status === n.NEW || t.status === n.PROC) && t.createdBy !== S.user.username && s.indexOf(t.id) < 0; });
    } catch (e) { return []; }
  }
  function bar() {
    try {
      var v = document.getElementById('view'), old = document.getElementById('clmBar'), l = S.view === 'requests' || S.view === 'home' || !S.view ? fresh() : [];
      if (!v || !l.length) { old && old.remove(); return; }
      var key = l.map(function (t) { return t.id; }).join(',');
      if (old && old.dataset.k === key && old.parentNode === v) return;
      old && old.remove();
      var t = l[0], tot = l.reduce(function (s, x) { return s + Number(x.amount || 0); }, 0), el = document.createElement('div');
      el.id = 'clmBar'; el.dataset.k = key;
      el.innerHTML = '<div class="tx"><b>' + (l.length > 1 ? l.length + ' مطالبات جديدة على الفرع — ' + money(tot) + ' ر.س' : 'مطالبة جديدة على ' + esc(t.branch) + ' من ' + esc(t.claim.to) + ' — ' + money(t.amount) + ' ر.س') + '</b><span>' +
        esc((t.claim.items || []).map(function (i) { return i.name + ' ' + money(i.amount); }).join('، ')) + (t.createdByName ? ' · رفعها ' + esc(t.createdByName) : '') + '</span></div>' +
        '<button class="btn primary sm" id="clmSee" type="button">عرض</button><button class="btn ghost sm" id="clmOk" type="button">علمت</button>';
      v.insertBefore(el, v.firstChild);
      el.querySelector('#clmSee').onclick = function () { markSeen([t.id]); openDetails(t.id); bar(); };
      el.querySelector('#clmOk').onclick = function () { markSeen(l.map(function (x) { return x.id; })); bar(); };
    } catch (e) {}
  }

  /* إيصال بين حسابي الفرعين يُطابق مطالبته ولو اختلف رقم الحساب المسجل عن الآيبان */
  function wrapMatch() {
    if (typeof window.matchReceipt !== 'function') return false;
    if (window.matchReceipt._cl) return true;
    var m0 = window.matchReceipt;
    var w = function (p) {
      var r = m0.apply(this, arguments);
      try {
        if (p && !p.incoming && r && r.toB && Array.isArray(r.cands)) {
          var n = ST();
          (S.data || []).forEach(function (c) {
            if (!c.claim || c.shareOnly || c.claim.to !== r.toB.name || (c.status !== n.NEW && c.status !== n.PROC)) return;
            if (r.fromB && r.fromB.name !== c.branch) return;
            if (r.cands.some(function (x) { return x.t.id === c.id; })) return;
            var s = 5, why = ['حساب المستفيد'];
            if (p.amount && Math.abs(p.amount - Number(c.amount)) < .01) { s += 3; why.push('المبلغ'); }
            if (r.fromB) { s += 2; why.push('الفرع'); }
            r.cands.push({ t: c, s: s, why: why, weak: false });
          });
          r.cands.sort(function (a, b) { return b.s - a.s; });
        }
      } catch (e) {}
      return r;
    };
    w._cl = 1; for (var k in m0) if (k.charAt(0) === '_') w[k] = m0[k];
    window.matchReceipt = w; return true;
  }
  var iv2 = setInterval(function () { if (wrapMatch()) clearInterval(iv2); }, 400);
  function wrap() {
    if (typeof window.navItems !== 'function' || typeof window.render !== 'function' || typeof window.openDetails !== 'function') return false;
    if (window.navItems._cl) return true;
    try { NAV_IC.claim = 'split'; NAV_SHORT.claim = 'مطالبة'; } catch (e) {}
    var n0 = window.navItems, r0 = window.render, d0 = window.openDetails;
    var n1 = function () {
      var l = n0.apply(this, arguments);
      try {
        if (can() && Array.isArray(l) && !l.some(function (x) { return x[0] === 'claim'; }) && brs().length > 1) {
          var i = -1; ['dist', 'batch', 'requests'].some(function (k) { i = l.findIndex(function (x) { return x[0] === k; }); return i >= 0; });
          l = l.slice(); l.splice(i + 1, 0, ['claim', 'مطالبة على فرع']);
        }
      } catch (e) {}
      return l;
    };
    n1._cl = 1; window.navItems = n1;
    window.render = function () { if (S.view === 'claim') { if (!can()) { S.view = 'requests'; return r0.apply(this, arguments); } return draw(); } return r0.apply(this, arguments); };
    window.openDetails = function (id) { var r = d0.apply(this, arguments); details(id); return r; };
    try { if (S.user) renderShell(); } catch (e) {}
    return true;
  }
  var iv = setInterval(function () { if (wrap()) clearInterval(iv); }, 300);
  var mo = new MutationObserver(function () { bar(); });
  function watch() { var v = document.getElementById('view'); if (!v) return setTimeout(watch, 500); mo.observe(v, { childList: true }); bar(); }
  watch();
  window.clmUi = { draw: draw, bar: bar };
})();

/* ===== الرفع حسب رصيد الفرع: الحالة، الفلتر، المتاح عند الرفع، وأزرار الانتظار ===== */
(function () {
  'use strict';
  var css = '.pill.s-wait{background:var(--t-wb);color:var(--t-wink);border:1px solid var(--t-wbd)}' +
    '.wt-box{border:1px solid var(--t-wbd);background:var(--t-wb);color:var(--ink);border-radius:12px;padding:12px 14px;margin-bottom:12px;font-size:13.5px;line-height:1.8}' +
    '.wt-box h4{margin:0 0 4px;font-size:14px;color:var(--t-wink)}.wt-box .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}' +
    '#wtBar{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px}#wtBar .wt-c{flex:1;min-width:150px;background:var(--surface);border:1px solid var(--line-2,#dfe3e8);border-radius:12px;padding:10px 12px}' +
    '#wtBar .wt-c b{display:block;font-size:14px}#wtBar .wt-c span{display:block;font-size:12.5px;color:var(--ink-2,#5b6880);margin-top:3px}#wtBar .wt-c .w{color:var(--t-wink)}' +
    '#wtGs{display:flex;gap:6px;align-items:center;flex-wrap:wrap}#wtGs .tag{white-space:nowrap}' +
    '#wtBar .wt-ov{border-color:var(--t-rbd);flex-basis:100%}#wtBar .wt-tg{display:inline-block;font-size:11px;font-weight:700;color:var(--t-rink);background:var(--t-rb);border-radius:8px;padding:2px 8px;margin-inline-start:6px;vertical-align:middle}#wtBar .wt-ro{margin-top:10px;width:100%}' +
    '.wt-sm{display:flex;gap:8px;margin-bottom:12px}.wt-sm>div{flex:1;border-radius:12px;padding:10px;text-align:center;display:flex;flex-direction:column;gap:2px;font-size:12px}.wt-sm b{font-size:16px}.wt-sm .ok{background:var(--t-ob);border:1px solid var(--t-obd);color:var(--t-oink)}.wt-sm .wt{background:var(--t-wb);border:1px solid var(--t-wbd);color:var(--t-wink)}' +
    '.wt-ls{border:1px solid var(--line-2,#dfe3e8);border-radius:12px;padding:6px 12px;max-height:46vh;overflow:auto}.wt-lh{font-size:12.5px;font-weight:700;padding:4px 0}.wt-rw{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px dashed var(--line-2,#e1e6ee);font-size:13.5px}.wt-rw small{display:block;font-size:11px;color:var(--ink-3,#6b7890);margin-top:2px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  if (!document.getElementById('tamm-theme-vars')) { var tv = document.createElement('style'); tv.id = 'tamm-theme-vars'; tv.textContent = ':root{--t-wb:#fff7e8;--t-wbd:#efd3a0;--t-wink:#7a4f0e;--t-ob:#eaf6ef;--t-obd:#bfe0cc;--t-oink:#17603d;--t-rb:#fdecea;--t-rbd:#efc1bb;--t-rink:#b3261e;--t-ib:#eef3fb}html[data-theme=dark]{--t-wb:#2b2212;--t-wbd:#6b5223;--t-wink:#f3c779;--t-ob:#10291f;--t-obd:#24553d;--t-oink:#6fd9a4;--t-rb:#3a1717;--t-rbd:#6a2a2a;--t-rink:#ff9a9a;--t-ib:#13234a}@media(prefers-color-scheme:dark){html:not([data-theme=light]){--t-wb:#2b2212;--t-wbd:#6b5223;--t-wink:#f3c779;--t-ob:#10291f;--t-obd:#24553d;--t-oink:#6fd9a4;--t-rb:#3a1717;--t-rbd:#6a2a2a;--t-rink:#ff9a9a;--t-ib:#18223a}}.ufbr{background:var(--surface)!important;color:var(--ink)!important}'; document.head.insertBefore(tv, document.head.firstChild); }

  function W() { try { return ST().WAIT || 'بانتظار الرصيد'; } catch (e) { return 'بانتظار الرصيد'; } }
  function isW(t) { return !!t && t.status === W(); }
  function net(t) { return Math.round((Number(t.netAmount || t.amount) || 0) * 100) / 100; }
  function balOf(b) { var x = (S.bal || {})[b]; return x && x.at !== '' && x.amount != null ? Number(x.amount) || 0 : null; }
  function reserved(b) { var n = ST(); return (S.data || []).filter(function (t) { return t.branch === b && !t.shareOnly && [n.APPR, n.NEW, n.PROC].indexOf(t.status) >= 0; }).reduce(function (s, t) { return s + net(t); }, 0); }
  function waits(b) { return (S.data || []).filter(function (t) { return isW(t) && !t.shareOnly && (!b || t.branch === b); }); }
  var RANK = ['ضروري', 'مستعجل', 'تصفية', 'كاش', 'خصم تعجيل', 'مستحق'];
  function today() { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function late(t) { return t.reason === 'متأخرات' || (/^\d{4}-\d{2}-\d{2}$/.test(String(t.dueDate || '')) && String(t.dueDate) < today()); }
  function key(t) {
    var ti = (S.C.TIMINGS || []).indexOf(t.timing), ri = RANK.indexOf(t.reason);
    return [t.balTop ? 0 : 1, t.balTop ? -(ts(t.balTop) || 0) : 0, late(t) ? 0 : 1, ti < 0 ? 9 : ti, ri < 0 ? 9 : ri, ts(t.createdAt) || 0, String(t.id || '~')];
  }
  function cmp(a, b) { var x = key(a), y = key(b); for (var i = 0; i < x.length; i++) { if (x[i] < y[i]) return -1; if (x[i] > y[i]) return 1; } return 0; }
  /* نفس ترتيب المحرك: يُعتمد بالترتيب حتى أول طلب لا يكفيه المتاح */
  function plan(b, fresh) {
    var bal = balOf(b); if (bal === null) return null;
    var avail = Math.round((bal - reserved(b)) * 100) / 100, q = waits(b).filter(function (t) { return t.balHold !== '1'; }).concat(fresh || []).sort(cmp), stop = false, ok = [], wait = [];
    q.forEach(function (t) { var n = net(t); if (!stop && n <= avail + 0.005) { avail -= n; ok.push(t); } else { if (!(n > bal + 0.005)) stop = true; wait.push(t); } });
    return { avail: Math.round(avail * 100) / 100, start: Math.round((bal - reserved(b)) * 100) / 100, ok: ok, wait: wait };
  }
  function myRole() { try { return role(); } catch (e) { return ''; } }

  /* الشاشات */
  function wrap() {
    if (typeof window.stClass !== 'function' || typeof window.chipDefs !== 'function' || typeof window.matchSt !== 'function' || typeof window.openDetails !== 'function' || typeof window.drawSum !== 'function') return false;
    if (window.stClass._wt) return true;
    var s0 = window.stClass; window.stClass = function (t) { return t === W() ? 's-wait' : s0.apply(this, arguments); }; window.stClass._wt = 1;
    var c0 = window.chipDefs;
    window.chipDefs = function () {
      var l = c0.apply(this, arguments);
      try {
        var n = waits().length;
        if (n && !l.some(function (x) { return x[0] === 'wait'; })) { var i = l.findIndex(function (x) { return x[0] === 'pending'; }); l = l.slice(); l.splice(i + 1, 0, ['wait', 'بانتظار الرصيد']); }
      } catch (e) {}
      return l;
    };
    var m0 = window.matchSt;
    window.matchSt = function (t, e) { if (e === 'wait') return isW(t); if (e === 'active' && isW(t)) return true; return m0.apply(this, arguments); };
    if (typeof window.rankFor === 'function') { var r0 = window.rankFor; window.rankFor = function (t) { return isW(t) ? (myRole() === 'branch' ? 1 : 1) : r0.apply(this, arguments); }; }
    var d0 = window.openDetails;
    window.openDetails = function (id) { var r = d0.apply(this, arguments); try { details(id); } catch (e) {} return r; };
    /* ملف التحويل لمسؤول التحويلات لا يشمل المنتظر */
    if (typeof window.exportTransfers === 'function') {
      var x0 = window.exportTransfers;
      window.exportTransfers = function (list) {
        var a = [].slice.call(arguments);
        try {
          if (isOfficer() && Array.isArray(list)) {
            var w = list.filter(isW).length; a[0] = list.filter(function (t) { return !isW(t); });
            if (w && !a[0].length) { toast('الطلبات بانتظار الرصيد لا تدخل ملف التحويل.', true); return; }
            if (w) setTimeout(function () { toast('استُبعد ' + w + ' طلب بانتظار الرصيد من ملف التحويل.'); }, 400);
          }
        } catch (e) {}
        return x0.apply(this, a);
      };
    }
    /* قائمة الانتظار مرتبة بالأولوية، والمؤجل في آخرها */
    if (typeof window.filtered === 'function') {
      var f0 = window.filtered;
      window.filtered = function () {
        var l = f0.apply(this, arguments);
        try { if (S.f && S.f.st === 'wait' && Array.isArray(l)) l = l.slice().sort(function (a, b) { return ((a.balHold === '1') - (b.balHold === '1')) || cmp(a, b); }); } catch (e) {}
        return l;
      };
    }
    /* إيصال تحويل لطلب منتظر يُطابَق عليه (التحويل حصل فعلاً) */
    if (typeof window.matchReceipt === 'function' && typeof window.isPending === 'function') {
      var mr0 = window.matchReceipt;
      window.matchReceipt = function () {
        var ip = window.isPending;
        window.isPending = function (t) { return isW(t) || ip.apply(this, arguments); };
        try { return mr0.apply(this, arguments); } finally { window.isPending = ip; }
      };
      for (var k0 in mr0) if (k0.charAt(0) === '_') window.matchReceipt[k0] = mr0[k0];
    }
    var g0 = window.drawSum;
    window.drawSum = function () { var r = g0.apply(this, arguments); try { gridInfo(); } catch (e) {} return r; };
    return true;
  }
  /* صاحب الطلب أو محاسب فرعه (ولو له أكثر من فرع) أو مدير النظام */
  function canMine(t) {
    var r = myRole();
    if (r === 'admin') return true;
    try { if (t.createdBy && S.user && t.createdBy === S.user.username) return true; } catch (e) {}
    if (r !== 'branch') return false;
    var bs = []; try { bs = myBrs(); } catch (e) {}
    if (!bs.length) bs = String(S.user.branch || '').split(/[|،,]/);
    return bs.map(function (x) { return String(x).trim(); }).indexOf(t.branch) >= 0;
  }
  function box(sh, html) {
    var d = document.createElement('div'); d.className = 'wt-box'; d.innerHTML = html;
    var at = sh.querySelector('.clm-d, .stamp, .note, .kv'); if (at && at.parentNode) at.parentNode.insertBefore(d, at); else sh.appendChild(d);
    return d;
  }
  function details(id) {
    var t = (S.data || []).find(function (x) { return x.id === id; }), sh = document.getElementById('sheet');
    if (!t || !sh || sh.querySelector('.wt-box') || t.shareOnly || t.claim) return;
    var r = myRole(), off = r === 'officer' || r === 'admin', mine = canMine(t), n = ST();
    if (t.status === n.NEW && t.balGate === '1' && t.balForce !== '1' && mine) {
      var d0 = box(sh, '<h4>' + (t.balTop ? 'استثناء بأولوية قصوى' : 'معتمد من رصيد ' + esc(t.branch)) + '</h4>' +
        (t.balTop ? 'محمي: لا يُعاد للانتظار لصالح طلب آخر.' : 'لم يبدأ تنفيذه بعد. يمكنك إرجاعه للانتظار ليأخذ مكانه طلب أهم.') +
        '<div class="acts">' + (t.balTop ? '<button class="btn ghost sm" id="wtUnx" type="button">إلغاء الاستثناء</button>' : '<button class="btn ghost sm" id="wtHold" type="button">إرجاعه للانتظار</button><button class="btn ghost sm" id="wtX" type="button">حمايته باستثناء</button>') + '</div>');
      var a1 = d0.querySelector('#wtHold'), a2 = d0.querySelector('#wtX'), a3 = d0.querySelector('#wtUnx');
      if (a1) a1.onclick = function () { runAct(a1, 'balHold', [t.id, true], 'أُعيد الطلب للانتظار', t.id); };
      if (a2) a2.onclick = function () { runAct(a2, 'balExcept', [t.id], 'الطلب محمي باستثناء', t.id); };
      if (a3) a3.onclick = function () { runAct(a3, 'balExcept', [t.id, { off: true }], 'أُلغي الاستثناء', t.id); };
      return;
    }
    if (!isW(t)) return;
    var held = t.balHold === '1', p = plan(t.branch) || { start: null, wait: [] }, q = p.wait || [], pos = q.indexOf(t) + 1;
    var short = p.start === null ? null : Math.max(0, net(t) - Math.max(0, p.start));
    var d = box(sh, '<h4>' + (held ? 'مؤجل في الانتظار' : 'بانتظار رصيد ' + esc(t.branch)) + (t.balTop ? ' · استثناء' : '') + '</h4>' +
      (p.start === null ? 'لا يوجد رصيد مسجّل للفرع.' : 'المتاح للفرع الآن <b class="num">' + money(Math.max(0, p.start)) + '</b> · ينقصه <b class="num">' + money(short) + '</b> ر.س') +
      (held ? '<br>محفوظ ولا يُعتمد تلقائياً حتى تعيده للترتيب.' : '<br>ترتيبه في الانتظار: <b class="num">' + (pos || '—') + '</b> من ' + q.length + '. يُحوَّل تلقائياً عند توفر الرصيد.') +
      '<div id="wtAsk"></div><div class="acts">' + (off ? '<button class="btn primary sm" id="wtGo" type="button">اعتماد رغم الرصيد</button>' : '') +
      (mine ? '<button class="btn sm' + (off ? ' ghost' : ' primary') + '" id="wtX" type="button">استثناء بأولوية قصوى</button>' + (held ? '<button class="btn ghost sm" id="wtUnh" type="button">إعادته للترتيب</button>' : '<button class="btn ghost sm" id="wtHold" type="button">تأجيل</button>') : '') +
      (mine && (typeof canCreate === 'function' ? canCreate() : r === 'branch') ? '<button class="btn danger sm" id="wtCn" type="button">إلغاء الطلب</button>' : '') + '</div>');
    var g = d.querySelector('#wtGo'), x = d.querySelector('#wtX'), h = d.querySelector('#wtHold'), uh = d.querySelector('#wtUnh'), cn = d.querySelector('#wtCn'), ask = d.querySelector('#wtAsk');
    if (g) g.onclick = function () { runAct(g, 'releaseWaiting', [[t.id]], 'اعتُمد الطلب وانتقل للتحويل', t.id); };
    if (h) h.onclick = function () { runAct(h, 'balHold', [t.id, true], 'أُجِّل الطلب', t.id); };
    if (uh) uh.onclick = function () { runAct(uh, 'balHold', [t.id, false], 'أُعيد الطلب للترتيب', t.id); };
    if (cn) cn.onclick = function () { if (document.getElementById('actForm')) { doAction(t, 'cancel'); try { document.getElementById('actForm').scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} } };
    if (x) x.onclick = async function () {
      x.disabled = true;
      try {
        var r1 = await call('balExcept', S.token, t.id, { dry: true });
        if (!r1.bump || !r1.bump.length) return runAct(x, 'balExcept', [t.id], 'اعتُمد الطلب كاستثناء', t.id);
        ask.innerHTML = '<div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:var(--surface);border:1px solid var(--t-wbd)">لا يكفي المتاح، فيُعاد للانتظار:' +
          r1.bump.map(function (b) { return '<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0"><span>' + esc(b.vendorName) + ' <span class="off">' + esc(b.reason || '') + '</span></span><b class="num">' + money(b.amount) + '</b></div>'; }).join('') +
          '<div class="acts"><button class="btn primary sm" id="wtXok" type="button">تأكيد الاستثناء</button><button class="btn ghost sm" id="wtXno" type="button">تراجع</button></div></div>';
        var ok = ask.querySelector('#wtXok'); ok.onclick = function () { runAct(ok, 'balExcept', [t.id], 'اعتُمد الطلب كاستثناء وأُعيد البديل للانتظار', t.id); };
        ask.querySelector('#wtXno').onclick = function () { ask.innerHTML = ''; x.disabled = false; };
      } catch (er) { x.disabled = false; toast(er.message || String(er), true); }
    };
  }
  /* المتاح عند رفع الكشف */
  function gridInfo() {
    var host = document.getElementById('gsumI'); if (!host || myRole() !== 'branch') return;
    try { if (S.user.perms && Number(S.user.perms.over) === 1) return; } catch (e) {}
    var old = document.getElementById('wtGs'); if (old) old.remove();
    var b = S.gridBranch || (function () { try { return myBrs()[0]; } catch (e) { return ''; } })() || (S.user && String(S.user.branch || '').split(/[|،,]/)[0].trim()) || '';
    if (balOf(b) === null) return;
    var now = new Date().toISOString(), fresh = (S.grid || []).filter(rowFilled).map(function (r, i) {
      var inf = {}; try { inf = rowInfo(r) || {}; } catch (e) {}
      return { id: '~' + String(i).padStart(4, '0'), amount: inf.net != null ? inf.net : inf.amt, netAmount: inf.net, reason: r.reason, timing: '', createdAt: now, _g: 1 };
    }).filter(function (x) { return Number(x.amount) > 0; });
    var p = plan(b, fresh), okN = p.ok.filter(function (x) { return x._g; }), wN = p.wait.filter(function (x) { return x._g; });
    var sum = function (l) { return l.reduce(function (s, x) { return s + net(x); }, 0); };
    var el = document.createElement('div'); el.id = 'wtGs'; el.className = 'it';
    el.innerHTML = '<span class="k">المتاح للرفع' + (waits(b).length ? ' (بعد الانتظار)' : '') + '</span><span class="v num" style="color:' + (p.start > 0 ? 'var(--t-oink)' : 'var(--t-rink)') + '">' + money(Math.max(0, p.start)) + '</span>' +
      (wN.length ? '<span class="tag" style="background:var(--t-wb);color:var(--t-wink);border:1px solid var(--t-wbd)">يُعتمد ' + okN.length + ' · ينتظر ' + wN.length + ' (' + money(sum(wN)) + ')</span>' : '');
    host.insertBefore(el, host.firstChild);
  }
  /* بطاقات الفروع أعلى «انتظار الرصيد» أُلغيت: رصيد كل فرع وما ينقصه يظهر في عنوان قسمه */
  function bar() { var o = document.getElementById('wtBar'); if (o) o.remove(); }
  /* رسالة بعد الرفع */
  function wrapCall() {
    if (typeof window.call !== 'function') return false;
    if (window.call._wt) return true;
    var c0 = window.call, w = function (fn) {
      var p = c0.apply(this, arguments);
      if (fn === 'submitBatch' && p && p.then) p.then(function (r) {
        if (r && r.waiting) { w._n = (w._n || 0) + r.waiting; w._a = (w._a || 0) + (r.waitAmount || 0); clearTimeout(w._t); w._t = setTimeout(function () { toast(w._n + ' طلب بانتظار رصيد الفرع (' + money(w._a) + ' ر.س). يُحوَّل تلقائياً عند توفر الرصيد.'); w._n = 0; w._a = 0; }, 2200); }
      }, function () {});
      return p;
    };
    for (var k in c0) if (k.charAt(0) === '_') w[k] = c0[k];
    w._wt = 1; window.call = w; return true;
  }
  var iv = setInterval(function () { var a = wrap(), b = wrapCall(); if (a && b) clearInterval(iv); }, 300);
  var mo = new MutationObserver(function () { bar(); });
  (function watch() { var v = document.getElementById('view'); if (!v) return setTimeout(watch, 500); mo.observe(v, { childList: true, subtree: false }); })();
  setInterval(bar, 1500);
  window.wtUi = { plan: plan, waits: waits };
})();
/* ===== رسالة جماعية: زر في المراسلات لمسؤول التحويلات ومدير النظام، وعلامة على الرسالة عند المستلم ===== */
(function () {
  'use strict';
  var css = '#bcBtn{color:var(--ink);display:flex;align-items:center;gap:10px;width:calc(100% - 24px);margin:10px 12px 0;padding:10px 12px;border-radius:14px;border:1.5px solid #d9b46a;background:var(--surface);cursor:pointer;font:inherit;text-align:right;color:inherit}' +
    '#bcBtn .ic{width:36px;height:36px;border-radius:11px;background:#0b1e3a;color:#d9b46a;display:flex;align-items:center;justify-content:center;flex:none}#bcBtn .ic svg{width:19px;height:19px}' +
    '#bcBtn b{display:block;font-size:14px}#bcBtn small{display:block;font-size:12px;color:var(--ink-3,#6b7890);margin-top:1px}' +
    '#bcV{position:absolute;inset:0;z-index:5;background:var(--bg,#f4f6fa);color:var(--ink);display:flex;flex-direction:column;border-radius:inherit;overflow:hidden}' +
    '#bcV .bc-b{flex:1;overflow:auto;padding:12px}#bcV .bc-l{font-size:13px;font-weight:700;color:var(--ink-2,#3b475c);margin:4px 0 8px}' +
    '#bcV .bc-ch{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}#bcV .bc-ch button{border:1px solid var(--line-2,#d5dce8);background:var(--surface);border-radius:99px;padding:7px 13px;font:700 13px inherit;font-family:inherit;color:var(--ink-2,#3b475c);cursor:pointer}' +
    '#bcV .bc-ch button.on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink,#fff)}' +
    '#bcV .bc-q{width:100%;border:1px solid var(--line-2,#d5dce8);border-radius:12px;padding:9px 12px;font:inherit;margin-bottom:8px;background:var(--surface);color:var(--ink)}' +
    '#bcV .bc-ls{background:var(--surface);border:1px solid var(--line-2,#e1e6ee);border-radius:14px;padding:2px 12px;max-height:34vh;overflow:auto;margin-bottom:12px}' +
    '#bcV .bc-r{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line,#edf0f5);cursor:pointer;font-size:14px}#bcV .bc-r:last-child{border-bottom:0}' +
    '#bcV .bc-r input{width:19px;height:19px;accent-color:#0a7d5a;flex:none}#bcV .bc-r small{color:var(--ink-3,#6b7890);font-size:12px}' +
    '#bcV textarea{width:100%;min-height:96px;resize:vertical;border:1px solid var(--line-2,#d5dce8);border-radius:14px;padding:11px 12px;font:inherit;line-height:1.7;background:var(--surface);color:var(--ink)}' +
    '#bcV .bc-f{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12.5px;color:var(--ink-3,#6b7890);margin-top:7px}#bcV .bc-f button{border:0;background:none;color:var(--accent);font:700 12.5px inherit;font-family:inherit;cursor:pointer;padding:4px 0}' +
    '#bcV .bc-ft{padding:10px 12px;border-top:1px solid var(--line-2,#e1e6ee);background:var(--surface)}#bcV .bc-go{width:100%;padding:12px;border-radius:14px;border:0;background:#0a7d5a;color:#fff;font:700 15px inherit;font-family:inherit;cursor:pointer}#bcV .bc-go:disabled{opacity:.5;cursor:default}' +
    '.cm .bc-tg{display:block;font-size:11px;font-weight:700;color:var(--t-wink);margin-bottom:3px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  if (!document.getElementById('tamm-theme-vars')) { var tv = document.createElement('style'); tv.id = 'tamm-theme-vars'; tv.textContent = ':root{--t-wb:#fff7e8;--t-wbd:#efd3a0;--t-wink:#7a4f0e;--t-ob:#eaf6ef;--t-obd:#bfe0cc;--t-oink:#17603d;--t-rb:#fdecea;--t-rbd:#efc1bb;--t-rink:#b3261e;--t-ib:#eef3fb}html[data-theme=dark]{--t-wb:#2b2212;--t-wbd:#6b5223;--t-wink:#f3c779;--t-ob:#10291f;--t-obd:#24553d;--t-oink:#6fd9a4;--t-rb:#3a1717;--t-rbd:#6a2a2a;--t-rink:#ff9a9a;--t-ib:#13234a}@media(prefers-color-scheme:dark){html:not([data-theme=light]){--t-wb:#2b2212;--t-wbd:#6b5223;--t-wink:#f3c779;--t-ob:#10291f;--t-obd:#24553d;--t-oink:#6fd9a4;--t-rb:#3a1717;--t-rbd:#6a2a2a;--t-rink:#ff9a9a;--t-ib:#18223a}}.ufbr{background:var(--surface)!important;color:var(--ink)!important}'; document.head.insertBefore(tv, document.head.firstChild); }
  var GROUPS = [['all', 'الجميع'], ['branch', 'محاسبو الفروع'], ['brmgr', 'مدراء الفروع'], ['central', 'المحاسب المركزي'], ['none', 'اختيار يدوي']];
  var B = { users: null, sel: {}, q: '', file: null, busy: false };
  function role() { try { return S.user.role; } catch (e) { return ''; } }
  function can() { var r = role(); return r === 'officer' || r === 'admin'; }
  function e2(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function count() { return Object.keys(B.sel).filter(function (k) { return B.sel[k]; }).length; }
  function groupOn(g) {
    if (!B.users || !B.users.length) return false;
    if (g === 'none') return !count();
    var L = g === 'all' ? B.users : B.users.filter(function (u) { return u.role === g; });
    return L.length > 0 && L.every(function (u) { return B.sel[u.u]; });
  }
  function draw() {
    var v = document.getElementById('bcV'); if (!v) return;
    var n = count(), q = B.q.trim();
    v.querySelector('.bc-ch').innerHTML = GROUPS.filter(function (g) { return g[0] === 'all' || g[0] === 'none' || (B.users || []).some(function (u) { return u.role === g[0]; }); })
      .map(function (g) { return '<button type="button" data-g="' + g[0] + '" class="' + (groupOn(g[0]) ? 'on' : '') + '">' + g[1] + '</button>'; }).join('');
    var L = (B.users || []).filter(function (u) { return !q || (u.name + ' ' + u.roleTxt + ' ' + u.branch).indexOf(q) >= 0; });
    v.querySelector('.bc-ls').innerHTML = B.users === null ? '<div class="chat-e"><span class="spin"></span></div>' : L.length ? L.map(function (u) {
      return '<label class="bc-r"><input type="checkbox" data-u="' + e2(u.u) + '"' + (B.sel[u.u] ? ' checked' : '') + '><span><b>' + e2(u.name) + '</b> <small>· ' + e2(u.roleTxt + (u.branch ? ' · ' + u.branch : '')) + '</small></span></label>';
    }).join('') : '<div class="chat-e">لا يوجد مستخدمون بهذا البحث.</div>';
    var go = v.querySelector('.bc-go'); go.disabled = !n || B.busy; go.textContent = B.busy ? 'جارٍ الإرسال…' : n ? 'إرسال إلى ' + n + (n === 1 ? ' مستخدم' : n === 2 ? ' مستخدمَين' : n <= 10 ? ' مستخدمين' : ' مستخدماً') : 'اختر المستلمين';
    v.querySelector('#bcFn').textContent = B.file ? B.file.name : 'تصل كل واحد في محادثته معك';
    v.querySelector('#bcFx').hidden = !B.file;
    [].forEach.call(v.querySelectorAll('[data-g]'), function (b) { b.onclick = function () {
      var g = b.dataset.g;
      if (g === 'none') { B.sel = {}; draw(); return; }
      var L2 = g === 'all' ? B.users : B.users.filter(function (u) { return u.role === g; }), on = groupOn(g);
      L2.forEach(function (u) { B.sel[u.u] = !on; }); draw();
    }; });
    [].forEach.call(v.querySelectorAll('[data-u]'), function (c) { c.onchange = function () { B.sel[c.dataset.u] = c.checked; draw(); }; });
  }
  function open(box) {
    if (document.getElementById('bcV')) return;
    B.sel = {}; B.q = ''; B.file = null; B.busy = false;
    var v = document.createElement('div'); v.id = 'bcV';
    v.innerHTML = '<div class="chat-h"><b>رسالة جماعية</b><button type="button" id="bcX" aria-label="رجوع">×</button></div>' +
      '<div class="bc-b"><div class="bc-l">إلى</div><div class="bc-ch"></div><input class="bc-q" type="search" placeholder="ابحث باسم المستخدم أو الفرع…" autocomplete="off"><div class="bc-ls"></div>' +
      '<div class="bc-l">الرسالة</div><textarea id="bcT" maxlength="1500" placeholder="اكتب رسالتك…"></textarea>' +
      '<div class="bc-f"><button type="button" id="bcF">إرفاق ملف</button><span id="bcFn"></span><button type="button" id="bcFx" hidden>إزالة</button></div><input type="file" id="bcFi" hidden accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx"></div>' +
      '<div class="bc-ft"><button type="button" class="bc-go" disabled>اختر المستلمين</button></div>';
    box.style.position = box.style.position || 'fixed';
    box.appendChild(v);
    v.querySelector('#bcX').onclick = function () { v.remove(); };
    v.querySelector('.bc-q').oninput = function () { B.q = this.value; draw(); };
    var fi = v.querySelector('#bcFi');
    v.querySelector('#bcF').onclick = function () { fi.value = ''; fi.click(); };
    v.querySelector('#bcFx').onclick = function () { B.file = null; draw(); };
    fi.onchange = function () {
      var f = fi.files && fi.files[0]; if (!f) return;
      if (f.size > 8 * 1024 * 1024) { toast('حجم الملف أكبر من 8 ميجابايت.', true); return; }
      var r = new FileReader(); r.onload = function () { var s = String(r.result || ''); B.file = { name: f.name, mime: f.type || '', data: s.slice(s.indexOf(',') + 1) }; draw(); }; r.readAsDataURL(f);
    };
    v.querySelector('.bc-go').onclick = async function () {
      var to = Object.keys(B.sel).filter(function (k) { return B.sel[k]; }), t = v.querySelector('#bcT').value.trim();
      if (!to.length) return;
      if (!t && !B.file) { toast('اكتب الرسالة أولاً.', true); v.querySelector('#bcT').focus(); return; }
      B.busy = true; draw();
      try {
        var r = await call('dmBroadcast', S.token, to, t, B.file || undefined);
        v.remove(); toast('أُرسلت الرسالة إلى ' + r.sent + (r.skipped ? ' — لم تصل ' + r.skipped + ' (حساب موقوف)' : ''));
      } catch (e) { B.busy = false; draw(); toast(e.message || String(e), true); }
    };
    draw();
    call('dmBcTargets', S.token).then(function (r) { B.users = (r && r.users) || []; draw(); }, function (e) { B.users = []; draw(); toast(e.message || String(e), true); });
  }
  function inject() {
    var q = document.querySelector('#chat .dm-q'), box = document.getElementById('chat');
    if (!q || !box || !can() || document.getElementById('bcBtn')) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'bcBtn';
    b.innerHTML = '<span class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M16 9a3 3 0 0 1 0 6"/><path d="M19 6a7 7 0 0 1 0 12"/></svg></span><span style="flex:1"><b>رسالة جماعية</b><small>للجميع أو لمن تحددهم</small></span>';
    b.onclick = function () { open(box); };
    q.parentNode.insertBefore(b, q);
  }
  /* علامة «رسالة جماعية» على الفقاعة */
  function wrapBubble() {
    if (typeof window.msgBubble !== 'function') return false;
    if (window.msgBubble._bc) return true;
    var b0 = window.msgBubble;
    window.msgBubble = function (m) {
      var h = b0.apply(this, arguments);
      try { if (m && m.bc && !m.deleted) h = h.replace(/^(<div class="cm[^"]*"[^>]*>)/, '$1<span class="bc-tg">رسالة جماعية</span>'); } catch (e) {}
      return h;
    };
    window.msgBubble._bc = 1; return true;
  }
  var iv = setInterval(function () { if (wrapBubble()) clearInterval(iv); }, 300);
  new MutationObserver(function () { inject(); }).observe(document.documentElement, { childList: true, subtree: true });
  window.bcUi = { open: function () { var b = document.getElementById('chat'); b && open(b); } };
})();
/* ===== دليل الدخول الموحد: المستخدم يدخل باسمه وكلمة مروره، والنظام يفتح كيانه ===== */
(function () {
  'use strict';
  var GO = 'tamm_dir_go', ERR = 'tamm_dir_err', PICK = 'tamm_dir_pick_';
  function T() { try { var f = document.querySelector('iframe[src="engine.html"]'), w = f && f.contentWindow; return w && w.TAMM && w.TAMM.backend ? w.TAMM : null; } catch (e) { return null; } }
  function be() { var t = T(); return t && t.backend && typeof t.backend.dirGet === 'function' ? t.backend : null; }
  function cur() { var t = T(); return t && t.ent ? t.ent : 'main'; }
  function norm(u) { return String(u || '').replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); }).replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 1776); }).trim().toLowerCase(); }
  function key(u) { return 'u_' + encodeURIComponent(norm(u)); }
  function ss(k, v) { try { if (v === undefined) { var x = sessionStorage.getItem(k); return x ? JSON.parse(x) : null; } if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function nameOf(d, e) { return (d && d['n_' + e]) || (e === 'main' ? 'الشركة الرئيسية' : 'شركة ' + String(e).toUpperCase()); }
  function wait(html) {
    var w = document.getElementById('dirWait');
    if (!w) { w = document.createElement('div'); w.id = 'dirWait'; w.className = 'ent-wait'; document.body.appendChild(w); }
    w.innerHTML = '<span class="spin"></span>' + html;
  }
  /* فتح كيان آخر من شاشة الدخول (بدون استعادة أي جلسة) */
  function open(e) {
    ls('tamm_ent', JSON.stringify(e === 'main' ? '' : e));
    ls('vendor_transfers_token', null);
    setTimeout(function () { location.reload(); }, 250);
  }
  /* تحديث الدليل بمستخدمي هذا الكيان: النشطون يُضافون والموقوفون والمحذوفون يُشالون */
  var syncing = false, lastSig = '';
  function sync(force) {
    var b = be(), t = T(); if (!b || !t || syncing) return;
    var rows = []; try { rows = t.list('t_users') || []; } catch (e) { return; }
    var act = {}; rows.forEach(function (x) { var u = x && x.r ? x.r : x; if (u && u.username && (u.active === 'نعم' || u.active === true)) act[key(u.username)] = 1; });
    var nm = ''; try { nm = S.settings && S.settings.companyName || ''; } catch (e) {}
    var sig = Object.keys(act).sort().join(',') + '|' + nm;
    if (!force && sig === lastSig) return;
    syncing = true;
    var e = cur();
    b.dirGet().then(function (d) {
      var add = [], rem = [];
      Object.keys(act).forEach(function (k) { if ((d[k] || []).indexOf(e) < 0) add.push(k); });
      Object.keys(d).forEach(function (k) { if (k.indexOf('u_') === 0 && !act[k] && (d[k] || []).indexOf(e) >= 0) rem.push(k); });
      var nn = nm && d['n_' + e] !== nm ? nm : '';
      if (!add.length && !rem.length && !nn) return;
      return b.dirPut(add, rem, e, nn);
    }).then(function () { lastSig = sig; }, function () {}).then(function () { syncing = false; });
  }
  /* بعد فشل الدخول: نبحث عن الاسم في الكيانات الأخرى ونجرب فيها بالترتيب */
  function tryNext(p) {
    var b = be();
    if (!p.left.length) {
      ss(GO, null);
      if (p.from !== cur()) { ss(ERR, { m: p.msg || 'اسم الدخول أو كلمة المرور غير صحيحة.', at: Date.now() }); wait('<b>جارٍ الرجوع…</b>'); open(p.from); }
      return false;
    }
    var e = p.left.shift(); p.at = Date.now(); ss(GO, p);
    wait('<b>حسابك في «' + String(p.names[e] || '').replace(/[<>&"]/g, '') + '»</b><small>جارٍ فتح الشركة وتسجيل دخولك…</small>');
    open(e); return true;
  }
  function wrapCall() {
    if (typeof window.call !== 'function') return false;
    if (window.call._dir) return true;
    var c0 = window.call;
    var w = function (fn) {
      var args = arguments, pr = c0.apply(this, args);
      if (fn === 'login' && pr && pr.then) {
        var u = args[1], pw = args[2];
        return pr.then(function (r) {
          var p = ss(GO); ss(GO, null); ss(ERR, null);
          after(u, pw, p);
          return r;
        }, function (err) {
          var m = String(err && err.message || err);
          if (!/غير صحيح|غير موجود|موقوف/.test(m) || !be()) throw err;
          var p = ss(GO), e0 = cur();
          if (p && Date.now() - p.at < 90000 && norm(p.u) === norm(u)) { p.msg = m; if (tryNext(p)) return new Promise(function () {}); throw err; }
          return be().dirGet().then(function (d) {
            var list = (d[key(u)] || []).filter(function (e) { return e !== e0; });
            if (!list.length) throw err;
            var names = {}; list.concat([e0]).forEach(function (e) { names[e] = nameOf(d, e); });
            if (tryNext({ u: u, p: pw, from: e0, left: list, names: names, msg: m, at: Date.now() })) return new Promise(function () {});
            throw err;
          }, function () { throw err; });
        });
      }
      if (/^(saveUser|deleteUser|setUserActive|toggleUser|saveSettings|setupAdmin)$/.test(fn) && pr && pr.then) pr.then(function () { setTimeout(function () { sync(true); }, 1500); }, function () {});
      return pr;
    };
    for (var k in c0) if (k.charAt(0) === '_') w[k] = c0[k];
    w._dir = 1; window.call = w; return true;
  }
  /* المستخدم المشترك: أول مرة يختار الشركة */
  function after(u, pw, p) {
    var e0 = cur(), k = key(u);
    if (p) { ls(PICK + k, e0); return; }
    if (ls(PICK + k)) return;
    var b = be(); if (!b) return;
    b.dirGet().then(function (d) {
      var all = (d[k] || []).slice(); if (all.indexOf(e0) < 0) all.unshift(e0);
      if (all.length < 2) { ls(PICK + k, e0); return; }
      var names = {}; all.forEach(function (e) { names[e] = nameOf(d, e); });
      var html = '<div class="sh-head"><h3>أي شركة تفتح؟</h3><button class="x" data-close type="button" aria-label="إغلاق">×</button></div><div class="sh-body">' +
        '<p style="margin:0 0 12px;color:var(--ink-2)">حسابك موجود في أكثر من شركة. تقدر تتنقل بينها لاحقاً من زر «الشركات» أعلى الشاشة.</p>' +
        all.map(function (e) { return '<button type="button" class="dir-co' + (e === e0 ? ' on' : '') + '" data-de="' + e + '"><span class="ic">' + String(names[e]).charAt(0) + '</span><span class="tx"><b>' + String(names[e]).replace(/[<>&"]/g, '') + '</b><small>' + (e === e0 ? 'مفتوحة الآن' : e === 'main' ? 'الشركة الرئيسية' : 'كيان') + '</small></span><span class="go">‹</span></button>'; }).join('') + '</div>';
      try { openModal(html); } catch (x) { return; }
      [].forEach.call(document.querySelectorAll('#sheet [data-de]'), function (btn) {
        btn.onclick = function () {
          var e = btn.dataset.de; ls(PICK + k, e);
          if (e === e0) { try { closeModal(); } catch (x) {} return; }
          try { closeModal(); } catch (x) {}
          tryNext({ u: u, p: pw, from: e0, left: [e], names: names, msg: 'بيانات دخولك مختلفة في «' + names[e] + '». ادخل هناك باسمك وكلمة مرورك.', at: Date.now() });
        };
      });
    }, function () {});
  }
  /* بعد فتح الكيان: نكمل الدخول تلقائياً، أو نعرض سبب الرجوع */
  function resume() {
    var f = document.getElementById('loginForm'), us = document.getElementById('lgUser'), pw = document.getElementById('lgPass'), au = document.getElementById('auth');
    if (!f || !us || !pw || !au || au.hidden || f.hidden || !window.call || !window.call._dir || !be()) return false;
    var er = ss(ERR);
    if (er) { ss(ERR, null); if (Date.now() - er.at < 90000) { var el = document.getElementById('lgErr'); if (el) { el.textContent = er.m; el.hidden = false; } } }
    var p = ss(GO);
    if (p && Date.now() - p.at < 90000) {
      us.value = String(p.u || '').replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); }).replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 1776); }).trim(); pw.value = p.p;
      var w = document.getElementById('dirWait'); if (w) w.remove();
      if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit', { cancelable: true }));
      setTimeout(function () { try { if (!S.user) pw.value = ''; } catch (e) {} }, 8000);
    } else if (p) ss(GO, null);
    return true;
  }
  var st = document.createElement('style');
  st.textContent = '.dir-co{display:flex;align-items:center;gap:11px;width:100%;padding:12px;border-radius:14px;margin-bottom:9px;border:1px solid var(--line-2,#d5dce8);background:var(--surface,#fff);color:var(--ink);font:inherit;text-align:right;cursor:pointer}' +
    '.dir-co.on{border:2px solid var(--accent,#0b1f4a)}.dir-co .ic{width:40px;height:40px;border-radius:12px;background:#0b1f4a;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;flex:none}' +
    '.dir-co .tx{flex:1}.dir-co b{display:block;font-size:14.5px}.dir-co small{display:block;font-size:12px;color:var(--ink-3,#7b8699);margin-top:2px}.dir-co .go{color:var(--ink-3,#7b8699)}' +
    '#dirWait small{display:block;margin-top:6px;font-size:13px;opacity:.8}';
  document.head.appendChild(st);
  var done = false, iv = setInterval(function () {
    wrapCall();
    if (!done && resume()) done = true;
    try { if (S.user && S.token && be()) sync(false); } catch (e) {}
  }, 700);
  window.tammDir = { sync: sync, key: key };
})();
/* مجلدات جلب الإيصالات لكل كيان على حدة: كل مجلد يتبع الكيان الذي أُضيف منه، والمجلدات السابقة تتبع الشركة الرئيسية */
(function () {
  'use strict';
  var OK = 'tamm_inbox_owner';
  function cur() { var t = null; try { var f = document.querySelector('iframe[src="engine.html"]'); t = f && f.contentWindow && f.contentWindow.TAMM; } catch (e) {} if (t && t.ent) return t.ent; try { return JSON.parse(localStorage.getItem('tamm_ent') || '""') || 'main'; } catch (e) { return 'main'; } }
  function np(p) { return String(p || '').replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase(); }
  function map() { try { return JSON.parse(localStorage.getItem(OK) || '{}') || {}; } catch (e) { return {}; } }
  function setOwner(p, e) { var m = map(); m[np(p)] = e; try { localStorage.setItem(OK, JSON.stringify(m)); } catch (x) {} }
  function owner(p) { return map()[np(p)] || 'main'; }
  function rootOf(path, roots) { var f = np(path), best = ''; roots.forEach(function (r) { var x = np(r); if ((f === x || f.indexOf(x + '\\') === 0) && x.length > best.length) best = x; }); return best; }
  function wrap() {
    var fi = window.flutter_inappwebview; if (!fi || typeof fi.callHandler !== 'function') return false;
    if (fi.callHandler._ent) return true;
    var c0 = fi.callHandler;
    var st = function () { return c0.call(fi, 'inboxStatus').then(function (r) { return (r && r.dirs || []).map(function (d) { return d.path; }); }, function () { return []; }); };
    var w = function (name) {
      var args = arguments;
      if (name === 'inboxStatus') return c0.apply(fi, args).then(function (r) { if (r && Array.isArray(r.dirs)) r.dirs = r.dirs.filter(function (d) { return owner(d.path) === cur(); }); return r; });
      if (name === 'inboxList') return Promise.all([c0.apply(fi, args), st()]).then(function (x) {
        var L = x[0], roots = x[1]; if (!Array.isArray(L)) return L;
        return L.filter(function (f) { var r = rootOf(f.path, roots); return r ? owner(r) === cur() : cur() === 'main'; });
      });
      if (name === 'inboxPick') return st().then(function (before) {
        var b = before.map(np);
        return c0.apply(fi, args).then(function (r) { return st().then(function (after) { after.forEach(function (p) { if (b.indexOf(np(p)) < 0) setOwner(p, cur()); }); return r; }); });
      });
      if (name === 'inboxRemove' && !args[1]) return st().then(function (all) {
        var mine = all.filter(function (p) { return owner(p) === cur(); });
        return mine.reduce(function (pr, p) { return pr.then(function () { return c0.call(fi, 'inboxRemove', p); }); }, Promise.resolve()).then(function () { return { ok: true }; });
      });
      return c0.apply(fi, args);
    };
    w._ent = 1; fi.callHandler = w; return true;
  }
  var n = 0, iv = setInterval(function () { if (wrap() || ++n > 400) clearInterval(iv); }, 150);
  window.tammInboxOwner = { owner: owner, setOwner: setOwner };
})();

/* ===== مطابقة الإيصالات: اسم مستفيد مشوّه من القراءة، والاسم في الملاحظات، وطلب بنفس المبلغ في نفس الفرع + تحديث بطاقة رصيد الفرع ===== */
(function () {
  'use strict';
  /* اسم لاتيني مشوّه ناتج عن قراءة اسم عربي (مثل «I I t I tf r» أو «BtAIAltEtIIt») */
  function junk(s) {
    s = String(s || '').replace(/[?؟]/g, ' ').trim();
    if (!s || /[؀-ۿ]/.test(s) || !/^[A-Za-z\s.\-&']+$/.test(s)) return false;
    var w = s.split(/\s+/).filter(Boolean), sh = w.filter(function (x) { return x.length <= 2; }).length;
    if (w.length >= 2 && sh / w.length >= 0.5) return true;
    if (w.some(function (x) { return x !== x.toUpperCase() && (x.slice(1).match(/[A-Z]/g) || []).length >= 2; })) return true;
    if (!w.some(function (x) { return x.length >= 3 && /[aeiouy]/i.test(x); })) return true;
    return false;
  }
  window.rcJunk = junk;
  function noteTxt(p) { try { return p.notesAr || cleanNotes(p.notes || '') || p.bankNotes || ''; } catch (e) { return ''; } }
  function noteName(p) { try { return notesNm(noteTxt(p)); } catch (e) { return ''; } }
  function noteAcct(p) { var m = String(noteTxt(p)).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).match(/\d{10,24}/); return m ? m[0] : ''; }
  /* تطابق الاسم بين العربية والإنجليزية (نجوم المواسم ↔ nujum almawasim) */
  /* الكلمات العامة في الأسماء الإنجليزية لا تدخل في المقارنة (ولو كانت ملتصقة أو بأخطاء إملائية) */
  var EN_STOP = /(establishments?|estab[a-z]{0,2}shment|est\.?(?=\s)|compan(y|ies)|comfany|co\.?(?=\s|$)|corporation|corp|trading|trad(?=\s|$)|commercial|commer[a-z]*|contracting|contract(?=\s|$)|limited|ltd|llc|group|for(?=\s|$)|and(?=\s|$)|the(?=\s|$))/gi;
  function enCore(s) { s = String(s || ''); return /[\u0600-\u06FF]/.test(s) ? s : s.replace(EN_STOP, ' ').replace(/\s+/g, ' ').trim(); }
  function skHit(a, b) {
    try {
      var x = skel(coreName(enCore(a))), y = skel(coreName(enCore(b)));
      if (x.length >= 5 && y.length >= 5 && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0)) return true;
      /* التاء المربوطة تُكتب h أو t أو تُحذف في الأسماء الإنجليزية */
      x = x.replace(/[ht]/g, ''); y = y.replace(/[ht]/g, '');
      return x.length >= 5 && y.length >= 5 && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0);
    } catch (e) { return false; }
  }
  window.rcSkHit = skHit;
  function amtEq(a, t) { a = Number(a) || 0; return a > 0 && (Math.abs(a - Number(t.amount)) < .01 || Math.abs(a - netOf(t)) < .01); }
  function inBr(t, b) { return !b || t.branch === b || (t.alloc || []).some(function (x) { return x.branch === b; }); }

  function hookMatch() {
    if (typeof window.matchReceipt !== 'function') return false;
    if (window.matchReceipt._rf) return true;
    var m0 = window.matchReceipt;
    window.matchReceipt = function (t) {
      if (!t || t.incoming) return m0.apply(this, arguments);
      if (junk(t.toName)) t.toName = noteName(t) || '';
      var q = t;
      if (!t.toAccount && !t.toIban) { var na = noteAcct(t); if (na) q = Object.assign({}, t, { toAccount: na }); }
      var r = m0.call(this, q);
      try {
        if (!r || !r.cands || t.trId || t.bill || r.toB || r.otherB) return r;
        var br = r.ownB ? r.ownB.name : '', rv = null;
        try { rv = (q.toAccount || q.toIban) ? vendorByAcct(q.toAccount, q.toIban) : null; } catch (e) {}
        var have = {}; r.cands.forEach(function (c) { have[c.t.id] = 1; });
        var add = [];
        (S.data || []).forEach(function (c) {
          if (have[c.id] || c.shareOnly || !isPending(c) || !br || !inBr(c, br) || !amtEq(t.amount, c)) return;
          /* حساب المستفيد في الإيصال لا يطابق حساب الطلب أو يخص مورداً مسجلاً آخر: يُقترح للمراجعة فقط ولا يُعتمد */
          var ra = q.toAccount || q.toIban, ci = normIban(c.iban || ''), diff = false;
          if (ra && ci) diff = !(q.toIban && q.toIban === ci) && !acctEq(acctOf(ci), q.toAccount || acctOf(q.toIban));
          if (rv && rv.key && rv.key !== c.vendorKey) diff = true;
          /* حساب مختلف = مستفيد مختلف: لا يُقترح */
          if (diff) return;
          var nm = t.toName && skHit(c.vendorName, t.toName);
          /* اسم مقروء ولا يطابق = مستفيد آخر: لا يُقترح. المبلغ وحده يُقترح للمراجعة فقط إذا كان الاسم غير مقروء ولا حساب في الإيصال */
          if (!nm && (t.toName || ra)) return;
          add.push({ t: c, s: nm ? 10 : 6, why: nm ? ['الاسم', 'المبلغ', 'الفرع'] : ['المبلغ', 'الفرع', 'الاسم في الإيصال غير مقروء — تأكد'], weak: !nm });
        });
        if (add.length) {
          var strong = add.filter(function (c) { return !c.weak; });
          /* أكثر من طلب بنفس المبلغ ولا اسم يميّزها: تبقى للمراجعة */
          if (!strong.length && add.length > 1) add = [];
          if (strong.length || add.length) r.cands = r.cands.concat(strong.length ? strong : add).sort(function (a, b) { return b.s - a.s; });
        }
      } catch (e) {}
      return r;
    };
    window.matchReceipt._rf = 1;
    return true;
  }
  function hookName() {
    if (typeof window.readName !== 'function') return false;
    if (window.readName._rf) return true;
    var r0 = window.readName;
    window.readName = async function () { var v = await r0.apply(this, arguments); return junk(v) ? '' : v; };
    window.readName._rf = 1;
    return true;
  }
  /* بعد قراءة الأسماء: ما وُضع للمراجعة بالمبلغ فقط يُعاد فحصه، فإن طابق الاسم صار مطابقاً */
  function hookRematch() {
    if (typeof window.rcRematch !== 'function') return false;
    if (window.rcRematch._rf) return true;
    var f0 = window.rcRematch;
    window.rcRematch = function () {
      var out = f0.apply(this, arguments);
      try {
        S.rc.forEach(function (r) {
          if (r.result || r.status !== 'check' || !r.force || !r.parsed || r.incoming) return;
          var m = matchReceipt(r.parsed), c = m.cands[0];
          if (c && c.t.id === r.requestId && c.s >= 8 && !c.weak && amtEq(r.amount, c.t)) { r.force = false; r.why = c.why; r.status = 'ok'; r.include = true; }
        });
      } catch (e) {}
      return out;
    };
    window.rcRematch._rf = 1;
    return true;
  }

  /* بطاقة رصيد الفرع تتحدث مع كل تحديث للبيانات، لا عند فتح الصفحة فقط */
  function hookHero() {
    if (typeof window.refreshRequests !== 'function' || typeof window.heroHtml !== 'function') return false;
    if (window.refreshRequests._rf) return true;
    var f0 = window.refreshRequests;
    window.refreshRequests = function () {
      var out = f0.apply(this, arguments);
      try {
        var sec = document.querySelector('#reqView section.hero');
        if (sec && !sec.contains(document.activeElement)) {
          var h = heroHtml();
          if (h && h !== sec.__h && sec.outerHTML.replace(/\s+/g, '') !== h.replace(/\s+/g, '')) {
            var tmp = document.createElement('div'); tmp.innerHTML = h;
            var n = tmp.firstElementChild;
            if (n) { n.__h = h; sec.replaceWith(n); try { $$('#reqView [data-bal]').forEach(function (b) { b.onclick = function () { balanceForm(b.dataset.bal, renderRequests); }; }); } catch (e) {} }
          } else sec.__h = h;
        }
      } catch (e) {}
      return out;
    };
    window.refreshRequests._rf = 1;
    return true;
  }
  /* الحوالات المسجلة سابقاً باسم مشوّه: يُعرض اسم المستفيد من ملاحظات البنك */
  function hookMoves() {
    if (typeof window.drawMoves !== 'function') return false;
    if (window.drawMoves._rf) return true;
    var d0 = window.drawMoves;
    window.drawMoves = function () {
      try { ((S.mv && S.mv.list) || []).forEach(function (m) { if (m && junk(m.toName)) { var n = ''; try { n = notesNm(m.bankNotes || ''); } catch (e) {} m.toName = n; } }); } catch (e) {}
      return d0.apply(this, arguments);
    };
    window.drawMoves._rf = 1; if (d0._lk) window.drawMoves._lk = 1;
    return true;
  }
  var tries = 0, iv = setInterval(function () {
    var ok = [hookMatch(), hookName(), hookRematch(), hookHero(), hookMoves()].every(Boolean);
    if (ok || ++tries > 120) clearInterval(iv);
  }, 500);
  hookMatch(); hookName(); hookRematch(); hookHero(); hookMoves();
})();

/* ===== الربط التلقائي في شاشة الطلبات وشاشة مطابقة الإيصالات ===== */
(function () {
  'use strict';
  var AL = { mv: [], at: 0, busy: false, need: [], tried: {}, timer: 0 };
  var CHK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function css() {
    if (document.getElementById('alCss')) return;
    var s = document.createElement('style'); s.id = 'alCss';
    s.textContent =
      '#alBar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:11px 14px;margin-bottom:12px;font-size:13.5px}' +
      '#alBar .al-i{width:30px;height:30px;border-radius:50%;background:var(--ok-soft);color:var(--ok);display:flex;align-items:center;justify-content:center;flex:none}' +
      '#alBar .al-t{flex:1;min-width:200px;line-height:1.6}#alBar .al-t small{display:block;color:var(--ink-3);font-size:12px}' +
      '#alBar .al-w{color:var(--warn);font-weight:700}' +
      '#alCards .al-c{background:var(--surface);border:1px solid var(--line);border-radius:14px;margin:12px 0 0;overflow:hidden}' +
      '#alCards h4{margin:0;padding:11px 14px;font-size:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;border-bottom:1px solid var(--line)}' +
      '#alCards h4 small{font-weight:400;color:var(--ink-3);font-size:12px}' +
      '#alCards .al-r{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) 110px auto;gap:10px;align-items:center;padding:9px 14px;border-bottom:1px dashed var(--line);font-size:13px}' +
      '#alCards .al-r:last-child{border-bottom:0}#alCards .al-r .m{color:var(--ink-3);font-size:11.5px;display:block}#alCards .al-r .al-x{color:var(--ink-3);font-size:11.5px;display:block;margin-top:2px}' +
      '#alCards .al-r .num{font-weight:700;text-align:end}#alCards .acts{display:flex;gap:6px;justify-content:flex-end;align-items:center}#alCards .acts .btn{margin:0}' +
      '#alCards .al-tg{display:inline-block;border-radius:999px;padding:1px 9px;font-size:11.5px;background:var(--ok-soft);color:var(--ok)}#alCards .al-tg.w{background:var(--warn-soft);color:var(--warn)}' +
      '#alCards .al-r2{padding:12px 16px;border-bottom:1px dashed var(--line)}#alCards .al-r2:last-child{border-bottom:0}#alCards .al-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap}#alCards .al-top>b{flex:1;min-width:180px;font-size:14px}#alCards .al-amt{font-weight:700;min-width:96px;text-align:end}' +
      '#alCards .al-cmp{display:grid;grid-template-columns:64px 118px minmax(0,1.6fr) 118px minmax(0,1fr);gap:6px 12px;margin-top:10px;padding:10px 12px;background:rgba(120,140,170,.08);border-radius:10px;font-size:12.5px;align-items:center}#alCards .al-cmp .k{font-weight:700;color:var(--ink-2)}#alCards .al-cmp .m{color:var(--ink-3)}#alCards .al-cmp .num{font-weight:700}#alCards .al-cmp .al-df{color:var(--warn)}' +
      '@media(max-width:720px){#alCards .al-cmp{grid-template-columns:56px 1fr 1fr}#alCards .al-cmp .m{grid-column:2/-1}}' +
      '#alCards .lnk{background:none;border:0;color:var(--ink-3);font:inherit;font-size:12px;text-decoration:underline;cursor:pointer;padding:4px}#alCards .lnk.ok{color:var(--bad);font-weight:700;text-decoration:none}' +
      'html[data-theme=dark] .note.info{background:rgba(96,165,250,.12);color:var(--ink)}@media(prefers-color-scheme:dark){html:not([data-theme=light]) .note.info{background:rgba(96,165,250,.12);color:var(--ink)}}' +
      '@media(max-width:720px){#alCards .al-r{grid-template-columns:1fr auto}#alCards .al-r>span:nth-child(2){grid-column:1}#alCards .al-r .num{grid-column:2;grid-row:1}#alCards .acts{grid-column:1/-1}}';
    document.head.appendChild(s);
  }
  function on() { try { return !!(S && S.user && S.token && isOfficer()); } catch (e) { return false; } }
  function day() { try { return todayStr(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function junk(n) { return !!(window.rcJunk && rcJunk(n)); }
  function mvName(m) { var n = ''; try { n = cleanAr(m.toName || '').replace(/\?/g, '').trim(); } catch (e) { n = String(m.toName || ''); } if (n && junk(n)) n = ''; if (!n) { try { n = notesNm(m.bankNotes || ''); } catch (e) {} } return n; }
  function amtEq(m, t) { var a = Number(m.amount) || 0; return a > 0 && (Math.abs(a - Number(t.amount)) < .01 || Math.abs(a - netOf(t)) < .01); }
  function noL(m) { return String(m.noAuto || '').split(/[\s,]+/).filter(String); }
  function bill() { try { return mvBill(); } catch (e) { return 'سداد فواتير'; } }
  function free(m) { return m && !m.requestId && !m.deleted && (m.side || 'out') !== 'in' && !m.toBranch && m.kind !== bill() && m.fromBranch && Number(m.amount) > 0; }
  function cfg() { try { return window.rcMatchCfg ? rcMatchCfg() : { mode: 'amt', tol: 10, tols: {} }; } catch (e) { return { mode: 'amt', tol: 10, tols: {} }; } }
  function tolFor(c, t) { var g = String(t.group || t.vendorGroup || '').trim(); try { if (!g) { var v = (S.vendors || []).find(function (x) { return x.key === t.vendorKey; }); g = v && v.group || ''; } } catch (e) {} var v2 = g && c.tols[g] != null ? Number(c.tols[g]) : NaN; return isFinite(v2) && v2 >= 0 ? v2 : c.tol; }
  function diff(m, t) { var a = Number(m.amount) || 0; return Math.min(Math.abs(a - Number(t.amount)), Math.abs(a - netOf(t))); }
  function dayMs(s) { s = String(s || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + 'T00:00:00+03:00') : NaN; }
  function early(m, t) { var d = dayMs(m.date), c = dayMs(t.createdAt); return !isNaN(d) && !isNaN(c) && d < c - 2 * 864e5; }
  function accHit(m, t) {
    if (!m.toAccount) return false;
    try { if (t.iban && acctEq(acctOf(t.iban), m.toAccount)) return true; } catch (e) {}
    try { var v = vendorByAcct(m.toAccount, ''); return !!(v && v.key && v.key === t.vendorKey); } catch (e) { return false; }
  }
  function nameHit(m, t) {
    var nm = mvName(m), p = '', c = ''; if (!nm) return false;
    try { p = coreName(t.vendorName); c = coreName(nm); } catch (e) {}
    if (p.length >= 4 && c.length >= 4 && (p.indexOf(c) >= 0 || c.indexOf(p) >= 0)) return true;
    return !!(window.rcSkHit && rcSkHit(t.vendorName, nm));
  }
  /* نفس شروط الخادم: الفرع شرط دائماً، والباقي حسب طريقة المطابقة في الإعدادات */
  function idHit(m, t, c) {
    c = c || cfg();
    var ac = accHit(m, t), nm = nameHit(m, t);
    if (c.mode === 'iban') return ac && nm && diff(m, t) < .01;
    if (!ac && !nm) return false;
    return c.mode === 'name' ? diff(m, t) <= tolFor(c, t) + .004 : diff(m, t) < .01;
  }
  function near(m, t, c) { return c.mode === 'name' ? diff(m, t) <= Math.max(tolFor(c, t), .009) + .004 : diff(m, t) < .01; }
  /* لكل حوالة بدون طلب: الطلبات المرشحة في نفس الفرع */
  function scan() {
    var c = cfg(), out = [], T = (S.data || []).filter(function (t) { return !t.shareOnly && isPending(t); });
    AL.mv.filter(free).forEach(function (m) {
      var no = noL(m), cs = T.filter(function (t) { return t.branch === m.fromBranch && near(m, t, c) && !early(m, t) && no.indexOf(t.id) < 0; });
      if (!cs.length) return;
      var st = cs.filter(function (t) { return idHit(m, t, c); });
      /* لا يُقترح طلب بالمبلغ وحده: لازم الاسم أو الحساب يطابق (الفرع شرط دائماً) */
      var who = st.length ? st : cs.filter(function (t) { return accHit(m, t) || nameHit(m, t); });
      if (!who.length) return;
      out.push({ m: m, strong: st, cands: who });
    });
    /* الطلب الواحد لا يُربط تلقائياً بحوالتين */
    var cnt = {}; out.forEach(function (x) { if (x.strong.length === 1) cnt[x.strong[0].id] = (cnt[x.strong[0].id] || 0) + 1; });
    out.forEach(function (x) { x.auto = x.strong.length === 1 && cnt[x.strong[0].id] === 1 ? x.strong[0] : null; });
    return out;
  }
  async function fetchMv() {
    try { AL.mv = (await call('getMovements', S.token, { recent: 30 })) || []; AL.at = Date.now(); } catch (e) {}
  }
  async function run(force) {
    if (!on() || AL.busy) return;
    AL.busy = true;
    try {
      if (force || Date.now() - AL.at > 60000) await fetchMv();
      var list = scan(), linked = 0, lease = true;
      /* جهاز واحد فقط يربط تلقائياً في نفس الوقت */
      if (list.some(function (q) { return q.auto; })) { try { lease = !!(await call('alLease', S.token)).ok; } catch (e) { lease = true; } }
      for (var i = 0; i < list.length; i++) {
        var x = list[i]; if (!x.auto || !lease) continue;
        var key = x.m.id + '>' + x.auto.id; if (AL.tried[key]) continue;
        AL.tried[key] = 1;
        try { await call('autoLinkMovement', S.token, x.m.id, x.auto.id); linked++; } catch (e) {}
      }
      if (linked) { await fetchMv(); try { await loadData(true); } catch (e) {} list = scan(); }
      AL.need = list.filter(function (x) { return !x.auto || AL.tried[x.m.id + '>' + x.auto.id] && !x.m.requestId; });
    } catch (e) {} finally { AL.busy = false; }
    paint();
  }
  function autoToday() {
    var d = day();
    return (S.data || []).filter(function (t) { return t.autoLink && String(t.autoLink).slice(0, 10) === d && !isPending(t); })
      .sort(function (a, b) { return String(b.autoLink).localeCompare(String(a.autoLink)); });
  }
  function rcNeed() { try { return (S.rc || []).filter(function (r) { return r.status === 'check' && !r.result; }).length; } catch (e) { return 0; } }
  function hm(s) { var m = /(\d{1,2}):(\d{2})/.exec(String(s || '')); if (!m) return ''; var h = +m[1]; return (h % 12 || 12) + ':' + m[2] + (h < 12 ? ' ص' : ' م'); }
  function sum(l) { return l.reduce(function (s, t) { return s + (Number(t.paidAmount) || netOf(t)); }, 0); }
  function bar() {
    var v = document.getElementById('reqView'), old = document.getElementById('alBar');
    if (!v || !on()) { if (old) old.remove(); return; }
    var a = autoToday(), n = AL.need.length + rcNeed();
    if (!a.length && !n) { if (old) old.remove(); return; }
    var brs = []; a.forEach(function (t) { if (brs.indexOf(t.branch) < 0) brs.push(t.branch); });
    var html = '<span class="al-i">' + CHK + '</span><span class="al-t">' +
      (a.length ? '<b>رُبط تلقائياً اليوم ' + a.length + ' ' + (a.length === 1 ? 'إيصال' : a.length <= 10 ? 'إيصالات' : 'إيصالاً') + ' بطلباتها وخرجت من القائمة</b><small><span class="num">' + money(sum(a)) + '</span> ر.س · ' + esc(brs.join('، ')) + ' · آخر ربط ' + hm(a[0].autoLink) + '</small>'
        : '<b>لا ربط تلقائي اليوم بعد</b>') + '</span>' +
      (n ? '<span class="al-w">' + n + ' يحتاج تأكيدك</span>' : '') +
      '<button class="btn primary sm" type="button" id="alGo">عرض في الإيصالات</button>';
    if (old && old.__h === html) return;
    var el = old || document.createElement('div'); el.id = 'alBar'; el.innerHTML = html; el.__h = html;
    if (!old) { var st = v.querySelector('#stats'); if (st) st.parentNode.insertBefore(el, st.nextSibling); else v.insertBefore(el, v.firstChild); }
    el.querySelector('#alGo').onclick = function () { go('match'); };
  }
  function row(nm, sub, tag, w, amt, acts, x) {
    return '<div class="al-r"><span><b>' + esc(nm) + '</b><span class="m mono">' + sub + '</span>' + (x ? '<span class="al-x">' + x + '</span>' : '') + '</span><span><span class="al-tg' + (w ? ' w' : '') + '">' + tag + '</span></span><span class="num">' + money(amt) + '</span><span class="acts">' + acts + '</span></div>';
  }
  function why(m, t) {
    var a = [], c = cfg();
    if (accHit(m, t)) a.push('الحساب'); if (nameHit(m, t)) a.push('الاسم');
    a.push(diff(m, t) < .01 ? 'المبلغ' : 'المبلغ ضمن الفرق المسموح'); a.push('الفرع');
    return a.join(' · ');
  }
  function cards() {
    var o = document.getElementById('rcOut'), old = document.getElementById('alCards');
    if (!o || !on() || S.view !== 'match') { if (old) old.remove(); return; }
    var a = autoToday(), need = AL.need;
    var html = '';
    if (need.length) {
      html += '<div class="al-c"><h4><span>تحتاج تأكيدك (' + need.length + ')</span><small>حوالات مسجلة بدون طلب، ولها طلب بنفس المبلغ في نفس الفرع</small></h4>' +
        need.map(function (x) {
          var m = x.m, nm = mvName(m);
          return x.cands.slice(0, 3).map(function (t) {
            var same = idHit(m, t), c0 = cfg();
            var note = same ? (x.strong.length > 1 ? 'أكثر من طلب يطابق هذه الحوالة' : 'أكثر من حوالة تطابق هذا الطلب') : c0.mode === 'iban' && !accHit(m, t) ? 'طريقة المطابقة تشترط الآيبان، وهو غير مطابق' + (nm ? ' · المستفيد: ' + esc(nm) : '') : nm ? 'المستفيد في الإيصال: ' + esc(nm) : 'الاسم في الإيصال غير مقروء';
            return row(t.vendorName, esc(t.id) + ' · ' + esc(t.branch) + ' · ' + esc(m.id), same ? 'تأكد' : 'تأكد من المستفيد', 1, Number(m.amount) || 0,
              '<button class="btn primary sm" type="button" data-alk="' + esc(m.id) + '|' + esc(t.id) + '">ربط</button><button class="btn ghost sm" type="button" data-aln="' + esc(m.id) + '|' + esc(t.id) + '">ليس هو</button>', note);
          }).join('');
        }).join('') + '</div>';
    }
    if (a.length) {
      html += '<div class="al-c"><h4><span>رُبطت تلقائياً اليوم (' + a.length + ')</span><small>الإجمالي <span class="num">' + money(sum(a)) + '</span> ر.س</small></h4>' +
        a.map(function (t) {
          var m = AL.mv.find(function (x) { return x.requestId === t.id; }) || {};
          var rcName = m.id ? (function () { var n = ''; try { n = cleanAr(m.toName || '').replace(/\?/g, '').trim(); } catch (e) { n = String(m.toName || ''); } if (!n || junk(n)) { try { n = notesNm(m.bankNotes || '') || n; } catch (e) {} } return n; })() : '';
          var rAmt = Number(m.amount) || Number(t.paidAmount) || netOf(t), qAmt = netOf(t);
          var tag = m.id ? why(m, t) : 'المطابقة · المبلغ · الفرع';
          return '<div class="al-r2"><div class="al-top"><b>' + esc(t.vendorName) + '</b><span class="al-tg">' + tag + '</span><span class="num al-amt">' + money(rAmt) + '</span>' +
            '<span class="acts"><button class="btn ghost sm" type="button" data-alv="' + esc(t.id) + '">عرض الطلب</button>' +
            (t.hasReceipt || m.id ? '<button class="btn ghost sm" type="button" data-alr="' + esc(t.id) + '">عرض الإيصال</button>' : '') +
            '<button class="lnk" type="button" data-alu="' + esc(t.id) + '">فك الربط</button></span></div>' +
            '<div class="al-cmp"><span class="k">الطلب</span><span class="mono">' + esc(t.id) + '</span><span>' + esc(t.vendorName) + '</span><span class="num">' + money(qAmt) + ' ر.س</span><span class="m">' + (t.createdByName ? 'رفعه ' + esc(t.createdByName) + ' · ' : '') + esc(t.branch) + '</span>' +
            '<span class="k">الإيصال</span><span class="mono">' + esc(String(m.date || t.transferDate || '').slice(5, 10).split('-').reverse().join('-')) + ' · ' + hm(t.autoLink) + '</span><span' + (/[A-Za-z]/.test(rcName) && !/[؀-ۿ]/.test(rcName) ? ' dir="ltr" style="text-align:right"' : '') + '>' + (rcName ? esc(rcName) : '<span class="m">الاسم غير مقروء في الإيصال</span>') + '</span><span class="num' + (Math.abs(rAmt - qAmt) >= .01 ? ' al-df' : '') + '">' + money(rAmt) + ' ر.س</span><span class="m">' + (m.fromBranch ? 'من حساب ' + esc(m.fromBranch) : '') + '</span></div></div>';
        }).join('') + '</div>';
    }
    if (!html) { if (old) old.remove(); return; }
    if (old && old.__h === html) return;
    var el = old || document.createElement('div'); el.id = 'alCards'; el.innerHTML = html; el.__h = html;
    if (!old) o.parentNode.insertBefore(el, o);
    el.querySelectorAll('[data-alk]').forEach(function (b) {
      b.onclick = async function () {
        var p = b.dataset.alk.split('|'); b.disabled = true; b.textContent = 'جارٍ الربط…';
        try { await call('linkMovement', S.token, p[0], p[1], true); toast('رُبطت الحوالة بالطلب ' + p[1] + '.'); await fetchMv(); await loadData(true); }
        catch (e) { toast(e.message, true); b.disabled = false; b.textContent = 'ربط'; }
        run(false);
      };
    });
    el.querySelectorAll('[data-aln]').forEach(function (b) {
      b.onclick = async function () {
        var p = b.dataset.aln.split('|'); b.disabled = true;
        try { await call('mvNotThis', S.token, p[0], p[1]); var m = AL.mv.find(function (x) { return x.id === p[0]; }); if (m) m.noAuto = noL(m).concat([p[1]]).join(','); }
        catch (e) { toast(e.message, true); b.disabled = false; }
        run(false);
      };
    });
    el.querySelectorAll('[data-alv]').forEach(function (b) { b.onclick = function () { try { openDetails(b.dataset.alv); } catch (e) { toast(e.message, true); } }; });
    el.querySelectorAll('[data-alr]').forEach(function (b) {
      b.onclick = function () {
        try { openDetails(b.dataset.alr); } catch (e) { toast(e.message, true); return; }
        var n = 0, iv = setInterval(function () { var f = document.querySelector('#sheet [data-file="receipt"]'); if (f || ++n > 30) { clearInterval(iv); if (f) f.click(); } }, 100);
      };
    });
    el.querySelectorAll('[data-alu]').forEach(function (b) {
      b.onclick = async function () {
        if (!b.dataset.ok) { b.dataset.ok = 1; b.classList.add('ok'); b.textContent = 'تأكيد فك الربط'; return; }
        b.disabled = true; b.textContent = 'جارٍ…';
        try { await call('unlinkReceipt', S.token, b.dataset.alu, 'ربط تلقائي غير صحيح — فُك من شاشة الإيصالات'); toast('فُك الربط، والطلب رجع لقائمة الطلبات.'); await fetchMv(); await loadData(true); }
        catch (e) { toast(e.message, true); b.disabled = false; }
        run(false);
      };
    });
  }
  /* بعد كل تحديث للبيانات: فحص جديد للحوالات، بحد أدنى 20 ثانية بين كل فحص وآخر */
  function soon() {
    clearTimeout(AL.timer);
    var wait = Math.max(1500, 20000 - (Date.now() - AL.at));
    AL.timer = setTimeout(function () { run(true); }, wait);
  }
  function paint() { try { css(); bar(); cards(); } catch (e) {} }
  window.alPaint = paint; window.alRun = run;

  function hookViews() {
    var ok = true;
    if (typeof window.refreshRequests === 'function' && !window.refreshRequests._al) { var r0 = window.refreshRequests; window.refreshRequests = function () { var o = r0.apply(this, arguments); paint(); return o; }; window.refreshRequests._al = 1; } else if (typeof window.refreshRequests !== 'function') ok = false;
    if (typeof window.renderRequests === 'function' && !window.renderRequests._al) { var q0 = window.renderRequests; window.renderRequests = function () { var o = q0.apply(this, arguments); setTimeout(paint, 0); return o; }; window.renderRequests._al = 1; } else if (typeof window.renderRequests !== 'function') ok = false;
    if (typeof window.drawReceipts === 'function' && !window.drawReceipts._al) { var d0 = window.drawReceipts; window.drawReceipts = function () { var o = d0.apply(this, arguments); setTimeout(paint, 0); return o; }; window.drawReceipts._al = 1; } else if (typeof window.drawReceipts !== 'function') ok = false;
    if (typeof window.loadData === 'function' && !window.loadData._al) {
      var l0 = window.loadData;
      window.loadData = function () {
        var p = l0.apply(this, arguments);
        try { Promise.resolve(p).then(function () { soon(); paint(); }); } catch (e) {}
        return p;
      };
      window.loadData._al = 1;
    } else if (typeof window.loadData !== 'function') ok = false;
    if (typeof window.go === 'function' && !window.go._al) { var g0 = window.go; window.go = function (v) { var o = g0.apply(this, arguments); if (v === 'match' || v === 'requests') { setTimeout(paint, 50); soon(); } return o; }; window.go._al = 1; }
    return ok;
  }
  var tries = 0, iv = setInterval(function () { var ok = hookViews(); if (ok || ++tries > 120) clearInterval(iv); }, 500);
  hookViews();
  setInterval(function () { if (on() && !document.hidden) run(true); }, 180000);
})();

/* ===== إلغاء عدة طلبات بضغطة واحدة: تحديد، تحديد الكل، «إلغاء المحدد» بسبب واحد ===== */
(function () {
  'use strict';
  function st() { try { return ST(); } catch (e) { return {}; } }
  function me() { try { return (S.user && S.user.username) || ''; } catch (e) { return ''; } }
  function brsOf() {
    var l = []; try { l = myBrs(); } catch (e) {}
    if (!l || !l.length) l = String((S.user && S.user.branch) || '').split(/[|،,]/);
    return l.map(function (x) { return String(x).trim(); }).filter(String);
  }
  /* نفس من يقدر يلغي الطلب الواحد: صاحب الطلب، أو محاسب فرعه، أو مدير النظام */
  function canCancel(t) {
    var n = st();
    if (!t || t.shareOnly || [n.NEW, n.RET, n.APPR, n.WAIT].indexOf(t.status) < 0) return false;
    try { if (!canCreate()) return false; } catch (e) { return false; }
    var r = ''; try { r = role(); } catch (e) {}
    if (r === 'admin') return true;
    if (t.createdBy && t.createdBy === me()) return true;
    return r === 'branch' && brsOf().indexOf(t.branch) >= 0;
  }
  window.canCancelBulk = canCancel;
  function hookSel() {
    if (typeof window.selectable !== 'function') return false;
    if (window.selectable._bc) return true;
    var s0 = window.selectable;
    window.selectable = function (t) { return s0.apply(this, arguments) || canCancel(t); };
    window.selectable._bc = 1;
    return true;
  }
  function openCancel(list) {
    var tot = list.reduce(function (s, t) { return s + netOf(t); }, 0), n = list.length;
    var word = n === 1 ? 'طلب واحد' : n === 2 ? 'طلبين' : n <= 10 ? n + ' طلبات' : n + ' طلباً';
    openModal('<div class="sh-head"><div><h3>إلغاء ' + word + '</h3><div class="m">الإجمالي <span class="num">' + money(tot) + '</span> ر.س</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="sh-body"><div style="max-height:46vh;overflow:auto">' +
      list.map(function (t) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-bottom:1px dashed var(--line)"><span style="min-width:0"><b>' + esc(t.vendorName) + '</b><span class="mono" style="display:block;font-size:12px;color:var(--ink-3)">' + esc(t.id) + ' · ' + esc(t.branch) + ' · ' + esc(t.status) + '</span></span><b class="num" style="white-space:nowrap">' + money(netOf(t)) + '</b></div>';
      }).join('') + '</div>' +
      '<div style="margin-top:14px"><label class="lbl req" for="bcR">سبب الإلغاء (واحد للكل)</label><textarea class="field" id="bcR" rows="2" maxlength="300" placeholder="مثال: رُفعت بالخطأ"></textarea></div>' +
      '<div class="acts" style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn danger" id="bcGo" type="button">تأكيد إلغاء ' + word + '</button><button class="btn ghost" data-close type="button">تراجع</button></div></div>', true);
    var go = document.getElementById('bcGo'), rs = document.getElementById('bcR');
    setTimeout(function () { try { rs.focus(); } catch (e) {} }, 50);
    go.onclick = async function () {
      var why = String(rs.value || '').trim();
      if (why.length < 3) { toast('اكتب سبب الإلغاء.', true); rs.focus(); return; }
      go.disabled = true; go.textContent = 'جارٍ الإلغاء…';
      try {
        var r = await call('cancelTransfers', S.token, list.map(function (t) { return t.id; }), why);
        closeModal();
        var msg = 'أُلغي ' + r.done + ' من ' + n + '.';
        if (r.fail && r.fail.length) msg += ' لم يُلغَ ' + r.fail.length + ': ' + r.fail.slice(0, 3).map(function (f) { return f.id + ' (' + f.msg + ')'; }).join('، ');
        toast(msg, !!(r.fail && r.fail.length));
        S.sel.clear(); await loadData(true);
      } catch (e) { toast(e.message, true); go.disabled = false; go.textContent = 'تأكيد إلغاء ' + word; }
    };
  }
  function hookBar() {
    if (typeof window.renderSelBar !== 'function') return false;
    if (window.renderSelBar._bc) return true;
    var b0 = window.renderSelBar;
    window.renderSelBar = function () {
      var out = b0.apply(this, arguments);
      try {
        var bar = document.querySelector('#selbar .selbar'); if (!bar) return out;
        var sel = (S.data || []).filter(function (t) { return S.sel.has(t.id); }), n = st();
        var can = sel.filter(canCancel);
        /* زر تأكيد الاستلام يظهر فقط إذا كان في المحدد طلبات محوّلة */
        var cf = document.getElementById('sbConf');
        if (cf && (!sel.some(function (t) { return t.status === n.PAID; }) || (S.settings && S.settings.requireConfirm === false))) cf.remove();
        if (can.length && !document.getElementById('sbCan')) {
          var btn = document.createElement('button');
          btn.type = 'button'; btn.className = 'btn danger sm'; btn.id = 'sbCan';
          btn.textContent = 'إلغاء المحدد (' + can.length + ')';
          btn.onclick = function () { openCancel(can); };
          var pdf = document.getElementById('sbPdf');
          if (pdf) pdf.parentNode.insertBefore(btn, pdf); else bar.appendChild(btn);
        }
      } catch (e) {}
      return out;
    };
    window.renderSelBar._bc = 1;
    return true;
  }
  var tries = 0, iv = setInterval(function () { var ok = hookSel() & hookBar(); if (ok || ++tries > 120) clearInterval(iv); }, 500);
  hookSel(); hookBar();
})();

/* ===== شاشة «انتظار الرصيد» بأيقونة خاصة: الطلبات المنتظرة فيها فقط، مقسّمة حسب الفرع ===== */
(function () {
  'use strict';
  var SYM = '<symbol id="i-hourglass" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12M6 21h12"/><path d="M7 3c0 4 3 5.5 5 7-2 1.5-5 3-5 7v4M17 3c0 4-3 5.5-5 7 2 1.5 5 3 5 7v4"/><path d="M9.5 18.5h5"/></g></symbol>';
  function W() { try { return ST().WAIT || 'بانتظار الرصيد'; } catch (e) { return 'بانتظار الرصيد'; } }
  function isW(t) { return !!t && t.status === W(); }
  function rl() { try { return role(); } catch (e) { return ''; } }
  function off() { try { return isOfficer(); } catch (e) { return false; } }
  function waits() { return (S.data || []).filter(function (t) { return isW(t) && !t.shareOnly; }); }
  function net(t) { try { return netOf(t); } catch (e) { return Number(t.amount) || 0; } }
  function balOf(b) { var x = (S.bal || {})[b]; return x && x.at !== '' && x.amount != null ? Number(x.amount) || 0 : null; }
  function reserved(b) { var n = ST(); return (S.data || []).filter(function (t) { return t.branch === b && !t.shareOnly && [n.APPR, n.NEW, n.PROC].indexOf(t.status) >= 0; }).reduce(function (s, t) { return s + net(t); }, 0); }
  /* تظهر الأيقونة لمسؤول التحويلات ومدير النظام ومدير الحسابات دائماً، ولغيرهم إذا كان له طلبات منتظرة يحق له رؤيتها */
  function show() { if (!S.user) return false; if (off() || S.user.seeWait === true || (S.user.seeWait === undefined && rl() === 'accmgr')) return true; return waits().length > 0; }
  function css() {
    if (document.getElementById('wvCss')) return;
    var s = document.createElement('style'); s.id = 'wvCss';
    s.textContent =
      '#reqView.wv section.hero,#reqView.wv #stats,#reqView.wv .crumb,#reqView.wv #wtBar,#reqView.wv #wtGs{display:none!important}' +
      '#wvHead{margin:22px 0 14px}#wvHead h2{margin:0 0 6px;font-size:24px;display:flex;align-items:center;gap:10px}#wvHead h2 .ic{width:24px;height:24px}' +
      '#wvHead .s{color:var(--ink-3);font-size:14.5px}#wvHead .s b{color:var(--ink)}' +
      '.wv-sum{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:10px 18px;background:var(--surface);border-bottom:1px solid var(--line);font-size:14px}' +
      '.wv-sum .bad{color:var(--bad)}.wv-sum .ok{color:var(--ok)}.wv-sum .sp{flex:1}' +
      '.wv-rk{display:inline-block;min-width:30px;margin-inline-end:6px;font-weight:800;font-size:13.5px;color:var(--ink)}' +
      '#wvEmpty{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:28px;text-align:center;color:var(--ink-3)}' +
      '.tab .wv-n{position:absolute;top:2px;inset-inline-end:-4px;background:var(--bad,#E5484D);color:#fff;border-radius:999px;min-width:20px;height:20px;font-size:11.5px;display:inline-flex;align-items:center;justify-content:center;padding:0 5px;font-weight:700;line-height:1}' +
      '.tab[data-v="wait"]{position:relative}';
    document.head.appendChild(s);
    try { var sp = document.querySelector('svg symbol'); if (sp && !document.getElementById('i-hourglass')) sp.parentNode.insertAdjacentHTML('beforeend', SYM); } catch (e) {}
  }
  function enter() { if (!S.wv) { S._wvSt = S.f ? S.f.st : ''; S.wv = true; } if (S.f) S.f.st = 'wait'; }
  function leave() { if (S.wv) { S.wv = false; if (S.f) S.f.st = S._wvSt && S._wvSt !== 'wait' ? S._wvSt : 'active'; } }
  function fixNav() {
    try {
      css();
      var w = document.querySelector('#tabs .tab[data-v="wait"]'), r = document.querySelector('#tabs .tab[data-v="requests"]');
      if (!w) return;
      if (S.view === 'requests' && S.wv) { if (r) r.classList.remove('on'); w.classList.add('on'); }
      else w.classList.remove('on');
      var n = waits().length, b = w.querySelector('.wv-n');
      if (n) { if (!b) { b = document.createElement('span'); b.className = 'wv-n'; w.appendChild(b); } b.textContent = n > 999 ? '999+' : String(n); }
      else if (b) b.remove();
    } catch (e) {}
  }
  function decorate() {
    var v = document.getElementById('reqView'); if (!v) return;
    css();
    if (!(S.view === 'requests' && S.wv)) {
      v.classList.remove('wv');
      ['wvHead', 'wvEmpty', 'wvFlat'].forEach(function (id) { var e = document.getElementById(id); if (e) e.remove(); });
      return;
    }
    v.classList.add('wv');
    var L = waits(), tot = L.reduce(function (s, t) { return s + net(t); }, 0);
    var hd = document.getElementById('wvHead');
    var h = '<h2>' + ico('hourglass') + 'انتظار الرصيد</h2><div class="s">' + (L.length ? L.length + ' ' + (L.length === 1 ? 'طلب' : L.length <= 10 ? 'طلبات' : 'طلباً') + ' · <b class="num">' + money(tot) + '</b> ر.س — تتحوّل تلقائياً بترتيب الأولوية أول ما يتوفر رصيد الفرع' : 'لا توجد طلبات بانتظار الرصيد') + '</div>';
    if (!hd) { hd = document.createElement('div'); hd.id = 'wvHead'; var bar = v.querySelector('.bar'); if (bar) bar.parentNode.insertBefore(hd, bar); else v.insertBefore(hd, v.firstChild); }
    if (hd.__h !== h) { hd.innerHTML = h; hd.__h = h; }
    /* فوق كل فرع: المتاح وكم ينقصه. القائمة بدون أقسام (فرع واحد) تأخذ قسماً واحداً تحت العنوان */
    var secs = [].slice.call(document.querySelectorAll('#reqView .brsec:not([data-wvflat])'));
    var flat = document.getElementById('wvFlat');
    if (!secs.length && L.length) {
      var brs = L.map(function (t) { return t.branch; }).filter(function (b, i, a) { return a.indexOf(b) === i; });
      if (!flat) { flat = document.createElement('div'); flat.id = 'wvFlat'; flat.style.cssText = 'border:1px solid var(--line);border-radius:14px;overflow:hidden;margin-bottom:12px'; hd.parentNode.insertBefore(flat, hd.nextSibling); }
      var fh = brs.map(function (b) { return '<div class="brsec" data-wvflat="' + esc(b) + '"><div class="brh" style="display:none"><b>' + esc(b) + '</b></div></div>'; }).join('');
      if (flat.__h !== fh) { flat.innerHTML = fh; flat.__h = fh; }
      secs = [].slice.call(flat.querySelectorAll('.brsec'));
    } else if (flat) flat.remove();
    secs.forEach(function (sec) {
      var nm = sec.dataset.wvflat || ((sec.querySelector('.brh b') || {}).textContent || '').trim();
      var br = sec.dataset.wvflat || ((S.settings && S.settings.branches) || []).map(function (b) { return b.name; }).filter(function (b) { return nm.indexOf(b) >= 0; }).sort(function (a, b) { return b.length - a.length; })[0];
      if (!br) return;
      var rows = L.filter(function (t) { return t.branch === br; }), need = rows.reduce(function (s, t) { return s + net(t); }, 0);
      var bal = balOf(br), av = bal == null ? null : Math.round((bal - reserved(br)) * 100) / 100;
      var html = (av == null ? '<span>لم يُسجَّل رصيد لهذا الفرع</span>' : '<span>المتاح للفرع <b class="num">' + money(Math.max(0, av)) + '</b></span><span class="' + (need > Math.max(0, av) ? 'bad' : 'ok') + '">' + (need > Math.max(0, av) ? 'ينقصه <b class="num">' + money(need - Math.max(0, av)) + '</b> ر.س' : 'الرصيد يكفي — يتحوّل تلقائياً') + '</span>') +
        '<span class="sp"></span>' + (off() ? '<button class="btn ghost sm" type="button" data-wvbal="' + esc(br) + '">تعديل الرصيد</button>' : '');
      var sm = sec.querySelector('.wv-sum');
      if (!sm) { sm = document.createElement('div'); sm.className = 'wv-sum'; var brh = sec.querySelector('.brh'); if (brh) brh.parentNode.insertBefore(sm, brh.nextSibling); else sec.insertBefore(sm, sec.firstChild); }
      if (sm.__h !== html) {
        sm.innerHTML = html; sm.__h = html;
        var bt = sm.querySelector('[data-wvbal]');
        if (bt) bt.onclick = function () { try { balanceForm(bt.dataset.wvbal, function () { loadData(true); }); } catch (e) { toast(e.message, true); } };
      }
      /* ترتيب كل طلب في انتظار فرعه، بنفس ترتيب القائمة */
      var i = 0;
      (sec.dataset.wvflat ? document.querySelectorAll('#reqView [data-id]') : sec.querySelectorAll('[data-id]')).forEach(function (r) {
        var t = (S.data || []).find(function (x) { return x.id === r.dataset.id; }); if (!isW(t) || t.branch !== br) return;
        i++;
        var pill = r.querySelector('.s-wait') || r.querySelector('.pill');
        var rk = r.querySelector('.wv-rk');
        if (!rk && pill) { rk = document.createElement('b'); rk.className = 'wv-rk'; pill.parentNode.insertBefore(rk, pill); }
        if (rk) rk.textContent = t.balHold === '1' ? 'مؤجل' : '#' + i;
      });
    });
    var em = document.getElementById('wvEmpty');
    if (!L.length) { if (!em) { em = document.createElement('div'); em.id = 'wvEmpty'; em.textContent = 'كل الطلبات ضمن أرصدة فروعها — لا شيء بانتظار الرصيد.'; hd.parentNode.insertBefore(em, hd.nextSibling); } }
    else if (em) em.remove();
  }
  window.wvDecorate = function () { return decorate(); };
  function hook() {
    if (typeof window.navItems !== 'function' || typeof window.go !== 'function' || typeof window.matchSt !== 'function' || typeof window.renderShell !== 'function' || typeof window.renderRequests !== 'function' || typeof window.refreshRequests !== 'function') return false;
    if (window.navItems._wv) return true;
    try { NAV_IC.wait = 'hourglass'; NAV_SHORT.wait = 'الانتظار'; } catch (e) {}
    var n0 = window.navItems;
    window.navItems = function () {
      var l = n0.apply(this, arguments);
      try {
        if (show() && Array.isArray(l) && !l.some(function (x) { return x[0] === 'wait'; })) {
          var i = l.findIndex(function (x) { return x[0] === 'requests'; });
          l = l.slice(); l.splice(i >= 0 ? i + 1 : 0, 0, ['wait', 'انتظار الرصيد']);
        }
      } catch (e) {}
      return l;
    };
    window.navItems._wv = 1;
    var g0 = window.go;
    window.go = function (v) {
      if (v === 'wait') { enter(); arguments[0] = 'requests'; return g0.apply(this, arguments); }
      leave();
      return g0.apply(this, arguments);
    };
    var m0 = window.matchSt;
    window.matchSt = function (t, e) {
      if (S.wv && S.view === 'requests') return isW(t);
      if (isW(t) && e !== 'wait') return false;
      return m0.apply(this, arguments);
    };
    var s0 = window.renderShell;
    window.renderShell = function () { var o = s0.apply(this, arguments); fixNav(); return o; };
    var r0 = window.renderRequests;
    window.renderRequests = function () { if (S.wv && S.f) S.f.st = 'wait'; var o = r0.apply(this, arguments); try { decorate(); fixNav(); } catch (e) {} setTimeout(function () { try { decorate(); } catch (e) {} }, 60); return o; };
    var f0 = window.refreshRequests;
    window.refreshRequests = function () { var o = f0.apply(this, arguments); try { decorate(); fixNav(); } catch (e) {} setTimeout(function () { try { decorate(); } catch (e) {} }, 60); return o; };
    try { if (S.user) { renderShell(); if (S.view === 'requests') decorate(); } } catch (e) {}
    return true;
  }
  var tries = 0, iv = setInterval(function () { if (hook() || ++tries > 120) clearInterval(iv); }, 400);
  hook();
  /* تحديث الأيقونة وعددها مع كل تحديث للبيانات */
  setInterval(function () {
    try {
      if (!S.user) return;
      var has = !!document.querySelector('#tabs .tab[data-v="wait"]');
      if (has !== show()) renderShell(); else fixNav();
    } catch (e) {}
  }, 4000);
})();
/* ===== حماية الكيانات في الواجهة: كود غير مسجّل لا يُفتح، والشركة تظهر باسمها الحقيقي ===== */
(function () {
  'use strict';
  function T() { try { var f = document.querySelector('iframe[src="engine.html"]'), w = f && f.contentWindow; return w && w.TAMM && w.TAMM.backend ? w.TAMM : null; } catch (e) { return null; } }
  function be() { var t = T(); return t && typeof t.backend.dirGet === 'function' ? t.backend : null; }
  function ent() { try { return JSON.parse(localStorage.getItem('tamm_ent') || '""') || ''; } catch (e) { return ''; } }
  function esc(s) { return String(s || '').replace(/[<>&"]/g, ''); }
  var dirC = null, dirAt = 0;
  function dir(force) {
    var b = be(); if (!b) return Promise.reject(new Error('NB'));
    if (!force && dirC && Date.now() - dirAt < 20000) return Promise.resolve(dirC);
    return Promise.resolve(b.dirGet()).then(function (d) { dirC = d || {}; dirAt = Date.now(); return dirC; });
  }
  /* فتح كيان بالكود: يُتحقق منه أولاً */
  window.entCodeOpen = function (v, btn) {
    v = String(v || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (v.length !== 6) return toast('الكود 6 خانات', true);
    if (btn) btn.disabled = true;
    dir(true).then(function (d) {
      if (btn) btn.disabled = false;
      if (!d['n_' + v]) return toast('الكود غير صحيح — لا توجد شركة بهذا الكود', true);
      try { var l = JSON.parse(localStorage.getItem('tamm_ents') || '[]'); if (!Array.isArray(l)) l = []; var it = l.find(function (x) { return x && x.id === v; }); if (!it) l.push({ id: v, name: d['n_' + v], users: [] }); else it.name = d['n_' + v]; localStorage.setItem('tamm_ents', JSON.stringify(l)); } catch (e) {}
      window.tammEntGo(v);
    }, function () { if (btn) btn.disabled = false; toast('تعذّر التأكد من الكود. تحقق من الإنترنت.', true); });
  };
  /* شاشة الدخول/أول تشغيل لكيان: الاسم الحقيقي، أو منع الكود غير المسجّل */
  var chk = '', DEF = 'اسم الشركة';
  function auth() {
    var e = ent(), su = document.getElementById('setupForm'), au = document.getElementById('auth');
    if (!au || au.hidden) return;
    /* الاسم الافتراضي «اسم الشركة» لا يُعرض كأنه اسم حقيقي في أول تشغيل */
    if (su && !su.hidden) { var c0 = document.getElementById('suCo'), h0 = document.getElementById('authCo'); if (c0 && c0.value.trim() === DEF) c0.value = ''; if (h0 && h0.textContent.trim() === DEF) h0.textContent = ''; }
    if (!e) return;
    var key = e + '|' + (su && !su.hidden ? 's' : 'l');
    if (chk === key) return;
    dir(false).then(function (d) {
      chk = key;
      var nm = d['n_' + e] || '';
      var tag = document.querySelector('#entLg .tag');
      if (nm && tag) tag.textContent = nm;
      if (nm) { try { var l = JSON.parse(localStorage.getItem('tamm_ents') || '[]'); var it = Array.isArray(l) && l.find(function (x) { return x && x.id === e; }); if (it && it.name !== nm) { it.name = nm; localStorage.setItem('tamm_ents', JSON.stringify(l)); } } catch (x) {} }
      if (!su || su.hidden) return;
      var co = document.getElementById('suCo');
      if (nm) { if (co && !co.value) co.value = nm; var h1 = document.getElementById('authCo'); if (h1 && !h1.textContent.trim()) h1.textContent = nm; var bx = document.getElementById('egBad'); bx && bx.remove(); return; }
      su.hidden = true;
      if (!document.getElementById('egBad')) su.insertAdjacentHTML('afterend', '<div id="egBad" class="stack"><div class="note bad" style="text-align:center"><b>الكود ' + esc(e.toUpperCase()) + ' لا يتبع أي شركة مسجّلة</b><br><span style="font-size:13px">تأكد من الكود من مدير النظام، أو ارجع للشركة الرئيسية.</span></div><button class="btn primary" type="button" id="egBack">الرجوع للشركة الرئيسية</button></div>');
      var bk = document.getElementById('egBack'); if (bk) bk.onclick = function () { try { localStorage.setItem('tamm_ent', '""'); localStorage.removeItem('vendor_transfers_token'); } catch (x) {} location.reload(); };
    }, function () {});
  }
  /* مدير النظام في الشركة الرئيسية: تسجيل الكيانات القديمة في الدليل مرة كل تشغيل */
  var regDone = false;
  function reg() {
    if (regDone) return;
    try { if (!S.user || !S.token || S.user.role !== 'admin' || ent()) return; } catch (e) { return; }
    regDone = true;
    call('entRegSync', S.token).catch(function () { regDone = false; });
  }
  setInterval(function () { auth(); reg(); }, 900);
})();
/* ===== الجاري بين الفروع: شاشة لك/عليك، وسم الحوالة والطلب، تنبيه المحاسب، والربط التلقائي لمسؤول التحويلات ===== */
(function () {
  'use strict';
  var X = { data: null, at: 0, busy: false, br: '', open: '', scanAt: 0, shown: null };
  var SYM = '<symbol id="i-xb" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13"/><path d="M14 4.5L17.5 8 14 11.5"/><path d="M20 16H7"/><path d="M10 12.5L6.5 16 10 19.5"/></g></symbol>';
  function e2(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function m2(v) { try { return money(v); } catch (e) { return Number(v || 0).toFixed(2); } }
  function role0() { try { return role(); } catch (e) { return ''; } }
  function officer() { return ['officer', 'admin'].indexOf(role0()) >= 0; }
  function css() {
    if (document.getElementById('xbCss')) return;
    var s = document.createElement('style'); s.id = 'xbCss';
    s.textContent =
      '.xb-p{display:inline-block;border-radius:999px;padding:1px 9px;font-size:11.5px;font-weight:600;background:var(--warn-soft);color:var(--warn)}' +
      '.xb-s{display:inline-block;border-radius:999px;padding:1px 9px;font-size:11.5px;font-weight:600}.xb-s.none{background:var(--bad-soft);color:var(--bad)}.xb-s.part{background:var(--warn-soft);color:var(--warn)}.xb-s.done{background:var(--ok-soft);color:var(--ok)}' +
      '.xb-tg{margin-top:5px;font-size:12px;line-height:1.9;color:var(--ink-2);display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center}.xb-tg b{font-weight:700}' +
      '.mvc-m .xb-tg{margin-top:2px;font-size:11px}' +
      '#xbAlert{display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:var(--info-soft);border:1px solid var(--line);border-radius:14px;padding:11px 14px;margin-bottom:12px;font-size:13.5px}' +
      '#xbAlert .xb-t{flex:1;min-width:200px;line-height:1.7}#xbAlert .xb-t small{display:block;color:var(--ink-3);font-size:12px}#xbAlert .xb-i{width:30px;height:30px;border-radius:50%;background:var(--surface);color:var(--info);display:grid;place-items:center;flex:none}#xbAlert .xb-i .ic{width:16px;height:16px}' +
      '.xb-wrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.35fr);gap:16px;align-items:start}@media(max-width:900px){.xb-wrap{grid-template-columns:1fr}}' +
      '.xb-card{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:6px 16px 14px}' +
      '.xb-card h4{margin:10px 0 6px;font-size:14px;color:var(--ink-2);font-weight:700}' +
      '.xb-row{display:flex;align-items:center;gap:12px;padding:12px 4px;border-bottom:1px solid var(--line);cursor:pointer;border-radius:10px}.xb-row:hover{background:var(--surface-2)}.xb-row.on{background:var(--accent-soft)}' +
      '.xb-row .xb-n{flex:1;min-width:0}.xb-row .xb-n b{display:block;font-size:14.5px}.xb-row .xb-n small{display:block;color:var(--ink-3);font-size:12px;line-height:1.6}' +
      '.xb-row .xb-v{text-align:end;flex:none}.xb-row .xb-v .num{display:block;font-weight:800;font-size:16px;margin-top:3px}' +
      '.xb-k{display:inline-block;border-radius:999px;padding:1px 10px;font-size:11.5px;font-weight:700}.xb-k.in{background:var(--ok-soft);color:var(--ok)}.xb-k.out{background:var(--bad-soft);color:var(--bad)}.xb-k.z{background:var(--info-soft);color:var(--info)}' +
      '.xb-sum{display:flex;justify-content:space-between;align-items:center;gap:10px;border:1.5px solid var(--warn);background:var(--warn-soft);border-radius:12px;padding:12px 14px;margin-top:12px}.xb-sum b{font-size:14px}.xb-sum small{display:block;color:var(--ink-3);font-size:12px}.xb-sum .num{font-size:19px;font-weight:800}' +
      '.xb-tbl{width:100%;border-collapse:separate;border-spacing:0 6px;font-size:13px}.xb-tbl th{font-weight:500;color:var(--ink-3);font-size:12px;text-align:start;padding:2px 8px}.xb-tbl td{background:var(--surface-2);padding:8px;vertical-align:middle}.xb-tbl td:first-child{border-radius:0 10px 10px 0}.xb-tbl td:last-child{border-radius:10px 0 0 10px}.xb-tbl .num{text-align:end;font-weight:700;white-space:nowrap}' +
      '.xb-l{display:flex;justify-content:space-between;gap:10px;padding:9px 2px;border-bottom:1px solid var(--line);font-size:13.5px}.xb-l:last-child{border-bottom:0}.xb-l .num{font-weight:700;white-space:nowrap}.xb-l small{color:var(--ink-3)}' +
      '.xb-dir{margin-top:14px}.xb-dir>b{display:block;font-size:13.5px;margin-bottom:2px}' +
      '.xb-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.xb-empty{padding:30px 10px;text-align:center;color:var(--ink-3)}' +
      '.xb-tbl td:first-child{white-space:nowrap}.xb-tbl .mono{overflow-wrap:normal;word-break:normal}@media(max-width:720px){.xb-tbl .xb-h{display:none}.xb-tbl td{padding:8px 6px}}';
    document.head.appendChild(s);
    try { var sp = document.querySelector('svg symbol'); if (sp && !document.getElementById('i-xb')) sp.parentNode.insertAdjacentHTML('beforeend', SYM); } catch (e) {}
  }
  function fb(n) { n = String(n || ''); return /^فرع\s/.test(n) ? n : 'فرع ' + n; }
  function stTxt(st, left) { return st === 'done' ? 'أُرجع' : st === 'part' ? 'أُرجع جزئياً' + (left == null ? '' : ' — باقي ' + m2(left)) : 'لم يُرجع'; }
  function pairs() { return (X.data && X.data.pairs) || []; }
  function show() { return !!(S.user && pairs().length); }
  async function load(force) {
    if (!S.user || !S.token || X.busy) return;
    if (!force && X.data && Date.now() - X.at < 90000) return;
    X.busy = true;
    try { X.data = await call('xbLedger', S.token); X.at = Date.now(); } catch (e) {} finally { X.busy = false; }
    var sh = show();
    if (X.shown !== null && sh !== X.shown) { try { renderShell(); } catch (e) {} }
    X.shown = sh;
    try { if (S.view === 'xb') draw(); } catch (e) {}
    alertBar();
  }
  window.xbLoad = load;

  /* ---------- الأرقام من منظور فرع ---------- */
  function brList() {
    var d = X.data || {}, s = {};
    if (d.wide) pairs().forEach(function (p) { s[p.debtor] = 1; s[p.creditor] = 1; });
    else (d.mine || []).forEach(function (b) { s[b] = 1; });
    return Object.keys(s);
  }
  function view(B) {
    var o = {};
    pairs().forEach(function (p) {
      var c;
      if (p.creditor === B) { c = o[p.debtor] = o[p.debtor] || { name: p.debtor }; c.pin = p; }
      else if (p.debtor === B) { c = o[p.creditor] = o[p.creditor] || { name: p.creditor }; c.pout = p; }
    });
    var L = Object.keys(o).map(function (k) {
      var c = o[k], a = c.pin ? c.pin.left : 0, b = c.pout ? c.pout.left : 0;
      c.net = Math.round((a - b) * 100) / 100; return c;
    });
    L.sort(function (x, y) { return Math.abs(y.net) - Math.abs(x.net); });
    return L;
  }
  function subTxt(c) {
    var t = [];
    if (c.pin && c.pin.debts.length) t.push(c.pin.debts.length + ' ' + (c.pin.debts.length === 1 ? 'حوالة حُوِّلت' : 'حوالات حُوِّلت') + ' من حسابك لطلبات ' + fb(c.name) + (c.pin.back ? ' · أُرجع ' + m2(c.pin.back) : ''));
    if (c.pout && c.pout.debts.length) t.push(c.pout.debts.length + ' ' + (c.pout.debts.length === 1 ? 'حوالة حُوِّلت' : 'حوالات حُوِّلت') + ' من حساب ' + fb(c.name) + ' لطلباتك' + (c.pout.back ? ' · أرجعت ' + m2(c.pout.back) : ''));
    if (!t.length && (c.pin && c.pin.back || c.pout && c.pout.back)) t.push('تحويلات رصيد محتسبة إرجاعاً');
    return t.join('<br>');
  }
  function kTag(n) { return n > .004 ? '<span class="xb-k in">لك</span>' : n < -.004 ? '<span class="xb-k out">عليك</span>' : '<span class="xb-k z">مُسوّى</span>'; }

  /* ---------- الشاشة ---------- */
  function draw() {
    css();
    var v = document.getElementById('view'); if (!v) return;
    var bl = brList();
    if (!X.br || bl.indexOf(X.br) < 0) X.br = bl[0] || '';
    var L = X.br ? view(X.br) : [];
    if (X.open && !L.some(function (c) { return c.name === X.open; })) X.open = '';
    if (!X.open && L.length) X.open = L[0].name;
    var tin = 0, tout = 0; L.forEach(function (c) { if (c.net > 0) tin += c.net; else tout -= c.net; });
    var net = Math.round((tin - tout) * 100) / 100;
    var pick = bl.length > 1 ? '<select class="field" id="xbBr" style="width:auto;min-width:160px" aria-label="الفرع">' + bl.map(function (b) { return '<option' + (b === X.br ? ' selected' : '') + '>' + e2(b) + '</option>'; }).join('') + '</select>' : '';
    var html = '<div class="head-row"><div><h2 class="sec-t">الجاري بين الفروع' + (X.br ? ' — ' + e2(fb(X.br)) : '') + '</h2><p class="sec-s" style="margin:0">حوالات حُوِّلت من حساب فرع لطلبات فرع آخر، وما أُرجع منها بتحويل رصيد بين الفرعين.</p></div><div class="acts">' + pick + '</div></div>';
    if (!L.length) { v.innerHTML = html + '<div class="xb-card"><div class="xb-empty">لا توجد حوالات بين هذا الفرع والفروع الأخرى.</div></div>'; bind(); return; }
    html += '<div class="xb-wrap"><div class="xb-card">' + L.map(function (c) {
      return '<div class="xb-row' + (c.name === X.open ? ' on' : '') + '" data-xbo="' + e2(c.name) + '" role="button" tabindex="0"><span class="xb-n"><b>' + e2(fb(c.name)) + '</b><small>' + subTxt(c) + '</small></span><span class="xb-v">' + kTag(c.net) + '<span class="num">' + m2(Math.abs(c.net)) + '</span></span></div>';
    }).join('') +
      '<div class="xb-sum"><div><b>الصافي</b><small>لك ' + m2(tin) + ' · عليك ' + m2(tout) + '</small></div><span class="num">' + m2(Math.abs(net)) + (net > .004 ? ' لك' : net < -.004 ? ' عليك' : '') + '</span></div></div>' +
      '<div class="xb-card" id="xbDet">' + detail(L.find(function (c) { return c.name === X.open; })) + '</div></div>';
    v.innerHTML = html; bind();
  }
  function rows(c) {
    var r = [];
    if (c.pin) c.pin.debts.forEach(function (d) { r.push({ d: d, up: c.name, from: X.br }); });
    if (c.pout) c.pout.debts.forEach(function (d) { r.push({ d: d, up: X.br, from: c.name }); });
    r.sort(function (a, b) { return String(b.d.date).localeCompare(String(a.d.date)); });
    return r;
  }
  function ridCell(id) { var has = false; try { has = tIdSet().has(id); } catch (e) {} return has ? '<button class="btn ghost sm" data-open="' + e2(id) + '" type="button">' + e2(id) + '</button>' : '<b class="mono">' + e2(id) + '</b>'; }
  function dirBlock(p, title, left) {
    if (!p) return '';
    var s = '<div class="xb-dir"><b>' + title + '</b>' +
      '<div class="xb-l"><span>الإجمالي</span><span class="num">' + m2(p.total) + '</span></div>' +
      p.sets.map(function (x) {
        return '<div class="xb-l"><span>أُرجع <small>(تحويل رصيد ' + e2(x.date) + (x.notes ? ' — ' + e2(x.notes) : '') + ')</small>' +
          (officer() ? ' <button class="btn ghost sm" data-xbun="' + e2(x.id) + '" type="button" style="margin-inline-start:6px">إلغاء الاحتساب</button>' : '') + '</span><span class="num">− ' + m2(x.amount) + '</span></div>';
      }).join('') +
      '<div class="xb-l"><b>' + (p.left < -.004 ? 'أُرجع زيادة' : left) + '</b><b class="num">' + m2(Math.abs(p.left)) + '</b></div></div>';
    return s;
  }
  function detail(c) {
    if (!c) return '';
    var R = rows(c);
    return '<h4>تفاصيل الجاري مع ' + e2(fb(c.name)) + '</h4>' +
      (R.length ? '<table class="xb-tbl"><thead><tr><th>الطلب</th><th>المورد</th><th class="xb-h">رُفع من</th><th class="xb-h">حُوِّل من</th><th class="num">المبلغ</th><th>الإرجاع</th></tr></thead><tbody>' +
        R.map(function (x) {
          return '<tr><td>' + ridCell(x.d.rid) + '<div class="off" style="font-size:11px">' + e2(x.d.date) + '</div></td><td>' + e2(x.d.vendor) + '<div class="off" style="font-size:11px">رفعه ' + e2(x.d.byName || '') + '</div></td><td class="xb-h">' + e2(x.up) + '</td><td class="xb-h">' + e2(x.from) + '</td><td class="num">' + m2(x.d.amount) + '</td><td><span class="xb-s ' + x.d.st + '">' + stTxt(x.d.st, x.d.left) + '</span></td></tr>';
        }).join('') + '</tbody></table>' : '') +
      dirBlock(c.pin, 'مستحق لك على ' + e2(fb(c.name)), 'المتبقي لك') +
      dirBlock(c.pout, 'مستحق عليك ل' + e2(fb(c.name)), 'المتبقي عليك') +
      '<div class="xb-acts"><button class="btn ghost" id="xbPdf" type="button">تصدير PDF</button>' + (officer() ? '<button class="btn ghost" id="xbAdd" type="button">احتساب تحويل رصيد كإرجاع</button>' : '') + '</div>';
  }
  function bind() {
    var v = document.getElementById('view'); if (!v) return;
    var sel = document.getElementById('xbBr'); if (sel) sel.onchange = function () { X.br = sel.value; X.open = ''; draw(); };
    v.querySelectorAll('[data-xbo]').forEach(function (r) {
      var f = function () { X.open = r.dataset.xbo; draw(); };
      r.onclick = f; r.onkeydown = function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); f(); } };
    });
    v.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function (ev) { ev.stopPropagation(); openDetails(b.dataset.open); }; });
    v.querySelectorAll('[data-xbun]').forEach(function (b) {
      b.onclick = async function () {
        b.disabled = true;
        try { await call('xbSettleMark', S.token, b.dataset.xbun, false); await load(true); toast('أُلغي احتساب التحويل كإرجاع.'); } catch (e) { b.disabled = false; toast(e.message, true); }
      };
    });
    var pdf = document.getElementById('xbPdf'); if (pdf) pdf.onclick = function () { exportPdf(pdf); };
    var ad = document.getElementById('xbAdd'); if (ad) ad.onclick = addModal;
  }
  async function exportPdf(btn) {
    var c = view(X.br).find(function (x) { return x.name === X.open; }); if (!c || typeof window.tablePdf !== 'function') return;
    btn.disabled = true;
    try {
      var R = rows(c).map(function (x) { return [x.d.rid, x.d.vendor, x.up, x.from, x.d.date, x.d.amount, stTxt(x.d.st, x.d.left)]; });
      (c.pin ? c.pin.sets : []).concat(c.pout ? c.pout.sets : []).forEach(function (s) { R.push(['تحويل رصيد', s.notes || 'مقابل تحويلات بالخطأ', '', '', s.date, -s.amount, 'إرجاع']); });
      var sub = 'لك ' + m2(c.pin ? Math.max(0, c.pin.left) : 0) + ' · عليك ' + m2(c.pout ? Math.max(0, c.pout.left) : 0) + ' · بتاريخ ' + todayStr();
      await window.tablePdf('الجاري بين ' + X.br + ' و' + c.name, sub, ['الطلب', 'المورد', 'رُفع من', 'حُوِّل من', 'التاريخ', 'المبلغ', 'الإرجاع'], R,
        'الجاري_' + X.br + '_' + c.name + '_' + todayStr(), { w: [1.1, 2.2, 1, 1, 1, 1.1, 1.6], total: ['الصافي', '', '', '', '', Math.abs(c.net), c.net > .004 ? 'لك' : c.net < -.004 ? 'عليك' : 'مُسوّى'] });
    } catch (e) { toast((e && e.message) || 'تعذّر تصدير الملف.', true); }
    btn.disabled = false;
  }
  async function addModal() {
    var L = [];
    try { L = await call('xbCandidates', S.token, X.br, X.open); } catch (e) { return toast(e.message, true); }
    openModal('<div class="sh-head"><div><h3>احتساب تحويل رصيد كإرجاع</h3><div class="m">تحويلات الرصيد بين ' + e2(X.br) + ' و' + e2(X.open) + ' غير المحتسبة</div></div><button class="x" data-close type="button" aria-label="إغلاق">✕</button></div><div class="sh-body">' +
      (L.length ? L.map(function (m) {
        return '<div class="xb-l"><span><b>' + e2(m.from) + ' ← ' + e2(m.to) + '</b> <small>' + e2(m.date) + (m.notes ? ' — ' + e2(m.notes) : '') + '</small></span><span style="display:flex;gap:8px;align-items:center"><span class="num">' + m2(m.amount) + '</span><button class="btn primary sm" data-xbmk="' + e2(m.id) + '" type="button">احتساب</button></span></div>';
      }).join('') : '<div class="xb-empty">لا توجد تحويلات رصيد بين الفرعين غير محتسبة.</div>') + '</div>', true);
    document.querySelectorAll('[data-xbmk]').forEach(function (b) {
      b.onclick = async function () {
        b.disabled = true;
        try { await call('xbSettleMark', S.token, b.dataset.xbmk, true); closeModal(); await load(true); toast('احتُسب التحويل إرجاعاً.'); } catch (e) { b.disabled = false; toast(e.message, true); }
      };
    });
  }

  /* ---------- الوسم على الحوالات والطلبات وتفاصيل الطلب ---------- */
  function mvTag(x, short) {
    return '<div class="xb-tg"><span class="xb-p">لفرع آخر</span><span>لطلب ' + e2(fb(x.br)) + (short ? '' : ' <b>' + e2(x.rid) + '</b>') + (x.by ? ' — رفعه ' + e2(x.by) : '') + '</span><span class="xb-s ' + x.st + '">' + stTxt(x.st, x.left) + '</span></div>';
  }
  function decorate() {
    var box = document.getElementById('mList');
    if (box && S.mv && S.mv.list) {
      var by = {}; S.mv.list.forEach(function (m) { if (m && m.xb) by[m.id] = m; });
      if (Object.keys(by).length) {
        var ths = Array.from(box.querySelectorAll('thead th')).map(function (h) { return h.textContent.trim(); }), ri = ths.indexOf('الطلب');
        box.querySelectorAll('tbody tr').forEach(function (tr) {
          var idc = tr.querySelector('td.mono'), m = idc && by[idc.textContent.trim()]; if (!m) return;
          var td = ri >= 0 ? tr.children[ri] : null;
          if (td && !td.querySelector('.xb-tg')) td.insertAdjacentHTML('beforeend', mvTag(m.xb, true));
          var mm = tr.querySelector('td.mvc-h .mvc-m'); if (mm && !mm.querySelector('.xb-tg')) mm.insertAdjacentHTML('beforeend', mvTag(m.xb));
        });
      }
    }
    var rv = document.getElementById('reqView');
    if (rv && S.data) {
      var tm = {}; S.data.forEach(function (t) { if (t && t.xb) tm[t.id] = t; });
      if (Object.keys(tm).length) rv.querySelectorAll('.row[data-id]').forEach(function (r) {
        var t = tm[r.dataset.id]; if (!t) return;
        var c3 = r.querySelector('.c3'); if (!c3 || c3.querySelector('.xb-p')) return;
        c3.insertAdjacentHTML('beforeend', '<span class="xb-p">من حساب ' + e2(fb(t.xb.from)) + '</span><span class="xb-s ' + t.xb.st + '">' + stTxt(t.xb.st) + '</span>');
      });
    }
    var sh = document.getElementById('sheet');
    if (sh && sh.__xbId && !sh.querySelector('#xbNote')) {
      var t = (S.data || []).find(function (q) { return q.id === sh.__xbId; });
      var body = sh.querySelector('.sh-body') || sh;
      if (t && t.xb && body) body.insertAdjacentHTML('afterbegin', '<div class="note warn" id="xbNote" style="margin-bottom:10px">حُوِّل هذا الطلب من حساب <b>' + e2(fb(t.xb.from)) + '</b> بدلاً من حساب ' + e2(fb(t.branch)) + '، والمبلغ مستحق ل' + e2(fb(t.xb.from)) + '. حالة الإرجاع: <span class="xb-s ' + t.xb.st + '">' + stTxt(t.xb.st, t.xb.left) + '</span></div>');
    }
    alertBar();
  }

  /* ---------- تنبيه المحاسب: وصل إيصال من حسابه لطلب فرع آخر ---------- */
  function seenKey() { return 'tamm_xb_seen_' + ((S.user && S.user.username) || ''); }
  function seen() { try { return JSON.parse(localStorage.getItem(seenKey()) || '[]') || []; } catch (e) { return []; } }
  function unseen() {
    var d = X.data; if (!d || d.wide) return [];
    var mine = d.mine || [], s = seen(), out = [];
    pairs().forEach(function (p) { if (mine.indexOf(p.creditor) >= 0) p.debts.forEach(function (x) { if (s.indexOf(x.mid) < 0) out.push({ x: x, p: p }); }); });
    return out;
  }
  function markSeen() {
    var s = seen(); unseen().forEach(function (u) { s.push(u.x.mid); });
    try { localStorage.setItem(seenKey(), JSON.stringify(s.slice(-500))); } catch (e) {}
  }
  function alertBar() {
    var old = document.getElementById('xbAlert');
    var host = ['requests', 'home', 'moves'].indexOf(S.view) >= 0 ? document.getElementById('view') : null;
    var U = host ? unseen() : [];
    if (!U.length) { if (old) old.remove(); return; }
    var brs = []; U.forEach(function (u) { if (brs.indexOf(u.p.debtor) < 0) brs.push(u.p.debtor); });
    var sum = U.reduce(function (s, u) { return s + u.x.amount; }, 0);
    var html = '<span class="xb-i"><svg class="ic"><use href="#i-xb"/></svg></span><span class="xb-t"><b>وصل ' + (U.length === 1 ? 'إيصال' : U.length + ' إيصالات') + ' من حسابك لطلب' + (U.length === 1 ? '' : 'ات') + ' ' + e2(brs.map(fb).join('، ')) + ' وليس لطلباتك</b><small>' +
      e2(U.slice(0, 3).map(function (u) { return u.x.vendor + ' — ' + u.x.rid; }).join(' · ')) + (U.length > 3 ? ' …' : '') + ' · الإجمالي ' + m2(sum) + '</small></span>' +
      '<button class="btn primary sm" type="button" id="xbAlGo">الجاري بين الفروع</button><button class="btn ghost sm" type="button" id="xbAlX">تم</button>';
    if (old && old.__h === html) return;
    var el = old || document.createElement('div'); el.id = 'xbAlert'; el.innerHTML = html; el.__h = html;
    if (!old) { var rv = document.getElementById('reqView'), anchor = rv || host; anchor.insertBefore(el, anchor.firstChild); }
    el.querySelector('#xbAlGo').onclick = function () { markSeen(); X.open = U[0].p.debtor; X.br = U[0].p.creditor; go('xb'); };
    el.querySelector('#xbAlX').onclick = function () { markSeen(); el.remove(); };
  }

  /* ---------- مسؤول التحويلات: ربط حوالات طلبات الفروع الأخرى تلقائياً ---------- */
  async function scan() {
    if (!officer() || !S.token || Date.now() - X.scanAt < 60000) return;
    X.scanAt = Date.now();
    try {
      try { if (!(await call('alLease', S.token)).ok) return; } catch (e) {}
      var r = await call('xbScan', S.token);
      if (r && r.linked) { try { await loadData(true); } catch (e) {} await load(true); }
    } catch (e) {}
  }
  window.xbScan = scan;

  /* ---------- الربط بالواجهة ---------- */
  function wrap() {
    if (typeof window.navItems !== 'function' || typeof window.render !== 'function' || typeof window.openDetails !== 'function' || typeof window.go !== 'function') return false;
    if (window.navItems._xb) return true;
    css();
    try { NAV_IC.xb = 'xb'; NAV_SHORT.xb = 'الجاري'; } catch (e) {}
    var n0 = window.navItems, r0 = window.render, d0 = window.openDetails;
    var n1 = function () {
      var l = n0.apply(this, arguments);
      try {
        if (show() && Array.isArray(l) && !l.some(function (x) { return x[0] === 'xb'; })) {
          var i = -1; ['bills', 'moves', 'requests'].some(function (k) { i = l.findIndex(function (x) { return x[0] === k; }); return i >= 0; });
          l = l.slice(); l.splice(i + 1, 0, ['xb', 'الجاري بين الفروع']);
        }
      } catch (e) {}
      return l;
    };
    for (var k in n0) if (k.charAt(0) === '_') n1[k] = n0[k];
    n1._xb = 1; window.navItems = n1;
    window.render = function () { if (S.view === 'xb') { if (!show()) { S.view = 'requests'; return r0.apply(this, arguments); } load(false); return draw(); } return r0.apply(this, arguments); };
    window.openDetails = function (id) {
      var r = d0.apply(this, arguments);
      var n = 0, iv = setInterval(function () { var sh = document.getElementById('sheet'); if (sh) { sh.__xbId = id; decorate(); } if (++n > 15 || sh && sh.querySelector('#xbNote')) clearInterval(iv); }, 100);
      return r;
    };
    if (typeof window.alRun === 'function' && !window.alRun._xb) {
      var a0 = window.alRun;
      window.alRun = function () { var p = a0.apply(this, arguments); Promise.resolve(p).then(function () { scan(); }); return p; };
      window.alRun._xb = 1;
    }
    try { if (S.user) renderShell(); } catch (e) {}
    return true;
  }
  var iv = setInterval(function () { if (wrap()) clearInterval(iv); }, 300);
  function watch() {
    var v = document.getElementById('view'); if (!v) return setTimeout(watch, 500);
    var tm = 0; new MutationObserver(function () { clearTimeout(tm); tm = setTimeout(decorate, 140); }).observe(document.body, { childList: true, subtree: true });
  }
  watch();
  var wasUser = '';
  setInterval(function () {
    var u = S && S.user ? S.user.username + '|' + (S.ent || '') : '';
    if (u !== wasUser) { wasUser = u; X.data = null; X.at = 0; X.shown = null; X.br = ''; X.open = ''; if (u) load(true); return; }
    if (u && !document.hidden) { load(false); scan(); }
  }, 5000);
})();
/* ===== حذف إيصال من المطابقة والحوالات، الجداول بدون شريط سحب، وعين كلمة المرور ===== */
(function () {
  'use strict';
  var TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/></svg>';
  var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  function e2(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function officer() { try { return ['officer', 'admin'].indexOf(role()) >= 0; } catch (e) { return false; } }
  function css() {
    if (document.getElementById('rdCss')) return;
    var s = document.createElement('style'); s.id = 'rdCss';
    s.textContent =
      /* الجداول تتقلّص لتناسب الشاشة بدل شريط السحب (على الكمبيوتر) */
      '@media(min-width:721px){.tbl-wrap .tbl th[style*="min-width"]{min-width:0!important}.tbl-wrap .tbl td,.tbl-wrap .tbl th{padding-inline:7px}' +
      '.tbl-wrap .tbl td .tag{white-space:normal;max-width:160px;display:inline-block;line-height:1.55;text-align:center}' +
      '.tbl-wrap .tbl .mono{word-break:break-all;overflow-wrap:anywhere}.tbl-wrap .tbl td.wrap{overflow-wrap:anywhere}' +
      '.tbl-wrap .tbl td select.field{width:100%;min-width:0;max-width:240px}' +
      '#rcOut td.wrap .off{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
      '#mList td select.field{max-width:150px}#mList td{overflow-wrap:anywhere}}' +
      '[data-theme=dark] .note.warn{background:rgba(245,158,11,.14);color:var(--ink)}' +
      '.rd-del{border:1px solid var(--line);background:transparent;color:var(--bad);border-radius:9px;width:32px;height:32px;display:inline-grid;place-items:center;cursor:pointer;vertical-align:middle;padding:0}' +
      '.rd-del:hover,.rd-del.sure{background:var(--bad-soft)}.rd-del.sure{border-color:var(--bad)}.rd-del svg{width:16px;height:16px}.rd-del:disabled{opacity:.5;cursor:default}' +
      /* عين كلمة المرور */
      'input[type=password]::-ms-reveal,input[type=password]::-ms-clear{display:none}' +
      '.pw-box{position:relative;display:block}.pw-box>input{padding-left:44px!important}' +
      '.pw-eye{position:absolute;left:6px;right:auto;top:50%;transform:translateY(-50%);width:34px;height:34px;border:0;background:transparent;color:var(--ink-3);border-radius:8px;display:grid;place-items:center;cursor:pointer;padding:0}' +
      '.pw-eye:hover{color:var(--ink);background:var(--surface-2)}.pw-eye svg{width:19px;height:19px}';
    document.head.appendChild(s);
  }

  /* ---------- عين كلمة المرور: تُظهر الرمز وتخفيه ---------- */
  function eyes() {
    document.querySelectorAll('input[type=password]:not([data-pw]), input[data-pw="1"]').forEach(function (inp) {
      if (inp.dataset.pw === '1' && inp.parentNode && inp.parentNode.classList.contains('pw-box')) return;
      inp.dataset.pw = '1';
      var box = document.createElement('span'); box.className = 'pw-box';
      inp.parentNode.insertBefore(box, inp); box.appendChild(inp);
      var b = document.createElement('button'); b.type = 'button'; b.className = 'pw-eye'; b.tabIndex = -1;
      b.setAttribute('aria-label', 'إظهار كلمة المرور'); b.innerHTML = EYE;
      b.onmousedown = function (ev) { ev.preventDefault(); };
      b.onclick = function () {
        var show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        b.innerHTML = show ? EYE_X : EYE; b.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
        try { inp.focus(); var n = inp.value.length; inp.setSelectionRange(n, n); } catch (e) {}
      };
      box.appendChild(b);
    });
  }

  /* ---------- المطابقة: حذف إيصال من القائمة ---------- */
  var IGN_K = 'tamm_rc_ignored';
  function ignored() { try { return JSON.parse(localStorage.getItem(IGN_K) || '[]') || []; } catch (e) { return []; } }
  window.rcIgnored = function (h) { return !!h && ignored().indexOf(h) >= 0; };
  function ignore(h) { if (!h) return; var l = ignored(); if (l.indexOf(h) < 0) l.push(h); try { localStorage.setItem(IGN_K, JSON.stringify(l.slice(-3000))); } catch (e) {} }
  function rcCol() {
    var out = document.getElementById('rcOut'); if (!out || !officer() || !S.rc || !S.rc.length) return;
    var tr = out.querySelector('thead tr'); if (!tr || tr.querySelector('.rd-h')) return;
    tr.insertAdjacentHTML('beforeend', '<th class="rd-h" aria-label="حذف"></th>');
    out.querySelectorAll('tbody tr').forEach(function (row) {
      var ck = row.querySelector('[data-inc]'), i = ck ? Number(ck.dataset.inc) : -1, r = S.rc[i];
      var td = document.createElement('td');
      if (r && r.result !== 'done') td.innerHTML = '<button class="rd-del" type="button" data-rcdel="' + i + '" title="حذف من القائمة" aria-label="حذف من القائمة">' + TRASH + '</button>';
      row.appendChild(td);
    });
    out.querySelectorAll('[data-rcdel]').forEach(function (b) {
      b.onclick = function () {
        if (!b.classList.contains('sure')) {
          b.classList.add('sure'); b.title = 'اضغط مرة ثانية للحذف';
          setTimeout(function () { b.classList.remove('sure'); b.title = 'حذف من القائمة'; }, 3000);
          return;
        }
        var i = Number(b.dataset.rcdel), r = S.rc[i]; if (!r) return;
        ignore(r.hash);
        try { if (window.ibDone && r.hash) window.ibDone(r.hash); } catch (e) {}
        S.rc.splice(i, 1);
        try { drawReceipts(); } catch (e) {}
        try { rcSum(); } catch (e) {}
        toast('حُذف الإيصال من القائمة.');
      };
    });
  }

  /* ---------- الحوالات: حذف إيصال مسجّل ---------- */
  function mvCol() {
    var box = document.getElementById('mList'); if (!box || !officer() || !S.mv || !S.mv.list) return;
    var by = {}; S.mv.list.forEach(function (m) { by[m.id] = m; });
    box.querySelectorAll('tbody tr').forEach(function (tr) {
      if (tr.querySelector('.rd-del')) return;
      var idc = tr.querySelector('td.mono'), m = idc && by[idc.textContent.trim()]; if (!m) return;
      var rb = Array.from(tr.querySelectorAll('button')).find(function (x) { return x.textContent.trim() === 'الإيصال'; });
      var host = rb ? rb.parentNode : tr.lastElementChild; if (!host) return;
      var b = document.createElement('button'); b.className = 'rd-del'; b.type = 'button'; b.title = 'حذف الإيصال'; b.setAttribute('aria-label', 'حذف الإيصال'); b.innerHTML = TRASH;
      b.onclick = function (ev) { ev.stopPropagation(); delModal(m); };
      if (rb) rb.insertAdjacentElement('afterend', b); else host.appendChild(b);
      if (rb) rb.insertAdjacentText('afterend', ' ');
    });
  }
  function money0(v) { try { return money(v); } catch (e) { return String(v); } }
  function delModal(m) {
    var who = m.toName || m.toBranch || '';
    openModal('<div class="sh-head"><div><h3>حذف الإيصال ' + e2(m.id) + '</h3><div class="m">' + e2([m.fromBranch, who, money0(m.amount) + ' ر.س', m.date].filter(Boolean).join(' · ')) + '</div></div><button class="x" data-close type="button" aria-label="إغلاق">✕</button></div>' +
      '<div class="sh-body"><div class="note warn">يُحذف الإيصال وملفه من الحوالات نهائياً ويُسجَّل في سجل العمليات.' + (m.requestId ? ' وهو مربوط بالطلب <b class="mono">' + e2(m.requestId) + '</b>، فيُفك الربط أولاً ويرجع الطلب «بانتظار التحويل».' : '') + '</div>' +
      '<label class="lbl req" for="rdWhy" style="margin-top:12px;display:block">سبب الحذف</label><input class="field" id="rdWhy" maxlength="200" placeholder="مثلاً: إيصال مكرر">' +
      '<div style="display:flex;gap:8px;margin-top:14px"><button class="btn primary" id="rdGo" type="button" style="background:var(--bad);border-color:var(--bad)">حذف الإيصال</button><button class="btn ghost" data-close type="button">إلغاء</button></div></div>', true);
    var inp = document.getElementById('rdWhy'), go = document.getElementById('rdGo');
    try { inp.focus(); } catch (e) {}
    go.onclick = async function () {
      var why = inp.value.trim();
      if (why.length < 3) { toast('اكتب سبب الحذف.', true); inp.focus(); return; }
      go.disabled = true; go.textContent = 'جارٍ الحذف…';
      try {
        var r = await call('deleteMovement', S.token, m.id, why);
        closeModal();
        S.mv.list = (S.mv.list || []).filter(function (x) { return x.id !== m.id; });
        try { drawMoves(); } catch (e) {}
        try { loadMoves(); } catch (e) {}
        if (r && r.unlinked && r.unlinked.length) { try { await loadData(true); } catch (e) {} }
        toast('حُذف الإيصال ' + m.id + (r && r.unlinked && r.unlinked.length ? ' وفُك ربطه من ' + r.unlinked.join('، ') : '') + '.');
      } catch (e) { go.disabled = false; go.textContent = 'حذف الإيصال'; toast(e.message, true); }
    };
  }

  function run() { css(); eyes(); rcCol(); mvCol(); }
  css();
  var tm = 0;
  new MutationObserver(function () { clearTimeout(tm); tm = setTimeout(run, 80); }).observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(run, 300);
})();
/* ===== استجابة أسرع للمس والنقر على الكمبيوتر واللابتوب ===== */
(function () {
  'use strict';
  var s = document.createElement('style');
  /* يلغي انتظار المتصفح للنقرة المزدوجة على شاشات اللمس، وتظهر ضغطة الزر فوراً */
  s.textContent = 'button,a,[role=button],[data-v],.nav-i,.tab,.stat,label,select,input[type=checkbox]{touch-action:manipulation}' +
    'button:active,[role=button]:active,a:active{transition-duration:0s!important}';
  document.head.appendChild(s);
})();
/* ===== التحديث الهادئ: لا اهتزاز للشاشة ولا تجميد أثناء العمل ===== */
(function () {
  var lr = null, last = 0, T = 0, pend = null, busy = false;
  function acting() { return Date.now() - (S.lastAct || 0) < 2500; }
  async function runNow(news) {
    busy = true;
    var v = document.getElementById('view'), h = v ? v.offsetHeight : 0, view = S.view, y = window.scrollY;
    if (v && h) v.style.minHeight = h + 'px';
    try { await lr(news); } catch (e) {}
    last = Date.now(); busy = false;
    if (S.view === view && Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
    setTimeout(function () { if (v) v.style.minHeight = ''; }, 900);
  }
  function schedule(wait) {
    clearTimeout(T);
    T = setTimeout(function tick() {
      if (busy || acting() || document.hidden) { T = setTimeout(tick, 1200); return; }
      var n = pend || []; pend = null; runNow(n);
    }, Math.max(300, wait));
  }
  function calm(news) {
    news = news || [];
    pend = (pend || []).concat(news);
    var gap = Date.now() - last, min = news.length ? 2500 : 20000;
    schedule(min - gap);
    return Promise.resolve();
  }
  function hook() {
    if (typeof window.liveRefresh !== 'function') return false;
    if (window.liveRefresh.__calm) return true;
    lr = window.liveRefresh; calm.__calm = 1; window.liveRefresh = calm; last = Date.now();
    return true;
  }
  if (!hook()) var iv = setInterval(function () { if (hook()) clearInterval(iv); }, 400);
})();
/* ===== أقسام سداد الفواتير: تصنيف الإيصال وعنوانه ومجلد الإقامات والفواتير ===== */
(function () {
  var SECS = ['الإقامات والجوازات', 'الاتصالات', 'الكهرباء والمياه', 'الإيجارات', 'المخالفات', 'التأمينات', 'سابر', 'مدد', 'مصاريف أخرى'];
  var COL = ['#1F6FB2', '#7A4FB5', '#C27C0E', '#1F9D61', '#C0392B', '#0E8C8C', '#B5476B', '#2E7D32', '#5B6B84'];
  var OLD = { 'كهرباء': 'الكهرباء والمياه', 'مياه': 'الكهرباء والمياه', 'اتصالات': 'الاتصالات', 'إيجار': 'الإيجارات', 'إقامة وجوازات': 'الإقامات والجوازات', 'رسوم حكومية': 'مصاريف أخرى', 'أخرى': 'مصاريف أخرى' };
  /* رمز المفوتر في ملاحظات الراجحي (E#050-…) */
  var CODE = { '050': 0, '002': 2, '138': 2, '004': 2, '044': 1, '001': 1, '153': 3, '060': 5, '130': 5, '144': 6 };
  var KW = [
    [7, /مداد|(^|\s)مدد(\s|$)|mudud|mudad/i],
    [6, /سابر|saber|my business services/i],
    [4, /مخالف/i],
    [0, /إقام|اقام|جواز|تأشير|تاشير|خروج وعود|خروج نهائي|مكتب العمل|رخص[ةه]? عمل|المقابل المالي|خدمات المقيمين|مقيم|hrsd/i],
    [5, /تأمين|تامين|gosi|bupa|بوبا|التعاونية|tawuniya|medgulf|malath|ملاذ|ولاء|takaful|تكافل/i],
    [3, /إيجار|ايجار|اجار|(^|[^a-z])ejar([^a-z]|$)/i],
    [2, /كهرب|(^|\s)(ال)?ماء|مياه|مرافق|marafiq|saudi energy|electric|national water|water/i],
    [1, /جوال|(^|\s)نت(\s|$)|انترنت|إنترنت|اتصالات|(^|[^a-z])(stc|zain|mobily)([^a-z]|$)|موبايلي|زين/i]
  ];
  function secT(t) { t = String(t || ''); return SECS.indexOf(t) >= 0 ? t : OLD[t] || 'مصاريف أخرى'; }
  function kw(s) { s = String(s || ''); for (var i = 0; i < KW.length; i++) if (KW[i][1].test(s)) return SECS[KW[i][0]]; return ''; }
  function code(n) { var m = /E#\s*(\d{3})-/.exec(String(n || '')); return m && CODE[m[1]] != null ? SECS[CODE[m[1]]] : ''; }
  /* مدفوعات حكومية (سداد): «003-…-…/- E» */
  function moi(n, d) {
    var m = /^\s*(\d{3})-\d{6,}-\d{6,}\s*\/?\s*-?\s*E?\s*$/.exec(String(n || '').replace(/[‎‏‪-‮]/g, ''));
    if (!m && !/مدفوعات\s*س\s*داد|مدفوعات سداد/.test(String(d || ''))) return null;
    var c = m ? m[1] : '';
    return c === '040' ? SECS[4] : c === '003' ? SECS[0] : '';
  }
  /* القسم: ما اختاره المستخدم أولاً، ثم عنوانه، ثم رمز المفوتر، ثم تفاصيل البنك */
  function classify(o) {
    return kw(o.title) || code(o.notes) || kw(o.biller) || moi(o.notes, o.details) || kw(o.details) || kw(o.notes) || '';
  }
  window.billSecT = secT;
  window.billSecs = function () { return SECS.slice(); };
  window.billSec = function (m) {
    if (!m) return SECS[8];
    if (SECS.indexOf(m.billType) >= 0) return m.billType;
    return classify({ title: m.billTitle || m.toName, notes: m.bankNotes, details: m.details }) || secT(m.billType);
  };
  /* إيصال سداد: يُعرف من شكل ملاحظات البنك أو تفاصيله، ولا يُعتمد على كلمة عامة */
  window.billDetect = function (t) {
    if (!t || t.incoming) return;
    var n = String(t.notes || ''), d = String(t.details || ''), sh = String(t.shortName || '').trim();
    var isB = t.bill || /E#\s*\d{3}-\d{6,}/.test(n) || moi(n, d) !== null || /mudud-payroll|mudad-payroll/i.test(n) || /فواتير نظام سداد|مدفوعات\s*س\s*داد|رواتب.{0,12}مداد|مداد/.test(d) || !!t.biller;
    if (!isB) return;
    t.bill = true;
    if (!t.billTitle && sh) { t.billTitle = sh.slice(0, 80); t.billSrc = 'b'; }
    var s = classify({ title: t.billTitle, notes: n, biller: t.biller, details: d });
    t.billType = s || secT(t.billType);
  };
  /* عنوان الفاتورة في الحوالات */
  window.billCell = function (m) {
    var FI = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>';
    var BI = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 10h18M5 10v10M19 10v10M12 10v10M2 21h20M12 3l9 5H3z"/></svg>';
    var t = String(m.billTitle || '').trim(), nm = '';
    try { nm = cleanAr(m.toName || '').replace(/\?/g, '').trim(); } catch (e) {}
    var lab = t || nm || 'جهة مفوترة';
    var src = t ? (m.billSrc === 'f' ? FI + 'من اسم الملف' : BI + 'الاسم المختصر في البنك') : '';
    return '<b>' + esc(lab) + '</b>' + (src ? '<div class="off bl-src">' + src + '</div>' : '') + (m.toAccount && !t ? '<div class="mono off" style="font-size:11px">' + esc(m.toAccount) + '</div>' : '');
  };
  /* قراءة «الاسم المختصر» و«اسم المفوتر» من إيصالات الراجحي النصية */
  try {
    if (typeof RC_LABELS !== 'undefined' && !RC_LABELS.some(function (x) { return x[0] === 'shortName'; })) {
      RC_LABELS.push(['shortName', /^الاسم المختصر\s*:?$/], ['biller', /^اسم المفوتر\s*:?$/]);
    }
    if (typeof window.finishReceipt === 'function' && !window.finishReceipt.__bl) {
      var fr0 = window.finishReceipt;
      window.finishReceipt = function (t, n) {
        var a = fr0.apply(this, arguments);
        try { if (t && t.shortName) a.shortName = String(t.shortName).trim(); if (t && t.biller) a.biller = String(t.biller).trim(); } catch (e) {}
        return a;
      };
      window.finishReceipt.__bl = 1;
    }
  } catch (e) {}
  /* نوع مجلد السحب: «bill» = إقامات وفواتير (اسم الملف عنوان) — محفوظ على هذا الكمبيوتر */
  var KK = 'tamm_ib_kind';
  function kinds() { try { var o = JSON.parse(localStorage.getItem(KK) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function norm(p) { return String(p || '').replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase(); }
  window.ibKind = function (dir) { return kinds()[norm(dir)] === 'bill' ? 'bill' : ''; };
  window.ibKindSet = function (dir, k) { var o = kinds(); if (k === 'bill') o[norm(dir)] = 'bill'; else delete o[norm(dir)]; try { localStorage.setItem(KK, JSON.stringify(o)); } catch (e) {} };
  window.ibFileKind = function (path) {
    var p = norm(path), o = kinds(), best = '';
    Object.keys(o).forEach(function (d) { if (o[d] === 'bill' && p.indexOf(d + '\\') === 0 && d.length > best.length) best = d; });
    return best ? 'bill' : '';
  };
  window.ibTitle = function (path) {
    var s = String(path || ''), k = Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/'));
    s = k >= 0 ? s.slice(k + 1) : s;
    for (var i = 0; i < 3; i++) s = s.replace(/\.(pdf\d*|jpe?g|png|webp|heic)$/i, '');
    return s.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  };
  /* إيصال من مجلد الإقامات والفواتير: سداد دائماً، وعنوانه اسم الملف */
  window.billFromFolder = function (r, title) {
    var p = r && r.parsed; if (!p || p.incoming) return false;
    p.bill = true; p.billTitle = title; p.billSrc = 'f'; p._nb = 1;
    var s = classify({ title: title, notes: p.notes, biller: p.biller, details: p.details });
    p.billType = s || secT(p.billType);
    r.requestId = ''; r.why = []; r.force = false;
    return true;
  };
  /* شاشة سداد الفواتير: بطاقة لكل قسم، والجدول مقسّم بعناوين ملوّنة */
  var CSS = '.bl-secs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:6px 0 16px}' +
    '.bl-sec{text-align:right;border:1.5px solid var(--line,#dbe2ea);background:var(--surface,#fff);color:var(--ink,#0f1e36);border-radius:14px;padding:11px 13px;font:inherit;cursor:pointer;min-width:0}' +
    '.bl-sec .k{font-size:13px;font-weight:700;display:flex;gap:6px;align-items:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.bl-sec .k i{width:9px;height:9px;border-radius:50%;flex:none}.bl-sec .v{font-size:17px;font-weight:800;margin-top:6px}.bl-sec .s{font-size:11.5px;opacity:.7;margin-top:2px}' +
    '.bl-sec.on{background:#0f1e36;border-color:#0f1e36;color:#fff}html[data-theme=dark] .bl-sec.on{background:#2563eb;border-color:#2563eb}@media (prefers-color-scheme:dark){html:not([data-theme=light]) .bl-sec.on{background:#2563eb;border-color:#2563eb}}.bl-sec.z{opacity:.6}' +
    '.bl-h td{color:#fff;font-weight:700;padding:10px 16px!important;font-size:14px}.bl-h .n{float:left;font-weight:600;font-size:12.5px}' +
    '.bl-src{font-size:11px;display:flex;gap:4px;align-items:center}#mList select[data-mkind]{min-width:200px}.ib-row .ib-k{width:auto;flex:none;max-width:250px;min-height:0;padding:4px 8px;font-size:12.5px;border-radius:7px}' +
    '@media (max-width:720px){.bl-secs{grid-template-columns:repeat(2,minmax(0,1fr))}}';
  try { var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); } catch (e) {}
  function decorate() {
    var t = S.mv; if (!t || t.cat !== 'bill' || !t.list) return;
    var bt = $('#mBT'); bt && bt.remove();
    var stats = $('#mStats');
    if (stats) {
      var b0 = t.btype, all = []; t.btype = ''; try { all = movesFiltered(); } catch (e) {} t.btype = b0;
      var sum = function (l) { return l.reduce(function (a, m) { return a + (Number(m.amount) || 0); }, 0); };
      var by = SECS.map(function (s) { return all.filter(function (m) { return billSec(m) === s; }); });
      var chip = function (k, l, v, c, col) { return '<button type="button" class="bl-sec' + (k === (t.btype || '') ? ' on' : '') + (c ? '' : ' z') + '" data-blsec="' + esc(k) + '"><div class="k">' + (col ? '<i style="background:' + col + '"></i>' : '') + esc(l) + '</div><div class="v num">' + money(v) + '</div><div class="s num">' + c + ' عملية</div></button>'; };
      stats.className = 'bl-secs';
      stats.innerHTML = chip('', 'الكل', sum(all), all.length, '') + SECS.map(function (s, i) { return chip(s, s, sum(by[i]), by[i].length, COL[i]); }).join('');
      stats.querySelectorAll('[data-blsec]').forEach(function (b) { b.onclick = function () { t.btype = b.dataset.blsec; drawMoves(); }; });
    }
    var box = $('#mList'), tb = box && box.querySelector('tbody'); if (!tb) return;
    var ths = Array.from(box.querySelectorAll('thead th')), ci = ths.findIndex(function (h) { return h.textContent.trim() === 'المستفيد'; });
    ci >= 0 && (ths[ci].textContent = 'العنوان');
    var map = {}; (t.list || []).forEach(function (m) { map[m.id] = m; });
    var rows = Array.from(tb.children).filter(function (tr) { var c = tr.querySelector('td.mono'); return c && map[c.textContent.trim()]; });
    if (!rows.length) return;
    var g = SECS.map(function () { return []; });
    rows.forEach(function (tr) { var m = map[tr.querySelector('td.mono').textContent.trim()]; g[SECS.indexOf(billSec(m))].push([tr, m]); });
    Array.from(tb.children).forEach(function (tr) { if (tr.classList.contains('mv-day')) tr.remove(); });
    var cols = ths.length;
    g.forEach(function (l, i) {
      if (!l.length) return;
      var h = document.createElement('tr'); h.className = 'bl-h';
      h.innerHTML = '<td colspan="' + cols + '" style="background:' + COL[i] + '">' + esc(SECS[i]) + '<span class="n num">' + l.length + ' عملية · ' + money(l.reduce(function (a, x) { return a + (Number(x[1].amount) || 0); }, 0)) + ' ر.س</span></td>';
      tb.appendChild(h); l.forEach(function (x) { tb.appendChild(x[0]); });
    });
  }
  function hook() {
    if (typeof window.drawMoves !== 'function') return false;
    if (window.drawMoves.__bl) return true;
    var d0 = window.drawMoves;
    window.drawMoves = function () { var r = d0.apply(this, arguments); try { decorate(); } catch (e) {} return r; };
    window.drawMoves.__bl = 1;
    return true;
  }
  if (!hook()) var iv = setInterval(function () { if (hook()) clearInterval(iv); }, 400);
})();
/* ===== المظهر: جوال مضغوط، شريط زجاجي عائم اختياري، زر الوضع الليلي والنهاري ===== */
(function () {
  var M = '@media (max-width:720px){';
  var CSS = 'html{--tsb:env(safe-area-inset-bottom,0px);--tgb:calc(6px + env(safe-area-inset-bottom,0px))}html.ios{--tgb:max(8px,calc(env(safe-area-inset-bottom,0px) - 18px))}' + M +
    'body{font-size:12.5px}' +
    '.top .top-in{min-height:0!important;padding-top:3px!important;padding-bottom:3px!important;gap:6px!important}' +
    '.top .mark{width:26px!important;height:26px!important;border-radius:7px!important}' +
    '.top .brand b,.top .brand strong,.top .brand h1{font-size:14px!important}' +
    '.top .ibtn{width:34px!important;height:34px!important;min-width:34px!important;border-radius:10px!important;padding:0!important}' +
    '.top .ibtn svg{width:17px!important;height:17px!important}' +
    '.top .av,.top .uav,.top .ava{width:34px!important;height:34px!important;font-size:14px!important}' +
    '#view{padding-top:8px!important;padding-left:8px!important;padding-right:8px!important}' +
    '.oh{padding:8px!important;border-radius:14px!important}.oh-a{gap:5px!important}' +
    '.oh-b,.oh-sw{height:28px!important;min-height:0!important;font-size:11px!important;padding:0 8px!important;border-radius:9px!important}.oh-sw .oh-k{width:22px!important;height:22px!important}' +
    '.oh-tot{padding:3px 8px!important;font-size:12px!important;border-radius:10px!important}.oh-tot b{font-size:14px!important}.oh-tot svg{width:14px!important;height:14px!important}.oh-tot button{width:24px!important;height:24px!important}' +
    '.oh-r1,.oh-r2{gap:5px!important;margin-top:5px!important}' +
    '.oh-c{padding:5px 8px!important;min-height:0!important;border-radius:11px!important}.oh-c .oh-ic{width:22px!important;height:22px!important;border-radius:6px!important}.oh-c .oh-ic svg{width:13px!important;height:13px!important}' +
    '.oh-c .oh-t,.oh-c .oh-t *{font-size:11.5px!important;line-height:1.35!important}' +
    '.oh-p{padding:4px 6px!important;height:auto!important;min-height:0!important;border-radius:11px!important;display:flex!important;flex-direction:row!important;align-items:center!important;gap:6px!important;justify-content:flex-start!important}' +
    '.oh-p .oh-n{width:22px!important;height:22px!important;font-size:11px!important;margin:0!important;flex:none}' +
    '.oh-p .oh-t{font-size:10.5px!important;text-align:right!important;line-height:1.3!important;white-space:nowrap}.oh-p .oh-t b{font-size:11px!important}.oh-cap{font-size:11px!important}' +
    '.btiles{gap:5px!important}.btile{padding:3px!important;border-radius:11px!important}' +
    '.bt-cover{padding:4px 3px!important;min-height:0!important}.bt-cover .bt-ph,.bt-cover .bt-ic{width:22px!important;height:22px!important}.bt-cover *{font-size:11px!important}.bt-cover .mono{font-size:8.5px!important}' +
    '.bt-big{min-height:0!important;padding:2px 0!important}.bt-big *{font-size:10px!important}.bt-big b{font-size:15px!important}.bt-row *{font-size:10px!important}' +
    '.stats{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:5px!important}' +
    '.stats .stat{padding:5px 8px!important;min-height:0!important;height:auto!important;border-radius:10px!important}.stats .stat .sic{display:none!important}' +
    '.stats .stat,.stats .stat *{font-size:11px!important;line-height:1.35!important}.stats .stat>b,.stats .stat .n,.stats .stat strong{font-size:15px!important}' +
    '.bl-secs{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important}.bl-sec{padding:6px 8px!important;border-radius:10px!important}.bl-sec .k{font-size:10.5px!important}.bl-sec .v{font-size:13px!important;margin-top:2px!important}.bl-sec .s{font-size:10px!important}' +
    '.stats .stat .sub{white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;display:block!important}' +
    '.bar.tb2{gap:5px!important}.bar.tb2 .tb-b,.bar.tb2 .btn{height:28px!important;font-size:11px!important;padding:0 9px!important;border-radius:8px!important}' +
    '.brh{padding:5px 8px!important;min-height:0!important;gap:2px!important}.brh b{font-size:13px!important}.brh .brh-m{font-size:10.5px!important}' +
    '.brh .brb{height:20px!important;min-height:0!important;font-size:10px!important;padding:0 8px!important;line-height:18px!important}' +
    '.list .row{padding:5px 12px 5px 8px!important;gap:2px!important}.list .row,.list .row *{font-size:11px!important;line-height:1.35!important}' +
    '.list .row .c1 .v{font-size:12.5px!important;font-weight:700}.list .row .c1 .m,.list .row .by,.list .row .by *{font-size:10px!important}' +
    '.list .row .c2.a{font-size:13px!important;font-weight:800}.list .row .age{font-size:10px!important}' +
    '.list .row .tag,.list .row .pill{padding:0 6px!important;font-size:10px!important;min-height:0!important;height:18px!important;line-height:18px!important}' +
    '.list .row input[type=checkbox]{transform:scale(.8)}.list .row img{width:16px!important;height:16px!important}' +
    '.mvc td{padding-top:3px!important;padding-bottom:3px!important}.mvc-i{width:26px!important;height:26px!important;border-radius:8px!important}.mvc-i svg{width:14px!important;height:14px!important}' +
    '.mvc b,.mvc .tv b{font-size:12.5px!important}.mvc .off,.mvc small,.mvc .mono{font-size:10px!important}' +
    '.mvc .btn{height:24px!important;min-height:0!important;font-size:10.5px!important;padding:0 8px!important;border-radius:7px!important}' +
    '#view input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),#view select{height:34px!important;min-height:0!important;padding:4px 9px!important;font-size:12.5px!important;border-radius:8px!important}' +
    '#view textarea{font-size:12.5px!important;padding:6px 9px!important}' +
    '#view .btn:not(.sm){min-height:0!important;height:32px;font-size:12px!important;padding:0 11px!important;border-radius:9px!important}' +
    '.set-sec{margin-bottom:6px!important;border-radius:12px!important}.set-h{padding:7px 10px!important;gap:8px!important;min-height:0!important}' +
    '.set-ic{width:28px!important;height:28px!important;border-radius:8px!important;flex:none}.set-ic svg{width:15px!important;height:15px!important}' +
    '.set-tt b,.set-tt strong{font-size:13px!important}.set-tt small,.set-tt span{font-size:10.5px!important;line-height:1.4!important}' +
    '.tabs .tab svg{width:20px!important;height:20px!important}.tabs .tab .ls{font-size:10.5px!important;line-height:1.2!important;white-space:nowrap}' +
    '.tabs{gap:2px!important;padding:4px 6px calc(4px + var(--tsb))!important;height:auto!important}' +
    '.tabs .tab{height:52px!important;border-radius:16px!important;padding:2px 3px!important;min-width:46px!important;flex:1 0 auto!important;gap:2px!important;justify-content:center!important}' +
    '.ai-fab,.chat-fab{transform:scale(.72)!important;transform-origin:left bottom}' +
    'html.navglass .tabs{left:10px!important;right:10px!important;bottom:var(--tgb)!important;height:62px!important;padding:4px!important;border-radius:22px!important;align-items:center!important;' +
    'background:rgba(255,255,255,.58)!important;-webkit-backdrop-filter:blur(18px) saturate(170%);backdrop-filter:blur(18px) saturate(170%);' +
    'border:1px solid rgba(15,30,54,.1)!important;box-shadow:0 8px 24px rgba(15,30,54,.18),inset 0 1px 0 rgba(255,255,255,.9)!important}' +
    'html.navglass .tabs .tab{background:transparent!important;box-shadow:none!important;border:1px solid transparent!important;color:#24324d!important}' +
    'html.navglass .tabs .tab *{color:inherit!important}' +
    'html.navglass .tabs .tab.on{color:#0b1f3a!important;background:linear-gradient(180deg,rgba(11,31,58,.12),rgba(11,31,58,.04))!important;border-color:rgba(11,31,58,.14)!important}' +
    'html.navglass body{padding-bottom:calc(var(--tgb) + 78px)!important}' +
    'html.navglass body:not(.kb) .chat-fab{bottom:calc(var(--tgb) + 70px)!important}' +
    'html.navglass body::after{content:"";position:fixed;left:0;right:0;bottom:0;height:calc(var(--tgb) + 40px);pointer-events:none;z-index:29;background:linear-gradient(to bottom,transparent,var(--bg,#F2F5F8) 55%)}' +
    'body.kb::after{display:none}' +
    '}' +
    '@media (prefers-color-scheme:dark){' +
    '.brh,.bl-h td{box-shadow:inset 0 0 0 999px rgba(0,0,0,.16)}.brh b,.brh .brh-m,.brh .brb,.bl-h td{text-shadow:0 1px 2px rgba(0,0,0,.35)}' +
    M + 'html.navglass .tabs{background:rgba(16,26,48,.5)!important;border-color:rgba(255,255,255,.14)!important;box-shadow:0 8px 24px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.12)!important}' +
    'html.navglass .tabs .tab{color:#cfe0ff!important}' +
    'html.navglass .tabs .tab.on{color:#fff!important;background:linear-gradient(180deg,rgba(255,255,255,.24),rgba(255,255,255,.07))!important;border-color:rgba(255,255,255,.2)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 3px 10px rgba(0,0,0,.25)!important}}' +
    '}' +
    '@media (max-width:370px){.tabs .tab{min-width:40px!important;padding:2px 1px!important}.tabs .tab .ls{font-size:9.5px!important}.tabs{gap:0!important}.top .ibtn,.top .av,.top .uav,.top .ava{width:31px!important;height:31px!important;min-width:31px!important}.top .top-in{gap:4px!important}.top .brand b,.top .brand strong,.top .brand h1{font-size:13px!important;white-space:nowrap}}' +
    '#btnThm svg{width:17px;height:17px}' +
    '#apCard .set-ic svg{width:20px;height:20px}' +
    '.ap-seg{display:inline-flex;border:1px solid var(--line-2,#cfd8e3);border-radius:10px;overflow:hidden;font-size:12.5px;flex:none}' +
    '.ap-seg button{border:0;background:transparent;color:inherit;padding:6px 12px;font:inherit;cursor:pointer}.ap-seg button.on{background:#2563eb;color:#fff}' +
    '.ap-it{display:flex;align-items:center;gap:12px;padding:10px 2px;border-top:1px solid var(--line,#e5e9f0)}.ap-it>div{flex:1;min-width:0}' +
    '.ap-it b{font-size:14px}.ap-it small{display:block;color:var(--ink-3);font-size:12px;margin-top:2px}' +
    '.ap-sw{appearance:none;-webkit-appearance:none;width:42px;height:24px;border-radius:13px;background:#9aa6ba;position:relative;cursor:pointer;flex:none;margin:0;transition:background .15s}' +
    '.ap-sw:checked{background:#22c55e}.ap-sw::after{content:"";position:absolute;top:3px;right:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:right .15s}.ap-sw:checked::after{right:21px}';
  function lsG(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsS(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var st = document.createElement('style'); st.id = 'tammUi'; st.textContent = CSS; document.head.appendChild(st);
  try { if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) document.documentElement.classList.add('ios'); } catch (e) {}
  function insB() {
    try {
      var d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:0;visibility:hidden;padding-bottom:env(safe-area-inset-bottom,0px)';
      document.body.appendChild(d); var i = parseFloat(getComputedStyle(d).paddingBottom) || 0; d.remove();
      /* داخل تطبيق تم (أندرويد/ويندوز) الشاشة محجوزة أصلاً فوق أزرار النظام: لا تُضاف مسافتها مرة ثانية */
      var app = !!window.flutter_inappwebview;
      if (app) i = 0;
      document.documentElement.style.setProperty('--tsb', app ? '0px' : 'env(safe-area-inset-bottom,0px)');
      var ios = document.documentElement.classList.contains('ios'), g;
      if (ios) g = Math.max(8, i - 18); else if (i > 0 && i <= 32) g = Math.max(6, i - 10); else g = i + 6;
      document.documentElement.style.setProperty('--tgb', Math.round(g) + 'px');
    } catch (e) {}
  }
  if (document.body) insB(); else document.addEventListener('DOMContentLoaded', insB);
  setTimeout(insB, 1500); setTimeout(insB, 5000);
  window.addEventListener('resize', function () { setTimeout(insB, 120); });
  window.addEventListener('orientationchange', function () { setTimeout(insB, 300); });
  function glass(on) { document.documentElement.classList.toggle('navglass', !!on); }
  glass(lsG('tamm_navglass') !== '0');
  function mode() { if (lsG('tamm_theme2_auto') === '1') return 'auto'; var m = lsG('tamm_theme2'); return m === 'dark' ? 'dark' : 'light'; }
  function isDark() { var m = mode(); return m === 'dark' || (m === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); }
  function setMode(m) {
    try { window.tammTheme && tammTheme(m); } catch (e) {}
    paintBtn(); paintCard();
  }
  /* قواعد الوضع الداكن في هذا الملف تُضبط مع باقي القواعد */
  try { window.tammTheme && tammTheme(mode()); } catch (e) {}
  if (window.tammTheme && !window.tammTheme.__ui) { var th0 = window.tammTheme; window.tammTheme = function (m) { var r = th0.apply(this, arguments); try { lsS('tamm_theme2_auto', r === 'auto' ? '1' : ''); setTimeout(function () { paintBtn(); paintCard(); }, 0); } catch (e) {} return r; }; window.tammTheme.__ui = 1; }
  var SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/></svg>';
  function paintBtn() { var b = document.getElementById('btnThm'); if (b) { var d = isDark(); b.innerHTML = d ? SUN : MOON; b.title = d ? 'الوضع النهاري' : 'الوضع الليلي'; b.setAttribute('aria-label', b.title); } }
  function ensureBtn() {
    if (document.getElementById('btnThm')) return;
    var bell = document.getElementById('btnBell') || document.getElementById('btnNtf'); if (!bell) return;
    var b = document.createElement('button'); b.id = 'btnThm'; b.type = 'button'; b.className = 'ibtn';
    b.onclick = function () { setMode(isDark() ? 'light' : 'dark'); };
    bell.parentNode.insertBefore(b, bell); paintBtn();
  }
  function paintCard() {
    var c = document.getElementById('apCard'); if (!c) return;
    var m = mode();
    c.querySelectorAll('[data-apm]').forEach(function (x) { x.classList.toggle('on', x.dataset.apm === m); });
    var g = c.querySelector('#apGlass'); if (g) g.checked = lsG('tamm_navglass') !== '0';
  }
  function ensureCard() {
    if (typeof S === 'undefined' || S.view !== 'settings' || document.getElementById('apCard')) return;
    var v = document.getElementById('view'); if (!v || !v.querySelector('.set-sec')) return;
    var d = document.createElement('div'); d.className = 'card set-sec'; d.id = 'apCard'; d.dataset.k = 'appearance';
    d.style.setProperty('order', '1', 'important');
    d.innerHTML = '<button class="set-h" type="button"><span class="set-ic">' + MOON + '</span><span class="set-tt"><b>المظهر</b><span>الوضع الليلي والنهاري، والشريط السفلي</span></span><span class="set-ch">⌄</span></button>' +
      '<div class="ap-it"><div><b>الوضع</b><small>يتبدّل كمان من زر الشمس والقمر أعلى الشاشة — يُحفظ على هذا الجهاز</small></div><span class="ap-seg"><button type="button" data-apm="auto">تلقائي</button><button type="button" data-apm="light">نهاري</button><button type="button" data-apm="dark">ليلي</button></span></div>' +
      '<div class="ap-it"><div><b>الشريط السفلي الزجاجي العائم</b><small>للجوال — عند إيقافه يرجع الشريط ثابتاً أسفل الشاشة</small></div><input type="checkbox" class="ap-sw" id="apGlass" aria-label="الشريط السفلي الزجاجي العائم"></div>';
    var first = v.querySelector('.set-sec'); v.insertBefore(d, first);
    d.querySelector('.set-h').onclick = function () { d.classList.toggle('open'); };
    d.querySelectorAll('[data-apm]').forEach(function (x) { x.onclick = function () { setMode(x.dataset.apm); }; });
    d.querySelector('#apGlass').onchange = function () { lsS('tamm_navglass', this.checked ? '1' : '0'); glass(this.checked); };
    paintCard();
  }
  var t = 0;
  new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { try { ensureBtn(); ensureCard(); } catch (e) {} }, 40); }).observe(document.body, { childList: true, subtree: true });
  try { window.matchMedia && matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintBtn); } catch (e) {}
  setTimeout(function () { try { ensureBtn(); ensureCard(); } catch (e) {} }, 300);
})();
/* ===== حماية من التحويل المكرر: المحوَّل لا يظهر في نشطة المسؤول ولا في ملفاته ===== */
(function () {
  var DONE = {};
  function st() { try { return ST(); } catch (e) { return {}; } }
  function off() { try { return typeof isOfficer === 'function' && isOfficer(); } catch (e) { return false; } }
  function f() { try { return (S.f && S.f.st) || ''; } catch (e) { return ''; } }
  function done(t) { var s = st(); return !!t && (t.status === s.PAID || t.status === s.DONE); }
  function explicit() { var s = st(), k = f(); return k === s.PAID || k === s.DONE || k === 'month' || k === 'all'; }
  function wrapM() {
    if (DONE.m) return true; if (typeof window.matchSt !== 'function') return false;
    var oM = window.matchSt;
    window.matchSt = function (t, e) { if (e === 'active' && off() && t && t.status === st().PAID) return false; return oM.apply(this, arguments); };
    DONE.m = 1; return true;
  }
  function guard(name) {
    if (DONE[name]) return true; var o = window[name]; if (typeof o !== 'function') return false;
    window[name] = function (list) {
      var a = arguments;
      if (off() && Array.isArray(list) && !explicit()) {
        var keep = list.filter(function (t) { return !done(t); }), n = list.length - keep.length;
        if (n && keep.length) {
          a = Array.prototype.slice.call(arguments); a[0] = keep;
          try { toast('استُبعد ' + n + ' طلب محوَّل مسبقاً من الملف'); } catch (e) {}
        }
      }
      return o.apply(this, a);
    };
    DONE[name] = 1; return true;
  }
  function all() { var a = wrapM(), b = guard('exportPdf'), c = guard('exportTransfers'); return a && b && c; }
  if (!all()) { var n = 0, iv = setInterval(function () { if (all() || ++n > 200) clearInterval(iv); }, 100); }
})();
/* ===== إرسال متعدد للإيصالات عبر واتساب: تحديد عدة إيصالات وإرسالها لكل مورد دفعة واحدة ===== */
(function () {
  var CSS = '#msBtn.on{border-color:#0b1f3a;color:#0b1f3a;font-weight:800;box-shadow:inset 0 0 0 1px #0b1f3a}' +
    '.ms-ck{width:22px;height:22px;border-radius:50%;border:2px solid #9aa6ba;display:inline-flex;align-items:center;justify-content:center;flex:none;background:var(--surface,#fff);cursor:pointer;vertical-align:middle}' +
    '.ms-ck.on{background:#16a34a;border-color:#16a34a}.ms-ck.on::after{content:"";width:5px;height:10px;border:solid #fff;border-width:0 2.5px 2.5px 0;transform:rotate(45deg) translate(-1px,-1px)}' +
    '.ms-ck.off{visibility:hidden}' +
    'td.ms-td{width:34px;text-align:center}' +
    'html.mson tr.ms-on{background:rgba(22,163,74,.08)!important}html.mson tr.ms-on td{background:transparent!important}' +
    '.mvc-h .ms-ck{margin-inline-end:2px}' +
    '.ms-top{display:flex;align-items:center;gap:10px;padding:8px 12px;border:1px solid var(--line,#e5e9f0);border-radius:12px;margin:6px 0;font-size:13px;font-weight:700;background:var(--surface,#fff);cursor:pointer}' +
    '.ms-top small{font-weight:500;color:var(--ink-3,#64748b);margin-inline-start:auto}' +
    '.ms-bar{position:fixed;z-index:44;left:50%;transform:translateX(-50%);bottom:18px;width:min(560px,calc(100% - 20px));background:#0b1f3a;color:#fff;border-radius:16px;padding:9px 10px 9px 12px;display:flex;align-items:center;gap:8px;box-shadow:0 10px 26px rgba(11,31,58,.35)}' +
    '.ms-bar .t{flex:1;min-width:0;line-height:1.35}.ms-bar .t b{font-size:13.5px}.ms-bar .t small{display:block;font-size:11px;color:#b9c7dd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ms-bar .t b{white-space:nowrap}' +
    '.ms-bar .go{background:#16a34a;color:#fff;border:0;border-radius:11px;height:36px;padding:0 13px;font:inherit;font-size:13px;font-weight:800;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap}' +
    '.ms-bar .pr{background:rgba(255,255,255,.14);color:#fff;border:0;border-radius:11px;height:36px;padding:0 11px;font:inherit;font-size:13px;font-weight:800;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap}.ms-bar .pr[disabled]{opacity:.5}' +
    '.ms-bar .go[disabled]{opacity:.5}.ms-bar .x{background:rgba(255,255,255,.12);color:#fff;border:0;border-radius:10px;width:34px;height:36px;font-size:16px;cursor:pointer}' +
    '@media (max-width:720px){.ms-bar{bottom:calc(var(--tsb,0px) + 66px)}html.navglass .ms-bar{bottom:calc(var(--tgb,6px) + 72px)}}' +
    '.ms-v{display:flex;align-items:center;gap:10px;padding:10px 2px;border-top:1px solid var(--line,#edf0f5)}' +
    '.ms-v .n{flex:1;min-width:0}.ms-v .n b{display:block;font-size:13.5px}.ms-v .n small{font-size:11.5px;color:var(--ink-3,#64748b)}' +
    '.ms-v .s{border:0;border-radius:10px;height:34px;padding:0 12px;font:inherit;font-size:12.5px;font-weight:800;background:#16a34a;color:#fff;display:inline-flex;align-items:center;gap:5px;cursor:pointer;white-space:nowrap}' +
    '.ms-v .s.ok{background:#e8f6ee;color:#15803d}' +
    '@media (max-width:720px){td.ms-td,th.ms-td{display:none!important}html.mson .mvc-h .mvc-i{display:none!important}}' +
    'html.mson .chat-fab,html.mson .ai-fab{display:none!important}body:has(#modal:not([hidden])) .ms-bar{display:none!important}' +
    '.ms-one{margin-top:10px;width:100%}.ms-tip{margin-top:8px;font-size:11.5px;color:var(--ink-3,#64748b);text-align:center}';
  var SEND = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>';
  var PRN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg>';
  var M = { on: false, sel: {}, sent: {} };
  function h(t) { try { return esc(t); } catch (e) { return String(t == null ? '' : t); } }
  function mn(v) { try { return money(v); } catch (e) { return String(v); } }
  function ok() { try { return (S.view === 'moves' || (S.view === 'bills' && !!window.tammMsPrint)) && S.mv && S.mv.list; } catch (e) { return false; } }
  function bills() { try { return S.view === 'bills'; } catch (e) { return false; } }
  function mvById(id) { try { return (S.mv.list || []).find(function (m) { return m.id === id; }); } catch (e) { return null; } }
  function sendable(m) { try { return !!m && !!mvWaState(m) && canSendMv(m); } catch (e) { return false; } }
  function rowId(r) { var b = r.querySelector('[data-mwa]') || r.querySelector('[data-mf]'); return b ? (b.dataset.mwa || b.dataset.mf) : ''; }
  function selIds() { return Object.keys(M.sel).filter(function (k) { return M.sel[k]; }); }
  function phone() { try { return IS_PHONE; } catch (e) { return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent); } }
  function inApp() { try { return !!window.flutter_inappwebview; } catch (e) { return false; } }
  function multiOk() { try { return !inApp() || !!(window.__tammCaps && window.__tammCaps.shareMulti); } catch (e) { return false; } }

  /* بيانات الإرسال لكل إيصال: نفس ما يستعمله زر واتساب المفرد */
  function spec(m) {
    var r = null; try { r = mvReq(m); } catch (e) {}
    if (r) {
      var v = null; try { v = vendorOfT(r); } catch (e) {}
      return { mid: m.id, id: r.id, kind: 't', vendorName: r.vendorName, amount: r.paidAmount || netOf(r), date: r.transferDate, ref: r.bankRef, inv: r.invoiceRef, branch: r.branch,
        phone: r.receiptSentTo || (v && v.phone) || '', fileFn: 'getFile', fileArgs: [r.id, 'receipt'],
        mark: async function (a) { var s = await call('markReceiptSent', S.token, r.id, a), i = S.data.findIndex(function (u) { return u.id === r.id; }); if (i >= 0) S.data[i] = Object.assign(S.data[i], s); if (v && a) v.phone = waPhone(a); } };
    }
    var e = null; try { e = vendorByAcct(m.toAccount, '', m.toName); } catch (x) {}
    return { mid: m.id, id: m.id, kind: 'm', vendorName: (e && e.name) || cleanAr(m.toName).replace(/\?/g, '').trim() || 'المستفيد', amount: m.amount, date: m.date, ref: m.bankRef, branch: m.fromBranch,
      phone: m.waTo || (e && e.phone) || '', fileFn: 'getMovementFile', fileArgs: [m.id],
      mark: async function (a) { var i = await call('markMovementSent', S.token, m.id, a); Object.assign(m, i); if (e && a) e.phone = waPhone(a); } };
  }
  function key(s) { try { return nameKey(s.vendorName); } catch (e) { return String(s.vendorName || '').trim(); } }
  function groups(ids, any) {
    var g = [], by = {};
    ids.forEach(function (id) { var m = mvById(id); if (!m || (!any && !sendable(m))) return; var s = spec(m), k = key(s); if (!by[k]) { by[k] = { k: k, name: s.vendorName, list: [] }; g.push(by[k]); } by[k].list.push(s); });
    g.forEach(function (x) { x.total = x.list.reduce(function (a, s) { return a + (Number(s.amount) || 0); }, 0); x.phone = (x.list.find(function (s) { return s.phone; }) || {}).phone || ''; });
    return g;
  }
  function cnt(n) { return n === 1 ? 'إيصال بنكي' : n === 2 ? 'إيصالان بنكيان' : n <= 10 ? n + ' إيصالات بنكية' : n + ' إيصالاً بنكياً'; }
  function cntT(n) { return n === 1 ? 'إيصال واحد' : n === 2 ? 'إيصالين' : n <= 10 ? n + ' إيصالات' : n + ' إيصالاً'; }
  function cntSel(n) { return n === 1 ? 'إيصال واحد محدد' : n === 2 ? 'إيصالان محددان' : n <= 10 ? n + ' إيصالات محددة' : n + ' إيصالاً محدداً'; }
  function cntS(n) { return n === 1 ? 'إيصال واحد' : n === 2 ? 'إيصالان' : n <= 10 ? n + ' إيصالات' : n + ' إيصالاً'; }
  function msgFor(list, many) {
    if (list.length === 1 && !many) return waMsg(list[0]);
    var tot = list.reduce(function (a, s) { return a + (Number(s.amount) || 0); }, 0);
    var brs = list.map(function (s) { return s.branch; }).filter(function (b, i, a) { return b && a.indexOf(b) === i; });
    var co = [(S.settings && S.settings.companyName) || '', brs.length === 1 ? brs[0] : ''].filter(Boolean).join(' — ');
    var lines = list.map(function (s) {
      var ref = s.ref && !/\s|statement|\.pdf|\.jpe?g|\.png|\d{4}-\d{2}-\d{2}T/i.test(s.ref) && String(s.ref).length <= 40;
      return '• ' + (many ? s.vendorName + ': ' : '') + mn(s.amount) + ' ريال' + (s.date ? ' بتاريخ ' + waDate(s.date) : '') + (ref ? ' — مرجع ' + s.ref : '') + (s.inv ? ' — فاتورة ' + s.inv : '');
    });
    var p = ''; try { p = myPhoneLine(); } catch (e) {}
    return 'السلام عليكم ورحمة الله\nمرفق إليكم ' + cnt(list.length) + ' بإجمالي ' + mn(tot) + ' ريال' + (co ? '\nمن ' + co : '') + '\n' + lines.join('\n') + p;
  }

  /* نافذة الإرسال لمجموعة: الرسالة أولاً ثم الإيصالات */
  function sendGroup(g, back) {
    var list = g.list, many = !!g.many, msg = msgFor(list, many), ph = many ? '' : waPhone(g.phone || ''), okPh = /^9665\d{8}$/.test(ph);
    var link = 'https://wa.me/' + (okPh ? ph : '') + '?text=' + encodeURIComponent(msg), isPh = phone(), files = null, err = null, marked = false;
    try { navigator.clipboard && navigator.clipboard.writeText(msg).catch(function () {}); } catch (e) {}
    openModal('<div class="sh-head"><div><h3>إرسال ' + cntT(list.length) + '</h3><div class="m">' + h(g.name) + ' · ' + mn(g.total) + ' ر.س</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="sh-body"><div class="note info ws-msg" style="white-space:pre-line;font-size:13px">' + h(msg) + '</div>' +
      '<div class="ws-steps"><button class="btn primary" id="msM" type="button"><span class="ws-n">1</span>إرسال الرسالة في واتساب</button>' +
      '<button class="btn primary" id="msF" type="button"><span class="ws-n">2</span>' + (isPh ? 'إرسال الإيصالات (' + list.length + ')' : 'تنزيل الإيصالات لإرفاقها (' + list.length + ')') + '</button></div>' +
      '<div class="hint" id="msH">' + (okPh ? 'تُفتح محادثة المورد والرسالة مكتوبة جاهزة — اضغط إرسال، ثم ارجع هنا للخطوة 2.' : 'اختر المحادثة من واتساب والرسالة مكتوبة جاهزة، ثم ارجع هنا للخطوة 2.') + '</div>' +
      '<div class="acts">' + (back ? '<button class="btn ghost" id="msBk" type="button">رجوع للقائمة</button>' : '') + '<button class="btn ghost" data-close type="button">إغلاق</button></div></div>', true);
    /* تجهيز الملفات مبكراً حتى تبقى المشاركة مرتبطة بالضغطة */
    var prep = (async function () {
      var out = [];
      for (var i = 0; i < list.length; i++) {
        var hh = document.getElementById('msH'); if (hh && !files) hh.dataset.p = (i + 1) + '/' + list.length;
        out.push(await waFile(list[i]));
      }
      var seen = {};
      out = out.map(function (f) { var n = f.name, k = n.toLowerCase(); if (!seen[k]) { seen[k] = 1; return f; } var c = ++seen[k], d = n.lastIndexOf('.'), nn = d > 0 ? n.slice(0, d) + ' ' + c + n.slice(d) : n + ' ' + c; return new File([f], nn, { type: f.type }); });
      files = out; return out;
    })().catch(function (e) { err = e; });
    var bk = document.getElementById('msBk'); if (bk) bk.onclick = function () { back(); };
    document.getElementById('msM').onclick = function () { try { var w = window.open(link, '_blank'); if (w) try { w.opener = null; } catch (e) {} } catch (e) {} this.classList.add('ok'); };
    var idx = 0;
    async function markAll() {
      if (marked) return; marked = true;
      for (var i = 0; i < list.length; i++) { try { await list[i].mark(okPh ? ph : ''); } catch (e) {} }
      list.forEach(function (s) { M.sent[s.mid] = 1; delete M.sel[s.mid]; });
      g.done = true;
      try { drawMoves(); } catch (e) {}
    }
    document.getElementById('msF').onclick = async function () {
      var b = this, hh = document.getElementById('msH');
      if (!files) { busy(b, true, 'جارٍ تجهيز الإيصالات…'); await prep; busy(b, false); }
      if (err || !files) { toast((err && err.message) || 'تعذّر تجهيز الإيصالات', true); return; }
      if (isPh && navigator.canShare && navigator.canShare({ files: files })) {
        if (files.length > 1 && !multiOk()) {
          /* نسخة التطبيق القديمة: إيصال بعد إيصال */
          try { await navigator.share({ files: [files[idx]], text: idx === 0 ? msg : '' }); } catch (e) { if (e && e.name === 'AbortError') return; }
          idx++;
          if (idx < files.length) { b.innerHTML = '<span class="ws-n">2</span>الإيصال التالي (' + (idx + 1) + '/' + files.length + ')'; if (hh) hh.textContent = 'أُرسل ' + idx + ' من ' + files.length + ' — اضغط للإيصال التالي.'; return; }
        } else {
          try { await navigator.share({ files: files, text: msg }); } catch (e) { if (e && e.name === 'AbortError') return; files.forEach(saveFile); }
        }
      } else {
        files.forEach(function (f, i) { setTimeout(function () { saveFile(f); }, i * 350); });
        if (hh) hh.textContent = 'نُزّلت ' + cntS(files.length) + ' على جهازك — اسحبها إلى المحادثة في واتساب أو أرفقها بزر المشبك.';
      }
      b.classList.add('ok'); await markAll();
      toast('تم إرسال ' + cntT(list.length) + ' ✓');
      if (back) setTimeout(back, 700);
      else setTimeout(function () { try { closeModal(); } catch (e) {} stop(); }, 900);
    };
  }
  function sheet(gs) {
    var all = gs.reduce(function (a, g) { return a.concat(g.list); }, []), tot = all.reduce(function (a, s) { return a + (Number(s.amount) || 0); }, 0);
    var left = gs.filter(function (g) { return !g.done; }).length;
    if (!left) { try { closeModal(); } catch (e) {} stop(); toast('أُرسلت كل الإيصالات المحددة ✓'); return; }
    openModal('<div class="sh-head"><div><h3>إرسال ' + cntT(all.length) + '</h3><div class="m">كل مورد تُرسل له إيصالاته في محادثة واحدة</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="sh-body">' + gs.map(function (g, i) {
        return '<div class="ms-v"><div class="n"><b>' + h(g.name) + '</b><small>' + cntS(g.list.length) + ' · ' + mn(g.total) + ' ر.س</small></div>' +
          (g.done ? '<span class="s ok">✓ أُرسل</span>' : '<button class="s" type="button" data-msg="' + i + '">' + SEND + 'إرسال</button>') + '</div>';
      }).join('') +
      '<button class="btn ghost ms-one" id="msOne" type="button">إرسال الكل في محادثة واحدة</button><div class="ms-tip">بعد كل إرسال ترجع هنا وتضغط المورد التالي</div></div>', true);
    var back = function () { sheet(gs); };
    [].forEach.call(document.querySelectorAll('[data-msg]'), function (b) { b.onclick = function () { sendGroup(gs[Number(b.dataset.msg)], back); }; });
    document.getElementById('msOne').onclick = function () {
      var one = { name: gs.length + ' موردين', many: true, list: all.filter(function (s) { return !M.sent[s.mid]; }), total: 0 };
      one.total = one.list.reduce(function (a, s) { return a + (Number(s.amount) || 0); }, 0);
      if (!one.list.length) return;
      sendGroup(one, function () { gs.forEach(function (g) { if (g.list.every(function (s) { return M.sent[s.mid]; })) g.done = true; }); sheet(gs); });
    };
  }
  function go() {
    var gs = groups(selIds()); if (!gs.length) return toast('حدّد إيصالاً واحداً على الأقل', true);
    if (gs.length === 1) sendGroup(gs[0]); else sheet(gs);
  }

  /* وضع التحديد في شاشة الحوالات */
  function stop() { M.on = false; M.sel = {}; document.documentElement.classList.remove('mson'); try { drawMoves(); } catch (e) {} decorate(); }
  function bar() {
    var b = document.getElementById('msBar'), ids = selIds();
    if (!M.on || !ok()) { if (b) b.remove(); return; }
    var gs = groups(ids, true), tot = gs.reduce(function (a, g) { return a + g.total; }, 0), n = gs.reduce(function (a, g) { return a + g.list.length; }, 0), ns = groups(ids).reduce(function (a, g) { return a + g.list.length; }, 0);
    if (!b) { b = document.createElement('div'); b.id = 'msBar'; b.className = 'ms-bar'; document.body.appendChild(b); }
    b.innerHTML = '<button class="x" type="button" aria-label="إلغاء التحديد">✕</button><div class="t"><b>' + (n ? cntSel(n) : 'حدّد الإيصالات') + '</b><small>' + (n ? mn(tot) + ' ر.س' + (bills() ? '' : ' · ' + (gs.length === 1 ? 'مورد واحد' : gs.length === 2 ? 'موردان' : gs.length + ' موردين')) : 'اضغط الدائرة جنب الإيصال') + '</small></div>' +
      (window.tammMsPrint ? '<button class="pr" type="button"' + (n ? '' : ' disabled') + '>' + PRN + 'طباعة</button>' : '') +
      (bills() ? '' : '<button class="go" type="button"' + (ns ? '' : ' disabled') + '>' + SEND + (window.tammMsPrint ? 'واتساب' : 'إرسال واتساب') + '</button>');
    b.querySelector('.x').onclick = stop; var gb = b.querySelector('.go'); if (gb) gb.onclick = go;
    var pr = b.querySelector('.pr'); if (pr) pr.onclick = function () { window.tammMsPrint(ids.filter(function (id) { return !!mvById(id); }), pr); };
  }
  function decorate() {
    if (!ok()) { var ob = document.getElementById('msBar'); if (ob) ob.remove(); return; }
    var v = document.getElementById('view'); if (!v) return;
    var ex = document.getElementById('mExp');
    if (ex && !document.getElementById('msBtn')) {
      var bt = document.createElement('button'); bt.id = 'msBtn'; bt.type = 'button'; bt.className = 'btn ghost'; bt.textContent = 'تحديد';
      ex.parentNode.insertBefore(bt, ex);
      bt.onclick = function () { if (M.on) stop(); else { M.on = true; document.documentElement.classList.add('mson'); decorate(); } };
    }
    var btn = document.getElementById('msBtn'); if (btn) { btn.classList.toggle('on', M.on); btn.textContent = M.on ? 'تحديد ✓' : 'تحديد'; }
    var rows = [].slice.call(v.querySelectorAll('tr')).filter(function (r) { return r.classList.contains('mvc') || r.querySelector('[data-mwa],[data-mf]'); });
    var can = [];
    rows.forEach(function (r) {
      var id = rowId(r), m = id && mvById(id), s = !!m && (sendable(m) || (!!window.tammMsPrint && !!r.querySelector('[data-mf]')));
      var old = r.querySelectorAll('.ms-ck'); [].forEach.call(old, function (x) { if (!M.on) x.remove(); });
      var td = r.querySelector('td.ms-td'); if (!M.on && td) td.remove();
      r.classList.toggle('ms-on', M.on && !!M.sel[id]);
      if (!M.on) return;
      if (s) can.push(id);
      var mk = function () { var c = document.createElement('span'); c.className = 'ms-ck' + (s ? '' : ' off') + (M.sel[id] ? ' on' : ''); c.setAttribute('role', 'checkbox'); c.setAttribute('aria-checked', M.sel[id] ? 'true' : 'false'); if (s) c.onclick = function (e) { e.stopPropagation(); e.preventDefault(); M.sel[id] = !M.sel[id]; decorate(); }; return c; };
      if (!td) { td = document.createElement('td'); td.className = 'ms-td'; td.dataset.l = ''; r.insertBefore(td, r.firstChild); }
      td.innerHTML = ''; td.appendChild(mk());
      var hd = r.querySelector('.mvc-h'); if (hd) { var o = hd.querySelector(':scope > .ms-ck'); if (o) o.remove(); hd.insertBefore(mk(), hd.firstChild); }
    });
    var head = rows.length ? rows[0].closest('table') : null;
    if (head) { var th = head.querySelector('thead tr'); if (th) { var f = th.querySelector('th.ms-td'); if (M.on && !f) { f = document.createElement('th'); f.className = 'ms-td'; th.insertBefore(f, th.firstChild); } else if (!M.on && f) f.remove(); } }
    var top = document.getElementById('msTop');
    if (!M.on || !head) { if (top) top.remove(); }
    else {
      var allOn = can.length && can.every(function (id) { return M.sel[id]; });
      if (!top) { top = document.createElement('div'); top.id = 'msTop'; top.className = 'ms-top'; }
      if (top.nextSibling !== head) head.parentNode.insertBefore(top, head);
      top.innerHTML = '<span class="ms-ck' + (allOn ? ' on' : '') + '"></span>تحديد الكل<small>' + cntS(can.length) + '</small>';
      top.onclick = function () { var to = !allOn; can.forEach(function (id) { M.sel[id] = to; }); decorate(); };
    }
    bar();
  }
  function install() {
    if (typeof window.drawMoves !== 'function') return false; if (window.drawMoves.__ms) return true;
    var d0 = window.drawMoves; window.drawMoves = function () { var r = d0.apply(this, arguments); try { decorate(); } catch (e) {} return r; }; window.drawMoves.__ms = 1;
    if (typeof window.go === 'function' && !window.go.__ms) { var g0 = window.go; window.go = function (v) { if (M.on) { M.on = false; M.sel = {}; document.documentElement.classList.remove('mson'); var b = document.getElementById('msBar'); if (b) b.remove(); } return g0.apply(this, arguments); }; window.go.__ms = 1; }
    return true;
  }
  var st = document.createElement('style'); st.id = 'tammMs'; st.textContent = CSS; document.head.appendChild(st);
  if (!install()) { var n = 0, iv = setInterval(function () { if (install() || ++n > 200) clearInterval(iv); }, 100); }
  window.tammMs = { decorate: decorate, state: M, groups: groups, msgFor: msgFor };
})();
/* ===== طباعة عدة إيصالات بضغطة واحدة: كل إيصال في صفحة ===== */
(function () {
  var CSS = '#msPrint{display:none}' +
    '@media print{html.ms-printing body>*:not(#msPrint){display:none!important}html.ms-printing body{padding:0!important;background:#fff!important}html.ms-printing body::after{display:none!important}' +
    'html.ms-printing #msPrint{display:block!important}.msp-pg{break-after:page;page-break-after:always;display:flex;justify-content:center;align-items:flex-start}' +
    '.msp-pg:last-child{break-after:auto;page-break-after:auto}.msp-pg img{max-width:100%;max-height:97vh;object-fit:contain}}' +
    '@page{margin:8mm}';
  function tell(m, bad) { try { toast(m, !!bad); } catch (e) {} }
  async function fileOf(id) {
    var r = await call('getMovementFile', S.token, id), bin = atob(r.data), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return { bytes: u, name: r.name || (id + '.pdf'), mime: r.mime || 'application/octet-stream' };
  }
  function isPdf(f) { return /pdf/i.test(f.mime) || /\.pdf$/i.test(f.name) || (f.bytes[0] === 0x25 && f.bytes[1] === 0x50 && f.bytes[2] === 0x44 && f.bytes[3] === 0x46); }
  async function pdfPages(bytes) {
    await ensurePdf();
    var doc = await pdfjsLib.getDocument({ data: bytes }).promise, out = [];
    for (var p = 1; p <= doc.numPages; p++) {
      var pg = await doc.getPage(p), vp = pg.getViewport({ scale: 2 }), c = document.createElement('canvas');
      c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: x, viewport: vp }).promise;
      out.push(c.toDataURL('image/jpeg', 0.9));
    }
    try { doc.destroy(); } catch (e) {}
    return out;
  }
  function download(f) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([f.bytes], { type: f.mime })); a.download = f.name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500); }
  function cnt(n) { return n === 1 ? 'إيصال واحد' : n === 2 ? 'إيصالين' : n <= 10 ? n + ' إيصالات' : n + ' إيصالاً'; }
  var running = false;
  window.tammMsPrint = async function (ids, btn) {
    if (running || !ids || !ids.length) return; running = true;
    var lab = btn ? btn.innerHTML : '', files = [], pages = [], bad = 0;
    var prog = function (t) { if (btn) { btn.disabled = true; btn.textContent = t; } };
    try {
      for (var i = 0; i < ids.length; i++) {
        prog('تجهيز ' + (i + 1) + '/' + ids.length);
        try { files.push(await fileOf(ids[i])); } catch (e) { bad++; }
      }
      for (var j = 0; j < files.length; j++) {
        var f = files[j];
        prog('تجهيز ' + (j + 1) + '/' + files.length);
        if (isPdf(f)) pages = pages.concat(await pdfPages(f.bytes));
        else pages.push(URL.createObjectURL(new Blob([f.bytes], { type: f.mime || 'image/jpeg' })));
      }
    } catch (e) {
      /* قارئ PDF غير متاح (بدون إنترنت): تُنزَّل الإيصالات لتُطبع من الجهاز */
      files.forEach(function (f, k) { setTimeout(function () { download(f); }, k * 350); });
      tell('تعذّر تجهيز الطباعة — نُزّلت ' + cnt(files.length) + ' على الجهاز لتطبعها.', true);
      if (btn) { btn.disabled = false; btn.innerHTML = lab; } running = false; return;
    }
    if (!pages.length) { tell('لا توجد إيصالات للطباعة', true); if (btn) { btn.disabled = false; btn.innerHTML = lab; } running = false; return; }
    var box = document.getElementById('msPrint'); if (box) box.remove();
    box = document.createElement('div'); box.id = 'msPrint';
    box.innerHTML = pages.map(function (u) { return '<div class="msp-pg"><img alt="" src="' + u + '"></div>'; }).join('');
    document.body.appendChild(box);
    await Promise.all([].map.call(box.querySelectorAll('img'), function (im) { return im.complete ? 0 : new Promise(function (ok) { im.onload = ok; im.onerror = ok; }); }));
    document.documentElement.classList.add('ms-printing');
    var done = function () { document.documentElement.classList.remove('ms-printing'); var b = document.getElementById('msPrint'); if (b) b.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); setTimeout(done, 120000);
    if (btn) { btn.disabled = false; btn.innerHTML = lab; }
    running = false;
    if (bad) tell('تعذّر جلب ' + cnt(bad) + ' — طُبع الباقي', true);
    window.print();
  };
  var st = document.createElement('style'); st.id = 'tammMsp'; st.textContent = CSS; document.head.appendChild(st);
  try { if (window.tammMs) window.tammMs.decorate(); } catch (e) {}
})();
/* ===== نموذج المستخدم: مفتاح «الاطلاع على شاشة الحوالات بانتظار الرصيد» ===== */
(function () {
  var NO = { admin: 1, officer: 1 }, get = null;
  function mount(t) {
    var f = document.querySelector('#uf'), sel = f && f.querySelector('#ufRole'), acts = f && f.querySelector('.acts');
    if (!f || !sel || !acts) return; var old = f.querySelector('#swBox'); if (old) { var pm0 = f.querySelector('#pmBox'); if (!pm0 || old.previousElementSibling === pm0) return; old.remove(); }
    var w = document.createElement('div'); w.id = 'swBox'; w.style.gridColumn = '1 / -1';
    w.innerHTML = '<label class="pm-r" style="border:1px solid var(--line,#e5e9f0);border-radius:12px;padding:10px 12px"><span>الاطلاع على شاشة الحوالات بانتظار الرصيد<small>اطلاع فقط — الاعتماد والترتيب لمسؤول التحويلات</small></span><input type="checkbox" class="pm-sw" id="swChk"></label>';
    var pm = f.querySelector('#pmBox');
    if (pm && pm.parentNode) pm.parentNode.insertBefore(w, pm.nextSibling); else acts.parentNode.insertBefore(w, acts);
    var chk = w.querySelector('#swChk'), touched = false;
    function def(r) { return r === 'accmgr' || r === 'branch'; }
    function draw(first) {
      var r = sel.value; w.hidden = !!NO[r] || !r;
      if (first && t && (t.seeWait === '1' || t.seeWait === '0')) chk.checked = t.seeWait === '1';
      else if (!touched) chk.checked = def(r);
    }
    chk.onchange = function () { touched = true; };
    sel.addEventListener('change', function () { touched = false; draw(false); });
    draw(true);
    get = function () { if (!w.isConnected) return null; if (w.hidden) return ''; var v = chk.checked ? '1' : '0'; return (!touched && !(t && (t.seeWait === '1' || t.seeWait === '0')) && chk.checked === def(sel.value)) ? '' : v; };
  }
  function hook() {
    if (typeof window.userForm !== 'function' || typeof window.call !== 'function') return false;
    if (!window.userForm._sw) {
      var u0 = window.userForm;
      window.userForm = function (t) { var r = u0.apply(this, arguments); try { mount(t); } catch (e) {} setTimeout(function () { try { mount(t); } catch (e) {} }, 0); return r; };
      for (var k in u0) try { window.userForm[k] = u0[k]; } catch (e) {}
      window.userForm._sw = 1;
    }
    if (!window.call._sw) {
      var c0 = window.call;
      window.call = function (fn, tok, a) {
        if (fn === 'saveUser' && a && typeof a === 'object' && get) { try { var v = get(); if (v !== null) arguments[2] = Object.assign({}, a, { seeWait: v }); } catch (e) {} }
        return c0.apply(this, arguments);
      };
      for (var j in c0) try { window.call[j] = c0[j]; } catch (e) {}
      window.call._sw = 1;
    }
    return true;
  }
  var iv = setInterval(function () { if (hook()) clearInterval(iv); }, 250);
})();
/* ===== الاعتماد باستثناء باختيار البديل، وتعديل مبلغ الطلب المنتظر (الواجهة) ===== */
(function () {
  'use strict';
  var css = '.wp-q{--wg:#17603d;--wr:#8a97ad;--wl:#cfe8da;--ws:#c0392b;--wo:#c98a1b;display:block!important;padding-bottom:0!important}.wp-q>*{margin-bottom:0!important}.wp-q [hidden]{display:none!important}' +
    '.sheet:has(.wp-q){background:linear-gradient(var(--surface),var(--surface)),var(--bg,#fff)!important}.wp-q .lbl{margin-bottom:7px!important}' +
    '.wp-hero{border-radius:18px;padding:14px 18px;margin-bottom:10px!important;color:#fff;background:radial-gradient(120% 140% at 0 0,#12504f 0,transparent 55%),linear-gradient(135deg,#0b1d3a,#122c55)}.wp-hero small{font-size:12.5px;color:#c4d2e6}.wp-hero div{font-size:30px;font-weight:800;line-height:1.15;margin-top:2px}.wp-hero span{font-size:14px;font-weight:600;color:#c4d2e6}' +
    '.wp-mz{background:var(--surface-2);border-radius:16px;padding:13px 14px 12px}.wp-mz .t{display:flex;justify-content:space-between;gap:8px;font-size:13px;margin-bottom:9px}.wp-mz .ok{color:var(--ok)}.wp-mz .no{color:var(--t-rink,#b3261e)}.wp-mz .am{color:var(--t-wink,#7a4f0e)}' +
    '.wp-mz .b{display:flex;height:16px;border-radius:8px;overflow:hidden;gap:2px;background:var(--line)}.wp-mz .b i{display:block;height:100%;min-width:3px}.wp-mz i.r{background:var(--wr)}.wp-mz i.g{background:var(--wg)}.wp-mz i.l{background:var(--wl)}.wp-mz i.s{background:repeating-linear-gradient(135deg,var(--ws) 0 5px,#dd8177 5px 9px)}.wp-mz i.o{background:var(--wo)}' +
    '.wp-mz .lg{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:11px;font-size:12px;color:var(--ink-3)}.wp-mz .lg b{display:block;color:var(--ink);font-size:14.5px;margin-top:2px}.wp-mz .lg span::before{content:"";display:inline-block;width:8px;height:8px;border-radius:3px;margin-inline-end:5px;background:var(--wr)}.wp-mz .lg .g::before{background:var(--wg)}.wp-mz .lg .l::before{background:var(--wl)}.wp-mz .lg .s::before{background:var(--ws)}.wp-mz .lg .o::before{background:var(--wo)}' +
    '.wp-sg{display:grid;grid-template-columns:1fr 1fr;background:var(--surface-2);border-radius:13px;padding:4px;margin-top:14px}.wp-sg button{font:inherit;font-size:13.5px;font-weight:700;min-height:42px;border:0;border-radius:10px;background:none;color:var(--ink-3);cursor:pointer}.wp-sg .on{background:var(--surface);color:var(--ink);box-shadow:0 1px 4px rgba(10,25,50,.16)}' +
    '.wp-hd{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:12px 0 0;font-size:14px;font-weight:700}.wp-hd button{font:inherit;font-size:12.5px;border:0;background:none;color:var(--accent);text-decoration:underline;text-underline-offset:3px;padding:8px 0;cursor:pointer;flex:none}' +
    '.wp-r{font:inherit;color:inherit;text-align:start;width:100%;background:none;border:0;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:12px;padding:10px 2px;cursor:pointer}.wp-r .c{width:24px;height:24px;border-radius:7px;border:2px solid var(--line-2);flex:none;color:#fff;font-size:14px;display:flex;align-items:center;justify-content:center;box-sizing:border-box}.wp-r.on .c{background:var(--wg);border-color:var(--wg)}.wp-r .n{flex:1;min-width:0}.wp-r .n b{display:block;font-size:14.5px;overflow-wrap:anywhere}.wp-r .n small{font-size:12px;color:var(--ink-3)}.wp-r .m{font-weight:700;font-size:15px;flex:none}.wp-r.on .m{color:var(--ok)}.wp-r.dis{opacity:.5;cursor:default}' +
    '.wp-q button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}' +
    '.wp-ft{position:sticky;bottom:calc(-1*var(--wpb,32px));z-index:2;margin:14px -20px 0;padding:12px 20px 16px;border-radius:0 0 14px 14px;border-top:1px solid var(--line);background:linear-gradient(var(--surface),var(--surface)),var(--bg,#fff)}.wp-ft .w{font-size:12.5px;color:var(--ink-3);margin:-5px 0 10px;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.wp-ft .w:empty{display:none}.wp-ft .r{display:flex;justify-content:space-between;gap:8px;font-size:13px;margin-bottom:10px}.wp-ft .r:empty{display:none}.wp-ft .btn{width:100%;justify-content:center;padding:14px;font-size:15px}' +
    '.wp-big{display:block;border:2px solid var(--accent);border-radius:16px;padding:11px 16px;margin-top:14px;cursor:text}.wp-big small{font-size:12.5px;color:var(--ink-3)}.wp-big .v{display:flex;align-items:baseline;gap:10px}.wp-big input{font:inherit;font-size:30px!important;line-height:1.3;height:auto!important;min-height:0!important;box-shadow:none!important;font-weight:800;flex:1;min-width:0;width:0;border:0;outline:0;background:none;color:var(--ink);padding:0;text-align:right;direction:ltr}.wp-big s{font-size:14px;color:var(--ink-3)}' +
    '.wp-ch{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.wp-ch button{font:inherit;font-size:13px;font-weight:600;border:1.5px solid var(--line-2);background:none;color:var(--ink);border-radius:20px;padding:8px 13px;cursor:pointer}.wp-ch .on{border-color:var(--ok);background:var(--t-ob,#eaf6ef);color:var(--t-oink,#17603d)}' +
    '.wp-ef{margin-top:12px;font-size:13.5px;padding:11px 13px;border-radius:13px;line-height:1.7}.wp-ef.ok{background:var(--t-ob,#eaf6ef);color:var(--t-oink,#17603d)}.wp-ef.wt{background:var(--t-wb,#fff7e8);color:var(--t-wink,#7a4f0e)}.wp-ef.bad{background:var(--t-rb,#fdecea);color:var(--t-rink,#b3261e)}' +
    '.wt-box .wp-edit{border:1.5px solid var(--accent);color:var(--accent);background:var(--accent-soft)}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function W() { try { return ST().WAIT || 'بانتظار الرصيد'; } catch (e) { return 'بانتظار الرصيد'; } }
  function R() { try { return role(); } catch (e) { return ''; } }
  function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function net(t) { return r2(t.netAmount || t.amount); }
  function num(v) {
    var s = String(v == null ? '' : v).replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 1632; }).replace(/[۰-۹]/g, function (c) { return c.charCodeAt(0) - 1776; }).replace(/٫/g, '.').replace(/[,،٬\s]/g, '');
    return /^\d+(\.\d+)?$|^\.\d+$/.test(s) ? r2(s) : NaN;
  }
  /* بعد الفشل (تغيّر من جهاز آخر مثلاً) تُحدَّث البيانات وتُعاد الشاشة على الوضع الحقيقي */
  async function act(btn, fn, args, okMsg, id, again) {
    busy(btn, true);
    try { await call.apply(null, [fn, S.token].concat(args)); toast(okMsg); await loadData(true); openDetails(id); }
    catch (er) { toast(er.message || String(er), true); try { await loadData(true); } catch (e) {} var t = (S.data || []).find(function (x) { return x.id === id; }); if (t && t.status === W() && again) again(t); else openDetails(id); }
  }
  function mn(v) { try { return money(v); } catch (e) { return r2(v).toFixed(2); } }
  function dm(v) { try { var d = new Date(v); return isNaN(d) ? '' : d.getDate() + '/' + (d.getMonth() + 1); } catch (e) { return ''; } }
  function balOf(b) { var x = (S.bal || {})[b]; return x && x.at !== '' && x.amount != null ? Number(x.amount) || 0 : null; }
  function reserved(b) { var n = ST(); return (S.data || []).filter(function (t) { return t.branch === b && !t.shareOnly && [n.APPR, n.NEW, n.PROC].indexOf(t.status) >= 0; }).reduce(function (s, t) { return s + net(t); }, 0); }
  function availOf(b) { var v = balOf(b); return v === null ? null : r2(v - reserved(b)); }
  var RANK = ['ضروري', 'مستعجل', 'تصفية', 'كاش', 'خصم تعجيل', 'مستحق'];
  function today() { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function late(t) { return t.reason === 'متأخرات' || (/^\d{4}-\d{2}-\d{2}$/.test(String(t.dueDate || '')) && String(t.dueDate) < today()); }
  function key(t) {
    var ti = ((S.C && S.C.TIMINGS) || []).indexOf(t.timing), ri = RANK.indexOf(t.reason);
    return [t.balTop ? 0 : 1, t.balTop ? -(ts(t.balTop) || 0) : 0, late(t) ? 0 : 1, ti < 0 ? 9 : ti, ri < 0 ? 9 : ri, ts(t.createdAt) || 0, String(t.id || '~')];
  }
  function cmp(a, b) { var x = key(a), y = key(b); for (var i = 0; i < x.length; i++) { if (x[i] < y[i]) return -1; if (x[i] > y[i]) return 1; } return 0; }
  /* هل يُعتمد الطلب لو صار مبلغه v (نفس ترتيب المحرك) */
  function fitsWith(t, v) {
    var bal = balOf(t.branch); if (bal === null) return null;
    var c = Object.assign({}, t, { amount: v, netAmount: v }), avail = availOf(t.branch), stop = false, ok = false;
    var q = (S.data || []).filter(function (x) { return x.status === W() && !x.shareOnly && x.branch === t.branch && x.balHold !== '1' && x.id !== t.id; }).concat([c]).sort(cmp);
    q.forEach(function (x) { var n = net(x), f = !stop && n <= avail + 0.005; if (f) { avail -= n; if (x === c) ok = true; } else if (!(n > bal + 0.005)) stop = true; });
    return ok;
  }
  function needsAp(t, v) { var a = (S.settings || {}).approval; return !!a && !!a.on && (v >= (Number(a.min) || 0) || (a.newAcct && (t.newVendor === 'نعم' || t.acctNew === 'نعم'))); }
  function cntTxt(n) { return n === 1 ? 'حوالة واحدة' : n === 2 ? 'حوالتان' : n <= 10 ? n + ' حوالات' : n + ' حوالة'; }
  function cntAcc(n) { return n === 2 ? 'حوالتين' : cntTxt(n); }
  /* شريط رصيد الفرع: المحجوز لغيره، هذا الطلب، والباقي أو الناقص */
  function gauge(g) {
    if (g.bal === null || g.bal === undefined) return '<div class="wp-mz"><div class="t"><b>لا يوجد رصيد مسجّل لهذا الفرع</b></div></div>';
    var res = Math.max(0, g.reserved), sh = Math.max(0, g.short), cov = Math.max(0, g.need - sh), left = Math.max(0, g.left), tot = res + g.need + left || 1;
    var seg = function (v, c) { return v > 0.005 ? '<i class="' + c + '" style="width:' + (v / tot * 100).toFixed(2) + '%"></i>' : ''; };
    return '<div class="wp-mz"><div class="t"><b>' + g.title + '</b><b class="' + (sh > 0.005 ? (g.over ? 'am' : 'no') : 'ok') + '">' + (sh > 0.005 ? (g.over ? 'فوق الرصيد' : 'لا يغطي الطلب') : 'يغطي الطلب ✓') + '</b></div>' +
      '<div class="b">' + seg(res, 'r') + seg(cov, 'g') + seg(sh, g.over ? 'o' : 's') + seg(left, 'l') + '</div>' +
      '<div class="lg"><div><span class="r">محجوز لغيره</span><b class="num">' + mn(res) + '</b></div><div><span class="g">هذا الطلب</span><b class="num">' + mn(g.need) + '</b></div>' +
      (sh > 0.005 ? '<div><span class="' + (g.over ? 'o' : 's') + '">' + (g.over ? 'فوق الرصيد' : 'ينقص') + '</span><b class="num">' + mn(sh) + '</b></div>' : '<div><span class="l">يبقى</span><b class="num">' + mn(left) + '</b></div>') + '</div></div>';
  }
  /* أقل مجموع يغطي الناقص، ثم أقل عدد حوالات */
  function nearest(am, short) {
    var n = am.length, c = am.map(function (v) { return Math.round(v * 100); }), need = Math.round(short * 100), i;
    if (c.reduce(function (s, v) { return s + v; }, 0) < need) return null;
    if (n <= 18) {
      var best = 0, bs = Infinity, bn = 99, sum = new Float64Array(1 << n), cnt = new Uint8Array(1 << n);
      for (var m = 1; m < (1 << n); m++) {
        var low = m & -m, k = 31 - Math.clz32(low); sum[m] = sum[m ^ low] + c[k]; cnt[m] = cnt[m ^ low] + 1;
        if (sum[m] >= need && (sum[m] < bs || (sum[m] === bs && cnt[m] < bn))) { best = m; bs = sum[m]; bn = cnt[m]; }
      }
      var o = []; for (i = 0; i < n; i++) if (best & (1 << i)) o.push(i); return o;
    }
    var ord = c.map(function (v, x) { return x; }).sort(function (a, b) { return c[b] - c[a]; }), one = null, pick = [], s = 0;
    ord.forEach(function (x) { if (c[x] >= need) one = x; });
    for (i = 0; i < ord.length && s < need; i++) if (c[ord[i]] <= need - s || i === ord.length - 1) { pick.push(ord[i]); s += c[ord[i]]; }
    if (s < need) for (i = ord.length - 1; i >= 0 && s < need; i--) if (pick.indexOf(ord[i]) < 0) { pick.push(ord[i]); s += c[ord[i]]; }
    pick.slice().sort(function (a, b) { return c[b] - c[a]; }).forEach(function (x) { if (s - c[x] >= need) { pick.splice(pick.indexOf(x), 1); s -= c[x]; } });
    var bst = one !== null && c[one] <= s ? [one] : pick, bv = bst.reduce(function (q, x) { return q + c[x]; }, 0);
    var sm = ord.slice(-18), sub = nearest(sm.map(function (x) { return am[x]; }), short);
    if (sub) { var sv = sub.reduce(function (q, k2) { return q + c[sm[k2]]; }, 0); if (sv < bv) return sub.map(function (k2) { return sm[k2]; }); }
    return bst;
  }
  function frame(t, title) {
    try { var md = document.getElementById('modal'), hd = md.hidden; md.hidden = false; md.style.setProperty('--wpb', getComputedStyle(md).paddingBottom); md.hidden = hd; } catch (e) {}
    return '<div class="sh-head"><div><h3>' + title + '</h3><div class="m">' + esc(t.vendorName) + ' · ' + esc(t.branch) + '</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>';
  }

  /* شاشة الاعتماد: باستثناء (باختيار البديل) أو رغم الرصيد لمن يملكها */
  async function approve(t, mode) {
    var r = R(), off = r === 'officer' || r === 'admin';
    openModal(frame(t, 'اعتماد الطلب') + '<div class="sh-body"><div class="hint" style="padding:26px 0;text-align:center">جارٍ تحميل حوالات الفرع…</div></div>', true);
    var info;
    try { info = await call('balPickInfo', S.token, t.id); }
    catch (er) { toast(er.message || String(er), true); try { await loadData(true); } catch (e) {} return openDetails(t.id); }
    var sh = document.getElementById('sheet'); if (!sh || document.getElementById('modal').hidden) return;
    var cand = info.cand, sel = {}, force = off && mode === 'f', open = info.avail === null, fits = open || info.short <= 0.005;
    var most = r2(cand.reduce(function (s, c) { return s + Number(c.amount); }, 0)), never = !fits && most + 0.005 < info.short;
    var row = function (c, i) {
      var lock = i < 0, tag = lock ? 'div' : 'button';
      return '<' + tag + (lock ? '' : ' type="button" role="checkbox" aria-checked="false" data-wi="' + i + '"') + ' class="wp-r' + (lock ? ' dis' : '') + '"><span class="c"></span><span class="n"><b>' + esc(c.vendorName) + '</b><small>' + (lock ? esc(c.why) : esc(c.reason || '') + (c.createdAt ? '، رُفع ' + dm(c.createdAt) : '')) + '</small></span><span class="m num">' + mn(c.amount) + '</span></' + tag + '>';
    };
    var list = cand.map(row).join('') + info.locked.map(function (c) { return row(c, -1); }).join('');
    openModal(frame(t, 'اعتماد الطلب') + '<div class="sh-body wp-q"><div class="wp-hero"><small>مبلغ الطلب</small><div class="num">' + mn(info.need) + ' <span>ر.س</span></div></div>' +
      '<div id="wpG"></div>' +
      (off ? '<div class="wp-sg" role="tablist"><button type="button" data-wo="x">باستثناء</button><button type="button" data-wo="f">رغم الرصيد</button></div>' : '') +
      '<div id="wpX">' + (fits ? '<div class="wp-ef ok">الرصيد يغطي الطلب، فيُعتمد مباشرة ولا يرجع أي طلب للانتظار.</div>' :
        (never ? '<div class="wp-ef bad">' + (cand.length ? 'لا يكفي حتى لو رجعت كل الحوالات.' : 'لا توجد حوالات معتمدة لم يبدأ تحويلها حتى ترجع بدلاً منه.') + (off ? ' خفّض المبلغ أو اعتمده رغم الرصيد.' : ' خفّض المبلغ أو اطلب اعتماده من مسؤول التحويلات.') + '</div>' : '') +
        (list ? '<div class="wp-hd"><span>ما الذي يرجع للانتظار بدلاً منه؟</span>' + (never || !cand.length ? '' : '<button type="button" id="wpNr">أقرب اختيار يكفي</button>') + '</div><div>' + list + '</div>' : '')) + '</div>' +
      '<div id="wpF" hidden><div class="wp-ef wt">يُعتمد فوق رصيد الفرع كما هو، ولا يرجع أي طلب للانتظار.</div></div>' +
      '<div class="wp-ft"><div class="r" id="wpSum"></div><div class="w" id="wpNm"></div><button class="btn primary" id="wpOk" type="button"></button></div></div>', true);
    sh = document.getElementById('sheet');
    var ok = sh.querySelector('#wpOk'), sum = sh.querySelector('#wpSum'), G = sh.querySelector('#wpG');
    var ids = function () { return Object.keys(sel).filter(function (i) { return sel[i]; }); };
    var draw = function () {
      var l = force ? [] : ids(), tot = r2(l.reduce(function (s, i) { return s + Number(cand[i].amount); }, 0)), sh1 = r2(Math.max(0, info.short - tot));
      G.innerHTML = gauge({ title: l.length ? 'رصيد الفرع بعد اختيارك' : 'رصيد الفرع', bal: info.balance, reserved: open ? 0 : r2(info.balance - info.avail - tot), need: info.need, short: sh1, left: open ? 0 : r2(Math.max(0, info.avail) + tot - info.need), over: force });
      sh.querySelector('#wpNm').textContent = l.map(function (i) { return cand[i].vendorName; }).join('، ');
      sh.querySelector('#wpX').hidden = force; sh.querySelector('#wpF').hidden = !force;
      sh.querySelectorAll('[data-wo]').forEach(function (z) { var on = (z.dataset.wo === 'f') === force; z.classList.toggle('on', on); z.setAttribute('aria-selected', on); });
      sh.querySelectorAll('[data-wi]').forEach(function (z) { var on = !!sel[z.dataset.wi]; z.classList.toggle('on', on); z.setAttribute('aria-checked', on); z.querySelector('.c').textContent = on ? '✓' : ''; });
      if (force) { sum.innerHTML = open ? '' : '<span>' + (fits ? 'الرصيد يغطي الطلب أصلاً' : 'يتجاوز رصيد الفرع بـ') + '</span><b class="num">' + (fits ? '' : mn(info.short)) + '</b>'; ok.disabled = false; ok.textContent = 'اعتماد ' + mn(info.need) + ' رغم الرصيد'; return; }
      if (fits) { sum.innerHTML = ''; ok.disabled = false; ok.textContent = 'اعتماد ' + mn(info.need); return; }
      var enough = tot + 0.005 >= info.short;
      sum.innerHTML = '<span>يرجع للانتظار: <b>' + (l.length ? cntTxt(l.length) : 'لا شيء') + '</b></span><b class="num">' + mn(tot) + ' من ' + mn(info.short) + '</b>';
      ok.disabled = !enough;
      ok.textContent = enough ? 'اعتماد ' + mn(info.need) + ' وإرجاع ' + cntAcc(l.length) : (l.length ? 'ينقص ' + mn(sh1) : 'حدد ما يرجع للانتظار');
    };
    sh.querySelectorAll('[data-wo]').forEach(function (o) { o.onclick = function () { force = o.dataset.wo === 'f'; draw(); }; });
    sh.querySelectorAll('[data-wi]').forEach(function (z) { z.onclick = function () { sel[z.dataset.wi] = !sel[z.dataset.wi]; draw(); }; });
    var nr = sh.querySelector('#wpNr');
    if (nr) nr.onclick = function () { var p = nearest(cand.map(function (c) { return Number(c.amount); }), info.short); sel = {}; (p || []).forEach(function (i) { sel[i] = true; }); draw(); };
    draw();
    ok.onclick = function () {
      var again = function (x) { approve(x, force ? 'f' : 'x'); };
      if (force) return act(ok, 'releaseWaiting', [[t.id], info.need], 'اعتُمد الطلب رغم الرصيد وانتقل للتحويل', t.id, again);
      var p = fits ? [] : ids().map(function (i) { return cand[i].id; });
      act(ok, 'balExcept', [t.id, { pick: p, seen: info.need }], p.length ? 'اعتُمد الطلب ورجع للانتظار: ' + cntTxt(p.length) : 'اعتُمد الطلب كاستثناء', t.id, again);
    };
  }
  function choice(t) { approve(t, 'x'); }
  function picker(t) { approve(t, 'x'); }

  /* شاشة تعديل المبلغ */
  function editAmt(t) {
    var cur = r2(t.amount), av = availOf(t.branch), bal = balOf(t.branch), chips = [];
    if (av !== null && av > 0.005 && Math.abs(av - cur) > 0.005) chips.push(['على قدر المتاح', av]);
    if (cur >= 1) chips.push(['النصف', r2(cur / 2)]);
    chips.push(['المبلغ الحالي', cur]);
    openModal(frame(t, 'تعديل المبلغ') + '<div class="sh-body wp-q"><div id="wpG"></div>' +
      '<label class="wp-big" for="wpA"><small>المبلغ الجديد</small><span class="v"><input class="num" id="wpA" type="text" inputmode="decimal" autocomplete="off" maxlength="16" value="' + mn(cur) + '"><s class="num" hidden>' + mn(cur) + '</s></span></label>' +
      '<div class="wp-ch">' + chips.map(function (c) { return '<button type="button" data-wc="' + c[1] + '">' + c[0] + '</button>'; }).join('') + '</div>' +
      '<label class="lbl" for="wpN" style="margin-top:14px">سبب التعديل</label><input class="field" id="wpN" maxlength="200">' +
      '<div class="wp-ef" id="wpE" hidden></div><div id="wpD"></div>' +
      '<div class="wp-ft"><div class="r" id="wpSum"></div><button class="btn primary" id="wpSv" type="button" disabled></button></div></div>', true);
    var p = document.getElementById('sheet'), a = p.querySelector('#wpA'), ef = p.querySelector('#wpE'), sv = p.querySelector('#wpSv'), G = p.querySelector('#wpG'), dbox = p.querySelector('#wpD'), sum = p.querySelector('#wpSum'), old = p.querySelector('.v s'), force = false;
    var upd = function () {
      var v = num(a.value), good = v > 0, same = good && Math.abs(v - cur) < 0.005, need = good ? v : cur, msg = '', cls = 'wt', now = false;
      G.innerHTML = gauge({ title: same || !good ? 'رصيد الفرع' : 'رصيد الفرع بعد التعديل', bal: bal, reserved: bal === null ? 0 : r2(bal - av), need: need, short: av === null ? 0 : r2(Math.max(0, need - Math.max(0, av))), left: av === null ? 0 : r2(Math.max(0, av) - need) });
      old.hidden = !good || same;
      p.querySelectorAll('[data-wc]').forEach(function (z) { z.classList.toggle('on', good && Math.abs(Number(z.dataset.wc) - v) < 0.005); });
      if (!good) { cls = 'bad'; msg = 'اكتب مبلغاً صحيحاً أكبر من صفر.'; }
      else if (!same) {
        if (R() !== 'admin' && v > cur && needsAp(t, v)) msg = 'المبلغ الجديد يحتاج اعتماد الإدارة، فينتقل الطلب إلى «بانتظار الاعتماد».';
        else if (t.balHold === '1') msg = 'الطلب مؤجل، فيبقى في الانتظار حتى تعيده للترتيب.';
        else {
          var f = fitsWith(t, v);
          if (f === true) { cls = 'ok'; now = true; msg = 'يُعتمد مباشرة بعد الحفظ وينتقل لمسؤول التحويلات.'; }
          else if (f === false) msg = av !== null && v <= av + 0.005 ? 'الرصيد يغطيه، لكن قبله في الترتيب طلب أهم، فيبقى حتى يأتي دوره. للاعتماد الآن استخدم الاستثناء.' : 'يبقى في الانتظار بترتيبه، ويُحوَّل تلقائياً عند توفر الرصيد.';
        }
      }
      ef.hidden = !msg; ef.className = 'wp-ef ' + cls; ef.textContent = msg;
      sum.innerHTML = good && !same ? '<span>' + (v > cur ? 'الزيادة' : 'التخفيض') + '</span><b class="num">' + mn(Math.abs(r2(v - cur))) + ' ر.س</b>' : '';
      sv.disabled = !good || same;
      sv.textContent = !good || same ? 'اكتب المبلغ الجديد' : force ? 'حفظ رغم التكرار' : 'حفظ ' + mn(v) + (now ? ' واعتماد الطلب' : '');
    };
    var changed = function () { force = false; dbox.innerHTML = ''; upd(); };
    a.oninput = changed;
    a.onblur = function () { var v = num(a.value); if (v > 0) a.value = mn(v); };
    p.querySelectorAll('[data-wc]').forEach(function (z) { z.onclick = function () { a.value = mn(Number(z.dataset.wc)); changed(); }; });
    upd();
    try { if (!('ontouchstart' in window)) { a.focus(); a.select(); } else a.onfocus = function () { setTimeout(function () { try { a.select(); } catch (e) {} }, 0); }; } catch (e) {}
    sv.onclick = async function () {
      var v = num(a.value), why = p.querySelector('#wpN').value.trim();
      if (force && why.length < 5) { toast('اكتب سبب التعديل حتى يُحفظ رغم التكرار.', true); p.querySelector('#wpN').focus(); return; }
      busy(sv, true);
      try {
        var q = await call('balAmount', S.token, t.id, v, why, { seen: cur, force: force });
        if (!q.ok && q.dup) {
          busy(sv, false); force = true; upd();
          dbox.innerHTML = '<div class="wp-ef bad"><b>تنبيه تكرار:</b> يوجد لنفس المورد طلب آخر بنفس المبلغ' + q.dup.slice(0, 3).map(function (d) { return '<br>' + esc(d.id) + ' · <b class="num">' + mn(d.amount) + '</b> · ' + esc(d.status) + (d.createdAt ? ' · ' + dm(d.createdAt) : ''); }).join('') + '<br>تأكد أنها ليست نفس الحوالة، ثم اكتب السبب واحفظ.</div>';
          try { dbox.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
          return;
        }
        toast(q.status === ST().NEW ? 'عُدّل المبلغ واعتُمد الطلب' : 'عُدّل مبلغ الطلب'); await loadData(true); openDetails(t.id);
      } catch (er) { toast(er.message || String(er), true); try { await loadData(true); } catch (e) {} openDetails(t.id); }
    };
  }

  function enhance(id) {
    var t = (S.data || []).find(function (x) { return x.id === id; }), sh = document.getElementById('sheet');
    if (!t || !sh || t.status !== W()) return;
    var box = sh.querySelector('.wt-box'); if (!box || box._wp) return; box._wp = 1;
    var acts = box.querySelector('.acts'); if (!acts) return;
    var r = R(), off = r === 'officer' || r === 'admin', g = box.querySelector('#wtGo'), x = box.querySelector('#wtX');
    var first = null;
    if (off) {
      if (g) g.style.display = 'none';
      if (x) x.style.display = 'none';
      first = document.createElement('button'); first.type = 'button'; first.className = 'btn primary sm'; first.id = 'wpAp'; first.textContent = 'اعتماد';
      first.onclick = function () { choice(t); };
      acts.insertBefore(first, acts.firstChild);
    } else if (x) {
      x.textContent = 'اعتماد باستثناء'; x.className = 'btn primary sm';
      x.onclick = function () { picker(t, false); };
      first = x;
    }
    var canEdit = off || (r === 'branch' && !!x);
    if (canEdit) {
      var e = document.createElement('button'); e.type = 'button'; e.className = 'btn sm wp-edit'; e.id = 'wpEd'; e.textContent = '✎ تعديل المبلغ';
      e.onclick = function () { editAmt(t); };
      if (first && first.nextSibling) acts.insertBefore(e, first.nextSibling); else acts.appendChild(e);
    }
  }
  function wrap() {
    if (typeof window.openDetails !== 'function') return false;
    if (window.openDetails._wp) return true;
    var d0 = window.openDetails;
    window.openDetails = function (id) { var r = d0.apply(this, arguments); setTimeout(function () { try { enhance(id); } catch (e) {} }, 0); return r; };
    window.openDetails._wp = 1;
    return true;
  }
  if (!wrap()) { var n = 0, iv = setInterval(function () { if (wrap() || ++n > 80) clearInterval(iv); }, 250); }
  window.tammWp = { choice: choice, picker: picker, fitsWith: fitsWith, nearest: nearest, edit: editAmt };
})();
/* ===== رفع كشف على الكمبيوتر: الجدول يتسع لعرض الشاشة بدون شريط سحب أفقي ===== */
(function () {
  var T = '.gwrap>table.grid', G = T + ':has(thead th:nth-child(11)) th', W = function (p, a) { return a.map(function (w, i) { return p + ':nth-child(' + (i + 2) + '){width:' + w + '%}'; }).join(''); };
  var C = '@media (min-width:721px){' +
    T + '{min-width:0!important;width:100%!important;table-layout:fixed}' +
    T + ' th{min-width:0!important;white-space:normal!important;line-height:1.3}' +
    T + ' th:first-child{width:30px}' + T + ' th:last-child{width:30px}' +
    /* المورد، المبلغ، السبب، البنك، الحساب، ملاحظات، خصم، الفاتورة */
    W(T + ' th', [22, 10, 9, 11, 20, 10, 6]) +
    /* ومعها المجموعة في الأخير */
    W(G, [19, 9, 9, 10, 20, 9, 5, 8]) +
    T + ' input,' + T + ' select{min-width:0!important;width:100%!important;text-overflow:ellipsis}' +
    T + ' select.gsel{min-width:0!important}' +
    T + ' .ibn{font-size:11.5px;letter-spacing:-.3px;padding-inline:3px}' +
    T + ' td.bk{white-space:normal!important}' + T + ' td.bk .tag{font-size:10.5px;padding:2px 6px}' +
    '}';
  var st = document.createElement('style'); st.id = 'tammGridFit'; st.textContent = C; document.head.appendChild(st);
})();
/* ===== شكل الكشف الموحّد: رفع الكشف والطلبات والحوالات بنفس ترتيب الكشف المطبوع وحجم خلاياه ===== */
(function () {
  'use strict';
  var mq = window.matchMedia('(min-width:900px)');
  function el(id) { return document.getElementById(id); }
  function mn(v) { return money(Number(v) || 0); }
  function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function balOf(b) { var x = (S.bal || {})[b]; return x && x.at !== '' && x.amount != null ? r2(x.amount) : null; }
  function cnt(n) { return n === 0 ? 'لا حوالات' : n === 1 ? 'حوالة واحدة' : n === 2 ? 'حوالتان' : n <= 10 ? n + ' حوالات' : n + ' حوالة'; }
  function paint(node, b) { var c = brColor(b); node.style.setProperty('--kc', c[0]); node.style.setProperty('--kt', c[1]); node.classList.add('k-br'); }
  function balHtml(b, lab) { var v = balOf(b); return v === null ? '' : '<span class="k-bal">' + (lab || 'رصيد الفرع الآن') + ' <b class="num">' + mn(v) + '</b> ر.س</span>'; }

  /* ---------- الطلبات ---------- */
  function band(sec, b) {
    var h = sec.querySelector(':scope > .brh'); if (!h) return;
    paint(sec, b); h.classList.add('k-band');
    var nm = h.querySelector('b'); if (nm && !nm.classList.contains('k-n')) { nm.textContent = b; nm.classList.add('k-n'); }
    var old = h.querySelector('.k-bal'), html = balHtml(b); if (old) old.remove();
    if (html && nm) nm.insertAdjacentHTML('afterend', html);
    var p = h.querySelector('[data-bpdf]'); if (p && p.textContent === 'PDF') p.textContent = 'طباعة الكشف PDF';
  }
  function headRow(h) {
    if (h.__k) return; h.__k = 1; h.classList.add('k-row');
    var sp = [].slice.call(h.children), cls = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
    sp.forEach(function (x, i) { if (cls[i]) x.classList.add(cls[i]); });
    if (sp[2]) sp[2].textContent = 'المبلغ';
    h.insertAdjacentHTML('beforeend', '<span class="k-no">م</span><span class="k-id">رقم الطلب</span><span class="k-bk">البنك</span><span class="k-ac">رقم الحساب / الآيبان</span>');
  }
  function row(r, n) {
    var t = (S.data || []).find(function (x) { return x.id === r.dataset.id; }); if (!t) return;
    var no = r.querySelector('.k-no');
    if (r.__k) { if (no) no.textContent = n; return; }
    r.__k = 1; r.classList.add('k-row'); if (t.shareOnly) r.classList.add('k-share');
    var s = ST(), c1 = r.querySelector('.c1'), c6 = r.querySelector('.c6'), c5 = r.querySelector('.c5');
    var by = byShow() && !t.shareOnly ? t.createdByName || '' : '', late = isOverdue(t), paid = t.status === s.PAID || t.status === s.DONE;
    var age = c5 ? c5.textContent.trim() : '';
    if (mq.matches) {
      var sub = [arOfT(t), t.invoiceRef ? 'فاتورة ' + t.invoiceRef : '', t.groupId ? 'مركزي ' + t.groupId : ''].filter(Boolean).join(' · ');
      var tg = [];
      r.querySelectorAll('.c3 .tag').forEach(function (x, i) { if (i) tg.push(x); });
      var mg = c1.querySelector('.tag.mgr'); if (mg) tg.push(mg);
      if (sub) c1.insertAdjacentHTML('beforeend', '<div class="k-sub">' + esc(sub) + '</div>');
      if (tg.length) { var tw = document.createElement('span'); tw.className = 'k-tg'; tg.forEach(function (x) { tw.appendChild(x); }); c1.appendChild(tw); c1.classList.add('k-has'); }
      var id = document.createElement('div'); id.className = 'k-id';
      id.innerHTML = '<b class="num">' + esc(t.id) + '</b><small class="' + (late ? 'late' : paid ? 'paid' : '') + '">' + esc(late ? age : paid ? (t.status === s.DONE ? 'مؤكد ' : 'حُوّل ') + String(t.transferDate || '').slice(0, 10) : by) + '</small>';
      if (c6) { id.appendChild(c6); if (t.status !== s.NEW && !paid) { c6.classList.add('k-on'); id.querySelector('small').remove(); } }
      r.appendChild(id);
      r.insertAdjacentHTML('beforeend', '<div class="k-no num">' + n + '</div><div class="k-bk">' + esc(bankName(t.iban)) + '</div><div class="k-ac num" dir="ltr">' + esc(groupIban(t.iban || '')) + '</div>');
      r.title = [t.vendorName, t.status, by ? 'رفعه ' + by : '', age].filter(Boolean).join(' · ');
    } else if (t.iban) r.insertAdjacentHTML('beforeend', '<div class="k-acm"><span class="num" dir="ltr">' + esc(groupIban(t.iban)) + '</span><span>' + esc(bankName(t.iban)) + '</span></div>');
  }
  function requests() {
    var L = el('list'); if (!L || !L.querySelector('.row')) return;
    L.classList.add('k-list');
    L.querySelectorAll('.brsec').forEach(function (sec, i) {
      var g = (S._secs || [])[i]; if (!g) return;
      band(sec, g.branch);
      sec.querySelectorAll('.lhead').forEach(headRow);
      sec.querySelectorAll('.row').forEach(function (r, k) { row(r, k + 1); });
      if (!sec.querySelector('.k-tot')) {
        var d = document.createElement('div'); d.className = 'k-tot'; d.innerHTML = '<span>الإجمالي</span><b class="num">' + mn(g.rows.reduce(function (a, t) { return a + netOf(t); }, 0)) + '</b>';
        sec.appendChild(d);
      }
    });
    if (!L.querySelector('.brsec')) {
      var first = L.querySelector('.row'), t0 = (S.data || []).find(function (x) { return x.id === first.dataset.id; });
      if (t0) paint(L, t0.branch);
      L.querySelectorAll('.lhead').forEach(headRow);
      L.querySelectorAll('.row').forEach(function (r, k) { row(r, k + 1); });
      if (t0 && !L.querySelector('.k-band')) {
        var all = filtered().filter(function (t) { return !S.f.day || String(t.createdAt).slice(0, 10) === S.f.day; }), h = document.createElement('div');
        h.className = 'brh k-band';
        h.innerHTML = '<span class="brh-m num">' + all.length + ' طلب · ' + mn(all.reduce(function (a, t) { return a + netOf(t); }, 0)) + ' ر.س</span><b class="k-n">' + esc(t0.branch) + '</b>' + balHtml(t0.branch) + '<span class="brh-a"><button class="brb" type="button">طباعة الكشف PDF</button></span>';
        h.querySelector('.brb').onclick = function () { exportPdf(all, this); };
        L.insertBefore(h, L.firstChild);
      }
    }
  }

  /* ---------- رفع الكشف ---------- */
  function gridBand() {
    var w = document.querySelector('#view .gwrap'); if (!w || !S.grid) return;
    var b = role() === 'branch' && oneBr() ? S.user.branch : S.gridBranch || (el('gBranch') || {}).value; if (!b) return;
    var d = el('kGb'); if (!d) { d = document.createElement('div'); d.id = 'kGb'; d.className = 'brh k-band'; w.parentNode.insertBefore(d, w); }
    paint(d, b); paint(w, b); w.classList.add('k-gw');
    var f = S.grid.filter(rowFilled), tot = f.reduce(function (a, c) { return a + (rowInfo(c).amt || 0); }, 0);
    var h = '<b class="k-n">' + esc(b) + '</b>' + balHtml(b) + '<span class="brh-m num">' + (f.length ? cnt(f.length) + ' · ' + mn(tot) + ' ر.س' : '') + '</span>';
    if (d.__h !== h) { d.innerHTML = h; d.__h = h; }
  }

  /* ---------- الحوالات ---------- */
  var KEY = 'tamm_mv_group';
  function grouped() { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } }
  function setGrouped(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { setGrouped.v = v; } }
  function onMoves() { return S.view === 'moves' && S.mv && S.mv.cat === 'vendor'; }
  function brIx(b) { var i = ((S.settings || {}).branches || []).map(function (x) { return x.name; }).indexOf(b); return i < 0 ? 999 : i; }
  var ORD = ['المستفيد', 'المبلغ', 'النوع', '#bk', '#ac', 'ملاحظات البنك', 'الطلب', 'من فرع', 'رقم الحوالة', 'تاريخ الإيصال', '', 'للمورد'];
  var CLS = { 'المستفيد': 'km-n', 'المبلغ': 'km-a', 'النوع': 'km-r', '#bk': 'km-b', '#ac': 'km-c', 'ملاحظات البنك': 'km-t', 'الطلب': 'km-q', 'من فرع': 'km-f', 'رقم الحوالة': 'km-i', 'تاريخ الإيصال': 'km-d', '': 'km-x', 'للمورد': 'km-w' };
  /* الأعمدة الظاهرة فقط: المخفية لا تُحسب في عرض عنوان الفرع */
  function vis(tb) { return [].slice.call(tb.querySelector('thead tr').children).filter(function (x) { return getComputedStyle(x).display !== 'none'; }).length || 1; }
  function moves() {
    var box = el('mList'), tb = box && box.querySelector('table.tbl'); if (!tb || !onMoves()) return;
    var g = grouped(), all = null;
    toggle(g);
    if (!tb.__k) {
      tb.__k = 1; tb.classList.add('k-mv');
      var hr = tb.querySelector('thead tr'), H = [].slice.call(hr.children).filter(function (x) { return !x.classList.contains('ms-td'); }), nm = H.map(function (x) { return x.textContent.trim(); });
      if (mq.matches && nm.indexOf('المستفيد') >= 0 && !tb.closest('.cards')) {
        tb.classList.add('k-d');
        var lay = function (tr, cells, mk) {
          var by = {}; nm.forEach(function (n, i) { by[n] = cells[i]; });
          var f = document.createDocumentFragment(); f.appendChild(mk('#no'));
          ORD.forEach(function (n) { var c = n.charAt(0) === '#' ? mk(n) : by[n]; if (!c) return; c.classList.add(CLS[n]); f.appendChild(c); });
          tr.appendChild(f);
        };
        lay(hr, H, function (n) { var th = document.createElement('th'); th.textContent = n === '#no' ? 'م' : n === '#bk' ? 'البنك' : 'رقم الحساب / الآيبان'; th.className = n === '#no' ? 'km-o' : ''; return th; });
        H.forEach(function (x) { var t = x.textContent.trim(); if (t === 'المستفيد') x.textContent = 'المورد'; else if (t === 'النوع') x.textContent = 'السبب'; else if (t === 'ملاحظات البنك') x.textContent = 'ملاحظات'; else if (!t) x.textContent = 'الإيصال'; });
        var no = 0;
        tb.querySelectorAll('tbody tr').forEach(function (tr) {
          var idc = tr.querySelector('td.mono'); if (!idc) return;
          var m = (S.mv.list || []).find(function (x) { return x.id === idc.textContent.trim(); }); if (!m) return;
          var q = mvReq(m), v = q ? null : vendorByAcct(m.toAccount, '', m.toName), ac = (q && q.iban) || m.toAccount || '', cells = [].slice.call(tr.children).filter(function (x) { return !x.classList.contains('ms-td'); });
          no++; tr.dataset.kb = m.fromBranch;
          var i = no;
          lay(tr, cells, function (n) {
            var td = document.createElement('td');
            if (n === '#no') { td.className = 'km-o num'; td.textContent = i; td.dataset.l = 'م'; }
            else if (n === '#bk') { td.textContent = ac ? bankName(ac) : ''; td.dataset.l = 'البنك'; }
            else { td.className = 'num'; td.dir = 'ltr'; td.textContent = groupIban(ac); td.dataset.l = 'رقم الحساب'; }
            return td;
          });
          var nc = tr.querySelector('.km-n'); if (nc) { nc.querySelectorAll('.mono.off').forEach(function (x) { x.classList.add('k-dup'); }); nc.insertAdjacentHTML('beforeend', '<div class="k-sub">' + esc([m.id, 'رُفع ' + relTime(m.createdAt)].join(' · ')) + '</div>'); }
          var rc = tr.querySelector('.km-r'); if (rc && q && q.reason) { [].forEach.call(rc.children, function (x) { x.classList.add('k-dup'); }); rc.insertAdjacentHTML('beforeend', reasonTag(q)); }
          var tc = tr.querySelector('.km-t'); if (tc) tc.title = tc.textContent;
        });
        var ft = tb.querySelector('tfoot tr'); if (ft) { var amt = ft.querySelector('.num'); ft.innerHTML = '<td colspan="2" data-l="">الإجمالي</td><td class="num">' + (amt ? amt.textContent : '') + '</td><td class="km-z"></td>'; }
      }
    }
    if (g) tb.classList.add('k-g');
    var cols = tb.__kc = mq.matches ? vis(tb) : tb.querySelector('thead tr').children.length, z = tb.querySelector('tfoot .km-z');
    if (z) { var ms = !!tb.querySelector('thead .ms-td'); z.parentNode.firstChild.colSpan = ms ? 3 : 2; z.colSpan = Math.max(1, cols - (ms ? 4 : 3)); }
    if (tb.classList.contains('k-d')) tb.querySelectorAll('tr.mv-rec>td,tr.mv-day>td').forEach(function (x) { x.colSpan = cols; });
    if (g) {
      tb.querySelectorAll('tr.mv-rec,tr.mv-day').forEach(function (x) { x.remove(); });
      var cur = null, k = 0;
      tb.querySelectorAll('tbody tr').forEach(function (tr) {
        if (tr.classList.contains('k-bandr')) { cur = tr.dataset.b; k = 0; tr.firstChild.colSpan = cols; return; }
        var idc = tr.querySelector('td.mono'), m = idc && (S.mv.list || []).find(function (x) { return x.id === idc.textContent.trim(); }); if (!m) return;
        if (m.fromBranch !== cur) {
          cur = m.fromBranch; k = 0; all = all || movesFiltered();
          var L = all.filter(function (x) { return x.fromBranch === cur; }), b = cur, r = document.createElement('tr'); r.className = 'k-bandr'; r.dataset.b = b;
          r.innerHTML = '<td colspan="' + cols + '" data-l=""><div class="brh k-band"><b class="k-n">' + esc(b) + '</b>' + balHtml(b) + '<span class="brh-m num">' + cnt(L.length) + ' · ' + mn(L.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0)) + ' ر.س</span><span class="brh-a"><button class="brb" type="button">طباعة الكشف PDF</button></span></div></td>';
          paint(r, b); r.querySelector('.brb').onclick = function () { mvPdf(b, L, this); };
          tr.parentNode.insertBefore(r, tr);
        }
        k++; paint(tr, cur); var o = tr.querySelector('.km-o'); if (o) o.textContent = k;
      });
    }
  }
  function toggle(g) {
    var v = el('mView'); if (!v) return;
    var b = v.querySelector('[data-kg]');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.dataset.kg = '1'; b.textContent = 'حسب الفرع'; v.insertBefore(b, v.firstChild);
      b.onclick = function () { setGrouped(true); drawMoves(); };
      v.querySelectorAll('[data-w]').forEach(function (x) { x.addEventListener('click', function () { setGrouped(false); if (S.mv.view === x.dataset.w) setTimeout(function () { drawMoves(); }, 0); }, true); });
    }
    b.classList.toggle('on', g); if (g) v.querySelectorAll('[data-w]').forEach(function (x) { x.classList.remove('on'); });
  }
  async function mvPdf(b, L, btn) {
    btn.disabled = true;
    try {
      var bal = await fresh(), a = bal[b], sub = (a && a.amount != null && a.at !== '' ? 'رصيد الفرع حين طبع الكشف ' + mn(a.amount) + ' ر.س · ' : '') + cnt(L.length) + ' · ' + mn(L.reduce(function (s, x) { return s + (Number(x.amount) || 0); }, 0)) + ' ر.س';
      await window.tablePdf('كشف الحوالات المنفذة — ' + b, sub, ['م', 'رقم الحوالة', 'المستفيد', 'المبلغ', 'السبب', 'البنك', 'رقم الحساب / الآيبان', 'تاريخ الإيصال'], L.map(function (m, i) {
        var q = mvReq(m), v = vendorByAcct(m.toAccount, '', m.toName), ac = (q && q.iban) || m.toAccount || '';
        return [i + 1, m.id, q ? q.vendorName : v ? v.name : cleanAr(m.toName || ''), Number(m.amount) || 0, q ? q.reason : m.kind === 'أخرى' ? 'بدون طلب' : m.kind, ac ? bankName(ac) : '', groupIban(ac), String(m.date).slice(0, 10)];
      }), 'الحوالات_المنفذة_' + b.replace(/\s+/g, '_') + '_' + todayStr(), { w: [0.4, 1, 2.8, 1.1, 0.9, 0.9, 2.2, 1] });
    } catch (e) { toast(e.message || 'تعذّر إنشاء الملف', true); }
    btn.disabled = false;
  }
  /* آخر رصيد مسجّل لحظة الطباعة نفسها، لا ما كان على الشاشة */
  async function fresh() {
    try {
      var n = await Promise.race([call('getData', S.token, { days: 1, lite: true, vver: S.vver || '' }), new Promise(function (r) { setTimeout(r, 6000); })]);
      if (n && n.balances) return n.balances;
    } catch (e) {}
    return S.bal || {};
  }
  window.tammFreshBal = fresh;

  var C = '.k-band{display:flex!important;align-items:center;gap:6px 14px;flex-wrap:wrap;background:var(--kt)!important;color:#14181d!important;padding:6px 12px!important;box-shadow:none!important;text-align:start}' +
    '.k-band *{text-shadow:none!important}.k-band .k-n{order:0;font-size:15px!important;font-weight:800;color:#14181d}.k-band .k-bal{order:1;font-size:12.5px;color:#3f4a57}.k-band .k-bal b{color:#0d7a35;font-size:14.5px;font-weight:800}' +
    '.k-band .brh-m{order:2;margin-inline-start:auto;font-size:12.5px!important;color:#3f4a57;opacity:1}.k-band .brh-a{order:3;display:flex;gap:6px}.k-band .brb{background:#fff!important;color:#14181d!important;border:1px solid rgba(20,24,29,.22)!important}' +
    'html[data-theme=dark] .k-band{background:color-mix(in srgb,var(--kc) 30%,#0c1838)!important;color:#eef3ff!important}html[data-theme=dark] .k-band .k-n{color:#fff}html[data-theme=dark] .k-band .k-bal,html[data-theme=dark] .k-band .brh-m{color:#c9d4ea}html[data-theme=dark] .k-band .k-bal b{color:#5fe09a}html[data-theme=dark] .k-band .brb{background:rgba(255,255,255,.1)!important;color:#fff!important;border-color:rgba(255,255,255,.25)!important}' +
    '.brsec.k-br,.k-list.k-br:not(.split){border:2px solid var(--kc)!important;border-radius:9px!important}#kGb{border:2px solid var(--kc);border-bottom:0;border-radius:9px 9px 0 0}.gwrap.k-gw{border:2px solid var(--kc)!important;border-top:0!important;border-radius:0 0 9px 9px!important}' +
    '.k-tot{display:none}.k-tg .tag{font-size:10px!important;padding:1px 6px!important;white-space:nowrap}' +
    '.k-acm{display:flex;justify-content:space-between;gap:8px;grid-area:kac;font-size:12px;color:var(--ink-2)}' +
    /* الطلبات على الكمبيوتر */
    '@media(min-width:900px){.lhead.k-row,.row.k-row,.lhead.nock.k-row,.row.nock.k-row{display:grid!important;grid-template-columns:30px 32px 112px minmax(0,1fr) 122px 112px 92px 238px!important;gap:0!important;padding:0!important;min-height:30px;align-items:stretch!important}' +
    '.lhead.nock.k-row,.row.nock.k-row{grid-template-columns:32px 112px minmax(0,1fr) 122px 112px 92px 238px!important}.nock.k-row>.c0{display:none!important}' +
    '.k-row>*{display:flex;align-items:center;justify-content:center;min-width:0;padding:2px 7px!important;border-inline-start:1px solid var(--line);text-align:center;font-size:13px;line-height:1.25;overflow:hidden}.k-row>:not([hidden]).c0,.nock.k-row>.k-no{border-inline-start:0}' +
    '.k-row>.c0{order:0}.k-row>.k-no{order:1}.k-row>.k-id{order:2}.k-row>.c1{order:3}.k-row>.c2{order:4}.k-row>.c3{order:5}.k-row>.k-bk{order:6}.k-row>.k-ac{order:7}.k-row>.c4,.k-row>.c5,.k-row>.c6{display:none!important}' +
    '.lhead.k-row{background:#2b323a!important;color:#fff!important}.lhead.k-row>*{color:#fff;font-weight:600;border-color:rgba(255,255,255,.14)}' +
    '.row.k-row>.c1{display:grid;grid-template-columns:minmax(0,1fr) auto;align-content:center;align-items:center;justify-content:stretch;text-align:start;column-gap:6px}.row.k-row .c1 .v{font-size:13px;font-weight:700;grid-column:1}.row.k-row .c1 .m,.row.k-row .c1 .ar-sub,.row.k-row .c2 .by,.row.k-row:not(.k-share) .c2>small{display:none!important}' +
    '.k-sub{font-size:10.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.25}.row.k-row .k-sub{grid-column:1}.k-tg{grid-column:2;grid-row:1/span 2;display:flex;gap:4px}' +
    '.row.k-row>.c2{font-size:13.5px;font-weight:800;flex-wrap:wrap}.row.k-row .c3 .tag{font-size:11.5px;padding:2px 8px;border-radius:5px}.row.k-row>.k-ac{white-space:nowrap;font-size:13px}' +
    '.row.k-row>.k-id{flex-direction:column}.k-id b{font-size:12px;font-weight:600}.k-id small{font-size:10.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}.k-id small.paid{color:var(--ok)}.k-id .c6.k-on:has(.wv-rk) .pill{display:none}.k-id .wv-rk{font-size:11px;margin:0}.k-id small.late{color:var(--bad);font-weight:700}.k-id .c6{display:none}.k-id .c6.k-on{display:flex;gap:4px;align-items:center}.k-id .c6 .pill{font-size:10px!important;padding:0 6px!important;min-height:0;line-height:15px}.k-id .c6 .bell{display:none}' +
    '.k-list .k-tot{display:flex;gap:14px;padding:5px 14px;background:var(--surface-2);font-size:13px;font-weight:700}' +
    /* الحوالات على الكمبيوتر */
    '#mList table.k-d{table-layout:fixed;border-collapse:collapse;font-size:13px}#mList table.k-d thead th{background:#2b323a!important;color:#fff!important;text-align:center;padding:5px 6px;white-space:normal;line-height:1.25;font-size:12.5px;width:auto}' +
    '#mList table.k-d td{border:1px solid var(--line);padding:2px 6px;height:30px;text-align:center;line-height:1.25;min-width:0;overflow:hidden;font-size:12.5px}#mList table.k-d .km-n{text-align:start;width:auto}#mList table.k-d td.km-n b{font-size:13px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#mList table.k-d .k-dup,#mList table.k-d .km-i{display:none!important}#mList table.k-d th.km-o{width:34px}#mList table.k-d th.km-a{width:102px}#mList table.k-d th.km-r{width:108px}#mList table.k-d th.km-b{width:82px}#mList table.k-d th.km-c{width:238px}#mList table.k-d th.km-t{width:7%}#mList table.k-d th.km-q{width:104px}#mList table.k-d th.km-f{width:92px}#mList table.k-d th.km-d{width:90px}#mList table.k-d th.km-x{width:104px}#mList table.k-d th.km-w{width:92px}#mList table.k-d th.ms-td{width:34px}' +
    '#mList table.k-d td.km-c{white-space:nowrap;font-size:13px}#mList table.k-d td.km-a b{font-size:13.5px}#mList table.k-d td.km-t{white-space:nowrap;text-overflow:ellipsis;font-size:11.5px}#mList table.k-d td.km-d .off{display:none}#mList table.k-d.k-g .km-f{display:none}' +
    '#mList table.k-d .tag{font-size:11.5px;padding:2px 8px;border-radius:5px}#mList table.k-d .btn{min-height:0!important;height:24px;padding:0 7px!important;font-size:11.5px!important;border-radius:7px}#mList table.k-d td.km-x{white-space:nowrap}#mList table.k-d .rd-del{width:24px!important;height:24px!important;min-height:0!important;padding:3px!important;display:inline-grid!important;vertical-align:middle;margin:0 2px}#mList table.k-d select{min-width:0!important;width:100%;font-size:11.5px;padding:2px 4px}' +
    '#mList table.k-d tr.k-bandr td{padding:0;border-color:var(--kc);border-top:2px solid var(--kc);height:auto}#mList table.k-d tr.k-br:not(.k-bandr)>td:last-child{border-inline-end:2px solid var(--kc)}#mList table.k-d tr.k-br:not(.k-bandr)>td:first-child{border-inline-start:2px solid var(--kc)}' +
    /* رفع الكشف على الكمبيوتر */
    '.gwrap.k-gw>table.grid thead th{background:#2b323a!important;color:#fff!important;text-align:center;padding:5px 4px;font-size:12.5px}.gwrap.k-gw>table.grid thead th small{color:#cfd6de}.gwrap.k-gw>table.grid td{border:1px solid var(--line);padding:0 2px;height:29px}.gwrap.k-gw>table.grid input,.gwrap.k-gw>table.grid select{padding:3px 5px;border-radius:4px;font-size:13px!important}' +
    '.gwrap.k-gw>table.grid [data-k=vendor]{font-weight:700}.gwrap.k-gw>table.grid [data-k=vendor]::placeholder{font-weight:400}.gwrap.k-gw>table.grid [data-k=amount]{font-weight:800;text-align:center}.gwrap.k-gw>table.grid .ibn{font-size:12.5px!important;text-align:center}.gwrap.k-gw>table.grid td.bk{text-align:center;line-height:1.1}.gwrap.k-gw>table.grid td.bk .tag{margin:0 1px!important;padding:1px 4px!important;font-size:10px!important;line-height:15px;min-height:0}}' +
    '@media(min-width:900px) and (max-width:1240px){#mList table.k-d .km-t,#mList table.k-d .km-b,#mList table.k-d:not(.k-g) .km-d{display:none!important}#mList table.k-d th.km-a{width:94px}#mList table.k-d th.km-r{width:88px}#mList table.k-d th.km-c{width:222px}#mList table.k-d td.km-c{font-size:12.2px}#mList table.k-d th.km-q{width:98px}#mList table.k-d th.km-f{width:78px}#mList table.k-d th.km-d{width:92px}#mList table.k-d th.km-x{width:96px}#mList table.k-d th.km-w{width:88px}}' +
    /* الجوال */
    '@media(max-width:899px){#mList tr.k-bandr{padding:0!important;display:block!important;width:100%}#mList tr.k-bandr td{display:block!important;padding:0!important;width:100%}.k-band{gap:3px 10px}.k-band .k-bal{order:3;flex-basis:100%}.k-band .brh-m{order:4;margin:0;flex-basis:100%;text-align:start}.k-band .brh-a{order:1;margin-inline-start:auto}.k-band .brh-m,.k-band .k-bal{font-size:12px!important}}' +
    '@media(max-width:720px){#list .row.k-row{grid-template-areas:"ck main amt" "ck tags st" "ck kac kac" "ck age age"!important}#list .row.nock.k-row{grid-template-areas:"main amt" "tags st" "kac kac" "age age"!important}#list .k-row .c5:has(.age:not(.late)){display:none}}' +
    '@media(min-width:721px) and (max-width:899px){.k-acm{display:none}}';
  var st = document.createElement('style'); st.id = 'tammKashf'; st.textContent = C; document.head.appendChild(st);

  var FN = { refreshRequests: requests, drawMoves: moves, drawSum: gridBand };
  function safe(f) { try { if (typeof S !== 'undefined' && S.user) f(); } catch (e) { window._kErr = e; } }
  function run() { safe(requests); safe(moves); safe(gridBand); }
  function hook() {
    if (typeof window.drawMoves !== 'function' || typeof window.refreshRequests !== 'function' || typeof window.movesFiltered !== 'function') return false;
    Object.keys(FN).forEach(function (n) {
      var f0 = window[n]; if (typeof f0 !== 'function' || f0.__kf) return;
      window[n] = function () { var r = f0.apply(this, arguments); safe(FN[n]); return r; };
      Object.keys(f0).forEach(function (p) { window[n][p] = f0[p]; }); window[n].__kf = 1;
    });
    if (!window.movesFiltered.__kf) {
      var m0 = window.movesFiltered;
      window.movesFiltered = function () {
        var l = m0.apply(this, arguments);
        return onMoves() && grouped() ? l.map(function (x, i) { return [x, i]; }).sort(function (a, b) { return brIx(a[0].fromBranch) - brIx(b[0].fromBranch) || String(a[0].fromBranch).localeCompare(String(b[0].fromBranch), 'ar') || a[1] - b[1]; }).map(function (x) { return x[0]; }) : l;
      };
      window.movesFiltered.__kf = 1;
    }
    return true;
  }
  if (!hook()) { var n = 0, iv = setInterval(function () { if (hook() || ++n > 80) clearInterval(iv); }, 250); }
  document.addEventListener('change', function (e) { if (e.target && e.target.id === 'gBranch') setTimeout(function () { safe(gridBand); }, 0); });
  /* رسم مؤجّل أو من مسار آخر: تُستكمل الصفوف التي لم تُنسَّق */
  var q = 0;
  new MutationObserver(function () { if (q) return; q = 1; requestAnimationFrame(function () { q = 0; var L = el('list'), T = document.querySelector('#mList table.tbl'); if (L && L.querySelector('.row:not(.k-row)')) safe(requests); if (T && onMoves() && (!T.__k || (T.classList.contains('k-d') && T.__kc !== vis(T)))) safe(moves); if (document.querySelector('#view .gwrap:not(.k-gw)')) safe(gridBand); }); }).observe(document.documentElement, { childList: true, subtree: true });
  var ch = function () { try { if (!S.user) return; if (el('list')) refreshRequests(); if (el('mList') && S.view === 'moves') drawMoves(); } catch (e) {} };
  [mq, window.matchMedia('(min-width:1241px)')].forEach(function (q2) { q2.addEventListener ? q2.addEventListener('change', ch) : q2.addListener(ch); });
  window.tammKashf = { run: run };
})();
/* ===== شاشة الكمبيوتر العريضة: ٦ فروع في الصف، والشريط العلوي كامل بلا سحب ===== */
(function () {
  if (document.getElementById('wideCss')) return;
  var st = document.createElement('style'); st.id = 'wideCss';
  st.textContent = [
    '@media(min-width:1100px){',
    '.top-in{max-width:none!important;padding-left:24px!important;padding-right:24px!important}',
    'main#view{max-width:none!important;padding-left:62px!important;padding-right:62px!important}',
    'body button.ai-fab,body button.chat-fab{left:9px!important;width:44px!important;height:44px!important;padding:0!important;justify-content:center!important;transform:none!important}',
    'body button.ai-fab .lbl,body button.chat-fab .lbl{display:none!important}',
    'body button.ai-fab .cb,body button.chat-fab .cb{position:absolute;top:-6px;right:-4px}',
    'nav.tabs{max-width:none!important;padding-left:16px!important;padding-right:16px!important;gap:2px!important;justify-content:space-between!important;overflow:visible!important}',
    'nav.tabs .tab{flex:1 1 0!important;min-width:0!important;flex-direction:column!important;justify-content:center!important;align-items:center!important;gap:4px!important;padding:8px 2px 9px!important;height:auto!important;white-space:nowrap!important;font-size:12.5px!important;position:relative}',
    'nav.tabs .tab svg{width:21px!important;height:21px!important;margin:0!important}',
    'nav.tabs .tab .wv-n{top:1px!important;inset-inline-end:calc(50% - 34px)!important}',
    '.btiles{grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:14px!important}',
    '.btiles .bt-big{column-gap:5px!important;flex-wrap:wrap}.btiles .bt-big>span{font-size:11.5px!important;white-space:nowrap}.btiles .bt-big>.bt-sum{font-size:12px!important}',
    '.btiles .bt-bal,.btiles .bt-bal *{white-space:nowrap!important}',
    '.btiles .bt-bal{font-size:11px!important;gap:2px 4px!important;padding-inline-end:36px!important;flex-wrap:wrap;min-width:0}',
    '.btiles .bt-bal b,.btiles .bt-bal strong{font-size:13.5px!important}',
    '.btiles .bt-ed{width:30px!important;height:30px!important;inset-inline-end:8px!important;bottom:10px!important}',
    '.btiles .bt-cover{padding-top:12px!important;padding-bottom:10px!important}',
    '}',
    '@media(min-width:1100px) and (max-width:1439px){nav.tabs .tab{font-size:11px!important}.btiles{gap:10px!important}}'
  ].join('\n');
  document.head.appendChild(st);
})();
/* ===== خلفية إطار الفرع (الواجهة): عرضها، وزر تغييرها لمدير النظام ===== */
(function () {
  var C = {}, at = 0, busyLoad = false, view = document.getElementById('view');
  if (!view) return;
  var st = document.createElement('style'); st.id = 'coverCss';
  st.textContent = [
    '.bt-cover.has-bc{background:linear-gradient(180deg,rgba(8,20,45,.30),rgba(8,20,45,.66)),var(--bc) center/cover no-repeat!important}',
    '.bt-cover.has-bc:after{display:none}',
    '.btile.nw .bt-cover.has-bc{background:linear-gradient(180deg,rgba(192,48,31,.66),rgba(143,27,17,.86)),var(--bc) center/cover no-repeat!important}',
    '.bc-btn{position:absolute;top:8px;right:8px;z-index:3;width:30px;height:30px;border-radius:9px;border:1px solid #ffffff59;background:#0b1f3a8c;color:#fff;display:grid;place-items:center;cursor:pointer;padding:0}',
    '.bc-btn svg{width:16px;height:16px}.bc-btn:hover,.bc-btn:focus-visible{background:#0b1f3a}',
    '@media(max-width:720px){.bc-btn{width:22px;height:22px;top:4px;right:4px;border-radius:7px}.bc-btn svg{width:12px;height:12px}}',
    '.bc-prev{height:180px;width:100%;max-width:280px;box-sizing:border-box;margin:0 auto 14px;border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:#fff;font-weight:800;font-size:18px;text-shadow:0 1px 3px #0009;background:linear-gradient(180deg,#6f8dc9,#3d5fa3 45%,#24447f)}',
    '.bc-prev.has-bc{background:linear-gradient(180deg,rgba(8,20,45,.30),rgba(8,20,45,.66)),var(--bc) center/cover no-repeat}',
    '.bc-row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-bottom:12px}',
    '.bc-all{display:flex;align-items:center;gap:8px;justify-content:center;font-size:13.5px;margin-bottom:14px}'
  ].join('\n');
  document.head.appendChild(st);
  var CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  function admin() { try { return role() === 'admin'; } catch (e) { return false; } }
  function paint() {
    var isA = admin();
    [].forEach.call(view.querySelectorAll('.btiles .btw'), function (w) {
      var b = w.querySelector('.btile[data-b]'), c = b && b.querySelector('.bt-cover'); if (!c) return;
      var name = b.getAttribute('data-b'), d = C[name] || '';
      if (c.__bc !== d) {
        c.__bc = d;
        if (d) { c.style.setProperty('--bc', 'url("' + d + '")'); c.classList.add('has-bc'); }
        else { c.style.removeProperty('--bc'); c.classList.remove('has-bc'); }
      }
      var btn = w.querySelector(':scope > .bc-btn');
      if (isA && !btn) {
        btn = document.createElement('button'); btn.type = 'button'; btn.className = 'bc-btn';
        btn.title = 'تغيير خلفية الفرع'; btn.setAttribute('aria-label', 'تغيير خلفية ' + name); btn.innerHTML = CAM;
        btn.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); edit(name); };
        w.appendChild(btn);
      } else if (!isA && btn) btn.remove();
    });
  }
  async function load(force) {
    try { if (!S.token) return; } catch (e) { return; }
    if (busyLoad || (!force && Date.now() - at < 4000)) return;
    busyLoad = true; at = Date.now();
    try { C = (await call('branchCovers', S.token)) || {}; } catch (e) {} finally { busyLoad = false; }
    paint();
  }
  /* قص من الوسط وتصغير حتى تبقى المزامنة خفيفة */
  function shrink(file) {
    return new Promise(function (ok, no) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        try {
          var W = 560, H = 400, q = 0.82, out = '';
          for (var i = 0; i < 9; i++) {
            var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
            var k = Math.max(W / img.width, H / img.height), dw = img.width * k, dh = img.height * k;
            var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
            out = cv.toDataURL('image/jpeg', q);
            if (out.length <= 75000) break;
            if (q > 0.5) q -= 0.1; else { W = Math.round(W * 0.85); H = Math.round(H * 0.85); }
          }
          URL.revokeObjectURL(url);
          if (out.length > 80000) no(new Error('big')); else ok(out);
        } catch (e) { URL.revokeObjectURL(url); no(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); no(new Error('read')); };
      img.src = url;
    });
  }
  function esc2(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function edit(name) {
    var cur = C[name] || '', pick = cur;
    openModal('<div class="sh-head"><div><h3>خلفية الفرع</h3><div class="m">' + esc2(name) + '</div></div><button class="x" data-close type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="sh-body"><div class="bc-prev" id="bcPrev">' + esc2(name) + '</div>' +
      '<div class="bc-row"><label class="btn ghost" style="cursor:pointer">اختيار صورة<input type="file" id="bcFile" accept="image/*" hidden></label>' +
      '<button class="btn ghost" type="button" id="bcBlue">الأزرق الأصلي</button></div>' +
      '<label class="bc-all"><input type="checkbox" id="bcAll"> تطبيقها على كل الفروع</label>' +
      '<button class="btn primary" type="button" id="bcSave" style="width:100%">حفظ</button></div>');
    var prev = document.getElementById('bcPrev');
    function show() { if (pick) { prev.style.setProperty('--bc', 'url("' + pick + '")'); prev.classList.add('has-bc'); } else prev.classList.remove('has-bc'); }
    show();
    document.getElementById('bcFile').onchange = async function (ev) {
      var f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (!f) return;
      try { pick = await shrink(f); show(); } catch (e) { toast('تعذّرت قراءة الصورة — اختر صورة JPG أو PNG', true); }
    };
    document.getElementById('bcBlue').onclick = function () { pick = ''; show(); };
    document.getElementById('bcSave').onclick = async function () {
      var btn = this, all = document.getElementById('bcAll').checked;
      if (pick === cur && !all) { closeModal(); return; }
      btn.disabled = true;
      try {
        await call('branchCoverSet', S.token, name, pick, all);
        closeModal(); toast('تم حفظ الخلفية'); await load(true);
      } catch (e) { btn.disabled = false; toast(e.message || 'تعذّر الحفظ', true); }
    };
  }
  new MutationObserver(function () { if (view.querySelector('.btiles')) { paint(); load(false); } }).observe(view, { childList: true, subtree: true });
  load(false);
})();
