import app from "./app.js";
import { config, paymentsLive } from "./src/config.js";
import { supabase } from "./src/db.js";

app.listen(config.port, () => {
  console.log(`SWASTIK API on http://localhost:${config.port}  ·  db: ${supabase ? "supabase" : "in-memory"}  ·  payments: ${paymentsLive ? "razorpay" : "demo"}`);
});
