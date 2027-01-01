import { createClient } from '@supabase/supabase-js';

/* ============================================================
   SUPABASE CONNECTION
   The publishable key is meant to be public. What protects the data is the
   row level security on the workspaces table. Never put a secret or
   service_role key in this project: everything here reaches the browser.
   ============================================================ */
const URL = import.meta.env.VITE_SUPABASE_URL || 'https://nlpjtxbsxsunbaholgze.supabase.co';
const PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_ypK87WNEAudb1z5WgmXMng_PkWtSD29';

export const supabase = createClient(URL, PUBLISHABLE_KEY);
