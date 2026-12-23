/* QC Toolbox — light entry lock (Phase AG).
   Casual-access password screen for shared computers: only a salted SHA-256
   hash of the password lives here, never the password itself. Unlocking is
   scoped to the browser session (sessionStorage), so closing the browser
   re-locks the app. This is deliberately NOT real security — the app files
   are public and a technical user can bypass a client-side lock; it only
   stops someone who happens to reach the computer from opening the app.
   Loaded synchronously in <head> of the home page and every tool page so
   direct links to tools are locked too. The dashboard keeps its own
   Supabase Auth login and does not load this file. */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'qc-unlocked';
  var SALT = 'qc-toolbox-lock-v1:';
  var EXPECTED_HASH = '57174b5f7a07b6357a3a7c85b0226e04e7e12e04ea10239ec7aa8b18a3847d66';

  function isUnlocked() {
    try {
      return global.sessionStorage.getItem(STORAGE_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  global.QcLock = {
    lock: function () {
      try { global.sessionStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
      global.location.reload();
    }
  };

  if (isUnlocked()) return;

  var doc = global.document;

  /* Hide the page as early as possible; the overlay opts back into
     visibility so only the lock screen shows. */
  /* Neomorphic lock screen (inspired by the owner's reference): pale
     blue-white with soft curved corner shapes in light theme, deep navy
     variant in dark. Colours switch on html[data-theme], which every page
     sets from localStorage 'qc-theme' before this file runs. The
     !important guards beat generic bundle rules that otherwise shrink the
     overlay ([role=dialog] max-width) or restyle its input/button. */
  var style = doc.createElement('style');
  style.textContent =
    /* B Titr (already precached for the print forms) is the lock screen's
       typeface, per the owner's request; Vazirmatn/Tahoma stay as fallback. */
    '@font-face{font-family:"BTitr";src:url("./b-titr-bold.ttf") format("truetype");' +
    'font-style:normal;font-weight:700;font-display:swap}' +
    'html.qc-locked body{visibility:hidden!important}' +
    '#qcLockOverlay{--ql-bg1:#f2f7fd;--ql-bg2:#e2edf9;--ql-ink:#12263f;--ql-muted:#7d90a8;' +
    '--ql-tile:#f4f8fd;--ql-field:#f2f7fc;--ql-ring:rgba(120,165,225,.35);--ql-disc:rgba(165,200,240,.35);' +
    '--ql-sh-dark:rgba(163,183,214,.5);--ql-sh-light:rgba(255,255,255,.95);--ql-error:#d6455a;' +
    'visibility:visible;position:fixed;inset:0;z-index:2147483647;' +
    'width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;' +
    'margin:0!important;overflow:hidden;' +
    'display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;' +
    'background:linear-gradient(160deg,var(--ql-bg1),var(--ql-bg2));' +
    'color:var(--ql-ink);font-family:"BTitr",Vazirmatn,Tahoma,sans-serif;direction:rtl}' +
    'html[data-theme="dark"] #qcLockOverlay{--ql-bg1:#0d1f36;--ql-bg2:#081426;--ql-ink:#e8f2fb;' +
    '--ql-muted:#8fa9c4;--ql-tile:#12263f;--ql-field:#10233a;--ql-ring:rgba(70,130,200,.28);' +
    '--ql-disc:rgba(50,100,170,.25);--ql-sh-dark:rgba(2,8,18,.65);--ql-sh-light:rgba(90,140,200,.16);' +
    '--ql-error:#f28c95}' +
    '#qcLockOverlay::before{content:"";position:absolute;top:-150px;inset-inline-start:-150px;' +
    'width:340px;height:340px;border-radius:50%;border:34px solid var(--ql-ring);' +
    'box-shadow:0 0 0 26px var(--ql-disc);pointer-events:none}' +
    '#qcLockOverlay::after{content:"";position:absolute;bottom:-170px;inset-inline-end:-140px;' +
    'width:360px;height:360px;border-radius:50%;border:30px solid var(--ql-ring);' +
    'box-shadow:0 0 0 24px var(--ql-disc);pointer-events:none}' +
    '#qcLockOverlay .qc-lock-card{position:relative;z-index:1;width:100%;max-width:360px;' +
    'box-sizing:border-box;text-align:center}' +
    '#qcLockOverlay .qc-lock-tile{width:132px;height:132px;margin:0 auto 30px;border-radius:38px;' +
    'background:var(--ql-tile);display:flex;align-items:center;justify-content:center;' +
    'box-shadow:14px 14px 30px var(--ql-sh-dark),-14px -14px 30px var(--ql-sh-light)}' +
    '#qcLockOverlay .qc-lock-logo{width:84px;height:84px;display:block}' +
    '#qcLockOverlay h1{font-size:38px!important;margin:0 0 8px;font-weight:900;color:var(--ql-ink)}' +
    '#qcLockOverlay p{margin:0 0 34px;color:var(--ql-muted);font-size:18.5px;font-weight:600;line-height:1.9}' +
    '#qcLockOverlay .qc-lock-field{position:relative}' +
    '#qcLockOverlay .qc-lock-field svg{position:absolute;inset-inline-start:22px;top:50%;' +
    'transform:translateY(-50%);width:20px;height:20px;color:var(--ql-muted);pointer-events:none}' +
    '#qcLockOverlay input{width:100%!important;box-sizing:border-box;min-height:64px;' +
    'padding:16px 54px;border-radius:999px!important;border:1px solid rgba(255,255,255,.55)!important;' +
    'background:var(--ql-field)!important;color:var(--ql-ink)!important;' +
    'font-family:"BTitr",Vazirmatn,Tahoma,sans-serif!important;' +
    'font-size:20px!important;font-weight:700;text-align:center;letter-spacing:3px;outline:none;' +
    'box-shadow:7px 7px 18px var(--ql-sh-dark),-7px -7px 18px var(--ql-sh-light);' +
    'transition:box-shadow .15s ease}' +
    '#qcLockOverlay input::placeholder{color:var(--ql-muted)!important;font-weight:600!important;letter-spacing:0}' +
    '#qcLockOverlay input:focus{outline:none!important;box-shadow:7px 7px 18px var(--ql-sh-dark),-7px -7px 18px var(--ql-sh-light),' +
    '0 0 0 3px rgba(47,123,255,.35)}' +
    '#qcLockOverlay button{position:relative;width:100%;min-height:64px;margin-top:18px;padding:16px 54px;' +
    'border:0!important;border-radius:999px!important;' +
    'background:linear-gradient(90deg,#2f7bff,#1b5fe0)!important;color:#fff!important;' +
    'font-family:"BTitr",Vazirmatn,Tahoma,sans-serif!important;' +
    'font-size:20px!important;font-weight:800;cursor:pointer;' +
    'box-shadow:0 16px 30px rgba(47,123,255,.38)}' +
    '#qcLockOverlay button:active{filter:brightness(.96)}' +
    '#qcLockOverlay button:disabled{opacity:.55;cursor:default}' +
    '#qcLockOverlay .qc-lock-arrow{position:absolute;inset-inline-end:8px;top:50%;transform:translateY(-50%);' +
    'width:42px;height:42px;border-radius:50%;background:rgba(255,255,255,.22);' +
    'display:flex;align-items:center;justify-content:center}' +
    '#qcLockOverlay .qc-lock-arrow svg{width:20px;height:20px}' +
    '#qcLockOverlay .qc-lock-error{min-height:32px;margin-top:14px;color:var(--ql-error);' +
    'font-size:16px;font-weight:700;line-height:1.9}';
  (doc.head || doc.documentElement).appendChild(style);
  doc.documentElement.classList.add('qc-locked');

  var overlay = null;
  var pollTimer = null;

  function teardown() {
    if (pollTimer) { global.clearInterval(pollTimer); pollTimer = null; }
    global.removeEventListener('focus', checkFlag);
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
    doc.documentElement.classList.remove('qc-locked');
  }

  /* Tool pages run inside iframes on the home page: once the user unlocks
     there, the session flag appears and every locked frame lets itself in. */
  function checkFlag() {
    if (isUnlocked()) teardown();
  }

  function sha256Hex(text) {
    var bytes = new TextEncoder().encode(text);
    return global.crypto.subtle.digest('SHA-256', bytes).then(function (buffer) {
      return Array.prototype.map.call(new Uint8Array(buffer), function (b) {
        return b.toString(16).padStart(2, '0');
      }).join('');
    });
  }

  function buildOverlay() {
    if (overlay || isUnlocked()) { checkFlag(); return; }
    overlay = doc.createElement('div');
    overlay.id = 'qcLockOverlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'قفل ورود جعبه‌ابزار QC');
    overlay.innerHTML =
      '<form class="qc-lock-card" id="qcLockForm">' +
      '<div class="qc-lock-tile"><img class="qc-lock-logo" src="qc-toolbox-logo-symbol.webp" alt="" width="84" height="84" aria-hidden="true"></div>' +
      '<h1>جعبه‌ابزار QC</h1>' +
      '<p>برای ورود، رمز را وارد کنید</p>' +
      '<div class="qc-lock-field">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/></svg>' +
      '<input id="qcLockInput" type="password" inputmode="numeric" autocomplete="current-password" aria-label="رمز ورود" placeholder="رمز عبور">' +
      '</div>' +
      '<button type="submit" id="qcLockButton">ورود' +
      '<span class="qc-lock-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m11 6-6 6 6 6"/></svg></span>' +
      '</button>' +
      '<div class="qc-lock-error" id="qcLockError" role="alert" aria-live="polite"></div>' +
      '</form>';
    doc.body.appendChild(overlay);

    var form = overlay.querySelector('#qcLockForm');
    var input = overlay.querySelector('#qcLockInput');
    var button = overlay.querySelector('#qcLockButton');
    var error = overlay.querySelector('#qcLockError');

    if (!global.crypto || !global.crypto.subtle) {
      error.textContent = 'این مرورگر امکان بررسی رمز را ندارد؛ برنامه را با یک مرورگر به‌روز و از نشانی امن (HTTPS) باز کنید.';
      input.disabled = true;
      button.disabled = true;
      return;
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      button.disabled = true;
      sha256Hex(SALT + input.value).then(function (hash) {
        if (hash === EXPECTED_HASH) {
          try { global.sessionStorage.setItem(STORAGE_KEY, '1'); } catch (e) { /* ignore */ }
          teardown();
        } else {
          error.textContent = 'رمز نادرست است';
          input.value = '';
          button.disabled = false;
          input.focus();
        }
      }).catch(function () {
        error.textContent = 'بررسی رمز ممکن نشد؛ دوباره تلاش کنید.';
        button.disabled = false;
      });
    });

    input.focus();
  }

  pollTimer = global.setInterval(checkFlag, 500);
  global.addEventListener('focus', checkFlag);

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', buildOverlay);
  } else {
    buildOverlay();
  }
})(window);
