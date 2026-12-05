/* New-order alert to the shop owner: WhatsApp first, email if WhatsApp isn't set up or fails.
   Channels are tried in order; the first that succeeds wins. Returns its name, or "none". */
import { config } from "./config.js";

const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
const oneLine = (s, max = 400) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const itemsLine = (o) => o.items.map((l) => `${l.name} ${l.w}${l.vegan ? " vegan" : ""} x${l.qty}`).join(", ");
const addressLine = (o) => [o.address, o.city, o.pincode].filter(Boolean).join(", ");

export function orderText(o) {
  const items = o.items.map((l) => `• ${l.name} ${l.w}${l.vegan ? " (vegan)" : ""} × ${l.qty} = ${inr(l.total)}`).join("\n");
  return `🛒 New order ${o.order_number}\n${items}\nTotal: ${inr(o.total)}${o.payment_provider === "demo" ? " (TEST payment)" : " (paid online)"}\n\n` +
    `${o.customer_name} · ${o.phone}\n${addressLine(o)}${o.notes ? "\nNote: " + o.notes : ""}`;
}

async function call(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
  const body = await res.text();
  if (!res.ok) throw new Error(res.status + " " + body.slice(0, 200));
  return body;
}

const wa = config.whatsapp, n = config.notify;
const channels = [
  // Official WhatsApp Cloud API. Messages to the owner use an approved template (see README).
  ["whatsapp", wa.token && wa.phoneId && n.whatsappTo, (o) => call(`https://graph.facebook.com/v23.0/${wa.phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: "Bearer " + wa.token, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", to: n.whatsappTo, type: "template",
      template: {
        name: wa.template, language: { code: wa.lang },
        components: [{ type: "body", parameters: [o.order_number, inr(o.total), `${o.customer_name} ${o.phone}`, itemsLine(o), addressLine(o)]
          .map((t) => ({ type: "text", text: oneLine(t) })) }]
      }
    })
  })],
  // CallMeBot: free personal WhatsApp alerts to your own number (needs its one-time API key).
  ["whatsapp-callmebot", wa.callmebotKey && n.whatsappTo, async (o) => {
    const body = await call(`https://api.callmebot.com/whatsapp.php?phone=${n.whatsappTo}&apikey=${encodeURIComponent(wa.callmebotKey)}&text=${encodeURIComponent(orderText(o))}`);
    if (!/queued|sent/i.test(body)) throw new Error(oneLine(body.replace(/<[^>]+>/g, " "), 200));
  }],
  ["email", n.resendKey && n.emailTo, (o) => call("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + n.resendKey, "Content-Type": "application/json" },
    body: JSON.stringify({ from: n.emailFrom, to: n.emailTo.split(","), subject: `New order ${o.order_number} · ${inr(o.total)}`, text: orderText(o) })
  })]
];

export const notifyChannels = () => channels.filter(([, on]) => on).map(([name]) => name);

export async function notifyOrder(order) {
  for (const [name, on, send] of channels) {
    if (!on) continue;
    try { await send(order); return name; } catch (e) { console.error(`[notify] ${name} failed:`, e.message); }
  }
  return "none";
}
