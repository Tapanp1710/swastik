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
  assert.equal(url, "https://graph.facebook.com/v27.0/12345/messages");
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

test("webhook: Meta's verification handshake and signature check", async () => {
  assert.equal(await wa.verifyWebhook({ "hub.mode": "subscribe", "hub.verify_token": "norurey-verify", "hub.challenge": "42" }), "42");
  assert.equal(await wa.verifyWebhook({ "hub.mode": "subscribe", "hub.verify_token": "wrong", "hub.challenge": "42" }), null);
  const raw = Buffer.from('{"entry":[]}');
  const good = "sha256=" + crypto.createHmac("sha256", "app-secret").update(raw).digest("hex");
  assert.equal(await wa.signatureOk(raw, good), true);
  assert.equal(await wa.signatureOk(raw, "sha256=" + "0".repeat(64)), false);
  assert.equal(await wa.signatureOk(raw, undefined), false);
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

test("templates follow Meta's rules: no {{n}} at the start or end, numbered in order, a sample for each", () => {
  for (const t of [wa.OWNER_TEMPLATE, ...Object.values(wa.TEMPLATES)]) {
    assert.doesNotMatch(t.body.trim(), /^\{\{|\}\}$/, t.name);
    const slots = [...t.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
    assert.deepEqual(slots, slots.map((_, i) => i + 1), t.name);
    assert.equal(t.params(wa.SAMPLE_ORDER).filter(Boolean).length, slots.length, t.name);
  }
});

test("connecting: wrong keys save nothing; right keys register the number, subscribe and submit only the missing templates", async () => {
  const { getSettings } = await import("../src/db.js");
  const keys = { token: "new-token", phoneId: "1111111", wabaId: "2222222", appSecret: "shh" };
  const faked = globalThis.fetch, calls = [];
  const meta = (answer) => { globalThis.fetch = async (url, init) => { const path = url.split("v27.0/")[1], body = init.body && JSON.parse(init.body); calls.push({ path, body, auth: init.headers.Authorization }); return answer(path, body); }; };
  const ok = (d) => ({ ok: true, json: async () => d });
  try {
    meta(() => ({ ok: false, status: 400, json: async () => ({ error: { message: "Invalid appsecret_proof provided in the API argument" } }) }));
    const bad = await wa.connectWhatsApp(keys);
    assert.deepEqual(bad.map((s) => s.ok), [false]);
    assert.equal((await getSettings()).wa_token, undefined);

    calls.length = 0;
    meta((path, body) => path.includes("/phone_numbers") ? ok({ data: [{ id: "1111111", display_phone_number: "+91 90000 00000", verified_name: "Norurey", status: "PENDING" }] })
      : path.includes("message_templates") && !body ? ok({ data: [{ name: "norurey_order_shipped", status: "APPROVED" }] }) : ok({ success: true }));
    const noPin = await wa.connectWhatsApp(keys);
    assert.deepEqual(noPin.map((s) => s.ok), [true, false, true, true]);          // everything but the registration, which needs a PIN
    assert.deepEqual((await wa.connectWhatsApp({ pin: "123456" })).map((s) => s.ok), [true, true, true, true]);   // saved keys are reused
    const created = calls.filter((c) => c.path === "2222222/message_templates" && c.body).slice(0, 4);
    assert.deepEqual(created.map((c) => c.body.name).sort(), ["norurey_new_order", "norurey_order_cancelled", "norurey_order_confirmed", "norurey_order_delivered"]);
    assert.ok(created.every((c) => c.body.category === "UTILITY" && c.body.components[0].example.body_text[0].length));
    assert.ok(calls.every((c) => c.auth === "Bearer new-token"));
    assert.deepEqual(calls.find((c) => c.path === "1111111/register").body, { messaging_product: "whatsapp", pin: "123456" });

    const status = await wa.whatsappStatus();
    assert.equal(status.templates.find((t) => t.key === "shipped").status, "APPROVED");
    assert.ok(!JSON.stringify(status).includes("new-token") && !JSON.stringify(status).includes("shh"));   // keys never go back to the browser
    assert.equal(await wa.verifyWebhook({ "hub.mode": "subscribe", "hub.verify_token": status.verifyToken, "hub.challenge": "7" }), "7");
  } finally { globalThis.fetch = faked; }
});
