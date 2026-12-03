import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useShop, buyNow } from "../context/ShopContext.jsx";
import { gsap, ScrollTrigger, Flip, useGSAP, useReveals, reduceMotion } from "../lib/motion.js";
import { flyToCart } from "../lib/fly.js";
import { waHref } from "../config.js";
import Jar3D from "../components/Jar3D.jsx";
import ProductCard from "../components/ProductCard.jsx";
import FoodArt from "../components/FoodArt.jsx";

const STEPS = [
  { no: "01", title: <>Small batches,<br />big love.</>, text: "Every batch is rolled, pressed and fried by hand — never by machine, never in bulk." },
  { no: "02", title: <>Zero<br />preservatives.</>, text: "Just rice flour, pure ghee, jaggery, sesame and spices you can pronounce." },
  { no: "03", title: <>Packed fresh,<br />sent to you.</>, text: "Sealed the same week it's made, so it tastes like it just left the kadai." }
];

const PROCESS = [
  { no: "01", art: "murukulu", title: "We source", text: "Fresh rice flour, sesame, jaggery and ghee from trusted local farms." },
  { no: "02", art: "sakinalu", title: "We hand-make", text: "Every murukku pressed and every sakinam coiled by hand." },
  { no: "03", art: "laddulu", title: "We taste & pack", text: "Each batch is tasted, cooled and sealed airtight the same day." },
  { no: "04", art: "curry-leaves-podi", title: "We deliver", text: "Packed with care and shipped so it reaches you crisp and fresh." }
];

export default function Home() {
  const { products, categories, product, add, toast, openCart, cartBtnRef } = useShop();
  const navigate = useNavigate();
  const root = useRef(null);
  const jarState = useRef({ progress: 0, rot: 0, mx: 0, my: 0, tx: 0, ty: 0, visible: true, ready: false });
  const fallbackRef = useRef(null);
  const meterRef = useRef(null);
  const degRef = useRef(null);

  /* ---------------- filters ---------------- */
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("featured");
  const gridRef = useRef(null);
  const flipState = useRef(null);
  const revealed = useRef(false);

  const { order, visible } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (p) => (cat === "all" || p.cat === cat) &&
      (!q || (p.name + " " + p.te + " " + p.desc + " " + p.cat).toLowerCase().includes(q));
    const sorted = [...products];
    const minP = (p) => p.variants[0].p;
    if (sort === "low") sorted.sort((a, b) => minP(a) - minP(b));
    if (sort === "high") sorted.sort((a, b) => minP(b) - minP(a));
    if (sort === "az") sorted.sort((a, b) => a.name.localeCompare(b.name));
    const orderMap = {};
    sorted.forEach((p, i) => { orderMap[p.id] = i; });
    return { order: orderMap, visible: new Set(products.filter(match).map((p) => p.id)) };
  }, [products, cat, query, sort]);

  const counts = useMemo(() => {
    const c = { all: products.length };
    products.forEach((p) => { c[p.cat] = (c[p.cat] || 0) + 1; });
    return c;
  }, [products]);

  const captureFlip = () => {
    if (!gridRef.current || reduceMotion()) return;
    flipState.current = Flip.getState(gridRef.current.querySelectorAll(".card"));
  };
  const changeCat = (c) => { captureFlip(); setCat(c); };
  const changeQuery = (v) => { captureFlip(); setQuery(v); };
  const changeSort = (v) => { captureFlip(); setSort(v); };

  useLayoutEffect(() => {
    const state = flipState.current;
    if (!state) return;
    flipState.current = null;
    revealed.current = true;
    gsap.set(gridRef.current.querySelectorAll(".card:not(.is-hidden)"), { opacity: 1, y: 0, rotateX: 0 });
    Flip.from(state, {
      duration: 0.65, ease: "power3.inOut", absolute: true, scale: true, stagger: 0.025,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.7, rotateY: -35 }, { opacity: 1, scale: 1, rotateY: 0, duration: 0.6, ease: "back.out(1.4)" }),
      onLeave: (els) => gsap.to(els, { opacity: 0, scale: 0.7, rotateY: 35, duration: 0.4 }),
      onComplete: () => ScrollTrigger.refresh()
    });
  }, [cat, query, sort]);

  /* ---------------- cart actions ---------------- */
  const onAdd = (p, w, artEl) => {
    add(p.id, w, 1);
    flyToCart(artEl, cartBtnRef.current);
    toast(<><strong>{p.name}</strong> ({w}) added to cart</>, { label: "View cart", onClick: openCart });
  };
  const onBuy = (p, w) => { buyNow.set(p.id, w, 1); navigate("/checkout?buy=1"); };

  /* ---------------- animations ---------------- */
  useReveals(root);

  useGSAP(() => {
    const q = gsap.utils.selector(root);
    const small = window.matchMedia("(max-width: 767px)").matches;
    const rm = reduceMotion();

    // Intro
    if (!rm) {
      gsap.from(q(".hero-title .line > span"), { yPercent: 120, rotateX: -50, duration: 1.1, stagger: 0.12, ease: "power4.out", delay: 0.5 });
      gsap.from(q(".hero-step.is-first .eyebrow, .hero-step.is-first .lead, .hero-step.is-first .hero-ctas"), { y: 30, opacity: 0, stagger: 0.12, duration: 0.9, ease: "power3.out", delay: 0.9 });
      gsap.from(q(".jar-stage"), { scale: 0.6, opacity: 0, rotate: -12, y: 80, duration: 1.4, ease: "expo.out", delay: 0.4 });
    }

    // HERO: pin + 360° jar spin + step captions
    const steps = q(".hero-step");
    gsap.set(steps.slice(1), { autoAlpha: 0 });
    const blur = small ? "blur(0px)" : "blur(8px)";
    const tl = gsap.timeline({
      defaults: { ease: "power2.inOut" },
      scrollTrigger: {
        trigger: q(".hero")[0], start: "top top", end: () => "+=" + window.innerHeight * 2.6,
        pin: true, scrub: 0.6, anticipatePin: 1, invalidateOnRefresh: true,
        onUpdate: (self) => {
          jarState.current.progress = self.progress;
          if (degRef.current) degRef.current.textContent = Math.round(self.progress * 360);
          if (meterRef.current) meterRef.current.style.transform = `scaleX(${self.progress})`;
          if (fallbackRef.current) fallbackRef.current.style.transform = `rotateY(${self.progress * 360}deg)`;
        }
      }
    });
    for (let i = 1; i < steps.length; i++) {
      tl.to(steps[i - 1], { autoAlpha: 0, y: -60, rotateX: 35, filter: blur, duration: 0.5 })
        .fromTo(steps[i], { autoAlpha: 0, y: 70, rotateX: -35, filter: blur }, { autoAlpha: 1, y: 0, rotateX: 0, filter: "blur(0px)", duration: 0.5 }, "<0.25")
        .to({}, { duration: 0.6 });
    }
    tl.to(q(".hero-word"), { xPercent: -35, ease: "none", duration: tl.duration() }, 0)
      .to(q(".sun"), { scale: 1.5, rotate: 90, ease: "none", duration: tl.duration() }, 0)
      .to(q(".spice"), { y: (i) => -150 - i * 50, rotate: (i) => (i % 2 ? 200 : -200), ease: "none", duration: tl.duration() }, 0);

    // Marquee — speed reacts to scroll velocity
    const tracks = q(".marquee-track");
    const loops = tracks.map((t) => gsap.to(t, { xPercent: Number(t.dataset.dir) > 0 ? -50 : 0, startAt: { xPercent: Number(t.dataset.dir) > 0 ? 0 : -50 }, duration: 38, ease: "none", repeat: -1 }));
    ScrollTrigger.create({
      trigger: q(".marquee")[0], start: "top bottom", end: "bottom top",
      onUpdate: (self) => {
        const v = Math.min(5, 1 + Math.abs(self.getVelocity()) / 400);
        loops.forEach((l) => gsap.to(l, { timeScale: v, duration: 0.2, overwrite: true, onComplete: () => gsap.to(l, { timeScale: 1, duration: 1 }) }));
        gsap.to(tracks, { skewX: gsap.utils.clamp(-8, 8, self.getVelocity() / -250), duration: 0.3, overwrite: "auto" });
      }
    });
    gsap.fromTo(q(".marquee"), { rotate: -3 }, { rotate: 2, ease: "none", scrollTrigger: { trigger: q(".marquee")[0], start: "top bottom", end: "bottom top", scrub: true } });

    // Product cards rise in with 3D tilt
    if (!rm) {
      gsap.set(q(".card"), { opacity: 0, y: 90, rotateX: -30, transformPerspective: 1000 });
      ScrollTrigger.batch(q(".card"), {
        start: "top 92%", once: true,
        onEnter: (batch) => {
          if (revealed.current) return;
          gsap.to(batch, { opacity: 1, y: 0, rotateX: 0, stagger: 0.09, duration: 0.95, ease: "power3.out", overwrite: true });
        }
      });
    }

    // Why cards flip in like dealt cards
    gsap.from(q(".why-card"), {
      rotateY: (i) => (i - 1) * 55, rotateX: 25, y: 120, opacity: 0, transformPerspective: 1200,
      stagger: 0.15, duration: 1.2, ease: "power3.out",
      scrollTrigger: { trigger: q(".why-grid")[0], start: "top 85%" }
    });

    // Process: horizontal scroll on desktop, stacked reveals on mobile
    const mm = gsap.matchMedia();
    mm.add("(min-width: 900px)", () => {
      const track = q(".process-track")[0];
      const dist = () => track.scrollWidth - window.innerWidth + 80;
      const h = gsap.to(track, {
        x: () => -dist(), ease: "none",
        scrollTrigger: { trigger: q(".process")[0], start: "top top", end: () => "+=" + dist(), pin: true, scrub: 0.8, invalidateOnRefresh: true }
      });
      q(".process-card").forEach((card) => {
        gsap.fromTo(card, { rotateY: -30, rotateX: 8, scale: 0.85, opacity: 0.4 }, {
          rotateY: 0, rotateX: 0, scale: 1, opacity: 1, ease: "none",
          scrollTrigger: { trigger: card, containerAnimation: h, start: "left 95%", end: "left 45%", scrub: true }
        });
      });
    });
    mm.add("(max-width: 899px)", () => {
      q(".process-card").forEach((card, i) => {
        gsap.from(card, { y: 80, opacity: 0, rotateX: -30, rotateZ: i % 2 ? 4 : -4, duration: 0.9, ease: "power3.out", scrollTrigger: { trigger: card, start: "top 88%" } });
      });
    });
  }, { scope: root });

  const marqueeItems = products.map((p) => p.name);

  return (
    <div ref={root} className="home">
      {/* ============ HERO: 3D jar spins 360° with scroll ============ */}
      <section className="hero" id="top">
        <div className="hero-bg" aria-hidden="true">
          <div className="hero-word">SWASTIK</div>
          <div className="sun" />
        </div>
        <div className="spices" aria-hidden="true">
          {[1, 2, 3, 4, 5, 6].map((i) => <span key={i} className={"spice s" + i} />)}
        </div>

        <div className="hero-inner">
          <div className="hero-copy">
            <div className="hero-step is-first">
              <p className="eyebrow">Homemade · Telugu kitchen</p>
              <h1 className="hero-title">
                <span className="line"><span>Taste of</span></span>{" "}
                <span className="line"><span><em>amma's</em> kitchen,</span></span>{" "}
                <span className="line"><span>in every bite.</span></span>
              </h1>
              <p className="lead">Crunchy murukulu, ghee-rich laddus and fresh podis — hand-made in small batches, just like home.</p>
              <div className="hero-ctas">
                <Link to="/#shop" className="btn btn-primary btn-lg">Shop now <span aria-hidden="true">→</span></Link>
                <Link to="/about" className="btn btn-ghost btn-lg">Our story</Link>
              </div>
            </div>
            {STEPS.map((s) => (
              <div className="hero-step" key={s.no}>
                <span className="step-no">{s.no}</span>
                <h2>{s.title}</h2>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
          <Jar3D stateRef={jarState} fallbackRef={fallbackRef} />
        </div>

        <div className="hero-meter" aria-hidden="true">
          <span className="hero-meter-label">Scroll to spin</span>
          <div className="hero-meter-track"><span ref={meterRef} /></div>
          <span className="hero-meter-deg"><b ref={degRef}>0</b>°</span>
        </div>
      </section>

      {/* ============ MARQUEE ============ */}
      <section className="marquee" aria-label="Our products">
        {[1, -1].map((dir) => (
          <div className={"marquee-row" + (dir < 0 ? " alt" : "")} key={dir}>
            <div className="marquee-track" data-dir={dir}>
              {[0, 1].map((rep) => (
                <span className="marquee-group" key={rep} aria-hidden={rep === 1}>
                  {(dir > 0 ? marqueeItems : [...marqueeItems].reverse()).map((n) => (
                    <span className="marquee-item" key={n}>{n}<i>✦</i></span>
                  ))}
                </span>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* ============ SHOP ============ */}
      <section className="shop" id="shop">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow" data-reveal>The SWASTIK pantry</p>
            <h2 className="section-title" data-split>Fresh from our kitchen</h2>
            <p className="section-sub" data-reveal data-delay=".1">Pick a favourite, choose your pack size and we'll make it fresh for you.</p>
          </div>

          <div className="filters">
            <div className="chips" role="tablist" aria-label="Filter by category">
              {categories.map((c) => (
                <button key={c.id} role="tab" aria-selected={cat === c.id} className={"chip" + (cat === c.id ? " is-active" : "")} onClick={() => changeCat(c.id)}>
                  {c.label} <span>{counts[c.id] || 0}</span>
                </button>
              ))}
            </div>
            <div className="filter-tools">
              <label className="search">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                <input type="search" placeholder="Search murukulu, laddu…" aria-label="Search products" value={query} onChange={(e) => changeQuery(e.target.value)} />
              </label>
              <div className="select">
                <select aria-label="Sort products" value={sort} onChange={(e) => changeSort(e.target.value)}>
                  <option value="featured">Featured</option>
                  <option value="low">Price: Low to High</option>
                  <option value="high">Price: High to Low</option>
                  <option value="az">Name: A – Z</option>
                </select>
              </div>
            </div>
          </div>

          <p className="result-count" aria-live="polite">Showing {visible.size} of {products.length} treats</p>
          <div className="product-grid" ref={gridRef}>
            {products.map((p) => (
              <ProductCard key={p.id} product={p} hidden={!visible.has(p.id)} order={order[p.id]} onAdd={onAdd} onBuy={onBuy} />
            ))}
          </div>
          {visible.size === 0 && (
            <div className="empty-state">
              <p><strong>No matches found.</strong></p>
              <p className="muted">Try a different search or category.</p>
              <button className="btn btn-outline" onClick={() => { captureFlip(); setQuery(""); setCat("all"); }}>Show everything</button>
            </div>
          )}
        </div>
      </section>

      {/* ============ WHY ============ */}
      <section className="why">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow" data-reveal>Why SWASTIK</p>
            <h2 className="section-title" data-split>Made the way it should be</h2>
          </div>
          <div className="why-grid">
            <article className="why-card">
              <div className="why-icon"><svg viewBox="0 0 48 48"><path d="M24 6c8 6 14 12 14 22a14 14 0 0 1-28 0c0-10 6-16 14-22z" fill="#FFC83D" /><path d="M24 18c3 3 6 6 6 11a6 6 0 0 1-12 0c0-5 3-8 6-11z" fill="#F2711C" /></svg></div>
              <h3>Pure ingredients</h3>
              <p>Cold-pressed oil, pure ghee, organic jaggery and spices we roast ourselves.</p>
            </article>
            <article className="why-card">
              <div className="why-icon"><svg viewBox="0 0 48 48"><path d="M14 30c-4-1-6-5-5-9s5-6 9-5c1-5 6-8 11-6s7 7 5 11c4 1 6 5 5 9s-5 5-9 4" fill="none" stroke="#F2711C" strokeWidth="3.5" strokeLinecap="round" /><path d="M18 40c2-6 4-9 6-10 2 1 4 4 6 10" fill="#FFC83D" /></svg></div>
              <h3>Hand-made at home</h3>
              <p>Recipes passed down generations, cooked in a real home kitchen.</p>
            </article>
            <article className="why-card">
              <div className="why-icon"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="16" fill="#FFC83D" /><path d="M16 24l6 6 11-12" fill="none" stroke="#D9480F" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
              <h3>No preservatives</h3>
              <p>Nothing artificial. Just honest food that tastes like childhood.</p>
            </article>
          </div>
        </div>
      </section>

      {/* ============ PROCESS ============ */}
      <section className="process">
        <div className="process-head container">
          <p className="eyebrow">From our kitchen to your door</p>
          <h2 className="section-title">How every pack is made</h2>
        </div>
        <div className="process-track">
          {PROCESS.map((s) => (
            <article className="process-card" key={s.no}>
              <span className="pc-no">{s.no}</span>
              <div className="pc-art"><FoodArt product={product(s.art)} /></div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ============ CTA ============ */}
      <section className="cta">
        <div className="container">
          <div className="cta-card" data-reveal="zoom">
            <div className="cta-copy">
              <h2 data-split>Craving something homemade?</h2>
              <p>Order today — we'll start frying tomorrow morning.</p>
              <div className="hero-ctas">
                <Link to="/#shop" className="btn btn-light btn-lg">Order now</Link>
                <a href={waHref("Hi SWASTIK Home Food! I'd like to place an order.")} target="_blank" rel="noopener noreferrer" className="btn btn-ghost-light btn-lg">Chat on WhatsApp</a>
              </div>
            </div>
            <div className="cta-art" aria-hidden="true">
              <div className="cta-plate p1" data-parallax="60"><FoodArt product={product("laddulu")} /></div>
              <div className="cta-plate p2" data-parallax="-80"><FoodArt product={product("murukulu")} /></div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
