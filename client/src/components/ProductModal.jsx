import { useEffect, useRef, useState } from "react";
import { formatPrice, packPrice, STOCK_LABEL } from "../config.js";
import { useScroll } from "../context/ScrollContext.jsx";
import FoodArt from "./FoodArt.jsx";

// the same promises the home page makes in its "Made at home" section
const PROMISES = ["Made by hand in small batches", "No preservatives", "Packed the week it's made"];

/* Quick view: a pop-up (centred on laptops, a bottom sheet on phones) with the item's photos,
   details and options. Closes with the X, Escape or a click on the backdrop. */
export default function ProductModal({ product, preferVegan = false, onClose, onAdd, onBuy }) {
  const { stop, start } = useScroll();
  const [w, setW] = useState(product.variants[0].w);
  const [vegan, setVegan] = useState(preferVegan && product.vegan); // shop's Vegan toggle on: start ticked
  const [qty, setQty] = useState(1);
  const [slide, setSlide] = useState(0);
  const card = useRef(null);
  const track = useRef(null);
  const closeBtn = useRef(null);
  const images = [product.image, ...(product.gallery || [])].filter(Boolean);
  const variant = product.variants.find((v) => v.w === w) || product.variants[0];

  const save = variant.p - packPrice(variant, true);
  const stock = STOCK_LABEL[product.status];

  useEffect(() => {
    const opener = document.activeElement;
    stop();
    closeBtn.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); start(); opener?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // keep Tab inside the pop-up
  const trapFocus = (e) => {
    if (e.key !== "Tab") return;
    const els = card.current.querySelectorAll("button, input");
    const first = els[0], last = els[els.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  const show = (i) => track.current.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" });

  return (
    <div className="modal pm-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={card} className="modal-card pm" role="dialog" aria-modal="true" aria-labelledby="pm-title" onKeyDown={trapFocus}>
        <button ref={closeBtn} type="button" className="icon-btn pm-close" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>

        <div className="pm-gallery" data-cat={product.cat}>
          {stock && <span className="badge">{stock}</span>}
          {product.veganTag && <span className="vegan-tag">Vegan</span>}
          {images.length ? (
            <div ref={track} className="pm-track" onScroll={(e) => setSlide(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
              {images.map((src, i) => <img key={src} src={src} alt={i ? `${product.name}, photo ${i + 1}` : product.name} />)}
            </div>
          ) : <div className="pm-art"><FoodArt product={product} /></div>}
          {images.length > 1 && (
            <div className="pm-thumbs">
              {images.map((src, i) => (
                <button key={src} type="button" className={"pm-thumb" + (i === slide ? " is-active" : "")} onClick={() => show(i)} aria-label={`Show photo ${i + 1}`}>
                  <img src={src} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pm-info">
          <div className="name-row">
            <div>
              <p className="te" lang="te">{product.te}</p>
              <h2 id="pm-title">{product.name}</h2>
            </div>
            {product.badge && <span className="name-tag">{product.badge}</span>}
          </div>
          <p className="pm-desc">{product.desc}</p>
          {product.about && <p className="pm-about">{product.about}</p>}
          <ul className="pm-promises">{PROMISES.map((t) => <li key={t}>{t}</li>)}</ul>

          <p className="pm-label">Pack size</p>
          <div className="variants" role="radiogroup" aria-label={`${product.name} pack size`}>
            {product.variants.map((v) => (
              <button key={v.w} type="button" role="radio" aria-checked={v.w === w} className={"variant" + (v.w === w ? " is-active" : "")} onClick={() => setW(v.w)}>
                {v.w} · {formatPrice(packPrice(v, vegan))}
              </button>
            ))}
          </div>
          {product.vegan && (
            <label className="vegan-pick">
              <input type="checkbox" checked={vegan} onChange={(e) => setVegan(e.target.checked)} />
              Vegan{save > 0 && <b>{formatPrice(save)} less</b>} <span>no ghee or dairy</span>
            </label>
          )}

          <div className="pm-total">
            {!stock && (
              <div className="qty">
                <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity">−</button>
                <span>{qty}</span>
                <button type="button" onClick={() => setQty((q) => Math.min(99, q + 1))} aria-label="Increase quantity">+</button>
              </div>
            )}
            <p className="price">{formatPrice(packPrice(variant, vegan) * qty)}</p>
          </div>
          {stock ? <p className="stock-note">{stock}</p> : (
            <div className="card-actions">
              <button type="button" className="btn btn-outline" onClick={() => onAdd(product, variant.w, vegan, qty)}>Add to cart</button>
              <button type="button" className="btn btn-primary" onClick={() => onBuy(product, variant.w, vegan, qty)}>Buy now</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
