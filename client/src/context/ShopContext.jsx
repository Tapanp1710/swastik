import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import catalogue from "../../../shared/catalogue.json";
import { api } from "../lib/api.js";
import { SITE, STOCK_LABEL, packPrice } from "../config.js";

const CART_KEY = "swastik_cart_v1";
const ShopContext = createContext(null);

// vegan and regular packs of the same size are separate lines; a regular line's key is unchanged from older carts
const lineKey = (id, w, vegan) => id + "|" + w + (vegan ? "|vegan" : "");

function readCart() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; }
}

export function ShopProvider({ children }) {
  const [products, setProducts] = useState(catalogue.products);
  const [productsReady, setProductsReady] = useState(false);   // the bundled list's photos are out of date: the pantry waits for the live list
  const [showDescriptions, setShowDescriptions] = useState(true);   // on the product cards; switched in Admin → Products
  const [shipping, setShipping] = useState(SITE.shipping);
  const [contact, setContact] = useState(SITE.contact);  // set in Admin → Settings
  const [shopConfig, setShopConfig] = useState({ ordersOpen: true, paymentsLive: false, codAvailable: false, offers: [] });
  const [items, setItems] = useState(readCart);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const cartBtnRef = useRef(null);

  // Products + shipping come from the Node API (backed by Supabase); bundled catalogue is the fallback.
  useEffect(() => {
    let alive = true;
    api("/products").then((d) => { if (!alive) return; if (d.products?.length) setProducts(d.products); setShowDescriptions(d.showDescriptions !== false); })
      .catch(() => {}).finally(() => { if (alive) setProductsReady(true); });
    api("/config").then((d) => {
      if (!alive) return;
      if (d.shipping) setShipping(d.shipping);
      if (d.contact) {
        const c = Object.fromEntries(Object.entries(d.contact).filter(([, v]) => v));
        Object.assign(SITE.contact, c); // waHref/telHref read SITE.contact
        setContact({ ...SITE.contact });
      }
      setShopConfig({ ordersOpen: d.ordersOpen !== false, paymentsLive: !!d.payments?.live, codAvailable: !!d.payments?.cod, codFee: Number(d.payments?.codFee) || 0, offers: d.offers || [], customerLogin: Boolean(d.customerLogin) });
    }).catch(() => { if (alive) setShopConfig((c) => ({ ...c, customerLogin: false })); });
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
    const vegan = !!(l.vegan && p.vegan);
    const unit = packPrice(v, vegan);
    const stock = STOCK_LABEL[p.status];   // went out of stock after it was added: stays in the cart, but isn't charged or ordered
    return { key: l.key || lineKey(l.id, v.w, vegan) /* as stored: the product may have changed since, and Remove/quantity look it up */, id: l.id, w: v.w, vegan, qty: l.qty, product: p, unit, total: stock ? 0 : unit * l.qty, stock, veganSave: v.p - packPrice(v, true) };
  }).filter(Boolean), [product]);

  const totals = useCallback((lines) => {
    const subtotal = lines.reduce((s, l) => s + l.total, 0);
    const ship = subtotal === 0 || subtotal >= shipping.freeAbove ? 0 : shipping.fee;
    return { subtotal, shipping: ship, total: subtotal + ship };
  }, [shipping]);

  const add = useCallback((id, w, qty = 1, vegan = false) => {
    setItems((cur) => {
      const key = lineKey(id, w, vegan);
      const found = cur.find((l) => l.key === key);
      if (found) return cur.map((l) => (l.key === key ? { ...l, qty: Math.min(99, l.qty + qty) } : l));
      return [...cur, { key, id, w, qty, vegan }];
    });
  }, []);
  // switch a line between vegan and regular; merges into the other line if that one is already in the cart
  const setVegan = useCallback((key, vegan) => {
    setItems((cur) => {
      const line = cur.find((l) => l.key === key);
      if (!line) return cur;
      const next = lineKey(line.id, line.w, vegan);
      const twin = cur.find((l) => l.key === next);
      if (twin) return cur.filter((l) => l.key !== key).map((l) => (l.key === next ? { ...l, qty: Math.min(99, l.qty + line.qty) } : l));
      return cur.map((l) => (l.key === key ? { ...l, key: next, vegan } : l));
    });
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
    products, productsReady, showDescriptions, setShowDescriptions, categories: catalogue.categories, product, shipping, contact, shopConfig,
    lines, count, totals, expand, add, remove, setQty, setVegan, clear,
    drawerOpen, openCart: () => setDrawerOpen(true), closeCart: () => setDrawerOpen(false),
    toasts, toast, dismissToast, cartBtnRef
  };
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export const useShop = () => useContext(ShopContext);

/* Buy Now: a single-item checkout that skips the cart */
const BUY_KEY = "swastik_buynow_v1";
export const buyNow = {
  set: (id, w, qty = 1, vegan = false) => { try { sessionStorage.setItem(BUY_KEY, JSON.stringify({ id, w, qty, vegan })); } catch { /* ignore */ } },
  get: () => { try { return JSON.parse(sessionStorage.getItem(BUY_KEY)); } catch { return null; } },
  clear: () => { try { sessionStorage.removeItem(BUY_KEY); } catch { /* ignore */ } }
};
