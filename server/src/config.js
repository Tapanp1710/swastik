import "dotenv/config";

const env = process.env;

export const config = {
  port: Number(env.PORT) || 4000,
  corsOrigins: (env.CORS_ORIGINS || "http://localhost:5173").split(",").map((s) => s.trim()).filter(Boolean),
  supabase: {
    url: env.SUPABASE_URL || "",
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY || ""
  },
  razorpay: {
    keyId: env.RAZORPAY_KEY_ID || "",
    keySecret: env.RAZORPAY_KEY_SECRET || ""
  },
  shipping: {
    freeAbove: Number(env.FREE_SHIPPING_ABOVE) || 999,
    fee: Number(env.SHIPPING_FEE) || 60
  }
};

export const paymentsLive = Boolean(config.razorpay.keyId && config.razorpay.keySecret);
