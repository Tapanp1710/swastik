/* Data access: Supabase when configured, otherwise the bundled catalogue
   and an in-memory order store (handy for local development). */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { config } from "./config.js";

const catalogue = JSON.parse(
  readFileSync(new URL("../../shared/catalogue.json", import.meta.url), "utf8")
);

export const supabase =
  config.supabase.url && config.supabase.serviceKey
    ? createClient(config.supabase.url, config.supabase.serviceKey, { auth: { persistSession: false } })
    : null;

const memoryOrders = new Map();
const memoryMessages = [];

export function fromRow(r) {
  return {
    id: r.id, name: r.name, te: r.name_te, cat: r.category, desc: r.description, about: r.about,
    art: r.art, badge: r.badge, image: r.image_url, gallery: r.gallery || [], vegan: !!r.vegan_option, variants: r.variants
  };
}

export function publicOrder(o) {
  return {
    id: o.id, orderNumber: o.order_number, status: o.status, items: o.items,
    subtotal: o.subtotal, shipping: o.shipping, total: o.total, currency: o.currency,
    customerName: o.customer_name, createdAt: o.created_at, paidAt: o.paid_at, tracking: o.tracking || null
  };
}

let cache = { at: 0, data: null };
const CACHE_MS = 60_000;
// ponytail: per-instance cache; other serverless instances may show old prices for up to a minute after an edit
export const clearProductCache = () => { cache = { at: 0, data: null }; };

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
  cache = { at: Date.now(), data: data.map(fromRow) };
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

export async function getOrderByPaymentOrderId(paymentOrderId) {
  if (!supabase) return [...memoryOrders.values()].find((o) => o.payment_order_id === paymentOrderId) || null;
  const { data, error } = await supabase.from("orders").select("*").eq("payment_order_id", paymentOrderId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// Moves an unpaid order to "paid" exactly once. Returns the row if this call did it, null if it was already paid,
// so the browser callback and the Razorpay webhook can both call it without double-notifying.
export async function markPaid(id, patch) {
  const unpaid = ["pending", "failed"];
  if (!supabase) {
    const row = memoryOrders.get(id);
    if (!row || !unpaid.includes(row.status)) return null;
    return Object.assign(row, patch, { status: "paid" });
  }
  const { data, error } = await supabase.from("orders").update({ ...patch, status: "paid" })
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

export async function insertMessage(msg) {
  if (!supabase) { memoryMessages.push({ ...msg, created_at: new Date().toISOString() }); return; }
  const { error } = await supabase.from("contact_messages").insert(msg);
  if (error) throw new Error(error.message);
}
