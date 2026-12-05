import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useShop } from "../context/ShopContext.jsx";
import { useScroll } from "../context/ScrollContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { SITE } from "../config.js";

/* NORURE brand: onion-slice mark (the "O" of the logo) + wordmark. Used in the header and footer. */
export function Brand() {
  return (
    <Link className="brand" to="/" aria-label={SITE.brand + " home"}>
      <svg className="brand-mark" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="26" r="20" fill="#8C0037" /><g fill="none" stroke="#FFFADA" strokeLinecap="round"><circle cx="24" cy="26" r="15.5" strokeWidth="1.8" /><circle cx="24" cy="26" r="11" strokeWidth="1.5" opacity=".85" /><circle cx="24" cy="26" r="6.5" strokeWidth="1.3" opacity=".7" /><path d="M24 10.5v5M24 36.5v5" strokeWidth="1.5" /></g><path d="M24 21.5c2 2.4 2.9 4 2.9 5.4a2.9 2.9 0 0 1-5.8 0c0-1.4.9-3 2.9-5.4z" fill="#E94584" /><path d="M32.5 9.5C34.5 4.5 40.5 2.2 45 3c-1 5-6.5 9-12.5 6.5z" fill="#2B6A12" /></svg>
      <span className="brand-text">NORURE<small>Telugu Homemade Food</small></span>
    </Link>
  );
}

export default function Header() {
  const { count, openCart, cartBtnRef } = useShop();
  const { scrollY } = useScroll();
  const { enabled: accounts, user } = useAuth();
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
      </nav>
      <div className="header-actions">
        {accounts && (
          <Link to={user ? "/account" : "/login"} className="icon-btn account-btn" aria-label={user ? "My account and orders" : "Sign in"}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></svg>
          </Link>
        )}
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
