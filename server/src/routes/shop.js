import { Router } from "express";
import crypto from "node:crypto";
import Razorpay from "razorpay";
import { config, paymentsLive } from "../config.js";
import { supabase, ordersOffline, getProducts, insertOrder, getOrder, getOrderByPaymentOrderId, markPaid, updateOrder, insertMessage, publicOrder, getSettings } from "../db.js";
import { requireUser } from "../auth.js";
import { notifyOrder } from "../notify.js";
import { limit } from "../limit.js";

const TEN_MIN = 10 * 60e3;

const router = Router();
const razorpay = paymentsLive
  ? new Razorpay({ key_id: config.razorpay.keyId, key_secret: config.razorpay.keySecret })
  : null;

const clean = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

function orderNumber() {
  const d = new Date();
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, "");
  return "NOR-" + ymd + "-" + crypto.randomBytes(3).toString("hex").toUpperCase();
}

// Marks the order paid (once) and alerts the shop owner. Safe to call from both the browser callback and the webhook.
async function confirmPaid(order, paymentId) {
  const row = await markPaid(order.id, { payment_id: paymentId, paid_at: new Date().toISOString() });
  if (!row) return getOrder(order.id); // already paid
  const via = await notifyOrder(row);
  return (await updateOrder(row.id, { notified_via: via }).catch((e) => { console.error("[notify] save", e.message); })) || row;
}

const hmac = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");
const sameHex = (a, b) => typeof b === "string" && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/* ---------- Products ---------- */
router.get("/products", async (_req, res, next) => {
  try {
    res.set("Cache-Control", "public, max-age=60");
    res.json({ products: await getProducts() });
  } catch (e) { next(e); }
});

// Public shop settings: shipping, payment mode and the contact details set in Admin → Settings
const CONTACT = ["phone", "whatsapp", "email", "address", "hours", "instagram"];
router.get("/config", async (_req, res, next) => {
  try {
    const s = await getSettings();
    res.set("Cache-Control", "public, max-age=60");
    res.json({
      shipping: config.shipping,
      payments: { provider: "razorpay", live: paymentsLive },
      ordersOpen: !ordersOffline,
      contact: Object.fromEntries(CONTACT.map((k) => [k, s["contact_" + k] || ""]))
    });
  } catch (e) { next(e); }
});

// Orders in the last hour by this account (stops a script from flooding the shop's WhatsApp)
async function recentOrders(userId) {
  if (!supabase) return 0;
  const { count, error } = await supabase.from("orders").select("id", { count: "exact", head: true })
    .eq("user_id", userId).gte("created_at", new Date(Date.now() - 3600e3).toISOString());
  if (error) throw new Error(error.message);
  return count;
}

/* ---------- Create order: signed-in (mobile OTP) customers only; prices are always recomputed server-side ---------- */
router.post("/orders", limit(20, TEN_MIN), requireUser, async (req, res, next) => {
  try {
    if (ordersOffline) return bad(res, "Online ordering opens shortly. Please message us on WhatsApp to order.", 503);
    const user = req.user;
    if (!/^[6-9]\d{9}$/.test(user.phone)) return bad(res, "Please sign in with your mobile number to order.", 401);
    if ((await recentOrders(user.id)) >= 5) return bad(res, "You've placed several orders in the last hour. Please message us on WhatsApp to order more.", 429);
    const { items, customer } = req.body || {};
    if (!Array.isArray(items) || items.length === 0 || items.length > 50) return bad(res, "Your cart is empty.");

    const products = await getProducts();
    const lines = [];
    for (const it of items) {
      const p = products.find((x) => x.id === it?.id);
      const v = p?.variants.find((x) => x.w === it?.w);
      const qty = Number(it?.qty);
      const vegan = it?.vegan === true;
      if (!p || !v || !Number.isInteger(qty) || qty < 1 || qty > 99) return bad(res, "One of the items in your cart is no longer available.");
      if (vegan && !p.vegan) return bad(res, `${p.name} isn't available in a vegan version.`);
      lines.push({ id: p.id, name: p.name, w: v.w, vegan, qty, unit: v.p, total: v.p * qty }); // vegan: same price
    }

    const c = customer || {};
    const name = clean(c.name, 80);
    const phone = user.phone; // the number verified by OTP
    const email = clean(c.email, 120);
    const address = clean(c.address, 400);
    const city = clean(c.city, 80);
    const pincode = clean(c.pincode, 6);
    const notes = clean(c.notes, 400);
    if (name.length < 2) return bad(res, "Please enter your name.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad(res, "Please enter a valid email.");
    if (address.length < 8) return bad(res, "Please enter your full delivery address.");
    if (!/^\d{6}$/.test(pincode)) return bad(res, "Please enter a valid 6-digit pincode.");

    const subtotal = lines.reduce((s, l) => s + l.total, 0);
    const shipping = subtotal >= config.shipping.freeAbove ? 0 : config.shipping.fee;
    const total = subtotal + shipping;
    const number = orderNumber();

    let paymentOrderId = null;
    if (razorpay) {
      const rzp = await razorpay.orders.create({
        amount: total * 100, currency: "INR", receipt: number,
        notes: { order_number: number, phone }
      });
      paymentOrderId = rzp.id;
    }

    const order = await insertOrder({
      order_number: number, customer_name: name, phone, email: email || null, address,
      city: city || null, pincode, notes: notes || null, items: lines,
      subtotal, shipping, total, currency: "INR",
      // no gateway yet: the order is placed now and the shop collects payment (UPI / on delivery)
      status: razorpay ? "pending" : "placed",
      payment_provider: razorpay ? "razorpay" : "manual", payment_order_id: paymentOrderId,
      user_id: user.id, phone_verified: true
    });
    if (!razorpay) {
      const via = await notifyOrder(order);
      await updateOrder(order.id, { notified_via: via }).catch((e) => console.error("[notify] save", e.message));
    }

    res.status(201).json({
      order: publicOrder(order),
      payment: razorpay
        ? { mode: "razorpay", keyId: config.razorpay.keyId, orderId: paymentOrderId, amount: total * 100, currency: "INR",
            prefill: { name, contact: phone, email: email || undefined } }
        : { mode: "manual" }
    });
  } catch (e) { next(e); }
});

/* ---------- Verify Razorpay payment signature ---------- */
router.post("/payments/verify", limit(30, TEN_MIN), async (req, res, next) => {
  try {
    if (!razorpay) return bad(res, "Live payments are not configured.");
    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    const order = await getOrder(clean(orderId, 64));
    if (!order || order.payment_order_id !== razorpay_order_id) return bad(res, "Order not found.", 404);

    if (!sameHex(hmac(config.razorpay.keySecret, razorpay_order_id + "|" + razorpay_payment_id), razorpay_signature)) {
      if (order.status === "pending") await updateOrder(order.id, { status: "failed" });
      return bad(res, "Payment verification failed.");
    }
    res.json({ order: publicOrder(await confirmPaid(order, razorpay_payment_id)) });
  } catch (e) { next(e); }
});

/* ---------- Razorpay webhook: marks orders paid even if the shopper closed the tab before /verify ran ---------- */
router.post("/payments/webhook", async (req, res, next) => {
  try {
    const secret = config.razorpay.webhookSecret;
    if (!secret || !req.rawBody) return bad(res, "Webhook not configured.", 404);
    if (!sameHex(hmac(secret, req.rawBody), req.get("x-razorpay-signature"))) return bad(res, "Bad signature.", 401);
    const p = req.body?.payload?.payment?.entity;
    if (["payment.captured", "order.paid"].includes(req.body?.event) && p?.order_id) {
      const order = await getOrderByPaymentOrderId(p.order_id);
      if (order) await confirmPaid(order, p.id);
    }
    res.json({ ok: true });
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
