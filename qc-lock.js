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
  var style = doc.createElement('style');
  style.textContent =
    'html.qc-locked body{visibility:hidden!important}' +
    '#qcLockOverlay{visibility:visible;position:fixed;inset:0;z-index:2147483647;' +
    'display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;' +
    'background:#0b1220;color:#eef4fb;font-family:Vazirmatn,Tahoma,Arial,sans-serif;direction:rtl}' +
    '#qcLockOverlay .qc-lock-card{width:100%;max-width:340px;background:#131e33;' +
    'border:1px solid #24365a;border-radius:18px;padding:28px 24px;box-sizing:border-box;text-align:center;' +
    'box-shadow:0 18px 50px rgba(0,0,0,.45)}' +
    '#qcLockOverlay h1{font-size:22px;margin:0 0 6px;font-weight:800}' +
    '#qcLockOverlay p{margin:0 0 20px;color:#9db4d4;font-size:14px;line-height:1.9}' +
    '#qcLockOverlay input{width:100%;box-sizing:border-box;padding:13px 14px;border-radius:12px;' +
    'border:1px solid #2c4470;background:#0b1220;color:#eef4fb;font:inherit;font-size:17px;' +
    'text-align:center;letter-spacing:2px;outline:none}' +
    '#qcLockOverlay input:focus{border-color:#3b82f6}' +
    '#qcLockOverlay button{width:100%;margin-top:12px;padding:13px;border:0;border-radius:12px;' +
    'background:#2563eb;color:#fff;font:inherit;font-size:16px;font-weight:700;cursor:pointer}' +
    '#qcLockOverlay button:disabled{opacity:.55;cursor:default}' +
    '#qcLockOverlay .qc-lock-error{min-height:24px;margin-top:12px;color:#f87171;font-size:14px}';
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
