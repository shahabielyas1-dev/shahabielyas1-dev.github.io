-- برنامهٔ واحد آزمایشگاه — جدول‌های دادهٔ مشترک (فاز ۱ انتقال دادهٔ مشترک)
-- این فایل را یک‌بار در SQL Editor پروژهٔ Supabase ماندگاری
-- (ulamcsanfwgdwgjxevgd) اجرا کنید. اجرای دوباره‌اش بی‌خطر است.
-- هیچ سیاستی برای anon/authenticated ساخته نمی‌شود؛ دسترسی داده فقط از
-- Edge Function ‏(qc-api) با service_role است، مثل جدول‌های ماندگاری.
--
-- تصمیم‌های تأییدشدهٔ مالک (۲۴ دسامبر ۲۰۲۶):
-- نام کارشناس روی هر رکورد الزامی است؛ رکورد ثبت‌شده ویرایش نمی‌شود
-- (فقط افزودنی) و حذف نرم فقط برای رکورد خود شخص است؛ حذف خودکار و
-- سقف تعداد روی سرور نداریم؛ قالب‌ها را همه با کنترل نسخه ویرایش می‌کنند.

create extension if not exists pgcrypto;

-- قالب‌های چک‌لیست: مشترک، قابل ویرایش با کنترل نسخه، حذف نرم.
create table if not exists public.qc_checklist_templates (
  id uuid primary key,
  name text not null check (char_length(trim(name)) between 1 and 160),
  items jsonb not null default '[]'::jsonb
    check (jsonb_typeof(items) = 'array' and pg_column_size(items) <= 131072),
  version integer not null default 1 check (version >= 1),
  updated_by text not null check (char_length(trim(updated_by)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by text
);
create index if not exists qc_checklist_templates_live_idx
  on public.qc_checklist_templates (updated_at desc)
  where deleted_at is null;

-- سوابق بازرسی: فقط افزودنی؛ شناسه را کلاینت می‌سازد تا ارسال دوباره
-- رکورد تکراری نسازد. template_id عمداً کلید خارجی نیست تا ترتیب انتقال
-- داده و حذف نرم قالب، سابقه را نشکند.
create table if not exists public.qc_inspection_records (
  id uuid primary key,
  template_id uuid,
  template_name text not null default ''
    check (char_length(template_name) <= 160),
  batch text not null check (char_length(trim(batch)) between 1 and 120),
  expert_name text not null check (char_length(trim(expert_name)) between 1 and 80),
  notes text not null default '' check (char_length(notes) <= 2000),
  items jsonb not null default '[]'::jsonb
    check (jsonb_typeof(items) = 'array' and pg_column_size(items) <= 131072),
  recorded_at timestamptz not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by text
);
create index if not exists qc_inspection_records_live_idx
  on public.qc_inspection_records (recorded_at desc)
  where deleted_at is null;
create index if not exists qc_inspection_records_template_idx
  on public.qc_inspection_records (template_id, recorded_at desc)
  where deleted_at is null;

-- سابقهٔ محاسبات آزمایشگاه: فقط افزودنی؛ بدنهٔ رکورد فعلی ابزار در payload.
create table if not exists public.qc_lab_records (
  id uuid primary key,
  test_id text not null check (char_length(trim(test_id)) between 1 and 60),
  expert_name text not null check (char_length(trim(expert_name)) between 1 and 80),
  sample_id text not null default '' check (char_length(sample_id) <= 120),
  payload jsonb not null
    check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) <= 65536),
  recorded_at timestamptz not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by text
);
create index if not exists qc_lab_records_live_idx
  on public.qc_lab_records (test_id, recorded_at desc)
  where deleted_at is null;

-- سابقهٔ آمار صادرات: فقط افزودنی؛ بدنهٔ گزارش فعلی ابزار در payload.
create table if not exists public.qc_export_reports (
  id uuid primary key,
  expert_name text not null check (char_length(trim(expert_name)) between 1 and 80),
  payload jsonb not null
    check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) <= 262144),
  recorded_at timestamptz not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by text
);
create index if not exists qc_export_reports_live_idx
  on public.qc_export_reports (recorded_at desc)
  where deleted_at is null;

-- اجرای چک‌لیست: هر نوبت/انجام‌دهنده رکورد جدا دارد تا دو همکار هم‌زمان
-- روی یک قالب روی هم ننشینند. با بستن اجرا، سابقهٔ بازرسی ساخته می‌شود.
create table if not exists public.qc_checklist_runs (
  id uuid primary key,
  template_id uuid not null,
  run_date date not null,
  shift text not null default '' check (char_length(shift) <= 40),
  expert_name text not null check (char_length(trim(expert_name)) between 1 and 80),
  last_edited_by text not null check (char_length(trim(last_edited_by)) between 1 and 80),
  state jsonb not null default '{}'::jsonb
    check (jsonb_typeof(state) = 'object' and pg_column_size(state) <= 131072),
  status text not null default 'open' check (status in ('open', 'closed')),
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  deleted_at timestamptz,
  deleted_by text
);
create index if not exists qc_checklist_runs_open_idx
  on public.qc_checklist_runs (template_id, run_date, status)
  where deleted_at is null;

alter table public.qc_checklist_templates enable row level security;
alter table public.qc_inspection_records enable row level security;
alter table public.qc_lab_records enable row level security;
alter table public.qc_export_reports enable row level security;
alter table public.qc_checklist_runs enable row level security;

revoke all on table public.qc_checklist_templates from anon, authenticated;
revoke all on table public.qc_inspection_records from anon, authenticated;
revoke all on table public.qc_lab_records from anon, authenticated;
revoke all on table public.qc_export_reports from anon, authenticated;
revoke all on table public.qc_checklist_runs from anon, authenticated;
