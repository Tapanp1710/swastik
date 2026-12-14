import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { setMeta, setJsonLd, productTitle, productDesc, productLd, ORIGIN } from "../lib/seo.js";
import { useShop, buyNow } from "../context/ShopContext.jsx";
import { waHref, formatPrice, SITE } from "../config.js";
import ProductCard from "../components/ProductCard.jsx";
import ProductModal from "../components/ProductModal.jsx";
import FlipWord from "../components/FlipWord.jsx";

const TELUGU = ["తెలుగు", "Telugu"]; // stable array: FlipWord restarts its timer when this changes


// back row first (landmarks), then the front row (people and food); positions and sizes are in styles.css (.hero-scene)
const SCENE = [
  ["golconda-fort", 384, 285], ["charminar", 384, 350], ["qutb-shahi-tomb", 384, 344], ["chowmahalla-palace", 384, 283],
  ["bangle-seller", 384, 343], ["irani-chai", 384, 271], ["pearls", 384, 311], ["woman-with-food", 384, 362], ["deccan-man", 384, 364]
];

const RIBBON = ["Made with love, jaggery & sesame", "Ships across India", null /* free delivery, from the shop settings */, "Made by hand in Hyderabad", "No preservatives"];

const POINTS = [
  { title: "Made at home", text: "Everything is made by hand in our kitchen in Hyderabad, in small batches." },
  { title: "No preservatives", text: "Rice flour, ghee, jaggery, sesame and spices. Nothing else goes in." },
  { title: "Packed the week it's made", text: "Sealed airtight soon after frying, so it reaches you crisp." }
];

export default function Home() {
  const { products, productsReady, add, toast, openCart, shipping } = useShop();
  const ribbon = RIBBON.map((t) => t ?? (shipping.fee ? `Free delivery from ${formatPrice(shipping.freeAbove)}` : "Free delivery"));
  const heroPic = (id) => productsReady && products.find((x) => x.id === id)?.image; // story section photo (live list only)
  const heroRef = useRef(null), slotRef = useRef(null), flyRef = useRef(null);
  useHeroLogo(heroRef, slotRef, flyRef);
  useShop().contact; // re-render when the shop's WhatsApp number loads
  const navigate = useNavigate();

  // the only control on the product list: sort by price (each product's lowest pack price)
  const [sort, setSort] = useState("low");
  const list = useMemo(() => {
    const minP = (p) => Math.min(...p.variants.map((v) => v.p));
    return [...products].sort((a, b) => (sort === "low" ? minP(a) - minP(b) : minP(b) - minP(a)));
  }, [products, sort]);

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
      <section className="hero" id="top" ref={heroRef}>
        <div className="hero-inner container">
          {/* logo in a Deccan arch frame */}
          <div className="hero-art">
            <div className="hero-frame">
              <div className="hero-logo-slot" ref={slotRef}>
                <img src="/logo-lg.webp" alt={SITE.brand} width="633" height="480" fetchpriority="high" />
              </div>
            </div>
          </div>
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
        </div>
        {/* right side only: a Deccan floral window, brand muggu and hanging marigold garlands (decorative) */}
        <div className="hero-sides" aria-hidden="true">
          <img className="side-muggu" src="/illustrations/muggu.webp" alt="" width="226" height="240" />
          <img className="side-arch" src="/illustrations/floral-arch.webp" alt="" width="384" height="425" />
          <span className="garland g3" /><span className="garland g4" />
        </div>
        {/* a Hyderabad street scene along the bottom: landmarks behind, people and food in front (decorative) */}
        <div className="hero-scene" aria-hidden="true">
          {SCENE.map(([name, w, h]) => <img key={name} className={"scene-" + name} src={`/illustrations/${name}.webp`} alt="" width={w} height={h} />)}
        </div>
      </section>

      {/* the big logo that flies into the header as you scroll (see useHeroLogo) */}
      <Link to="/" className="hero-fly" ref={flyRef} aria-hidden="true" tabIndex={-1}>
        <img src="/logo-lg.webp" alt="" width="633" height="480" />
      </Link>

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

          <div className="sort-bar">
            <div className="select">
              <select aria-label="Sort by price" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="low">Price: low to high</option>
                <option value="high">Price: high to low</option>
              </select>
            </div>
          </div>

          <div className="product-grid">
            {productsReady
              ? list.map((p, i) => <ProductCard key={p.id} index={i} product={p} onAdd={onAdd} onBuy={onBuy} onView={setViewing} />)
              : products.map((p) => (   /* soft placeholders while the live list loads, same size as the cards: no jump */
                <div key={p.id} className="card card-skeleton" aria-hidden="true">
                  <div className="card-media" /><div className="card-body"><span /><span /><span /></div>
                </div>
              ))}
          </div>
        </div>
      </section>

      <section className="story">
        <div className="container story-grid">
          {heroPic("ariselu") && (
            <figure className="story-figure">
              <img src={heroPic("ariselu")} alt="Ariselu, a traditional Telugu sweet made with rice flour and jaggery" loading="lazy" />
            </figure>
          )}
          <div className="story-copy">
            <header>
              <h2 className="section-title">Cooked at home, <em>the way it always was.</em></h2>
            </header>
            <ol className="story-steps">
              {POINTS.map((p) => (
                <li key={p.title}>
                  <img className="story-lotus" src="/lotus.webp" alt="" aria-hidden="true" />
                  <div>
                    <h3>{p.title}</h3>
                    <p>{p.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link to="/about" className="link-arrow">Read our story</Link>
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
        <ProductModal key={viewing.id} product={viewing} onClose={closeView}
          onAdd={(...a) => { onAdd(...a); closeView(); }} onBuy={onBuy} />
      )}
    </div>
  );
}

/* Home hero: no top bar at first, a big logo on the left. Scrolling down shrinks the logo and flies it into its place
   in the top bar while the bar slides in. Direct DOM writes in requestAnimationFrame (no React re-renders while
   scrolling). With reduced motion (or no JS) the hero just shows the big logo and the bar stays as on other pages. */
function useHeroLogo(heroRef, slotRef, flyRef) {
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement, header = document.querySelector(".site-header");
    const hero = heroRef.current, slot = slotRef.current, fly = flyRef.current;
    if (!header || !hero || !slot || !fly) return;
    root.classList.add("hero-mode");
    const clamp = (v) => Math.min(1, Math.max(0, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    let frame = 0;
    const update = () => {
      frame = 0;
      const p = clamp(window.scrollY / Math.max(160, hero.offsetHeight * 0.55)); // 0 at the top, 1 once docked
      const e = p * p * (3 - 2 * p);                                                 // smoothstep
      const hp = clamp((p - 0.45) / 0.55);                                           // the bar slides in during the second half
      const shift = (hp - 1) * (header.offsetHeight + 8);
      header.style.top = shift + "px";
      header.style.opacity = hp;
      header.style.visibility = hp > 0 ? "" : "hidden";
      const s = slot.getBoundingClientRect(), t = header.querySelector(".brand-logo").getBoundingClientRect();
      if (!s.width) return;
      const ty = t.top - shift; // where the bar's logo sits once the bar is fully in
      fly.style.width = s.width + "px";
      // it rides up with the page but never above the bar's logo line, so it is never cut off at the top of the screen
      const y = Math.max(ty, lerp(s.top, ty, e));
      fly.style.transform = `translate(${lerp(s.left, t.left, e)}px, ${y}px) scale(${lerp(1, t.width / s.width, e)})`;
      root.classList.toggle("logo-docked", p >= 1);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); cancelAnimationFrame(frame);
      root.classList.remove("hero-mode", "logo-docked");
      Object.assign(header.style, { top: "", opacity: "", visibility: "" });
    };
  }, [heroRef, slotRef, flyRef]);
}
