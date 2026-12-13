/* After `vite build`: write a static HTML file per public page (about, policies, every product) with its own
   title, description, canonical URL, social tags, product structured data and readable text. Vercel serves
   them with cleanUrls (/about -> about.html); the React app takes over on load. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { BRAND_DESC, productTitle, productDesc, productLd, ORIGIN } from "../src/lib/seo.js";

const dist = new URL("../dist/", import.meta.url);
const html = readFileSync(new URL("index.html", dist), "utf8");
const { products } = JSON.parse(readFileSync(new URL("../../shared/catalogue.json", import.meta.url), "utf8"));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function page(file, { title, description, path, image, body, ld }) {
  let out = html
    .replace(/<title>.*?<\/title>/s, `<title>${esc(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(description)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${esc(description)}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${esc(title)}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${ORIGIN + path}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${ORIGIN + path}`)
    .replace(/<!--SEO-->.*<!--\/SEO-->/s, `<!--SEO--><main style="max-width:760px;margin:40px auto;padding:0 16px;font-family:sans-serif">${body}</main><!--/SEO-->`);
  if (image) out = out.replace(/(<meta property="og:image" content=")[^"]*/, `$1${image}`);
  if (ld) out = out.replace("</head>", `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\u003c")}</script>\n</head>`);
  const target = new URL(file, dist);
  mkdirSync(new URL(".", target), { recursive: true });
  writeFileSync(target, out);
}

const home = `<p><a href="/">NORURE — Authentic Telugu Homemade Food</a></p>`;
const pages = {
  about: ["About NORURE (Norurey) — Telugu Home Kitchen in Hyderabad | Contact", "NORURE (Norurey) is a family kitchen in Hyderabad making authentic Telugu snacks, sweets and podis by hand. Our story, how we cook, FAQs and how to contact us."],
  terms: ["Terms & conditions | NORURE (Norurey)", "Terms & conditions for ordering Telugu homemade food from NORURE (Norurey)."],
  privacy: ["Privacy policy | NORURE (Norurey)", "How NORURE (Norurey) collects, stores and protects your data."],
  refunds: ["Cancellation & refund policy | NORURE (Norurey)", "Cancellations, refunds and damaged-item replacements at NORURE (Norurey)."],
  shipping: ["Shipping & delivery policy | NORURE (Norurey)", "NORURE (Norurey) delivers homemade Telugu snacks, sweets and podis across India in 3–6 working days."]
};
for (const [slug, [title, description]] of Object.entries(pages)) {
  page(`${slug}.html`, { title, description, path: "/" + slug, body: `<h1>${esc(title)}</h1><p>${esc(description)}</p>${home}` });
}
page("contact.html", { title: pages.about[0], description: pages.about[1], path: "/about", body: `<h1>Contact NORURE</h1><p>${esc(pages.about[1])}</p>${home}` });

for (const p of products) {
  page(`products/${p.id}.html`, {
    title: productTitle(p), description: productDesc(p), path: "/products/" + p.id, image: p.image, ld: productLd(p),
    body: `<h1>${esc(p.name)} <span lang="te">${esc(p.te)}</span></h1><img src="${p.image}" alt="${esc(p.name)}" width="300">` +
      `<p>${esc(p.desc)}</p><p>${esc(p.about || "")}</p><p>${p.variants.map((v) => `${esc(v.w)}: ₹${v.p}`).join(" · ")}</p>` +
      `<p>${esc(BRAND_DESC)}</p>${home}`
  });
}
console.log(`prerendered ${Object.keys(pages).length + 1} pages and ${products.length} products`);
