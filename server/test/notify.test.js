// node --test: the owner alert goes to the first WhatsApp channel that works, and is emailed on every order.
import { test } from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env, { OWNER_WHATSAPP: "+91 98765 43210", CALLMEBOT_API_KEY: "k", OWNER_EMAIL: "owner@example.com", RESEND_API_KEY: "r" });
const { notifyOrder, orderText } = await import("../src/notify.js");

const order = {
  order_number: "NOR-1", total: 400, payment_provider: "razorpay", customer_name: "Asha", phone: "9876543210",
  address: "1 MG Road", city: "Hyderabad", pincode: "500001",
  items: [{ name: "Murukulu", w: "250g", vegan: false, qty: 2, total: 360 }]
};
const stubFetch = (callmebotReply) => {
  const urls = [];
  globalThis.fetch = async (url) => { urls.push(url); return new Response(url.includes("callmebot") ? callmebotReply : "{}"); };
  return urls;
};

test("WhatsApp is used when it works", async () => {
  const urls = stubFetch("Message queued. You will receive it in a few seconds.");
  assert.equal(await notifyOrder(order), "whatsapp-callmebot");
  assert.ok(urls.some((u) => /phone=919876543210/.test(u)));
  assert.ok(urls.some((u) => /api\.resend\.com/.test(u)), "the owner is also emailed");
});

test("falls back to email when WhatsApp fails", async () => {
  const urls = stubFetch("APIKey is invalid");
  assert.equal(await notifyOrder(order), "email");
  assert.ok(urls.some((u) => /api\.resend\.com/.test(u)));
});

test("order text has the essentials", () => {
  const t = orderText(order);
  for (const s of ["NOR-1", "Murukulu 250g × 2", "₹400", "9876543210", "500001"]) assert.ok(t.includes(s), s);
});
