/* QC Toolbox — shared public configuration (Phase AH merge).
   Only public values live here: the Supabase project URL and the publishable
   anon key (already used by index/dashboard/dairy). The shared lab password
   is checked server-side by the mandegari-api Edge Function and never
   appears in client code. */
(function (global) {
  'use strict';
  global.QC_CONFIG = {
    supabaseUrl: 'https://ulamcsanfwgdwgjxevgd.supabase.co',
    supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVsYW1jc2FuZndnZHdnanhldmdkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5Nzk0MTEsImV4cCI6MjExMzU1NTQxMX0.T3V7yi8tmUC5jmwiq9XIYYE9qdiwYE8Fs1fbapaIlRM',
    functionName: 'mandegari-api'
  };
})(window);
