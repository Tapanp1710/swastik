// One-time product change (16 Dec 2026), run once by the production deploy and then removed.
// Safe to run twice: the rename finds nothing the second time.
import { createClient } from "@supabase/supabase-js";

if (process.env.VERCEL && process.env.VERCEL_ENV !== "production") process.exit(0);
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const now = new Date().toISOString();

// Nuvvula Laddu becomes Flax Seed Laddu: same place in the list, prices, photo and vegan option
const renamed = ok(await db.from("products").update({
  id: "flax-seed-laddu", name: "Flax Seed Laddu", name_te: "అవిసె గింజల లడ్డు",
  description: "Roasted flax seed and jaggery laddus, full of crunch.",
  about: "Roasted flax seeds and jaggery, bound by hand into crunchy laddus for a wholesome sweet bite.", updated_at: now
}).eq("id", "nuvvula-laddu").select("id"));
console.log("[products] renamed:", renamed.length);

// Everything except the spicy items and the laddus is coming soon
const rows = ok(await db.from("products").select("id,category,sort_order").order("sort_order"));
const soon = rows.filter((p) => p.category !== "spicy" && !["laddulu", "flax-seed-laddu"].includes(p.id));
if (soon.length) ok(await db.from("settings").upsert(soon.map((p) => ({ key: `stock:${p.id}`, value: "coming_soon", updated_at: now }))));
console.log("[products] coming soon:", soon.map((p) => p.id).join(", "));
console.log("[products] order:", rows.map((p) => `${p.sort_order} ${p.id}`).join(", "));
