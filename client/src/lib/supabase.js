import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
// null until Supabase is connected: sign-in, accounts and the admin portal then say so instead of breaking
export const supabase = url && key ? createClient(url, key) : null;
