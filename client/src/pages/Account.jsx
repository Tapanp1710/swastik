import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useMeta } from "../lib/seo.js";
import { api } from "../lib/api.js";
import { formatPrice, waHref } from "../config.js";
import { useShop } from "../context/ShopContext.jsx";
import { ADMIN_PATH } from "../adminPath.js";

export const STATUS = {
  pending: "Awaiting payment", failed: "Payment failed", placed: "Order received", paid: "Confirmed · preparing",
  shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled"
};
export const fmtDate = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

export default function Account() {
  useMeta({ title: "My orders | Norurey", path: "/account", noindex: true });
  const { enabled, loading, user, phone, me, signOut } = useAuth();
  const [orders, setOrders] = useState(null);
  useShop().contact; // re-render when the shop's WhatsApp number loads
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) api("/me/orders").then((d) => setOrders(d.orders)).catch((e) => setError(e.message));
  }, [user]);

  if (!enabled) return <Navigate to="/login" replace />;
  if (loading) return <div className="auth container"><p className="muted center">Loading…</p></div>;
  if (!user) return <Navigate to="/login?next=/account" replace />;

  return (
    <div className="account container">
      <div className="account-head">
        <div>
          <h1 className="section-title">My orders</h1>
          <p className="muted">Signed in as +91 {phone}</p>
        </div>
        <div className="hero-ctas">
          {me?.isAdmin && <Link to={ADMIN_PATH} className="btn btn-primary">Admin portal</Link>}
          <button className="btn btn-outline" onClick={signOut}>Sign out</button>
        </div>
      </div>

      {error && <p className="form-msg is-error">{error}</p>}
      {!orders && !error && <p className="muted">Loading your orders…</p>}
      {orders?.length === 0 && (
        <div className="co-panel center">
          <p>No orders on this number yet.</p>
          <Link to="/#shop" className="btn btn-primary">Go to the shop</Link>
        </div>
      )}
      <div className="order-list">
        {orders?.map((o) => (
          <article className="co-panel order-card" key={o.id}>
            <header>
              <div><strong>{o.orderNumber}</strong><p className="muted small">{fmtDate(o.createdAt)}</p></div>
              <span className={"status-pill is-" + o.status}>{STATUS[o.status] || o.status}</span>
            </header>
            <ul className="order-items">
              {o.items.map((l) => <li key={l.id + l.w + l.vegan}><span>{l.name} · {l.w}{l.vegan ? " · Vegan" : ""} × {l.qty}</span><span>{formatPrice(l.total)}</span></li>)}
            </ul>
            <footer>
              <span>Total <strong>{formatPrice(o.total)}</strong>{o.codFee > 0 && <small className="muted"> · incl. {formatPrice(o.codFee)} COD fee, pay on delivery</small>}</span>
              {o.tracking && <span className="small">Tracking: <strong>{o.tracking}</strong></span>}
              {waHref() && <a className="link-btn" href={waHref(`Hi Norurey, about my order ${o.orderNumber}:`)} target="_blank" rel="noopener noreferrer">Ask about this order</a>}
            </footer>
          </article>
        ))}
      </div>
    </div>
  );
}
