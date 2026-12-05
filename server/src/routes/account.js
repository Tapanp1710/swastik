import { Router } from "express";
import { supabase, publicOrder } from "../db.js";
import { requireUser, isAdmin } from "../auth.js";

const router = Router();
router.use(requireUser);

router.get("/", (req, res) => res.json({ phone: req.user.phone, isAdmin: isAdmin(req.user) }));

// orders placed with this number (even before signing in) or while signed in
router.get("/orders", async (req, res, next) => {
  try {
    const { data, error } = await supabase.from("orders").select("*")
      .or(`phone.eq.${req.user.phone},user_id.eq.${req.user.id}`)
      .not("status", "in", "(pending,failed)")
      .order("created_at", { ascending: false }).limit(50);
    if (error) throw new Error(error.message);
    res.json({ orders: data.map(publicOrder) });
  } catch (e) { next(e); }
});

export default router;
