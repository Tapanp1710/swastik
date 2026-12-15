import { useEffect, useState } from "react";
import { api } from "../lib/api.js";

/* Admin → Offers: coupon codes customers type at checkout, and how much less the vegan version costs. */

const EMPTY = { code: "", type: "percent", value: "", max: "", min: "", until: "", limit: "", show: true, active: true };
const day = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export default function Offers() {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState("");
  const [editing, setEditing] = useState(null);   // the coupon in the form
  useEffect(() => { api("/admin/coupons").then(setD).catch((e) => setMsg(e.message)); }, []);
  if (!d) return <p className={msg ? "form-msg is-error" : "muted"}>{msg || "Loading…"}</p>;
  const done = (r) => { setD((x) => ({ ...x, coupons: r.coupons })); setEditing(null); };

  return (
    <>
      <section className="co-panel">
        <div className="admin-bar"><h2>Coupon codes</h2><button className="btn btn-primary" onClick={() => setEditing({ ...EMPTY, isNew: true })}>Add coupon</button></div>
        <p className="muted small">Customers type the code on the checkout page. Changes show in the shop within a minute.</p>
        {d.coupons.length === 0 && <p className="muted">No coupons yet.</p>}
        <ul className="coupon-list">
          {d.coupons.map((c) => (
            <li key={c.code}>
              <div>
                <strong className="coupon-code">{c.code}</strong> <span className={"status-pill" + (c.state === "On" ? " is-paid" : " is-cancelled")}>{c.state}</span>
                <p>{c.label}</p>
                <p className="muted small">
                  Used {c.used}{c.limit ? ` of ${c.limit}` : ""} {c.used === 1 && !c.limit ? "time" : "times"} · {c.until ? `until ${day(c.until)}` : "no end date"} · {c.show ? "shown in the shop" : "private"}
                </p>
              </div>
              <button className="btn btn-outline" onClick={() => setEditing(c)}>Edit</button>
            </li>
          ))}
        </ul>
      </section>
      <VeganPrice defaults={d.veganOff} />
      {editing && <CouponForm coupon={editing} onClose={() => setEditing(null)} onSaved={done} />}
    </>
  );
}

function CouponForm({ coupon, onClose, onSaved }) {
  const [f, setF] = useState(() => ({ ...coupon, max: coupon.max || "", min: coupon.min || "", limit: coupon.limit || "" }));
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const number = (k, placeholder) => ({ value: f[k], onChange: (e) => set(k, e.target.value.replace(/\D/g, "")), inputMode: "numeric", placeholder });
  const percent = f.type === "percent";
  const run = async (method, body) => {
    setBusy(true); setMsg("");
    try { onSaved(await api("/admin/coupons/" + encodeURIComponent(f.code.trim() || "-"), { method, body })); }
    catch (e) { setMsg(e.message); setBusy(false); }
  };
  return (
    <div className="modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal-card editor" role="dialog" aria-modal="true" aria-labelledby="cp-title" noValidate onSubmit={(e) => { e.preventDefault(); run("PUT", f); }}>
        <button type="button" className="icon-btn pm-close" onClick={onClose} aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        <h3 id="cp-title">{coupon.isNew ? "Add coupon" : "Edit " + coupon.code}</h3>
        <label className="field"><span>Code *</span><input value={f.code} disabled={!coupon.isNew} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} maxLength={20} placeholder="WELCOME10" autoCapitalize="characters" spellCheck="false" /></label>
        <div className="field-row">
          <label className="field"><span>Discount *</span><select value={f.type} onChange={(e) => set("type", e.target.value)}><option value="percent">Percentage off</option><option value="flat">Rupees off</option></select></label>
          <label className="field"><span>{percent ? "How many %" : "How many ₹"} *</span><input {...number("value", percent ? "10" : "50")} /></label>
          {percent && <label className="field"><span>At most ₹ off</span><input {...number("max", "No limit")} /></label>}
        </div>
        <div className="field-row">
          <label className="field"><span>Minimum order ₹{percent ? "" : " *"}</span><input {...number("min", percent ? "None" : "300")} /></label>
          <label className="field"><span>Last day</span><input type="date" value={f.until} onChange={(e) => set("until", e.target.value)} /></label>
          <label className="field"><span>Total uses allowed</span><input {...number("limit", "No limit")} /></label>
        </div>
        <label className="vegan-pick"><input type="checkbox" checked={f.show} onChange={(e) => set("show", e.target.checked)} /> Show it to everyone in the cart and at checkout (untick for a private code you share yourself)</label>
        <label className="vegan-pick"><input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> On (untick to pause it)</label>
        {msg && <p className="form-msg is-error">{msg}</p>}
        <div className="hero-ctas">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Please wait…" : "Save coupon"}</button>
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
          {!coupon.isNew && <button type="button" className="link-btn danger" disabled={busy} onClick={() => { if (window.confirm(`Delete ${coupon.code}? Customers can't use it any more. Past orders keep their discount.`)) run("DELETE"); }}>Delete coupon</button>}
        </div>
      </form>
    </div>
  );
}

// The vegan version of a product (Admin → Products → "Offer a vegan version") costs this much less
function VeganPrice({ defaults }) {
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { api("/admin/settings").then(({ settings: s }) => setF((x) => x || { vegan_off_small: s.vegan_off_small || String(defaults.small), vegan_off_big: s.vegan_off_big || String(defaults.big) })).catch((e) => setMsg(e.message)); }, [defaults]);
  const save = async (e) => {
    e.preventDefault(); setMsg("Saving…");
    try { await api("/admin/settings", { method: "PUT", body: { vegan_off_small: f.vegan_off_small || "0", vegan_off_big: f.vegan_off_big || "0" } }); setMsg("Saved. The shop shows it within a minute."); }
    catch (err) { setMsg(err.message); }
  };
  const input = (k) => ({ value: f[k], onChange: (e) => { setMsg(""); setF((x) => ({ ...x, [k]: e.target.value.replace(/\D/g, "") })); }, inputMode: "numeric", placeholder: "0" });
  return (
    <form className="co-panel" onSubmit={save}>
      <h2>Vegan price</h2>
      <p className="muted small">When a customer ticks Vegan, the pack costs this much less. It applies to products with "Offer a vegan version" ticked, not to ones that are always vegan. Use 0 for the same price.</p>
      {f && <div className="field-row">
        <label className="field"><span>Smallest pack: ₹ less</span><input {...input("vegan_off_small")} /></label>
        <label className="field"><span>Bigger packs: ₹ less</span><input {...input("vegan_off_big")} /></label>
      </div>}
      <button className="btn btn-primary" disabled={!f}>Save</button>
      {msg && <p className="muted small">{msg}</p>}
    </form>
  );
}
