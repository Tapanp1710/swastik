import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useMeta } from "../lib/seo.js";
import { api } from "../lib/api.js";
import { formatPrice, telHref, STOCK_LABEL } from "../config.js";
import { fmtDate } from "./Account.jsx";
import { supabase } from "../lib/supabase.js";
import { useShop } from "../context/ShopContext.jsx";
import Reports from "./AdminReports.jsx";
import Offers from "./AdminOffers.jsx";
import { ADMIN_PATH } from "../adminPath.js";

const REPORT_VIEWS = [["overview", "Overview"], ["products", "Products"], ["cities", "Cities"], ["packs", "Pack sizes"], ["status", "Order status"], ["table", "All numbers"]];
const SETTINGS_ROWS = [
  ["alerts", "New-order alerts", "Where your new-order WhatsApp alerts go (free CallMeBot setup)"],
  ["whatsapp", "WhatsApp Business messages", "Connect your Meta account for order updates to customers"],
  ["delivery", "Delivery charges", "The delivery fee and the free-delivery amount"],
  ["messages", "Order email & WhatsApp message", "Edit the new-order email and the website's WhatsApp greeting"],
  ["contact", "Contact details", "Phone, WhatsApp, email, address and hours shown on the website"],
  ["password", "Admin password", "Change the password you sign in with"]
];
const STATUS = { placed: "New · payment pending", paid: "Paid · to ship", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", pending: "Awaiting online payment", failed: "Payment failed" };
const FILTERS = [["new", "New / to ship"], ["shipped", "Shipped"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["unpaid", "Unpaid online"], ["all", "All orders"]];
const CHANNEL = { whatsapp: "WhatsApp", "whatsapp-callmebot": "WhatsApp (CallMeBot)", email: "Email", none: "nothing (no alert channel worked)" };
const PAYMENT = (o) => (o.payment_provider === "razorpay-cod" ? `Cash on delivery: collect ${formatPrice(o.total)}`
  : o.payment_provider === "manual" ? "Pay by UPI / on delivery (collect payment)"
  : o.payment_provider === "demo" ? "TEST order, no money taken" : `Razorpay ${o.payment_id || "(not paid yet)"}`);

export default function Admin() {
  useMeta({ title: "Admin · Norurey", path: ADMIN_PATH, noindex: true });
  const { enabled, loading, user, me } = useAuth();
  if (!enabled) return <Gate>Sign-in isn't connected yet. Set up Supabase first (README → Admin portal).</Gate>;
  if (loading) return <Gate>Loading…</Gate>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(ADMIN_PATH)}`} replace />;
  if (me?.error) return <Gate>{me.error}</Gate>;
  if (!me?.isAdmin) return <Gate>{user.email || "This account"} isn't an admin. Add it to ADMIN_EMAILS on the server, then reload. <button className="link-btn" onClick={() => supabase.auth.signOut()}>Sign out</button></Gate>;
  return <AdminApp />;
}

function Gate({ children }) {
  return <div className="auth container"><div className="co-panel auth-card"><h1>Admin</h1><p className="muted">{children}</p></div></div>;
}

// GET a path (optionally re-fetching every `every` ms while the tab is visible); returns [data, error, reload, update(fn)].
// Last response per path is kept in memory, so switching tabs shows data instantly while a fresh copy loads.
const cache = new Map();
function useLoad(path, every = 0) {
  const [state, setState] = useState(() => ({ data: cache.get(path) ?? null, error: "" }));
  useEffect(() => { setState({ data: cache.get(path) ?? null, error: "" }); }, [path]);
  const reload = useCallback(() => api(path).then((data) => { cache.set(path, data); setState({ data, error: "" }); },
    (e) => setState((s) => ({ ...s, error: e.message }))), [path]);
  useEffect(() => {
    reload();
    if (!every) return;
    const t = setInterval(() => { if (!document.hidden) reload(); }, every);
    return () => clearInterval(t);
  }, [reload, every]);
  const update = useCallback((fn) => setState((s) => { const data = fn(s.data); cache.set(path, data); return { ...s, data }; }), [path]);
  return [state.data, state.error, reload, update];
}
const Loading = ({ error, data }) => (error ? <p className="form-msg is-error">{error}</p> : !data && <p className="muted">Loading…</p>);

// short two-note chime when a new order arrives while the portal is open
function chime() {
  try {
    const ctx = new AudioContext();
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.18 + 0.3);
      o.start(ctx.currentTime + i * 0.18); o.stop(ctx.currentTime + i * 0.18 + 0.32);
    });
  } catch { /* audio blocked until the page is clicked */ }
}

function AdminApp() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "dashboard";
  const go = (t, extra) => setParams({ tab: t, ...extra });
  // order overview, refreshed every 30 s on every tab: new-order badge, tab title and chime
  // new orders appear instantly (the server broadcasts a ping); the 2-minute refresh is only a safety net
  const [summary, summaryError, reloadSummary] = useLoad("/admin/summary", 120_000);
  const [ordersRev, setOrdersRev] = useState(0);
  useEffect(() => {
    if (!supabase) return;
    const ch = supabase.channel("norurey-admin")
      .on("broadcast", { event: "order" }, () => { reloadSummary(); setOrdersRev((n) => n + 1); })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [reloadSummary]);
  const newCount = summary?.toHandle ?? 0;
  const lastTotal = useRef(null);
  useEffect(() => {
    if (!summary) return;
    if (lastTotal.current !== null && summary.allTime > lastTotal.current) chime();
    lastTotal.current = summary.allTime;
  }, [summary]);
  useEffect(() => {
    const base = "Admin · Norurey";
    document.title = newCount ? `(${newCount}) New orders · ${base}` : base;
    return () => { document.title = "Norurey"; };
  }, [newCount]);

  const view = params.get("view") || "";
  const status = params.get("status") || "new";
  const nav = [
    { id: "dashboard", label: "Dashboard", icon: "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" },
    { id: "reports", label: "Reports", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2", sub: REPORT_VIEWS, key: "view", def: "overview" },
    { id: "orders", label: "Orders", icon: "M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10", badge: newCount, key: "status", def: "new" },   // its filters sit in a row across the top of the Orders page
    { id: "products", label: "Products", icon: "M20 12l-8 8-9-9V3h8l9 9zM7.5 7.5h.01" },
    { id: "offers", label: "Offers", icon: "M19 5L5 19M7 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" },
    { id: "customers", label: "Customers", icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8" },
    { id: "messages", label: "Messages", icon: "M4 5h16v11H8l-4 4z", badge: summary?.unreadMessages },
    { id: "settings", label: "Settings", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4l-.3 2.5a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.3 2.5h4l.3-2.5a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4z", sub: SETTINGS_ROWS, key: "view" }
  ];
  const current = nav.find((x) => x.id === tab) || nav[0];
  const subLabel = current.sub?.find(([id]) => id === (current.key === "status" ? status : view))?.[1];
  const [menuOpen, setMenuOpen] = useState(false);
  const open = (t, extra) => { setMenuOpen(false); go(t, extra); window.scrollTo(0, 0); };

  return (
    <div className="admin container admin-layout">
      {/* side panel: sections, and under the open section its options */}
      <aside className={"admin-side" + (menuOpen ? " is-open" : "")}>
        <div className="admin-side-head">
          <h1>Admin</h1>
          <button className="admin-menu-btn" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
            {current.label}{subLabel ? ` · ${subLabel}` : ""} <span aria-hidden="true">▾</span>
          </button>
        </div>
        <nav className="admin-nav" aria-label="Admin sections">
          {nav.map((x) => (
            <div key={x.id} className={"admin-nav-group" + (tab === x.id ? " is-current" : "")}>
              <button className="admin-nav-item" aria-current={tab === x.id && !(x.sub && (x.key === "status" ? true : view)) ? "page" : undefined} onClick={() => open(x.id, x.def ? { [x.key]: x.def } : undefined)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d={x.icon} /></svg>
                <span>{x.label}</span>
                {x.badge > 0 && <span className="tab-badge">{x.badge}</span>}
              </button>
              {tab === x.id && x.sub && (
                <div className="admin-nav-sub">
                  {x.sub.map(([id, label]) => {
                    const on = (x.key === "status" ? status : view) === id;
                    return <button key={id} className={"admin-nav-subitem" + (on ? " is-active" : "")} aria-current={on ? "page" : undefined} onClick={() => open(x.id, { [x.key]: id })}>{label}</button>;
                  })}
                </div>
              )}
            </div>
          ))}
        </nav>
        <button className="link-btn admin-signout" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </aside>

      <section className="admin-main">
        <h2 className="admin-title">{current.label}{subLabel && <span className="muted"> / {subLabel}</span>}</h2>
        {tab === "dashboard" && <Dashboard d={summary} error={summaryError} go={open} />}
        {tab === "reports" && <Reports view={view || "overview"} />}
        {tab === "orders" && <Orders key={status} filter={status} initial={status === "all" ? "" : status} open0={params.get("open")} onChange={reloadSummary} rev={ordersRev}
          onFilter={(id) => setParams({ tab: "orders", status: id })} />}
        {tab === "products" && <Products go={open} />}
        {tab === "offers" && <Offers />}
        {tab === "customers" && <Customers />}
        {tab === "messages" && <Messages />}
        {tab === "settings" && <Settings view={view} go={open} />}
      </section>
    </div>
  );
}

/* ---------- Dashboard: order overview ---------- */
const n = (count) => `${count} ${count === 1 ? "order" : "orders"}`;
function Dashboard({ d, error, go }) {
  if (!d) return <Loading error={error} data={d} />;
  const s = d.setup;
  const checks = [
    [true, "Database connected"],
    [s.alerts.length > 0, s.alerts.length ? "New-order WhatsApp alerts: " + s.alerts.map((a) => CHANNEL[a]).join(", then ") : "WhatsApp alerts are not set up yet: open Settings (takes 1 minute)", !s.alerts.length && ["settings", { view: "alerts" }]],
    [s.payments === "razorpay", s.payments === "razorpay" ? "Razorpay online payments are live" : "Online payments not connected yet: customers place orders and you collect payment by UPI or on delivery"],
    ...(s.payments === "razorpay" ? [[s.webhook, s.webhook ? "Razorpay webhook is set" : "Razorpay webhook not set: an order can stay unpaid if the shopper closes the tab after paying"]] : [])
  ];
  return (
    <>
      <div className="stat-grid">
        <button className={"stat is-link" + (d.toHandle ? " is-hot" : "")} onClick={() => go("orders", { status: "new" })}>
          <span>New orders</span><strong>{d.toHandle}</strong><small>waiting to be packed and shipped</small>
        </button>
        <div className="stat"><span>Today</span><strong>{n(d.today.orders)}</strong><small>{formatPrice(d.today.revenue)}</small></div>
        <div className="stat"><span>Last 7 days</span><strong>{n(d.week.orders)}</strong><small>{formatPrice(d.week.revenue)}</small></div>
        <div className="stat"><span>Last 30 days</span><strong>{n(d.last30.orders)}</strong><small>{formatPrice(d.last30.revenue)}</small></div>
        <button className="stat is-link" onClick={() => go("orders", { status: "all" })}><span>All time</span><strong>{n(d.allTime)}</strong><small>since the shop opened</small></button>
        <button className="stat is-link" onClick={() => go("messages")}><span>Messages</span><strong>{d.unreadMessages}</strong><small>not handled yet</small></button>
      </div>

      <section className="co-panel">
        <div className="admin-bar"><h2>Latest orders</h2><span className="muted small">Updates the moment an order comes in</span></div>
        {d.latest.length === 0 && <p className="muted">No orders yet. They'll appear here (and on your WhatsApp) the moment they're placed.</p>}
        <div className="latest-list">
          {d.latest.map((o) => (
            <button key={o.id} className="latest-row" onClick={() => go("orders", { status: "all", open: o.id })}>
              <span><strong>{o.order_number}</strong><small className="muted">{fmtDate(o.created_at)}</small></span>
              <span>{o.customer_name}<small className="muted">{o.city || o.pincode}</small></span>
              <strong>{formatPrice(o.total)}</strong>
              <span className={"status-pill is-" + o.status}>{STATUS[o.status]}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="co-panel">
        <h2>Setup</h2>
        <ul className="setup-list">
          {checks.map(([ok, text, link]) => (
            <li key={text} className={ok ? "is-ok" : "is-warn"}>{text}{link && <> · <button className="link-btn" onClick={() => go(...link)}>Open</button></>}</li>
          ))}
        </ul>
      </section>
    </>
  );
}

/* ---------- Orders ---------- */
function Orders({ filter, initial, open0, onChange, rev, onFilter }) {
  const status = initial;   // chosen in the side panel
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(open0 || null);
  useEffect(() => { const t = setTimeout(() => setSearch(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const [d, error, reload, update] = useLoad(`/admin/orders?status=${status}&q=${encodeURIComponent(search)}`, 120_000);
  useEffect(() => { if (rev) reload(); }, [rev, reload]); // new order broadcast
  const saved = (o) => { update((cur) => ({ orders: cur.orders.map((x) => (x.id === o.id ? o : x)) })); onChange(); };

  return (
    <>
      <div className="filters admin-filters">
        <div className="chips" role="group" aria-label="Show orders">
          {FILTERS.map(([id, label]) => <button key={id} className={"chip" + (filter === id ? " is-active" : "")} aria-pressed={filter === id} onClick={() => onFilter(id)}>{label}</button>)}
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

/* WhatsApp messages sent to the customer about this order, with delivery receipts from the WhatsApp webhook */
const WA_EVENT = { confirmed: "Order confirmed", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled" };
const WA_STATUS = { sent: "sent", delivered: "delivered ✓✓", read: "read ✓✓", failed: "failed", skipped: "not sent" };
function WaLog({ log }) {
  if (!log?.length) return null;
  return (
    <>
      <h3>WhatsApp to customer</h3>
      <ul className="wa-log">
        {log.map((e, i) => (
          <li key={i} className={"is-" + e.status}>
            <span>{WA_EVENT[e.event] || e.event}</span>
            <span>{WA_STATUS[e.status] || e.status}{e.error ? `: ${e.error}` : ""}</span>
            <small className="muted">{fmtDate(e.at)}</small>
          </li>
        ))}
      </ul>
    </>
  );
}

function AdminOrder({ o, open, toggle, onSaved }) {
  const initial = { status: o.status, tracking: o.tracking || "", admin_note: o.admin_note || "" };
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [notify, setNotify] = useState(true);   // WhatsApp the customer when the status changes to shipped / delivered / cancelled
  const dirty = Object.keys(f).some((k) => f[k] !== initial[k]);
  const willMessage = f.status !== o.status && ["shipped", "delivered", "cancelled"].includes(f.status);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async () => {
    setBusy(true); setMsg("");
    try {
      const saved = (await api("/admin/orders/" + o.id, { method: "PATCH", body: { ...f, notify } })).order;
      onSaved(saved);
      const last = willMessage && notify ? (saved.wa_log || []).at(-1) : null;
      setMsg(!last ? "Saved." : last.status === "sent" ? "Saved, and the customer was sent a WhatsApp update." : `Saved. WhatsApp update not sent: ${last.error}.`);
    }
    catch (e) { setMsg(e.message); }
    setBusy(false);
  };
  const off = couponOff(o);
  const first = o.customer_name.split(" ")[0];
  const waText = {
    placed: `Hi ${first}, thank you for your Norurey order ${o.order_number} (${formatPrice(o.total)})! Please pay by UPI to confirm it, or tell us if you'd like cash on delivery.`,
    paid: `Hi ${first}, thank you for your Norurey order ${o.order_number}! We're preparing it now.`,
    shipped: `Hi ${first}, your Norurey order ${o.order_number} has shipped.${f.tracking ? " Tracking: " + f.tracking : ""}`,
    delivered: `Hi ${first}, your Norurey order ${o.order_number} has been delivered. Hope you enjoy it!`
  }[f.status] || `Hi ${first}, about your Norurey order ${o.order_number}:`;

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
              Subtotal {formatPrice(o.subtotal)} · {off > 0 && <>Coupon {o.items[0].coupon} −{formatPrice(off)} · </>}Delivery {fees(o).delivery ? formatPrice(fees(o).delivery) : "free"} · {fees(o).codFee > 0 && <>COD fee {formatPrice(fees(o).codFee)} · </>}Total {formatPrice(o.total)} ·{" "}
              {PAYMENT(o)}
            </p>
            <h3>Deliver to</h3>
            <p>{o.customer_name}<br />{o.address}<br />{[o.city, o.pincode].filter(Boolean).join(" ")}</p>
            <p>
              <a href={telHref(o.phone)}>+91 {o.phone}</a>{o.phone_verified && <span className="verified"> ✓ verified</span>}
              {o.email && <> · <a href={"mailto:" + o.email}>{o.email}</a></>}
            </p>
            {o.notes && <p className="vegan-note">Customer note: {o.notes}</p>}
            {o.pack_coupon && <p className="vegan-note"><strong>Add this coupon card to the parcel:</strong> {o.pack_coupon} · 10% off a ₹500+ order · one use · expires in 30 days</p>}
            {o.notified_via && <p className="muted small">Shop alerted via {CHANNEL[o.notified_via] || o.notified_via}.</p>}
            <WaLog log={o.wa_log} />
          </div>
          <div>
            <label className="field"><span>Status</span>
              <select value={f.status} onChange={set("status")}>{Object.entries(STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
            <label className="field"><span>Courier and tracking number</span><input value={f.tracking} onChange={set("tracking")} placeholder="DTDC D12345678" /></label>
            <label className="field"><span>Private note</span><textarea rows={2} value={f.admin_note} onChange={set("admin_note")} /></label>
            {willMessage && (
              <label className="vegan-pick"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Send the customer a WhatsApp update{f.status === "shipped" && !f.tracking ? " (add the tracking number first)" : ""}</label>
            )}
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

// what a coupon took off: total = subtotal - coupon + delivery
// `shipping` = delivery fee + the COD fee for cash on delivery orders (the server adds both at checkout)
const COD_FEE = 50;
const fees = (o) => {
  const extra = Math.max(0, o.shipping || 0);
  const codFee = o.payment_provider === "razorpay-cod" ? Math.min(COD_FEE, extra) : 0;
  return { delivery: extra - codFee, codFee };
};
const couponOff = (o) => Math.max(0, o.subtotal + o.shipping - o.total);

function exportCsv(orders) {
  const cols = ["order_number", "created_at", "status", "customer_name", "phone", "email", "address", "city", "pincode", "items", "subtotal", "coupon", "discount", "delivery", "cod_fee", "total", "payment", "tracking", "notes"];
  const cell = (v) => {
    const s = String(v ?? "");
    return '"' + (/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; // ' stops spreadsheet formulas
  };
  const items = (o) => o.items.map((l) => `${l.name} ${l.w}${l.vegan ? " vegan" : ""} x${l.qty}`).join("; ");
  const rows = orders.map((o) => cols.map((c) => cell(c === "items" ? items(o) : c === "coupon" ? o.items[0]?.coupon : c === "discount" ? couponOff(o) : c === "delivery" ? fees(o).delivery : c === "cod_fee" ? fees(o).codFee : c === "payment" ? (o.payment_provider === "razorpay-cod" ? "Cash on delivery" : o.payment_provider) : o[c])).join(","));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + [cols.join(","), ...rows].join("\n")], { type: "text/csv" }));
  a.download = `norurey-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- Products ---------- */
const PRODUCT_STATUS = { available: "Available", ...STOCK_LABEL, hidden: "Hidden" };
const statusOptions = Object.entries(PRODUCT_STATUS).map(([v, label]) => <option key={v} value={v}>{label}</option>);

/* Reorder rows by dragging a handle (mouse or finger), or with the arrow keys on it. Pointer events, because the browser's
   own drag and drop doesn't work with touch on many phones. While dragging, rows move with CSS `order`, so the handle's
   element stays put and keeps receiving the drag; `onDrop(ids)` gets the new order. */
function useReorder(ids, onDrop) {
  const list = useRef(null), drag = useRef(null);   // drag: { id, y, ids }
  const [live, setLive] = useState(null);             // { id, ids } while dragging
  const moveTo = (all, id, to) => { const next = all.filter((x) => x !== id); next.splice(to, 0, id); return next; };

  const tick = () => {
    const g = drag.current;
    if (!g || !list.current) return;
    if (g.y < 160) window.scrollBy(0, -9); else if (g.y > window.innerHeight - 90) window.scrollBy(0, 9);   // near an edge: scroll
    const to = [...list.current.children].filter((el) => {   // its place = how many other rows have their middle above the pointer
      const r = el.getBoundingClientRect();
      return el.dataset.id !== g.id && r.top + r.height / 2 < g.y;
    }).length;
    if (g.ids.indexOf(g.id) !== to) { g.ids = moveTo(g.ids, g.id, to); setLive({ id: g.id, ids: g.ids }); }
    requestAnimationFrame(tick);
  };
  const end = (drop) => () => {
    const g = drag.current;
    drag.current = null; setLive(null);
    if (drop && g && g.ids.some((x, i) => x !== ids[i])) onDrop(g.ids);
  };
  const handle = (id) => ({
    onPointerDown: (e) => {
      if (e.button !== 0 || drag.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { id, y: e.clientY, ids };
      setLive({ id, ids });
      requestAnimationFrame(tick);
    },
    onPointerMove: (e) => { if (drag.current) drag.current.y = e.clientY; },
    onPointerUp: end(true), onPointerCancel: end(false),
    onKeyDown: (e) => {
      const to = ids.indexOf(id) + { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!(to >= 0 && to < ids.length)) return;   // other keys give NaN
      e.preventDefault();
      onDrop(moveTo(ids, id, to));
    }
  });
  const row = (id) => ({ "data-id": id, "data-dragging": live?.id === id || undefined, style: live ? { order: live.ids.indexOf(id) } : undefined });
  return { list, handle, row };
}

function Products({ go }) {
  const [d, error, reload, update] = useLoad("/admin/products");
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState("");   // id of the product whose status is being saved
  const [msg, setMsg] = useState("");
  const setStatus = async (p, status) => {
    setSaving(p.id); setMsg("");
    try {
      const r = await api("/admin/products/" + p.id, { method: "PATCH", body: { status } });
      update((cur) => ({ ...cur, products: cur.products.map((x) => (x.id === p.id ? r.product : x)) }));
    } catch (e) { setMsg(`${p.name}: ${e.message}`); }
    setSaving("");
  };
  const { toast, setShowDescriptions } = useShop();
  const [savingDesc, setSavingDesc] = useState(false);
  const toggleDescriptions = async (show) => {
    setSavingDesc(true); setMsg("");
    try {
      const r = await api("/admin/product-descriptions", { method: "PUT", body: { show } });
      update((cur) => ({ ...cur, showDescriptions: r.showDescriptions }));
      setShowDescriptions(r.showDescriptions);   // the shop in this tab follows at once
      toast(r.showDescriptions ? "Descriptions are on" : "Descriptions are off");
    } catch (e) { setMsg(`Descriptions weren't changed. ${e.message}`); }
    setSavingDesc(false);
  };
  const queue = useRef(Promise.resolve());   // one save at a time, so quick moves can't be stored out of order
  const reorder = useReorder(d?.products.map((p) => p.id) || [], (ids) => {
    setMsg("");
    update((cur) => ({ ...cur, products: ids.map((id, i) => ({ ...cur.products.find((p) => p.id === id), sort: i + 1 })) }));
    queue.current = queue.current.then(() => api("/admin/products/order", { method: "POST", body: { ids } }))
      .then(() => toast("Order saved"), (e) => { setMsg(`The new order wasn't saved. ${e.message}`); reload(); });
  });
  return (
    <>
      <div className="admin-bar">
        <p className="muted">Drag <strong>⠿</strong> to change the order products appear in the shop. Edit names, descriptions, pack sizes, prices and photos. Changes show in the shop within a minute. <strong>Coming soon</strong> and <strong>Out of stock</strong> products stay in the shop but can't be ordered; <strong>Hidden</strong> ones aren't shown at all.</p>
        <button className="btn btn-primary" onClick={() => setEditing({})}>Add product</button>
      </div>
      <Loading error={error} data={d} />
      {msg && <p className="form-msg is-error">{msg}</p>}
      {d && (
        <label className="co-panel desc-switch">
          <span><strong>Show descriptions on the website</strong><small>For all products at once, in the shop's product section. The full product pop-up always shows them.</small></span>
          <input type="checkbox" role="switch" checked={d.showDescriptions !== false} disabled={savingDesc} onChange={(e) => toggleDescriptions(e.target.checked)} />
        </label>
      )}
      {d?.veganUnset?.length > 0 && <p className="vegan-note is-ask">How much less should the vegan version of <strong>{d.veganUnset.join(", ")}</strong> packs cost? Until you choose, it's the same price. <button type="button" className="link-btn" onClick={() => go("offers")}>Set it in Offers</button></p>}
      <div className="prod-list" ref={reorder.list}>
        {d?.products.map((p) => (
          <div className={"co-panel prod-row" + (p.status === "hidden" ? " is-hidden" : "")} key={p.id} {...reorder.row(p.id)}>
            <button type="button" className="prod-grip" aria-label={`Move ${p.name}: drag, or press the up or down arrow key`} {...reorder.handle(p.id)}>⠿</button>
            <div className="prod-thumb">{p.image && <img src={p.image} alt="" loading="lazy" />}</div>
            <div>
              <strong>{p.name}</strong> {p.te && <span className="muted" lang="te">{p.te}</span>} {p.veganTag && <span className="vegan-tag">Vegan</span>}
              <p className="muted small">{p.cat} · {p.variants.map((v) => `${v.w} ${formatPrice(v.p)}`).join(" · ")} · {[p.image, ...p.gallery].filter(Boolean).length} photo(s)</p>
            </div>
            <select className="prod-status" data-status={p.status} aria-label={`Status of ${p.name}`} value={p.status} disabled={saving === p.id} onChange={(e) => setStatus(p, e.target.value)}>{statusOptions}</select>
            <button className="btn btn-outline" onClick={() => setEditing(p)}>Edit</button>
          </div>
        ))}
      </div>
      {editing && <ProductEditor product={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </>
  );
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

// Shrink a photo in the browser (max 1600 px) so uploads are fast; the server converts it to WebP.
async function shrink(file) {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error("That file isn't a photo we can read. Use a JPG, PNG or WebP."); });
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const blob = (await new Promise((r) => c.toBlob(r, "image/webp", 0.85)));
  return blob?.type === "image/webp" ? blob : new Promise((r) => c.toBlob(r, "image/jpeg", 0.85)); // Safari: JPEG
}

const MAX_PHOTOS = 6;

function ProductEditor({ product, onClose, onSaved }) {
  const isNew = !product.id;
  const [f, setF] = useState({
    id: "", name: "", te: "", cat: "sweet", desc: "", about: "", badge: "", image: "", gallery: [],
    variants: [{ w: "250g", p: "" }], vegan: false, veganTag: false, status: "available", sort: 100, ...product
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const input = (k) => ({ value: f[k] ?? "", onChange: (e) => set(k, e.target.value) });
  const setVariant = (i, k, v) => set("variants", f.variants.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const photos = [f.image, ...f.gallery].filter(Boolean);
  const setPhotos = (list) => setF((x) => ({ ...x, image: list[0] || "", gallery: list.slice(1) }));

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const upload = async (files) => {
    const list = [...files].slice(0, MAX_PHOTOS - photos.length);
    if (!list.length) return setMsg(`Up to ${MAX_PHOTOS} photos per product.`);
    setBusy(true);
    const added = [];
    try {
      for (const [i, file] of list.entries()) {
        if (file.size > 25 * 1024 * 1024) throw new Error("That photo is over 25 MB.");
        setMsg(`Uploading photo ${i + 1} of ${list.length}…`);
        const body = await shrink(file);
        added.push((await api("/admin/products/photo", { method: "POST", raw: body })).url);
      }
      setMsg("");
    } catch (e) { setMsg(e.message); }
    setF((x) => { const all = [x.image, ...x.gallery, ...added].filter(Boolean); return { ...x, image: all[0] || "", gallery: all.slice(1) }; });
    setBusy(false);
  };

  const missing = () => {
    if (f.name.trim().length < 2) return "Add the product name in English.";
    if (!f.te.trim()) return "Add the product name in Telugu.";
    if (f.desc.trim().length < 10) return "Add a short description (shown on the product card).";
    if (f.about.trim().length < 20) return "Add the full description (shown in the quick view).";
    if (!f.variants.length || f.variants.some((v) => !v.w.trim() || !(Number(v.p) > 0))) return "Every pack size needs a quantity (like 250g) and a price.";
    if (!photos.length) return "Add at least one photo.";
    return "";
  };

  const save = async (e) => {
    e.preventDefault();
    const problem = missing();
    if (problem) return setMsg(problem);
    const id = isNew ? slug(f.id || f.name) : f.id;
    if (!id) return setMsg("Add an English name (used for the product's link).");
    setBusy(true); setMsg("");
    try {
      await api("/admin/products/" + id, {
        method: "PUT",
        body: { ...f, id, sort: Number.parseInt(f.sort, 10) || 100, variants: f.variants.map((v) => ({ w: v.w.trim(), p: Number(v.p) })) }
      });
      onSaved();
    } catch (err) { setMsg(err.message); setBusy(false); }
  };

  const remove = async () => {
    if (!window.confirm(`Delete ${product.name} for good? Its photos are deleted too. Past orders keep their details. (To just stop selling it, set its status to Hidden or Out of stock instead.)`)) return;
    setBusy(true);
    try { await api("/admin/products/" + product.id, { method: "DELETE" }); onSaved(); }
    catch (err) { setMsg(err.message); setBusy(false); }
  };

  return (
    <div className="modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal-card editor" role="dialog" aria-modal="true" aria-labelledby="ed-title" onSubmit={save} noValidate>
        <button type="button" className="icon-btn pm-close" onClick={onClose} aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        <h3 id="ed-title">{isNew ? "Add product" : "Edit " + product.name}</h3>
        <p className="muted small">All fields marked * are needed before the product can be saved.</p>
        <div className="field-row">
          <label className="field"><span>Name in English *</span><input {...input("name")} placeholder="Murukulu" /></label>
          <label className="field"><span>Name in Telugu *</span><input {...input("te")} lang="te" placeholder="మురుకులు" /></label>
        </div>
        <div className="field-row">
          <label className="field"><span>Category *</span>
            <select value={f.cat} onChange={(e) => set("cat", e.target.value)}><option value="spicy">Spicy</option><option value="sweet">Sweet</option><option value="podi">Podi</option></select>
          </label>
          <label className="field"><span>Badge (optional)</span><input {...input("badge")} placeholder="Bestseller" /></label>
          <label className="field"><span>Position in list</span><input {...input("sort")} inputMode="numeric" /></label>
        </div>
        <label className="field"><span>Short description * (on the product card)</span><input {...input("desc")} maxLength={300} placeholder="Crunchy rice-flour spirals with sesame and ajwain." /></label>
        <label className="field"><span>Full description * (in the quick view; English or Telugu)</span><textarea rows={4} {...input("about")} maxLength={1000} /></label>

        <p className="pm-label">Pack sizes (quantity) and prices *</p>
        {f.variants.map((v, i) => (
          <div className="variant-edit" key={i}>
            <input value={v.w} onChange={(e) => setVariant(i, "w", e.target.value)} placeholder="250g / 1kg / 10 pcs" aria-label="Quantity" maxLength={12} />
            <input value={v.p} onChange={(e) => setVariant(i, "p", e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Price ₹" aria-label="Price in rupees" />
            <button type="button" className="link-btn" onClick={() => set("variants", f.variants.filter((_, j) => j !== i))} disabled={f.variants.length === 1}>Remove</button>
          </div>
        ))}
        <button type="button" className="link-btn" onClick={() => set("variants", [...f.variants, { w: "", p: "" }])}>+ Add a pack size</button>

        <p className="pm-label">Photos * (first one is the main photo; saved as WebP)</p>
        <div className="photo-edit">
          {photos.map((src, i) => (
            <figure key={src}>
              <img src={src} alt="" />
              <figcaption>
                {i === 0 ? <strong>Main</strong> : <button type="button" className="link-btn" onClick={() => setPhotos([src, ...photos.filter((x) => x !== src)])}>Make main</button>}
                <button type="button" className="link-btn" onClick={() => setPhotos(photos.filter((x) => x !== src))}>Remove</button>
              </figcaption>
            </figure>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className={"btn btn-outline photo-add" + (busy ? " is-disabled" : "")}>
              {photos.length ? "Add photos" : "Upload photos"}
              <input type="file" accept="image/*" multiple hidden disabled={busy} onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
            </label>
          )}
        </div>

        {/* one or the other: a product that's always vegan has no separate vegan version */}
        <label className="vegan-pick"><input type="checkbox" checked={f.veganTag} onChange={(e) => setF((x) => ({ ...x, veganTag: e.target.checked, vegan: x.vegan && !e.target.checked }))} /> Always vegan (customers find it with the Vegan filter)</label>
        <label className="vegan-pick"><input type="checkbox" checked={f.vegan} onChange={(e) => setF((x) => ({ ...x, vegan: e.target.checked, veganTag: x.veganTag && !e.target.checked }))} /> Offer a vegan version (customers can tick it; it costs a little less, set in Offers)</label>
        <label className="field"><span>Status in the shop</span><select value={f.status} onChange={(e) => set("status", e.target.value)}>{statusOptions}</select></label>

        {msg && <p className={"form-msg" + (/Uploading/.test(msg) ? "" : " is-error")}>{msg}</p>}
        <div className="hero-ctas">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Please wait…" : "Save product"}</button>
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
          {!isNew && <button type="button" className="link-btn danger" onClick={remove} disabled={busy}>Delete product</button>}
        </div>
      </form>
    </div>
  );
}

/* ---------- Contact messages ---------- */
// Everyone who has logged in on the website. A customer is added once, at their first login.
function Customers() {
  const [d, error] = useLoad("/admin/customers");
  const [find, setFind] = useState("");
  const words = find.trim().toLowerCase();
  const list = d?.customers.filter((c) => !words || String(c.customer_no) === words.replace(/^#/, "") || [c.name, c.email, c.phone].some((v) => (v || "").toLowerCase().includes(words)));
  return (
    <>
      <Loading error={error} data={d} />
      {d?.customers.length === 0 && <p className="muted center">No customers yet. They appear here after their first login on the website.</p>}
      {d?.customers.length > 0 && (
        <>
          <label className="field customer-find"><span>{d.customers.length} {d.customers.length === 1 ? "customer" : "customers"}</span>
            <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search by ID, name, phone or email" /></label>
          {list.length === 0 && <p className="muted center">No customer matches that.</p>}
          <div className="order-list">
            {list.map((c) => (
              <article className="co-panel order-card" key={c.customer_no}>
                <header>
                  <div><strong>#{c.customer_no} · {c.name || "No name given"}</strong><p className="muted small">Joined {fmtDate(c.created_at)}</p></div>
                  <span>{c.orders ? <>{c.orders} {c.orders === 1 ? "order" : "orders"} · <strong>{formatPrice(c.total)}</strong></> : <span className="muted">No orders yet</span>}</span>
                </header>
                <footer>
                  {c.phone ? <a href={telHref(c.phone)}>{c.phone}</a> : <span className="muted small">Phone not given yet</span>}
                  {c.phone && <a href={`https://wa.me/91${c.phone}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                  {c.email && <a href={"mailto:" + c.email}>{c.email}</a>}
                </footer>
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function Messages() {
  const [d, error, reload, update] = useLoad("/admin/messages");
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
            {d.canReply && m.message.startsWith("WhatsApp: ") && Date.now() - new Date(m.created_at) < 864e5 && <Reply id={m.id} onSent={reload} />}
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

// Answer a customer's WhatsApp message (WhatsApp allows this for 24 hours after they write)
function Reply({ id, onSent }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const send = async (e) => {
    e.preventDefault(); setMsg("Sending…");
    try { await api(`/admin/messages/${id}/reply`, { method: "POST", body: { text } }); setText(""); setMsg("Sent."); onSent(); }
    catch (err) { setMsg(err.message); }
  };
  return (
    <form className="coupon" onSubmit={send}>
      <div className="coupon-row is-reply"><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply on WhatsApp" aria-label="Reply on WhatsApp" maxLength={2000} /><button className="btn btn-primary" disabled={!text.trim() || msg === "Sending…"}>Send</button></div>
      {msg && <p className="muted small">{msg}</p>}
    </form>
  );
}

/* ---------- Settings: WhatsApp order alerts + contact details shown on the site ---------- */
const CALLMEBOT_NUMBER = "34610068506"; // from callmebot.com (check there if it doesn't reply)
const CONTACT_FIELDS = [
  ["contact_phone", "Phone number", "+91 98765 43210"], ["contact_whatsapp", "WhatsApp number (if different)", "98765 43210"],
  ["contact_email", "Email", "hello@norurey.in"], ["contact_address", "Address / area", "Hyderabad, Telangana, India"],
  ["contact_hours", "Hours", "Mon – Sat · 9 AM – 8 PM"], ["contact_instagram", "Instagram link", "https://instagram.com/…"]
];

function Settings({ view, go }) {
  const [d, error] = useLoad("/admin/settings");
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState({ alert: "", save: "" });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (d && !f) setF(d.settings); }, [d, f]);
  useEffect(() => { setMsg({ alert: "", save: "" }); }, [view]);
  if (!f) return <Loading error={error} data={d} />;
  const input = (k) => ({ value: f[k] || "", onChange: (e) => setF((x) => ({ ...x, [k]: e.target.value })) });

  const save = async (e) => {
    e?.preventDefault();
    setBusy(true); setMsg((m) => ({ ...m, save: "" }));
    try {
      const r = await api("/admin/settings", { method: "PUT", body: f });
      setF(r.settings); setMsg((m) => ({ ...m, save: "Saved." }));
      return true;
    } catch (err) { setMsg((m) => ({ ...m, save: err.message })); return false; }
    finally { setBusy(false); }
  };
  const testAlert = async () => {
    if (!(await save())) return;
    setMsg((m) => ({ ...m, alert: "Sending a test alert…" }));
    try {
      const r = await api("/admin/test-alert", { method: "POST" });
      setMsg((m) => ({ ...m, alert: r.via === "none" ? "No alert went out. Check the number and the CallMeBot key." : `Sent via ${CHANNEL[r.via]}. Check your WhatsApp.` }));
    } catch (err) { setMsg((m) => ({ ...m, alert: err.message })); }
  };
  const saveBtn = <><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>{msg.save && <p className="muted small">{msg.save}</p>}</>;

  // what each row shows on the right, so the list doubles as a status overview
  const filled = CONTACT_FIELDS.filter(([k]) => f[k]).length;
  const state = {
    alerts: f.callmebot_key ? "Set up" : "Not set up",
    whatsapp: d.whatsapp?.ready ? "Connected" : "Not connected",
    delivery: `₹${f.shipping_fee || 50}, free from ₹${Number(f.free_shipping_above || 1000).toLocaleString("en-IN")}`,
    contact: `${filled} of ${CONTACT_FIELDS.length} filled`,
    messages: "Editable",
    password: ""
  };

  if (!view) return (
    <ul className="settings-rows">
      {SETTINGS_ROWS.map(([id, title, text]) => (
        <li key={id}>
          <button onClick={() => go("settings", { view: id })}>
            <span><strong>{title}</strong><small className="muted">{text}</small></span>
            {state[id] && <span className="settings-state">{state[id]}</span>}
            <span className="settings-chevron" aria-hidden="true">›</span>
          </button>
        </li>
      ))}
    </ul>
  );

  const back = <button className="link-btn settings-back" onClick={() => go("settings")}>‹ All settings</button>;
  return (
    <div className="settings-page">
      {back}
      {view === "alerts" && (
        <section className="co-panel">
          <h2>WhatsApp alerts for new orders</h2>
          <p className="muted small">Every new order is sent to this WhatsApp number with the items, total, name, phone and address.</p>
          <label className="field"><span>Your WhatsApp number</span><input {...input("owner_whatsapp")} inputMode="tel" placeholder={d.defaultOwner ? "+" + d.defaultOwner + " (admin number)" : "98765 43210"} /></label>
          <ol className="steps">
            <li>On the phone with that WhatsApp, tap{" "}
              <a href={`https://wa.me/${CALLMEBOT_NUMBER}?text=${encodeURIComponent("I allow callmebot to send me messages")}`} target="_blank" rel="noopener noreferrer">this link</a>{" "}
              and press send. (It messages CallMeBot, a free alert service: <a href="https://www.callmebot.com/blog/free-api-whatsapp-messages/" target="_blank" rel="noopener noreferrer">how it works</a>.)</li>
            <li>Within a minute you get a reply with your <strong>API key</strong>. Paste it here:</li>
          </ol>
          <label className="field"><span>CallMeBot API key</span><input {...input("callmebot_key")} inputMode="numeric" autoComplete="off" placeholder="123456" /></label>
          <div className="hero-ctas">
            <button type="button" className="btn btn-primary" onClick={testAlert} disabled={busy}>Save and send a test alert</button>
          </div>
          {msg.alert && <p className="muted small">{msg.alert}</p>}
        </section>
      )}
      {view === "delivery" && (
        <form className="co-panel" onSubmit={save}>
          <h2>Delivery charges</h2>
          <p className="muted small">Added at checkout by Razorpay. Leave a box empty to use the default (₹50, free from ₹1,000). Set the charge to 0 for free delivery on every order.</p>
          <div className="field-row">
            <label className="field"><span>Delivery charge (₹)</span><input {...input("shipping_fee")} inputMode="numeric" placeholder="50" /></label>
            <label className="field"><span>Free delivery on orders from (₹)</span><input {...input("free_shipping_above")} inputMode="numeric" placeholder="1000" /></label>
          </div>
          {saveBtn}
        </form>
      )}
      {view === "contact" && (
        <form className="co-panel" onSubmit={save}>
          <h2>Contact details on the website</h2>
          <p className="muted small">Shown in the footer, About and policy pages. Leave a field empty to hide it.</p>
          {CONTACT_FIELDS.map(([k, label, ph]) => <label className="field" key={k}><span>{label}</span><input {...input(k)} placeholder={ph} /></label>)}
          {saveBtn}
        </form>
      )}
      {view === "messages" && (
        <form className="co-panel" onSubmit={save}>
          <h2>Order email and WhatsApp greeting</h2>
          <p className="muted small">These settings customize the illustrated order alert and the default message opened by the website's WhatsApp buttons.</p>
          <label className="field"><span>Email headline</span><input {...input("order_email_subject")} maxLength={120} placeholder="A new order is in the pantry!" /></label>
          <label className="field"><span>Email introduction</span><textarea {...input("order_email_intro")} rows={3} maxLength={500} placeholder="Fresh order received. Here are the details to prepare and deliver it." /></label>
          <label className="field"><span>Email sign-off</span><textarea {...input("order_email_footer")} rows={2} maxLength={500} placeholder="Made with love in Hyderabad · Norurey" /></label>
          <label className="field"><span>Floating WhatsApp button message</span><textarea {...input("whatsapp_floating_message")} rows={3} maxLength={500} placeholder="Hi Norurey! I have a question about your snacks." /></label>
          <label className="field"><span>Contact and footer button message</span><textarea {...input("whatsapp_contact_message")} rows={3} maxLength={500} placeholder="Hi Norurey! I'd like to know more." /></label>
          <label className="field"><span>Order on WhatsApp button message</span><textarea {...input("whatsapp_order_message")} rows={3} maxLength={500} placeholder="Hi Norurey, I'd like to order: {{items}}" /></label>
          <p className="muted small">Use <code>{"{{items}}"}</code> in the order message to insert the products in the customer's cart.</p>
          {saveBtn}
        </form>
      )}
      {view === "whatsapp" && <WhatsAppBusiness />}
      {view === "password" && <AdminPassword />}
    </div>
  );
}

/* WhatsApp Business (Cloud API): the owner pastes four values from Meta; the server checks them, saves them, switches the
   number on and submits the message templates. Keys are never sent back to this page. */
const WA_KEY = { owner: "New-order alert to you", confirmed: "Order confirmed", shipped: "Order shipped", delivered: "Order delivered", cancelled: "Order cancelled" };
const WA_TPL = { APPROVED: ["Approved", "is-paid"], PENDING: ["Waiting for Meta", "is-placed"], REJECTED: ["Rejected", "is-cancelled"], "": ["Not sent yet", ""] };
const WEBHOOK_URL = "https://norurey.in/api/whatsapp/webhook";
const ext = (href, text) => <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>;
function WhatsAppBusiness() {
  const [wa, error, reload] = useLoad("/admin/whatsapp");
  const [f, setF] = useState({ token: "", phoneId: "", wabaId: "", appSecret: "", pin: "" });
  const [steps, setSteps] = useState(null);
  const [to, setTo] = useState("");
  const [event, setEvent] = useState("confirmed");
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState("");
  const [copied, setCopied] = useState("");
  if (!wa) return <section className="co-panel"><h2>WhatsApp Business messages</h2><Loading error={error} data={wa} /></section>;
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); setCopied(text); setTimeout(() => setCopied(""), 1500); } catch { /* clipboard blocked */ } };
  const input = (k) => ({ value: f[k], onChange: (e) => setF((x) => ({ ...x, [k]: e.target.value.trim() })), autoComplete: "off", spellCheck: false });
  const secret = { style: { WebkitTextSecurity: "disc" } };   // not type=password: browsers fill saved passwords into those

  const connect = async (e) => {
    e.preventDefault(); setBusy("connect"); setSteps(null);
    try {
      const r = await api("/admin/whatsapp/connect", { method: "POST", body: f });
      setSteps(r.steps);
      if (r.steps[0].ok) setF((x) => ({ ...x, token: "", appSecret: "", pin: "" }));
      await reload();
    } catch (err) { setSteps([{ name: "Couldn't connect", ok: false, note: err.message }]); }
    setBusy("");
  };
  const test = async (e) => {
    e.preventDefault(); setBusy("test"); setResult("");
    try {
      const r = await api("/admin/whatsapp-test", { method: "POST", body: { to, event } });
      setResult(r.status === "sent" ? "Sent. Check that phone's WhatsApp." : `Not sent: ${r.error}`);
    } catch (err) { setResult(err.message); }
    setBusy("");
  };
  const row = (ok, text) => <li key={text} className={ok ? "is-ok" : "is-warn"}>{text}</li>;
  const approved = wa.templates.filter((t) => t.status === "APPROVED").length;
  const copyRow = (label, text) => (
    <p className="wa-copy"><span>{label}</span><code>{text}</code><button type="button" className="link-btn" onClick={() => copy(text)}>{copied === text ? "Copied" : "Copy"}</button></p>
  );
  return (
    <section className="co-panel settings-pw wa-business">
      <h2>WhatsApp Business messages</h2>
      <p className="muted small">Customers get WhatsApp messages when their order is confirmed, shipped, delivered or cancelled, and you get every new order. Their replies appear in Messages, where you can answer them.</p>
      <ul className="setup-list">
        {row(wa.ready && !wa.error, wa.error ? `Meta says: ${wa.error}` : wa.ready ? `Connected${wa.phone ? `: ${wa.phone.verified_name || ""} ${wa.phone.display_phone_number}` : ""}` : "Not connected yet: follow the steps below")}
        {wa.ready && row(approved === wa.templates.length, `${approved} of ${wa.templates.length} message templates approved by Meta`)}
        {wa.ready && row(Boolean(wa.webhookAt), wa.webhookAt ? "Receipts and replies are connected" : "Receipts and replies: do step 4 below")}
      </ul>

      <h3>Connect your Meta account</h3>
      <p className="muted small">Use a number that isn't on the normal WhatsApp app: once connected here, it can't be used in the app. A spare SIM is easiest, and your current number stays on your phone for chats.</p>
      <ol className="steps">
        <li>In {ext("https://developers.facebook.com/apps", "Meta for Developers")}, tap <strong>Create app</strong>, choose <strong>Connect with customers through WhatsApp</strong> and your business. Then open <strong>API Setup</strong>, add and verify your number, and copy the <strong>Phone number ID</strong> and the <strong>WhatsApp Business Account ID</strong> (Meta may call it Messaging account ID). In <strong>App settings → Basic</strong>, copy the <strong>App secret</strong>.</li>
        <li>In {ext("https://business.facebook.com/settings/system-users", "Business settings → System users")}, add an <strong>Admin</strong> user. Assign it your app and your WhatsApp account with full control, then <strong>Generate token</strong>: expiry <strong>Never</strong>, tick <code>whatsapp_business_messaging</code> and <code>whatsapp_business_management</code>.</li>
        <li>Paste them here and connect. The message templates are sent to Meta for you.
          <form className="wa-connect" onSubmit={connect}>
            <label className="field"><span>Access token</span><input {...input("token")} {...secret} placeholder={wa.ready ? "Saved. Paste only to replace it" : "EAA…"} /></label>
            <div className="field-row">
              <label className="field"><span>Phone number ID</span><input {...input("phoneId")} inputMode="numeric" placeholder={wa.phoneId || "106540352242922"} /></label>
              <label className="field"><span>WhatsApp Business Account ID</span><input {...input("wabaId")} inputMode="numeric" placeholder={wa.wabaId || "102290129340398"} /></label>
            </div>
            <div className="field-row">
              <label className="field"><span>App secret</span><input {...input("appSecret")} {...secret} placeholder={wa.hasSecret ? "Saved. Paste only to replace it" : "32 letters and numbers"} /></label>
              <label className="field"><span>6-digit PIN (choose one, note it down)</span><input {...input("pin")} inputMode="numeric" maxLength={6} placeholder="Or the number's existing PIN" /></label>
            </div>
            <button className="btn btn-primary" disabled={Boolean(busy)}>{busy === "connect" ? "Connecting…" : wa.ready ? "Connect again" : "Connect WhatsApp"}</button>
            {steps && <ul className="setup-list" role="status">{steps.map((s) => row(s.ok, s.name + (s.note ? `: ${s.note}` : "")))}</ul>}
          </form>
        </li>
        <li>Back in your Meta app, open <strong>WhatsApp → Configuration → Webhook</strong>, paste these two, tap <strong>Verify and save</strong>, and switch on <code>messages</code>.
          {copyRow("Callback URL", WEBHOOK_URL)}
          {wa.verifyToken ? copyRow("Verify token", wa.verifyToken) : <p className="muted small">The verify token appears here after step 3.</p>}
        </li>
        <li>Publish the app (privacy policy: <code>https://norurey.in/privacy</code>) and add a payment card in {ext("https://business.facebook.com/wa/manage/home", "WhatsApp Manager")}. Meta charges a small amount per message.</li>
      </ol>

      <h3>Message templates</h3>
      <ul className="wa-templates">
        {wa.templates.map((t) => {
          const [label, cls] = WA_TPL[t.status] || [t.status.toLowerCase(), "is-placed"];
          return (
            <li key={t.key}>
              <div className="wa-tpl-head"><strong>{WA_KEY[t.key] || t.key}</strong><span className="muted small">to {t.to}</span><span className={"status-pill " + cls}>{label}</span></div>
              <pre>{t.body}</pre>
              {t.reason && <p className="form-msg is-error">Meta's reason: {t.reason.toLowerCase().replace(/_/g, " ")}. Edit <code>{t.name}</code> in WhatsApp Manager and send it again.</p>}
            </li>
          );
        })}
      </ul>
      <form className="wa-test" onSubmit={test}>
        <h3>Send a test message</h3>
        <div className="field-row">
          <label className="field"><span>WhatsApp number</span><input value={to} onChange={(e) => setTo(e.target.value)} inputMode="tel" placeholder="98765 43210" /></label>
          <label className="field"><span>Message</span>
            <select value={event} onChange={(e) => setEvent(e.target.value)}>{Object.keys(WA_KEY).filter((k) => k !== "owner").map((k) => <option key={k} value={k}>{WA_KEY[k]}</option>)}</select>
          </label>
        </div>
        <button className="btn btn-primary" disabled={Boolean(busy) || !wa.ready}>{busy === "test" ? "Sending…" : "Send test"}</button>
        {result && <p className="muted small">{result}</p>}
      </form>
    </section>
  );
}

/* Password for the admin sign-in (Supabase Auth stores it hashed; it never reaches our server or database tables). */
function AdminPassword() {
  const [pw, setPw] = useState({ a: "", b: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    if (pw.a.length < 8) return setMsg("Use at least 8 characters.");
    if (pw.a !== pw.b) return setMsg("The two passwords don't match.");
    setBusy(true); setMsg("");
    const { error } = await supabase.auth.updateUser({ password: pw.a });
    setBusy(false);
    if (error) return setMsg(/different|same/i.test(error.message) ? "That's already your password." : error.message);
    setPw({ a: "", b: "" });
    setMsg("Password saved. Next time, sign in with your email and this password.");
  };
  return (
    <form className="co-panel settings-pw" onSubmit={save}>
      <h2>Admin password</h2>
      <p className="muted small">Sign in at norurey.in/login with your admin email and this password. Forgot it? The sign-in page can still email you a one-time link.</p>
      <div className="field-row">
        <label className="field"><span>New password</span><input type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw((x) => ({ ...x, a: e.target.value }))} /></label>
        <label className="field"><span>Repeat new password</span><input type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw((x) => ({ ...x, b: e.target.value }))} /></label>
      </div>
      <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save password"}</button>
      {msg && <p className="muted small">{msg}</p>}
    </form>
  );
}
