import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useShop, buyNow } from "../context/ShopContext.jsx";
import { gsap, ScrollTrigger, useGSAP } from "../lib/motion.js";
import { waHref } from "../config.js";
import { useScroll } from "../context/ScrollContext.jsx";
import Jar3D from "../components/Jar3D.jsx";
import ProductCard from "../components/ProductCard.jsx";
import ProductModal from "../components/ProductModal.jsx";

const POINTS = [
  { title: "Made at home", text: "Everything is made by hand in our kitchen in Hyderabad, in small batches." },
  { title: "No preservatives", text: "Rice flour, ghee, jaggery, sesame and spices. Nothing else goes in." },
  { title: "Packed the week it's made", text: "Sealed airtight soon after frying, so it reaches you crisp." }
];

export default function Home() {
  const { products, categories, add, toast, openCart } = useShop();
  const navigate = useNavigate();
  const root = useRef(null);
  const { stop: scrollStop, start: scrollStart } = useScroll();
  const jarState = useRef({ progress: 0, lid: 0, mx: 0, my: 0, tx: 0, ty: 0, visible: true, ready: false });
  const fallbackRef = useRef(null);

  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("featured");

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = products.filter((p) => (cat === "all" || p.cat === cat) &&
      (!q || (p.name + " " + p.te + " " + p.desc + " " + p.cat).toLowerCase().includes(q)));
    const minP = (p) => p.variants[0].p;
    if (sort === "low") out.sort((a, b) => minP(a) - minP(b));
    if (sort === "high") out.sort((a, b) => minP(b) - minP(a));
    if (sort === "az") out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, [products, cat, query, sort]);

  const counts = useMemo(() => {
    const c = { all: products.length };
    products.forEach((p) => { c[p.cat] = (c[p.cat] || 0) + 1; });
    return c;
  }, [products]);

  const [viewing, setViewing] = useState(null); // product open in the quick view pop-up
  const onAdd = (p, w, vegan, qty = 1) => {
    add(p.id, w, qty, vegan);
    toast(<><strong>{p.name}</strong> ({w}{vegan ? ", vegan" : ""}{qty > 1 ? ` × ${qty}` : ""}) added</>, { label: "View cart", onClick: openCart });
  };
  const onBuy = (p, w, vegan, qty = 1) => { buyNow.set(p.id, w, qty, vegan); navigate("/checkout?buy=1"); };

  // Jar intro, ~4.2s, started by the first scroll past the hero: page glides to the jar scene
  // (scroll locked), the jar rises in and spins 360°, the lid unscrews, then the page glides on
  // to the shop. Scrolling back up from the shop plays it in reverse (lid back on, spins the other
  // way, sinks away) and glides up to the hero. Reduced motion: none of this, the jar just sits there.
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const scene = root.current.querySelector(".jar-scene");
      const filters = root.current.querySelector(".filters");
      const jar = jarState.current;
      const spinFallback = () => { if (fallbackRef.current) fallbackRef.current.style.transform = `rotateY(${jar.progress * 360}deg)`; };

      // jar only, no scroll tweens, so rewinding it never moves the page
      const intro = gsap.timeline({ paused: true })
        .fromTo(scene.querySelector(".jar-stage"), { autoAlpha: 0, y: 60, scale: 0.85 }, { autoAlpha: 1, y: 0, scale: 1, duration: 1.2, ease: "power3.out" }, 0)
        .to(jar, { progress: 1, duration: 1.9, ease: "sine.inOut", onUpdate: spinFallback }, 0.35)
        .to(jar, { lid: 1, duration: 1.1, ease: "power2.inOut" }, 2.0); // starts unscrewing as the spin settles

      let busy = false, glide;
      const release = () => { busy = false; scrollStart(); };
      // both directions: lock scroll and glide so the jar scene fills the screen
      const glideToJar = () => {
        busy = true;
        window.scrollTo({ top: window.scrollY, behavior: "instant" }); // cancel any native smooth scroll (#shop link)
        scrollStop();
        return gsap.timeline({ onComplete: release })
          .to(window, { scrollTo: { y: scene }, duration: 1.0, ease: "sine.inOut" });
      };
      const play = () => {
        if (busy) return;
        if (scene.getBoundingClientRect().top <= 0) { intro.progress(1); return; } // jumped past it
        glide = glideToJar().to(window, { scrollTo: { y: filters, offsetY: 24 }, duration: 1.3, ease: "sine.inOut" }, 2.9); // lid mostly off by now
        intro.restart();
      };
      const rewind = () => {
        if (busy) return;
        if (scene.getBoundingClientRect().bottom >= window.innerHeight) { intro.progress(0); return; } // jumped back above it
        // reversed: lid closes 0-1.1s, spin runs backwards 0.85-2.75s, jar sinks away 1.9-3.1s
        glide = glideToJar().to(window, { scrollTo: { y: 0 }, duration: 1.3, ease: "sine.inOut" }, 2.0);
        intro.reverse();
      };

      ScrollTrigger.create({
        // end at 45%: small scrolls up while browsing the shop stay put; only scrolling well back into the jar rewinds
        trigger: scene, start: "top 92%", end: "bottom 45%",
        onEnter: play,        // scrolling down out of the hero
        onEnterBack: rewind,  // scrolling up out of the shop
        onLeaveBack: () => { if (!busy) intro.pause(0); }
      });
      return () => { glide && glide.kill(); if (busy) release(); };
    });
    return () => mm.revert();
  }, { scope: root });

  return (
    <div ref={root} className="home">
      <section className="hero" id="top">
        <div className="hero-inner container">
          <div className="hero-copy">
            <h1 className="hero-title">Telugu snacks, sweets and podis, made at home.</h1>
            <p className="lead">Murukulu, sakinalu, laddus and fresh podis, made by hand in small batches and shipped across India.</p>
            <div className="hero-ctas">
              <Link to="/#shop" className="btn btn-primary btn-lg">Shop now</Link>
              <Link to="/about" className="btn btn-outline btn-lg">Our story</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="jar-scene">
        <Jar3D stateRef={jarState} fallbackRef={fallbackRef} />
      </section>

      <section className="shop" id="shop">
        <div className="container">
          <h2 className="section-title">Shop</h2>

          <div className="filters">
            <div className="chips" role="tablist" aria-label="Filter by category">
              {categories.map((c) => (
                <button key={c.id} role="tab" aria-selected={cat === c.id} className={"chip" + (cat === c.id ? " is-active" : "")} onClick={() => setCat(c.id)}>
                  {c.label} <span>{counts[c.id] || 0}</span>
                </button>
              ))}
            </div>
            <div className="filter-tools">
              <label className="search">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                <input type="search" placeholder="Search" aria-label="Search products" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <div className="select">
                <select aria-label="Sort products" value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="featured">Featured</option>
                  <option value="low">Price: low to high</option>
                  <option value="high">Price: high to low</option>
                  <option value="az">Name: A to Z</option>
                </select>
              </div>
            </div>
          </div>

          <div className="product-grid">
            {list.map((p) => <ProductCard key={p.id} product={p} onAdd={onAdd} onBuy={onBuy} onView={setViewing} />)}
          </div>
          {list.length === 0 && (
            <div className="empty-state">
              <p>Nothing matches that search.</p>
              <button className="btn btn-outline" onClick={() => { setQuery(""); setCat("all"); }}>Show all products</button>
            </div>
          )}
        </div>
      </section>

      <section className="points">
        <div className="container points-grid">
          {POINTS.map((p) => (
            <div className="point" key={p.title}>
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="cta">
        <div className="container cta-card">
          <div>
            <h2>Prefer to order on WhatsApp?</h2>
            <p>Send us what you'd like and your pincode. Bulk and festival orders welcome.</p>
          </div>
          <a href={waHref("Hi SWASTIK Home Food, I'd like to place an order.")} target="_blank" rel="noopener noreferrer" className="btn btn-light btn-lg">Message us</a>
        </div>
      </section>

      {/* outside .shop: its clip-path (for the pinned backdrop) would clip a fixed pop-up */}
      {viewing && (
        <ProductModal key={viewing.id} product={viewing} onClose={() => setViewing(null)}
          onAdd={(...a) => { onAdd(...a); setViewing(null); }} onBuy={onBuy} />
      )}
    </div>
  );
}
