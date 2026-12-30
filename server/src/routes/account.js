import { Router } from "express";
import { requireUser, isAdmin } from "../auth.js";
import { registerCustomer, updateCustomer, customerOrders, publicOrder } from "../db.js";
import { limit } from "../limit.js";

// Signed-in user: a customer (Google login) or the shop's admin. Guests can still check out and track orders at /track.
const router = Router();
router.use(requireUser);
const shown = (c) => c && { number: c.customer_no, name: c.name, email: c.email, phone: c.phone || "" };

router.get("/", async (req, res) => {
  // the first login saves the customer; later ones find the same row. A problem here must not lock the admin out.
  const customer = await registerCustomer(req.user).catch((e) => { console.error("[customers]", e.message); return null; });
  res.json({ phone: req.user.phone, email: req.user.email, isAdmin: isAdmin(req.user), customer: shown(customer) });
});

router.put("/", limit(20, 10 * 60e3), async (req, res, next) => {
  try {
    const name = String(req.body?.name ?? "").trim().slice(0, 80);
    const digits = String(req.body?.phone ?? "").replace(/\D/g, ""), phone = digits.slice(-10);
    if (name.length < 2) return res.status(400).json({ error: "Please enter your name." });
    if (!/^(0|91)?[6-9]\d{9}$/.test(digits)) return res.status(400).json({ error: "Please enter a 10-digit Indian mobile number." });
    const customer = await updateCustomer(req.user.id, { name, phone });
    if (!customer) return res.status(404).json({ error: "Please log in with Google first." });
    res.json({ customer: shown(customer) });
  } catch (e) { next(e); }
});

// Only orders placed while logged in. Never matched by phone number: it's typed, so it could be someone else's.
router.get("/orders", async (req, res, next) => {
  try { res.json({ orders: (await customerOrders(req.user.id)).map(publicOrder) }); } catch (e) { next(e); }
});

export default router;
