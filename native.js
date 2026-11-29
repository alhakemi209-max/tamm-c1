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
    lsS('tamm_theme', mode === 'auto' ? '' : mode);
    return mode;
  }
  window.tammTheme = applyTheme;
  /* المظهر الافتراضي هو الزجاجي الداكن، ويمكن التحويل للنهاري من المساعد */
  try { applyTheme(lsG('tamm_theme') || 'dark'); } catch (e) {}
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
    '.ai-act{margin-top:8px;padding-top:8px;border-top:1px dashed var(--line-2);font-size:12.5px;color:var(--ink-2)}.ai-act .btn{margin-top:8px}' +
    '.ai-f .ic{flex:0 0 40px;width:40px;height:42px;background:transparent;color:var(--ink-2);border:1px solid var(--line-2);padding:0;font-size:17px;font-weight:400;line-height:1}.ai-f textarea{min-width:0}.ai-f [data-send]{flex:0 0 auto;height:42px}.ai-f .ic.on{background:var(--bad);color:#fff;border-color:var(--bad)}' +
    '@media(max-width:720px){.ai-box{left:0;bottom:0;width:100vw;height:100%;border-radius:0}.ai-fab .lbl{display:none}.ai-fab{padding:11px}}';
  document.head.appendChild(css);
  var fab = document.createElement('button');
  fab.className = 'ai-fab'; fab.type = 'button'; fab.hidden = true; fab.setAttribute('aria-label', 'المساعد');
  fab.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg><span class="lbl">المساعد</span>';
  document.body.appendChild(fab);
  var box = null;
  var CHIPS = ['ملخص تحويلات هذا الشهر حسب الفرع', 'رتّب لي الطلبات المهمة أولاً', 'لماذا لم يُربط آخر إيصال بمورده؟', 'فعّل الوضع الليلي', 'انقلني إلى شاشة الحوالات'];
  function place() {
    var c = document.querySelector('#chatFab'), r = c && !c.hidden ? c.getBoundingClientRect() : null, up = !!r && r.width > 0 && r.height > 0;
    fab.style.bottom = up ? Math.max(18, Math.round(window.innerHeight - r.top) + 12) + 'px' : 'max(18px,env(safe-area-inset-bottom,0px))';
  }
  function draw() {
    if (!box) return;
    var b = box.querySelector('.ai-b'), out = '';
    if (!st.msgs.length) out = '<div class="ai-m a">مرحباً، أنا «تم». اسألني عن التحويلات والحوالات والموردين، أو اطلب: الانتقال لشاشة، الوضع الليلي، تذكير المسؤول، سبب عدم ربط إيصال، أو إضافة مورد من صورة الآيبان (📎).</div><div class="ai-chips">' + CHIPS.map(function (c) { return '<button type="button" data-q="' + h(c) + '">' + h(c) + '</button>'; }).join('') + '</div>';
    st.msgs.forEach(function (m, i) {
      out += m.r === 'u' ? '<div class="ai-m u">' + h(m.t).replace(/\n/g, '<br>') + '</div>'
        : '<div class="ai-m ' + (m.err ? 'e' : 'a') + '">' + fmt(m.t) + (m.act && m.act.type === 'remind' ? '<div class="ai-act">' + m.act.items.map(function (x) { return h(x.id + ' · ' + x.vendor); }).join('<br>') + (m.done ? '<div class="hint">' + h(m.done) + '</div>' : '<button type="button" class="btn primary sm" data-rm="' + i + '">إرسال التذكير لمسؤول التحويلات (' + m.act.items.length + ')</button>') + '</div>' : '') + (m.err ? '' : '<button type="button" class="cp" data-cp="' + i + '">نسخ</button>') + '</div>';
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
      box.querySelector('.ai-b').addEventListener('click', function (ev) {
        var q = ev.target.closest('[data-q]'), c = ev.target.closest('[data-cp]');
        if (q) ask(q.getAttribute('data-q'));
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
  /* بعد الدخول: يتحقق كل جهاز بنفسه عند الفتح ثم كل 10 دقائق، وينزّل التحديث في الخلفية */
  var last = 0, running = false, webV = 0, webNew = 0;
  function quiet() {
    var m = document.querySelector('#modal');
    var a = document.activeElement, typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value;
    return (!m || m.hidden) && !typing;
  }
  /* عند الرجوع للنظام من الخلفية وتحديث جاهز: يُطبَّق مباشرة إن لم يكن المستخدم في منتصف إدخال */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    if ((ready || webNew) && quiet()) { if (webNew) freshReload(); else location.reload(); return; }
    last = 0; setTimeout(auto, 1500); setTimeout(webCheck, 1500);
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
  /* نسخة الآيفون والمتصفح: فحص رقم النسخة المنشورة */
  function webCheck() {
    if (isApp() || !/^https?:/.test(location.protocol) || webNew) return;
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var v = j && Number(j.v) || 0;
      if (!v) return;
      if (!webV) { webV = v; return; }
      if (v > webV) { webNew = v; if (quiet()) freshReload(); else banner(); }
    }).catch(function () {});
  }
  webCheck(); setInterval(webCheck, 3 * 60 * 1000);
  function auto() {
    if (!isApp() || running || !tok() || Date.now() - last < 10 * 60 * 1000) return;
    running = true; last = Date.now();
    call('updateInfo', tok()).then(function (i) {
      if (!i.url) return;
      return check(i.url).then(function (c) {
        if (!c.newer) return;
        return apply(i.url).then(function (r) { ready = r.v; banner(); draw(); });
      });
    }).catch(function () {}).then(function () { running = false; });
  }
  setInterval(auto, 5000);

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
        html += '<p class="sec-s">رقم النسخة على هذا الجهاز: <b>' + h(v && v.current || '—') + '</b>' + (ready ? ' — نزل التحديث ' + h(ready) + ' وينتظر التطبيق' : '') + '. التحديثات تنزل تلقائياً عند فتح النظام، ويمكنك التحقق الآن.</p>';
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
      ? call('pushReg', tok(), { token: myTok(), platform: AND ? 'android' : 'web', on: false })
      : deviceToken(i, perm).then(function (d) { setTok(d.t); return call('pushReg', tok(), { token: d.t, platform: d.p, on: true }); });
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
    call('pushInfo', t, myTok()).then(function (i) { cache = i; b.hidden = !i.on; }).catch(function () { shownFor = ''; });
  }, 3000);
  /* بعد الدخول: تحديث رمز الجهاز إن تغيّر (بدون أي سؤال للمستخدم) */
  var refreshed = '';
  setInterval(function () {
    var t = tok(), old = myTok();
    if (!t || refreshed === t || WIN || !old) return;
    refreshed = t;
    if (!AND && !('Notification' in window && Notification.permission === 'granted')) return;
    call('pushInfo', t, old).then(function (i) {
      cache = i;
      if (!i.on || !i.mine) return;
      return deviceToken(i, Promise.resolve('granted')).then(function (d) {
        if (d.t === old) return;
        setTok(d.t);
        return call('pushReg', t, { token: d.t, platform: d.p, on: true }).then(function () { return call('pushReg', t, { token: old, platform: d.p, on: false }); });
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
    if (typeof window.notifyNews !== 'function') return setTimeout(winHook, 1000);
    hooked = true;
    var orig = window.notifyNews;
    window.notifyNews = function (list) {
      orig.apply(this, arguments);
      try {
        if (lsG('tamm_win_notif') !== '1' || !('Notification' in window) || Notification.permission !== 'granted' || document.hasFocus() || !list || !list.length) return;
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
