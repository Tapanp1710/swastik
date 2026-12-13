/* Small per-IP rate limit for public endpoints (contact form, orders, payment checks).
   ponytail: per serverless instance, so it's a speed bump against scripts, not a hard global cap. */
const hits = new Map();

export const limit = (max, windowMs) => (req, res, next) => {
  const ip = String(req.get("x-forwarded-for") || req.ip || "").split(",")[0].trim();
  const key = req.method + req.path + "|" + ip;
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= max) return res.status(429).json({ error: "Too many attempts. Please wait a few minutes and try again." });
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) hits.clear(); // memory guard
  next();
};
