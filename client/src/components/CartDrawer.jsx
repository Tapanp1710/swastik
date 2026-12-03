import { useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useShop, buyNow } from "../context/ShopContext.jsx";
import { useScroll } from "../context/ScrollContext.jsx";
import { formatPrice } from "../config.js";
import { gsap, reduceMotion } from "../lib/motion.js";
import FoodArt from "./FoodArt.jsx";

export function EmptyJar() {
  return (
    <svg viewBox="0 0 80 100" aria-hidden="true">
      <rect x="22" y="8" width="36" height="12" rx="3" fill="#8C0037" />
      <path d="M18 24h44c4 0 6 3 6 7v56c0 5-4 9-9 9H21c-5 0-9-4-9-9V31c0-4 2-7 6-7z" fill="#FFFADA" stroke="#EF9300" strokeWidth="2" />
      <rect x="12" y="46" width="56" height="24" rx="3" fill="#FFCD7C" />
      <text x="40" y="62" textAnchor="middle" fontSize="9" fontWeight="700" fill="#8C0037">SWASTIK</text>
    </svg>
  );
}

export default function CartDrawer() {
  const { drawerOpen, closeCart, lines, count, totals, setQty, remove, shipping } = useShop();
  const { stop, start } = useScroll();
  const ref = useRef(null);
  const navigate = useNavigate();
  const t = totals(lines);

  useEffect(() => {
    document.body.classList.toggle("drawer-open", drawerOpen);
    if (drawerOpen) {
      stop();
      ref.current?.focus();
      if (!reduceMotion()) {
        gsap.fromTo(ref.current.querySelectorAll(".cart-line"), { x: 40, opacity: 0 },
          { x: 0, opacity: 1, stagger: 0.05, duration: 0.5, ease: "power3.out", delay: 0.15 });
      }
    } else start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerOpen]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") closeCart(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeCart]);

  const removeLine = (e, key) => {
    const row = e.currentTarget.closest(".cart-line");
    if (reduceMotion() || !row) return remove(key);
    gsap.to(row, { x: 60, opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, duration: 0.35, onComplete: () => remove(key) });
  };

  const checkout = () => { buyNow.clear(); closeCart(); navigate("/checkout"); };
  const pct = Math.min(100, (t.subtotal / shipping.freeAbove) * 100);

  return (
    <>
      <div className="drawer-overlay" onClick={closeCart} />
      <aside ref={ref} className="cart-drawer" aria-label="Shopping cart" aria-hidden={!drawerOpen} tabIndex={-1}>
        <header className="drawer-head">
          <h3>Your cart {count > 0 && <span className="drawer-count">({count})</span>}</h3>
          <button className="icon-btn" onClick={closeCart} aria-label="Close cart">
            <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>

        <div className="ship-meter">
          <p className="ship-text">
            {t.subtotal >= shipping.freeAbove
              ? <>Delivery is <strong>free</strong> on this order.</>
              : <>Add <strong>{formatPrice(shipping.freeAbove - t.subtotal)}</strong> more for free delivery</>}
          </p>
          <div className="ship-bar"><span style={{ width: pct + "%" }} /></div>
        </div>

        <div className="cart-lines">
          {lines.length === 0 ? (
            <div className="cart-empty">
              <div className="cart-empty-art"><EmptyJar /></div>
              <p><strong>Your cart is empty</strong></p>
              <p className="muted">Add something from the shop.</p>
              <Link to="/#shop" className="btn btn-outline" onClick={closeCart}>Start shopping</Link>
            </div>
          ) : lines.map((l) => (
            <div className="cart-line" key={l.key}>
              <div className="cart-thumb"><FoodArt product={l.product} /></div>
              <div className="cart-info">
                <p className="cart-name">{l.product.name}</p>
                <p className="muted small">{l.w}{l.vegan && <> · <span className="vegan-tag">Vegan</span></>} · {formatPrice(l.unit)}</p>
                <div className="qty">
                  <button onClick={() => setQty(l.key, l.qty - 1)} aria-label="Decrease quantity">−</button>
                  <span>{l.qty}</span>
                  <button onClick={() => setQty(l.key, l.qty + 1)} aria-label="Increase quantity">+</button>
                </div>
              </div>
              <div className="cart-right">
                <strong>{formatPrice(l.total)}</strong>
                <button className="link-btn" onClick={(e) => removeLine(e, l.key)}>Remove</button>
              </div>
            </div>
          ))}
        </div>

        <footer className="drawer-foot">
          <div className="row"><span>Subtotal</span><strong>{formatPrice(t.subtotal)}</strong></div>
          <p className="muted small">Delivery calculated at checkout.</p>
          <button className="btn btn-primary btn-block" disabled={!lines.length} onClick={checkout}>Checkout securely</button>
        </footer>
      </aside>
    </>
  );
}
