import { Link } from "react-router-dom";
import { useShop } from "../context/ShopContext.jsx";
import { SITE, telHref } from "../config.js";
import { Brand } from "./Header.jsx";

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

export function Footer() {
  const c = SITE.contact;
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <Brand light />
          <p className="muted">Authentic Telugu snacks, sweets and podis, made at home in Hyderabad.</p>
        </div>
        <div>
          <h4>Explore</h4>
          <Link to="/#shop">Shop all</Link>
          <Link to="/about">About us</Link>
          <Link to="/about#contact">Contact</Link>
          <Link to="/account">My orders</Link>
        </div>
        <div>
          <h4>Reach us</h4>
          <a href={telHref(c.phone)}>{c.phone}</a>
          <a href={"mailto:" + c.email}>{c.email}</a>
          <span>{c.address}</span>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} {SITE.brand}</span>
        <span>{SITE.tagline}</span>
      </div>
    </footer>
  );
}
