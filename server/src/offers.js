/* Coupon codes (Admin → Offers). Each is one row in the settings table, "coupon:<CODE>" → JSON:
   { code, type: "percent" | "flat", value, max, min, until, limit, show, active }. 0 / "" = no such condition.
   The discount is always worked out here, never in the browser. */
import { getSettings, saveSettings, couponUses } from "./db.js";

const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
export const couponCode = (v) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);

export async function getCoupons() {
  return Object.entries(await getSettings()).filter(([k, v]) => k.startsWith("coupon:") && v).map(([, v]) => JSON.parse(v));
}
export const saveCoupon = (code, coupon) => saveSettings({ ["coupon:" + code]: coupon ? JSON.stringify(coupon) : "" });   // "" = deleted

// Each confirmed order gets a private, single-use 10% reward for the customer's next order.
export async function createOrderReward(customerName, orderNumber, orderId, now = new Date()) {
  const settings = await getSettings();
  const priorCode = settings[`order_reward:${orderId}`];
  if (priorCode) {
    const prior = (await getCoupons()).find((c) => c.code === priorCode);
    if (prior) return { code: prior.code, discount: "10% off your next order of ₹500 or more", until: prior.until };
  }
  const first = couponCode(String(customerName || "").trim().split(/\s+/)[0]).slice(0, 15) || "NORUREY";
  const base = first + "10";
  const existing = new Set((await getCoupons()).map((c) => c.code));
  let code = base, suffix = 2;
  while (existing.has(code)) {
    code = first.slice(0, Math.max(3, 17 - String(suffix).length)) + "10" + suffix++;
  }
  const expires = new Date(now);
  expires.setDate(expires.getDate() + 30);
  const until = expires.toISOString().slice(0, 10);
  const coupon = { code, type: "percent", value: 10, max: 0, min: 500, until, limit: 1, show: false, active: true };
  await saveSettings({ ["coupon:" + code]: JSON.stringify(coupon), [`order_reward:${orderId}`]: code });
  return { code, discount: "10% off your next order of ₹500 or more", until };
}

export const couponLabel = (c) => (c.type === "percent" ? `${c.value}% off${c.max ? ` (up to ${inr(c.max)})` : ""}` : `${inr(c.value)} off`)
  + (c.min ? ` on orders from ${inr(c.min)}` : "");

export const couponDiscount = (c, subtotal) => Math.min(
  c.type === "percent" ? Math.min(Math.round(subtotal * c.value / 100), c.max || Infinity) : c.value,
  subtotal - 1);   // Razorpay can't take a ₹0 payment

// Why this coupon can't be used right now ("" = it can). `until` is the last day it works, in Indian time.
export function couponProblem(c, subtotal, uses, now = Date.now()) {
  if (!c?.active) return "That coupon code isn't valid.";
  if (c.until && now > Date.parse(c.until + "T23:59:59+05:30")) return "That coupon code has expired.";
  if (c.limit && uses >= c.limit) return "That coupon code has been fully used.";
  if (subtotal < c.min) return `${c.code} works on orders from ${inr(c.min)}. Add ${inr(c.min - subtotal)} more to use it.`;
  return "";
}

// ponytail: counts confirmed orders, so shoppers paying at the same moment can pass the limit by one or two
const usesOf = async (c) => (c?.limit ? couponUses(c.code) : 0);

export async function applyCoupon(input, subtotal) {
  const code = couponCode(input);
  const c = (await getCoupons()).find((x) => x.code === code);
  const error = couponProblem(c, subtotal, await usesOf(c));
  return error ? { error } : { code, discount: couponDiscount(c, subtotal), label: couponLabel(c) };
}

// Offers shown to shoppers in the cart and at checkout: only coupons marked "show" that can be used now
export async function publicOffers() {
  const all = await Promise.all((await getCoupons()).filter((c) => c.show)
    .map(async (c) => !couponProblem(c, Infinity, await usesOf(c)) && { code: c.code, label: couponLabel(c) }));
  return all.filter(Boolean);
}

// Checks what the admin typed. Returns { coupon } or { error }.
export function readCoupon(b = {}) {
  const num = (v) => Number(String(v ?? "").replace(/[₹,%\s]/g, "") || 0);
  const c = {
    code: couponCode(b.code), type: b.type === "flat" ? "flat" : "percent", value: num(b.value), max: b.type === "flat" ? 0 : num(b.max),
    min: num(b.min), until: String(b.until || ""), limit: num(b.limit), show: b.show === true, active: b.active !== false
  };
  if (c.code.length < 3) return { error: "Code: 3 to 20 letters and numbers, like WELCOME10." };
  if ([c.value, c.max, c.min, c.limit].some((n) => !Number.isInteger(n) || n < 0 || n > 100000)) return { error: "Use whole numbers only." };
  if (c.type === "percent" && !(c.value >= 1 && c.value <= 90)) return { error: "Percentage: between 1 and 90." };
  if (c.type === "flat" && c.value < 1) return { error: "Enter how many rupees to take off." };
  if (c.type === "flat" && c.min <= c.value) return { error: `Set a minimum order above ${inr(c.value)}, or small orders would be almost free.` };
  if (c.until && (!/^\d{4}-\d{2}-\d{2}$/.test(c.until) || Number.isNaN(Date.parse(c.until)))) return { error: "Pick a valid last date." };
  return { coupon: c };
}
