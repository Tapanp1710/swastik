// node --test: the rules that keep orders safe, checked against the real Express app (no database needed)
import { test, after } from "node:test";
import assert from "node:assert/strict";

for (const k of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "VERCEL", "RENDER", "RAZORPAY_KEY_ID"]) delete process.env[k];
const { default: app } = await import("../app.js");
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;
after(() => server.close());

const post = (path, body, headers = {}) =>
  fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

const order = {
  items: [{ id: "murukulu", w: "250g", qty: 1 }],
  customer: { name: "Asha", phone: "9876543210", address: "1 MG Road, Ameerpet", pincode: "500001" }
};

test("guest checkout: order is placed and can be tracked with its number + phone", async () => {
  const r = await post("/orders", order, { "X-Forwarded-For": "198.51.100.1" });
  assert.equal(r.status, 201);
  const { order: o, payment } = await r.json();
  assert.equal(payment.mode, "manual"); // no Razorpay keys in tests
  assert.equal(o.status, "placed");
  assert.equal(o.total, 180 + 60);      // price and shipping come from the server, not the browser

  const ok = await post("/track", { orderNumber: o.orderNumber.toLowerCase(), phone: "+91 98765 43210" });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).order.orderNumber, o.orderNumber);
  assert.equal((await post("/track", { orderNumber: o.orderNumber, phone: "9123456789" })).status, 404);
});

test("orders are validated on the server", async () => {
  const badPhone = { ...order, customer: { ...order.customer, phone: "12345" } };
  assert.equal((await post("/orders", badPhone, { "X-Forwarded-For": "198.51.100.2" })).status, 400);
  const badItem = { ...order, items: [{ id: "murukulu", w: "999kg", qty: 1 }] };
  assert.equal((await post("/orders", badItem, { "X-Forwarded-For": "198.51.100.2" })).status, 400);
});

test("Magic Checkout shipping API answers per pincode", async () => {
  const d = await (await post("/magic/shipping-info", { razorpay_order_id: "x", addresses: [{ id: "0", zipcode: "500016", country: "IN" }, { id: "1", zipcode: "12", country: "IN" }] })).json();
  assert.equal(d.addresses[0].shipping_methods[0].serviceable, true);
  assert.equal(d.addresses[0].shipping_methods[0].shipping_fee, 6000); // paise
  assert.equal(d.addresses[1].shipping_methods[0].serviceable, false);
});

test("the old demo payment endpoint is gone", async () => {
  assert.equal((await post("/payments/demo-confirm", { orderId: "x" })).status, 404);
});

test("admin API refuses anonymous callers", async () => {
  assert.equal((await fetch(base + "/admin/summary")).status, 401);
  assert.equal((await fetch(base + "/admin/settings")).status, 401);
});

test("public config exposes contact details but no secrets", async () => {
  const c = await (await fetch(base + "/config")).json();
  assert.deepEqual(Object.keys(c.contact).sort(), ["address", "email", "hours", "instagram", "phone", "whatsapp"]);
  assert.ok(!JSON.stringify(c).includes("callmebot"));
});

test("products are served", async () => {
  const d = await (await fetch(base + "/products")).json();
  assert.ok(d.products.length >= 11);
  assert.match(d.products[0].image, /\.webp$/);
});

test("sitemap lists home, products and policies", async () => {
  const xml = await (await fetch(base.replace("/api", "") + "/sitemap.xml")).text();
  for (const s of ["https://norurey.in/</loc>", "/products/murukulu</loc>", "/refunds</loc>"]) assert.ok(xml.includes(s), s);
});

test("contact form is rate limited per IP", async () => {
  const msg = { name: "Spam Bot", phone: "9000000000", message: "hello hello" };
  const codes = [];
  for (let i = 0; i < 7; i++) codes.push((await post("/contact", msg, { "X-Forwarded-For": "203.0.113.9" })).status);
  assert.deepEqual(codes.slice(0, 5), [201, 201, 201, 201, 201]);
  assert.equal(codes[6], 429);
});
