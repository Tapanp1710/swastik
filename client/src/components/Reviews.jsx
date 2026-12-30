import { useEffect, useRef, useState } from "react";
import { useShop } from "../context/ShopContext.jsx";
import { REVIEWS as reviews } from "../reviews.js";
import FoodArt from "./FoodArt.jsx";

const STAR = "M12 2l3 6.6 7.2.8-5.4 4.8 1.5 7.1L12 17.7l-6.3 3.6 1.5-7.1L1.8 9.4 9 8.6z";

const Stars = () => [1, 2, 3, 4, 5].map((n) => <svg key={n} viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg>);

/* Three reviews side by side on laptops, two on tablets, one on phones; swipe or use the arrows for the rest */
export default function Reviews({ onView }) {
  const { products } = useShop();
  const track = useRef(null);
  const [at, setAt] = useState({ start: true, end: false });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => setAt({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 4 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const size = new ResizeObserver(update);
    size.observe(el);
    return () => { el.removeEventListener("scroll", update); size.disconnect(); };
  }, []);

  if (!reviews.length) return null;
  const move = (dir) => {
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.current.scrollBy({ left: dir * track.current.clientWidth, behavior: smooth ? "smooth" : "auto" });
  };
  // opens the product's pop-up; Cmd/Ctrl-click still opens its own page in a new tab
  const view = (e, p) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    onView(p);
  };
  const arrow = (dir, label, off) => (
    <button type="button" className="icon-btn" onClick={() => move(dir)} disabled={off} aria-label={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} /></svg>
    </button>
  );

  return (
    <section className="reviews" aria-labelledby="reviews-title">
      <div className="container">
        <h2 className="section-title" id="reviews-title" data-reveal>{reviews.some((r) => r.text) ? <>What our <em>customers say</em></> : <>Rated by <em>our customers</em></>}</h2>
        <ul className="review-track" ref={track} tabIndex={0} aria-label="Customer reviews">
          {reviews.map((r, i) => {
            const bought = (r.products || []).map((id) => products.find((p) => p.id === id)).filter(Boolean);
            return (
              <li className="review-card" key={i}>
                <div className="review-who">
                  <span className="review-initial" aria-hidden="true">{r.name[0]}</span>
                  <p><strong>{r.name}</strong>{r.verified && <small>✓ Verified buyer</small>}</p>
                </div>
                {r.rating && (
                  <div className="review-rating" role="img" aria-label={`${r.rating} out of 5 stars`}>
                    <span className="review-stars"><Stars /><span className="is-on" style={{ width: r.rating * 20 + "%" }}><Stars /></span></span>
                    <strong>{r.rating}</strong>
                  </div>
                )}
                {r.text && <p className="review-text">{r.text}</p>}
                {bought.length > 0 && (
                  <div className="review-product">
                    {bought.map((p) => (
                      <a key={p.id} href={"/products/" + p.id} onClick={(e) => view(e, p)}>
                        <span className="review-photo" aria-hidden="true"><FoodArt product={p} /></span>
                        <span className="review-name">{p.name}</span>
                      </a>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {!(at.start && at.end) && <div className="review-arrows">{arrow(-1, "Previous reviews", at.start)}{arrow(1, "More reviews", at.end)}</div>}
      </div>
    </section>
  );
}
