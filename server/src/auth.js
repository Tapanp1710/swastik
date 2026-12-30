/* Sign-in is Supabase Auth, done in the browser: Google for customers, email + password for the admin. The browser
   sends its access token; we check it with Supabase. Only addresses in ADMIN_EMAILS (or ADMIN_PHONES) are admins. */
import { authClient } from "./db.js";
import { config } from "./config.js";

export const last10 = (p) => String(p || "").replace(/\D/g, "").slice(-10);

// Verified tokens are remembered for a minute so admin clicks don't each wait on a round trip to Supabase Auth.
// ponytail: per serverless instance; a signed-out token keeps working here for at most 60 s
const seen = new Map();
const TTL = 60_000;

export async function readUser(req) {
  const token = (req.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token || !authClient) return null;
  const hit = seen.get(token);
  if (hit && hit.until > Date.now()) return hit.user;
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) return null;
  const u = data.user, meta = u.user_metadata || {};
  const user = {
    id: u.id, phone: last10(u.phone),
    // an address nobody has confirmed proves nothing, so it never counts (sign-ups are open to customers)
    email: u.email_confirmed_at || u.confirmed_at ? String(u.email || "").toLowerCase() : "",
    name: String(meta.full_name || meta.name || "").trim().slice(0, 80),
    google: (u.app_metadata?.providers || []).includes("google")
  };
  if (seen.size > 500) seen.clear();
  seen.set(token, { user, until: Date.now() + TTL });
  return user;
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
