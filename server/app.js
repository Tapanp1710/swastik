import express from "express";
import cors from "cors";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { config, paymentsLive } from "./src/config.js";
import { supabase } from "./src/db.js";
import shop from "./src/routes/shop.js";
import account from "./src/routes/account.js";
import admin from "./src/routes/admin.js";
import { requireAdmin } from "./src/auth.js";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "64kb", verify: (req, _res, buf) => { req.rawBody = buf; } })); // raw body: Razorpay webhook signature
app.use("/api", cors({ origin: config.corsOrigins }));

app.get("/api/health", (_req, res) => res.json({ ok: true, db: supabase ? "supabase" : "memory", payments: paymentsLive ? "razorpay" : "demo" }));
app.use("/api", shop);
app.use("/api/me", account);
app.use("/api/admin", requireAdmin, admin);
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
