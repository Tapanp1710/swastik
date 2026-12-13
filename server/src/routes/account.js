import { Router } from "express";
import { requireUser, isAdmin } from "../auth.js";

// Signed-in user (admins only now: customers check out as guests and track orders at /track)
const router = Router();
router.use(requireUser);
router.get("/", (req, res) => res.json({ phone: req.user.phone, email: req.user.email, isAdmin: isAdmin(req.user) }));

export default router;
