import express, { Router } from "express";
import crypto from "node:crypto";
import Razorpay from "razorpay";
import { config, paymentsLive, magicCod } from "../config.js";
import { ordersOffline, getProducts, showDescriptions, insertOrder, getOrder, getOrderByNumber, getOrderByPaymentOrderId, markPaid, updateOrder, insertMessage, publicOrder, orderDiscount, getSettings, saveSettings, setWaStatus, customerLoginOpen } from "../db.js";
import { readUser } from "../auth.js";
import { applyCoupon, publicOffers, createOrderReward } from "../offers.js";
import { notifyOrder } from "../notify.js";
import { messageCustomer, verifyWebhook, signatureOk, readWebhook } from "../whatsapp.js";
import { limit } from "../limit.js";

/* Guest checkout through Razorpay Magic Checkout. The flow:
   1. POST /orders: prices recomputed here, our order saved as "pending", a Razorpay order created with the line items.
   2. The browser opens Magic Checkout: Razorpay collects the phone (OTP), address and payment, and asks
      /magic/shipping-info for the delivery fee.
   3. POST /payments/verify (and the Razorpay webhook as a backup) ask Razorpay itself whether the order is paid
      (or "placed" for cash on delivery). Only then: status paid/placed → WhatsApp to the owner → admin portal pinged.
   Without Razorpay keys online ordering is closed and the site points shoppers to WhatsApp. */

const TEN_MIN = 10 * 60e3;
const router = Router();
const razorpay = paymentsLive ? new Razorpay({ key_id: config.razorpay.keyId, key_secret: config.razorpay.keySecret }) : null;

const clean = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const last10 = (p) => String(p || "").replace(/\D/g, "").slice(-10);
// Delivery charges: set in Admin → Settings; empty there = the defaults in config (₹50, free from ₹1,000)
async function shippingRules() {
  const s = await getSettings();
  const n = (v, d) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
  return { fee: n(s.shipping_fee, config.shipping.fee), freeAbove: n(s.free_shipping_above, config.shipping.freeAbove) };
}
const shippingFor = (subtotal, r) => (subtotal >= r.freeAbove ? 0 : r.fee);

// Temporary reference for a checkout. The serial order number (NOR1, NOR2, …) is given by the database when the
// order is confirmed (supabase/migrations/011_order_serial_short.sql), so unpaid checkouts don't use one up.
function checkoutRef() {
  const ymd = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  return "CHK-" + ymd + "-" + crypto.randomBytes(3).toString("hex").toUpperCase();
}

const hmac = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");
const sameHex = (a, b) => typeof b === "string" && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Confirms the order (once) and alerts the shop owner. `status` is "paid" or, for cash on delivery, "placed".
async function confirm(order, patch, status = "paid") {
  const row = await markPaid(order.id, patch, status);
  if (!row) {
    const prior = await getOrder(order.id); // already confirmed by the other path (browser or webhook)
    if (!prior || !["paid", "placed"].includes(prior.status)) return prior;
    try { await createOrderReward(prior.customer_name, prior.order_number, prior.id); return prior; }
    catch (e) { console.error("[offers] order reward could not be created:", e.message); return prior; }
  }
  try { await createOrderReward(row.customer_name, row.order_number, row.id); }
  catch (e) { console.error("[offers] order reward could not be created:", e.message); }
  const [via, wa] = await Promise.all([notifyOrder(row), messageCustomer(row, "confirmed")]);   // the shop owner and the customer, together
  const saved = (await updateOrder(row.id, { notified_via: via, wa_log: [...(row.wa_log || []), wa] }).catch((e) => { console.error("[notify] save", e.message); })) || row;
  return saved;
}

// Writes the order's charges into the Razorpay order's notes (shown in Razorpay Dashboard → Orders). Never blocks the order.
async function labelFees(rz, f) {
  if (rz.notes?.delivery_fee !== undefined) return;   // already done (browser and webhook both confirm)
  const inr = (n) => "Rs " + Math.max(0, Math.round(n));
  const notes = {
    ...(rz.notes && !Array.isArray(rz.notes) ? rz.notes : {}),
    items_total: inr(f.items), delivery_fee: inr(f.delivery), cod_fee: inr(f.codFee),
    payment_method: f.cod ? "Cash on delivery" : "Paid online", order_total: inr(f.total)
  };
  await razorpay.orders.edit(rz.id, { notes }).catch((e) => console.error("[payments] could not label Razorpay order fees:", e.error?.description || e.message));
}

// Asks Razorpay for the truth about an order. Copies the customer's details for Magic Checkout orders.
// Returns the confirmed order, or null when Razorpay says it isn't paid/placed yet.
async function settle(order, paymentId) {
  const rz = await razorpay.orders.fetch(order.payment_order_id);
  const patch = {};
  const cd = rz.customer_details;
  if (cd?.shipping_address) { // Magic Checkout: Razorpay collected these
    const a = cd.shipping_address;
    Object.assign(patch, {
      customer_name: clean(a.name, 80) || order.customer_name, phone: last10(a.contact || cd.contact) || order.phone,
      email: clean(cd.email, 120) || order.email, address: clean([a.line1, a.line2].filter(Boolean).join(", "), 400) || order.address,
      city: clean(a.city, 80) || order.city, pincode: clean(a.zipcode, 6) || order.pincode, phone_verified: true
    });
  }
  // Magic Checkout adds the delivery fee (and the COD fee for cash on delivery) at checkout. `shipping` stores both,
  // so the COD fee is always part of the total and can be shown on its own line (orderFees in db.js).
  const cod = rz.status === "placed";
  const net = order.subtotal - orderDiscount(order);   // items after the coupon
  const paise = (v) => (v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v) / 100);
  const codFee = cod ? paise(rz.cod_fee) ?? config.codFee : 0;
  const delivery = paise(rz.shipping_fee);
  let total = rz.amount ? Math.round(rz.amount / 100) : order.total;
  if (delivery !== null) total = Math.max(total, net + delivery + codFee);
  else if (cod) total = Math.max(total, net + shippingFor(order.subtotal, await shippingRules()) + codFee);
  if (total !== order.total) { patch.total = total; patch.shipping = total - net; }
  // name the charges on the Razorpay order too, so its dashboard lists them as delivery / COD fee, not an unnamed extra
  const label = () => labelFees(rz, { items: net, delivery: total - net - codFee, codFee, total, cod });
  if (cod) { await label(); return confirm(order, { ...patch, payment_provider: "razorpay-cod" }, "placed"); } // COD
  let paid = rz.status === "paid";
  if (!paid && paymentId) {
    const p = await razorpay.payments.fetch(paymentId).catch(() => null);
    paid = p?.order_id === order.payment_order_id && p.status === "captured";
  }
  if (!paid) return null;
  await label();
  return confirm(order, { ...patch, payment_id: paymentId || order.payment_id, paid_at: new Date().toISOString() });
}

/* ---------- Products ---------- */
router.get("/products", async (_req, res, next) => {
  try {
    res.set("Cache-Control", "public, max-age=60");
    const [products, descriptions] = await Promise.all([getProducts(), showDescriptions()]);
    res.json({ products, showDescriptions: descriptions });
  } catch (e) { next(e); }
});

// Public shop settings: shipping, payment mode and the contact details set in Admin → Settings
const CONTACT = ["phone", "whatsapp", "email", "address", "hours", "instagram"];
router.get("/config", async (_req, res, next) => {
  try {
    const [s, customerLogin] = await Promise.all([getSettings(), customerLoginOpen()]);
    res.set("Cache-Control", "public, max-age=60");
    res.json({
      shipping: await shippingRules(),
      payments: { provider: "razorpay", live: paymentsLive, cod: magicCod, codFee: magicCod ? config.codFee : 0 },
      ordersOpen: !ordersOffline && paymentsLive,
      customerLogin,
      offers: await publicOffers(),
      contact: {
        ...Object.fromEntries(CONTACT.map((k) => [k, s["contact_" + k] || ""])),
        whatsappMessages: {
          floating: s.whatsapp_floating_message || "Hi Norurey! I have a question about your snacks.",
          contact: s.whatsapp_contact_message || s.whatsapp_default_message || "Hi Norurey! I'd like to know more.",
          order: s.whatsapp_order_message || "Hi Norurey, I'd like to order: {{items}}"
        }
      }
    });
  } catch (e) { next(e); }
});

// Checks a cart against the live products and prices it. Returns { lines, subtotal } or { error } for the shopper.
async function priceCart(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) return { error: "Your cart is empty." };
  const products = await getProducts();
  const lines = [];
  for (const it of items) {
    const p = products.find((x) => x.id === it?.id);
    const v = p?.variants.find((x) => x.w === it?.w);
    const qty = Number(it?.qty);
    const vegan = it?.vegan === true;
    if (!p || !v || !Number.isInteger(qty) || qty < 1 || qty > 99) return { error: "One of the items in your cart is no longer available." };
    if (p.status && p.status !== "available") return { error: `${p.name} is ${p.status === "coming_soon" ? "coming soon" : "out of stock"}. Please remove it from your cart.` };
    if (vegan && !p.vegan && !p.veganTag) return { error: `${p.name} isn't available in a vegan version.` };
    const unit = vegan && v.vp ? v.vp : v.p;   // the vegan version costs a little less
    lines.push({ id: p.id, name: p.name, w: v.w, vegan, qty, unit, total: unit * qty, image: p.image });
  }
  return { lines, subtotal: lines.reduce((s, l) => s + l.total, 0) };
}

/* ---------- Coupon code typed at checkout: how much it takes off this cart (checked again when the order is made) ---------- */
router.post("/coupons/check", limit(60, TEN_MIN), async (req, res, next) => {
  try {
    const cart = await priceCart(req.body?.items);
    if (cart.error) return bad(res, cart.error);
    const coupon = await applyCoupon(req.body?.code, cart.subtotal);
    return coupon.error ? bad(res, coupon.error) : res.json(coupon);
  } catch (e) { next(e); }
});

/* ---------- Create order (guest checkout; prices always recomputed here) ---------- */
router.post("/orders", limit(10, TEN_MIN), async (req, res, next) => {
  try {
    if (ordersOffline) return bad(res, "Online ordering opens shortly. Please message us on WhatsApp to order.", 503);
    const { items, notes, coupon: code } = req.body || {};
    const { lines, subtotal, error } = await priceCart(items);
    if (error) return bad(res, error);
    const coupon = code ? await applyCoupon(code, subtotal) : null;
    if (coupon?.error) return bad(res, coupon.error);   // never charge more than the shopper was shown
    const total = subtotal - (coupon?.discount || 0);
    if (!razorpay) return bad(res, "Online ordering opens shortly. Please message us on WhatsApp to order.", 503);
    const number = checkoutRef();
    const user = await readUser(req).catch(() => null);   // logged in: the order shows in their "My orders"; guests order as before
    // Razorpay collects name, phone (OTP) and address, and adds the delivery fee from /magic/shipping-info
    const rzp = await razorpay.orders.create({
      amount: total * 100, currency: "INR", receipt: number, partial_payment: false,
      notes: { order_number: number, ...(coupon && { coupon: coupon.code }) },
      line_items_total: total * 100,   // Razorpay's rule for discounts: both totals reduced, line items at their own prices
      line_items: lines.map((l) => ({
        sku: l.id, variant_id: `${l.id}-${l.w}${l.vegan ? "-vegan" : ""}`, name: `${l.name} ${l.w}${l.vegan ? " (vegan)" : ""}`,
        description: `${l.name}, ${l.w} pack`, price: l.unit * 100, offer_price: l.unit * 100, quantity: l.qty,
        image_url: l.image || undefined, product_url: `https://norurey.in/products/${l.id}`
      }))
    });

    const order = await insertOrder({
      order_number: number, customer_name: "(Razorpay checkout)", phone: "", email: null,
      address: "", city: null, pincode: "", notes: clean(notes, 400) || null,
      items: lines.map(({ image, ...l }) => ({ ...l, ...(coupon && { coupon: coupon.code }) })), subtotal, shipping: 0, total, currency: "INR",
      status: "pending", payment_provider: "razorpay", payment_order_id: rzp.id,
      ...(user && { user_id: user.id })
    });

    res.status(201).json({
      order: publicOrder(order),
      payment: { keyId: config.razorpay.keyId, orderId: rzp.id, amount: total * 100, currency: "INR" }
    });
  } catch (e) { next(e); }
});

/* ---------- After Razorpay checkout: verify the signature, then ask Razorpay for the order's status ---------- */
router.post("/payments/verify", limit(30, TEN_MIN), async (req, res, next) => {
  try {
    if (!razorpay) return bad(res, "Live payments are not configured.");
    const { orderId, razorpay_payment_id, razorpay_signature } = req.body || {};
    const order = await getOrder(clean(orderId, 64));
    if (!order?.payment_order_id) return bad(res, "Order not found.", 404);
    // Verify against our stored Razorpay order ID. If the callback signature is invalid,
    // reconcile directly with Razorpay's authenticated API before deciding the payment failed.
    const validSignature = Boolean(razorpay_signature && sameHex(
      hmac(config.razorpay.keySecret, order.payment_order_id + "|" + clean(razorpay_payment_id, 64)),
      razorpay_signature
    ));
    if (razorpay_signature && !validSignature) console.warn("[payments] callback signature mismatch; checking Razorpay status", order.id);
    const done = await settle(order, razorpay_payment_id ? clean(razorpay_payment_id, 64) : null);
    if (!done) return res.status(202).json({ pending: true });
    res.json({ order: publicOrder(done) });
  } catch (e) { next(e); }
});

/* ---------- Razorpay webhook: confirms orders even if the shopper closed the tab (prepaid and COD) ---------- */
router.post("/payments/webhook", async (req, res, next) => {
  try {
    const secret = config.razorpay.webhookSecret;
    if (!secret || !req.rawBody || !razorpay) return bad(res, "Webhook not configured.", 404);
    if (!sameHex(hmac(secret, req.rawBody), req.get("x-razorpay-signature"))) return bad(res, "Bad signature.", 401);
    const { event, payload } = req.body || {};
    if (["payment.captured", "order.paid", "order.placed"].includes(event)) {
      const p = payload?.payment?.entity;
      const rzOrderId = payload?.order?.entity?.id || p?.order_id;
      const order = rzOrderId && await getOrderByPaymentOrderId(rzOrderId);
      if (order) await settle(order, p?.method === "cod" ? null : p?.id);
    }
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- Magic Checkout: Razorpay asks us for delivery options for the customer's pincode ----------
   Configured in Razorpay Dashboard → Magic Checkout → Shipping Setup → API → https://norurey.in/api/magic/shipping-info */
// We deliver everywhere, so every address is serviceable. Accepts the body whatever content type Razorpay sends,
// never fails (a failed answer shows "Unable to save details" in Razorpay's window and hides COD), and echoes each
// address's id, zipcode, state_code and country back exactly as Razorpay sent them: Razorpay matches its addresses on them.
const rawText = express.text({ type: () => true, limit: "64kb" });
function readBody(req) {
  let b = req.body;
  if (typeof b === "string") {
    try { b = JSON.parse(b); } catch { b = Object.fromEntries(new URLSearchParams(b)); }
  }
  if (!b || typeof b !== "object") b = {};
  if (typeof b.addresses === "string") try { b.addresses = JSON.parse(b.addresses); } catch { b.addresses = []; }
  return b;
}
router.all("/magic/shipping-info", limit(600, TEN_MIN), (req, res, next) => rawText(req, res, (err) => next(err && err.type !== "entity.too.large" ? undefined : err)), async (req, res) => {
  const b = readBody(req);
  const list = Array.isArray(b.addresses) ? b.addresses : [];
  let fee = config.shipping.fee;
  let freeAbove = config.shipping.freeAbove;
  try {
    const rzId = clean(b.razorpay_order_id || b.order_id, 40);
    const [order, rules] = await Promise.all([
      rzId ? getOrderByPaymentOrderId(rzId.startsWith("order_") ? rzId : "order_" + rzId).catch(() => null) : null,
      shippingRules()
    ]);
    freeAbove = rules.freeAbove;
    fee = order ? shippingFor(order.subtotal, rules) : rules.fee;
  } catch (e) { console.error("[magic] shipping-info rules", e.message); }
  // only pincodes and countries are logged (no names, phones or emails)
  console.log("[magic] shipping-info", req.method, req.get("content-type"), JSON.stringify(list.map((a) => [a?.zipcode, a?.country])));
  const addresses = list.slice(0, 20).map((a) => ({
    id: a?.id ?? "0", zipcode: a?.zipcode ?? "", state_code: a?.state_code ?? "", country: a?.country ?? "IN",
    shipping_methods: [{
      id: "standard", name: "Standard delivery",
      description: fee ? `3-6 working days. Free on orders of Rs ${freeAbove} or more` : "3-6 working days",
      serviceable: true, shipping_fee: Math.round(fee * 100), cod: magicCod, cod_fee: magicCod ? Math.round(config.codFee * 100) : 0
    }]
  }));
  res.json({ addresses });
});
// Coupons are entered on our own checkout page, so Razorpay's coupon box is off (show_coupons: false); these answer politely if it calls anyway.
router.all("/magic/promotions", (_req, res) => res.json({ promotions: [] }));
router.all("/magic/apply-promotion", (_req, res) => res.status(400).json({ failure_code: "INVALID_PROMOTION", failure_reason: "Please add coupon codes on the Norurey checkout page." }));

/* ---------- WhatsApp webhook (Meta → WhatsApp → Configuration → Webhook: this URL + the verify token shown in
   Admin → Settings → WhatsApp; subscribe to "messages"). Delivery/read receipts update the order's WhatsApp log; customer replies go to Admin → Messages. */
router.get("/whatsapp/webhook", limit(30, TEN_MIN), async (req, res, next) => {
  try {
    const challenge = await verifyWebhook(req.query);
    if (challenge === null) return res.sendStatus(403);
    await saveSettings({ wa_webhook_at: new Date().toISOString() });   // shown as done in Admin → Settings
    res.type("text/plain").send(challenge);
  } catch (e) { next(e); }
});
router.post("/whatsapp/webhook", limit(600, TEN_MIN), async (req, res, next) => {
  try {
    if (!await signatureOk(req.rawBody, req.get("x-hub-signature-256"))) return res.sendStatus(401);
    const { statuses, messages } = readWebhook(req.body);
    for (const s of statuses) await setWaStatus(s.id, s.status, s.error).catch((e) => console.error("[whatsapp] status", e.message));
    for (const m of messages) {
      await insertMessage({ name: clean(m.name, 80) || "WhatsApp customer", phone: clean(m.from, 20), email: null, message: clean("WhatsApp: " + m.text, 2000) })
        .catch((e) => console.error("[whatsapp] message", e.message));
    }
    res.sendStatus(200);
  } catch (e) { next(e); }
});

/* ---------- Track an order: order number + the phone number used (no sign-in needed) ---------- */
router.post("/track", limit(10, TEN_MIN), async (req, res, next) => {
  try {
    const number = clean(req.body?.orderNumber, 30).toUpperCase().replace(/[\s-]/g, "");
    const phone = last10(req.body?.phone);
    const order = /^NOR\d+$/.test(number) && phone.length === 10 ? await getOrderByNumber(number) : null;
    if (!order || last10(order.phone) !== phone || ["pending", "failed"].includes(order.status)) {
      return bad(res, "We couldn't find an order with that number and phone. Check both and try again, or message us on WhatsApp.", 404);
    }
    res.json({ order: publicOrder(order) });
  } catch (e) { next(e); }
});

/* ---------- Contact form ---------- */
router.post("/contact", limit(5, TEN_MIN), async (req, res, next) => {
  try {
    const name = clean(req.body?.name, 80);
    const phone = clean(req.body?.phone, 20);
    const email = clean(req.body?.email, 120);
    const message = clean(req.body?.message, 2000);
    if (name.length < 2 || message.length < 5) return bad(res, "Please add your name and a short message.");
    if (!phone && !email) return bad(res, "Please share a phone number or email so we can reply.");
    await insertMessage({ name, phone: phone || null, email: email || null, message });
    res.status(201).json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
