/* WhatsApp messages to customers through the official WhatsApp Business Cloud API (Meta).
   Business-started messages must use templates approved by Meta; connectWhatsApp() submits the TEMPLATES below
   for approval. Every message sent is logged on the order (orders.wa_log) with its id, and the WhatsApp webhook
   (/api/whatsapp/webhook) updates that log as messages are delivered and read, and saves customer replies to
   Admin → Messages.
   The owner connects it in Admin → Settings → WhatsApp Business; the keys are kept in the settings table ("wa_…" rows,
   server-only). The WHATSAPP_* env vars still work as a fallback. Without either nothing is sent and nothing breaks. */
import crypto from "node:crypto";
import { config } from "./config.js";
import { getSettings, saveSettings, orderFees } from "./db.js";

const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
const oneLine = (s, max = 300) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max) || "-";
const firstName = (o) => oneLine(String(o.customer_name || "").split(" ")[0], 40).replace(/^\(.*$/, "there");
const itemsLine = (o) => (o.items || []).map((l) => `${l.name} ${l.w}${l.vegan ? " (vegan)" : ""} x${l.qty}`).join(", ");
const paymentNote = (o) => {
  if (o.payment_provider !== "razorpay-cod") return "paid online";
  const { codFee } = orderFees(o);
  return `cash on delivery${codFee ? `, includes ${inr(codFee)} COD fee` : ""}, please keep ${inr(o.total)} ready`;
};

/* Template name → body text with {{n}} placeholders → the values for one order. The text is what to submit in
   WhatsApp Manager (category: Utility, language: English). Names can be changed with env vars if Meta asks. */
export const TEMPLATES = {
  confirmed: {
    name: process.env.WHATSAPP_TPL_CONFIRMED || "norurey_order_confirmed",
    body: "Hi {{1}}, thank you for ordering from Norurey! Your order {{2}} is confirmed.\n\nItems: {{3}}\nTotal: {{4}} ({{5}})\n\nWe will message you here when it ships.",
    params: (o) => [firstName(o), o.order_number, itemsLine(o), inr(o.total), paymentNote(o)]
  },
  shipped: {
    name: process.env.WHATSAPP_TPL_SHIPPED || "norurey_order_shipped",
    body: "Hi {{1}}, your Norurey order {{2}} is on its way!\n\nCourier and tracking: {{3}}\n\nIt usually arrives in 3 to 6 working days.",
    params: (o) => [firstName(o), o.order_number, o.tracking || "we will share the tracking number shortly"]
  },
  delivered: {
    name: process.env.WHATSAPP_TPL_DELIVERED || "norurey_order_delivered",
    body: "Hi {{1}}, your Norurey order {{2}} has been delivered. If anything is not right with your order, please reply to this message.",
    params: (o) => [firstName(o), o.order_number]
  },
  cancelled: {
    name: process.env.WHATSAPP_TPL_CANCELLED || "norurey_order_cancelled",
    body: "Hi {{1}}, your Norurey order {{2}} has been cancelled. {{3}} Reply to this message if you have any questions.",
    params: (o) => [firstName(o), o.order_number,
      o.payment_provider === "razorpay" ? `Your payment of ${inr(o.total)} will be refunded within 5 to 7 working days.` : "No payment was taken."]
  }
};
// The shop owner's new-order alert (sent by notify.js as the first channel when the Cloud API is set up).
// Meta rejects templates that start or end with a {{n}}, or have too many of them for their length.
export const OWNER_TEMPLATE = {
  name: config.whatsapp.template,
  body: "You have a new order on norurey.in.\n\nOrder: {{1}}\nTotal: {{2}}\nCustomer: {{3}}\nItems: {{4}}\nDeliver to: {{5}}\n\nOpen the admin portal to pack and ship it.",
  params: (o) => [o.order_number, inr(o.total), `${o.customer_name} ${o.phone}`, itemsLine(o), [o.address, o.city, o.pincode].filter(Boolean).join(", ")]
};
// Example order: Meta needs a sample of every template, and the admin's test messages use it too
export const SAMPLE_ORDER = { order_number: "NOR260000", customer_name: "Test Customer", phone: "9876543210", total: 600, payment_provider: "razorpay",
  tracking: "DTDC D12345678", address: "12 Sample Street", city: "Hyderabad", pincode: "500001",
  items: [{ name: "Murukulu", w: "250g", qty: 2 }, { name: "Laddulu", w: "250g", qty: 1 }] };

export async function waConfig(opts) {
  const s = await getSettings(opts).catch(() => ({})), e = config.whatsapp;
  return {
    token: s.wa_token || e.token, phoneId: s.wa_phone_id || e.phoneId, wabaId: s.wa_waba_id || "",
    appSecret: s.wa_app_secret || e.appSecret, verifyToken: s.wa_verify_token || e.verifyToken, webhookAt: s.wa_webhook_at || ""
  };
}
export const whatsappReady = async () => { const c = await waConfig(); return Boolean(c.token && c.phoneId); };
export const toWhatsAppNumber = (phone) => { const d = String(phone || "").replace(/\D/g, ""); return d.length === 10 ? "91" + d : d.length === 12 && d.startsWith("91") ? d : ""; };

// One call to Meta's Graph API (POST when there's a body); throws with Meta's own explanation if refused.
async function graph(token, path, body) {
  const res = await fetch("https://graph.facebook.com/v27.0/" + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8000)
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d?.error?.error_user_msg || d?.error?.message || `WhatsApp error ${res.status}`);
  return d;
}
// Both return the WhatsApp message id.
async function send(to, message) {
  const c = await waConfig();
  const d = await graph(c.token, `${c.phoneId}/messages`, { messaging_product: "whatsapp", recipient_type: "individual", to, ...message });
  return d?.messages?.[0]?.id || "";
}
export const sendTemplate = (to, name, params) => send(to, { type: "template",
  template: { name, language: { code: config.whatsapp.lang }, components: [{ type: "body", parameters: params.map((t) => ({ type: "text", text: oneLine(t) })) }] } });
// Free text: WhatsApp only delivers it within 24 hours of the customer's last message.
export const sendText = (to, body) => send(to, { type: "text", text: { body } });

/* Tells the customer about their order (event: confirmed | shipped | delivered | cancelled) and returns the log entry
   to append to orders.wa_log. Never throws: an order never fails because a message could not be sent. */
export async function messageCustomer(order, event) {
  const t = TEMPLATES[event];
  const entry = { event, at: new Date().toISOString() };
  const to = toWhatsAppNumber(order.phone);
  if (!t) return { ...entry, status: "skipped", error: "unknown message" };
  if (!await whatsappReady()) return { ...entry, status: "skipped", error: "WhatsApp Business is not connected yet" };
  if (!to) return { ...entry, status: "skipped", error: "no valid mobile number on the order" };
  try {
    return { ...entry, status: "sent", id: await sendTemplate(to, t.name, t.params(order)) };
  } catch (e) {
    console.error(`[whatsapp] ${event} to customer failed:`, e.message);
    return { ...entry, status: "failed", error: oneLine(e.message, 200) };
  }
}

/* ---------- Connecting (Admin → Settings → WhatsApp Business) ---------- */
const listTemplates = async (c) => (await graph(c.token, `${c.wabaId}/message_templates?fields=name,status,category,rejected_reason&limit=200`)).data || [];

/* Checks the pasted keys with Meta, saves them, switches the number on, subscribes to its messages and submits the
   message templates. Safe to run again: it only does what's missing. Returns the steps: [{ name, ok, note }]. */
export async function connectWhatsApp(input) {
  const cur = await waConfig({ fresh: true }), steps = [];
  const c = Object.fromEntries(["token", "phoneId", "wabaId", "appSecret"].map((k) => [k, String(input[k] || "").trim() || cur[k]]));   // empty = keep the saved one
  const step = async (name, fn) => {
    try { steps.push({ name, ok: true, note: await fn() || "" }); } catch (e) { steps.push({ name, ok: false, note: oneLine(e.message) }); }
    return steps.at(-1).ok;
  };
  let phone;
  const good = await step("Keys checked with Meta", async () => {
    if (!c.token || !c.appSecret) throw new Error("Paste the access token and the app secret.");
    if (!/^\d{5,20}$/.test(c.phoneId) || !/^\d{5,20}$/.test(c.wabaId)) throw new Error("The phone number ID and the account ID are long numbers, without spaces.");
    const proof = crypto.createHmac("sha256", c.appSecret).update(c.token).digest("hex");   // Meta refuses this if the secret isn't this app's
    const { data = [] } = await graph(c.token, `${c.wabaId}/phone_numbers?fields=id,display_phone_number,verified_name,status&appsecret_proof=${proof}`);
    phone = data.find((p) => p.id === c.phoneId);
    if (!phone) throw new Error("This phone number ID isn't in that WhatsApp Business account. Copy both from the same API Setup page.");
    return `${phone.verified_name || "WhatsApp number"} ${phone.display_phone_number}`;
  });
  if (!good) return steps;   // nothing saved: a working connection is never replaced by a broken one
  await saveSettings({ wa_token: c.token, wa_phone_id: c.phoneId, wa_waba_id: c.wabaId, wa_app_secret: c.appSecret,
    wa_verify_token: cur.verifyToken || crypto.randomBytes(16).toString("hex") });
  await step("Number switched on for sending", async () => {
    if (phone.status === "CONNECTED") return;
    if (!/^\d{6}$/.test(input.pin || "")) throw new Error("Type a 6-digit PIN and connect again.");
    await graph(c.token, `${c.phoneId}/register`, { messaging_product: "whatsapp", pin: input.pin });
  });
  await step("Subscribed to receipts and replies", async () => { await graph(c.token, `${c.wabaId}/subscribed_apps`, {}); });
  await step("Message templates sent to Meta for approval", async () => {
    const have = new Set((await listTemplates(c)).map((t) => t.name));
    const missing = [OWNER_TEMPLATE, ...Object.values(TEMPLATES)].filter((t) => !have.has(t.name));
    const done = await Promise.allSettled(missing.map((t) => graph(c.token, `${c.wabaId}/message_templates`, {
      name: t.name, language: config.whatsapp.lang, category: "UTILITY",
      components: [{ type: "BODY", text: t.body, example: { body_text: [t.params(SAMPLE_ORDER).map((v) => oneLine(v))] } }]
    })));
    const failed = done.flatMap((r, i) => (r.status === "rejected" ? [`${missing[i].name}: ${r.reason.message}`] : []));
    if (failed.length) throw new Error(failed.join(" · "));
    return missing.length ? `${missing.length} sent` : "already there";
  });
  return steps;
}

// What the admin page shows: is it connected, and what Meta says about the number and each template. No secrets.
export async function whatsappStatus() {
  const c = await waConfig(), ready = Boolean(c.token && c.phoneId);
  const out = { ready, phoneId: c.phoneId, wabaId: c.wabaId, verifyToken: c.verifyToken, webhookAt: c.webhookAt, hasSecret: Boolean(c.appSecret), phone: null, error: "" };
  let live = [];
  if (ready && c.wabaId) {
    try { [out.phone, live] = await Promise.all([graph(c.token, `${c.phoneId}?fields=display_phone_number,verified_name,status,quality_rating`), listTemplates(c)]); }
    catch (e) { out.error = oneLine(e.message); }
  }
  out.templates = Object.entries({ owner: OWNER_TEMPLATE, ...TEMPLATES }).map(([key, t]) => {
    const l = live.find((x) => x.name === t.name);
    return { key, name: t.name, body: t.body, to: key === "owner" ? "you" : "customer", status: l?.status || "", reason: l?.rejected_reason && l.rejected_reason !== "NONE" ? l.rejected_reason : "" };
  });
  return out;
}

/* ---------- Webhook (configured in Meta → WhatsApp → Configuration) ---------- */
export async function verifyWebhook(query) {
  const { verifyToken: token } = await waConfig({ fresh: true });   // may have been saved a moment ago by another server instance
  return token && query["hub.mode"] === "subscribe" && query["hub.verify_token"] === token ? String(query["hub.challenge"] ?? "") : null;
}
export async function signatureOk(rawBody, header) {
  const { appSecret: secret } = await waConfig();
  if (!secret || !rawBody || typeof header !== "string") return false;
  const want = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return want.length === header.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(header));
}
// Pulls message status updates (sent → delivered → read, or failed) and incoming customer messages out of a webhook payload.
export function readWebhook(body) {
  const statuses = [], messages = [];
  for (const entry of body?.entry || []) for (const ch of entry.changes || []) {
    const v = ch.value || {};
    for (const s of v.statuses || []) statuses.push({ id: s.id, status: s.status, error: s.errors?.[0]?.title || s.errors?.[0]?.message });
    const names = Object.fromEntries((v.contacts || []).map((c) => [c.wa_id, c.profile?.name]));
    for (const m of v.messages || []) {
      const text = m.text?.body || m.button?.text || m.interactive?.button_reply?.title || `[${m.type} message]`;
      messages.push({ from: m.from, name: names[m.from] || "", text });
    }
  }
  return { statuses, messages };
}
