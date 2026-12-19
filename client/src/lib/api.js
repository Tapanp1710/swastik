// In dev, Vite proxies /api → http://localhost:4000. In production the Node
// server hosts both, so the base is empty. Set VITE_API_URL to use a separate API host.
import { supabase } from "./supabase.js";

const BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

// body: JSON; raw: a Blob sent as-is with its own type (photo uploads)
export async function api(path, { method = "GET", body, raw } = {}) {
  let res, token;
  try {
    // signed in: send the Supabase access token (getSession refreshes it when it has expired)
    token = supabase && (await supabase.auth.getSession()).data.session?.access_token;
    res = await fetch(BASE + "/api" + path, {
      method,
      headers: { ...(body && { "Content-Type": "application/json" }), ...(raw && { "Content-Type": raw.type }), ...(token && { Authorization: "Bearer " + token }) },
      body: raw || (body ? JSON.stringify(body) : undefined)
    });
  } catch {
    throw new Error("Can't reach the server. Please check your connection and try again.");
  }
  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }
  // a sign-in that Supabase has ended (signed out elsewhere, expired): forget it here so the admin page shows the sign-in form
  if (res.status === 401 && token) await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

// Razorpay standard checkout, or Magic Checkout (one-click: Razorpay collects phone with OTP + address)
let rzpPromise = null;
export function loadRazorpay() { // Razorpay Magic Checkout
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (!rzpPromise) {
    rzpPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/magic-checkout.js";
      s.onload = () => resolve(window.Razorpay);
      s.onerror = () => { rzpPromise = null; reject(new Error("Couldn't load the payment gateway.")); };
      document.body.appendChild(s);
    });
  }
  return rzpPromise;
}
