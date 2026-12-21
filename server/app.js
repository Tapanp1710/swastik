import express from "express";
import cors from "cors";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { config, paymentsLive } from "./src/config.js";
import { supabase, getProducts } from "./src/db.js";
import shop from "./src/routes/shop.js";
import account from "./src/routes/account.js";
import admin from "./src/routes/admin.js";
import { requireAdmin } from "./src/auth.js";

const app = express();
app.disable("x-powered-by");
const jsonBody = express.json({ limit: "64kb", verify: (req, _res, buf) => { req.rawBody = buf; } }); // raw body: Razorpay webhook signature
// Razorpay Magic Checkout calls (/api/magic/…) read their own body, so a body in any format gets an answer, never an error
app.use((req, res, next) => (req.path.startsWith("/api/magic/") ? next() : jsonBody(req, res, next)));
app.use("/api", cors({ origin: config.corsOrigins }));

// Sitemap for search engines: home, about, policies and every product (including ones added in the admin portal)
const SITE = "https://norurey.in";
app.get(["/sitemap.xml", "/api/sitemap"], async (_req, res, next) => {
  try {
    const products = await getProducts();
    const day = new Date().toISOString().slice(0, 10);
    const url = (path, priority, freq = "weekly") =>
      `<url><loc>${SITE}${path}</loc><lastmod>${day}</lastmod><changefreq>${freq}</changefreq><priority>${priority}</priority></url>`;
    const urls = [url("/", "1.0", "daily"), url("/about", "0.7", "monthly"),
      ...products.map((p) => url("/products/" + encodeURIComponent(p.id), "0.9")),
      ...["terms", "privacy", "refunds", "shipping"].map((p) => url("/" + p, "0.3", "yearly"))];
    res.type("application/xml").set("Cache-Control", "public, max-age=3600")
      .send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`);
  } catch (e) { next(e); }
});

app.get("/api/health", (_req, res) => res.json({ ok: true, db: supabase ? "supabase" : "memory", payments: paymentsLive ? "razorpay" : "manual" }));
app.use("/api", shop);
app.use("/api/me", account);
app.use("/api/admin", requireAdmin, (_req, res, next) => (supabase ? next()
  : res.status(503).json({ error: "Almost ready: add SUPABASE_SERVICE_ROLE_KEY in Vercel (Settings → Environment Variables) and redeploy to switch on the admin portal." })), admin);
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

// Serve the built React app in production (npm run build → client/dist)
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../client/dist");
if (existsSync(dist)) {
  app.use(express.static(dist, { maxAge: "7d", index: false }));
  app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error("[api]", err);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

export default app;
