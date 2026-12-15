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

export function publicOrder(o) {
  return {
    id: o.id, orderNumber: o.order_number, status: o.status, items: o.items,
    subtotal: o.subtotal, shipping: o.shipping, total: o.total, currency: o.currency,
    customerName: o.customer_name, createdAt: o.created_at, paidAt: o.paid_at, tracking: o.tracking || null,
    payment: o.payment_provider
  };
}

let memorySerial = 0;
let cache = { at: 0, data: null };
const CACHE_MS = 60_000;
// ponytail: per-instance cache; other serverless instances may show old prices for up to a minute after an edit
export const clearProductCache = () => { cache = { at: 0, data: null }; };

// Product details kept in the settings table, one row each: "stock:<product id>" (coming soon / out of stock)
// and "vegan:<product id>" ("yes" = always vegan). Set in Admin → Products.
export async function getExtras() {
  const { data, error } = await supabase.from("settings").select("key,value");
  if (error) throw new Error(error.message);
  const extras = { stock: {}, vegan: {} };
  for (const { key, value } of data) { const [kind, id] = key.split(":"); if (id && extras[kind]) extras[kind][id] = value; }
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
  cache = { at: Date.now(), data: data.map((r) => fromRow(r, lastExtras)) };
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
  const { data, error: err } = await supabase.from("orders").select("id,wa_log").contains("wa_log", [{ id: messageId }]).limit(1);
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
  "contact_address", "contact_hours", "contact_instagram", "shipping_fee", "free_shipping_above"];
const memorySettings = {};
let settingsCache = { at: 0, data: null };

export async function getSettings() {
  if (!supabase) return memorySettings;
  if (settingsCache.data && Date.now() - settingsCache.at < 30_000) return settingsCache.data;
  const { data, error } = await supabase.from("settings").select("key,value");
  if (error) { console.error("[db] settings:", error.message); return settingsCache.data || {}; }
  settingsCache = { at: Date.now(), data: Object.fromEntries(data.map((r) => [r.key, r.value])) };
  return settingsCache.data;
}

export async function saveSettings(patch) {
  const rows = Object.entries(patch).filter(([k]) => SETTING_KEYS.includes(k))
    .map(([key, value]) => ({ key, value: String(value ?? ""), updated_at: new Date().toISOString() }));
  if (!supabase) { for (const r of rows) memorySettings[r.key] = r.value; return memorySettings; }
  const { error } = await supabase.from("settings").upsert(rows);
  if (error) throw new Error(error.message);
  settingsCache = { at: 0, data: null };
  return getSettings();
}
