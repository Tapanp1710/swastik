import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import catalogue from "../../../shared/catalogue.json";
import { api } from "../lib/api.js";
import { SITE } from "../config.js";

const CART_KEY = "swastik_cart_v1";
const ShopContext = createContext(null);

function readCart() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; }
}

export function ShopProvider({ children }) {
  const [products, setProducts] = useState(catalogue.products);
  const [shipping, setShipping] = useState(SITE.shipping);
  const [items, setItems] = useState(readCart);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [bump, setBump] = useState(0);
  const cartBtnRef = useRef(null);

  // Products + shipping come from the Node API (backed by Supabase); bundled catalogue is the fallback.
  useEffect(() => {
    let alive = true;
    api("/products").then((d) => { if (alive && d.products?.length) setProducts(d.products); }).catch(() => {});
    api("/config").then((d) => { if (alive && d.shipping) setShipping(d.shipping); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    try { localStorage.setItem(CART_KEY, JSON.stringify(items)); } catch { /* storage blocked */ }
  }, [items]);

  // keep multiple tabs in sync
  useEffect(() => {
    const onStorage = (e) => { if (e.key === CART_KEY) setItems(readCart()); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const product = useCallback((id) => products.find((p) => p.id === id) || null, [products]);

  const expand = useCallback((raw) => raw.map((l) => {
    const p = product(l.id);
    if (!p) return null;
    const v = p.variants.find((x) => x.w === l.w) || p.variants[0];
    return { key: l.id + "|" + v.w, id: l.id, w: v.w, qty: l.qty, product: p, unit: v.p, total: v.p * l.qty };
  }).filter(Boolean), [product]);

  const totals = useCallback((lines) => {
    const subtotal = lines.reduce((s, l) => s + l.total, 0);
    const ship = subtotal === 0 || subtotal >= shipping.freeAbove ? 0 : shipping.fee;
    return { subtotal, shipping: ship, total: subtotal + ship };
  }, [shipping]);

  const add = useCallback((id, w, qty = 1) => {
    setItems((cur) => {
      const key = id + "|" + w;
      const found = cur.find((l) => l.key === key);
      if (found) return cur.map((l) => (l.key === key ? { ...l, qty: Math.min(99, l.qty + qty) } : l));
      return [...cur, { key, id, w, qty }];
    });
    setBump((b) => b + 1);
  }, []);
  const remove = useCallback((key) => setItems((cur) => cur.filter((l) => l.key !== key)), []);
  const setQty = useCallback((key, qty) => {
    setItems((cur) => (qty <= 0 ? cur.filter((l) => l.key !== key) : cur.map((l) => (l.key === key ? { ...l, qty: Math.min(99, qty) } : l))));
  }, []);
  const clear = useCallback(() => setItems([]), []);

  const toast = useCallback((text, action) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, text, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3400);
  }, []);
  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const lines = useMemo(() => expand(items), [expand, items]);
  const count = useMemo(() => items.reduce((s, l) => s + l.qty, 0), [items]);

  const value = {
    products, categories: catalogue.categories, product, shipping,
    lines, count, totals, expand, add, remove, setQty, clear,
    drawerOpen, openCart: () => setDrawerOpen(true), closeCart: () => setDrawerOpen(false),
    toasts, toast, dismissToast, bump, cartBtnRef
  };
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export const useShop = () => useContext(ShopContext);

/* Buy Now: a single-item checkout that skips the cart */
const BUY_KEY = "swastik_buynow_v1";
export const buyNow = {
  set: (id, w, qty = 1) => { try { sessionStorage.setItem(BUY_KEY, JSON.stringify({ id, w, qty })); } catch { /* ignore */ } },
  get: () => { try { return JSON.parse(sessionStorage.getItem(BUY_KEY)); } catch { return null; } },
  clear: () => { try { sessionStorage.removeItem(BUY_KEY); } catch { /* ignore */ } }
};
