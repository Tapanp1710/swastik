/* Admin portal API. Mounted behind requireAdmin; needs Supabase (sign-in does too). */
import express, { Router } from "express";
import crypto from "node:crypto";
import { supabase, clearProductCache, fromRow, getExtras, saveExtras, getSettings, saveSettings, showDescriptions, SETTING_KEYS, appendWaLog, couponUses, sizeKey } from "../db.js";
import { getCoupons, saveCoupon, readCoupon, couponCode, couponLabel, couponProblem } from "../offers.js";
import { TEMPLATES, SAMPLE_ORDER, whatsappReady, whatsappStatus, connectWhatsApp, sendText, messageCustomer, toWhatsAppNumber } from "../whatsapp.js";
import { config, paymentsLive } from "../config.js";
import { notifyChannels, notifyOrder } from "../notify.js";

const router = Router();
const STATUSES = ["pending", "placed", "paid", "failed", "cancelled", "shipped", "delivered"];
const SOLD = ["placed", "paid", "shipped", "delivered"]; // real orders (counted in sales)
const TO_HANDLE = ["placed", "paid"];                      // new orders waiting to be packed and shipped
const CATEGORIES = ["spicy", "sweet", "podi"];
const PRODUCT_STATUSES = ["available", "coming_soon", "out_of_stock", "hidden"];
// the portal shows one status per product; "hidden" is is_active = false in the database
const adminProduct = (r, extras) => { const p = fromRow(r, extras); return { ...p, status: r.is_active ? p.status : "hidden", sort: r.sort_order }; };
const BUCKET = "product-images";
const clean = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
async function q(query) {
  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return count ?? data;
}
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

/* ---------- Dashboard: order overview (the portal polls this every 30 s) ---------- */
router.get("/summary", wrap(async (_req, res) => {
  const IST = 5.5 * 3600e3, DAY = 864e5;
  const today = new Date(Date.now() + IST); today.setUTCHours(0, 0, 0, 0);
  const todayStart = new Date(today - IST).toISOString();
  const weekStart = new Date(Date.now() - 7 * DAY).toISOString();
  const monthStart = new Date(Date.now() - 30 * DAY).toISOString();
  const count = (build) => q(build(supabase.from("orders").select("id", { count: "exact", head: true })));
  const [recent30, allTime, toHandle, unread, latest] = await Promise.all([
    q(supabase.from("orders").select("total,created_at").in("status", SOLD).gte("created_at", monthStart)),
    count((x) => x.in("status", SOLD)),
    count((x) => x.in("status", TO_HANDLE)),
    q(supabase.from("contact_messages").select("id", { count: "exact", head: true }).eq("handled", false)),
    q(supabase.from("orders").select("id,order_number,customer_name,total,status,created_at,city,pincode")
      .in("status", [...SOLD, "cancelled"]).order("created_at", { ascending: false }).limit(8))
  ]);
  const since = (iso) => recent30.filter((o) => o.created_at >= iso);
  const sum = (rows) => rows.reduce((t, o) => t + o.total, 0);
  const stat = (rows) => ({ orders: rows.length, revenue: sum(rows) });
  const alerts = await notifyChannels();
  res.json({
    today: stat(since(todayStart)), week: stat(since(weekStart)), last30: stat(recent30), allTime,
    toHandle, unreadMessages: unread, latest,
    setup: {
      database: true,
      payments: paymentsLive ? "razorpay" : "manual",
      webhook: Boolean(config.razorpay.webhookSecret),
      alerts,
      admins: config.adminPhones.length
    }
  });
}));

/* ---------- Reports: sales and order history for the charts in Admin → Reports ----------
   ?days=7|30|90|365, or 0 for all time. Real orders only (placed, paid, shipped, delivered); cancelled orders are
   counted separately. Days and weeks follow Indian time. Each total is compared with the period just before. */
const IST = 5.5 * 3600e3, DAY = 864e5;
const istDay = (iso) => new Date(new Date(iso).getTime() + IST).toISOString().slice(0, 10);   // "2026-12-15"
function bucketKey(day, bucket) {
  if (bucket === "day") return day;
  if (bucket === "month") return day.slice(0, 7) + "-01";
  const d = new Date(day + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));   // Monday of that week
  return d.toISOString().slice(0, 10);
}
function bucketsBetween(fromDay, toDay, bucket) {
  const keys = [], d = new Date(bucketKey(fromDay, bucket) + "T00:00:00Z"), end = new Date(toDay + "T00:00:00Z");
  while (d <= end) {
    keys.push(d.toISOString().slice(0, 10));
    if (bucket === "day") d.setUTCDate(d.getUTCDate() + 1);
    else if (bucket === "week") d.setUTCDate(d.getUTCDate() + 7);
    else d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return keys;
}
export function buildReport(rows, days, now = Date.now()) {
  const sold = rows.filter((o) => SOLD.includes(o.status));
  const toDay = istDay(new Date(now).toISOString());
  const firstDay = rows.length ? rows.map((o) => istDay(o.created_at)).sort()[0] : toDay;
  const fromDay = days ? istDay(new Date(now - (days - 1) * DAY).toISOString()) : firstDay;
  const prevFrom = days ? istDay(new Date(now - (2 * days - 1) * DAY).toISOString()) : null;
  const span = days || Math.round((new Date(toDay) - new Date(fromDay)) / DAY) + 1;
  const bucket = span <= 31 ? "day" : span <= 120 ? "week" : "month";
  const inRange = (o) => istDay(o.created_at) >= fromDay;
  const cur = sold.filter(inRange), prev = days ? sold.filter((o) => { const d = istDay(o.created_at); return d >= prevFrom && d < fromDay; }) : null;
  const totals = (list) => {
    const revenue = list.reduce((t, o) => t + o.total, 0), items = list.reduce((t, o) => t + (o.items || []).reduce((u, l) => u + l.qty, 0), 0);
    return { revenue, orders: list.length, aov: list.length ? Math.round(revenue / list.length) : 0, items };
  };
  const series = new Map(bucketsBetween(fromDay, toDay, bucket).map((k) => [k, { key: k, revenue: 0, orders: 0 }]));
  const add = (map, key, fields) => { const r = map.get(key) || map.set(key, { key, revenue: 0, orders: 0, qty: 0 }).get(key); for (const f in fields) r[f] += fields[f]; };
  const products = new Map(), packs = new Map(), cities = new Map();
  let veganQty = 0, allQty = 0;
  for (const o of cur) {
    const b = series.get(bucketKey(istDay(o.created_at), bucket)); if (b) { b.revenue += o.total; b.orders += 1; }
    add(cities, (o.city || "").trim() || "Not given", { revenue: o.total, orders: 1 });
    for (const l of o.items || []) {
      add(products, l.name, { revenue: l.total, qty: l.qty });
      add(packs, l.w, { revenue: l.total, qty: l.qty });
      allQty += l.qty; if (l.vegan) veganQty += l.qty;
    }
  }
  const ranked = (map, by) => [...map.values()].sort((a, b) => b[by] - a[by]);
  const statuses = {};
  for (const o of rows) if (inRange(o)) statuses[o.status] = (statuses[o.status] || 0) + 1;
  return {
    range: { days, from: fromDay, to: toDay, bucket },
    totals: totals(cur), previous: prev && totals(prev),
    series: [...series.values()],
    products: ranked(products, "revenue"), packs: ranked(packs, "qty"), cities: ranked(cities, "revenue"),
    statuses, vegan: { qty: veganQty, of: allQty }
  };
}
router.get("/reports", wrap(async (req, res) => {
  const days = [0, 7, 30, 90, 365].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  const since = days ? new Date(Date.now() - (2 * days) * DAY).toISOString() : null;    // two periods: this one and the one before
  const rows = [];
  for (let from = 0; ; from += 1000) {
    let query = supabase.from("orders").select("created_at,status,total,items,city").in("status", [...SOLD, "cancelled"])
      .order("created_at", { ascending: true }).range(from, from + 999);
    if (since) query = query.gte("created_at", since);
    const page = await q(query);
    rows.push(...page);
    if (page.length < 1000) break;
  }
  res.json(buildReport(rows, days));
}));

/* ---------- Settings: WhatsApp alerts + contact details shown on the site ---------- */
const maskKey = (k) => (k ? "•••• " + k.slice(-3) : "");
// only these rows: the table also holds the WhatsApp keys, which never leave the server
const formSettings = (s) => ({
  ...Object.fromEntries(SETTING_KEYS.map((k) => [k, s[k] || ""])),
  callmebot_key: maskKey(s.callmebot_key),
  order_email_subject: s.order_email_subject || "A new order is in the pantry!",
  order_email_intro: s.order_email_intro || "Fresh order received. Here are the details to prepare and deliver it.",
  order_email_footer: s.order_email_footer || "Made with love in Hyderabad · Norurey",
  whatsapp_floating_message: s.whatsapp_floating_message || "Hi Norurey! I have a question about your snacks.",
  whatsapp_contact_message: s.whatsapp_contact_message || s.whatsapp_default_message || "Hi Norurey! I'd like to know more.",
  whatsapp_order_message: s.whatsapp_order_message || "Hi Norurey, I'd like to order: {{items}}"
});
router.get("/settings", wrap(async (_req, res) => {
  res.json({ settings: formSettings(await getSettings()), defaultOwner: config.notify.whatsappTo, whatsapp: { ready: await whatsappReady() } });
}));

/* ---------- WhatsApp Business: connect, status, test ---------- */
router.get("/whatsapp", wrap(async (_req, res) => res.json(await whatsappStatus())));
router.post("/whatsapp/connect", wrap(async (req, res) => {
  const steps = await connectWhatsApp(req.body || {});
  res.json({ steps, whatsapp: await whatsappStatus() });
}));
// Sends one customer template to a number of the admin's choosing, with sample order details.
router.post("/whatsapp-test", wrap(async (req, res) => {
  const to = toWhatsAppNumber(req.body?.to), event = TEMPLATES[req.body?.event] ? req.body.event : "confirmed";
  if (!to) return bad(res, "Enter a 10-digit Indian mobile number.");
  res.json(await messageCustomer({ ...SAMPLE_ORDER, phone: to }, event));
}));

router.put("/settings", wrap(async (req, res) => {
  const b = req.body || {}, patch = {};
  for (const k of SETTING_KEYS) if (typeof b[k] === "string") patch[k] = clean(b[k], ["order_email_subject", "order_email_intro", "order_email_footer", "whatsapp_default_message", "whatsapp_floating_message", "whatsapp_contact_message", "whatsapp_order_message"].includes(k) ? 500 : k === "contact_address" ? 200 : 120);
  if (patch.callmebot_key?.startsWith("••••")) delete patch.callmebot_key; // unchanged (masked) value sent back
  if (patch.owner_whatsapp && !/^(91)?[6-9]\d{9}$/.test(patch.owner_whatsapp.replace(/\D/g, ""))) return bad(res, "Owner WhatsApp: a 10-digit Indian mobile number.");
  if (patch.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.contact_email)) return bad(res, "Enter a valid contact email.");
  if (patch.contact_instagram && !/^https:\/\//.test(patch.contact_instagram)) return bad(res, "Instagram: paste the full https:// link.");
  for (const [k, max, label] of [["shipping_fee", 2000, "Delivery charge"], ["free_shipping_above", 100000, "Free delivery from"]]) {
    if (patch[k] === undefined) continue;
    patch[k] = patch[k].replace(/[₹,\s]/g, "");
    if (patch[k] && !(/^\d+$/.test(patch[k]) && Number(patch[k]) <= max)) return bad(res, `${label}: a whole number of rupees, up to ₹${max.toLocaleString("en-IN")}.`);
  }
  const s = await saveSettings(patch);
  res.json({ settings: formSettings(s) });
}));

/* ---------- Offers: how much less the vegan version costs, per weight ---------- */
// Every pack size used by any product, lightest first. `off` is null while the owner hasn't been asked about it yet.
export function veganSizes(rows, veganOff) {
  const sizes = new Map();
  for (const r of rows) for (const v of r.variants) {
    const key = sizeKey(v.w);
    const s = sizes.get(key) || sizes.set(key, { key, size: v.w, products: 0, vegan: 0, cheapest: v.p, off: veganOff[key] ?? null }).get(key);
    s.products += 1; s.cheapest = Math.min(s.cheapest, v.p);
    if (r.vegan_option) s.vegan += 1;
  }
  const grams = (k) => (/^\d+g$/.test(k) ? parseInt(k, 10) : 1e9);
  return [...sizes.values()].sort((a, b) => grams(a.key) - grams(b.key) || a.key.localeCompare(b.key));
}
const currentVeganSizes = async () => {
  const [rows, { veganOff }] = await Promise.all([q(supabase.from("products").select("vegan_option,variants")), getExtras()]);
  return veganSizes(rows, veganOff);
};
router.get("/vegan-prices", wrap(async (_req, res) => res.json({ sizes: await currentVeganSizes() })));
router.put("/vegan-prices", wrap(async (req, res) => {
  const patch = {};
  for (const s of await currentVeganSizes()) {
    const v = String(req.body?.off?.[s.key] ?? "").trim();
    if (!v) continue;   // left empty: stays as it was
    if (!/^\d+$/.test(v)) return bad(res, `${s.size}: a whole number of rupees.`);
    if (Number(v) >= s.cheapest) return bad(res, `${s.size}: must be less than ₹${s.cheapest}, the price of your cheapest ${s.size} pack.`);
    patch["veganoff:" + s.key] = v;
  }
  if (Object.keys(patch).length) await saveSettings(patch);
  clearProductCache();   // these prices are part of the product list
  res.json({ sizes: await currentVeganSizes() });
}));

/* ---------- Offers: coupon codes ---------- */
const couponRows = async () => Promise.all((await getCoupons()).sort((a, b) => a.code.localeCompare(b.code)).map(async (c) => {
  const used = await couponUses(c.code), problem = c.active ? couponProblem(c, Infinity, used) : "";
  return { ...c, used, label: couponLabel(c), state: !c.active ? "Off" : /expired/.test(problem) ? "Expired" : problem ? "Used up" : "On" };
}));
router.get("/coupons", wrap(async (_req, res) => res.json({ coupons: await couponRows() })));
// `isNew` guards against replacing an existing coupon by typing its code again
router.put("/coupons/:code", wrap(async (req, res) => {
  const { coupon, error } = readCoupon({ ...req.body, code: req.params.code });
  if (error) return bad(res, error);
  const exists = (await getCoupons()).some((c) => c.code === coupon.code);
  if (req.body?.isNew && exists) return bad(res, `${coupon.code} already exists. Edit it in the list, or pick another code.`, 409);
  await saveCoupon(coupon.code, coupon);
  res.json({ coupons: await couponRows() });
}));
router.delete("/coupons/:code", wrap(async (req, res) => {
  await saveCoupon(couponCode(req.params.code), null);
  res.json({ coupons: await couponRows() });
}));

router.post("/test-alert", wrap(async (_req, res) => {
  const via = await notifyOrder({
    order_number: "TEST-ALERT", total: 420, payment_provider: "demo", customer_name: "Test customer", phone: "9999999999",
    address: "This is a test alert from the admin portal", city: "Hyderabad", pincode: "500001", notes: null,
    items: [{ name: "Murukulu", w: "250g", vegan: false, qty: 2, total: 360 }]
  });
  res.json({ via });
}));

/* ---------- Orders ---------- */
router.get("/orders", wrap(async (req, res) => {
  const status = clean(req.query.status, 40);
  const search = clean(req.query.q, 60).replace(/[^\w\s-]/g, "");
  let query = supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(200);
  if (status === "unpaid") query = query.in("status", ["pending", "failed"]);
  else if (status === "new") query = query.in("status", TO_HANDLE);
  else if (STATUSES.includes(status)) query = query.eq("status", status);
  if (search) query = query.or(`order_number.ilike.%${search}%,phone.ilike.%${search}%,customer_name.ilike.%${search}%`);
  const orders = await q(query), settings = await getSettings();
  res.json({ orders: orders.map((o) => ({ ...o, pack_coupon: settings[`order_reward:${o.id}`] || null })) });
}));

router.patch("/orders/:id", wrap(async (req, res) => {
  const b = req.body || {}, patch = {};
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) return bad(res, "Unknown status.");
    patch.status = b.status;
  }
  if (b.tracking !== undefined) patch.tracking = clean(b.tracking, 200) || null;
  if (b.admin_note !== undefined) patch.admin_note = clean(b.admin_note, 1000) || null;
  const id = clean(req.params.id, 64);
  const before = await q(supabase.from("orders").select("status").eq("id", id).single());
  let order = await q(supabase.from("orders").update(patch).eq("id", id).select().single());
  // status changed to shipped / delivered / cancelled: WhatsApp the customer (unless the admin unticked it)
  if (patch.status && patch.status !== before.status && ["shipped", "delivered", "cancelled"].includes(patch.status) && b.notify !== false) {
    order = (await appendWaLog(id, await messageCustomer(order, patch.status))) || order;
  }
  res.json({ order });
}));

/* ---------- Products ---------- */
router.get("/products", wrap(async (_req, res) => {
  const [rows, extras, descriptions] = await Promise.all([q(supabase.from("products").select("*").order("sort_order")), getExtras(), showDescriptions({ fresh: true })]);
  // weights with a vegan version but no reduction chosen yet: the portal asks for them
  const veganUnset = veganSizes(rows, extras.veganOff).filter((s) => s.vegan && s.off === null).map((s) => s.size);
  res.json({ products: rows.map((r) => adminProduct(r, extras)), veganUnset, showDescriptions: descriptions });
}));

// Descriptions on the shop's product cards: on or off for every product at once (the texts themselves are kept)
router.put("/product-descriptions", wrap(async (req, res) => {
  if (typeof req.body?.show !== "boolean") return bad(res, "Choose on or off.");
  await saveSettings({ product_descriptions: req.body.show ? "on" : "off" });
  res.json({ showDescriptions: req.body.show });
}));

// New order after dragging in the product list: every product's id, first to last
router.post("/products/order", wrap(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const rows = await q(supabase.from("products").select("id,sort_order"));
  if (ids.length !== rows.length || !rows.every((r) => ids.includes(r.id))) return bad(res, "The product list has changed. Reload the page and try again.", 409);
  const place = (r) => ids.indexOf(r.id) + 1;
  await Promise.all(rows.filter((r) => r.sort_order !== place(r))
    .map((r) => q(supabase.from("products").update({ sort_order: place(r) }).eq("id", r.id))));
  clearProductCache();
  res.json({ ok: true });
}));

// Status only, changed straight from the product list
router.patch("/products/:id", wrap(async (req, res) => {
  const status = req.body?.status, id = clean(req.params.id, 40);
  if (!PRODUCT_STATUSES.includes(status)) return bad(res, "Pick a status.");
  if (!await q(supabase.from("products").select("id").eq("id", id).maybeSingle())) return bad(res, "Product not found.", 404);
  if (status !== "hidden") await saveExtras(id, { stock: status });   // before it becomes visible, so it's never briefly on sale
  const saved = await q(supabase.from("products").update({ is_active: status !== "hidden", updated_at: new Date().toISOString() }).eq("id", id).select().single());
  clearProductCache();
  res.json({ product: adminProduct(saved, await getExtras()) });
}));

router.put("/products/:id", wrap(async (req, res) => {
  const b = req.body || {};
  const id = clean(req.params.id, 40);
  if (!/^[a-z0-9-]{2,40}$/.test(id)) return bad(res, "ID: 2-40 lowercase letters, numbers or dashes.");
  const name = clean(b.name, 80);
  if (name.length < 2) return bad(res, "Add the product name in English.");
  if (clean(b.te, 80).length < 1) return bad(res, "Add the product name in Telugu.");
  if (!CATEGORIES.includes(b.cat)) return bad(res, "Pick a category.");
  if (clean(b.desc, 300).length < 10) return bad(res, "Add a short description (at least 10 characters).");
  if (clean(b.about, 1000).length < 20) return bad(res, "Add the full description for the quick view (at least 20 characters).");
  if (!PRODUCT_STATUSES.includes(b.status)) return bad(res, "Pick a status (reload the page if you don't see one).");
  const raw = Array.isArray(b.variants) ? b.variants : [];
  const variants = raw.map((v) => ({ w: clean(v?.w, 12), p: Math.round(Number(v?.p)) }));
  if (!variants.length) return bad(res, "Add at least one pack size with a price.");
  if (variants.some((v) => !v.w || !Number.isFinite(v.p) || v.p < 1 || v.p > 100000)) return bad(res, "Every pack size needs a size (like 250g) and a price in rupees.");
  if (new Set(variants.map((v) => v.w.toLowerCase())).size !== variants.length) return bad(res, "Each pack size can only be listed once.");
  if (!clean(b.image, 500)) return bad(res, "Add at least one photo.");
  const row = {
    id, name, name_te: clean(b.te, 80) || null, category: b.cat,
    description: clean(b.desc, 300) || null, about: clean(b.about, 1000) || null, badge: clean(b.badge, 30) || null,
    image_url: clean(b.image, 500) || null,
    gallery: (Array.isArray(b.gallery) ? b.gallery : []).map((u) => clean(u, 500)).filter(Boolean).slice(0, 6),
    variants, vegan_option: b.vegan === true && b.veganTag !== true, is_active: b.status !== "hidden",
    sort_order: Number.isInteger(b.sort) ? b.sort : 100, updated_at: new Date().toISOString()
  };
  const before = await q(supabase.from("products").select("image_url,gallery").eq("id", id).maybeSingle());
  await saveExtras(id, { vegan: b.veganTag === true ? "yes" : "", ...(b.status !== "hidden" && { stock: b.status }) });
  const saved = await q(supabase.from("products").upsert(row).select().single());
  clearProductCache();
  await removePhotos(photosOf(before).filter((u) => !photosOf(saved).includes(u))); // free storage from removed photos
  res.json({ product: adminProduct(saved, await getExtras()) });
}));

router.delete("/products/:id", wrap(async (req, res) => {
  const gone = await q(supabase.from("products").delete().eq("id", clean(req.params.id, 40)).select("image_url,gallery").maybeSingle());
  if (!gone) return bad(res, "Product not found.", 404);
  clearProductCache();
  await removePhotos(photosOf(gone)); // past orders keep their own copy of names and prices
  res.json({ ok: true });
}));

// Photos in our bucket (not the built-in ones); deleting them keeps Storage well inside the free plan
const PREFIX = `/storage/v1/object/public/${BUCKET}/`;
const photosOf = (r) => (r ? [r.image_url, ...(r.gallery || [])].filter((u) => typeof u === "string" && u.includes(PREFIX)) : []);
async function removePhotos(urls) {
  const paths = urls.map((u) => decodeURIComponent(u.split(PREFIX)[1]));
  if (!paths.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) console.error("[storage] remove", error.message);
}

// Photo upload: the portal shrinks the photo and sends it here; we store it as WebP (max 1400 px, ~50-150 KB)
// with a year-long cache, so Storage and bandwidth stay well inside the free plan.
router.post("/products/photo", express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "4mb" }), wrap(async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) return bad(res, "Send a JPG, PNG or WebP photo under 4 MB.");
  let webp;
  try {
    const { default: sharp } = await import("sharp"); // loaded only for uploads: keeps every other request's cold start fast
    webp = await sharp(req.body, { limitInputPixels: 40e6 }).rotate()
      .resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  } catch { return bad(res, "That file isn't a photo we can read."); }
  const path = `uploads/${Date.now()}-${crypto.randomBytes(4).toString("hex")}.webp`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, webp, { contentType: "image/webp", cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  res.status(201).json({ url: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl, bytes: webp.length });
}));

/* ---------- Customers: everyone who has logged in, newest first, with what they've ordered while logged in ---------- */
async function allRows(build) {   // Supabase returns at most 1,000 rows at a time
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const page = await q(build().range(from, from + 999));
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}
router.get("/customers", wrap(async (_req, res) => {
  const [customers, orders] = await Promise.all([
    allRows(() => supabase.from("customers").select("*").order("customer_no", { ascending: false })),
    allRows(() => supabase.from("orders").select("user_id,total").in("status", SOLD).not("user_id", "is", null).order("id"))
  ]);
  const spent = new Map();
  for (const o of orders) { const s = spent.get(o.user_id) || { orders: 0, total: 0 }; s.orders += 1; s.total += o.total; spent.set(o.user_id, s); }
  res.json({ customers: customers.map(({ user_id, ...c }) => ({ ...c, ...(spent.get(user_id) || { orders: 0, total: 0 }) })) });
}));

/* ---------- Contact messages ---------- */
router.get("/messages", wrap(async (_req, res) => {
  res.json({ messages: await q(supabase.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(200)), canReply: await whatsappReady() });
}));

// Reply to a customer who wrote on WhatsApp. WhatsApp delivers free text only within 24 hours of their message.
router.post("/messages/:id/reply", wrap(async (req, res) => {
  const text = clean(req.body?.text, 2000), id = Number(req.params.id);
  if (!text) return bad(res, "Type a reply.");
  const m = await q(supabase.from("contact_messages").select("*").eq("id", id).maybeSingle());
  if (!m || !m.message.startsWith("WhatsApp: ")) return bad(res, "This message didn't come through WhatsApp.", 404);
  if (Date.now() - new Date(m.created_at) > DAY) return bad(res, "WhatsApp only allows replies within 24 hours of the customer's message.");
  try { await sendText(m.phone.replace(/\D/g, ""), text); } catch (e) { return bad(res, "WhatsApp didn't send it: " + e.message, 502); }
  // the reply is kept as its own entry, so the list reads as a conversation
  await q(supabase.from("contact_messages").insert({ name: `You, to ${m.name}`.slice(0, 80), phone: m.phone, email: null, message: text, handled: true }));
  await q(supabase.from("contact_messages").update({ handled: true }).eq("id", id));
  res.json({ ok: true });
}));

router.patch("/messages/:id", wrap(async (req, res) => {
  const message = await q(supabase.from("contact_messages").update({ handled: req.body?.handled === true })
    .eq("id", Number(req.params.id)).select().single());
  res.json({ message });
}));

export default router;
