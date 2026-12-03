/* =========================================================
   Cart store — persisted in localStorage
   ========================================================= */
(function () {
  var KEY = "pithin_cart_v1";
  var BUY_NOW_KEY = "pithin_buynow_v1";
  var products = window.PITHIN_PRODUCTS || [];
  var cfg = window.PITHIN_CONFIG;

  function read(key, storage) {
    try { return JSON.parse((storage || localStorage).getItem(key)); } catch (e) { return null; }
  }
  function write(key, val, storage) {
    try { (storage || localStorage).setItem(key, JSON.stringify(val)); } catch (e) { /* storage blocked */ }
  }

  var items = read(KEY) || [];

  function emit() {
    write(KEY, items);
    document.dispatchEvent(new CustomEvent("cart:change", { detail: Store }));
  }

  var Store = {
    products: products,
    product: function (id) {
      for (var i = 0; i < products.length; i++) if (products[i].id === id) return products[i];
      return null;
    },
    price: function (id, w) {
      var p = this.product(id);
      if (!p) return 0;
      for (var i = 0; i < p.variants.length; i++) if (p.variants[i].w === w) return p.variants[i].p;
      return p.variants[0].p;
    },
    format: function (n) {
      return cfg.currencySymbol + Number(n).toLocaleString("en-IN");
    },
    lineKey: function (id, w) { return id + "|" + w; },

    add: function (id, w, qty) {
      qty = qty || 1;
      var key = this.lineKey(id, w);
      var line = items.find(function (l) { return l.key === key; });
      if (line) line.qty = Math.min(99, line.qty + qty);
      else items.push({ key: key, id: id, w: w, qty: qty });
      emit();
    },
    setQty: function (key, qty) {
      var line = items.find(function (l) { return l.key === key; });
      if (!line) return;
      if (qty <= 0) return this.remove(key);
      line.qty = Math.min(99, qty);
      emit();
    },
    remove: function (key) {
      items = items.filter(function (l) { return l.key !== key; });
      emit();
    },
    clear: function () { items = []; emit(); },

    /** Expand raw lines into display lines with product info + totals */
    expand: function (raw) {
      var self = this;
      return raw.map(function (l) {
        var p = self.product(l.id);
        if (!p) return null;
        var unit = self.price(l.id, l.w);
        return { key: l.key || self.lineKey(l.id, l.w), id: l.id, w: l.w, qty: l.qty, product: p, unit: unit, total: unit * l.qty };
      }).filter(Boolean);
    },
    lines: function () { return this.expand(items); },
    count: function () { return items.reduce(function (s, l) { return s + l.qty; }, 0); },
    totals: function (lines) {
      lines = lines || this.lines();
      var subtotal = lines.reduce(function (s, l) { return s + l.total; }, 0);
      var shipping = subtotal === 0 || subtotal >= cfg.shipping.freeAbove ? 0 : cfg.shipping.fee;
      return { subtotal: subtotal, shipping: shipping, total: subtotal + shipping };
    },

    /* Buy Now: a single-item checkout that skips the cart */
    setBuyNow: function (id, w, qty) { write(BUY_NOW_KEY, { id: id, w: w, qty: qty || 1 }, sessionStorage); },
    getBuyNow: function () { return read(BUY_NOW_KEY, sessionStorage); },
    clearBuyNow: function () { try { sessionStorage.removeItem(BUY_NOW_KEY); } catch (e) {} }
  };

  // keep tabs in sync
  window.addEventListener("storage", function (e) {
    if (e.key === KEY) { items = read(KEY) || []; document.dispatchEvent(new CustomEvent("cart:change", { detail: Store })); }
  });

  window.PithinStore = Store;
})();
