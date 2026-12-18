import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

let client: SupabaseClient | null = null;
if (url && anonKey) {
  try {
    client = createClient(url, anonKey);
  } catch (err) {
    console.warn('[supabase] realtime client unavailable:', err);
    client = null;
  }
}

export default client;
