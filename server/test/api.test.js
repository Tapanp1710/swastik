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

test("placing an order needs an OTP sign-in", async () => {
  assert.equal((await post("/orders", order)).status, 401);
  assert.equal((await post("/orders", order, { Authorization: "Bearer not-a-real-token" })).status, 401);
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
