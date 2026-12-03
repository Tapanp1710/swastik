import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useShop } from "../context/ShopContext.jsx";
import { useScroll } from "../context/ScrollContext.jsx";
import { gsap } from "../lib/motion.js";

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 40 48" aria-hidden="true">
      <rect x="10" y="2" width="20" height="8" rx="2" fill="#F2711C" />
      <path d="M8 12h24c3 0 4 2 4 4v26c0 3-2 5-5 5H9c-3 0-5-2-5-5V16c0-2 1-4 4-4z" fill="#FFC83D" />
      <rect x="4" y="22" width="32" height="12" fill="#fff" />
      <text x="20" y="31" textAnchor="middle" fontSize="9" fontWeight="800" fill="#D9480F" fontFamily="Fraunces, serif">S</text>
    </svg>
  );
}

export default function Header() {
  const { count, bump, openCart, cartBtnRef, drawerOpen } = useShop();
  const { scrollY } = useScroll();
  const [hidden, setHidden] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const lastY = useRef(0);
  const badgeRef = useRef(null);
  const location = useLocation();

  useEffect(() => {
    const down = scrollY > lastY.current;
    setHidden(scrollY > 320 && down && !drawerOpen && !menuOpen);
    lastY.current = scrollY;
  }, [scrollY, drawerOpen, menuOpen]);

  useEffect(() => { setMenuOpen(false); }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!bump || !badgeRef.current) return;
    setHidden(false);
    gsap.fromTo(badgeRef.current, { scale: 1.9 }, { scale: 1, duration: 0.7, ease: "elastic.out(1, 0.4)" });
  }, [bump]);

  const cls = ["site-header", scrollY > 20 && "is-scrolled", hidden && "is-hidden", menuOpen && "menu-open"].filter(Boolean).join(" ");

  return (
    <header className={cls}>
      <Link className="brand" to="/" aria-label="SWASTIK Home Food home">
        <BrandMark />
        <span className="brand-text">SWASTIK<small>Home Food</small></span>
      </Link>
      <nav className="nav" aria-label="Main">
        <NavLink to="/" end className={({ isActive }) => (isActive && !location.hash ? "is-active" : "")}>Home</NavLink>
        <Link to="/#shop" className={location.hash === "#shop" ? "is-active" : ""}>Shop</Link>
        <NavLink to="/about">About &amp; Contact</NavLink>
      </nav>
      <div className="header-actions">
        <button ref={cartBtnRef} className="cart-btn" aria-label={`Open cart, ${count} items`} onClick={openCart}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2" /><circle cx="10" cy="20" r="1.4" /><circle cx="17" cy="20" r="1.4" /></svg>
          <span ref={badgeRef} className={"cart-count" + (count ? "" : " is-empty")}>{count}</span>
        </button>
        <button className="menu-btn" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
          <span /><span />
        </button>
      </div>
    </header>
  );
}
