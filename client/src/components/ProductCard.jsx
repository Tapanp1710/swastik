import { useEffect, useRef, useState } from "react";
import { formatPrice } from "../config.js";
import { gsap } from "../lib/motion.js";
import FoodArt from "./FoodArt.jsx";

const CAT_LABEL = { spicy: "Spicy", sweet: "Sweet", podi: "Podi" };

export default function ProductCard({ product, hidden, order, onAdd, onBuy }) {
  const [w, setW] = useState(product.variants[0].w);
  const [added, setAdded] = useState(false);
  const mediaRef = useRef(null);
  const artRef = useRef(null);
  const priceRef = useRef(null);
  const variant = product.variants.find((v) => v.w === w) || product.variants[0];

  // 3D tilt on hover (pointer devices only)
  useEffect(() => {
    const el = mediaRef.current;
    if (!el || !window.matchMedia("(hover: hover)").matches) return;
    const rx = gsap.quickTo(el, "rotationX", { duration: 0.5, ease: "power3" });
    const ry = gsap.quickTo(el, "rotationY", { duration: 0.5, ease: "power3" });
    const ax = gsap.quickTo(artRef.current, "x", { duration: 0.6, ease: "power3" });
    const ay = gsap.quickTo(artRef.current, "y", { duration: 0.6, ease: "power3" });
    const move = (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      rx(-py * 18); ry(px * 18); ax(px * 18); ay(py * 18);
    };
    const leave = () => { rx(0); ry(0); ax(0); ay(0); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, []);

  const pick = (nw) => {
    if (nw === w) return;
    setW(nw);
    gsap.fromTo(priceRef.current, { yPercent: 60, opacity: 0, rotateX: -80 }, { yPercent: 0, opacity: 1, rotateX: 0, duration: 0.45, ease: "back.out(2)" });
  };

  const add = () => {
    onAdd(product, variant.w, artRef.current);
    setAdded(true);
    setTimeout(() => setAdded(false), 1400);
  };

  return (
    <article className={"card" + (hidden ? " is-hidden" : "")} style={{ order }} data-flip-id={product.id} data-cat={product.cat}>
      <div className="card-media" ref={mediaRef} data-cat={product.cat}>
        {product.badge && <span className="badge">{product.badge}</span>}
        <span className="cat-tag">{CAT_LABEL[product.cat]}</span>
        <div className="card-art" ref={artRef}><FoodArt product={product} /></div>
      </div>
      <div className="card-body">
        <p className="te" lang="te">{product.te}</p>
        <h3>{product.name}</h3>
        <p className="desc">{product.desc}</p>
        <div className="variants" role="radiogroup" aria-label={`${product.name} pack size`}>
          {product.variants.map((v) => (
            <button key={v.w} role="radio" aria-checked={v.w === w} className={"variant" + (v.w === w ? " is-active" : "")} onClick={() => pick(v.w)}>
              {v.w}
            </button>
          ))}
        </div>
        <div className="card-foot">
          <div className="price"><span ref={priceRef}>{formatPrice(variant.p)}</span></div>
          <span className="muted small">incl. taxes</span>
        </div>
        <div className="card-actions">
          <button className={"btn btn-outline" + (added ? " is-added" : "")} onClick={add}>
            {added ? "Added ✓" : (
              <>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2" /></svg>
                Add to Cart
              </>
            )}
          </button>
          <button className="btn btn-primary" onClick={() => onBuy(product, variant.w)}>Buy Now</button>
        </div>
      </div>
    </article>
  );
}
