// One-time change (16 Dec 2026), run once by the production deploy and then removed: Murukulu goes on sale.
import { createClient } from "@supabase/supabase-js";

if (process.env.VERCEL && process.env.VERCEL_ENV !== "production") process.exit(0);
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { error } = await db.from("settings").upsert({ key: "stock:murukulu", value: "available", updated_at: new Date().toISOString() });
if (error) throw new Error(error.message);
console.log("[products] murukulu: available");
