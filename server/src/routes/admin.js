/* Admin portal API. Mounted behind requireAdmin; needs Supabase (sign-in does too). */
import { Router } from "express";
import crypto from "node:crypto";
import { supabase, clearProductCache, fromRow } from "../db.js";
import { config, paymentsLive } from "../config.js";
import { notifyChannels, notifyOrder } from "../notify.js";

const router = Router();
const STATUSES = ["pending", "paid", "failed", "cancelled", "shipped", "delivered"];
const CATEGORIES = ["spicy", "sweet", "podi"];
const BUCKET = "product-images";
const clean = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
async function q(query) {
  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return count ?? data;
}
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

/* ---------- Dashboard ---------- */
router.get("/summary", wrap(async (_req, res) => {
  const IST = 5.5 * 3600e3;
  const today = new Date(Date.now() + IST); today.setUTCHours(0, 0, 0, 0);
  const todayStart = new Date(today - IST).toISOString();
  const monthStart = new Date(Date.now() - 30 * 864e5).toISOString();
  const [recent, toShip, unread] = await Promise.all([
    q(supabase.from("orders").select("total,created_at").in("status", ["paid", "shipped", "delivered"]).gte("created_at", monthStart)),
    q(supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "paid")),
    q(supabase.from("contact_messages").select("id", { count: "exact", head: true }).eq("handled", false))
  ]);
  const todays = recent.filter((o) => o.created_at >= todayStart);
  const sum = (rows) => rows.reduce((s, o) => s + o.total, 0);
  res.json({
    today: { orders: todays.length, revenue: sum(todays) },
    last30: { orders: recent.length, revenue: sum(recent) },
    toShip, unreadMessages: unread,
    setup: {
      database: true,
      payments: paymentsLive ? "razorpay" : "demo",
      webhook: Boolean(config.razorpay.webhookSecret),
      alerts: notifyChannels(),
      admins: config.adminPhones.length
    }
  });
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
  else if (STATUSES.includes(status)) query = query.eq("status", status);
  if (search) query = query.or(`order_number.ilike.%${search}%,phone.ilike.%${search}%,customer_name.ilike.%${search}%`);
  res.json({ orders: await q(query) });
}));

router.patch("/orders/:id", wrap(async (req, res) => {
  const b = req.body || {}, patch = {};
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) return bad(res, "Unknown status.");
    patch.status = b.status;
  }
  if (b.tracking !== undefined) patch.tracking = clean(b.tracking, 200) || null;
  if (b.admin_note !== undefined) patch.admin_note = clean(b.admin_note, 1000) || null;
  const order = await q(supabase.from("orders").update(patch).eq("id", clean(req.params.id, 64)).select().single());
  res.json({ order });
}));

/* ---------- Products ---------- */
router.get("/products", wrap(async (_req, res) => {
  const rows = await q(supabase.from("products").select("*").order("sort_order"));
  res.json({ products: rows.map((r) => ({ ...fromRow(r), active: r.is_active, sort: r.sort_order })) });
}));

router.put("/products/:id", wrap(async (req, res) => {
  const b = req.body || {};
  const id = clean(req.params.id, 40);
  if (!/^[a-z0-9-]{2,40}$/.test(id)) return bad(res, "ID: 2-40 lowercase letters, numbers or dashes.");
  const name = clean(b.name, 80);
  if (name.length < 2) return bad(res, "Add a product name.");
  if (!CATEGORIES.includes(b.cat)) return bad(res, "Pick a category.");
  const variants = (Array.isArray(b.variants) ? b.variants : [])
    .map((v) => ({ w: clean(v?.w, 12), p: Math.round(Number(v?.p)) }))
    .filter((v) => v.w && Number.isFinite(v.p) && v.p > 0);
  if (!variants.length) return bad(res, "Add at least one pack size with a price.");
  const row = {
    id, name, name_te: clean(b.te, 80) || null, category: b.cat,
    description: clean(b.desc, 300) || null, about: clean(b.about, 1000) || null, badge: clean(b.badge, 30) || null,
    image_url: clean(b.image, 500) || null,
    gallery: (Array.isArray(b.gallery) ? b.gallery : []).map((u) => clean(u, 500)).filter(Boolean).slice(0, 6),
    variants, vegan_option: b.vegan === true, is_active: b.active !== false,
    sort_order: Number.isInteger(b.sort) ? b.sort : 100, updated_at: new Date().toISOString()
  };
  const saved = await q(supabase.from("products").upsert(row).select().single());
  clearProductCache();
  res.json({ product: { ...fromRow(saved), active: saved.is_active, sort: saved.sort_order } });
}));

// Photo upload: the browser uploads straight to Supabase Storage with this one-time URL (bucket limits size and type).
router.post("/products/upload", wrap(async (req, res) => {
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[req.body?.type];
  if (!ext) return bad(res, "Use a JPG, PNG or WebP photo.");
  const path = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
  const signed = await q(supabase.storage.from(BUCKET).createSignedUploadUrl(path));
  res.json({ bucket: BUCKET, path, token: signed.token, publicUrl: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl });
}));

/* ---------- Contact messages ---------- */
router.get("/messages", wrap(async (_req, res) => {
  res.json({ messages: await q(supabase.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(200)) });
}));

router.patch("/messages/:id", wrap(async (req, res) => {
  const message = await q(supabase.from("contact_messages").update({ handled: req.body?.handled === true })
    .eq("id", Number(req.params.id)).select().single());
  res.json({ message });
}));

export default router;
