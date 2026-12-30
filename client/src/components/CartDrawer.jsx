import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useShop, buyNow } from "../context/ShopContext.jsx";
import { useScroll } from "../context/ScrollContext.jsx";
import { formatPrice } from "../config.js";
import FoodArt from "./FoodArt.jsx";

export function EmptyJar() {
  return (
    <svg viewBox="0 0 80 100" aria-hidden="true">
      <rect x="22" y="8" width="36" height="12" rx="3" fill="#EF0065" />
      <path d="M18 24h44c4 0 6 3 6 7v56c0 5-4 9-9 9H21c-5 0-9-4-9-9V31c0-4 2-7 6-7z" fill="#FFF7EF" stroke="#F77622" strokeWidth="2" />
      <rect x="12" y="46" width="56" height="24" rx="3" fill="#F77622" />
      <text x="40" y="62" textAnchor="middle" fontSize="9" fontWeight="700" fill="#FFD0E5">Norurey</text>
    </svg>
  );
}

/* Vegan reminder (cart + checkout): shown while any sweet in the order isn't vegan yet */
const andList = new Intl.ListFormat("en", { type: "conjunction" });
export function VeganNote({ lines }) {
  const could = lines.filter((l) => l.product.vegan && !l.vegan && !l.stock);
  const names = [...new Set(could.map((l) => l.product.name))];
  if (!names.length) return null;
  const save = Math.max(...could.map((l) => l.veganSave));
  return (
    <p className="vegan-note">
      <strong>Prefer vegan?</strong> {andList.format(names)} can be made without ghee or dairy, {save ? `and ${could.length > 1 ? "cost up to" : "costs"} ${formatPrice(save)} less per pack` : "at the same price"}. Tick <em>Vegan</em> on the item.
    </p>
  );
}
export function VeganSwitch({ line, onChange }) {
  if (!line.product.vegan) return null;
  return (
    <label className="vegan-pick vegan-switch">
      <input type="checkbox" checked={line.vegan} onChange={(e) => onChange(e.target.checked)} /> Vegan{line.veganSave > 0 && <b>{formatPrice(line.veganSave)} less</b>}
    </label>
  );
}

/* Coupon code in the cart: tap to copy it */
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* blocked or missing (some in-app browsers): use the older way */ }
  const back = document.activeElement, box = document.createElement("textarea");
  box.value = text; box.readOnly = true; box.style.cssText = "position:fixed;top:0;opacity:0";
  document.body.append(box);
  box.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { /* not supported */ }
  box.remove();
  back?.focus?.({ preventScroll: true });
  return ok;
}
function CopyCode({ code }) {
  const [state, setState] = useState("");
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    setState(await copyText(code) ? "Copied" : "Failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState(""), 2000);
  };
  return (
    <button type="button" className={"offer-copy" + (state === "Copied" ? " is-copied" : "")} onClick={copy} aria-label={`Copy code ${code}`}>
      <strong>{code}</strong><span aria-hidden="true">{state || "Copy"}</span>
      <span className="sr-only" role="status">{state && `${code}: ${state}`}</span>
    </button>
  );
}

export default function CartDrawer() {
  const { drawerOpen, closeCart, lines, count, totals, setQty, setVegan, remove, shipping, shopConfig } = useShop();
  const { stop, start } = useScroll();
  const ref = useRef(null);
  const navigate = useNavigate();
  const t = totals(lines);

  useEffect(() => {
    document.body.classList.toggle("drawer-open", drawerOpen);
    if (drawerOpen) { stop(); ref.current?.focus(); } else start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerOpen]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") closeCart(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeCart]);

  const checkout = () => { buyNow.clear(); closeCart(); navigate("/checkout"); };
  const freeDelivery = !shipping.fee || t.subtotal >= shipping.freeAbove;   // a ₹0 charge means it's always free
  const pct = freeDelivery ? 100 : (t.subtotal / shipping.freeAbove) * 100;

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
            {freeDelivery
              ? <>Delivery is <strong>free</strong> on this order.</>
              : <>Add <strong>{formatPrice(shipping.freeAbove - t.subtotal)}</strong> more for free delivery</>}
          </p>
          <div className="ship-bar"><span style={{ width: pct + "%" }} /></div>
        </div>
        <VeganNote lines={lines} />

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
                <p className="muted small">{l.w} · {formatPrice(l.unit)}</p>
                {l.stock ? <span className="status-pill is-cancelled">{l.stock}</span> : <>
                  <VeganSwitch line={l} onChange={(on) => setVegan(l.key, on)} />
                  <div className="qty">
                    <button onClick={() => setQty(l.key, l.qty - 1)} aria-label="Decrease quantity">−</button>
                    <span>{l.qty}</span>
                    <button onClick={() => setQty(l.key, l.qty + 1)} aria-label="Increase quantity">+</button>
                  </div>
                </>}
              </div>
              <div className="cart-right">
                {!l.stock && <strong>{formatPrice(l.total)}</strong>}
                <button className="link-btn" onClick={() => remove(l.key)}>Remove</button>
              </div>
            </div>
          ))}
        </div>

        <footer className="drawer-foot">
          <div className="row"><span>Subtotal</span><strong>{formatPrice(t.subtotal)}</strong></div>
          {lines.length > 0 && shopConfig.offers.length > 0 && (
            <ul className="offers">{shopConfig.offers.map((o) => <li key={o.code}><CopyCode code={o.code} /><span>{o.label}</span></li>)}</ul>
          )}
          <p className="muted small">{shopConfig.offers.length > 0 ? "Paste your coupon at checkout. " : ""}Delivery calculated at checkout.</p>
          <button className="btn btn-primary btn-block" disabled={lines.every((l) => l.stock)} onClick={checkout}>Checkout securely</button>
        </footer>
      </aside>
    </>
  );
}
