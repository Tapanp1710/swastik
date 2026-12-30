// Customer accounts, checked against the real Express app with a small stand-in for Supabase
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import Razorpay from "razorpay";

const USERS = {
  asha: { id: "u-asha", email: "asha@example.com", email_confirmed_at: "2026-12-30", app_metadata: { providers: ["google"] }, user_metadata: { full_name: "Asha" } },
  owner: { id: "u-owner", email: "owner@example.com", email_confirmed_at: "2026-12-30", app_metadata: { providers: ["email"] } },
  fake: { id: "u-fake", email: "owner@example.com", app_metadata: { providers: ["email"] } }   // signed up with the owner's address, never confirmed it
};
const PRODUCT = { id: "murukulu", name: "Murukulu", category: "spicy", variants: [{ w: "250g", p: 180 }], is_active: true };
const calls = [], auth = { external: { google: true }, disable_signup: false };
const customers = new Map();
const supa = http.createServer(async (req, res) => {
  let raw = ""; for await (const c of req) raw += c;
  const body = raw ? JSON.parse(raw) : null, url = new URL(req.url, "http://x"), send = (d, code = 200) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(d)); };
  calls.push({ method: req.method, url: decodeURIComponent(req.url), body });
  if (url.pathname === "/auth/v1/settings") return send(auth);
  if (url.pathname === "/auth/v1/user") { const u = USERS[req.headers.authorization.slice(7)]; return u ? send(u) : send({ msg: "bad token" }, 401); }
  if (url.pathname === "/rest/v1/rpc/register_customer") {
    if (!customers.has(body.p_user)) customers.set(body.p_user, { user_id: body.p_user, customer_no: customers.size + 1, name: body.p_name, email: body.p_email, phone: null });
    return send([customers.get(body.p_user)]);
  }
  if (url.pathname === "/rest/v1/customers" && req.method === "PATCH") return send([Object.assign(customers.get(url.searchParams.get("user_id").slice(3)), body)]);
  if (url.pathname === "/rest/v1/products") return send([PRODUCT]);
  if (url.pathname === "/rest/v1/orders" && req.method === "POST") return send({ id: "o1", ...body });
  return send([]);
}).listen(0);
await new Promise((r) => supa.once("listening", r));
for (const k of ["VERCEL", "RENDER", "ADMIN_PHONES"]) delete process.env[k];
Object.assign(process.env, { SUPABASE_URL: `http://127.0.0.1:${supa.address().port}`, SUPABASE_SERVICE_ROLE_KEY: "k", ADMIN_EMAILS: "owner@example.com", RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "secret" });
Razorpay.prototype.addResources = function () { this.orders = { create: async () => ({ id: "order_1" }) }; };   // no real orders
const { default: app } = await import("../app.js");
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;
after(() => { server.close(); supa.close(); });
const as = (who, path, body) => fetch(base + path, { method: body ? "PUT" : "GET", headers: { Authorization: "Bearer " + who, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });

test("a Google login makes one customer, however often they come back", async () => {
  for (let i = 0; i < 3; i++) assert.deepEqual((await (await as("asha", "/me")).json()).customer, { number: 1, name: "Asha", email: "asha@example.com", phone: "" });
  assert.equal(customers.size, 1);
});

test("a customer is never an admin; the owner is an admin but not a customer", async () => {
  assert.equal((await (await as("asha", "/me")).json()).isAdmin, false);
  assert.equal((await as("asha", "/admin/customers")).status, 403);
  const me = await (await as("owner", "/me")).json();
  assert.deepEqual([me.isAdmin, me.customer], [true, null]);
  assert.equal((await as("owner", "/admin/customers")).status, 200);
});

test("an unconfirmed account with the owner's address doesn't get the admin portal", async () => {
  assert.equal((await as("fake", "/admin/customers")).status, 403);
});

test("the phone number is checked and saved as 10 digits", async () => {
  assert.equal((await as("asha", "/me", { name: "Asha", phone: "12345" })).status, 400);
  const r = await as("asha", "/me", { name: "Asha R", phone: "+91 98765 43210" });
  assert.equal((await r.json()).customer.phone, "9876543210");
});

test("My orders asks only for that customer's own confirmed orders, and needs a login", async () => {
  assert.equal((await as("asha", "/me/orders")).status, 200);
  const q = calls.filter((c) => c.url.startsWith("/rest/v1/orders")).at(-1).url;
  assert.match(q, /user_id=eq\.u-asha/); assert.match(q, /status=not\.in\.\(pending,failed\)/);
  assert.equal((await fetch(base + "/me/orders")).status, 401);
});

test("the Login button is on only while Google and sign-ups are switched on", async () => {
  assert.equal((await (await fetch(base + "/config")).json()).customerLogin, true);
});

test("an order placed while logged in belongs to that customer; guest checkout still works and belongs to nobody", async () => {
  const place = async (headers) => {
    const r = await fetch(base + "/orders", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ items: [{ id: "murukulu", w: "250g", qty: 1 }] }) });
    assert.equal(r.status, 201);
    return calls.filter((c) => c.method === "POST" && c.url.startsWith("/rest/v1/orders")).at(-1).body.user_id;
  };
  assert.equal(await place({ Authorization: "Bearer asha" }), "u-asha");
  assert.equal(await place({}), undefined);
  assert.equal(await place({ Authorization: "Bearer expired" }), undefined);   // an old login never blocks an order
});
