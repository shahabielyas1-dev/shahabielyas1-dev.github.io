# راه‌اندازی دادهٔ مشترک روی Supabase (فاز ۱)

این قدم فقط سمت سرور است؛ برنامه هنوز به `qc-api` وصل نیست و با انجام‌نشدنش
هم مثل امروز کار می‌کند. همه‌چیز در همان پروژهٔ ماندگاری
(`ulamcsanfwgdwgjxevgd`) ساخته می‌شود و رمز یا سکرت تازه‌ای لازم نیست:
تابع تازه همان توکن رمز مشترک و همان سکرت `MANDEGARI_ALLOWED_ORIGINS` را
می‌خواند که برای `mandegari-api` تنظیم شده‌اند.

## قدم‌ها

1. **ساخت جدول‌ها:** در داشبورد Supabase پروژهٔ ماندگاری، بخش **SQL Editor**
   را باز کنید، کل محتوای `server/sql/qc-shared-data.sql` را بچسبانید و
   **Run** بزنید. اجرای دوباره‌اش بی‌خطر است.
2. **ساخت تابع:** بخش **Edge Functions** ← **Deploy a new function** (یا
   **Create function**)؛ نام دقیق تابع: `qc-api`.
3. **چسباندن کد:** کل محتوای `server/edge-functions/qc-api/index.ts` را در
   ویرایشگر تابع بچسبانید و **Deploy** بزنید.
4. **بررسی سکرت‌ها:** در **Edge Functions ← Secrets** مطمئن شوید
   `MANDEGARI_TOKEN_SECRET` و `MANDEGARI_ALLOWED_ORIGINS` از قبل هستند
   (برای ماندگاری تنظیم شده‌اند و مقدارشان دست نمی‌خورد). سکرت تازه‌ای
   اضافه نکنید.
5. **تست دستی:** از مرورگر برنامه روی `https://qc.elysub.ir` وارد شوید تا
   توکن داشته باشید، بعد در کنسول مرورگر این درخواست را بزنید
   (توکن از sessionStorage خوانده می‌شود و جایی کپی نمی‌شود):

   ```js
   await fetch('https://ulamcsanfwgdwgjxevgd.supabase.co/functions/v1/qc-api', {
     method: 'POST',
     headers: {
       'content-type': 'application/json',
       'x-mandegari-token': sessionStorage.getItem('mandegari-token')
     },
     body: JSON.stringify({ action: 'templatesList' })
   }).then(r => r.json())
   ```

   پاسخ درست در شروع: `{ templates: [] }`. اگر `401` آمد یعنی وارد نشده‌اید؛
   اگر `403` آمد یعنی مبدأ در سکرت مبدأهای مجاز نیست؛ اگر `500` آمد یعنی
   جدول‌ها ساخته نشده‌اند یا کد تابع کامل چسبانده نشده است.

## برگشت

- خاموش‌کردن تابع `qc-api` از داشبورد کافی است؛ برنامه و ماندگاری دست‌نخورده
  می‌مانند.
- حذف کامل (فقط اگر دادهٔ مشترکی ثبت نشده باشد) در SQL Editor:

  ```sql
  drop table if exists public.qc_checklist_runs;
  drop table if exists public.qc_export_reports;
  drop table if exists public.qc_lab_records;
  drop table if exists public.qc_inspection_records;
  drop table if exists public.qc_checklist_templates;
  ```
