import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useMeta } from "../lib/seo.js";
import { api } from "../lib/api.js";
import { formatPrice, waHref } from "../config.js";
import { useShop } from "../context/ShopContext.jsx";
import { supabase } from "../lib/supabase.js";
import { ADMIN_PATH } from "../adminPath.js";

export const STATUS = {
  pending: "Awaiting payment", failed: "Payment failed", placed: "Order received", paid: "Confirmed · preparing",
  shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled"
};
// a little fun beside each order's status
const STATUS_LINE = {
  placed: "Being made with love, care and strict supervision from ammamma.",
  paid: "Being made with love, care and strict supervision from ammamma.",
  shipped: "Your snacks have left home. They promised to call when they reach.",
  delivered: "It's home! Hide the box before the family finds it.",
  cancelled: "This one got away. The laddus are a little heartbroken."
};
// how the order is paid for, in plain words
const payLabel = (o) => (o.payment === "razorpay-cod" ? ["Cash on delivery", "is-cod"]
  : o.paidAt ? ["Prepaid · paid online", "is-prepaid"] : ["Payment to be confirmed", ""]);
const charges = (o) => {
  const extra = [o.delivery > 0 && `${formatPrice(o.delivery)} delivery`, o.codFee > 0 && `${formatPrice(o.codFee)} COD fee`].filter(Boolean).join(" + ");
  return [extra && `incl. ${extra}`, o.discount > 0 && `${formatPrice(o.discount)} off with ${o.coupon}`].filter(Boolean).join(" · ");
};
export const fmtDate = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

// Google sends people back here with the reason in the address when a login didn't work
const loginFailed = () => /[?#&]error=/.test(window.location.search + window.location.hash);

function GoogleLogin() {
  const [failed] = useState(loginFailed);
  const [error, setError] = useState(failed ? "The login didn't go through. Please try again." : "");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setError(""); setBusy(true);
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: "google", options: { redirectTo: window.location.origin + "/account", queryParams: { prompt: "select_account" } }
    });
    if (err) { setBusy(false); setError("Couldn't open Google. Please try again."); }   // otherwise the browser is on its way to Google
  };
  return (
    <div className="auth container">
      <div className="co-panel auth-card">
        <h1>Log in</h1>
        <p className="muted">See your orders in one place. New here? This creates your account too.</p>
        {error && <p className="form-msg is-error" role="alert">{error}</p>}
        <button className="btn btn-block btn-lg google-btn" onClick={go} disabled={busy}>
          <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>
          {busy ? "Opening Google…" : "Continue with Google"}
        </button>
        <p className="muted small">You can also order without logging in. Already ordered as a guest? <Link to="/track">Track your order</Link></p>
        <p className="muted small">By continuing you agree to our <Link to="/terms">terms</Link> and <Link to="/privacy">privacy policy</Link>.</p>
      </div>
    </div>
  );
}

// Name and phone: asked once after the first login, changeable later
function Details({ customer, onSaved, onCancel }) {
  const [form, setForm] = useState({ name: customer.name, phone: customer.phone });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = (k) => ({ value: form[k], onChange: (e) => setForm((f) => ({ ...f, [k]: e.target.value })) });
  const save = async (e) => {
    e.preventDefault();
    setError(""); setBusy(true);
    try { onSaved((await api("/me", { method: "PUT", body: form })).customer); }
    catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <form className="co-panel account-details" onSubmit={save} noValidate>
      <h2>{customer.phone ? "Your details" : "One last thing: your phone number"}</h2>
      {!customer.phone && <p className="muted">So we can reach you about your orders. We only ask once.</p>}
      <div className="field-row">
        <label className="field"><span>Name</span><input {...field("name")} autoComplete="name" maxLength={80} /></label>
        <label className="field"><span>Mobile number</span><input {...field("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" /></label>
      </div>
      {error && <p className="form-msg is-error" role="alert">{error}</p>}
      <div className="hero-ctas">
        <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        {onCancel && <button type="button" className="btn btn-outline" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

export default function Account() {
  useMeta({ title: "My account | Norurey", path: "/account", noindex: true });
  const { enabled, loading, user, me, setCustomer, signOut } = useAuth();
  const { shopConfig: { customerLogin } } = useShop(); // also re-renders when the shop's WhatsApp number loads
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    setOrders(null);
    if (!user) return;
    const load = () => api("/me/orders").then((d) => { setOrders(d.orders); setError(""); }).catch((e) => setError(e.message));
    load();
    // coming back to this tab shows the latest status (shipped, delivered…) without a refresh
    const onShow = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [user?.id]);

  if (!enabled || (!user && customerLogin === false)) return <Navigate to="/track" replace />;   // customer login isn't switched on
  if (loading || (!user && customerLogin === undefined)) return <div className="auth container"><p className="muted center">Loading…</p></div>;
  if (!user) return <GoogleLogin />;
  const c = me?.customer;
  const firstName = c?.name.trim().split(/\s+/)[0];

  return (
    <div className="account container">
      <div className="account-head">
        <div>
          <h1 className="section-title">{firstName ? `Hello, ${firstName}` : "My account"}</h1>
          {c && <p className="muted">Customer ID <strong>{c.number}</strong> · {c.email}{c.phone && <> · {c.phone} <button className="link-btn" onClick={() => setEditing(true)}>Edit</button></>}</p>}
          {!c && <p className="muted">{user.email}</p>}
        </div>
        <div className="hero-ctas">
          {me?.isAdmin && <Link to={ADMIN_PATH} className="btn btn-primary">Admin portal</Link>}
          <button className="btn btn-outline" onClick={signOut}>Log out</button>
        </div>
      </div>

      {c && (editing || !c.phone) && <Details customer={c} onSaved={(saved) => { setCustomer(saved); setEditing(false); }} onCancel={editing ? () => setEditing(false) : null} />}

      <h2 className="account-orders">My orders</h2>
      {error && <p className="form-msg is-error">{error}</p>}
      {!orders && !error && <p className="muted">Loading your orders…</p>}
      {orders?.length === 0 && (
        <div className="co-panel center no-orders">
          <h3>{firstName ? `${firstName}, are you not hungry?` : "Are you not hungry?"}</h3>
          <p>No orders yet! This page is emptier than a laddu box after the relatives leave.</p>
          <Link to="/#shop" className="btn btn-primary">Go to the shop</Link>
        </div>
      )}
      <div className="order-list">
        {orders?.map((o) => (
          <article className="co-panel order-card" key={o.id}>
            <header>
              <div><strong>{o.orderNumber}</strong><p className="muted small">{fmtDate(o.createdAt)}</p></div>
              <div className="order-pills">
                <span className={"pay-pill " + payLabel(o)[1]}>{payLabel(o)[0]}</span>
                <span className={"status-pill is-" + o.status}>{STATUS[o.status] || o.status}</span>
              </div>
            </header>
            {STATUS_LINE[o.status] && <p className="order-line">{STATUS_LINE[o.status]}</p>}
            <ul className="order-items">
              {o.items.map((l) => <li key={l.id + l.w + l.vegan}><span>{l.name} · {l.w}{l.vegan ? " · Vegan" : ""} × {l.qty}</span><span>{formatPrice(l.total)}</span></li>)}
            </ul>
            <footer>
              <span>Total <strong>{formatPrice(o.total)}</strong>{charges(o) && <small className="muted"> · {charges(o)}</small>}</span>
              {o.tracking && <span className="small">Tracking: <strong>{o.tracking}</strong></span>}
              {waHref() && <a className="link-btn" href={waHref(`Hi Norurey, about my order ${o.orderNumber}:`)} target="_blank" rel="noopener noreferrer">Ask about this order</a>}
            </footer>
          </article>
        ))}
      </div>
    </div>
  );
}
