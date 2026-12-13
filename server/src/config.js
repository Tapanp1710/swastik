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
    keyId: env.RAZORPAY_KEY_ID || "",
    keySecret: env.RAZORPAY_KEY_SECRET || "",
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || ""
  },
  whatsapp: {
    token: env.WHATSAPP_TOKEN || "",
    phoneId: env.WHATSAPP_PHONE_NUMBER_ID || "",
    template: env.WHATSAPP_TEMPLATE || "new_order",
    lang: env.WHATSAPP_TEMPLATE_LANG || "en",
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
    freeAbove: Number(env.FREE_SHIPPING_ABOVE) || 999,
    fee: Number(env.SHIPPING_FEE) || 60
  }
};

export const paymentsLive = Boolean(config.razorpay.keyId && config.razorpay.keySecret);
// Razorpay Magic Checkout (one-click: Razorpay collects phone with OTP, address and payment). Needs Razorpay to enable it
// for the account first; then set MAGIC_CHECKOUT=true. MAGIC_COD=true offers cash on delivery (also enabled by Razorpay).
export const magicCheckout = paymentsLive && env.MAGIC_CHECKOUT === "true";
export const magicCod = magicCheckout && env.MAGIC_COD === "true";
