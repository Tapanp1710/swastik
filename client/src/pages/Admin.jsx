import { useCallback, useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../lib/api.js";
import { supabase } from "../lib/supabase.js";
import { formatPrice, telHref } from "../config.js";
import { fmtDate } from "./Account.jsx";

const TABS = [["dashboard", "Dashboard"], ["orders", "Orders"], ["products", "Products"], ["messages", "Messages"]];
const STATUS = { paid: "Paid · to ship", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", pending: "Awaiting payment", failed: "Payment failed" };
const FILTERS = [["paid", "To ship"], ["shipped", "Shipped"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["unpaid", "Unpaid"], ["", "All"]];
const CHANNEL = { whatsapp: "WhatsApp", "whatsapp-callmebot": "WhatsApp (CallMeBot)", email: "Email", none: "nothing (no channel worked)" };

export default function Admin() {
  const { enabled, loading, user, me } = useAuth();
  if (!enabled) return <Gate>Sign-in isn't connected yet. Set up Supabase first (README → Admin portal).</Gate>;
  if (loading) return <Gate>Loading…</Gate>;
  if (!user) return <Navigate to="/login?next=/admin" replace />;
  if (me?.error) return <Gate>{me.error}</Gate>;
  if (!me?.isAdmin) return <Gate>+91 {me?.phone} isn't an admin number. Add it to ADMIN_PHONES on the server, then reload.</Gate>;
  return <AdminApp />;
}

function Gate({ children }) {
  return <div className="auth container"><div className="co-panel auth-card"><h1>Admin</h1><p className="muted">{children}</p></div></div>;
}

// GET a path; returns [data, error, reload, update(fn)]
function useLoad(path) {
  const [state, setState] = useState({ data: null, error: "" });
  const reload = useCallback(() => api(path).then((data) => setState({ data, error: "" }), (e) => setState((s) => ({ ...s, error: e.message }))), [path]);
  useEffect(() => { reload(); }, [reload]);
  const update = useCallback((fn) => setState((s) => ({ ...s, data: fn(s.data) })), []);
  return [state.data, state.error, reload, update];
}
const Loading = ({ error, data }) => (error ? <p className="form-msg is-error">{error}</p> : !data && <p className="muted">Loading…</p>);

function AdminApp() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "dashboard";
  const go = (t, extra) => setParams({ tab: t, ...extra });
  return (
    <div className="admin container">
      <div className="admin-head">
        <h1 className="section-title">Admin</h1>
        <nav className="chips admin-tabs" aria-label="Admin sections">
          {TABS.map(([id, label]) => <button key={id} className={"chip" + (tab === id ? " is-active" : "")} aria-current={tab === id} onClick={() => go(id)}>{label}</button>)}
        </nav>
      </div>
      {tab === "dashboard" && <Dashboard go={go} />}
      {tab === "orders" && <Orders key={params.get("status")} initial={params.get("status") ?? "paid"} />}
      {tab === "products" && <Products />}
      {tab === "messages" && <Messages />}
    </div>
  );
}

/* ---------- Dashboard ---------- */
function Dashboard({ go }) {
  const [d, error] = useLoad("/admin/summary");
  const [alertMsg, setAlertMsg] = useState("");
  if (!d) return <Loading error={error} data={d} />;
  const s = d.setup;
  const checks = [
    [true, "Database connected"],
    [s.payments === "razorpay", s.payments === "razorpay" ? "Razorpay payments are live" : "Payments are in demo mode: add Razorpay keys to take real money"],
    [s.webhook, s.webhook ? "Razorpay webhook is set" : "Razorpay webhook not set: an order can stay unpaid if the shopper closes the tab after paying"],
    [s.alerts.length > 0, s.alerts.length ? "New-order alerts: " + s.alerts.map((a) => CHANNEL[a]).join(", then ") : "No new-order alerts: add WhatsApp or email keys"]
  ];
  const testAlert = async () => {
    setAlertMsg("Sending…");
    try {
      const r = await api("/admin/test-alert", { method: "POST" });
      setAlertMsg(r.via === "none" ? "No channel worked. Check the keys and the server logs." : `Sent via ${CHANNEL[r.via]}. Check your phone or inbox.`);
    } catch (e) { setAlertMsg(e.message); }
  };
  return (
    <>
      <div className="stat-grid">
        <div className="stat"><span>Today</span><strong>{formatPrice(d.today.revenue)}</strong><small>{d.today.orders} orders</small></div>
        <div className="stat"><span>Last 30 days</span><strong>{formatPrice(d.last30.revenue)}</strong><small>{d.last30.orders} orders</small></div>
        <button className="stat is-link" onClick={() => go("orders", { status: "paid" })}><span>To ship</span><strong>{d.toShip}</strong><small>paid, not shipped yet</small></button>
        <button className="stat is-link" onClick={() => go("messages")}><span>Messages</span><strong>{d.unreadMessages}</strong><small>not handled yet</small></button>
      </div>
      <section className="co-panel">
        <h2>Setup</h2>
        <ul className="setup-list">{checks.map(([ok, text]) => <li key={text} className={ok ? "is-ok" : "is-warn"}>{text}</li>)}</ul>
        <button className="btn btn-outline" onClick={testAlert} disabled={!s.alerts.length}>Send a test order alert</button>
        {alertMsg && <p className="muted small">{alertMsg}</p>}
      </section>
    </>
  );
}

/* ---------- Orders ---------- */
function Orders({ initial }) {
  const [status, setStatus] = useState(initial);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(null);
  useEffect(() => { const t = setTimeout(() => setSearch(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const [d, error, , update] = useLoad(`/admin/orders?status=${status}&q=${encodeURIComponent(search)}`);
  const saved = (o) => update((cur) => ({ orders: cur.orders.map((x) => (x.id === o.id ? o : x)) }));

  return (
    <>
      <div className="filters admin-filters">
        <div className="chips">
          {FILTERS.map(([id, label]) => <button key={id} className={"chip" + (status === id ? " is-active" : "")} onClick={() => setStatus(id)}>{label}</button>)}
        </div>
        <div className="filter-tools">
          <label className="search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input type="search" placeholder="Order no., name or phone" aria-label="Search orders" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <button className="btn btn-outline" onClick={() => exportCsv(d.orders)} disabled={!d?.orders.length}>Export CSV</button>
        </div>
      </div>
      <Loading error={error} data={d} />
      {d?.orders.length === 0 && <p className="muted center">No orders here.</p>}
      <div className="order-list">
        {d?.orders.map((o) => <AdminOrder key={o.id} o={o} open={open === o.id} toggle={() => setOpen(open === o.id ? null : o.id)} onSaved={saved} />)}
      </div>
    </>
  );
}

function AdminOrder({ o, open, toggle, onSaved }) {
  const initial = { status: o.status, tracking: o.tracking || "", admin_note: o.admin_note || "" };
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const dirty = Object.keys(f).some((k) => f[k] !== initial[k]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async () => {
    setBusy(true); setMsg("");
    try { onSaved((await api("/admin/orders/" + o.id, { method: "PATCH", body: f })).order); setMsg("Saved."); }
    catch (e) { setMsg(e.message); }
    setBusy(false);
  };
  const first = o.customer_name.split(" ")[0];
  const waText = {
    paid: `Hi ${first}, thank you for your SWASTIK Home Food order ${o.order_number}! We're preparing it now.`,
    shipped: `Hi ${first}, your SWASTIK Home Food order ${o.order_number} has shipped.${f.tracking ? " Tracking: " + f.tracking : ""}`,
    delivered: `Hi ${first}, your SWASTIK Home Food order ${o.order_number} has been delivered. Hope you enjoy it!`
  }[f.status] || `Hi ${first}, about your SWASTIK Home Food order ${o.order_number}:`;

  return (
    <article className={"co-panel order-card admin-order" + (open ? " is-open" : "")}>
      <button className="order-row" onClick={toggle} aria-expanded={open}>
        <span><strong>{o.order_number}</strong><small className="muted">{fmtDate(o.created_at)}</small></span>
        <span>{o.customer_name}<small className="muted">{o.city || o.pincode}</small></span>
        <strong>{formatPrice(o.total)}</strong>
        <span className={"status-pill is-" + o.status}>{STATUS[o.status]}</span>
      </button>
      {open && (
        <div className="order-detail">
          <div>
            <ul className="order-items">
              {o.items.map((l) => <li key={l.id + l.w + l.vegan}><span>{l.name} · {l.w}{l.vegan ? " · Vegan" : ""} × {l.qty}</span><span>{formatPrice(l.total)}</span></li>)}
            </ul>
            <p className="muted small">
              Subtotal {formatPrice(o.subtotal)} · Delivery {o.shipping ? formatPrice(o.shipping) : "free"} ·{" "}
              {o.payment_provider === "demo" ? "TEST payment, no money taken" : `Razorpay ${o.payment_id || ""}`}
            </p>
            <h3>Deliver to</h3>
            <p>{o.customer_name}<br />{o.address}<br />{[o.city, o.pincode].filter(Boolean).join(" ")}</p>
            <p>
              <a href={telHref(o.phone)}>+91 {o.phone}</a>{o.phone_verified && <span className="verified"> ✓ verified</span>}
              {o.email && <> · <a href={"mailto:" + o.email}>{o.email}</a></>}
            </p>
            {o.notes && <p className="vegan-note">Customer note: {o.notes}</p>}
            {o.notified_via && <p className="muted small">Shop alerted via {CHANNEL[o.notified_via] || o.notified_via}.</p>}
          </div>
          <div>
            <label className="field"><span>Status</span>
              <select value={f.status} onChange={set("status")}>{Object.entries(STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
            <label className="field"><span>Courier and tracking number</span><input value={f.tracking} onChange={set("tracking")} placeholder="DTDC D12345678" /></label>
            <label className="field"><span>Private note</span><textarea rows={2} value={f.admin_note} onChange={set("admin_note")} /></label>
            <div className="hero-ctas">
              <button className="btn btn-primary" disabled={!dirty || busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
              <a className="btn btn-outline" href={`https://wa.me/91${o.phone}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer">WhatsApp customer</a>
            </div>
            {msg && <p className="muted small">{msg}</p>}
          </div>
        </div>
      )}
    </article>
  );
}

function exportCsv(orders) {
  const cols = ["order_number", "created_at", "status", "customer_name", "phone", "email", "address", "city", "pincode", "items", "subtotal", "shipping", "total", "tracking", "notes"];
  const cell = (v) => {
    const s = String(v ?? "");
    return '"' + (/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; // ' stops spreadsheet formulas
  };
  const items = (o) => o.items.map((l) => `${l.name} ${l.w}${l.vegan ? " vegan" : ""} x${l.qty}`).join("; ");
  const rows = orders.map((o) => cols.map((c) => cell(c === "items" ? items(o) : o[c])).join(","));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + [cols.join(","), ...rows].join("\n")], { type: "text/csv" }));
  a.download = `swastik-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- Products ---------- */
function Products() {
  const [d, error, reload] = useLoad("/admin/products");
  const [editing, setEditing] = useState(null);
  return (
    <>
      <div className="admin-bar">
        <p className="muted">Changes show in the shop within a minute. Hidden products stay saved but can't be ordered.</p>
        <button className="btn btn-primary" onClick={() => setEditing({})}>Add product</button>
      </div>
      <Loading error={error} data={d} />
      <div className="prod-list">
        {d?.products.map((p) => (
          <div className={"co-panel prod-row" + (p.active ? "" : " is-hidden")} key={p.id}>
            <div className="prod-thumb">{p.image && <img src={p.image} alt="" loading="lazy" />}</div>
            <div>
              <strong>{p.name}</strong> {!p.active && <span className="status-pill is-cancelled">Hidden</span>}
              <p className="muted small">{p.cat} · {p.variants.map((v) => `${v.w} ${formatPrice(v.p)}`).join(" · ")}</p>
            </div>
            <button className="btn btn-outline" onClick={() => setEditing(p)}>Edit</button>
          </div>
        ))}
      </div>
      {editing && <ProductEditor product={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </>
  );
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

function ProductEditor({ product, onClose, onSaved }) {
  const isNew = !product.id;
  const [f, setF] = useState({
    id: "", name: "", te: "", cat: "sweet", desc: "", about: "", badge: "", image: "", gallery: [],
    variants: [{ w: "250g", p: "" }], vegan: false, active: true, sort: 100, ...product
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const input = (k) => ({ value: f[k] ?? "", onChange: (e) => set(k, e.target.value) });
  const setVariant = (i, k, v) => set("variants", f.variants.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const upload = async (file, onUrl) => {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) return setMsg("Photos must be under 3 MB.");
    setBusy(true); setMsg("Uploading photo…");
    try {
      const t = await api("/admin/products/upload", { method: "POST", body: { type: file.type } });
      const { error } = await supabase.storage.from(t.bucket).uploadToSignedUrl(t.path, t.token, file, { contentType: file.type });
      if (error) throw error;
      onUrl(t.publicUrl);
      setMsg("");
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  };

  const save = async (e) => {
    e.preventDefault();
    const id = isNew ? slug(f.id || f.name) : f.id;
    setBusy(true); setMsg("");
    try {
      await api("/admin/products/" + id, {
        method: "PUT",
        body: { ...f, id, sort: Number.parseInt(f.sort, 10) || 100, variants: f.variants.map((v) => ({ w: v.w.trim(), p: Number(v.p) })) }
      });
      onSaved();
    } catch (err) { setMsg(err.message); setBusy(false); }
  };

  return (
    <div className="modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal-card editor" role="dialog" aria-modal="true" aria-labelledby="ed-title" onSubmit={save}>
        <button type="button" className="icon-btn pm-close" onClick={onClose} aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        <h3 id="ed-title">{isNew ? "Add product" : "Edit " + product.name}</h3>
        <div className="field-row">
          <label className="field"><span>Name *</span><input {...input("name")} required /></label>
          <label className="field"><span>Name in Telugu</span><input {...input("te")} lang="te" /></label>
        </div>
        <div className="field-row">
          <label className="field"><span>Category</span>
            <select value={f.cat} onChange={(e) => set("cat", e.target.value)}><option value="spicy">Spicy</option><option value="sweet">Sweet</option><option value="podi">Podi</option></select>
          </label>
          <label className="field"><span>Badge</span><input {...input("badge")} placeholder="Bestseller" /></label>
          <label className="field"><span>Order in list</span><input {...input("sort")} inputMode="numeric" /></label>
        </div>
        {isNew && <label className="field"><span>ID (in links)</span><input value={f.id || slug(f.name)} onChange={(e) => set("id", slug(e.target.value))} /></label>}
        <label className="field"><span>Short description</span><input {...input("desc")} /></label>
        <label className="field"><span>About (quick view)</span><textarea rows={3} {...input("about")} /></label>

        <p className="pm-label">Pack sizes and prices (₹)</p>
        {f.variants.map((v, i) => (
          <div className="variant-edit" key={i}>
            <input value={v.w} onChange={(e) => setVariant(i, "w", e.target.value)} placeholder="250g" aria-label="Pack size" />
            <input value={v.p} onChange={(e) => setVariant(i, "p", e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Price" aria-label="Price in rupees" />
            <button type="button" className="link-btn" onClick={() => set("variants", f.variants.filter((_, j) => j !== i))} disabled={f.variants.length === 1}>Remove</button>
          </div>
        ))}
        <button type="button" className="link-btn" onClick={() => set("variants", [...f.variants, { w: "", p: "" }])}>+ Add a size</button>

        <p className="pm-label">Photos</p>
        <div className="photo-edit">
          {[f.image, ...f.gallery].filter(Boolean).map((src, i) => (
            <figure key={src}>
              <img src={src} alt="" />
              <figcaption>{i === 0 ? "Main" : <button type="button" className="link-btn" onClick={() => set("gallery", f.gallery.filter((g) => g !== src))}>Remove</button>}</figcaption>
            </figure>
          ))}
          <label className="btn btn-outline photo-add">
            {f.image ? "Add photo" : "Upload main photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={busy}
              onChange={(e) => { upload(e.target.files[0], (url) => (f.image ? set("gallery", [...f.gallery, url]) : set("image", url))); e.target.value = ""; }} />
          </label>
        </div>
        {f.image && <button type="button" className="link-btn" onClick={() => setF((x) => ({ ...x, image: x.gallery[0] || "", gallery: x.gallery.slice(1) }))}>Remove main photo</button>}

        <label className="vegan-pick"><input type="checkbox" checked={f.vegan} onChange={(e) => set("vegan", e.target.checked)} /> Offer a vegan version (same price)</label>
        <label className="vegan-pick"><input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> Show in the shop</label>

        {msg && <p className="form-msg is-error">{msg}</p>}
        <div className="hero-ctas">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save product"}</button>
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

/* ---------- Contact messages ---------- */
function Messages() {
  const [d, error, , update] = useLoad("/admin/messages");
  const [msg, setMsg] = useState("");
  const toggle = async (m) => {
    try {
      const r = await api("/admin/messages/" + m.id, { method: "PATCH", body: { handled: !m.handled } });
      update((cur) => ({ messages: cur.messages.map((x) => (x.id === m.id ? r.message : x)) }));
    } catch (e) { setMsg(e.message); }
  };
  return (
    <>
      <Loading error={error} data={d} />
      {msg && <p className="form-msg is-error">{msg}</p>}
      {d?.messages.length === 0 && <p className="muted center">No messages yet.</p>}
      <div className="order-list">
        {d?.messages.map((m) => (
          <article className={"co-panel order-card" + (m.handled ? " is-done" : "")} key={m.id}>
            <header>
              <div><strong>{m.name}</strong><p className="muted small">{fmtDate(m.created_at)}</p></div>
              <button className="btn btn-outline" onClick={() => toggle(m)}>{m.handled ? "Mark as new" : "Mark handled"}</button>
            </header>
            <p className="message-text">{m.message}</p>
            <footer>
              {m.phone && <a href={telHref(m.phone)}>{m.phone}</a>}
              {m.phone && <a href={`https://wa.me/91${m.phone.replace(/\D/g, "").slice(-10)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
              {m.email && <a href={"mailto:" + m.email}>{m.email}</a>}
            </footer>
          </article>
        ))}
      </div>
    </>
  );
}
