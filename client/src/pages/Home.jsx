import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { setMeta, setJsonLd, productTitle, productDesc, productLd, ORIGIN } from "../lib/seo.js";
import { useShop, buyNow } from "../context/ShopContext.jsx";
import { waHref } from "../config.js";
import ProductCard from "../components/ProductCard.jsx";
import ProductModal from "../components/ProductModal.jsx";

const HERO_PICS = ["laddulu", "murukulu", "ariselu", "sakinalu"];

const RIBBON = ["Made by hand in Hyderabad", "No preservatives", "Small fresh batches", "Pure ghee & jaggery", "Ships across India", "Free delivery over ₹999"];

const POINTS = [
  { title: "Made at home", text: "Everything is made by hand in our kitchen in Hyderabad, in small batches." },
  { title: "No preservatives", text: "Rice flour, ghee, jaggery, sesame and spices. Nothing else goes in." },
  { title: "Packed the week it's made", text: "Sealed airtight soon after frying, so it reaches you crisp." }
];

export default function Home() {
  const { products, categories, add, toast, openCart } = useShop();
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
            <p className="eyebrow">Authentic Telugu · Homemade in Hyderabad</p>
            <h1 className="hero-title">Telugu snacks, sweets and podis, <span className="logo-type">made at home.</span></h1>
            <p className="lead">Murukulu, sakinalu, laddus and fresh podis, made by hand in small batches and shipped across India.</p>
            <div className="hero-ctas">
              <Link to="/#shop" className="btn btn-dark btn-lg">Shop now</Link>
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

      {/* ribbon: the promises, scrolling (listed twice so the loop is seamless; the copy is hidden from screen readers) */}
      <div className="ribbon" aria-label="Why Norurey">
        <div className="ribbon-track">
          {[0, 1].map((n) => (
            <ul key={n} aria-hidden={n === 1}>
              {RIBBON.map((t) => <li key={t}>{t}</li>)}
            </ul>
          ))}
        </div>
      </div>

      <section className="shop" id="shop">
        <div className="container">
          <h2 className="section-title lotus-title">Shop</h2>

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
            {list.map((p) => <ProductCard key={p.id} product={p} preferVegan={vegan} onAdd={onAdd} onBuy={onBuy} onView={setViewing} />)}
          </div>
          {list.length === 0 && (
            <div className="empty-state">
              <p>{query.trim() ? "Nothing matches that search." : "No products match these filters."}</p>
              <button className="btn btn-outline" onClick={() => { setQuery(""); setCat("all"); setVegan(false); }}>Show all products</button>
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

      {waHref() && <section className="cta">
        <div className="container cta-card">
          <div>
            <h2>Prefer to order on WhatsApp?</h2>
            <p>Send us what you'd like and your pincode. Bulk and festival orders welcome.</p>
          </div>
          <a href={waHref("Hi Norurey, I'd like to place an order.")} target="_blank" rel="noopener noreferrer" className="btn btn-light btn-lg">Message us</a>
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
