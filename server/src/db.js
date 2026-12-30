/* Data access: Supabase when configured, otherwise the bundled catalogue
   and an in-memory order store (handy for local development). */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { config } from "./config.js";

const catalogue = JSON.parse(
  readFileSync(new URL("../../shared/catalogue.json", import.meta.url), "utf8")
);

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const supabase =
  config.supabase.url && config.supabase.serviceKey ? createClient(config.supabase.url, config.supabase.serviceKey, opts) : null;
// Checking a signed-in user's token only needs the public key, so sign-in works even before the service key is set
export const authClient = supabase ||
  (config.supabase.url && config.supabase.anonKey ? createClient(config.supabase.url, config.supabase.anonKey, opts) : null);
// Hosted without the database key: refuse orders instead of keeping them in memory, where they'd be lost
export const ordersOffline = !supabase && config.hosted;

const memoryOrders = new Map();
const memoryMessages = [];

export function fromRow(r, extras = {}) {
  return {
    id: r.id, name: r.name, te: r.name_te, cat: r.category, desc: r.description, about: r.about,
    art: r.art, badge: r.badge, image: r.image_url, gallery: r.gallery || [], vegan: !!r.vegan_option, variants: r.variants,
    status: extras.stock?.[r.id] || "available",   // available | coming_soon | out_of_stock
    veganTag: extras.vegan?.[r.id] === "yes"         // always vegan: shows a "Vegan" tag (`vegan` = a vegan version can be ordered)
  };
}

// One name per weight, however it's typed: "1 kg", "1KG" and "1000g" → "1000g". Other sizes ("10 pcs") → "10pcs".
export function sizeKey(w) {
  const s = String(w).toLowerCase().replace(/\s+/g, ""), m = s.match(/^(\d*\.?\d+)(kgs?|g|gms?|grams?)$/);
  return m ? Math.round(m[1] * (m[2].startsWith("k") ? 1000 : 1)) + "g" : s;
}
// The vegan version's price on each pack ("vp"): the same rupees off for every product's pack of that weight.
// Set per weight in Admin → Offers; these apply until then. A weight that isn't listed has no reduction.
export const VEGAN_OFF = { "250g": 10, "500g": 20, "1000g": 20 };
export function withVeganPrice(p, off = VEGAN_OFF) {
  if (!p.vegan) return p;
  return { ...p, variants: p.variants.map((v) => ({ ...v, vp: Math.max(1, v.p - (off[sizeKey(v.w)] || 0)) })) };
}
catalogue.products = catalogue.products.map((p) => withVeganPrice(p));

// What a coupon took off an order (nothing extra is stored: total = subtotal - coupon + delivery), and its code
export const orderDiscount = (o) => Math.max(0, o.subtotal + o.shipping - o.total);
// `shipping` holds every charge added at checkout: the delivery fee plus, for cash on delivery, the COD fee.
export function orderFees(o) {
  const extra = Math.max(0, Number(o.shipping) || 0);
  const codFee = o.payment_provider === "razorpay-cod" ? Math.min(config.codFee, extra) : 0;
  return { delivery: extra - codFee, codFee };
}
export const orderCoupon = (o) => o.items?.[0]?.coupon || null;

export function publicOrder(o) {
  return {
    id: o.id, orderNumber: o.order_number, status: o.status, items: o.items,
    subtotal: o.subtotal, shipping: o.shipping, total: o.total, currency: o.currency, discount: orderDiscount(o), coupon: orderCoupon(o),
    ...orderFees(o),
    customerName: o.customer_name, createdAt: o.created_at, paidAt: o.paid_at, tracking: o.tracking || null,
    payment: o.payment_provider
  };
}

let memorySerial = 0;
let cache = { at: 0, data: null };
const CACHE_MS = 60_000;
// ponytail: per-instance cache; other serverless instances may show old prices for up to a minute after an edit
export const clearProductCache = () => { cache = { at: 0, data: null }; };

// Product details kept in the settings table, one row each: "stock:<product id>" (coming soon / out of stock),
// "vegan:<product id>" ("yes" = always vegan), both set in Admin → Products, and "veganoff:<weight>" (rupees off).
export async function getExtras() {
  const { data, error } = await supabase.from("settings").select("key,value");
  if (error) throw new Error(error.message);
  const extras = { stock: {}, vegan: {}, veganOff: { ...VEGAN_OFF } };
  for (const { key, value } of data) {
    const [kind, id] = key.split(":");
    if (id && ["stock", "vegan"].includes(kind)) extras[kind][id] = value;
    if (id && kind === "veganoff") extras.veganOff[id] = Number(value);
  }
  return extras;
}
export async function saveExtras(id, extras) {
  const { error } = await supabase.from("settings").upsert(
    Object.entries(extras).map(([kind, value]) => ({ key: `${kind}:${id}`, value, updated_at: new Date().toISOString() })));
  if (error) throw new Error(error.message);
}

let lastExtras = {};   // if they can't be read for a moment, the last known ones still apply
export async function getProducts() {
  if (!supabase) return catalogue.products;
  if (cache.data && Date.now() - cache.at < CACHE_MS) return cache.data;
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (error) {
    console.error("[db] products query failed, using bundled catalogue:", error.message);
    return catalogue.products;
  }
  lastExtras = await getExtras().catch((e) => { console.error("[db] product extras:", e.message); return lastExtras; });
  cache = { at: Date.now(), data: data.map((r) => withVeganPrice(fromRow(r, lastExtras), lastExtras.veganOff)) };
  return cache.data;
}

export async function insertOrder(order) {
  if (!supabase) {
    const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...order };
    memoryOrders.set(row.id, row);
    return row;
  }
  const { data, error } = await supabase.from("orders").insert(order).select().single();
  if (error) throw new Error("Could not save order: " + error.message);
  return data;
}

export async function getOrder(id) {
  if (!supabase) return memoryOrders.get(id) || null;
  const { data, error } = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function getOrderByNumber(orderNumber) {
  if (!supabase) return [...memoryOrders.values()].find((o) => o.order_number === orderNumber) || null;
  const { data, error } = await supabase.from("orders").select("*").eq("order_number", orderNumber).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function getOrderByPaymentOrderId(paymentOrderId) {
  if (!supabase) return [...memoryOrders.values()].find((o) => o.payment_order_id === paymentOrderId) || null;
  const { data, error } = await supabase.from("orders").select("*").eq("payment_order_id", paymentOrderId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// Moves an unpaid order to "paid" (or "placed" for cash on delivery) exactly once. Returns the row if this call did it,
// null if it already moved, so the browser callback and the Razorpay webhook can both call it without double-notifying.
export async function markPaid(id, patch, status = "paid") {
  const unpaid = ["pending", "failed"];
  if (!supabase) {
    const row = memoryOrders.get(id);
    if (!row || !unpaid.includes(row.status)) return null;
    // same serial numbering as the database trigger in 007_order_serial.sql
    const serial = "NOR" + new Date().toISOString().slice(2, 4) + String(++memorySerial).padStart(4, "0");
    return Object.assign(row, patch, { status, order_number: serial });
  }
  const { data, error } = await supabase.from("orders").update({ ...patch, status })
    .eq("id", id).in("status", unpaid).select().maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateOrder(id, patch) {
  if (!supabase) {
    const row = memoryOrders.get(id);
    if (!row) return null;
    Object.assign(row, patch);
    return row;
  }
  const { data, error } = await supabase.from("orders").update(patch).eq("id", id).select().single();
  if (error) throw new Error(error.message);
  return data;
}

// How many confirmed orders used a coupon (every line of such an order carries its code)
export async function couponUses(code) {
  const sold = ["placed", "paid", "shipped", "delivered"];
  if (!supabase) return [...memoryOrders.values()].filter((o) => sold.includes(o.status) && orderCoupon(o) === code).length;
  const { count, error } = await supabase.from("orders").select("id", { count: "exact", head: true })
    .in("status", sold).contains("items", JSON.stringify([{ coupon: code }]));
  if (error) throw new Error(error.message);
  return count || 0;
}

/* ---------- Customers (Google login; supabase/migrations/009_customers.sql) ---------- */
// The customer's row, created on their first login only. Accounts that didn't come through Google (the admin) have none.
export async function registerCustomer(user) {
  if (!supabase || !user.google) return null;
  const { data, error } = await supabase.rpc("register_customer", { p_user: user.id, p_name: user.name, p_email: user.email });
  if (error) throw new Error(error.message);
  return data[0] || null;
}
export async function updateCustomer(userId, patch) {
  if (!supabase) return null;
  const { data, error } = await supabase.from("customers").update(patch).eq("user_id", userId).select().maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}
export async function customerOrders(userId) {
  if (!supabase) return [];
  const { data, error } = await supabase.from("orders").select("*").eq("user_id", userId)
    .not("status", "in", "(pending,failed)").order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return data;
}

// Is customer login ready? Google switched on and sign-ups open in Supabase, and the customers table created.
// The website shows its Login button only then, so nobody meets a login that doesn't work.
let loginCache = { at: 0, open: false };
export async function customerLoginOpen() {
  if (!supabase) return false;
  if (Date.now() - loginCache.at < 5 * 60_000) return loginCache.open;
  let open = false;
  try {
    const [r, table] = await Promise.all([
      fetch(config.supabase.url.replace(/\/$/, "") + "/auth/v1/settings", { headers: { apikey: config.supabase.anonKey || config.supabase.serviceKey }, signal: AbortSignal.timeout(3000) }),
      supabase.from("customers").select("customer_no").limit(1)
    ]);
    const s = r.ok ? await r.json() : {};
    open = Boolean(s.external?.google && !s.disable_signup && !table.error);
  } catch (e) { console.error("[customers] login check:", e.message); open = loginCache.open; }
  loginCache = { at: Date.now(), open };
  return open;
}

// WhatsApp log on an order (orders.wa_log): add an entry / update the entry with this WhatsApp message id
export async function appendWaLog(id, entry) {
  const order = await getOrder(id);
  if (!order) return null;
  return updateOrder(id, { wa_log: [...(order.wa_log || []), entry] });
}
export async function setWaStatus(messageId, status, error) {
  const rank = { sent: 1, delivered: 2, read: 3, failed: 4 };   // statuses can arrive out of order: never step back
  const bump = (log) => log.map((e) => (e.id === messageId && (rank[status] || 0) > (rank[e.status] || 0) ? { ...e, status, ...(error && { error }) } : e));
  if (!supabase) {
    for (const o of memoryOrders.values()) if ((o.wa_log || []).some((e) => e.id === messageId)) o.wa_log = bump(o.wa_log);
    return;
  }
  const { data, error: err } = await supabase.from("orders").select("id,wa_log").contains("wa_log", JSON.stringify([{ id: messageId }])).limit(1);   // text: supabase-js turns an array into "[object Object]"
  if (err) throw new Error(err.message);
  if (data[0]) await updateOrder(data[0].id, { wa_log: bump(data[0].wa_log) });
}

export async function insertMessage(msg) {
  if (!supabase) { memoryMessages.push({ ...msg, created_at: new Date().toISOString() }); return; }
  const { error } = await supabase.from("contact_messages").insert(msg);
  if (error) throw new Error(error.message);
}

/* ---------- Shop settings (Admin → Settings): WhatsApp alert setup and public contact details ---------- */
export const SETTING_KEYS = ["owner_whatsapp", "callmebot_key", "contact_phone", "contact_whatsapp", "contact_email",
  "contact_address", "contact_hours", "contact_instagram", "shipping_fee", "free_shipping_above",
  "order_email_subject", "order_email_intro", "order_email_footer", "whatsapp_default_message",
  "whatsapp_floating_message", "whatsapp_contact_message", "whatsapp_order_message"];
const memorySettings = {};
let settingsCache = { at: 0, data: null };

// The table also holds private rows (WhatsApp keys, coupons): send browsers only the SETTING_KEYS ones.
export async function getSettings({ fresh = false } = {}) {
  if (!supabase) return memorySettings;
  if (!fresh && settingsCache.data && Date.now() - settingsCache.at < 30_000) return settingsCache.data;
  const { data, error } = await supabase.from("settings").select("key,value");
  if (error) { console.error("[db] settings:", error.message); return settingsCache.data || {}; }
  settingsCache = { at: Date.now(), data: Object.fromEntries(data.map((r) => [r.key, r.value])) };
  return settingsCache.data;
}

// Descriptions on the shop's product cards, all products at once (Admin → Products). Shown until switched off.
export const showDescriptions = async (opts) => (await getSettings(opts)).product_descriptions !== "off";

export async function saveSettings(patch) {
  const rows = Object.entries(patch)
    .map(([key, value]) => ({ key, value: String(value ?? ""), updated_at: new Date().toISOString() }));
  if (!supabase) { for (const r of rows) memorySettings[r.key] = r.value; return memorySettings; }
  const { error } = await supabase.from("settings").upsert(rows);
  if (error) throw new Error(error.message);
  settingsCache = { at: 0, data: null };
  return getSettings();
}
