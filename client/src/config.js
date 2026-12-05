/* =========================================================
   NORURE — public site settings
   TODO: replace the contact placeholders with real details.
   (Secrets such as payment keys live in server/.env, never here.)
   ========================================================= */
export const SITE = {
  brand: "NORURE",
  tagline: "Authentic Telugu Homemade Food",
  currencySymbol: "₹",
  shipping: { freeAbove: 999, fee: 60 }, // display defaults; the server's values are authoritative
  contact: {
    phone: "+91 98765 43210",
    whatsapp: "919876543210", // country code + number, digits only
    email: "hello@norure.in",
    address: "Hyderabad, Telangana, India",
    hours: "Mon – Sat · 9:00 AM – 8:00 PM",
    instagram: "https://instagram.com/"
  }
};

export const formatPrice = (n) => SITE.currencySymbol + Number(n).toLocaleString("en-IN");
export const telHref = (p) => "tel:" + p.replace(/\s/g, "");
export const waHref = (text) => "https://wa.me/" + SITE.contact.whatsapp + (text ? "?text=" + encodeURIComponent(text) : "");
