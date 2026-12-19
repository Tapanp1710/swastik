/* New-order alert to the shop owner: email is sent for every confirmed order when configured,
   alongside the first working WhatsApp channel. Returns the primary channel, or "none".
   The owner's number and CallMeBot key come from Admin → Settings, falling back to the server env. */
import { config } from "./config.js";
import { getProducts, getSettings, orderCoupon, orderDiscount } from "./db.js";
import { OWNER_TEMPLATE, sendTemplate, whatsappReady } from "./whatsapp.js";

const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
const oneLine = (s, max = 400) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const digits = (v) => String(v || "").replace(/\D/g, "");
const addressLine = (o) => [o.address, o.city, o.pincode].filter(Boolean).join(", ");
const PAYMENT = { demo: " (TEST order)", manual: " (PAYMENT PENDING: collect by UPI or on delivery)", "razorpay-cod": " (CASH ON DELIVERY: collect on delivery)" };
const escapeHtml = (v) => String(v ?? "").replace(/[&<>\"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]);

const paymentLabel = (o) => o.payment_provider === "razorpay-cod" ? "Cash on delivery" : o.payment_provider === "manual" ? "Payment pending" : o.payment_provider === "demo" ? "Test order" : "Paid online";

export function orderEmailHtml(o) {
  const rows = (o.items || []).map((l) => `<tr><td width="54" style="padding:10px 10px 10px 0;border-bottom:1px solid #f4dfd4;"><img src="${escapeHtml(l.image || "https://norurey.in/marigold.webp")}" width="44" height="44" alt="" style="display:block;width:44px;height:44px;object-fit:cover;border-radius:8px;border:0;"></td><td style="padding:13px 0;border-bottom:1px solid #f4dfd4;font:600 15px Arial,sans-serif;color:#3b0a17;">${escapeHtml(l.name)} <span style="font-weight:400;color:#75545a;">&bull; ${escapeHtml(l.w)}${l.vegan ? " &bull; Vegan" : ""} &times; ${Number(l.qty) || 0}</span></td><td align="right" style="padding:13px 0;border-bottom:1px solid #f4dfd4;white-space:nowrap;font:700 15px Arial,sans-serif;color:#3b0a17;">${escapeHtml(inr(l.total))}</td></tr>`).join("");
  const discount = orderDiscount(o), special = oneLine(o.notes, 400), address = addressLine(o);
  const statusColor = o.payment_provider === "razorpay-cod" ? "#8b0025" : o.payment_provider === "manual" ? "#9a5700" : "#16734a";
  const placedAt = o.created_at ? new Date(o.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "Just now";
  return `<!doctype html><html><body style="margin:0;padding:0;background:#fff4eb;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#fff4eb;padding:28px 12px;"><tr><td align="center">
    <table role="presentation" width="620" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:620px;background:#fff;border:1px solid #f3d9c8;border-radius:16px;overflow:hidden;">
      <tr><td style="height:9px;background:#f77622;font-size:0;line-height:0;">&nbsp;</td></tr>
      <tr><td align="center" style="padding:26px;background:#fffaf6;"><img src="https://norurey.in/logo.png" width="122" alt="Norurey" style="display:block;width:122px;height:auto;border:0;margin:0 auto 14px;"><div style="font:700 11px Arial,sans-serif;letter-spacing:2px;text-transform:uppercase;color:#8b0025;">Homemade in Hyderabad</div><h1 style="margin:10px 0 6px;font:800 28px Arial,sans-serif;line-height:1.2;color:#3b0a17;">A fresh order is in!</h1><p style="margin:0;font:14px Arial,sans-serif;color:#75545a;">Your Norurey kitchen has something delicious to make.</p></td></tr>
      <tr><td style="padding:18px 26px 8px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td><div style="font:700 11px Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#8b6570;">Order number</div><div style="padding-top:5px;font:800 21px Arial,sans-serif;color:#3b0a17;">${escapeHtml(o.order_number)}</div></td><td align="right"><span style="display:inline-block;padding:8px 12px;border-radius:18px;background:#fff0e5;color:${statusColor};font:700 12px Arial,sans-serif;">${escapeHtml(paymentLabel(o))}</span></td></tr></table><p style="margin:8px 0 0;font:12px Arial,sans-serif;color:#8b6570;">${escapeHtml(placedAt)} IST</p></td></tr>
      <tr><td style="padding:12px 26px 4px;"><h2 style="margin:0 0 6px;font:700 16px Arial,sans-serif;color:#8b0025;">In this order</h2><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${rows}</table></td></tr>
      <tr><td style="padding:12px 26px 18px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr><td style="padding:5px 0;font:14px Arial,sans-serif;color:#75545a;">Subtotal</td><td align="right" style="font:14px Arial,sans-serif;color:#75545a;">${escapeHtml(inr(o.subtotal))}</td></tr>
        ${discount ? `<tr><td style="padding:5px 0;font:14px Arial,sans-serif;color:#16734a;">Coupon ${escapeHtml(orderCoupon(o) || "")}</td><td align="right" style="font:14px Arial,sans-serif;color:#16734a;">&#8722;${escapeHtml(inr(discount))}</td></tr>` : ""}
        ${o.shipping ? `<tr><td style="padding:5px 0;font:14px Arial,sans-serif;color:#75545a;">Delivery</td><td align="right" style="font:14px Arial,sans-serif;color:#75545a;">${escapeHtml(inr(o.shipping))}</td></tr>` : ""}
        <tr><td style="padding:12px 0 2px;border-top:1px solid #f4dfd4;font:700 16px Arial,sans-serif;color:#3b0a17;">Order total</td><td align="right" style="padding:12px 0 2px;border-top:1px solid #f4dfd4;font:800 19px Arial,sans-serif;color:#8b0025;">${escapeHtml(inr(o.total))}</td></tr>
      </table></td></tr>
      <tr><td style="padding:0 26px 18px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#fff7f1;border-radius:12px;"><tr><td style="padding:16px;"><div style="font:700 11px Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#8b0025;">Customer &amp; delivery</div><div style="padding-top:8px;font:700 15px Arial,sans-serif;color:#3b0a17;">${escapeHtml(o.customer_name || "Customer")}</div><div style="padding-top:4px;font:14px Arial,sans-serif;color:#57343d;">${escapeHtml(o.phone || "")}${o.email ? ` &bull; ${escapeHtml(o.email)}` : ""}</div><div style="padding-top:7px;font:14px Arial,sans-serif;line-height:1.5;color:#57343d;">${escapeHtml(address || "Address not available")}</div></td></tr></table></td></tr>
      <tr><td style="padding:0 26px 22px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#fff0e5;border-left:4px solid #f77622;border-radius:8px;"><tr><td style="padding:14px 16px;"><div style="font:700 11px Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#8b0025;">Special requirements</div><div style="padding-top:6px;font:14px Arial,sans-serif;line-height:1.5;color:#3b0a17;">${escapeHtml(special || "No special requirements provided.")}</div></td></tr></table></td></tr>
      <tr><td align="center" style="padding:18px 26px;background:#8b0025;"><a href="https://norurey.in/8129632710" style="display:inline-block;padding:12px 20px;border-radius:7px;background:#fff;color:#8b0025;text-decoration:none;font:700 14px Arial,sans-serif;">Open admin portal</a><p style="margin:14px 0 0;font:12px Arial,sans-serif;color:#ffe7d7;">Made by hand in Hyderabad &bull; Norurey</p></td></tr>
    </table></td></tr></table></body></html>`;
}

export function orderText(o) {
  const items = o.items.map((l) => `• ${l.name} ${l.w}${l.vegan ? " (vegan)" : ""} × ${l.qty} = ${inr(l.total)}`).join("\n");
  const coupon = orderCoupon(o) ? `\nCoupon ${orderCoupon(o)}: -${inr(orderDiscount(o))}` : "";
  return `🛒 New order ${o.order_number}\n${items}${coupon}\nTotal: ${inr(o.total)}${PAYMENT[o.payment_provider] ?? " (paid online)"}\n\n` +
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
      body: JSON.stringify({ from: n.emailFrom, to: n.emailTo.split(","), subject: `New order ${o.order_number} · ${inr(o.total)}`, text: orderText(o), html: orderEmailHtml(o) })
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
    try {
      const products = await getProducts().catch(() => []);
      const byId = new Map(products.map((p) => [p.id, p.image]));
      const emailOrder = { ...order, items: (order.items || []).map((item) => ({ ...item, image: byId.get(item.id) || item.image })) };
      await email[2](emailOrder);
      return true;
    }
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
