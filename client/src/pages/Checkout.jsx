import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useShop, buyNow } from "../context/ShopContext.jsx";
import { api, loadRazorpay } from "../lib/api.js";
import { formatPrice, SITE, waHref } from "../config.js";
import FoodArt from "../components/FoodArt.jsx";
import { VeganNote, VeganSwitch } from "../components/CartDrawer.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const EMPTY = { name: "", phone: "", email: "", address: "", city: "", pincode: "", notes: "" };

export default function Checkout() {
  const { lines: cartLines, expand, totals, clear, setVegan } = useShop();
  const [params] = useSearchParams();
  const isBuyNow = params.get("buy") === "1";
  const [buyRev, setBuyRev] = useState(0); // re-read the Buy Now item after switching it to/from vegan
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const buyItem = useMemo(() => (isBuyNow ? buyNow.get() : null), [isBuyNow, buyRev]);
  const lines = useMemo(() => (buyItem ? expand([buyItem]) : cartLines), [buyItem, cartLines, expand]);
  const t = totals(lines);
  const switchVegan = (l, on) => {
    if (buyItem) { buyNow.set(l.id, l.w, l.qty, on); setBuyRev((n) => n + 1); }
    else setVegan(l.key, on);
  };
  const navigate = useNavigate();
  // X: back to the shop list
  const closeX = (
    <button type="button" className="icon-btn co-close" onClick={() => navigate("/#shop")} aria-label="Close checkout">
      <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
  );

  const { enabled: accounts, user, phone: myPhone } = useAuth();
  const [form, setForm] = useState(() => {
    try { return { ...EMPTY, ...JSON.parse(localStorage.getItem("swastik_customer") || "{}") }; } catch { return EMPTY; }
  });
  // signed in with OTP: fill in the verified number if the field is empty
  useEffect(() => { if (myPhone) setForm((f) => (f.phone ? f : { ...f, phone: myPhone })); }, [myPhone]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [demo, setDemo] = useState(null);   // pending demo-payment order
  const [done, setDone] = useState(null);   // confirmed order

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const validate = () => {
    const e = {};
    const phone = form.phone.replace(/[\s-]/g, "").replace(/^(\+91|91)(?=\d{10}$)/, "");
    if (form.name.trim().length < 2) e.name = "Please enter your name";
    if (!/^[6-9]\d{9}$/.test(phone)) e.phone = "Enter a valid 10-digit mobile number";
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = "Enter a valid email";
    if (form.address.trim().length < 8) e.address = "Enter your full address";
    if (!/^\d{6}$/.test(form.pincode.trim())) e.pincode = "Enter a 6-digit pincode";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const finish = (order) => {
    setDone(order);
    setDemo(null);
    if (buyItem) buyNow.clear(); else clear();
    window.scrollTo(0, 0);
  };

  const pay = async (e) => {
    e.preventDefault();
    setError("");
    if (!lines.length || !validate()) return;
    try { localStorage.setItem("swastik_customer", JSON.stringify({ ...form, notes: "" })); } catch { /* ignore */ }
    setBusy(true);
    try {
      const res = await api("/orders", {
        method: "POST",
        body: { items: lines.map((l) => ({ id: l.id, w: l.w, qty: l.qty, vegan: l.vegan })), customer: form }
      });

      if (res.payment.mode === "razorpay") {
        const Razorpay = await loadRazorpay();
        const rzp = new Razorpay({
          key: res.payment.keyId,
          amount: res.payment.amount,
          currency: res.payment.currency,
          order_id: res.payment.orderId,
          name: SITE.brand,
          description: "Order " + res.order.orderNumber,
          prefill: res.payment.prefill,
          theme: { color: "#8C0037" },
          handler: async (resp) => {
            try {
              const v = await api("/payments/verify", { method: "POST", body: { orderId: res.order.id, ...resp } });
              finish(v.order);
            } catch (err) { setError(err.message); }
          },
          modal: { ondismiss: () => setBusy(false) }
        });
        rzp.on("payment.failed", (r) => setError(r?.error?.description || "Payment failed. Please try again."));
        rzp.open();
      } else {
        setDemo(res.order);
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const confirmDemo = async () => {
    try {
      const v = await api("/payments/demo-confirm", { method: "POST", body: { orderId: demo.id } });
      finish(v.order);
    } catch (err) { setError(err.message); setDemo(null); }
    setBusy(false);
  };

  /* ---------- success ---------- */
  if (done) {
    const msg = `Hi SWASTIK Home Food! My order ${done.orderNumber} (${formatPrice(done.total)}) is placed.`;
    return (
      <div className="checkout container">
        {closeX}
        <div className="success-card co-panel">
          <svg className="tick" viewBox="0 0 52 52" aria-hidden="true">
            <circle cx="26" cy="26" r="24" fill="#EF9300" />
            <path className="tick-path" d="M15 27l7 7 15-16" fill="none" stroke="#8C0037" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="60" />
          </svg>
          <h1>Thank you, {done.customerName.split(" ")[0]}!</h1>
          <p className="lead">Your order <strong>{done.orderNumber}</strong> is confirmed. We'll confirm on WhatsApp or phone before it ships.</p>
          <div className="success-lines">
            {done.items.map((l) => (
              <div className="row" key={l.id + l.w + l.vegan}><span>{l.name} · {l.w}{l.vegan ? " · Vegan" : ""} × {l.qty}</span><span>{formatPrice(l.total)}</span></div>
            ))}
            <div className="row total"><span>Total paid</span><strong>{formatPrice(done.total)}</strong></div>
          </div>
          {accounts && (
            <p className="muted small">
              {user ? <>Track it any time in <Link to="/account">My orders</Link>.</> : <>Track it any time: <Link to="/login?next=/account">sign in with your mobile number</Link>.</>}
            </p>
          )}
          <div className="hero-ctas center">
            <Link to="/#shop" className="btn btn-primary">Continue shopping</Link>
            <a className="btn btn-outline" href={waHref(msg)} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- empty ---------- */
  if (!lines.length) {
    return (
      <div className="checkout container">
        {closeX}
        <div className="success-card co-panel">
          <h1>Your cart is empty</h1>
          <p className="lead">Add something from the shop first.</p>
          <Link to="/#shop" className="btn btn-primary">Go to shop</Link>
        </div>
      </div>
    );
  }

  const inputProps = (k) => ({ value: form[k], onChange: set(k), "aria-invalid": !!errors[k] });

  return (
    <div className="checkout container">
      {closeX}
      <div className="co-head">
        <h1 className="section-title">Checkout</h1>
      </div>

      <form className="co-grid" onSubmit={pay} noValidate>
        <div className="co-panel co-form">
          <h2>Delivery details</h2>
          {accounts && !user && <p className="muted small"><Link to={"/login?next=" + encodeURIComponent("/checkout" + (isBuyNow ? "?buy=1" : ""))} className="text-link">Sign in</Link> to track this order later. Or just check out as a guest.</p>}
          <div className="field-row">
            <label className="field"><span>Full name *</span><input {...inputProps("name")} autoComplete="name" />{errors.name && <em>{errors.name}</em>}</label>
            <label className="field"><span>Mobile number *</span><input {...inputProps("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" />{errors.phone && <em>{errors.phone}</em>}</label>
          </div>
          <label className="field"><span>Email (for receipt)</span><input {...inputProps("email")} type="email" autoComplete="email" />{errors.email && <em>{errors.email}</em>}</label>
          <label className="field"><span>Address *</span><textarea rows={3} {...inputProps("address")} autoComplete="street-address" placeholder="House no, street, area, landmark" />{errors.address && <em>{errors.address}</em>}</label>
          <div className="field-row">
            <label className="field"><span>City</span><input {...inputProps("city")} autoComplete="address-level2" /></label>
            <label className="field"><span>Pincode *</span><input {...inputProps("pincode")} inputMode="numeric" maxLength={6} autoComplete="postal-code" />{errors.pincode && <em>{errors.pincode}</em>}</label>
          </div>
          <label className="field"><span>Order notes</span><input {...inputProps("notes")} placeholder="Less spicy, gift message…" /></label>

          <div className="pay-methods" aria-hidden="true">
            <span>UPI</span><span>Cards</span><span>Net Banking</span><span>Wallets</span>
          </div>
        </div>

        <aside className="co-panel co-summary">
          <h2>Order summary</h2>
          <VeganNote lines={lines} />
          <div className="co-lines">
            {lines.map((l) => (
              <div className="co-line" key={l.key}>
                <div className="co-thumb"><FoodArt product={l.product} /><span className="co-qty">{l.qty}</span></div>
                <div><p className="cart-name">{l.product.name}</p><p className="muted small">{l.w}</p><VeganSwitch line={l} onChange={(on) => switchVegan(l, on)} /></div>
                <strong>{formatPrice(l.total)}</strong>
              </div>
            ))}
          </div>
          <div className="row"><span>Subtotal</span><span>{formatPrice(t.subtotal)}</span></div>
          <div className="row"><span>Delivery</span><span>{t.shipping ? formatPrice(t.shipping) : "FREE"}</span></div>
          <div className="row total"><span>Total</span><strong>{formatPrice(t.total)}</strong></div>
          {error && <p className="form-msg is-error">{error}</p>}
          <button className="btn btn-primary btn-block btn-lg" disabled={busy}>
            {busy ? "Processing…" : <>🔒 Pay {formatPrice(t.total)}</>}
          </button>
          <p className="muted small center">Secure payment · Prices verified at checkout</p>
        </aside>
      </form>

      {demo && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="demo-title">
          <div className="modal-card">
            <p className="muted small">Test mode</p>
            <h3 id="demo-title">Payment gateway not connected yet</h3>
            <p>Order <strong>{demo.orderNumber}</strong> for <strong>{formatPrice(demo.total)}</strong> was created. Once Razorpay keys are added on the server, customers will pay here with UPI, cards or net banking.</p>
            <div className="hero-ctas">
              <button className="btn btn-primary" onClick={confirmDemo}>Simulate successful payment</button>
              <button className="btn btn-outline" onClick={() => { setDemo(null); setBusy(false); }}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
