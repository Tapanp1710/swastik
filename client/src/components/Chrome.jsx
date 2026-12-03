import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useShop } from "../context/ShopContext.jsx";
import { SITE, telHref } from "../config.js";
import { BrandMark } from "./Header.jsx";

export function Toasts() {
  const { toasts, dismissToast } = useShop();
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div className="toast" key={t.id}>
          <span className="toast-icon">✓</span>
          <span className="toast-text">{t.text}</span>
          {t.action && (
            <button className="toast-action" onClick={() => { t.action.onClick(); dismissToast(t.id); }}>{t.action.label}</button>
          )}
        </div>
      ))}
    </div>
  );
}

export function Loader() {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const finish = () => setTimeout(() => setDone(true), 450);
    if (document.readyState === "complete") finish();
    else window.addEventListener("load", finish, { once: true });
    const fallback = setTimeout(() => setDone(true), 3500);
    return () => { clearTimeout(fallback); window.removeEventListener("load", finish); };
  }, []);
  return (
    <div className={"loader" + (done ? " is-done" : "")} aria-hidden="true">
      <div className="loader-jar">
        <svg viewBox="0 0 80 100">
          <rect x="22" y="6" width="36" height="13" rx="3" fill="#F2711C" />
          <path d="M18 22h44c4 0 6 3 6 7v58c0 5-4 9-9 9H21c-5 0-9-4-9-9V29c0-4 2-7 6-7z" fill="#FFF4D6" stroke="#F2B544" strokeWidth="2" />
          <rect className="loader-fill" x="14" y="30" width="52" height="64" rx="6" fill="#F2711C" />
        </svg>
      </div>
      <p className="loader-word">SWASTIK</p>
    </div>
  );
}

export function Footer() {
  const c = SITE.contact;
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <Link className="brand" to="/"><BrandMark /><span className="brand-text">SWASTIK<small>Home Food</small></span></Link>
          <p className="muted">Traditional Telugu snacks, sweets and podis — made at home with love.</p>
        </div>
        <div>
          <h4>Explore</h4>
          <Link to="/#shop">Shop all</Link>
          <Link to="/about">About us</Link>
          <Link to="/about#contact">Contact</Link>
        </div>
        <div>
          <h4>Reach us</h4>
          <a href={telHref(c.phone)}>{c.phone}</a>
          <a href={"mailto:" + c.email}>{c.email}</a>
          <span>{c.address}</span>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} SWASTIK Home Food. All rights reserved.</span>
        <span>Made with ❤ at home.</span>
      </div>
    </footer>
  );
}
