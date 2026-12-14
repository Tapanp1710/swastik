import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { formatPrice } from "../config.js";

/* Admin → Reports: sales and order history. One date range scopes everything below it.
   Charts are plain SVG (no chart library): one hue (#B3123F, validated for lightness, chroma and contrast on white),
   thin marks, hairline grid, a hover/focus tooltip on every chart, and a table with every number. */

const RANGES = [[7, "Last 7 days"], [30, "Last 30 days"], [90, "Last 90 days"], [365, "Last 12 months"], [0, "All time"]];
const STATUS = { placed: "New (cash on delivery)", paid: "Paid, to ship", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ₹ in Indian units: ₹850, ₹1.2K, ₹45K, ₹1.5L, ₹12L
const compact = (n) => {
  const f = (v, d) => v.toFixed(d).replace(/\.0$/, "");
  return n >= 1e5 ? "₹" + f(n / 1e5, n >= 1e6 ? 0 : 1) + "L" : n >= 1e3 ? "₹" + f(n / 1e3, n >= 1e4 ? 0 : 1) + "K" : "₹" + Math.round(n);
};
const plural = (n, w) => `${n.toLocaleString("en-IN")} ${w}${n === 1 ? "" : "s"}`;
const bucketLabel = (key, bucket, long = false) => {
  const [y, m, d] = key.split("-").map(Number);
  if (bucket === "month") return `${MONTHS[m - 1]} ${long ? y : String(y).slice(2)}`;
  return (bucket === "week" && long ? "Week of " : "") + `${d} ${MONTHS[m - 1]}`;
};

const dayLabel = (key, bucket) => bucketLabel(key, "day") + (bucket === "day" ? "" : " " + key.slice(0, 4));   // years shown on long ranges

export default function Reports({ view = "overview" }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    setBusy(true); setError("");
    api(`/admin/reports?days=${days}`)
      .then((d) => { if (live) setData(d); })
      .catch((e) => { if (live) setError(e.message); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [days]);

  return (
    <div className="reports">
      <div className="report-filters" role="group" aria-label="Date range">
        {RANGES.map(([d, label]) => (
          <button key={d} className={"chip" + (days === d ? " is-active" : "")} aria-pressed={days === d} onClick={() => setDays(d)}>{label}</button>
        ))}
      </div>
      {error && <p className="form-msg is-error">{error}</p>}
      {!data ? <p className="muted">{error ? "" : "Loading reports…"}</p> : (
        <div className={"reports-body" + (busy ? " is-busy" : "")}>
          {view === "overview" && <Kpis t={data.totals} p={data.previous} days={days} />}
          <div className="report-grid">
            {view === "overview" && (<>
              <Card title="Revenue" sub={`by ${data.range.bucket}, ${dayLabel(data.range.from, data.range.bucket)} to ${dayLabel(data.range.to, data.range.bucket)}`} wide>
                <TimeChart kind="column" points={data.series} get={(p) => p.revenue} fmt={formatPrice} axis={compact} bucket={data.range.bucket}
                  extra={(p) => plural(p.orders, "order")} />
              </Card>
              <Card title="Orders" sub={`by ${data.range.bucket}`} wide>
                <TimeChart kind="line" points={data.series} get={(p) => p.orders} fmt={(v) => plural(v, "order")} axis={(v) => String(v)} bucket={data.range.bucket}
                  extra={(p) => formatPrice(p.revenue)} integer />
              </Card>
            </>)}
            {view === "products" && (
              <Card title="Best-selling products" sub="by revenue" wide>
                <BarList rows={data.products} value={(r) => r.revenue} fmt={formatPrice} sub={(r) => plural(r.qty, "pack")} />
              </Card>
            )}
            {view === "cities" && (
              <Card title="Sales by city" sub="by revenue" wide>
                <BarList rows={data.cities} value={(r) => r.revenue} fmt={formatPrice} sub={(r) => plural(r.orders, "order")} />
              </Card>
            )}
            {view === "packs" && (<>
              <Card title="Pack sizes" sub="packs sold">
                <BarList rows={data.packs} value={(r) => r.qty} fmt={(v) => plural(v, "pack")} sub={(r) => formatPrice(r.revenue)} />
              </Card>
              <Card title="Vegan" sub="share of packs ordered vegan">
                <Meter label="Vegan packs" part={data.vegan.qty} whole={data.vegan.of} />
              </Card>
            </>)}
            {view === "status" && (
              <Card title="Orders by status" sub="including cancelled" wide>
                <BarList rows={Object.entries(data.statuses).map(([k, v]) => ({ key: STATUS[k] || k, n: v }))} value={(r) => r.n} fmt={(v) => plural(v, "order")} />
              </Card>
            )}
          </div>
          {view === "table" && (
            <section className="co-panel report-table">
              <h2>All numbers</h2>
              <p className="muted small">{data.series.length} {data.range.bucket}s, newest first</p>
              <table>
                <thead><tr><th scope="col">{data.range.bucket === "day" ? "Day" : data.range.bucket === "week" ? "Week" : "Month"}</th><th scope="col">Orders</th><th scope="col">Revenue</th><th scope="col">Average order</th></tr></thead>
                <tbody>
                  {[...data.series].reverse().map((p) => (
                    <tr key={p.key}><th scope="row">{bucketLabel(p.key, data.range.bucket, true)}</th><td>{p.orders}</td><td>{formatPrice(p.revenue)}</td><td>{p.orders ? formatPrice(Math.round(p.revenue / p.orders)) : "–"}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- KPI row: value + change vs the period before ---------- */
function Kpis({ t, p, days }) {
  const tiles = [["Revenue", formatPrice(t.revenue), t.revenue, p?.revenue], ["Orders", t.orders.toLocaleString("en-IN"), t.orders, p?.orders],
    ["Average order value", formatPrice(t.aov), t.aov, p?.aov], ["Packs sold", t.items.toLocaleString("en-IN"), t.items, p?.items]];
  return (
    <div className="kpi-row">
      {tiles.map(([label, value, now, before]) => (
        <div className="kpi" key={label}>
          <span className="kpi-label">{label}</span>
          <strong className="kpi-value">{value}</strong>
          {p && <Delta now={now} before={before} days={days} />}
        </div>
      ))}
    </div>
  );
}
function Delta({ now, before, days }) {
  const vs = `vs previous ${days === 365 ? "12 months" : days + " days"}`;
  if (!before) return <span className="kpi-delta">{now ? "New" : "No change"} <span className="muted">{vs}</span></span>;
  const pct = Math.round(((now - before) / before) * 100);
  const cls = pct > 0 ? "is-up" : pct < 0 ? "is-down" : "";
  return <span className={"kpi-delta " + cls}><b>{pct > 0 ? "▲ " : pct < 0 ? "▼ " : ""}{Math.abs(pct)}%</b> <span className="muted">{vs}</span></span>;
}

function Card({ title, sub, wide, children }) {
  return (
    <section className={"co-panel report-card" + (wide ? " is-wide" : "")}>
      <h2>{title}</h2>{sub && <p className="muted small">{sub}</p>}
      {children}
    </section>
  );
}

/* ---------- Time chart: columns (revenue) or a line with a light area (orders) ---------- */
function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}
function niceMax(v, integer) {
  if (v <= 0) return integer ? 4 : 1000;
  const step = 10 ** Math.floor(Math.log10(v / 4));
  const m = [1, 2, 2.5, 5, 10].find((k) => (k * step * 4) >= v) * step;
  return integer ? Math.max(4, Math.ceil(m) * 4) : m * 4;
}
function TimeChart({ kind, points, get, fmt, axis, bucket, extra, integer }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const H = 230, L = 56, R = 14, T = 14, B = 30;
  const W = Math.max(width, 280), pw = W - L - R, ph = H - T - B;
  const max = niceMax(Math.max(...points.map(get), 0), integer);
  const n = points.length, band = pw / n;
  const x = (i) => L + band * i + band / 2, y = (v) => T + ph - (v / max) * ph;
  const ticks = [0, 1, 2, 3, 4].map((k) => (max / 4) * k);
  const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(pw / 64))));      // x labels that don't collide
  const barW = Math.min(24, band * 0.62);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(get(p)).toFixed(1)}`).join("");
  const last = points[n - 1];
  const tip = hover != null && points[hover];
  return (
    <div className="tchart" ref={ref} onPointerLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={W} height={H} role="img" aria-label={`${kind === "line" ? "Line" : "Column"} chart, ${n} ${bucket}s. The table below lists every value.`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={t ? "grid" : "baseline"} />
              <text x={L - 8} y={y(t)} className="tick" textAnchor="end" dominantBaseline="middle">{axis(t)}</text>
            </g>
          ))}
          {points.map((p, i) => (i === n - 1 || (i % every === 0 && n - 1 - i >= every)) && (   /* the last label always shows; no neighbour crowds it */
            <text key={p.key} x={x(i)} y={H - 10} className="tick" textAnchor="middle">{bucketLabel(p.key, bucket)}</text>
          ))}
          {kind === "column" && points.map((p, i) => {
            const v = get(p); if (!v) return null;
            const top = y(v), h = T + ph - top, r = Math.min(4, h), x0 = x(i) - barW / 2;
            return <path key={p.key} className={"mark" + (hover === i ? " is-hover" : "")}
              d={`M${x0} ${T + ph} V${top + r} Q${x0} ${top} ${x0 + r} ${top} H${x0 + barW - r} Q${x0 + barW} ${top} ${x0 + barW} ${top + r} V${T + ph} Z`} />;
          })}
          {kind === "line" && (
            <>
              <path className="area" d={`${line}L${x(n - 1)} ${T + ph}L${x(0)} ${T + ph}Z`} />
              <path className="line" d={line} />
              {hover != null && <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={T} y2={T + ph} />}
              <circle className="dot" cx={x(hover ?? n - 1)} cy={y(get(points[hover ?? n - 1]))} r="4" />
              {hover == null && get(last) > 0 && <text className="end-label" x={x(n - 1) - 8} y={y(get(last)) - 10} textAnchor="end">{fmt(get(last))}</text>}
            </>
          )}
          {/* hit targets: the whole column of each time slot, bigger than the mark; keyboard reachable */}
          {points.map((p, i) => (
            <rect key={p.key} x={L + band * i} y={T} width={band} height={ph} className="hit" tabIndex={0}
              aria-label={`${bucketLabel(p.key, bucket, true)}: ${fmt(get(p))}, ${extra(p)}`}
              onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
          ))}
        </svg>
      )}
      {tip && (
        <div className="tooltip" style={{ left: Math.min(Math.max(x(hover), 70), W - 70), top: Math.max(y(get(tip)) - 12, 8) }} aria-hidden="true">
          <strong>{fmt(get(tip))}</strong>
          <span>{bucketLabel(tip.key, bucket, true)}</span>
          <span className="muted">{extra(tip)}</span>
        </div>
      )}
    </div>
  );
}

/* ---------- Ranked horizontal bars (top 8, the rest folded into "Other") ---------- */
function BarList({ rows, value, fmt, sub }) {
  if (!rows.length) return <p className="muted small">No sales in this period yet.</p>;
  let list = rows;
  if (rows.length > 8) {
    const rest = rows.slice(7);
    const other = { key: `Other (${rest.length})`, other: true };
    for (const k of Object.keys(rest[0])) if (typeof rest[0][k] === "number") other[k] = rest.reduce((t, r) => t + r[k], 0);
    list = [...rows.slice(0, 7), other];
  }
  const max = Math.max(...list.map(value), 1);
  return (
    <ul className="barlist">
      {list.map((r) => (
        <li key={r.key} title={`${r.key}: ${fmt(value(r))}${sub ? ", " + sub(r) : ""}`}>
          <span className="barlist-name">{r.key}</span>
          <span className="barlist-track"><span className={"barlist-bar" + (r.other ? " is-other" : "")} style={{ width: `${Math.max((value(r) / max) * 100, 1.5)}%` }} /></span>
          <span className="barlist-value">{fmt(value(r))}{sub && <small>{sub(r)}</small>}</span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Meter: one share against its whole ---------- */
function Meter({ label, part, whole }) {
  const pct = whole ? Math.round((part / whole) * 100) : 0;
  return (
    <div className="meter" role="img" aria-label={`${label}: ${part} of ${whole} packs, ${pct}%`}>
      <div className="meter-head"><span>{label}</span><strong>{pct}%</strong></div>
      <span className="meter-track"><span className="meter-fill" style={{ width: `${pct}%` }} /></span>
      <small className="muted">{plural(part, "pack")} of {whole.toLocaleString("en-IN")}</small>
    </div>
  );
}
