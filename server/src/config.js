import "dotenv/config";

const env = process.env;
const digits = (v) => String(v || "").replace(/\D/g, "");
const list = (v) => String(v || "").split(",").map((s) => s.trim()).filter(Boolean);

export const config = {
  port: Number(env.PORT) || 4000,
  corsOrigins: list(env.CORS_ORIGINS || "http://localhost:5173,https://norurey.in,https://www.norurey.in"),
  // on a host (Vercel/Render) orders must go to the database: never keep them in memory there
  hosted: Boolean(env.VERCEL || env.RENDER || env.NODE_ENV === "production"),
  supabase: {
    url: env.SUPABASE_URL || "",
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY || "",
    anonKey: env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || ""
  },
  // Admins sign in with mobile OTP; only these numbers (10 digits, or with 91) get the admin portal.
  adminPhones: list(env.ADMIN_PHONES).map((p) => digits(p).slice(-10)),
  // Admins sign in with an emailed link; only these addresses get the admin portal.
  adminEmails: list(env.ADMIN_EMAILS).map((e) => e.toLowerCase()),
  razorpay: {
    // trimmed: a space or line break pasted along with a key makes Razorpay reject it
    keyId: (env.RAZORPAY_KEY_ID || "").trim(),
    keySecret: (env.RAZORPAY_KEY_SECRET || "").trim(),
    webhookSecret: (env.RAZORPAY_WEBHOOK_SECRET || "").trim()
  },
  whatsapp: {
    token: (env.WHATSAPP_TOKEN || "").trim(),
    phoneId: (env.WHATSAPP_PHONE_NUMBER_ID || "").trim(),
    template: env.WHATSAPP_TEMPLATE || "norurey_new_order",   // the shop owner's new-order alert
    lang: env.WHATSAPP_TEMPLATE_LANG || "en",
    verifyToken: (env.WHATSAPP_VERIFY_TOKEN || "").trim(),   // webhook: the word you also type in Meta
    appSecret: (env.WHATSAPP_APP_SECRET || "").trim(),       // webhook: signs what Meta sends
    callmebotKey: env.CALLMEBOT_API_KEY || ""
  },
  notify: {
    // country code + number, e.g. 919876543210 (defaults to the first admin number; can be changed in Admin → Settings)
    whatsappTo: digits(env.OWNER_WHATSAPP) || (list(env.ADMIN_PHONES)[0] ? "91" + digits(list(env.ADMIN_PHONES)[0]).slice(-10) : ""),
    emailTo: env.OWNER_EMAIL || "",
    resendKey: env.RESEND_API_KEY || "",
    emailFrom: env.EMAIL_FROM || "Norurey Orders <onboarding@resend.dev>"
  },
  shipping: {
    freeAbove: Number(env.FREE_SHIPPING_ABOVE) || 1000,
    fee: Number(env.SHIPPING_FEE) || 50
  },
  // ₹ added when the shopper picks cash on delivery in Razorpay Magic Checkout
  codFee: Number.isFinite(Number(env.COD_FEE)) && env.COD_FEE !== undefined && env.COD_FEE !== "" ? Number(env.COD_FEE) : 50
};

export const paymentsLive = Boolean(config.razorpay.keyId && config.razorpay.keySecret);
// Checkout is Razorpay Magic Checkout (Razorpay collects phone with OTP, address and payment).
// COD is on by default for live payments; set MAGIC_COD=false to disable it.
// COD must also be enabled in Razorpay → Magic Checkout.
export const magicCod = paymentsLive && env.MAGIC_COD !== "false";
