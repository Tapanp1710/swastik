/* =========================================================
   Norurey — public site settings
   Contact details are edited in Admin → Settings and loaded from /api/config;
   anything left empty there is simply not shown. (Secrets live on the server, never here.)
   ========================================================= */
export const SITE = {
  brand: "Norurey",
  tagline: "Authentic Telugu Homemade Food",
  domain: "norurey.in",
  instagram: "https://www.instagram.com/norurey.in/", // used unless another link is set in Admin → Settings
  currencySymbol: "₹",
  shipping: { freeAbove: 1000, fee: 50 }, // display defaults; the server's values are authoritative
  contact: { phone: "", whatsapp: "", email: "", address: "Hyderabad, Telangana, India", hours: "", instagram: "" }
};

// products shown in the shop that can't be ordered right now (set in Admin → Products); any other status can be bought
export const STOCK_LABEL = { coming_soon: "Coming soon", out_of_stock: "Out of stock" };

const digits = (v) => String(v || "").replace(/\D/g, "");
export const formatPrice = (n) => SITE.currencySymbol + Number(n).toLocaleString("en-IN");
// a pack's price; the vegan version's ("vp") is a little lower where a product has one
export const packPrice = (v, vegan) => (vegan && v.vp) || v.p;
export const telHref = (p) => "tel:" + String(p).replace(/\s/g, "");
// Indian numbers read the same everywhere: +91 98765 43210; anything else is shown as typed
export const showPhone = (p) => {
  const n = digits(p).replace(/^(?:91|0)(?=\d{10}$)/, "");
  return n.length === 10 ? `+91 ${n.slice(0, 5)} ${n.slice(5)}` : String(p);
};
export const igHref = () => SITE.contact.instagram || SITE.instagram;
export const igName = () => "@" + (igHref().match(/instagram\.com\/([\w.]+)/i)?.[1] || SITE.brand);
// shop WhatsApp: the WhatsApp number, else the phone; 10-digit numbers get +91
export const waNumber = () => {
  const n = digits(SITE.contact.whatsapp || SITE.contact.phone);
  return n.length === 10 ? "91" + n : n;
};
export const waMessage = (kind = "contact", values = {}) => {
  const templates = SITE.contact.whatsappMessages || {};
  const template = templates[kind] || SITE.contact.whatsappMessage || "Hi Norurey! I'd like to know more.";
  return template.replace(/\{\{([a-z_]+)\}\}/gi, (_, key) => String(values[key] ?? ""));
};
export const waHref = (text = SITE.contact.whatsappMessage) => (waNumber() ? "https://wa.me/" + waNumber() + (text ? "?text=" + encodeURIComponent(text) : "") : null);
