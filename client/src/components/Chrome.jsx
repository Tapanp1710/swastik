import { Link } from "react-router-dom";
import { useShop } from "../context/ShopContext.jsx";
import { SITE, telHref, waHref } from "../config.js";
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
  const { contact: c } = useShop();
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <Brand footer />
          <p className="footer-line">Authentic Telugu snacks, sweets and podis, <em>made at home in Hyderabad.</em></p>
        </div>
        <div>
          <h4>Explore</h4>
          <Link to="/#shop">Shop all</Link>
          <Link to="/about">About us</Link>
          <Link to="/about#contact">Contact</Link>
          <Link to="/track">Track your order</Link>
        </div>
        <div>
          <h4>Reach us</h4>
          {c.phone && <a href={telHref(c.phone)}>{c.phone}</a>}
          {waHref() && <a href={waHref("Hi Norurey!")} target="_blank" rel="noopener noreferrer">WhatsApp us</a>}
          {c.email && <a href={"mailto:" + c.email}>{c.email}</a>}
          <span>{c.address}</span>
        </div>
        <div>
          <h4>Policies</h4>
          <Link to="/terms">Terms &amp; conditions</Link>
          <Link to="/privacy">Privacy policy</Link>
          <Link to="/refunds">Cancellation &amp; refunds</Link>
          <Link to="/shipping">Shipping &amp; delivery</Link>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} {SITE.brand} · run by Kolanu Nithin Reddy</span>
        <span>{SITE.tagline}</span>
      </div>
    </footer>
  );
}
