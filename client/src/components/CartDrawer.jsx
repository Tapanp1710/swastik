import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useShop, buyNow } from "../context/ShopContext.jsx";
import { useScroll } from "../context/ScrollContext.jsx";
import { formatPrice } from "../config.js";
import FoodArt from "./FoodArt.jsx";

export // An empty woven basket in the brand colours, with a pink cloth over the rim
const EmptyBasket = () => (
  <svg viewBox="0 0 200 172" aria-hidden="true">
    <defs>
      <pattern id="basket-weave" width="24" height="18" patternUnits="userSpaceOnUse">
        <rect width="24" height="18" fill="#C9500A" />
        <rect x=".8" y=".8" width="14" height="7.4" rx="3.2" fill="#F77622" /><rect x="16.4" y=".8" width="6.8" height="7.4" rx="2.4" fill="#FFA45C" />
        <rect x="12.8" y="9.8" width="14" height="7.4" rx="3.2" fill="#F77622" /><rect x="-11.2" y="9.8" width="14" height="7.4" rx="3.2" fill="#F77622" /><rect x="4.4" y="9.8" width="6.8" height="7.4" rx="2.4" fill="#FFA45C" />
      </pattern>
    </defs>
    <ellipse cx="100" cy="163" rx="62" ry="6" fill="#860024" opacity=".14" />
    <path d="M36 78C36 -16 164 -16 164 78" fill="none" stroke="#860024" strokeWidth="10" strokeLinecap="round" />
    <path d="M36 78C36 -16 164 -16 164 78" fill="none" stroke="#FFD0E5" strokeWidth="4" strokeDasharray="7 8" />
    <path d="M26 80L43 146Q46 160 60 160H140Q154 160 157 146L174 80Z" fill="url(#basket-weave)" />
    <path d="M42.5 143L43 146Q46 160 60 160H140Q154 160 157 146L157.5 143Q100 153 42.5 143Z" fill="#860024" />
    <ellipse cx="100" cy="80" rx="74" ry="17" fill="#4A0218" />
    <path d="M36 84Q100 62 164 84Q140 97 100 97T36 84Z" fill="#860024" opacity=".55" />
    <path d="M46 91.6 L52 92.9 L58 94.0 L64 94.9 L70 95.5 L76 96.1 L82 96.5 L88 96.8 L94 96.9 L100 97.0 L106 96.9 L112 96.8 L118 96.5 L124 96.1 L130 95.5 L136 94.9 L142 94.0 L148 92.9 L154 91.6 L154 102.6 Q145 121.5 136 111.9 Q127 123.8 118 113.5 Q109 124.9 100 114.0 Q91 124.9 82 113.5 Q73 123.8 64 111.9 Q55 121.5 46 102.6 Z" fill="#FFD0E5" stroke="#EC0868" strokeWidth="1.6" strokeLinejoin="round" />
    <g fill="#F77622"><circle cx="55" cy="106.5" r="2.3" /><circle cx="73" cy="108.8" r="2.3" /><circle cx="91" cy="109.9" r="2.3" /><circle cx="109" cy="109.9" r="2.3" /><circle cx="127" cy="108.8" r="2.3" /><circle cx="145" cy="106.5" r="2.3" /></g>
    <ellipse cx="100" cy="80" rx="74" ry="17" fill="none" stroke="#860024" strokeWidth="6" />
    <ellipse cx="100" cy="80" rx="74" ry="17" fill="none" stroke="#FFB52E" strokeWidth="1.8" strokeDasharray="5 6" />
  </svg>
);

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
              <div className="cart-empty-art"><EmptyBasket /></div>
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
