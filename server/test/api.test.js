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

const order = { items: [{ id: "murukulu", w: "250g", qty: 1 }], notes: "less spicy" };

test("without Razorpay keys online ordering is closed (shoppers are sent to WhatsApp)", async () => {
  const r = await post("/orders", order, { "X-Forwarded-For": "198.51.100.1" });
  assert.equal(r.status, 503);
  const c = await (await fetch(base + "/config")).json();
  assert.equal(c.ordersOpen, false);
  assert.equal(c.payments.live, false);
});

test("cart items are validated on the server", async () => {
  const badItem = { ...order, items: [{ id: "murukulu", w: "999kg", qty: 1 }] };
  assert.equal((await post("/orders", badItem, { "X-Forwarded-For": "198.51.100.2" })).status, 400);
  assert.equal((await post("/orders", { items: [] }, { "X-Forwarded-For": "198.51.100.2" })).status, 400);
});

test("coming soon and out of stock products are shown but can't be ordered", async () => {
  const { getProducts } = await import("../src/db.js");
  const p = (await getProducts()).find((x) => x.id === "murukulu");   // without a database this is the live list itself
  try {
    for (const [status, words] of [["out_of_stock", /Murukulu is out of stock/], ["coming_soon", /Murukulu is coming soon/]]) {
      p.status = status;
      const r = await post("/orders", order, { "X-Forwarded-For": "198.51.100.3" });
      assert.equal(r.status, 400);
      assert.match((await r.json()).error, words);
      const shown = (await (await fetch(base + "/products")).json()).products.find((x) => x.id === "murukulu");
      assert.equal(shown.status, status);
    }
    p.status = "available";
    assert.equal((await post("/orders", order, { "X-Forwarded-For": "198.51.100.3" })).status, 503);   // past the item checks (no Razorpay keys here)
  } finally { delete p.status; }
});

test("product status and the always-vegan tag are read from the settings rows", async () => {
  const { fromRow } = await import("../src/db.js");
  const extras = { stock: { a: "coming_soon" }, vegan: { a: "yes", b: "" } };
  assert.deepEqual([fromRow({ id: "a" }, extras).status, fromRow({ id: "a" }, extras).veganTag], ["coming_soon", true]);
  assert.deepEqual([fromRow({ id: "b" }, extras).status, fromRow({ id: "b" }, extras).veganTag], ["available", false]);
  assert.equal(fromRow({ id: "a" }).status, "available");   // nothing set yet
});

test("tracking an unknown order says not found", async () => {
  assert.equal((await post("/track", { orderNumber: "NOR269999", phone: "9876543210" })).status, 404);
});

test("Magic Checkout shipping API delivers to every address, whatever the content type", async () => {
  const body = { razorpay_order_id: "x", addresses: [{ id: "0", zipcode: "500016", country: "in" }, { id: "1", zipcode: 110001, country: "IN" }] };
  const d = await (await post("/magic/shipping-info", body)).json();
  assert.deepEqual(d.addresses.map((a) => a.shipping_methods[0].serviceable), [true, true]);
  assert.equal(d.addresses[0].shipping_methods[0].shipping_fee, 5000); // paise: ₹50
  const t = await (await fetch(base + "/magic/shipping-info", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(body) })).json();
  assert.equal(t.addresses.length, 2);
  // Razorpay matches its addresses on these, so they go back exactly as sent
  assert.deepEqual(d.addresses.map(({ id, zipcode, country }) => [id, zipcode, country]), [["0", "500016", "in"], ["1", 110001, "IN"]]);
  const f = await (await fetch(base + "/magic/shipping-info", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ razorpay_order_id: "x", addresses: JSON.stringify(body.addresses) }) })).json();
  assert.equal(f.addresses.length, 2);
  const broken = await fetch(base + "/magic/shipping-info", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{not json" });
  assert.ok(broken.status < 500, "a bad body must not crash the shipping API");
  const m = d.addresses[0].shipping_methods[0];
  assert.equal(typeof m.cod, "boolean");
  assert.ok(Number.isInteger(m.shipping_fee) && Number.isInteger(m.cod_fee));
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
  assert.deepEqual(Object.keys(c.contact).sort(), ["address", "email", "hours", "instagram", "phone", "whatsapp", "whatsappMessages"]);
  assert.ok(!JSON.stringify(c).includes("callmebot"));
});

test("products are served", async () => {
  const d = await (await fetch(base + "/products")).json();
  assert.ok(d.products.length >= 11);
  assert.match(d.products[0].image, /\.webp$/);
});

test("descriptions on the product cards can be switched off for all products", async () => {
  const { saveSettings } = await import("../src/db.js");
  const get = async () => (await fetch(base + "/products")).json();
  assert.equal((await get()).showDescriptions, true);   // shown until switched off
  try {
    await saveSettings({ product_descriptions: "off" });
    const d = await get();
    assert.equal(d.showDescriptions, false);
    assert.ok(d.products[0].desc);   // the text is kept: the product pop-up still shows it
  } finally { await saveSettings({ product_descriptions: "on" }); }
  assert.equal((await get()).showDescriptions, true);
  assert.equal((await fetch(base + "/admin/product-descriptions", { method: "PUT", headers: { "Content-Type": "application/json" }, body: '{"show":false}' })).status, 401);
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

test("delivery charges set in Admin → Settings reach the shop config and Razorpay", async () => {
  const { saveSettings } = await import("../src/db.js");
  await saveSettings({ shipping_fee: "30", free_shipping_above: "500" });
  try {
    assert.deepEqual((await (await fetch(base + "/config")).json()).shipping, { fee: 30, freeAbove: 500 });
    const d = await (await post("/magic/shipping-info", { addresses: [{ id: "0", zipcode: "500016", country: "IN" }] })).json();
    assert.equal(d.addresses[0].shipping_methods[0].shipping_fee, 3000);
  } finally {
    await saveSettings({ shipping_fee: "", free_shipping_above: "" }); // back to the defaults
  }
  assert.deepEqual((await (await fetch(base + "/config")).json()).shipping, { fee: 50, freeAbove: 1000 });
});

test("admin reports: totals, previous period, daily buckets, products, cities and statuses", async () => {
  const { buildReport } = await import("../src/routes/admin.js");
  const now = Date.parse("2026-12-15T06:30:00Z");               // 12:00 in India
  const at = (daysAgo) => new Date(now - daysAgo * 864e5).toISOString();
  const item = (name, w, qty, total, vegan = false) => ({ name, w, qty, total, vegan });
  const rows = [
    { created_at: at(0), status: "paid", total: 500, city: "Hyderabad", items: [item("Murukulu", "250g", 2, 360), item("Laddulu", "250g", 1, 140, true)] },
    { created_at: at(1), status: "delivered", total: 300, city: "Pune", items: [item("Laddulu", "500g", 1, 300)] },
    { created_at: at(2), status: "cancelled", total: 999, city: "Hyderabad", items: [item("Murukulu", "1kg", 1, 999)] },
    { created_at: at(10), status: "shipped", total: 200, city: "Hyderabad", items: [item("Murukulu", "250g", 1, 200)] }     // the week before
  ];
  const r = buildReport(rows, 7, now);
  assert.deepEqual(r.totals, { revenue: 800, orders: 2, aov: 400, items: 4 });
  assert.deepEqual(r.previous, { revenue: 200, orders: 1, aov: 200, items: 1 });
  assert.equal(r.range.bucket, "day");
  assert.equal(r.series.length, 7);
  assert.equal(r.series.at(-1).revenue, 500);
  assert.deepEqual(r.products.map((p) => [p.key, p.revenue, p.qty]), [["Laddulu", 440, 2], ["Murukulu", 360, 2]]);   // ranked by revenue
  assert.deepEqual(r.statuses, { paid: 1, delivered: 1, cancelled: 1 });
  assert.equal(r.cities[0].key, "Hyderabad");
  assert.deepEqual(r.vegan, { qty: 1, of: 4 });
});

test("WhatsApp webhook refuses unsigned posts and a wrong verify token", async () => {
  assert.equal((await post("/whatsapp/webhook", { entry: [] }, { "X-Forwarded-For": "198.51.100.9" })).status, 401);
  assert.equal((await fetch(base + "/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=1")).status, 403);
});
