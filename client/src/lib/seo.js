/* Per-page title, description, canonical URL and social tags (search engines run the app's JavaScript;
   scripts/prerender.mjs also writes them into static HTML for each public page at build time). */
import { useEffect } from "react";

export const ORIGIN = "https://norurey.in";
export const BRAND_TITLE = "Norurey — Authentic Telugu Homemade Snacks, Sweets & Podis";
export const BRAND_DESC = "Norurey: authentic Telugu homemade food from Hyderabad. Murukulu, Sakinalu, Laddulu, Ariselu, Garjalu and fresh podis, made by hand in small batches with no preservatives. Delivered across India.";

function tag(selector, create) {
  let el = document.head.querySelector(selector);
  if (!el) { el = create(); document.head.appendChild(el); }
  return el;
}
const meta = (attr, key, content) => {
  const el = tag(`meta[${attr}="${key}"]`, () => { const m = document.createElement("meta"); m.setAttribute(attr, key); return m; });
  el.setAttribute("content", content);
};

export function setMeta({ title = BRAND_TITLE, description = BRAND_DESC, path = "/", image, noindex = false }) {
  document.title = title;
  meta("name", "description", description);
  meta("property", "og:title", title);
  meta("property", "og:description", description);
  meta("property", "og:url", ORIGIN + path);
  if (image) meta("property", "og:image", image);
  meta("name", "robots", noindex ? "noindex" : "index, follow");
  tag('link[rel="canonical"]', () => Object.assign(document.createElement("link"), { rel: "canonical" })).href = ORIGIN + path;
}

export function useMeta(m) {
  useEffect(() => { setMeta(m); }, [m.title, m.description, m.path, m.image, m.noindex]); // eslint-disable-line react-hooks/exhaustive-deps
}

// JSON-LD block, replaced on each call (id keeps one per kind)
export function setJsonLd(id, data) {
  const el = tag(`script[data-ld="${id}"]`, () => { const s = document.createElement("script"); s.type = "application/ld+json"; s.dataset.ld = id; return s; });
  el.textContent = data ? JSON.stringify(data) : "";
}

export const productTitle = (p) => `${p.name} (${p.te}) — Homemade Telugu ${p.cat === "podi" ? "Podi" : p.cat === "sweet" ? "Sweet" : "Snack"} | Norurey`;
export const productDesc = (p) => `${p.desc} Buy ${p.name} online from Norurey, made by hand in Hyderabad. ${p.variants.map((v) => `${v.w} ₹${v.p}`).join(", ")}. Delivered across India.`;

export function productLd(p) {
  const prices = p.variants.map((v) => v.p);
  return {
    "@context": "https://schema.org", "@type": "Product",
    name: p.name, alternateName: p.te, description: p.about || p.desc,
    image: [p.image, ...(p.gallery || [])].filter(Boolean),
    brand: { "@type": "Brand", name: "Norurey" }, category: { spicy: "Snacks", sweet: "Sweets", podi: "Podi (spice powder)" }[p.cat],
    url: `${ORIGIN}/products/${p.id}`,
    offers: {
      "@type": "AggregateOffer", priceCurrency: "INR", lowPrice: Math.min(...prices), highPrice: Math.max(...prices),
      offerCount: prices.length, availability: "https://schema.org/" + (!p.status || p.status === "available" ? "InStock" : "OutOfStock"), url: `${ORIGIN}/products/${p.id}`
    }
  };
}
