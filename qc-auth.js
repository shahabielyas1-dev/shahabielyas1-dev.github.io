/* QC Toolbox — shared lab login (Phase AH merge).
   Replaces the personal light lock (qc-lock.js, Phase AG) now that the
   shelf-life (mandegari) section lives inside the toolbox: one shared lab
   password, checked server-side by the existing mandegari-api Edge Function
   (same password and mechanism as the standalone mandegari app). The server
   issues a signed token kept in sessionStorage under the same key the
   mandegari section uses, so closing the browser requires logging in again
   and the whole app — home, tools, mandegari, backup — sits behind one
   login. dashboard.html keeps its separate Supabase Auth admin login and
   does not load this file. No password or hash exists in client code.
   Loaded synchronously in <head> after qc-config.js so direct links to
   tools are gated too. The login screen keeps the approved neomorphic
   design and B Titr typeface of the Phase AG lock screen. */
(function (global) {
  'use strict';

  var TOKEN_KEY = 'mandegari-token';
  var config = global.QC_CONFIG || {};

  function token() {
    try { return global.sessionStorage.getItem(TOKEN_KEY) || ''; }
    catch (e) { return ''; }
  }

  global.QcAuth = {
    token: token,
    isLoggedIn: function () { return Boolean(token()); },
    lock: function () {
      try {
        global.sessionStorage.removeItem(TOKEN_KEY);
        global.sessionStorage.removeItem('qc-unlocked');
      } catch (e) { /* ignore */ }
      global.location.reload();
    }
  };

  if (token()) return;

  var doc = global.document;

  var style = doc.createElement('style');
  style.textContent =
    /* B Titr (already precached for the print forms) is the lock screen's
       typeface, per the owner's request; Vazirmatn/Tahoma stay as fallback. */
    '@font-face{font-family:"BTitr";src:url("./b-titr-bold.ttf") format("truetype");' +
    'font-style:normal;font-weight:700;font-display:swap}' +
    'html.qc-auth-locked body{visibility:hidden!important}' +
    '#qcAuthOverlay{--ql-bg1:#f2f7fd;--ql-bg2:#e2edf9;--ql-ink:#12263f;--ql-muted:#7d90a8;' +
    '--ql-tile:#f4f8fd;--ql-field:#f2f7fc;--ql-ring:rgba(120,165,225,.35);--ql-disc:rgba(165,200,240,.35);' +
    '--ql-sh-dark:rgba(163,183,214,.5);--ql-sh-light:rgba(255,255,255,.95);--ql-error:#d6455a;' +
    'visibility:visible;position:fixed;inset:0;z-index:2147483647;' +
    'width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;' +
    'margin:0!important;overflow:hidden;' +
    'display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;' +
    'background:linear-gradient(160deg,var(--ql-bg1),var(--ql-bg2));' +
    'color:var(--ql-ink);font-family:"BTitr",Vazirmatn,Tahoma,sans-serif;direction:rtl}' +
    'html[data-theme="dark"] #qcAuthOverlay{--ql-bg1:#0d1f36;--ql-bg2:#081426;--ql-ink:#e8f2fb;' +
    '--ql-muted:#8fa9c4;--ql-tile:#12263f;--ql-field:#10233a;--ql-ring:rgba(70,130,200,.28);' +
    '--ql-disc:rgba(50,100,170,.25);--ql-sh-dark:rgba(2,8,18,.65);--ql-sh-light:rgba(90,140,200,.16);' +
    '--ql-error:#f28c95}' +
    '#qcAuthOverlay::before{content:"";position:absolute;top:-150px;inset-inline-start:-150px;' +
    'width:340px;height:340px;border-radius:50%;border:34px solid var(--ql-ring);' +
    'box-shadow:0 0 0 26px var(--ql-disc);pointer-events:none}' +
    '#qcAuthOverlay::after{content:"";position:absolute;bottom:-170px;inset-inline-end:-140px;' +
    'width:360px;height:360px;border-radius:50%;border:30px solid var(--ql-ring);' +
    'box-shadow:0 0 0 24px var(--ql-disc);pointer-events:none}' +
    '#qcAuthOverlay .qc-auth-card{position:relative;z-index:1;width:100%;max-width:360px;' +
    'box-sizing:border-box;text-align:center}' +
    '#qcAuthOverlay .qc-auth-tile{width:132px;height:132px;margin:0 auto 30px;border-radius:38px;' +
    'background:var(--ql-tile);display:flex;align-items:center;justify-content:center;' +
    'box-shadow:14px 14px 30px var(--ql-sh-dark),-14px -14px 30px var(--ql-sh-light)}' +
    '#qcAuthOverlay .qc-auth-logo{width:84px;height:84px;display:block}' +
    '#qcAuthOverlay h1{font-size:38px!important;margin:0 0 8px;font-weight:900;color:var(--ql-ink)}' +
    '#qcAuthOverlay p{margin:0 0 34px;color:var(--ql-muted);font-size:18.5px;font-weight:600;line-height:1.9}' +
    '#qcAuthOverlay .qc-auth-field{position:relative}' +
    '#qcAuthOverlay .qc-auth-field svg{position:absolute;inset-inline-start:22px;top:50%;' +
    'transform:translateY(-50%);width:20px;height:20px;color:var(--ql-muted);pointer-events:none}' +
    '#qcAuthOverlay input{width:100%!important;box-sizing:border-box;min-height:64px;' +
    'padding:16px 54px;border-radius:999px!important;border:1px solid rgba(255,255,255,.55)!important;' +
    'background:var(--ql-field)!important;color:var(--ql-ink)!important;' +
    'font-family:"BTitr",Vazirmatn,Tahoma,sans-serif!important;' +
    'font-size:20px!important;font-weight:700;text-align:center;letter-spacing:3px;outline:none;' +
    'box-shadow:7px 7px 18px var(--ql-sh-dark),-7px -7px 18px var(--ql-sh-light);' +
    'transition:box-shadow .15s ease}' +
    '#qcAuthOverlay input::placeholder{color:var(--ql-muted)!important;font-weight:600!important;letter-spacing:0}' +
    '#qcAuthOverlay input:focus{outline:none!important;box-shadow:7px 7px 18px var(--ql-sh-dark),-7px -7px 18px var(--ql-sh-light),' +
    '0 0 0 3px rgba(47,123,255,.35)}' +
    '#qcAuthOverlay button{position:relative;width:100%;min-height:64px;margin-top:18px;padding:16px 54px;' +
    'border:0!important;border-radius:999px!important;' +
    'background:linear-gradient(90deg,#2f7bff,#1b5fe0)!important;color:#fff!important;' +
    'font-family:"BTitr",Vazirmatn,Tahoma,sans-serif!important;' +
    'font-size:20px!important;font-weight:800;cursor:pointer;' +
    'box-shadow:0 16px 30px rgba(47,123,255,.38)}' +
    '#qcAuthOverlay button:active{filter:brightness(.96)}' +
    '#qcAuthOverlay button:disabled{opacity:.55;cursor:default}' +
    '#qcAuthOverlay .qc-auth-arrow{position:absolute;inset-inline-end:8px;top:50%;transform:translateY(-50%);' +
    'width:42px;height:42px;border-radius:50%;background:rgba(255,255,255,.22);' +
    'display:flex;align-items:center;justify-content:center}' +
    '#qcAuthOverlay .qc-auth-arrow svg{width:20px;height:20px}' +
    '#qcAuthOverlay .qc-auth-error{min-height:32px;margin-top:14px;color:var(--ql-error);' +
    'font-size:16px;font-weight:700;line-height:1.9}';
  (doc.head || doc.documentElement).appendChild(style);
  doc.documentElement.classList.add('qc-auth-locked');

  var overlay = null;
  var pollTimer = null;

  function teardown() {
    if (pollTimer) { global.clearInterval(pollTimer); pollTimer = null; }
    global.removeEventListener('focus', checkToken);
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
    doc.documentElement.classList.remove('qc-auth-locked');
  }

  /* Tool pages run inside iframes on the home page: once the user logs in
     there, the session token appears and every gated frame lets itself in. */
  function checkToken() {
    if (token()) teardown();
  }

  function buildOverlay() {
    if (overlay || token()) { checkToken(); return; }
    overlay = doc.createElement('div');
    overlay.id = 'qcAuthOverlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'ورود به جعبه‌ابزار QC');
    overlay.innerHTML =
      '<form class="qc-auth-card" id="qcAuthForm">' +
      '<div class="qc-auth-tile"><img class="qc-auth-logo" src="qc-toolbox-logo-symbol.webp" alt="" width="84" height="84" aria-hidden="true"></div>' +
      '<h1>جعبه‌ابزار QC</h1>' +
      '<p>با رمز مشترک آزمایشگاه وارد شوید</p>' +
      '<div class="qc-auth-field">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/></svg>' +
      '<input id="qcAuthInput" type="password" autocomplete="current-password" aria-label="رمز مشترک آزمایشگاه" placeholder="رمز مشترک">' +
      '</div>' +
      '<button type="submit" id="qcAuthButton">ورود' +
      '<span class="qc-auth-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m11 6-6 6 6 6"/></svg></span>' +
      '</button>' +
      '<div class="qc-auth-error" id="qcAuthError" role="alert" aria-live="polite"></div>' +
      '</form>';
    doc.body.appendChild(overlay);

    var form = overlay.querySelector('#qcAuthForm');
    var input = overlay.querySelector('#qcAuthInput');
    var button = overlay.querySelector('#qcAuthButton');
    var error = overlay.querySelector('#qcAuthError');

    if (!config.supabaseUrl || !config.supabaseAnonKey) {
      error.textContent = 'اتصال برنامه به سرور تنظیم نشده است.';
      input.disabled = true;
      button.disabled = true;
      return;
    }

    var functionUrl = config.supabaseUrl.replace(/\/$/, '') +
      '/functions/v1/' + (config.functionName || 'mandegari-api');

    /* 26 Dec 2026: on the lab PC the first login kept timing out, yet
       opening the standalone mandegari site first made it work — the
       first DNS/TLS connection on that network is slower than the 15s
       timeout. Warm the connection as soon as the login screen shows
       (no password, no token, errors ignored, UI never blocked) so the
       real submit rides an established connection. */
    try {
      fetch(functionUrl, { method: 'OPTIONS' }).catch(function () { /* warm-up only */ });
    } catch (e) { /* warm-up only */ }

    function attemptLogin(password, isRetry) {
      /* 24 Dec 2026 incident: without a timeout a dead network left the
         button dimmed forever with no message. Abort after 15s and say so. */
      var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = controller ? global.setTimeout(function () { controller.abort(); }, 15000) : null;
      return fetch(functionUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: config.supabaseAnonKey },
        body: JSON.stringify({ action: 'login', password: password }),
        signal: controller ? controller.signal : undefined
      }).then(function (response) {
        if (timer) global.clearTimeout(timer);
        return response.json().catch(function () { return {}; }).then(function (data) {
          if (!response.ok || !data.token) {
            /* Server answered (e.g. wrong password): never retry. */
            var serverError = new Error(data.message || 'ورود انجام نشد. دوباره تلاش کنید.');
            serverError.fromServer = true;
            throw serverError;
          }
          return data.token;
        });
      }).catch(function (err) {
        if (timer) global.clearTimeout(timer);
        /* AbortError = our 15s timeout; TypeError = network failure
           (fetch rejects with an English message we must not show).
           One automatic retry for those only: the first attempt often
           pays the slow DNS/TLS warm-up on the lab network. */
        var networkFailure = err && !err.fromServer &&
          (err.name === 'AbortError' || err.name === 'TypeError');
        if (networkFailure && !isRetry) {
          error.style.color = 'var(--ql-muted)';
          error.textContent = 'در حال اتصال دوباره…';
          return attemptLogin(password, true);
        }
        throw err;
      });
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!input.value) { input.focus(); return; }
      button.disabled = true;
      error.style.color = '';
      error.textContent = '';
      attemptLogin(input.value, false).then(function (tokenValue) {
        try { global.sessionStorage.setItem(TOKEN_KEY, tokenValue); } catch (e) { /* ignore */ }
        input.value = '';
        teardown();
        try { global.dispatchEvent(new Event('qc-auth-login')); } catch (e) { /* ignore */ }
        /* Pages that boot their data layer on load (the mandegari
           section) need a fresh start now that a token exists. */
        if (doc.documentElement.hasAttribute('data-qc-auth-reload')) {
          global.location.reload();
        }
      }).catch(function (err) {
        var networkFailure = err && !err.fromServer &&
          (err.name === 'AbortError' || err.name === 'TypeError');
        error.style.color = '';
        error.textContent = networkFailure
          ? 'اتصال به سرور برقرار نشد؛ اینترنت را بررسی کن و دوباره تلاش کن.'
          : (err && err.message ? err.message : 'ارتباط با سرور انجام نشد. دوباره تلاش کنید.');
        input.value = '';
        button.disabled = false;
        input.focus();
      });
    });

    input.focus();
  }

  pollTimer = global.setInterval(checkToken, 500);
  global.addEventListener('focus', checkToken);

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', buildOverlay);
  } else {
    buildOverlay();
  }
})(window);
