/* WhatsApp messages to customers through the official WhatsApp Business Cloud API (Meta).
   Business-started messages must use templates approved in WhatsApp Manager; their exact text is in TEMPLATES below
   (and in the README). Every message sent is logged on the order (orders.wa_log) with its id, and the WhatsApp webhook
   (/api/whatsapp/webhook) updates that log as messages are delivered and read, and saves customer replies to
   Admin → Messages.
   Needs: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID (switch numbers by changing these two in Vercel),
   WHATSAPP_VERIFY_TOKEN and WHATSAPP_APP_SECRET for the webhook. Without them nothing is sent and nothing breaks. */
import crypto from "node:crypto";
import { config } from "./config.js";

const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
const oneLine = (s, max = 300) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max) || "-";
const firstName = (o) => oneLine(String(o.customer_name || "").split(" ")[0], 40).replace(/^\(.*$/, "there");
const itemsLine = (o) => (o.items || []).map((l) => `${l.name} ${l.w}${l.vegan ? " (vegan)" : ""} x${l.qty}`).join(", ");
const paymentNote = (o) => (o.payment_provider === "razorpay-cod" ? `cash on delivery, please keep ${inr(o.total)} ready` : "paid online");

/* Template name → body text with {{n}} placeholders → the values for one order. The text is what to submit in
   WhatsApp Manager (category: Utility, language: English). Names can be changed with env vars if Meta asks. */
export const TEMPLATES = {
  confirmed: {
    name: process.env.WHATSAPP_TPL_CONFIRMED || "norurey_order_confirmed",
    body: "Hi {{1}}, thank you for ordering from Norurey! Your order {{2}} is confirmed.\n\nItems: {{3}}\nTotal: {{4}} ({{5}})\n\nWe cook it fresh and will message you here when it ships.",
    params: (o) => [firstName(o), o.order_number, itemsLine(o), inr(o.total), paymentNote(o)]
  },
  shipped: {
    name: process.env.WHATSAPP_TPL_SHIPPED || "norurey_order_shipped",
    body: "Hi {{1}}, your Norurey order {{2}} is on its way!\n\nCourier and tracking: {{3}}\n\nIt usually arrives in 3 to 6 working days.",
    params: (o) => [firstName(o), o.order_number, o.tracking || "we will share the tracking number shortly"]
  },
  delivered: {
    name: process.env.WHATSAPP_TPL_DELIVERED || "norurey_order_delivered",
    body: "Hi {{1}}, your Norurey order {{2}} has been delivered. We hope it tastes like home! If anything is not right, just reply to this message.",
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
export const OWNER_TEMPLATE = {
  name: config.whatsapp.template,
  body: "New order {{1}} for {{2}}\nCustomer: {{3}}\nItems: {{4}}\nDeliver to: {{5}}"
};

const cfg = () => config.whatsapp;
export const whatsappReady = () => Boolean(cfg().token && cfg().phoneId);
export const toWhatsAppNumber = (phone) => { const d = String(phone || "").replace(/\D/g, ""); return d.length === 10 ? "91" + d : d.length === 12 && d.startsWith("91") ? d : ""; };

// Sends one approved template. Returns the WhatsApp message id; throws with Meta's error text if refused.
export async function sendTemplate(to, name, params, lang = cfg().lang) {
  const res = await fetch(`https://graph.facebook.com/v23.0/${cfg().phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: "Bearer " + cfg().token, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", to, type: "template",
      template: { name, language: { code: lang }, components: [{ type: "body", parameters: params.map((t) => ({ type: "text", text: oneLine(t) })) }] }
    }),
    signal: AbortSignal.timeout(8000)
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `WhatsApp error ${res.status}`);
  return body?.messages?.[0]?.id || "";
}

/* Tells the customer about their order (event: confirmed | shipped | delivered | cancelled) and returns the log entry
   to append to orders.wa_log. Never throws: an order never fails because a message could not be sent. */
export async function messageCustomer(order, event) {
  const t = TEMPLATES[event];
  const entry = { event, at: new Date().toISOString() };
  const to = toWhatsAppNumber(order.phone);
  if (!t) return { ...entry, status: "skipped", error: "unknown message" };
  if (!whatsappReady()) return { ...entry, status: "skipped", error: "WhatsApp Business is not connected yet" };
  if (!to) return { ...entry, status: "skipped", error: "no valid mobile number on the order" };
  try {
    return { ...entry, status: "sent", id: await sendTemplate(to, t.name, t.params(order)) };
  } catch (e) {
    console.error(`[whatsapp] ${event} to customer failed:`, e.message);
    return { ...entry, status: "failed", error: oneLine(e.message, 200) };
  }
}

/* ---------- Webhook (configured in Meta → WhatsApp → Configuration) ---------- */
export function verifyWebhook(query) {
  const token = cfg().verifyToken;
  return token && query["hub.mode"] === "subscribe" && query["hub.verify_token"] === token ? String(query["hub.challenge"] ?? "") : null;
}
export function signatureOk(rawBody, header) {
  const secret = cfg().appSecret;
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
