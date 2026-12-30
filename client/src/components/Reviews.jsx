import { useEffect, useRef, useState } from "react";
import { useShop } from "../context/ShopContext.jsx";
import { shownReviews } from "../reviews.js";
import FoodArt from "./FoodArt.jsx";

const STAR = "M12 2l3 6.6 7.2.8-5.4 4.8 1.5 7.1L12 17.7l-6.3 3.6 1.5-7.1L1.8 9.4 9 8.6z";

/* Three reviews side by side on laptops, two on tablets, one on phones; swipe or use the arrows for the rest */
export default function Reviews() {
  const { products } = useShop();
  const reviews = shownReviews();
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
  const arrow = (dir, label, off) => (
    <button type="button" className="icon-btn" onClick={() => move(dir)} disabled={off} aria-label={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} /></svg>
    </button>
  );

  return (
    <section className="reviews" aria-labelledby="reviews-title">
      <div className="container">
        <h2 className="section-title" id="reviews-title" data-reveal>What our <em>customers say</em></h2>
        <ul className="review-track" ref={track} tabIndex={0} aria-label="Customer reviews">
          {reviews.map((r, i) => {
            const product = products.find((p) => p.id === r.product);
            return (
              <li className="review-card" key={i}>
                <div className="review-who">
                  <span className="review-initial" aria-hidden="true">{r.name[0]}</span>
                  <p><strong>{r.name}</strong>{r.verified && <small>✓ Verified buyer</small>}</p>
                </div>
                <div className="review-stars" role="img" aria-label={`${r.rating} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map((n) => <svg key={n} viewBox="0 0 24 24" className={n <= r.rating ? "is-on" : ""}><path d={STAR} /></svg>)}
                </div>
                <p className="review-text">{r.text}</p>
                {product && <div className="review-product"><span><FoodArt product={product} /></span>{product.name}</div>}
              </li>
            );
          })}
        </ul>
        {!(at.start && at.end) && <div className="review-arrows">{arrow(-1, "Previous reviews", at.start)}{arrow(1, "More reviews", at.end)}</div>}
      </div>
    </section>
  );
}
