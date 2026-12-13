/* Sign-in is Supabase Auth phone OTP (done in the browser). The browser sends its access token;
   we check it with Supabase and treat numbers listed in ADMIN_PHONES as admins. */
import { authClient } from "./db.js";
import { config } from "./config.js";

export const last10 = (p) => String(p || "").replace(/\D/g, "").slice(-10);

export async function readUser(req) {
  const token = (req.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token || !authClient) return null;
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) return null;
  return { id: data.user.id, phone: last10(data.user.phone), email: String(data.user.email || "").toLowerCase() };
}

export const isAdmin = (user) => Boolean(
  (user?.email && config.adminEmails.includes(user.email)) || (user?.phone && config.adminPhones.includes(user.phone)));

export async function requireUser(req, res, next) {
  try { req.user = await readUser(req); } catch (e) { return next(e); }
  if (!req.user) return res.status(401).json({ error: "Please sign in again." });
  next();
}

export const requireAdmin = [requireUser, (req, res, next) =>
  (isAdmin(req.user) ? next() : res.status(403).json({ error: "This account isn't an admin." }))];
