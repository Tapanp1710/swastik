import { useEffect, useMemo, useRef, useState } from "react";
import { useParallax } from "../lib/motion.js";
import { Link, useNavigate, useParams } from "react-router-dom";
import { setMeta, setJsonLd, productTitle, productDesc, productLd, ORIGIN } from "../lib/seo.js";
import { useShop, buyNow } from "../context/ShopContext.jsx";
import { waHref, formatPrice } from "../config.js";
import ProductCard from "../components/ProductCard.jsx";
import ProductModal from "../components/ProductModal.jsx";
import FlipWord from "../components/FlipWord.jsx";

const TELUGU = ["Telugu", "తెలుగు"]; // stable array: FlipWord restarts its timer when this changes
const HERO_MAIN = ["laddulu", "ariselu", "nuvvula-laddu", "garjalu"]; // cross-fading centre circle


const RIBBON = ["Made by hand in Hyderabad", "No preservatives", "Small fresh batches", "Ghee, jaggery & sesame", "Ships across India"];

const POINTS = [
  { title: "Made at home", text: "Everything is made by hand in our kitchen in Hyderabad, in small batches." },
  { title: "No preservatives", text: "Rice flour, ghee, jaggery, sesame and spices. Nothing else goes in." },
  { title: "Packed the week it's made", text: "Sealed airtight soon after frying, so it reaches you crisp." }
];

export default function Home() {
  const { products, categories, add, toast, openCart, shipping } = useShop();
  const ribbon = [...RIBBON, shipping.fee ? `Free delivery from ${formatPrice(shipping.freeAbove)}` : "Free delivery"];
  const heroArt = useRef(null);
  useParallax(heroArt, 0.06);
  const heroPic = (id) => products.find((x) => x.id === id)?.image;
  // centre circle slowly cross-fades through the sweets
  const mainPics = HERO_MAIN.map(heroPic).filter(Boolean);
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    if (mainPics.length < 2 || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setSlide((n) => (n + 1) % mainPics.length), 4500);
    return () => clearInterval(t);
  }, [mainPics.length]);
  useShop().contact; // re-render when the shop's WhatsApp number loads
  const navigate = useNavigate();

  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("featured");
  const [vegan, setVegan] = useState(false); // toggle, combines with the category
  const minP = (p) => Math.min(...p.variants.map((v) => v.p));

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = products.filter((p) => (cat === "all" || p.cat === cat) && (!vegan || p.vegan === true) &&
      (!q || (p.name + " " + p.te + " " + p.desc + " " + p.cat).toLowerCase().includes(q)));
    if (sort === "low") out.sort((a, b) => minP(a) - minP(b));
    if (sort === "high") out.sort((a, b) => minP(b) - minP(a));
    if (sort === "az") out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, [products, cat, query, sort, vegan]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => {
    const c = { all: products.length };
    products.forEach((p) => { c[p.cat] = (c[p.cat] || 0) + 1; });
    return c;
  }, [products]);

  const [viewing, setViewing] = useState(null); // product open in the quick view pop-up
  // /products/:id opens that product's quick view (shareable link, and a page search engines can index)
  const { id: linkedId } = useParams();
  useEffect(() => {
    const p = linkedId && products.find((x) => x.id === linkedId);
    if (p) setViewing(p);
  }, [linkedId, products]);
  const closeView = () => { setViewing(null); if (linkedId) navigate("/#shop", { replace: true }); };

  // title/description follow the open product; the product list is structured data for Google
  useEffect(() => {
    if (viewing) {
      setMeta({ title: productTitle(viewing), description: productDesc(viewing), path: "/products/" + viewing.id, image: viewing.image });
      setJsonLd("product", productLd(viewing));
    } else {
      setMeta({ path: "/" });
      setJsonLd("product", null);
    }
  }, [viewing]);
  useEffect(() => {
    setJsonLd("catalogue", {
      "@context": "https://schema.org", "@type": "ItemList", name: "Norurey Telugu homemade snacks, sweets and podis",
      itemListElement: products.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${ORIGIN}/products/${p.id}`, name: p.name }))
    });
    return () => setJsonLd("catalogue", null);
  }, [products]);
  const onAdd = (p, w, vegan, qty = 1) => {
    add(p.id, w, qty, vegan);
    toast(<><strong>{p.name}</strong> ({w}{vegan ? ", vegan" : ""}{qty > 1 ? ` × ${qty}` : ""}) added</>, { label: "View cart", onClick: openCart });
  };
  const onBuy = (p, w, vegan, qty = 1) => { buyNow.set(p.id, w, qty, vegan); navigate("/checkout?buy=1"); };

  return (
    <div className="home">
      <section className="hero" id="top">
        <div className="hero-inner container">
          <div className="hero-copy">
            <p className="eyebrow">Norurey · నోరూరే · Homemade in Hyderabad</p>
            <h1 className="hero-title">
              <span className="hero-line"><FlipWord words={TELUGU} /> snacks,</span>
              <span className="hero-line">sweets and podis,</span>
              <em className="hero-line logo-type">made at home.</em>
            </h1>
            <p className="lead hero-lead">Murukulu, sakinalu, laddus and fresh podis, made by hand in small batches and shipped across India.</p>
            <div className="hero-ctas">
              <Link to="/#shop" className="btn btn-primary btn-lg">Shop now</Link>
              {waHref() && <a href={waHref("Hi Norurey!")} className="link-arrow" target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a>}
            </div>
          </div>
          <div className="hero-visual" ref={heroArt} aria-hidden="true">
            <span className="hero-ring" />
            <figure className="hero-main">
              {mainPics.map((src, i) => <img key={src} src={src} alt="" className={i === slide ? "is-on" : ""} fetchpriority={i === 0 ? "high" : undefined} />)}
            </figure>
            {heroPic("murukulu") && <figure className="hero-orb hero-orb-a"><img src={heroPic("murukulu")} alt="" /></figure>}
            {heroPic("sakinalu") && <figure className="hero-orb hero-orb-b"><img src={heroPic("sakinalu")} alt="" /></figure>}
            <img className="hero-stamp" src="/logo.webp" alt="" width="211" height="160" />
          </div>
        </div>
      </section>

      {/* ribbon: the promises, scrolling (listed twice so the loop is seamless; the copy is hidden from screen readers) */}
      <div className="ribbon" aria-label="Why Norurey">
        <div className="ribbon-track">
          {[0, 1].map((n) => (
            <ul key={n} aria-hidden={n === 1}>
              {ribbon.map((t) => <li key={t}>{t}</li>)}
            </ul>
          ))}
        </div>
      </div>

      <section className="shop" id="shop">
        <div className="shop-bg" aria-hidden="true" />
        <div className="container">
          <header className="section-head" data-reveal>
            <h2 className="section-title">Snacks, sweets <em>&amp; podis</em></h2>
          </header>

          <div className="filters">
            <div className="chips">
              <div role="tablist" aria-label="Filter by category">
                {categories.map((c) => (
                  <button key={c.id} role="tab" aria-selected={cat === c.id} className={"chip" + (cat === c.id ? " is-active" : "")} onClick={() => setCat(c.id)}>
                    {c.label} <span>{counts[c.id] || 0}</span>
                  </button>
                ))}
              </div>
              <button type="button" aria-pressed={vegan} className="chip chip-vegan" onClick={() => setVegan(!vegan)}>
                Vegan <span>{products.filter((p) => p.vegan === true).length}</span>
              </button>
            </div>
            <div className="filter-tools">
              <label className="search">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                <input type="search" placeholder="Search" aria-label="Search products" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <div className="select">
                <select aria-label="Sort products" value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="featured">Featured</option>
                  <option value="low">Lowest price</option>
                  <option value="high">Highest price</option>
                  <option value="az">Name A–Z</option>
                </select>
              </div>
            </div>
          </div>

          <div className="product-grid">
            {list.map((p, i) => <ProductCard key={p.id} index={i} product={p} preferVegan={vegan} onAdd={onAdd} onBuy={onBuy} onView={setViewing} />)}
          </div>
          {list.length === 0 && (
            <div className="empty-state">
              <p>{query.trim() ? "Nothing matches that search." : "No products match these filters."}</p>
              <button className="btn btn-outline" onClick={() => { setQuery(""); setCat("all"); setVegan(false); }}>Show all products</button>
            </div>
          )}
        </div>
      </section>

      <section className="story">
        <div className="container story-grid">
          {heroPic("ariselu") && (
            <figure className="story-figure" data-reveal="image">
              <img src={heroPic("ariselu")} alt="Ariselu, a traditional Telugu sweet made with rice flour and jaggery" loading="lazy" />
            </figure>
          )}
          <div className="story-copy">
            <header data-reveal>
              <h2 className="section-title">Cooked at home, <em>the way it always was.</em></h2>
            </header>
            <ol className="story-steps">
              {POINTS.map((p, i) => (
                <li key={p.title} data-reveal style={{ "--i": i }}>
                  <img className="story-lotus" src="/lotus.webp" alt="" aria-hidden="true" />
                  <div>
                    <h3>{p.title}</h3>
                    <p>{p.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link to="/about" className="link-arrow" data-reveal>Read our story</Link>
          </div>
        </div>
      </section>

      {waHref() && <section className="cta">
        <div className="container cta-inner" data-reveal>
          <h2>Prefer to order on <em>WhatsApp?</em></h2>
          <p className="cta-text">Send us what you'd like and your pincode. Bulk and festival orders welcome.</p>
          <a href={waHref("Hi Norurey, I'd like to place an order.")} target="_blank" rel="noopener noreferrer" className="btn btn-dark btn-lg">Message us on WhatsApp</a>
        </div>
      </section>}

      {/* outside .shop: its clip-path (for the pinned backdrop) would clip a fixed pop-up */}
      {viewing && (
        <ProductModal key={viewing.id} product={viewing} preferVegan={vegan} onClose={closeView}
          onAdd={(...a) => { onAdd(...a); closeView(); }} onBuy={onBuy} />
      )}
    </div>
  );
}
