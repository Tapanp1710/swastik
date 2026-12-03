/* =========================================================
   PITHIN Home Food — site configuration
   Edit this file to change contact details, shipping rules
   and payment gateway settings. No other code changes needed.
   ========================================================= */
window.PITHIN_CONFIG = {
  brand: "PITHIN Home Food",
  currency: "INR",
  currencySymbol: "₹",

  // Shipping rules (amounts in rupees)
  shipping: {
    freeAbove: 999,   // orders at or above this get free delivery
    fee: 60           // flat delivery fee otherwise
  },

  // TODO: replace these placeholders with the real business details
  contact: {
    phone: "+91 98765 43210",
    whatsapp: "919876543210",            // country code + number, digits only
    email: "hello@pithinhomefood.in",
    address: "Hyderabad, Telangana, India",
    hours: "Mon – Sat · 9:00 AM – 8:00 PM",
    instagram: "https://instagram.com/"
  },

  /* Payment gateway
     ----------------
     provider: "razorpay" (ready to wire) — leave keyId empty to run in DEMO mode.
     To go live:
       1. Put your Razorpay Key ID in keyId (the public key, starts with rzp_).
       2. (Recommended) Set createOrderUrl to your backend endpoint that creates a
          Razorpay order and returns JSON { id, amount, currency }.
       3. Verify the payment signature on your backend using verifyUrl. */
  payment: {
    provider: "razorpay",
    keyId: "",
    createOrderUrl: "",
    verifyUrl: "",
    themeColor: "#F2711C"
  }
};
