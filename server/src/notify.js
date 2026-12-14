/* New-order alert to the shop owner: WhatsApp first, email if WhatsApp isn't set up or fails.
   Channels are tried in order; the first that succeeds wins. Returns its name, or "none".
   The owner's number and CallMeBot key come from Admin → Settings, falling back to the server env. */
import { config } from "./config.js";
import { getSettings } from "./db.js";

const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
const oneLine = (s, max = 400) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const digits = (v) => String(v || "").replace(/\D/g, "");
const itemsLine = (o) => o.items.map((l) => `${l.name} ${l.w}${l.vegan ? " vegan" : ""} x${l.qty}`).join(", ");
const addressLine = (o) => [o.address, o.city, o.pincode].filter(Boolean).join(", ");
const PAYMENT = { demo: " (TEST order)", manual: " (PAYMENT PENDING: collect by UPI or on delivery)", "razorpay-cod": " (CASH ON DELIVERY: collect on delivery)" };

export function orderText(o) {
  const items = o.items.map((l) => `• ${l.name} ${l.w}${l.vegan ? " (vegan)" : ""} × ${l.qty} = ${inr(l.total)}`).join("\n");
  return `🛒 New order ${o.order_number}\n${items}\nTotal: ${inr(o.total)}${PAYMENT[o.payment_provider] ?? " (paid online)"}\n\n` +
    `${o.customer_name} · ${o.phone}\n${addressLine(o)}${o.notes ? "\nNote: " + o.notes : ""}`;
}

async function call(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
  const body = await res.text();
  if (!res.ok) throw new Error(res.status + " " + body.slice(0, 200));
  return body;
}

async function channels() {
  const s = await getSettings().catch(() => ({}));
  const wa = config.whatsapp, n = config.notify;
  let to = digits(s.owner_whatsapp) || n.whatsappTo;
  if (to.length === 10) to = "91" + to;
  const callmebotKey = s.callmebot_key || wa.callmebotKey;
  return [
    // Official WhatsApp Cloud API. Messages to the owner use an approved template (see README).
    ["whatsapp", wa.token && wa.phoneId && to, (o) => call(`https://graph.facebook.com/v23.0/${wa.phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: "Bearer " + wa.token, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", to, type: "template",
        template: {
          name: wa.template, language: { code: wa.lang },
          components: [{ type: "body", parameters: [o.order_number, inr(o.total), `${o.customer_name} ${o.phone}`, itemsLine(o), addressLine(o)]
            .map((t) => ({ type: "text", text: oneLine(t) })) }]
        }
      })
    })],
    // CallMeBot: free personal WhatsApp alerts to your own number (needs its one-time API key).
    ["whatsapp-callmebot", callmebotKey && to, async (o) => {
      const body = await call(`https://api.callmebot.com/whatsapp.php?phone=${to}&apikey=${encodeURIComponent(callmebotKey)}&text=${encodeURIComponent(orderText(o))}`);
      if (!/queued|sent/i.test(body)) throw new Error(oneLine(body.replace(/<[^>]+>/g, " "), 200));
    }],
    ["email", n.resendKey && n.emailTo, (o) => call("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + n.resendKey, "Content-Type": "application/json" },
      body: JSON.stringify({ from: n.emailFrom, to: n.emailTo.split(","), subject: `New order ${o.order_number} · ${inr(o.total)}`, text: orderText(o) })
    })]
  ];
}

export const notifyChannels = async () => (await channels()).filter(([, on]) => on).map(([name]) => name);

// Tells any open admin portal "a new order is in" (Supabase Realtime broadcast). No order data is sent:
// the portal reloads it through the signed-in admin API.
export const ADMIN_CHANNEL = "norurey-admin";
async function pingAdmins() {
  const { url, serviceKey, anonKey } = config.supabase;
  const key = serviceKey || anonKey;
  if (!url || !key) return;
  await call(`${url}/realtime/v1/api/broadcast`, {
    method: "POST",
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ topic: ADMIN_CHANNEL, event: "order", payload: {} }] })
  }).catch((e) => console.error("[notify] admin ping:", e.message));
}

// New confirmed order: WhatsApp the owner (first channel that works) and refresh open admin portals at once.
export async function notifyOrder(order) {
  const ping = pingAdmins();
  let via = "none";
  for (const [name, on, send] of await channels()) {
    if (!on) continue;
    try { await send(order); via = name; break; } catch (e) { console.error(`[notify] ${name} failed:`, e.message); }
  }
  await ping;
  return via;
}
