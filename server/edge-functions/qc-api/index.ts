// برنامهٔ واحد آزمایشگاه — API دادهٔ مشترک روی Supabase Edge Functions
// فاز ۱ انتقال دادهٔ مشترک: فقط سمت سرور؛ برنامه هنوز به این تابع وصل نیست.
//
// احراز هویت عمداً همان مدل mandegari-api است: همان توکن رمز مشترک
// آزمایشگاه (هدر x-mandegari-token) و همان سکرت مبدأهای مجاز خوانده
// می‌شود، پس نه رمز تازه‌ای لازم است نه سکرت تازه‌ای. ورود (login) در
// mandegari-api می‌ماند و اینجا اکشن ورود نداریم.
// Secrets لازم در Supabase (همه از قبل برای mandegari-api تنظیم شده‌اند):
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// MANDEGARI_TOKEN_SECRET, MANDEGARI_ALLOWED_ORIGINS (جدا با ویرگول)
import { createClient } from 'npm:@supabase/supabase-js@2';

function env(name: string) { return Deno.env.get(name) || ''; }
function allowedOrigin(req: Request) {
  const origin = req.headers.get('origin') || '';
  const allowed = env('MANDEGARI_ALLOWED_ORIGINS').split(',').map(x => x.trim()).filter(Boolean);
  return allowed.includes(origin) ? origin : '';
}
function corsHeaders(req: Request) {
  const origin = allowedOrigin(req);
  return {
    ...(origin ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {}),
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type, apikey, x-mandegari-token, x-cron-secret',
    'access-control-max-age': '86400'
  };
}
function json(req: Request, status: number, value: unknown) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...corsHeaders(req), 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}
function fail(req: Request, status: number, message: string) {
  return json(req, status, { message });
}
function safeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}
function bytesToBase64Url(bytes: Uint8Array) {
  let binary = '';
  bytes.forEach(byte => binary += String.fromCharCode(byte));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function base64UrlToBytes(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(padded), ch => ch.charCodeAt(0));
}
async function hmac(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  return bytesToBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value))));
}
// همان توکنی که mandegari-api هنگام ورود صادر می‌کند؛ scope عمداً همان است.
async function verifyToken(token: string) {
  const [payload, signature] = String(token || '').split('.');
  const secret = env('MANDEGARI_TOKEN_SECRET');
  if (!payload || !signature || secret.length < 32) return false;
  if (!safeEqual(signature, await hmac(secret, payload))) return false;
  try {
    const data = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload)));
    return data.scope === 'mandegari-lab' && Number(data.exp) > Math.floor(Date.now() / 1000);
  } catch { return false; }
}

function adminClient() {
  const url = env('SUPABASE_URL'), role = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !role) throw new Error('SUPABASE_NOT_CONFIGURED');
  return createClient(url, role, { auth: { persistSession: false, autoRefreshToken: false } });
}

// ---------- اعتبارسنجی ورودی ----------
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}
function cleanText(value: unknown, max: number) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text.length <= max ? text : null;
}
function expertName(value: unknown) {
  const name = cleanText(value, 80);
  return name ? name : null;
}
function jsonSize(value: unknown) {
  try { return new TextEncoder().encode(JSON.stringify(value)).length; }
  catch { return Infinity; }
}
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function recordedAt(value: unknown) {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) return null;
  // ساعت دستگاه ممکن است کمی جلو باشد؛ آیندهٔ دور پذیرفته نمی‌شود.
  if (time > Date.now() + 24 * 60 * 60 * 1000) return null;
  return new Date(time).toISOString();
}
function pageParams(body: any) {
  const limit = Math.min(200, Math.max(1, Math.floor(Number(body.limit)) || 50));
  const offset = Math.max(0, Math.floor(Number(body.offset)) || 0);
  return { limit, offset };
}

// آیتم‌های قالب و بازرسی: آرایه‌ای از اشیای کوچک با متن محدود.
function cleanItems(value: unknown, withStatus: boolean) {
  if (!Array.isArray(value) || value.length > 500) return null;
  const items: any[] = [];
  for (const raw of value) {
    if (!isPlainObject(raw)) return null;
    const text = cleanText(raw.text, 500);
    if (!text) return null;
    const item: any = { id: cleanText(raw.id, 80) || '', text };
    if (withStatus) {
      if (!['pass', 'fail', 'pending'].includes(String(raw.status))) return null;
      item.status = raw.status;
    }
    items.push(item);
  }
  return jsonSize(items) <= 131072 ? items : null;
}

// ---------- قالب‌های چک‌لیست ----------
async function templatesList(req: Request, admin: any) {
  const { data, error } = await admin.from('qc_checklist_templates')
    .select('*').is('deleted_at', null).order('updated_at', { ascending: false });
  if (error) throw error;
  return json(req, 200, { templates: data || [] });
}

async function templateSave(req: Request, admin: any, body: any) {
  const input = body.template || {};
  const name = cleanText(input.name, 160);
  const editor = expertName(body.expertName);
  const items = cleanItems(input.items, false);
  if (!isUuid(input.id) || !name || !editor || !items) {
    return fail(req, 400, 'نام قالب، آیتم‌ها یا نام کارشناس معتبر نیست.');
  }
  const expected = Number(input.expectedVersion);
  const { data: existing, error: readError } = await admin.from('qc_checklist_templates')
    .select('id, version, deleted_at').eq('id', input.id).maybeSingle();
  if (readError) throw readError;

  if (!existing) {
    if (expected !== 0) return fail(req, 409, 'قالب روی سرور پیدا نشد؛ اول تازه‌سازی کن.');
    const { data, error } = await admin.from('qc_checklist_templates').insert({
      id: input.id, name, items, version: 1, updated_by: editor,
      updated_at: new Date().toISOString()
    }).select('*').single();
    if (error) throw error;
    return json(req, 200, { template: data });
  }
  if (existing.deleted_at) return fail(req, 409, 'این قالب حذف شده است؛ اول تازه‌سازی کن.');
  if (!Number.isInteger(expected) || expected !== existing.version) {
    return fail(req, 409, 'همکار دیگری قالب را تغییر داده است؛ اول تازه‌سازی کن تا تغییرش گم نشود.');
  }
  // شرط نسخه در خودِ به‌روزرسانی هم هست تا دو ذخیرهٔ هم‌زمان روی هم ننشینند.
  const { data, error } = await admin.from('qc_checklist_templates').update({
    name, items, version: existing.version + 1, updated_by: editor,
    updated_at: new Date().toISOString()
  }).eq('id', input.id).eq('version', existing.version).is('deleted_at', null)
    .select('*').maybeSingle();
  if (error) throw error;
  if (!data) return fail(req, 409, 'همکار دیگری قالب را تغییر داده است؛ اول تازه‌سازی کن تا تغییرش گم نشود.');
  return json(req, 200, { template: data });
}

async function templateDelete(req: Request, admin: any, body: any) {
  const editor = expertName(body.expertName);
  if (!isUuid(body.id) || !editor) return fail(req, 400, 'قالب یا نام کارشناس معتبر نیست.');
  const { error } = await admin.from('qc_checklist_templates').update({
    deleted_at: new Date().toISOString(), deleted_by: editor,
    updated_at: new Date().toISOString()
  }).eq('id', body.id).is('deleted_at', null);
  if (error) throw error;
  return json(req, 200, { ok: true });
}

// ---------- سوابق فقط‌افزودنی ----------
const RECORD_TABLES: Record<string, string> = {
  inspection: 'qc_inspection_records',
  lab: 'qc_lab_records',
  export: 'qc_export_reports'
};

function recordRow(kind: string, input: any) {
  const expert = expertName(input.expertName);
  const at = recordedAt(input.recordedAt);
  if (!isUuid(input.id) || !expert || !at) return null;
  if (kind === 'inspection') {
    const batch = cleanText(input.batch, 120);
    const items = cleanItems(input.items, true);
    const notes = cleanText(input.notes ?? '', 2000);
    const templateName = cleanText(input.templateName ?? '', 160);
    if (!batch || !items || notes === null || templateName === null) return null;
    if (input.templateId != null && !isUuid(input.templateId)) return null;
    return {
      id: input.id, template_id: input.templateId ?? null,
      template_name: templateName, batch, expert_name: expert,
      notes, items, recorded_at: at
    };
  }
  if (kind === 'lab') {
    const testId = cleanText(input.testId, 60);
    const sampleId = cleanText(input.sampleId ?? '', 120);
    if (!testId || sampleId === null || !isPlainObject(input.payload)
      || jsonSize(input.payload) > 65536) return null;
    return {
      id: input.id, test_id: testId, expert_name: expert,
      sample_id: sampleId, payload: input.payload, recorded_at: at
    };
  }
  // export
  if (!isPlainObject(input.payload) || jsonSize(input.payload) > 262144) return null;
  return { id: input.id, expert_name: expert, payload: input.payload, recorded_at: at };
}

async function recordAppend(req: Request, admin: any, body: any) {
  const kind = String(body.kind || '');
  const table = RECORD_TABLES[kind];
  const row = table ? recordRow(kind, body.record || {}) : null;
  if (!table || !row) return fail(req, 400, 'رکورد یا نام کارشناس معتبر نیست.');
  // ضدتکرار: ارسال دوباره با همان شناسه رکورد دوم نمی‌سازد.
  const { data, error } = await admin.from(table)
    .upsert(row, { onConflict: 'id', ignoreDuplicates: true }).select('id');
  if (error) throw error;
  return json(req, 200, { ok: true, duplicate: !(data && data.length) });
}

async function recordsList(req: Request, admin: any, body: any) {
  const kind = String(body.kind || '');
  const table = RECORD_TABLES[kind];
  if (!table) return fail(req, 400, 'نوع سابقه معتبر نیست.');
  const { limit, offset } = pageParams(body);
  let query = admin.from(table).select('*', { count: 'exact' })
    .is('deleted_at', null)
    .order('recorded_at', { ascending: false })
    .range(offset, offset + limit - 1);
  if (kind === 'inspection' && body.templateId != null) {
    if (!isUuid(body.templateId)) return fail(req, 400, 'قالب معتبر نیست.');
    query = query.eq('template_id', body.templateId);
  }
  if (kind === 'lab' && body.testId != null) {
    const testId = cleanText(body.testId, 60);
    if (!testId) return fail(req, 400, 'آزمون معتبر نیست.');
    query = query.eq('test_id', testId);
  }
  const { data, error, count } = await query;
  if (error) throw error;
  return json(req, 200, { records: data || [], total: count ?? (data || []).length, limit, offset });
}

async function recordDelete(req: Request, admin: any, body: any) {
  const kind = String(body.kind || '');
  const table = RECORD_TABLES[kind];
  const expert = expertName(body.expertName);
  if (!table || !isUuid(body.id) || !expert) {
    return fail(req, 400, 'رکورد یا نام کارشناس معتبر نیست.');
  }
  // حذف نرم فقط برای رکورد خود شخص؛ رکورد در بایگانی سرور می‌ماند.
  const { data, error } = await admin.from(table).update({
    deleted_at: new Date().toISOString(), deleted_by: expert
  }).eq('id', body.id).eq('expert_name', expert).is('deleted_at', null)
    .select('id').maybeSingle();
  if (error) throw error;
  if (!data) return fail(req, 403, 'فقط رکورد خودت را می‌توانی حذف کنی.');
  return json(req, 200, { ok: true });
}

// ---------- اجرای چک‌لیست ----------
async function runsList(req: Request, admin: any, body: any) {
  if (!isUuid(body.templateId)) return fail(req, 400, 'قالب معتبر نیست.');
  let query = admin.from('qc_checklist_runs').select('*')
    .eq('template_id', body.templateId).is('deleted_at', null)
    .order('updated_at', { ascending: false }).limit(50);
  if (body.date != null) {
    if (!DATE_RE.test(String(body.date))) return fail(req, 400, 'تاریخ معتبر نیست.');
    query = query.eq('run_date', body.date);
  }
  if (body.status != null) {
    if (!['open', 'closed'].includes(String(body.status))) {
      return fail(req, 400, 'وضعیت اجرا معتبر نیست.');
    }
    query = query.eq('status', body.status);
  }
  const { data, error } = await query;
  if (error) throw error;
  return json(req, 200, { runs: data || [] });
}

async function runSave(req: Request, admin: any, body: any) {
  const input = body.run || {};
  const editor = expertName(body.expertName);
  const shift = cleanText(input.shift ?? '', 40);
  if (!isUuid(input.id) || !isUuid(input.templateId) || !editor || shift === null
    || !DATE_RE.test(String(input.runDate || ''))
    || !isPlainObject(input.state) || jsonSize(input.state) > 131072) {
    return fail(req, 400, 'اجرا یا نام کارشناس معتبر نیست.');
  }
  const expected = Number(input.expectedVersion);
  const { data: existing, error: readError } = await admin.from('qc_checklist_runs')
    .select('id, version, status, deleted_at').eq('id', input.id).maybeSingle();
  if (readError) throw readError;

  if (!existing) {
    if (expected !== 0) return fail(req, 409, 'اجرا روی سرور پیدا نشد؛ اول تازه‌سازی کن.');
    const { data, error } = await admin.from('qc_checklist_runs').insert({
      id: input.id, template_id: input.templateId, run_date: input.runDate,
      shift, expert_name: editor, last_edited_by: editor, state: input.state,
      status: 'open', version: 1, updated_at: new Date().toISOString()
    }).select('*').single();
    if (error) throw error;
    return json(req, 200, { run: data });
  }
  if (existing.deleted_at || existing.status !== 'open') {
    return fail(req, 409, 'این اجرا بسته شده است؛ اول تازه‌سازی کن.');
  }
  if (!Number.isInteger(expected) || expected !== existing.version) {
    return fail(req, 409, 'همکار دیگری این اجرا را تغییر داده است؛ اول تازه‌سازی کن.');
  }
  const { data, error } = await admin.from('qc_checklist_runs').update({
    state: input.state, shift, last_edited_by: editor,
    version: existing.version + 1, updated_at: new Date().toISOString()
  }).eq('id', input.id).eq('version', existing.version).eq('status', 'open')
    .is('deleted_at', null).select('*').maybeSingle();
  if (error) throw error;
  if (!data) return fail(req, 409, 'همکار دیگری این اجرا را تغییر داده است؛ اول تازه‌سازی کن.');
  return json(req, 200, { run: data });
}

async function runClose(req: Request, admin: any, body: any) {
  const editor = expertName(body.expertName);
  if (!isUuid(body.id) || !editor) return fail(req, 400, 'اجرا یا نام کارشناس معتبر نیست.');
  const now = new Date().toISOString();
  const { data, error } = await admin.from('qc_checklist_runs').update({
    status: 'closed', closed_at: now, last_edited_by: editor, updated_at: now
  }).eq('id', body.id).eq('status', 'open').is('deleted_at', null)
    .select('*').maybeSingle();
  if (error) throw error;
  if (!data) return fail(req, 409, 'این اجرا قبلاً بسته شده است.');
  return json(req, 200, { run: data });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== 'POST') return fail(req, 405, 'روش درخواست معتبر نیست.');
  let body: any;
  try { body = await req.json(); }
  catch { return fail(req, 400, 'درخواست خوانا نیست.'); }
  if (!allowedOrigin(req)) return fail(req, 403, 'مبدأ برنامه مجاز نیست.');

  try {
    const admin = adminClient();
    if (!await verifyToken(req.headers.get('x-mandegari-token') || '')) {
      return fail(req, 401, 'نشست شما تمام شده است؛ دوباره وارد شوید.');
    }
    const action = String(body.action || '');
    if (action === 'templatesList') return await templatesList(req, admin);
    if (action === 'templateSave') return await templateSave(req, admin, body);
    if (action === 'templateDelete') return await templateDelete(req, admin, body);
    if (action === 'recordAppend') return await recordAppend(req, admin, body);
    if (action === 'recordsList') return await recordsList(req, admin, body);
    if (action === 'recordDelete') return await recordDelete(req, admin, body);
    if (action === 'runsList') return await runsList(req, admin, body);
    if (action === 'runSave') return await runSave(req, admin, body);
    if (action === 'runClose') return await runClose(req, admin, body);
    return fail(req, 400, 'کار درخواستی شناخته نشد.');
  } catch (error) {
    console.error('qc-api error', error);
    return fail(req, 500, 'خطای داخلی سرور رخ داد. تنظیمات پایگاه داده و تابع را بررسی کنید.');
  }
});
