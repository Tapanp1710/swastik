// WhatsApp customer messages and webhook, with Meta's API faked (no real messages are sent).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

Object.assign(process.env, { WHATSAPP_TOKEN: "test-token", WHATSAPP_PHONE_NUMBER_ID: "12345", WHATSAPP_VERIFY_TOKEN: "norurey-verify", WHATSAPP_APP_SECRET: "app-secret" });
const wa = await import("../src/whatsapp.js");

const realFetch = globalThis.fetch;
let sent = [], reply = () => ({ ok: true, json: async () => ({ messages: [{ id: "wamid.TEST1" }] }) });
before(() => { globalThis.fetch = async (url, init) => { sent.push({ url, body: JSON.parse(init.body), auth: init.headers.Authorization }); return reply(); }; });
after(() => { globalThis.fetch = realFetch; });

const order = {
  order_number: "NOR260007", customer_name: "Asha Reddy", phone: "98765 43210", total: 480, payment_provider: "razorpay", tracking: "DTDC D123",
  items: [{ name: "Murukulu", w: "250g", qty: 2, vegan: false }, { name: "Laddulu", w: "250g", qty: 1, vegan: true }]
};

test("order confirmed: the right template, number and values go to Meta, and the log entry records the message id", async () => {
  sent = [];
  const entry = await wa.messageCustomer(order, "confirmed");
  assert.equal(entry.status, "sent");
  assert.equal(entry.id, "wamid.TEST1");
  const [{ url, body, auth }] = sent;
  assert.equal(url, "https://graph.facebook.com/v23.0/12345/messages");
  assert.equal(auth, "Bearer test-token");
  assert.equal(body.to, "919876543210");
  assert.equal(body.template.name, "norurey_order_confirmed");
  assert.deepEqual(body.template.components[0].parameters.map((p) => p.text),
    ["Asha", "NOR260007", "Murukulu 250g x2, Laddulu 250g (vegan) x1", "₹480", "paid online"]);
});

test("shipped, delivered and cancelled use their own templates", async () => {
  for (const [event, name, third] of [["shipped", "norurey_order_shipped", "DTDC D123"], ["delivered", "norurey_order_delivered", undefined],
    ["cancelled", "norurey_order_cancelled", "Your payment of ₹480 will be refunded within 5 to 7 working days."]]) {
    sent = [];
    await wa.messageCustomer(order, event);
    assert.equal(sent[0].body.template.name, name);
    assert.equal(sent[0].body.template.components[0].parameters[2]?.text, third);
  }
});

test("a refused message is logged as failed (the order itself never fails); no number means skipped", async () => {
  reply = () => ({ ok: false, status: 400, json: async () => ({ error: { message: "Template name does not exist in the translation" } }) });
  const failed = await wa.messageCustomer(order, "confirmed");
  assert.equal(failed.status, "failed");
  assert.match(failed.error, /Template name does not exist/);
  reply = () => ({ ok: true, json: async () => ({ messages: [{ id: "wamid.TEST2" }] }) });
  const skipped = await wa.messageCustomer({ ...order, phone: "" }, "confirmed");
  assert.equal(skipped.status, "skipped");
});

test("webhook: Meta's verification handshake and signature check", () => {
  assert.equal(wa.verifyWebhook({ "hub.mode": "subscribe", "hub.verify_token": "norurey-verify", "hub.challenge": "42" }), "42");
  assert.equal(wa.verifyWebhook({ "hub.mode": "subscribe", "hub.verify_token": "wrong", "hub.challenge": "42" }), null);
  const raw = Buffer.from('{"entry":[]}');
  const good = "sha256=" + crypto.createHmac("sha256", "app-secret").update(raw).digest("hex");
  assert.equal(wa.signatureOk(raw, good), true);
  assert.equal(wa.signatureOk(raw, "sha256=" + "0".repeat(64)), false);
  assert.equal(wa.signatureOk(raw, undefined), false);
});

test("webhook payload: delivery statuses and customer replies are read out", () => {
  const { statuses, messages } = wa.readWebhook({ entry: [{ changes: [{ value: {
    statuses: [{ id: "wamid.TEST1", status: "read" }],
    contacts: [{ wa_id: "919876543210", profile: { name: "Asha" } }],
    messages: [{ from: "919876543210", type: "text", text: { body: "Thank you! When will it arrive?" } }]
  } }] }] });
  assert.deepEqual(statuses, [{ id: "wamid.TEST1", status: "read", error: undefined }]);
  assert.deepEqual(messages, [{ from: "919876543210", name: "Asha", text: "Thank you! When will it arrive?" }]);
});
