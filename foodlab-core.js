/* QC Toolbox — shared core helpers: HTML escaping, safe localStorage access,
   Persian digit/number formatting, and cross-page theme synchronisation.
   Extracted in Phase AB from the copy-pasted per-page implementations so each
   helper has exactly one canonical definition. */
(function (global) {
  'use strict';

  /* ---------- HTML escaping ---------- */
  // DOM-based escaping — the established per-page pattern (lab-calc `esc`,
  // checklist `htmlEscape`, order-merge `escapeHtml`): assigning the value to
  // textContent and reading innerHTML back escapes it exactly as the browser
  // serialises text nodes.
  function escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = String(value ?? '');
    return div.innerHTML;
  }

  // Escaping for double-quoted attribute values (from order-merge, Phase AA).
  function escapeAttr(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ---------- safe localStorage access (JSON values) ---------- */
  function storageGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- Persian digits & number formatting ---------- */
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';

  function toFa(value) {
    return String(value).replace(/[0-9]/g, digit => persianDigits[Number(digit)]);
  }

  // Grouped thousands with Persian digits (order-merge `fmt`).
  function formatGrouped(value) {
    return toFa(Number(value).toLocaleString('en-US'));
  }

  // Grouped number with up to `digits` fraction digits (lab-calc `fmtNum`);
  // non-finite input renders as an em dash.
  function formatNumber(value, digits) {
    if (!Number.isFinite(value)) return '—';
    return toFa(value.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 }));
  }

  /* ---------- theme synchronisation ---------- */
  const THEME_KEY = 'qc-theme';

  function applyTheme(mode) {
    document.documentElement.setAttribute('data-theme', mode);
  }

  function currentTheme() {
    try { return localStorage.getItem(THEME_KEY) || 'light'; } catch (e) { return 'light'; }
  }

  function persistTheme(mode) {
    try { localStorage.setItem(THEME_KEY, mode); } catch (e) { /* the theme still applies for this session */ }
  }

  // Applies the stored theme immediately, then follows theme changes posted
  // by the host page. Unlike the per-page listeners this replaces, messages
  // are accepted ONLY from this origin (Phase AB security fix).
  function initThemeSync() {
    applyTheme(currentTheme());
    global.addEventListener('message', (event) => {
      if (event.origin !== global.location.origin) return;
      if (event.data && event.data.type === 'qc-theme') {
        applyTheme(event.data.mode);
        persistTheme(event.data.mode);
      }
    });
  }

  global.FoodLabCore = Object.freeze({
    escapeHtml,
    escapeAttr,
    storageGet,
    storageSet,
    toFa,
    formatGrouped,
    formatNumber,
    THEME_KEY,
    applyTheme,
    currentTheme,
    persistTheme,
    initThemeSync
  });
})(window);
