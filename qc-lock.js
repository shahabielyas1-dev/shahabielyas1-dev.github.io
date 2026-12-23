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
  /* Theme-aware via the app's own --fl-* variables (defined per page bundle
     for :root and :root[data-theme="dark"]); fallbacks are the light values.
     The !important guards beat generic bundle rules that otherwise shrink
     the overlay ([role=dialog] max-width) or restyle its input/button. */
  var style = doc.createElement('style');
  style.textContent =
    'html.qc-locked body{visibility:hidden!important}' +
    '#qcLockOverlay{visibility:visible;position:fixed;inset:0;z-index:2147483647;' +
    'width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;' +
    'margin:0!important;overflow-y:auto;' +
    'display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;' +
    'background:var(--fl-bg,#f1f8fb);' +
    'background:radial-gradient(ellipse at 72% -12%,color-mix(in srgb,var(--fl-teal,#16b7c4) 14%,transparent),transparent 40%),var(--fl-bg,#f1f8fb);' +
    'color:var(--fl-ink,#17354b);font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl}' +
    '#qcLockOverlay .qc-lock-card{width:100%;max-width:360px;background:var(--fl-surface,#ffffff);' +
    'border:1px solid var(--fl-line,#dcebf1);border-radius:24px;padding:32px 26px 22px;box-sizing:border-box;text-align:center;' +
    'box-shadow:var(--fl-shadow,0 10px 28px rgba(27,86,111,.075))}' +
    '#qcLockOverlay .qc-lock-logo{width:64px;height:64px;border-radius:18px;display:block;margin:0 auto 14px}' +
    '#qcLockOverlay h1{font-size:21px;margin:0 0 4px;font-weight:800;color:var(--fl-ink,#17354b)}' +
    '#qcLockOverlay p{margin:0 0 22px;color:var(--fl-muted,#688393);font-size:14px;font-weight:600;line-height:1.9}' +
    '#qcLockOverlay input{width:100%!important;box-sizing:border-box;min-height:52px;padding:13px 14px;border-radius:14px;' +
    'border:1px solid var(--fl-line,#dcebf1)!important;background:var(--fl-surface-soft,#f7fbfd)!important;' +
    'color:var(--fl-ink,#17354b)!important;font:inherit;font-size:17px!important;font-weight:700;' +
    'text-align:center;letter-spacing:3px;outline:none;transition:border-color .15s ease,box-shadow .15s ease}' +
    '#qcLockOverlay input:focus{border-color:var(--fl-teal,#16b7c4)!important;' +
    'box-shadow:0 0 0 3px color-mix(in srgb,var(--fl-teal,#16b7c4) 22%,transparent)}' +
    '#qcLockOverlay button{width:100%;min-height:52px;margin-top:12px;padding:13px;border:1px solid var(--fl-teal,#16b7c4)!important;' +
    'border-radius:14px;background:var(--fl-teal,#16b7c4)!important;color:#fff!important;' +
    'font:inherit;font-size:16px;font-weight:800;cursor:pointer}' +
    '#qcLockOverlay button:active{filter:brightness(.96)}' +
    '#qcLockOverlay button:disabled{opacity:.55;cursor:default}' +
    '#qcLockOverlay .qc-lock-error{min-height:26px;margin-top:12px;color:var(--fl-red,#ee6875);' +
    'font-size:14px;font-weight:700;line-height:1.9}';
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
      '<img class="qc-lock-logo" src="qc-toolbox-logo-symbol.webp" alt="" width="64" height="64" aria-hidden="true">' +
      '<h1>جعبه‌ابزار QC</h1>' +
      '<p>برای ورود، رمز را وارد کنید</p>' +
      '<input id="qcLockInput" type="password" inputmode="numeric" autocomplete="current-password" aria-label="رمز ورود">' +
      '<button type="submit" id="qcLockButton">ورود</button>' +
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
