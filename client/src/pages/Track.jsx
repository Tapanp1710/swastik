import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { formatPrice, waHref } from "../config.js";
import { useShop } from "../context/ShopContext.jsx";
import { useMeta } from "../lib/seo.js";
import { fmtDate } from "./Account.jsx";

const STEPS = [["placed", "Order received"], ["paid", "Confirmed"], ["shipped", "Shipped"], ["delivered", "Delivered"]];
const LABEL = { placed: "Order received", paid: "Confirmed · being prepared", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled" };

/* Track an order with the order number + the phone number used at checkout (no account needed). */
export default function Track() {
  useMeta({ title: "Track your order | Norurey", path: "/track", noindex: true });
  useShop().contact; // re-render when the shop's WhatsApp number loads
  const [params] = useSearchParams();
  const [form, setForm] = useState({ orderNumber: params.get("order") || "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setOrder(null);
    if (!/^NOR\d{6,}$/i.test(form.orderNumber.replace(/[\s-]/g, ""))) return setError("Enter the order number from your confirmation, like NOR260001.");
    if (form.phone.replace(/\D/g, "").length < 10) return setError("Enter the 10-digit mobile number used for the order.");
    setBusy(true);
    try { setOrder((await api("/track", { method: "POST", body: form })).order); }
    catch (err) { setError(err.message); }
    setBusy(false);
  };
  const field = (k) => ({ value: form[k], onChange: (e) => setForm((f) => ({ ...f, [k]: e.target.value })) });
  // how far along the steps the order is (pay-later/COD orders go from "received" straight to "shipped")
  const reached = { placed: 0, paid: 1, shipped: 2, delivered: 3 }[order?.status] ?? -1;

  return (
    <div className="auth container">
      <div className="co-panel auth-card track-card">
        <h1>Track your order</h1>
        <form onSubmit={submit} noValidate>
          <label className="field"><span>Order number</span><input {...field("orderNumber")} placeholder="NOR260001" autoCapitalize="characters" spellCheck="false" /></label>
          <label className="field"><span>Mobile number used for the order</span><input {...field("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" /></label>
          {error && <p className="form-msg is-error">{error}</p>}
          <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? "Looking it up…" : "Track order"}</button>
        </form>

        {order && (
          <div className="track-result">
            <header>
              <div><strong>{order.orderNumber}</strong><p className="muted small">{fmtDate(order.createdAt)}</p></div>
              <span className={"status-pill is-" + order.status}>{LABEL[order.status] || order.status}</span>
            </header>
            {order.status !== "cancelled" && (
              <ol className="track-steps">
                {STEPS.map(([key, label], i) => <li key={key} className={i <= reached ? "is-done" : ""}>{label}</li>)}
              </ol>
            )}
            {order.tracking && <p>Courier tracking: <strong>{order.tracking}</strong></p>}
            <ul className="order-items">
              {order.items.map((l) => <li key={l.id + l.w + l.vegan}><span>{l.name} · {l.w}{l.vegan ? " · Vegan" : ""} × {l.qty}</span><span>{formatPrice(l.total)}</span></li>)}
            </ul>
            {order.discount > 0 && <p className="track-total">Coupon {order.coupon} <strong>−{formatPrice(order.discount)}</strong></p>}
            <p className="track-total">Delivery <strong>{order.delivery ? formatPrice(order.delivery) : "free"}</strong></p>
            {order.codFee > 0 && <p className="track-total">Cash on delivery fee <strong>{formatPrice(order.codFee)}</strong></p>}
            <p className="track-total">Total <strong>{formatPrice(order.total)}</strong>{order.payment === "razorpay-cod" ? " · cash on delivery" : order.status === "placed" ? " · payment to be confirmed" : ""}</p>
            {waHref() && <a className="btn btn-outline" href={waHref(`Hi Norurey, about my order ${order.orderNumber}:`)} target="_blank" rel="noopener noreferrer">Ask about this order on WhatsApp</a>}
          </div>
        )}
        <p className="muted small center"><Link to="/#shop">Back to the shop</Link></p>
      </div>
    </div>
  );
}
