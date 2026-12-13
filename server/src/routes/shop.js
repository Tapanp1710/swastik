import { Router } from "express";
import crypto from "node:crypto";
import Razorpay from "razorpay";
import { config, paymentsLive, magicCheckout, magicCod } from "../config.js";
import { supabase, ordersOffline, getProducts, insertOrder, getOrder, getOrderByNumber, getOrderByPaymentOrderId, markPaid, updateOrder, insertMessage, publicOrder, getSettings } from "../db.js";
import { notifyOrder } from "../notify.js";
import { limit } from "../limit.js";

/* Guest checkout. The flow:
   1. POST /orders: prices recomputed here, our order saved as "pending", a Razorpay order created.
   2. The browser opens Razorpay (standard checkout, or Magic Checkout where Razorpay also collects phone + address).
   3. POST /payments/verify (and the Razorpay webhook as a backup) ask Razorpay itself whether the order is paid
      (or "placed" for cash on delivery). Only then: status paid/placed → WhatsApp to the owner → admin portal pinged.
   Without Razorpay keys (until the account is activated) orders are "placed" at once with payment collected by the shop. */

const TEN_MIN = 10 * 60e3;
const router = Router();
const razorpay = paymentsLive ? new Razorpay({ key_id: config.razorpay.keyId, key_secret: config.razorpay.keySecret }) : null;

const clean = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const last10 = (p) => String(p || "").replace(/\D/g, "").slice(-10);
const shippingFor = (subtotal) => (subtotal >= config.shipping.freeAbove ? 0 : config.shipping.fee);

function orderNumber() {
  const ymd = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  return "NOR-" + ymd + "-" + crypto.randomBytes(3).toString("hex").toUpperCase();
}

const hmac = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");
const sameHex = (a, b) => typeof b === "string" && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Confirms the order (once) and alerts the shop owner. `status` is "paid" or, for cash on delivery, "placed".
async function confirm(order, patch, status = "paid") {
  const row = await markPaid(order.id, patch, status);
  if (!row) return getOrder(order.id); // already confirmed by the other path (browser or webhook)
  const via = await notifyOrder(row);
  return (await updateOrder(row.id, { notified_via: via }).catch((e) => { console.error("[notify] save", e.message); })) || row;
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
  if (rz.amount && rz.amount / 100 !== order.total) { // Magic Checkout adds shipping / COD fee at checkout
    patch.total = Math.round(rz.amount / 100);
    patch.shipping = patch.total - order.subtotal;
  }
  if (rz.status === "placed") return confirm(order, { ...patch, payment_provider: "razorpay-cod" }, "placed"); // COD
  let paid = rz.status === "paid";
  if (!paid && paymentId) { // payment authorised but not yet captured (manual capture settings)
    const p = await razorpay.payments.fetch(paymentId).catch(() => null);
    paid = p?.order_id === order.payment_order_id && ["authorized", "captured"].includes(p.status);
  }
  if (!paid) return null;
  return confirm(order, { ...patch, payment_id: paymentId || order.payment_id, paid_at: new Date().toISOString() });
}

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
      payments: { provider: "razorpay", live: paymentsLive, magic: magicCheckout },
      ordersOpen: !ordersOffline,
      contact: Object.fromEntries(CONTACT.map((k) => [k, s["contact_" + k] || ""]))
    });
  } catch (e) { next(e); }
});

// Orders for this number in the last hour (stops a script from flooding the shop's WhatsApp)
async function recentOrders(phone) {
  if (!supabase) return 0;
  const { count, error } = await supabase.from("orders").select("id", { count: "exact", head: true })
    .eq("phone", phone).gte("created_at", new Date(Date.now() - 3600e3).toISOString());
  if (error) throw new Error(error.message);
  return count;
}

/* ---------- Create order (guest checkout; prices always recomputed here) ---------- */
router.post("/orders", limit(10, TEN_MIN), async (req, res, next) => {
  try {
    if (ordersOffline) return bad(res, "Online ordering opens shortly. Please message us on WhatsApp to order.", 503);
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
      lines.push({ id: p.id, name: p.name, w: v.w, vegan, qty, unit: v.p, total: v.p * qty, image: p.image }); // vegan: same price
    }
    const subtotal = lines.reduce((s, l) => s + l.total, 0);
    const number = orderNumber();

    // Magic Checkout: Razorpay collects name, phone (with OTP) and address, and adds shipping via /magic/shipping-info
    let c = { name: "", phone: "", email: "", address: "", city: "", pincode: "", notes: clean(customer?.notes, 400) };
    if (!magicCheckout) {
      const x = customer || {};
      c = {
        name: clean(x.name, 80), phone: clean(x.phone, 20).replace(/[\s-]/g, "").replace(/^(\+91|91)(?=\d{10}$)/, ""),
        email: clean(x.email, 120), address: clean(x.address, 400), city: clean(x.city, 80), pincode: clean(x.pincode, 6), notes: clean(x.notes, 400)
      };
      if (c.name.length < 2) return bad(res, "Please enter your name.");
      if (!/^[6-9]\d{9}$/.test(c.phone)) return bad(res, "Please enter a valid 10-digit mobile number.");
      if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) return bad(res, "Please enter a valid email.");
      if (c.address.length < 8) return bad(res, "Please enter your full delivery address.");
      if (!/^\d{6}$/.test(c.pincode)) return bad(res, "Please enter a valid 6-digit pincode.");
      if ((await recentOrders(c.phone)) >= 5) return bad(res, "Several orders were placed with this number in the last hour. Please message us on WhatsApp to order more.", 429);
    }
    const shipping = magicCheckout ? 0 : shippingFor(subtotal); // Magic adds shipping at checkout
    const total = subtotal + shipping;

    let rzp = null;
    if (razorpay) {
      rzp = await razorpay.orders.create({
        amount: total * 100, currency: "INR", receipt: number, notes: { order_number: number },
        ...(magicCheckout && {
          line_items_total: subtotal * 100,
          line_items: lines.map((l) => ({
            sku: l.id, variant_id: `${l.id}-${l.w}${l.vegan ? "-vegan" : ""}`, name: `${l.name} ${l.w}${l.vegan ? " (vegan)" : ""}`,
            description: `${l.name}, ${l.w} pack`, price: l.unit * 100, offer_price: l.unit * 100, quantity: l.qty,
            image_url: l.image || undefined, product_url: `https://norurey.in/products/${l.id}`
          }))
        })
      });
    }

    const order = await insertOrder({
      order_number: number, customer_name: c.name || "(Razorpay checkout)", phone: c.phone, email: c.email || null,
      address: c.address, city: c.city || null, pincode: c.pincode, notes: c.notes || null,
      items: lines.map(({ image, ...l }) => l), subtotal, shipping, total, currency: "INR",
      // no gateway yet: the order is placed now and the shop collects payment (UPI / on delivery)
      status: razorpay ? "pending" : "placed",
      payment_provider: razorpay ? "razorpay" : "manual", payment_order_id: rzp?.id || null
    });
    if (!razorpay) {
      const via = await notifyOrder(order);
      await updateOrder(order.id, { notified_via: via }).catch((e) => console.error("[notify] save", e.message));
    }

    res.status(201).json({
      order: publicOrder(order),
      payment: razorpay
        ? { mode: magicCheckout ? "magic" : "razorpay", keyId: config.razorpay.keyId, orderId: rzp.id, amount: total * 100, currency: "INR",
            prefill: magicCheckout ? {} : { name: c.name, contact: "+91" + c.phone, email: c.email || undefined } }
        : { mode: "manual" }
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
    // signature: HMAC of OUR stored Razorpay order id + payment id (COD orders may come back without one)
    if (razorpay_signature && !sameHex(hmac(config.razorpay.keySecret, order.payment_order_id + "|" + razorpay_payment_id), razorpay_signature)) {
      if (order.status === "pending") await updateOrder(order.id, { status: "failed" });
      return bad(res, "Payment verification failed.");
    }
    const done = await settle(order, razorpay_signature ? clean(razorpay_payment_id, 64) : null);
    if (!done) return bad(res, "We haven't received the payment yet. If money was taken, it will be confirmed automatically in a few minutes.", 402);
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
router.all("/magic/shipping-info", limit(120, TEN_MIN), async (req, res, next) => {
  try {
    const b = req.body || {};
    const rzId = clean(b.razorpay_order_id, 40);
    const order = rzId && await getOrderByPaymentOrderId(rzId.startsWith("order_") ? rzId : "order_" + rzId);
    const fee = order ? shippingFor(order.subtotal) : config.shipping.fee;
    const addresses = (Array.isArray(b.addresses) ? b.addresses : []).slice(0, 20).map((a) => {
      const zipcode = clean(a?.zipcode, 10), country = clean(a?.country, 2) || "IN";
      const serviceable = country === "IN" && /^[1-9]\d{5}$/.test(zipcode);
      return {
        id: clean(a?.id, 40), zipcode, country,
        shipping_methods: [{
          id: "standard", name: "Standard delivery (3–6 working days)",
          description: fee ? `Free on orders of ₹${config.shipping.freeAbove} or more` : "Free delivery",
          serviceable, shipping_fee: fee * 100, cod: serviceable && magicCod, cod_fee: 0
        }]
      };
    });
    res.json({ addresses });
  } catch (e) { next(e); }
});
// Coupons are switched off (show_coupons: false); these answer politely if Razorpay calls them anyway.
router.all("/magic/promotions", (_req, res) => res.json({ promotions: [] }));
router.all("/magic/apply-promotion", (_req, res) => res.status(400).json({ failure_code: "INVALID_PROMOTION", failure_reason: "Coupons aren't available right now." }));

/* ---------- Track an order: order number + the phone number used (no sign-in needed) ---------- */
router.post("/track", limit(10, TEN_MIN), async (req, res, next) => {
  try {
    const number = clean(req.body?.orderNumber, 30).toUpperCase().replace(/\s/g, "");
    const phone = last10(req.body?.phone);
    const order = /^NOR-\d{6}-[0-9A-F]{6}$/.test(number) && phone.length === 10 ? await getOrderByNumber(number) : null;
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
