import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useShop, buyNow } from "../context/ShopContext.jsx";
import { waHref } from "../config.js";
import ProductCard from "../components/ProductCard.jsx";
import ProductModal from "../components/ProductModal.jsx";

const HERO_PICS = ["laddulu", "murukulu", "ariselu", "sakinalu"];

const POINTS = [
  { title: "Made at home", text: "Everything is made by hand in our kitchen in Hyderabad, in small batches." },
  { title: "No preservatives", text: "Rice flour, ghee, jaggery, sesame and spices. Nothing else goes in." },
  { title: "Packed the week it's made", text: "Sealed airtight soon after frying, so it reaches you crisp." }
];

export default function Home() {
  const { products, categories, add, toast, openCart } = useShop();
  const navigate = useNavigate();

  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("featured");
  const [filter, setFilter] = useState("all");
  const minP = (p) => Math.min(...p.variants.map((v) => v.p));
  const badges = useMemo(() => [...new Set(products.map((p) => p.badge).filter(Boolean))], [products]);
  const filterTest = (p) => filter === "all" || (filter === "vegan" ? p.vegan : filter === "under200" ? minP(p) < 200 : p.badge === filter);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = products.filter((p) => (cat === "all" || p.cat === cat) && filterTest(p) &&
      (!q || (p.name + " " + p.te + " " + p.desc + " " + p.cat).toLowerCase().includes(q)));
    if (sort === "low") out.sort((a, b) => minP(a) - minP(b));
    if (sort === "high") out.sort((a, b) => minP(b) - minP(a));
    if (sort === "az") out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, [products, cat, query, sort, filter]); // eslint-disable-line react-hooks/exhaustive-deps

  // after a filter, sort or search change, show the first results under the pinned bar
  // (a shorter list would otherwise leave you scrolled past it)
  const barRef = useRef(null);
  const gridRef = useRef(null);
  useEffect(() => {
    const bar = barRef.current, grid = gridRef.current;
    if (!bar || !grid) return;
    const pinnedBottom = parseFloat(getComputedStyle(bar).top) + bar.offsetHeight; // where the bar sits when pinned
    const y = window.scrollY + grid.getBoundingClientRect().top - pinnedBottom - 12;
    if (window.scrollY > y) window.scrollTo({ top: y });
  }, [cat, filter, sort, query]);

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

  return (
    <div className="home">
      <section className="hero" id="top">
        <div className="hero-inner container">
          <div className="hero-copy">
            <p className="eyebrow">Authentic Telugu · Homemade in Hyderabad</p>
            <h1 className="hero-title">Telugu snacks, sweets and podis, made at home.</h1>
            <p className="lead">Murukulu, sakinalu, laddus and fresh podis, made by hand in small batches and shipped across India.</p>
            <div className="hero-ctas">
              <Link to="/#shop" className="btn btn-primary btn-lg">Shop now</Link>
              <Link to="/about" className="btn btn-outline btn-lg">Our story</Link>
            </div>
            <ul className="trust">
              <li>No preservatives</li>
              <li>Small batches</li>
              <li>Ships across India</li>
            </ul>
          </div>
          <div className="hero-art" aria-hidden="true">
            {HERO_PICS.map((id) => {
              const p = products.find((x) => x.id === id);
              return p?.image ? <img key={id} src={p.image} alt="" /> : null;
            })}
          </div>
        </div>
      </section>

      <section className="shop" id="shop">
        <div className="container">
          <h2 className="section-title">Shop</h2>

          <div className="filters" ref={barRef}>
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
              <div className={"select" + (filter !== "all" ? " is-on" : "")}>
                <select aria-label="Filter products" value={filter} onChange={(e) => setFilter(e.target.value)}>
                  <option value="all">Filter</option>
                  {badges.map((b) => <option key={b} value={b}>{b}</option>)}
                  <option value="vegan">Vegan option</option>
                  <option value="under200">Under ₹200</option>
                </select>
              </div>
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

          <div className="product-grid" ref={gridRef}>
            {list.map((p) => <ProductCard key={p.id} product={p} onAdd={onAdd} onBuy={onBuy} onView={setViewing} />)}
          </div>
          {list.length === 0 && (
            <div className="empty-state">
              <p>Nothing matches that search.</p>
              <button className="btn btn-outline" onClick={() => { setQuery(""); setCat("all"); setFilter("all"); }}>Show all products</button>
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
          <a href={waHref("Hi NORURE, I'd like to place an order.")} target="_blank" rel="noopener noreferrer" className="btn btn-light btn-lg">Message us</a>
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
