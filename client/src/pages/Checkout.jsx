import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useShop, buyNow } from "../context/ShopContext.jsx";
import { api, loadRazorpay } from "../lib/api.js";
import { formatPrice, SITE, waHref, waMessage } from "../config.js";
import FoodArt from "../components/FoodArt.jsx";
import { VeganNote, VeganSwitch } from "../components/CartDrawer.jsx";
import { useMeta } from "../lib/seo.js";

export default function Checkout() {
  useMeta({ title: "Checkout | Norurey", path: "/checkout", noindex: true });
  const { lines: cartLines, expand, totals, clear, setVegan, shopConfig } = useShop();
  const [params] = useSearchParams();
  const isBuyNow = params.get("buy") === "1";
  const [buyRev, setBuyRev] = useState(0); // re-read the Buy Now item after switching it to/from vegan
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const buyItem = useMemo(() => (isBuyNow ? buyNow.get() : null), [isBuyNow, buyRev]);
  const lines = useMemo(() => (buyItem ? expand([buyItem]) : cartLines).filter((l) => !l.stock), [buyItem, cartLines, expand]);
  const t = totals(lines);
  const switchVegan = (l, on) => {
    if (buyItem) { buyNow.set(l.id, l.w, l.qty, on); setBuyRev((n) => n + 1); }
    else setVegan(l.key, on);
  };
  // Coupon code: the server works out the discount, and checks it again when the order is made
  const items = lines.map((l) => ({ id: l.id, w: l.w, qty: l.qty, vegan: l.vegan }));
  const [code, setCode] = useState("");
  const [coupon, setCoupon] = useState(null);       // { code, discount, label }
  const [couponMsg, setCouponMsg] = useState("");
  const asked = useRef(0);                          // only the latest answer counts
  const applyCode = async (c) => {
    const turn = ++asked.current;
    setCouponMsg("");
    try {
      const r = await api("/coupons/check", { method: "POST", body: { code: c, items } });
      if (turn === asked.current) { setCoupon(r); setCode(""); }
    } catch (err) { if (turn === asked.current) { setCoupon(null); setCouponMsg(err.message); } }
  };
  // the order changed (vegan switched): work the discount out again
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (coupon && items.length) applyCode(coupon.code); }, [JSON.stringify(items)]);
  const offers = shopConfig.offers.filter((o) => o.code !== coupon?.code);
  const navigate = useNavigate();
  // X: back to the shop list
  const closeX = (
    <button type="button" className="icon-btn co-close" onClick={() => navigate("/#shop")} aria-label="Close checkout">
      <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
  );

  // Razorpay Magic Checkout collects the name, phone (OTP), address and payment
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false); // animated screen while the order is created and Razorpay loads
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);   // confirmed order
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [customer, setCustomer] = useState({ name: "", phone: "", address: "", city: "", pincode: "", email: "" });
  const setCustomerField = (key) => (e) => setCustomer((c) => ({ ...c, [key]: e.target.value }));

  const finish = (order) => {
    setDone(order);
    if (buyItem) buyNow.clear(); else clear();
    window.scrollTo(0, 0);
  };

  const pay = async (e) => {
    e.preventDefault();
    setError("");
    if (!lines.length) return;
    if (code.trim() && !couponMsg) return applyCode(code);   // typed but not applied yet: show the new total before paying
    setBusy(true);
    setOpening(true);
    try {
      if (paymentMethod === "cod") {
        const res = await api("/orders", { method: "POST", body: { items, notes, coupon: coupon?.code, paymentMethod, customer } });
        finish(res.order);
        return;
      }
      const res = await api("/orders", {
        method: "POST",
        body: { items, notes, coupon: coupon?.code }
      });

      const Razorpay = await loadRazorpay();
      const rzp = new Razorpay({
        key: res.payment.keyId,
        amount: res.payment.amount,
        currency: res.payment.currency,
        order_id: res.payment.orderId,
        name: SITE.brand,
        image: "https://norurey.in/icon-512.png", // logo in the Razorpay window
        description: "Homemade Telugu food",
        one_click_checkout: true,
        show_coupons: false,   // coupons are added on this page; Razorpay's window only lists the discount
        ...(res.order.discount > 0 && { prefill: { prediscount: [{ label: res.order.coupon, value: formatPrice(res.order.discount) }] } }),
        theme: { color: "#F77622", backdrop_color: "rgba(59, 10, 23, 0.6)" },
        handler: async (resp) => {
          try {
            const v = await api("/payments/verify", { method: "POST", body: { orderId: res.order.id, ...resp } });
            finish(v.order);
          } catch (err) { setError(err.message); }
        },
        modal: { animation: true, ondismiss: () => setBusy(false) }
      });
      rzp.on("payment.failed", (r) => setError(r?.error?.description || "Payment failed. Please try again."));
      rzp.open();
      setTimeout(() => setOpening(false), 400); // Razorpay's window is drawn over ours, then ours goes
    } catch (err) {
      setError(err.message);
      if (coupon) applyCode(coupon.code);   // it may have just expired or been used up
      setBusy(false);
      setOpening(false);
    }
  };

  /* ---------- success ---------- */
  if (done) {
    const msg = `Hi Norurey! My order ${done.orderNumber} (${formatPrice(done.total)}) is placed.`;
    return (
      <div className="checkout container">
        {closeX}
        <div className="success-card co-panel">
          <svg className="tick" viewBox="0 0 52 52" aria-hidden="true">
            <circle cx="26" cy="26" r="24" fill="#F77622" />
            <path className="tick-path" d="M15 27l7 7 15-16" fill="none" stroke="#FFF7EF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="60" />
          </svg>
          <h1>Thank you, {done.customerName.split(" ")[0]}!</h1>
          {done.status === "placed" && ["razorpay-cod", "cod"].includes(done.payment)
            ? <p className="lead">Your order <strong>{done.orderNumber}</strong> is confirmed. Please keep {formatPrice(done.total)} ready to pay on delivery.</p>
            : <p className="lead">Your order <strong>{done.orderNumber}</strong> is confirmed. We'll confirm on WhatsApp or phone before it ships.</p>}
          <div className="success-lines">
            {done.items.map((l) => (
              <div className="row" key={l.id + l.w + l.vegan}><span>{l.name} · {l.w}{l.vegan ? " · Vegan" : ""} × {l.qty}</span><span>{formatPrice(l.total)}</span></div>
            ))}
            {done.discount > 0 && <div className="row"><span>Coupon {done.coupon}</span><span>−{formatPrice(done.discount)}</span></div>}
            <div className="row total"><span>{["razorpay-cod", "cod"].includes(done.payment) ? "Total to pay on delivery" : "Total paid"}</span><strong>{formatPrice(done.total)}</strong></div>
          </div>
          <p className="muted small">Save your order number. We'll message you on WhatsApp when your order ships.</p>
          <div className="hero-ctas center">
            <Link to="/#shop" className="btn btn-primary">Continue shopping</Link>
            {waHref() && <a className="btn btn-outline" href={waHref(msg)} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a>}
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

  /* ---------- online ordering not open yet ---------- */
  if (!shopConfig.ordersOpen) {
    return (
      <div className="checkout container">
        {closeX}
        <div className="success-card co-panel">
          <h1>Online ordering opens shortly</h1>
          <p className="lead">We're switching on online orders. Meanwhile, send us your order on WhatsApp.</p>
          {waHref() && <a className="btn btn-primary" href={waHref(waMessage("order", { items: lines.map((l) => `${l.product.name} ${l.w} × ${l.qty}`).join(", ") }))} target="_blank" rel="noopener noreferrer">Order on WhatsApp</a>}
        </div>
      </div>
    );
  }

  return (
    <div className="checkout container">
      {closeX}
      <div className="co-head">
        <h1 className="section-title">Checkout</h1>
      </div>

      <form className="co-grid" onSubmit={pay} noValidate>
        <div className="co-panel co-form">
          <h2>Delivery and payment</h2>
          <p className="muted">Choose how you’d like to pay. Order updates come to your phone on WhatsApp.</p>
          <fieldset className="field" style={{ border: 0, padding: 0 }}><legend className="field"><span>Payment method</span></legend>
            {shopConfig.paymentsLive && <label className="payment-choice"><input type="radio" name="payment" value="razorpay" checked={paymentMethod === "razorpay"} onChange={() => setPaymentMethod("razorpay")} /> Razorpay checkout <small>UPI, cards, net banking{shopConfig.codAvailable ? `, or COD with a ${formatPrice(50)} fee` : " and wallets"}</small></label>}
            <label className="payment-choice"><input type="radio" name="payment" value="cod" checked={paymentMethod === "cod"} onChange={() => setPaymentMethod("cod")} /> Cash on delivery <small>Pay the full total when your order arrives. No advance payment.</small></label>
          </fieldset>
          {paymentMethod === "cod" && <>
            <label className="field"><span>Full name *</span><input required value={customer.name} onChange={setCustomerField("name")} autoComplete="name" maxLength={80} /></label>
            <label className="field"><span>Mobile number *</span><input required type="tel" inputMode="numeric" value={customer.phone} onChange={setCustomerField("phone")} autoComplete="tel" maxLength={15} /></label>
            <label className="field"><span>Delivery address *</span><textarea required value={customer.address} onChange={setCustomerField("address")} autoComplete="street-address" maxLength={400} rows={2} /></label>
            <div className="field-row"><label className="field"><span>City *</span><input required value={customer.city} onChange={setCustomerField("city")} autoComplete="address-level2" maxLength={80} /></label><label className="field"><span>PIN code *</span><input required inputMode="numeric" value={customer.pincode} onChange={setCustomerField("pincode")} autoComplete="postal-code" maxLength={6} /></label></div>
            <label className="field"><span>Email</span><input type="email" value={customer.email} onChange={setCustomerField("email")} autoComplete="email" maxLength={120} /></label>
          </>}
          <label className="field"><span>Order notes</span><input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={400} placeholder="Less spicy, gift message…" /></label>

          {paymentMethod === "razorpay" && <div className="pay-methods" aria-hidden="true">
            <span>UPI</span><span>Cards</span><span>Net Banking</span><span>Wallets</span>
          </div>}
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
          <div className="coupon">
            {coupon ? (
              <p className="coupon-on"><span><strong>{coupon.code}</strong> applied<small>{coupon.label}</small></span><button type="button" className="link-btn" onClick={() => setCoupon(null)}>Remove</button></p>
            ) : (
              <div className="coupon-row">
                <input value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setCouponMsg(""); }} placeholder="Coupon code" aria-label="Coupon code" maxLength={24} autoCapitalize="characters" autoComplete="off" spellCheck="false"
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (code.trim()) applyCode(code); } }} />
                <button type="button" className="btn btn-outline" disabled={!code.trim()} onClick={() => applyCode(code)}>Apply</button>
              </div>
            )}
            {couponMsg && <p className="form-msg is-error" role="alert">{couponMsg}</p>}
            {offers.length > 0 && (
              <ul className="offers">{offers.map((o) => <li key={o.code}><span><strong>{o.code}</strong> {o.label}</span><button type="button" className="link-btn" onClick={() => applyCode(o.code)}>Use</button></li>)}</ul>
            )}
          </div>
          <div className="row"><span>Subtotal</span><span>{formatPrice(t.subtotal)}</span></div>
          {coupon && <div className="row is-off"><span>Coupon {coupon.code}</span><span>−{formatPrice(coupon.discount)}</span></div>}
          <div className="row"><span>Delivery</span><span>{t.shipping ? formatPrice(t.shipping) : "FREE"}</span></div>
          <div className="row total"><span>Total</span><strong>{formatPrice(t.total - (coupon?.discount || 0))}</strong></div>
          {error && <p className="form-msg is-error">{error}</p>}
          <button className="btn btn-primary btn-block btn-lg" disabled={busy}>
            {busy ? "Processing…" : <><svg viewBox="0 0 24 24" aria-hidden="true" style={{ fill: "currentColor", stroke: "none" }}><path d="M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z" /></svg>{paymentMethod === "cod" ? "Place order · pay on delivery" : "Continue to secure checkout"}</>}
          </button>
          <p className="muted small center">{paymentMethod === "cod" ? "No payment is taken now · Prices verified at checkout" : "Secure payment by Razorpay · Prices verified at checkout"}</p>
        </aside>
      </form>

      {opening && (
        <div className="co-opening" role="status" aria-live="polite">
          <div className="co-opening-card">
            <div className="co-opening-logo"><img src="/logo.webp" alt="" width="211" height="160" /></div>
            <p>Opening secure checkout…</p>
            <span className="co-opening-dots" aria-hidden="true"><i /><i /><i /></span>
          </div>
        </div>
      )}

    </div>
  );
}
