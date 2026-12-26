/* فرم‌های ماندگاری — بخش داخلی جعبه‌ابزار QC (فاز AH ادغام).
   همان منطق برنامهٔ مستقل ماندگاری؛ ورود و نصب تکراری حذف شده و ورود
   مشترک آزمایشگاه (qc-auth.js) و سرویس‌ورکر واحد جعبه‌ابزار جای آن را
   گرفته‌اند. داده‌ها روی همان بک‌اند و جدول‌های قبلی می‌مانند. */
(function () {
  'use strict';
  const J = window.MandegariJalali;
  const P = window.MandegariPrint;
  /* Unified app (Phase AH): configuration and the shared lab login come
     from qc-config.js / qc-auth.js; this section has no login of its own. */
  const config = window.QC_CONFIG || {};
  const configured = Boolean(config.supabaseUrl && config.supabaseAnonKey);
  const $ = id => document.getElementById(id);
  const faNumber = value => Number(value).toLocaleString('fa-IR');
  const faYear = value => String(value).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const faDate = date => date ? `${faNumber(date.jd)} ${MONTHS[date.jm - 1]} ${faYear(date.jy)}` : '';
  const faDateShort = date => date ? `${faNumber(date.jd)} ${MONTHS[date.jm - 1]}` : '';
  let products = [];
  let activeFilter = 'all';
  let calendarCursor = J.todayTehran();
  let calendarStart = null;
  let calendarEnd = null;
  const MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  let token = sessionStorage.getItem('mandegari-token') || '';

  const logoImg = $('mandegariLogo');
  if (logoImg && window.MANDEGARI_MEDIA) logoImg.src = window.MANDEGARI_MEDIA.logo;

  function toast(message) {
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove('show'), 4200);
  }
  function setBusy(button, busy, text) {
    if (!button) return;
    if (busy) {
      button.dataset.originalText = button.textContent;
      button.textContent = text || 'در حال انجام…';
      button.disabled = true;
    } else {
      button.textContent = button.dataset.originalText || button.textContent;
      button.disabled = false;
    }
  }
  async function api(action, payload = {}, isRetry = false) {
    if (!configured) throw new Error('اتصال ابری برنامه تنظیم نشده است.');
    /* Same 15s timeout as the login (qc-auth.js): a dead network must
       surface a Persian error, never hang the section silently. */
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
    let response;
    try {
      response = await fetch(`${config.supabaseUrl.replace(/\/$/, '')}/functions/v1/${config.functionName || 'mandegari-api'}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          apikey: config.supabaseAnonKey,
          ...(token ? { 'x-mandegari-token': token } : {})
        },
        body: JSON.stringify({ action, ...payload }),
        signal: controller ? controller.signal : undefined
      });
    } catch (err) {
      if (err && (err.name === 'AbortError' || err.name === 'TypeError')) {
        /* One automatic retry, read-only actions only: the first
           connection on the lab network can outlast the timeout
           (26 Dec 2026), but a retried mutation could apply twice. */
        if (!isRetry && (action === 'list' || action === 'pushPublicKey')) {
          return api(action, payload, true);
        }
        throw new Error('اتصال به سرور برقرار نشد؛ اینترنت را بررسی کن و دوباره تلاش کن.');
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
    let data = {};
    try { data = await response.json(); } catch { /* پاسخ نامعتبر پایین مدیریت می‌شود */ }
    if (!response.ok) {
      if (response.status === 401 && action !== 'login') logout();
      throw new Error(data.message || 'ارتباط با سرور انجام نشد. دوباره تلاش کنید.');
    }
    return data;
  }
  function testState(test) {
    if (test.status === 'done') return 'done';
    const today = J.format(J.todayTehran());
    if (test.due_jalali === today) return 'today';
    return J.compare(J.parse(test.due_jalali), J.todayTehran()) < 0 ? 'overdue' : 'upcoming';
  }
  function allTests() {
    return products.flatMap(product => (product.tests || []).map(test => ({ product, test, state: testState(test) })));
  }
  /* Production range for UI lines, same data as the print form
     (production_start_jalali/production_end_jalali), formatted like the
     date-range button: short start, full end, single date when equal. */
  function productionRangeText(product) {
    const start = J.parse(product.production_start_jalali);
    const end = J.parse(product.production_end_jalali);
    if (!start || !end) return '';
    return J.compare(start, end) === 0
      ? `تولید: ${faDate(start)}`
      : `تولید: ${faDateShort(start)} تا ${faDate(end)}`;
  }
  /* Earliest not-done test of a product — its test-date priority. */
  function nextPendingTest(product) {
    return (product.tests || [])
      .filter(test => test.status !== 'done')
      .sort((a, b) => a.due_date.localeCompare(b.due_date))[0] || null;
  }
  function renderStats() {
    const tests = allTests();
    const count = state => tests.filter(item => item.state === state).length;
    $('statToday').textContent = faNumber(count('today'));
    $('statOverdue').textContent = faNumber(count('overdue'));
    $('statUpcoming').textContent = faNumber(count('upcoming'));
    $('appbarDate').textContent = faDate(J.todayTehran());
    renderUrgent(tests);
  }
  function renderUrgent(tests = allTests()) {
    const rank = { overdue: 0, today: 1, upcoming: 2, done: 3 };
    const urgent = tests
      .filter(item => item.state === 'overdue' || item.state === 'today')
      .sort((a, b) => rank[a.state] - rank[b.state] || a.test.due_date.localeCompare(b.test.due_date));
    const next = tests
      .filter(item => item.state === 'upcoming')
      .sort((a, b) => a.test.due_date.localeCompare(b.test.due_date))
      .slice(0, urgent.length ? 2 : 5);
    const visible = [...urgent, ...next];
    $('urgentEmpty').hidden = visible.length > 0;
    $('urgentList').innerHTML = visible.map(({ product, test, state }) => {
      const stateText = { overdue: 'گذشته و انجام‌نشده', today: 'سررسید امروز', upcoming: 'سررسید پیش‌رو' }[state];
      return `<article class="task-card ${state}">
        <div class="task-copy">
          <strong>${P.escapeHtml(product.name)} · ${P.escapeHtml(product.size)}</strong>
          <span>${P.escapeHtml(test.interval_label)} · ${stateText} · ${faDate(J.parse(test.due_jalali))}</span>
          <span>${productionRangeText(product)}</span>
        </div>
        <button class="task-action" type="button" data-action="toggle-test" data-id="${P.escapeHtml(test.id)}" data-status="done">انجام شد</button>
      </article>`;
    }).join('');
  }
  function productMatches(product) {
    const query = $('searchInput').value.trim().toLocaleLowerCase('fa');
    const filter = activeFilter;
    const textMatches = !query || `${product.name} ${product.size}`.toLocaleLowerCase('fa').includes(query);
    const statusMatches = filter === 'all' || (product.tests || []).some(test => testState(test) === filter);
    return textMatches && statusMatches;
  }
  function renderProducts() {
    renderStats();
    renderSheets();
    let visible = products.filter(productMatches);
    if (activeFilter === 'upcoming') {
      /* «پیش‌رو»: nearest test first — same priority as «اولویت انجام»
         (overdue, today, then nearest due date). Other filters keep
         the server order. */
      const rank = { overdue: 0, today: 1, upcoming: 2, done: 3 };
      visible = [...visible].sort((a, b) => {
        const nextA = nextPendingTest(a);
        const nextB = nextPendingTest(b);
        if (!nextA || !nextB) return nextA ? -1 : nextB ? 1 : 0;
        return rank[testState(nextA)] - rank[testState(nextB)]
          || nextA.due_date.localeCompare(nextB.due_date);
      });
    }
    $('emptyState').hidden = visible.length > 0;
    $('productList').innerHTML = visible.map(product => {
      const tests = product.tests || [];
      const next = tests.find(test => test.status !== 'done');
      const nextState = next ? testState(next) : 'done';
      const nextText = next
        ? `${next.interval_label} · ${faDateShort(J.parse(next.due_jalali))}`
        : 'همه انجام شده';
      return `
      <article class="product">
        <div class="product-main">
          <div class="product-copy">
            <div class="product-title">${P.escapeHtml(product.name)}<span class="size-badge">${P.escapeHtml(product.size)}</span></div>
            <div class="product-meta">تولید: ${faDate(J.parse(product.production_start_jalali))} تا ${faDate(J.parse(product.production_end_jalali))}</div>
          </div>
          <div class="next-test ${nextState}">
            <span>تست بعدی</span>
            <strong>${P.escapeHtml(nextText)}</strong>
          </div>
        </div>
        <details>
          <summary>مشاهدهٔ پنج تست</summary>
          <div class="tests">
            ${tests.map(test => {
              const state = testState(test);
              const stateText = { today: 'امروز', overdue: 'گذشته', upcoming: 'پیش‌رو', done: 'انجام‌شده' }[state];
              return `<div class="test ${state}">
                <div class="test-copy">
                  <strong>${P.escapeHtml(test.interval_label)}</strong>
                  <span>${faDate(J.parse(test.due_jalali))}</span>
                </div>
                <span class="state">${stateText}</span>
                ${test.archived_at ? '<span class="archived-mark">بایگانی‌شده</span>' : ''}
                ${test.status === 'done' ? `<button class="small-button" type="button" data-action="edit-result" data-id="${P.escapeHtml(test.id)}">نتیجه</button>` : ''}
                <button class="small-button" type="button" data-action="toggle-test" data-id="${P.escapeHtml(test.id)}" data-status="${test.status === 'done' ? 'pending' : 'done'}">
                  ${test.status === 'done' ? 'برگرداندن' : 'انجام شد'}
                </button>
              </div>`;
            }).join('')}
          </div>
          <div class="product-actions">
            <button class="small-button" type="button" data-action="edit" data-id="${P.escapeHtml(product.id)}">ویرایش محصول</button>
            <button class="small-button danger" type="button" data-action="delete" data-id="${P.escapeHtml(product.id)}">حذف محصول</button>
          </div>
        </details>
      </article>`;
    }).join('');
  }
  async function loadProducts() {
    const data = await api('list');
    products = Array.isArray(data.products) ? data.products : [];
    renderProducts();
  }
  function showView(name) {
    const pageTitles = { dashboard: 'امروز', add: 'ثبت محصول', products: 'محصولات', print: 'چاپ فرم' };
    $('appbarPageTitle').textContent = pageTitles[name] || 'امروز';
    document.querySelectorAll('[data-view-panel]').forEach(panel => {
      panel.classList.toggle('is-active', panel.dataset.viewPanel === name);
    });
    document.querySelectorAll('.bottom-nav [data-go-view]').forEach(button => {
      button.classList.toggle('is-active', button.dataset.goView === name);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function selectedSize() {
    return document.querySelector('input[name="productSize"]:checked')?.value || '';
  }
  function setSelectedSize(value) {
    document.querySelectorAll('input[name="productSize"]').forEach(input => {
      input.checked = input.value === String(value || '');
    });
  }
  /* --- فهرست محصولات جعبه‌ابزار در ثبت ---
     نام محصول از کاتالوگ مشترک جعبه‌ابزار انتخاب می‌شود تا هر بار تایپ
     نشود: اول نسخهٔ داخلی/کش محلی (همان کلید qc-product-catalog ابزار
     لبنیات)، بعد product_catalog سرور (خواندن عمومی qc_settings).
     فقط محصولات فعال می‌آیند؛ انتخاب محصول سایز را هم تنظیم می‌کند و
     تغییر دستی سایز همچنان ممکن است. «سایر / ورود دستی» برای محصولی
     است که در کاتالوگ نیست. */
  const MANUAL_PRODUCT = '__manual__';
  let catalogProducts = [];
  function activeCatalog(raw) {
    if (!window.QCProductCatalog) return [];
    return QCProductCatalog.normalizeCatalog(raw).filter(product => product.active === true);
  }
  function renderCatalogOptions() {
    const select = $('productCatalogSelect');
    if (!select) return;
    const previous = select.value;
    select.replaceChildren(new Option('— انتخاب از فهرست محصولات —', ''));
    [
      { type: 'standard', label: 'محصولات عادی' },
      { type: 'restaurant', label: 'محصولات ویژه رستوران — اسلیو' }
    ].forEach(groupInfo => {
      const items = catalogProducts.filter(product => product.productionType === groupInfo.type);
      if (!items.length) return;
      const group = document.createElement('optgroup');
      group.label = groupInfo.label;
      items.forEach(product => group.appendChild(new Option(product.displayName, product.id)));
      select.appendChild(group);
    });
    select.appendChild(new Option('سایر / ورود دستی', MANUAL_PRODUCT));
    if (Array.from(select.options).some(option => option.value === previous)) select.value = previous;
  }
  function syncCatalogSelection() {
    const select = $('productCatalogSelect');
    const manual = select.value === MANUAL_PRODUCT;
    $('manualNameField').hidden = !manual;
    if (manual) return;
    const product = catalogProducts.find(item => item.id === select.value);
    $('productName').value = product ? product.name : '';
    if (product && (product.volumeMl === 200 || product.volumeMl === 1000)) {
      setSelectedSize(product.volumeMl);
    }
  }
  async function loadCatalog() {
    catalogProducts = activeCatalog(null);
    try {
      const cached = localStorage.getItem('qc-product-catalog');
      if (cached) catalogProducts = activeCatalog(JSON.parse(cached));
    } catch { /* نسخهٔ داخلی می‌ماند */ }
    renderCatalogOptions();
    if (!configured) return;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
    try {
      const response = await fetch(
        `${config.supabaseUrl.replace(/\/$/, '')}/rest/v1/qc_settings?key=eq.product_catalog&select=value`,
        {
          headers: { apikey: config.supabaseAnonKey, Authorization: `Bearer ${config.supabaseAnonKey}` },
          signal: controller ? controller.signal : undefined
        });
      if (!response.ok) return;
      const rows = await response.json();
      const value = Array.isArray(rows) && rows[0] ? rows[0].value : null;
      if (!value) return;
      catalogProducts = activeCatalog(value);
      try { localStorage.setItem('qc-product-catalog', JSON.stringify(value)); } catch { /* کش اختیاری */ }
      const before = $('productCatalogSelect').value;
      renderCatalogOptions();
      /* انتخاب قبلی کاربر (از جمله سایز دستی) دست نخورد؛ فقط اگر محصول
         انتخاب‌شده از کاتالوگ تازه حذف شده باشد نام پاک می‌شود. */
      if (before && before !== MANUAL_PRODUCT && $('productCatalogSelect').value !== before) {
        $('productName').value = '';
      }
    } catch { /* آفلاین: نسخهٔ کش/داخلی کافی است */ }
    finally { if (timer) clearTimeout(timer); }
  }
  function updateDateRangeButton() {
    const start = J.parse($('productionStart').value);
    const end = J.parse($('productionEnd').value);
    if (start && end) {
      $('dateRangeTitle').textContent = J.compare(start, end) === 0
        ? faDate(start)
        : `${faDateShort(start)} تا ${faDate(end)}`;
      $('dateRangeSubtitle').textContent = 'برای تغییر بازه، دوباره انتخاب کنید';
    } else {
      $('dateRangeTitle').textContent = 'انتخاب از تقویم';
      $('dateRangeSubtitle').textContent = 'روز شروع و پایان تولید را انتخاب کنید';
    }
  }
  function logout() {
    /* One shared login for the whole toolbox: clearing the token and
       reloading brings back the unified login screen (qc-auth.js). */
    token = '';
    if (window.QcAuth) QcAuth.lock();
    else { sessionStorage.removeItem('mandegari-token'); location.reload(); }
  }
  function updatePreview() {
    const end = J.parse($('productionEnd').value);
    $('duePreview').hidden = !end;
    $('duePreviewList').innerHTML = end
      ? J.dueDates(end).map(test => `<div class="due-chip"><span>${test.interval_label}</span><b>${faDateShort(J.parse(test.due_jalali))}</b></div>`).join('')
      : '';
    updateDateRangeButton();
  }
  function resetForm() {
    $('productForm').reset();
    $('editingId').value = '';
    $('formTitle').textContent = 'محصول جدید';
    $('saveProductButton').textContent = 'ثبت محصول';
    setSelectedSize('');
    syncCatalogSelection();
    $('cancelEditButton').hidden = true;
    $('formError').textContent = '';
    updatePreview();
  }
  function editProduct(id) {
    const product = products.find(p => p.id === id);
    if (!product) return;
    $('editingId').value = product.id;
    const match = catalogProducts.find(item =>
      item.name === product.name && item.volumeMl === Number(product.size));
    $('productCatalogSelect').value = match ? match.id : MANUAL_PRODUCT;
    $('productName').value = product.name;
    $('manualNameField').hidden = Boolean(match);
    setSelectedSize(product.size);
    $('productionStart').value = product.production_start_jalali;
    $('productionEnd').value = product.production_end_jalali;
    $('formTitle').textContent = 'ویرایش محصول';
    $('saveProductButton').textContent = 'ذخیرهٔ تغییرات';
    $('cancelEditButton').hidden = false;
    updatePreview();
    showView('add');
    setTimeout(() => $(match ? 'productCatalogSelect' : 'productName').focus(), 60);
  }
  /* --- ثبت نتیجهٔ آزمون و بایگانی برگه‌ها ---
     «انجام شد» پنجرهٔ نتیجه را باز می‌کند؛ نام آزمونگر روی همین دستگاه
     برای پیش‌پرکردن نگه داشته می‌شود. برگهٔ جاری هر بازه ردیف‌های
     بایگانی‌نشده است؛ برگهٔ کامل (۳۵ ردیف نتیجه‌دار) چاپ و بایگانی
     می‌شود و ردیف‌ها از فرم جاری کنار می‌روند ولی حذف نمی‌شوند. */
  const TESTER_KEY = 'mandegari-tester-name';
  let resultTestId = null;
  function findTest(id) {
    for (const product of products) {
      const test = (product.tests || []).find(item => item.id === id);
      if (test) return { product, test };
    }
    return null;
  }
  function parseDecimal(value) {
    const normalized = String(value || '')
      .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/[٫,/]/g, '.')
      .trim();
    if (!normalized) return null;
    const number = Number(normalized);
    return Number.isFinite(number) ? number : NaN;
  }
  function openResultDialog(id) {
    const found = findTest(id);
    if (!found) return;
    const { product, test } = found;
    resultTestId = id;
    $('resultTitle').textContent = test.status === 'done' ? 'نتیجهٔ آزمون' : 'انجام شد';
    $('resultSubmit').textContent = test.status === 'done' ? 'ذخیرهٔ نتیجه' : 'ثبت و انجام شد';
    $('resultProduct').textContent =
      `${product.name} · ${product.size} — تست ${test.interval_label} · سررسید ${faDate(J.parse(test.due_jalali))}`;
    $('resultPh').value = test.ph ?? '';
    $('resultAcidity').value = test.acidity ?? '';
    $('resultTaste').checked = test.taste_ok === true;
    $('resultTexture').checked = test.texture_ok === true;
    $('resultTester').value = test.tester_name || localStorage.getItem(TESTER_KEY) || '';
    $('resultNotes').value = test.notes || '';
    $('resultError').textContent = '';
    const dialog = $('resultDialog');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    setTimeout(() => $(test.ph == null ? 'resultPh' : 'resultTester').focus(), 60);
  }
  function closeResultDialog() {
    const dialog = $('resultDialog');
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    resultTestId = null;
  }
  function hasResult(test) {
    return Boolean(test.tester_name) || test.ph != null || test.acidity != null;
  }
  function currentSheetEntries(intervalKey) {
    return products
      .map(product => ({ product, test: (product.tests || []).find(t => t.interval_key === intervalKey) }))
      .filter(entry => entry.test && !entry.test.archived_at)
      .sort((a, b) => a.test.due_date.localeCompare(b.test.due_date)
        || String(a.product.name).localeCompare(String(b.product.name), 'fa'));
  }
  function archivedSheets() {
    const groups = new Map();
    for (const { test } of allTests()) {
      if (!test.archived_at) continue;
      const key = `${test.interval_key}|${test.archived_at}`;
      if (!groups.has(key)) {
        groups.set(key, {
          interval: J.INTERVALS.find(item => item.key === test.interval_key),
          archivedAt: test.archived_at, count: 0
        });
      }
      groups.get(key).count += 1;
    }
    return [...groups.values()].sort((a, b) => b.archivedAt.localeCompare(a.archivedAt));
  }
  function renderSheets() {
    $('sheetList').innerHTML = J.INTERVALS.map(interval => {
      const sheet = currentSheetEntries(interval.key).slice(0, P.ROWS_PER_PAGE);
      const filled = sheet.filter(entry => entry.test.status === 'done' && hasResult(entry.test));
      const full = filled.length >= P.ROWS_PER_PAGE;
      return `<article class="sheet-card">
        <div class="sheet-head">
          <strong>فرم ${interval.label}</strong>
          <span class="sheet-progress">${faNumber(filled.length)} از ${faNumber(P.ROWS_PER_PAGE)} ردیف برگهٔ جاری پر شده</span>
        </div>
        <div class="sheet-bar"><i style="width:${Math.round(filled.length / P.ROWS_PER_PAGE * 100)}%"></i></div>
        <div class="sheet-actions">
          <button class="small-button" type="button" data-action="print-sheet" data-interval="${interval.key}">چاپ فرم جاری</button>
          <button class="small-button" type="button" data-action="archive-sheet" data-interval="${interval.key}" ${full ? '' : 'disabled'}>چاپ برگهٔ کامل و انتقال به بایگانی</button>
          ${filled.length && !full ? `<button class="small-button" type="button" data-action="archive-partial" data-interval="${interval.key}">بایگانی دستی همین برگه</button>` : ''}
        </div>
      </article>`;
    }).join('');
    const sheets = archivedSheets();
    $('archiveEmpty').hidden = sheets.length > 0;
    $('archiveList').innerHTML = sheets.map(sheet => `<article class="archive-card">
        <div class="archive-copy">
          <strong>فرم ${P.escapeHtml(sheet.interval?.label || '')}</strong>
          <span>${faNumber(sheet.count)} ردیف · بایگانی در ${faDate(J.fromGregorian(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date(sheet.archivedAt))))}</span>
        </div>
        <button class="small-button" type="button" data-action="reprint-archive"
          data-interval="${P.escapeHtml(sheet.interval?.key || '')}"
          data-archived-at="${P.escapeHtml(sheet.archivedAt)}">چاپ دوباره</button>
      </article>`).join('');
  }
  async function archiveSheet(intervalKey, partial, button) {
    const sheet = currentSheetEntries(intervalKey).slice(0, P.ROWS_PER_PAGE);
    const filled = sheet.filter(entry => entry.test.status === 'done' && hasResult(entry.test));
    const interval = J.INTERVALS.find(item => item.key === intervalKey);
    if (!filled.length) return;
    if (partial && !confirm(`برگهٔ فرم ${interval.label} هنوز کامل نشده است (${filled.length} از ${P.ROWS_PER_PAGE} ردیف). همین ردیف‌های نتیجه‌دار چاپ و بایگانی شوند؟`)) return;
    printHtml(P.buildFormPages(products, interval));
    if (!confirm('برگه چاپ شد؟ با تأیید، این ردیف‌ها به بایگانی منتقل می‌شوند و برگهٔ تازه شروع می‌شود.')) return;
    setBusy(button, true, 'در حال بایگانی…');
    try {
      const data = await api('archiveTests', { testIds: filled.map(entry => entry.test.id) });
      await loadProducts();
      toast(`${faNumber(data.archived ?? filled.length)} ردیف به بایگانی منتقل شد.`);
    } finally { setBusy(button, false); }
  }

  function printHtml(html) {
    $('printArea').innerHTML = html;
    requestAnimationFrame(() => setTimeout(() => window.print(), 80));
  }
  function urlBase64ToUint8Array(value) {
    const padding = '='.repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    return Uint8Array.from([...raw].map(ch => ch.charCodeAt(0)));
  }
  function withTimeout(promise, milliseconds, message) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), milliseconds); })
    ]).finally(() => clearTimeout(timer));
  }
  async function enableNotifications(button) {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      throw new Error('مرورگر این دستگاه اعلان وب را پشتیبانی نمی‌کند.');
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('اجازهٔ اعلان داده نشد.');
    const registration = await withTimeout(navigator.serviceWorker.ready, 10000, 'فعال‌سازی اعلان طول کشید؛ دوباره تلاش کنید.');
    const { publicKey } = await api('pushPublicKey');
    if (!publicKey) throw new Error('کلید اعلان روی سرور تنظیم نشده است.');
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await withTimeout(registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      }), 15000, 'فعال‌سازی اعلان طول کشید؛ دوباره تلاش کنید.');
    }
    await api('pushSubscribe', { subscription: subscription.toJSON() });
    button.classList.add('is-active');
    button.setAttribute('aria-label', 'اعلان‌ها فعال است');
    button.title = 'اعلان ساعت ۹ صبح فعال است';
    toast('اعلان سررسید ساعت ۹ صبح برای این دستگاه فعال شد.');
  }

  function calendarDateLabel(date) {
    return date ? faDate(date) : 'انتخاب نشده';
  }
  function renderCalendar() {
    const { jy, jm } = calendarCursor;
    $('calendarMonth').value = String(jm);
    $('calendarYear').value = String(jy);
    $('calendarStartLabel').textContent = calendarDateLabel(calendarStart);
    $('calendarEndLabel').textContent = calendarDateLabel(calendarEnd);
    $('calendarConfirm').disabled = !(calendarStart && calendarEnd);
    $('calendarHint').textContent = !calendarStart
      ? 'روز شروع تولید را انتخاب کنید.'
      : !calendarEnd
        ? 'حالا روز پایان تولید را انتخاب کنید.'
        : 'بازه انتخاب شد؛ تأیید کنید.';
    const first = { jy, jm, jd: 1 };
    const gregorian = new Date(`${J.toGregorian(first)}T12:00:00Z`);
    const offset = (gregorian.getUTCDay() + 1) % 7; // شنبه آغاز هفته است
    const cells = [];
    for (let i = 0; i < offset; i += 1) cells.push('<span class="calendar-blank"></span>');
    for (let jd = 1; jd <= J.monthLength(jy, jm); jd += 1) {
      const date = { jy, jm, jd };
      const classes = ['calendar-day'];
      if (J.compare(date, J.todayTehran()) === 0) classes.push('is-today');
      if (calendarStart && J.compare(date, calendarStart) === 0) classes.push('is-start');
      if (calendarEnd && J.compare(date, calendarEnd) === 0) classes.push('is-end');
      if (calendarStart && calendarEnd && J.compare(date, calendarStart) > 0 && J.compare(date, calendarEnd) < 0) classes.push('in-range');
      const day = new Date(`${J.toGregorian(date)}T12:00:00Z`).getUTCDay();
      if (day === 5) classes.push('is-friday');
      cells.push(`<button type="button" role="gridcell" class="${classes.join(' ')}" data-calendar-date="${J.format(date)}" aria-label="${faDate(date)}">${faNumber(jd)}</button>`);
    }
    $('calendarGrid').innerHTML = cells.join('');
  }
  function openCalendar() {
    calendarStart = J.parse($('productionStart').value);
    calendarEnd = J.parse($('productionEnd').value);
    calendarCursor = calendarEnd || calendarStart || J.todayTehran();
    renderCalendar();
    const dialog = $('calendarDialog');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }
  function closeCalendar() {
    const dialog = $('calendarDialog');
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }
  function chooseCalendarDate(date) {
    if (!calendarStart || (calendarStart && calendarEnd)) {
      calendarStart = date;
      calendarEnd = null;
    } else if (J.compare(date, calendarStart) < 0) {
      calendarEnd = calendarStart;
      calendarStart = date;
    } else {
      calendarEnd = date;
    }
    renderCalendar();
  }
  function moveCalendarMonth(delta) {
    const total = calendarCursor.jy * 12 + calendarCursor.jm - 1 + delta;
    calendarCursor = { jy: Math.floor(total / 12), jm: total % 12 + 1, jd: 1 };
    renderCalendar();
  }

  $('logoutButton').addEventListener('click', () => logout());
  $('cancelEditButton').addEventListener('click', () => { resetForm(); showView('products'); });
  document.querySelectorAll('[data-go-view]').forEach(button => {
    button.addEventListener('click', () => showView(button.dataset.goView));
  });
  document.querySelectorAll('[data-filter-jump]').forEach(button => {
    button.addEventListener('click', () => {
      activeFilter = button.dataset.filterJump;
      document.querySelectorAll('[data-filter]').forEach(chip => chip.classList.toggle('is-active', chip.dataset.filter === activeFilter));
      renderProducts();
      showView('products');
    });
  });
  document.querySelectorAll('[data-filter]').forEach(button => {
    button.addEventListener('click', () => {
      activeFilter = button.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach(chip => chip.classList.toggle('is-active', chip === button));
      renderProducts();
    });
  });
  $('dateRangeButton').addEventListener('click', openCalendar);
  $('calendarClose').addEventListener('click', closeCalendar);
  $('calendarDialog').addEventListener('click', event => {
    if (event.target === $('calendarDialog')) closeCalendar();
  });
  $('calendarGrid').addEventListener('click', event => {
    const button = event.target.closest('[data-calendar-date]');
    if (button) chooseCalendarDate(J.parse(button.dataset.calendarDate));
  });
  $('calendarPrev').addEventListener('click', () => moveCalendarMonth(-1));
  $('calendarNext').addEventListener('click', () => moveCalendarMonth(1));
  $('calendarMonth').addEventListener('change', event => {
    calendarCursor = { ...calendarCursor, jm: Number(event.target.value), jd: 1 };
    renderCalendar();
  });
  $('calendarYear').addEventListener('change', event => {
    calendarCursor = { ...calendarCursor, jy: Number(event.target.value), jd: 1 };
    renderCalendar();
  });
  $('calendarClear').addEventListener('click', () => {
    calendarStart = null;
    calendarEnd = null;
    renderCalendar();
  });
  document.querySelectorAll('[data-quick-range]').forEach(button => {
    button.addEventListener('click', () => {
      const today = J.todayTehran();
      const days = { today: 0, '3days': 2, '7days': 6 }[button.dataset.quickRange] || 0;
      calendarStart = J.addDays(today, -days);
      calendarEnd = today;
      calendarCursor = today;
      renderCalendar();
    });
  });
  $('calendarConfirm').addEventListener('click', () => {
    if (!calendarStart || !calendarEnd) return;
    $('productionStart').value = J.format(calendarStart);
    $('productionEnd').value = J.format(calendarEnd);
    $('formError').textContent = '';
    updatePreview();
    closeCalendar();
  });
  $('productForm').addEventListener('submit', async event => {
    event.preventDefault();
    const start = J.parse($('productionStart').value);
    const end = J.parse($('productionEnd').value);
    $('formError').textContent = '';
    if (!$('productName').value.trim()) {
      $('formError').textContent = 'محصول را از فهرست انتخاب کنید یا نام آن را دستی وارد کنید.';
      $($('productCatalogSelect').value === MANUAL_PRODUCT ? 'productName' : 'productCatalogSelect').focus();
      return;
    }
    if (!selectedSize()) {
      $('formError').textContent = 'سایز محصول را انتخاب کنید.';
      return;
    }
    if (!start || !end) {
      $('formError').textContent = 'بازهٔ تولید را از تقویم انتخاب کنید.';
      openCalendar();
      return;
    }
    if (J.compare(start, end) > 0) {
      $('formError').textContent = 'تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد.';
      return;
    }
    const button = $('saveProductButton');
    setBusy(button, true, 'در حال ذخیره…');
    try {
      await api('saveProduct', { product: {
        id: $('editingId').value || null,
        name: $('productName').value.trim(),
        size: selectedSize(),
        production_start_jalali: J.format(start),
        production_end_jalali: J.format(end)
      }});
      const wasEditing = Boolean($('editingId').value);
      resetForm();
      await loadProducts();
      showView('products');
      toast(wasEditing ? 'تغییرات محصول ذخیره شد.' : 'محصول و هر پنج سررسید ماندگاری ثبت شد.');
    } catch (error) {
      $('formError').textContent = error.message;
    } finally { setBusy(button, false); }
  });
  $('productCatalogSelect').addEventListener('change', () => {
    syncCatalogSelection();
    if ($('productCatalogSelect').value === MANUAL_PRODUCT) {
      /* نام محصول کاتالوگی قبلی در فیلد دستی نماند تا تایپ به آن نچسبد. */
      $('productName').value = '';
      $('productName').focus();
    }
  });
  $('searchInput').addEventListener('input', renderProducts);
  $('refreshButton').addEventListener('click', async event => {
    setBusy(event.currentTarget, true, 'در حال به‌روزرسانی…');
    try { await loadProducts(); toast('فهرست به‌روز شد.'); }
    catch (error) { toast(error.message); }
    finally { setBusy(event.currentTarget, false); }
  });
  document.addEventListener('click', async event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    try {
      if (button.dataset.action === 'edit') editProduct(button.dataset.id);
      if (button.dataset.action === 'delete') {
        const product = products.find(p => p.id === button.dataset.id);
        if (!confirm(`محصول «${product?.name || ''}» و هر پنج سررسید آن حذف شود؟`)) return;
        setBusy(button, true, 'در حال حذف…');
        await api('deleteProduct', { id: button.dataset.id });
        await loadProducts();
        toast('محصول حذف شد.');
      }
      if (button.dataset.action === 'toggle-test') {
        if (button.dataset.status === 'done') { openResultDialog(button.dataset.id); return; }
        setBusy(button, true, 'در حال ثبت…');
        await api('setTestStatus', { testId: button.dataset.id, status: button.dataset.status });
        await loadProducts();
      }
      if (button.dataset.action === 'edit-result') openResultDialog(button.dataset.id);
      if (button.dataset.action === 'print-sheet') {
        const interval = J.INTERVALS.find(item => item.key === button.dataset.interval);
        printHtml(P.buildFormPages(products, interval));
      }
      if (button.dataset.action === 'archive-sheet') await archiveSheet(button.dataset.interval, false, button);
      if (button.dataset.action === 'archive-partial') await archiveSheet(button.dataset.interval, true, button);
      if (button.dataset.action === 'reprint-archive') {
        const interval = J.INTERVALS.find(item => item.key === button.dataset.interval);
        printHtml(P.buildFormPages(products, interval, { archivedAt: button.dataset.archivedAt }));
      }
    } catch (error) { toast(error.message); }
  });
  $('resultClose').addEventListener('click', closeResultDialog);
  $('resultCancel').addEventListener('click', closeResultDialog);
  $('resultDialog').addEventListener('click', event => {
    if (event.target === $('resultDialog')) closeResultDialog();
  });
  $('resultForm').addEventListener('submit', async event => {
    event.preventDefault();
    if (!resultTestId) return;
    const ph = parseDecimal($('resultPh').value);
    const acidity = parseDecimal($('resultAcidity').value);
    const tester = $('resultTester').value.trim();
    const notes = $('resultNotes').value.trim();
    const fail = message => { $('resultError').textContent = message; };
    if (Number.isNaN(ph) || (ph !== null && (ph < 0 || ph > 14))) return fail('مقدار pH باید عددی بین ۰ تا ۱۴ باشد.');
    if (Number.isNaN(acidity) || (acidity !== null && (acidity < 0 || acidity > 5))) return fail('مقدار اسیدیته باید عددی بین ۰ تا ۵ باشد.');
    if (!tester) { $('resultTester').focus(); return fail('نام آزمونگر را وارد کنید.'); }
    const button = $('resultSubmit');
    setBusy(button, true, 'در حال ثبت…');
    try {
      await api('setTestStatus', {
        testId: resultTestId, status: 'done',
        result: {
          ph, acidity,
          taste_ok: $('resultTaste').checked,
          texture_ok: $('resultTexture').checked,
          tester_name: tester,
          notes: notes || null
        }
      });
      localStorage.setItem(TESTER_KEY, tester);
      const savedId = resultTestId;
      closeResultDialog();
      await loadProducts();
      /* Old server versions ignore result fields: warn instead of
         silently losing the measurements. */
      const saved = findTest(savedId);
      if (saved && !hasResult(saved.test)) {
        toast('تست انجام‌شده ثبت شد، ولی نتیجه روی سرور ذخیره نشد؛ نسخهٔ سرور قدیمی است.');
      } else {
        toast('نتیجهٔ آزمون ثبت شد.');
      }
    } catch (error) { fail(error.message); }
    finally { setBusy(button, false); }
  });
  $('printAllButton').addEventListener('click', () => printHtml(P.buildAllForms(products, J.INTERVALS)));
  $('notificationButton').addEventListener('click', async event => {
    const button = event.currentTarget;
    if (button.disabled) return;
    button.disabled = true;
    button.classList.add('is-busy');
    button.setAttribute('aria-busy', 'true');
    toast('در حال فعال‌سازی اعلان…');
    try { await enableNotifications(button); }
    catch (error) { toast(error.message); }
    finally {
      button.disabled = false;
      button.classList.remove('is-busy');
      button.removeAttribute('aria-busy');
    }
  });

  $('calendarMonth').innerHTML = MONTHS.map((name, index) => `<option value="${index + 1}">${name}</option>`).join('');
  const currentYear = J.todayTehran().jy;
  $('calendarYear').innerHTML = Array.from({ length: 11 }, (_, index) => currentYear - 5 + index)
    .map(year => `<option value="${year}">${faYear(year)}</option>`).join('');
  $('appbarDate').textContent = faDate(J.todayTehran());
  updatePreview();

  if ('serviceWorker' in navigator) {
    /* The unified toolbox service worker also carries the shelf-life
       push handlers, so notifications work from this origin. */
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(registration => registration.update()).catch(() => {});
  }
  loadCatalog();
  if (token && configured) {
    loadProducts().catch(error => toast(error.message));
  }
})();
