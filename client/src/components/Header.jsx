import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useShop } from "../context/ShopContext.jsx";
import { useScroll } from "../context/ScrollContext.jsx";
import { SITE } from "../config.js";

/* Norurey badge logo (public/logo.webp, made from the brand artwork): orange scalloped badge, kolam, pink lettering.
   It reads well on both the cream header and the dark footer. */
export function Brand({ footer = false }) {
  return (
    <Link className="brand" to="/" aria-label={SITE.brand + " home"}>
      <img className="brand-logo" src={footer ? "/logo-lg.webp" : "/logo.webp"} alt={SITE.brand} width="211" height="160" />
      <small className="brand-tag">Telugu Homemade Food</small>
    </Link>
  );
}

export default function Header() {
  const { count, openCart, cartBtnRef } = useShop();
  const { scrollY } = useScroll();

  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => { setMenuOpen(false); }, [location.pathname, location.hash]);

  const cls = ["site-header", scrollY > 20 && "is-scrolled", menuOpen && "menu-open"].filter(Boolean).join(" ");

  return (
    <header className={cls}>
      <Brand />
      <nav className="nav" aria-label="Main">
        <NavLink to="/" end className={({ isActive }) => (isActive && !location.hash ? "is-active" : "")}>Home</NavLink>
        <Link to="/#shop" className={location.hash === "#shop" ? "is-active" : ""}>Shop</Link>
        <NavLink to="/about">About</NavLink>
        <NavLink to="/track">Track order</NavLink>
      </nav>
      <div className="header-actions">
        <Link to="/track" className="icon-btn account-btn" aria-label="Track your order" title="Track your order">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" /><circle cx="7" cy="18" r="1.8" /><circle cx="17" cy="18" r="1.8" /></svg>
        </Link>
        <button ref={cartBtnRef} className="cart-btn" aria-label={`Open cart, ${count} items`} onClick={openCart}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2" /><circle cx="10" cy="20" r="1.4" /><circle cx="17" cy="20" r="1.4" /></svg>
          <span className={"cart-count" + (count ? "" : " is-empty")}>{count}</span>
        </button>
        <button className="menu-btn" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
          <span /><span />
        </button>
      </div>
    </header>
  );
}
