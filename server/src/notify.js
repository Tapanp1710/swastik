/* New-order alert to the shop owner: email is sent for every confirmed order when configured,
   alongside the first working WhatsApp channel. Returns the primary channel, or "none".
   The owner's number and CallMeBot key come from Admin → Settings, falling back to the server env. */
import { config } from "./config.js";
import { getSettings, orderCoupon, orderDiscount, orderFees } from "./db.js";
import { OWNER_TEMPLATE, sendTemplate, whatsappReady } from "./whatsapp.js";

const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
const oneLine = (s, max = 400) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const digits = (v) => String(v || "").replace(/\D/g, "");
const addressLine = (o) => [o.address, o.city, o.pincode].filter(Boolean).join(", ");
const PAYMENT = { demo: " (TEST order)", manual: " (PAYMENT PENDING: collect by UPI or on delivery)", "razorpay-cod": " (CASH ON DELIVERY: collect on delivery)" };
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nl = (v) => esc(v).replace(/\n/g, "<br>");

export function orderEmailHtml(o, settings = {}) {
  const items = (o.items || []).map((l) => `<tr><td style="padding:12px 8px;border-bottom:1px solid #f1e4db"><strong>${esc(l.name)}</strong><div style="color:#856d62;font-size:13px">${esc(l.w)}${l.vegan ? " · Vegan" : ""} × ${Number(l.qty)}</div></td><td align="right" style="padding:12px 8px;border-bottom:1px solid #f1e4db;white-space:nowrap">${inr(l.total)}</td></tr>`).join("");
  const coupon = orderCoupon(o) ? `<tr><td style="padding:9px 8px;color:#725b50">Coupon ${esc(orderCoupon(o))}</td><td align="right" style="padding:9px 8px;color:#16814e">−${inr(orderDiscount(o))}</td></tr>` : "";
  const f = orderFees(o);
  const feeRow = (label, n) => `<tr><td style="padding:9px 8px;color:#725b50">${label}</td><td align="right" style="padding:9px 8px">${n ? inr(n) : "Free"}</td></tr>`;
  const fees = feeRow("Delivery", f.delivery) + (f.codFee ? feeRow("Cash on delivery fee", f.codFee) : "");
  const status = PAYMENT[o.payment_provider] || " (paid online)";
  const title = settings.order_email_subject || "A new order is in the pantry!";
  const intro = settings.order_email_intro || "Fresh order received. Here are the details to prepare and deliver it.";
  const footer = settings.order_email_footer || "Made with love in Hyderabad · Norurey";
  return `<!doctype html><html><body style="margin:0;background:#fff5ed;font-family:Arial,Helvetica,sans-serif;color:#351019"><div style="max-width:640px;margin:24px auto;padding:0 14px"><div style="background:#f77622;border-radius:20px 20px 0 0;padding:24px;text-align:center"><img src="https://norurey.in/logo.webp" width="130" alt="Norurey" style="display:block;margin:0 auto 12px;max-height:90px;object-fit:contain"><div style="color:#fff;font-size:12px;letter-spacing:2px;text-transform:uppercase">Homemade Telugu food · Hyderabad</div></div><div style="background:white;border-radius:0 0 20px 20px;padding:28px 24px"><div style="font-size:12px;color:#8b0025;font-weight:bold;letter-spacing:1px">NEW ORDER · ${esc(o.order_number)}</div><h1 style="margin:9px 0 8px;font-size:25px">${esc(title)}</h1><p style="margin:0 0 22px;color:#735f58;line-height:1.6">${nl(intro)}</p><div style="background:#fff5ed;border-radius:14px;padding:15px 18px;margin-bottom:20px"><div style="font-size:13px;color:#735f58">Order total</div><strong style="font-size:28px;color:#8b0025">${inr(o.total)}</strong><div style="font-size:13px;color:#735f58">${esc(status.trim())}</div></div><h2 style="font-size:17px;margin:20px 0 8px">Order summary</h2><table role="presentation" width="100%" cellspacing="0" style="border-collapse:collapse">${items}${coupon}${fees}<tr><td style="padding:12px 8px;font-weight:bold">Total</td><td align="right" style="padding:12px 8px;font-weight:bold;color:#8b0025">${inr(o.total)}</td></tr></table><h2 style="font-size:17px;margin:22px 0 8px">Deliver to</h2><div style="background:#fff5ed;border-radius:12px;padding:14px 16px;line-height:1.6"><strong>${esc(o.customer_name)}</strong> · <a href="tel:${esc(digits(o.phone))}" style="color:#8b0025">${esc(o.phone)}</a><br>${esc(addressLine(o))}${o.email ? `<br>${esc(o.email)}` : ""}</div>${o.notes ? `<h2 style="font-size:17px;margin:20px 0 8px">Special instructions</h2><div style="padding:12px 15px;border-left:3px solid #f77622;background:#fffaf6">${nl(o.notes)}</div>` : ""}<div style="margin-top:26px;text-align:center;color:#8a766e;font-size:13px;line-height:1.6">${nl(footer)}<br><a href="https://norurey.in" style="color:#8b0025">norurey.in</a></div></div></div></body></html>`;
}

export function orderText(o) {
  const items = o.items.map((l) => `• ${l.name} ${l.w}${l.vegan ? " (vegan)" : ""} × ${l.qty} = ${inr(l.total)}`).join("\n");
  const coupon = orderCoupon(o) ? `\nCoupon ${orderCoupon(o)}: -${inr(orderDiscount(o))}` : "";
  const f = orderFees(o);
  const fees = `\nDelivery: ${f.delivery ? inr(f.delivery) : "free"}${f.codFee ? `\nCash on delivery fee: ${inr(f.codFee)}` : ""}`;
  return `🛒 New order ${o.order_number}\n${items}${coupon}${fees}\nTotal: ${inr(o.total)}${PAYMENT[o.payment_provider] ?? " (paid online)"}\n\n` +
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
    ["whatsapp", to && await whatsappReady(), (o) => sendTemplate(to, OWNER_TEMPLATE.name, OWNER_TEMPLATE.params(o))],
    // CallMeBot: free personal WhatsApp alerts to your own number (needs its one-time API key).
    ["whatsapp-callmebot", callmebotKey && to, async (o) => {
      const body = await call(`https://api.callmebot.com/whatsapp.php?phone=${to}&apikey=${encodeURIComponent(callmebotKey)}&text=${encodeURIComponent(orderText(o))}`);
      if (!/queued|sent/i.test(body)) throw new Error(oneLine(body.replace(/<[^>]+>/g, " "), 200));
    }],
    ["email", n.resendKey && n.emailTo, (o) => call("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + n.resendKey, "Content-Type": "application/json" },
      body: JSON.stringify({ from: n.emailFrom, to: n.emailTo.split(","), subject: `${(s.order_email_subject || "New order").replace(/\{\{order_number\}\}/gi, o.order_number).replace(/\{\{total\}\}/gi, inr(o.total))} · ${o.order_number}`, text: orderText(o), html: orderEmailHtml(o, s) })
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
  const configured = await channels();
  const email = configured.find(([name]) => name === "email");
  const emailTask = (async () => {
    if (!email?.[1]) return false;
    try { await email[2](order); return true; }
    catch (e) { console.error("[notify] email failed:", e.message); return false; }
  })();
  let via = "none";
  for (const [name, on, send] of configured) {
    if (name === "email") continue;
    if (!on) continue;
    try { await send(order); via = name; break; } catch (e) { console.error(`[notify] ${name} failed:`, e.message); }
  }
  if (via === "none" && await emailTask) via = "email";
  else await emailTask;
  await ping;
  return via;
}
