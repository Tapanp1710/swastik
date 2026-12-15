// Coupons and vegan prices, from the cart to Razorpay and back (Razorpay itself is faked: no real orders).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Razorpay from "razorpay";

for (const k of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "VERCEL", "RENDER", "CALLMEBOT_API_KEY", "RESEND_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
Object.assign(process.env, { RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "secret" });
const rz = new Map();   // Razorpay's side: order id → order
Razorpay.prototype.addResources = function () {
  this.orders = { create: async (o) => { const id = "order_" + (rz.size + 1); rz.set(id, { ...o, id, status: "created" }); return { id }; }, fetch: async (id) => rz.get(id) };
  this.payments = { fetch: async () => null };
};
const { default: app } = await import("../app.js");
const { saveCoupon, couponProblem, couponDiscount, readCoupon } = await import("../src/offers.js");
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;
after(() => server.close());
const post = async (path, body) => { const r = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };

const ten = { code: "WELCOME10", type: "percent", value: 10, max: 100, min: 300, until: "", limit: 1, show: true, active: true };
const items = [{ id: "murukulu", w: "250g", qty: 2 }, { id: "laddulu", w: "250g", qty: 1, vegan: true }];   // 180 x 2 + (240 - 10)

test("coupon rules: off, expiry (end of the day in India), limit, minimum, cap and never below Rs 1", () => {
  const at = (s) => Date.parse(s), c = { ...ten, until: "2026-12-20" };
  assert.equal(couponProblem(c, 300, 0, at("2026-12-20T23:00:00+05:30")), "");
  assert.match(couponProblem(c, 300, 0, at("2026-12-21T00:30:00+05:30")), /expired/);
  assert.match(couponProblem(c, 299, 0, at("2026-12-01")), /Add ₹1 more/);
  assert.match(couponProblem(c, 300, 1, at("2026-12-01")), /fully used/);
  assert.match(couponProblem({ ...c, active: false }, 300, 0), /isn't valid/);
  assert.match(couponProblem(undefined, 300, 0), /isn't valid/);
  assert.equal(couponDiscount(ten, 590), 59);
  assert.equal(couponDiscount(ten, 5000), 100);
  assert.equal(couponDiscount({ type: "flat", value: 500 }, 180), 179);
  assert.match(readCoupon({ code: "BIG", type: "flat", value: 200, min: 100 }).error, /minimum order above ₹200/);
  assert.match(readCoupon({ code: "BIG", type: "percent", value: 95 }).error, /between 1 and 90/);
  assert.equal(readCoupon({ code: " diwali-25 ", type: "percent", value: "25%" }).coupon.code, "DIWALI25");
});

test("vegan versions cost a little less: Rs 10 off the smallest pack, Rs 20 off bigger ones", async () => {
  const { products } = await (await fetch(base + "/products")).json();
  assert.deepEqual(products.find((p) => p.id === "laddulu").variants.map((v) => v.p - v.vp), [10, 20, 20]);
  assert.ok(products.find((p) => p.id === "murukulu").variants.every((v) => v.vp === undefined));   // no vegan version
});

test("a coupon reduces what Razorpay charges, is kept on the order with delivery added, and stops at its limit", async () => {
  await saveCoupon("WELCOME10", ten);
  await saveCoupon("SECRET50", { ...ten, code: "SECRET50", show: false });
  const cfg = await (await fetch(base + "/config")).json();
  assert.deepEqual(cfg.offers, [{ code: "WELCOME10", label: "10% off (up to ₹100) on orders from ₹300" }]);   // private codes stay private

  assert.deepEqual(await post("/coupons/check", { code: "welcome10", items }), { status: 200, code: "WELCOME10", discount: 59, label: cfg.offers[0].label });
  assert.equal((await post("/coupons/check", { code: "NOPE", items })).status, 400);
  assert.equal((await post("/orders", { items, coupon: "NOPE" })).status, 400);       // never quietly charged in full

  const { order, payment } = await post("/orders", { items, coupon: "WELCOME10" });
  const sent = rz.get(payment.orderId);
  assert.deepEqual([payment.amount, sent.amount, sent.line_items_total], [53100, 53100, 53100]);   // (590 - 59) in paise
  assert.equal(sent.line_items[1].offer_price, 23000);
  assert.deepEqual([order.subtotal, order.discount, order.total, order.coupon], [590, 59, 531, "WELCOME10"]);

  Object.assign(sent, { status: "paid", amount: 53100 + 5000 });                        // Razorpay adds Rs 50 delivery
  const sig = crypto.createHmac("sha256", "secret").update(payment.orderId + "|pay_1").digest("hex");
  const paid = (await post("/payments/verify", { orderId: order.id, razorpay_payment_id: "pay_1", razorpay_signature: sig })).order;
  assert.deepEqual([paid.status, paid.subtotal, paid.discount, paid.shipping, paid.total], ["paid", 590, 59, 50, 581]);

  assert.match((await post("/coupons/check", { code: "WELCOME10", items })).error, /fully used/);   // limit: 1
  assert.deepEqual((await (await fetch(base + "/config")).json()).offers, []);
});

test("an order without a coupon is priced as before", async () => {
  const { order, payment } = await post("/orders", { items: [items[0]] });
  assert.deepEqual([payment.amount, order.subtotal, order.discount, order.total, order.coupon], [36000, 360, 0, 360, null]);
});
