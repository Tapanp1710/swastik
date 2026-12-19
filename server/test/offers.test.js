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
const post = async (path, body) => { const payload = path === "/orders" ? { customer: { name: "Test Customer", phone: "9876543210", email: "test@example.com", address: "1 Test Street", city: "Hyderabad", pincode: "500098" }, ...body } : body; const r = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }); return { status: r.status, ...(await r.json()) }; };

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

test("vegan reductions are per weight, the same for every product, however the weight is typed", async () => {
  const { sizeKey, withVeganPrice } = await import("../src/db.js");
  const { veganSizes } = await import("../src/routes/admin.js");
  assert.deepEqual(["1kg", "1 KG", "1000g", "0.5kg", "250 gms", "10 pcs"].map(sizeKey), ["1000g", "1000g", "1000g", "500g", "250g", "10pcs"]);
  const off = { "100g": 5, "500g": 25 };
  const p = withVeganPrice({ vegan: true, variants: [{ w: "100 g", p: 90 }, { w: "0.5kg", p: 400 }, { w: "200g", p: 170 }] }, off);
  assert.deepEqual(p.variants.map((v) => v.vp), [85, 375, 170]);                 // 200g isn't set: same price
  const rows = [{ vegan_option: true, variants: [{ w: "500g", p: 400 }, { w: "100g", p: 90 }, { w: "200g", p: 170 }] }, { vegan_option: false, variants: [{ w: "0.5kg", p: 380 }, { w: "10 pcs", p: 99 }] }];
  assert.deepEqual(veganSizes(rows, off).map((s) => [s.size, s.products, s.vegan, s.cheapest, s.off]),
    [["100g", 1, 1, 90, 5], ["200g", 1, 1, 170, null], ["500g", 2, 1, 380, 25], ["10 pcs", 1, 0, 99, null]]);
});

test("vegan versions cost a little less: Rs 10 off 250g, Rs 20 off 500g and 1kg until the owner changes it", async () => {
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
  assert.deepEqual([payment.amount, sent.amount], [58100, 58100]);   // discounted total plus the configured delivery charge
  assert.deepEqual([order.subtotal, order.discount, order.shipping, order.total, order.coupon], [590, 59, 50, 581, "WELCOME10"]);

  Object.assign(sent, { status: "paid" });
  const sig = crypto.createHmac("sha256", "secret").update(payment.orderId + "|pay_1").digest("hex");
  const paid = (await post("/payments/verify", { orderId: order.id, razorpay_payment_id: "pay_1", razorpay_signature: sig })).order;
  assert.deepEqual([paid.status, paid.subtotal, paid.discount, paid.shipping, paid.total], ["paid", 590, 59, 50, 581]);

  assert.match((await post("/coupons/check", { code: "WELCOME10", items })).error, /fully used/);   // limit: 1
  assert.deepEqual((await (await fetch(base + "/config")).json()).offers, []);
});

test("an order without a coupon includes configured delivery", async () => {
  const { order, payment } = await post("/orders", { items: [items[0]] });
  assert.deepEqual([payment.amount, order.subtotal, order.discount, order.shipping, order.total, order.coupon], [41000, 360, 0, 50, 410, null]);
});
