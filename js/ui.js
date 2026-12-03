/* =========================================================
   Shared UI: smooth scroll, header, cart drawer, toasts,
   fly-to-cart, generic scroll reveals
   ========================================================= */
(function () {
  var Store = window.PithinStore;
  var cfg = window.PITHIN_CONFIG;
  var hasGsap = typeof window.gsap !== "undefined";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  document.documentElement.classList.add("js");
  if (hasGsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    if (window.Flip) gsap.registerPlugin(Flip);
    ScrollTrigger.config({ ignoreMobileResize: true });
  }

  /* ---------------- Smooth scrolling (Lenis) ---------------- */
  var lenis = null;
  if (window.Lenis && hasGsap && !reduceMotion) {
    lenis = new Lenis({ duration: 1.15, smoothWheel: true, wheelMultiplier: 1 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
  }
  function scrollTo(target) {
    if (lenis) lenis.scrollTo(target, { offset: -70, duration: 1.4 });
    else {
      var el = typeof target === "string" ? $(target) : target;
      if (el) el.scrollIntoView({ behavior: "smooth" });
    }
  }
  // in-page anchors
  document.addEventListener("click", function (e) {
    var a = e.target.closest('a[href*="#"]');
    if (!a) return;
    var url = new URL(a.href, location.href);
    if (url.pathname !== location.pathname || !url.hash || url.hash === "#") return;
    var el = $(url.hash);
    if (!el) return;
    e.preventDefault();
    closeMenu();
    scrollTo(el);
  });

  /* ---------------- Header ---------------- */
  var header = $(".site-header");
  var lastY = 0;
  function onScroll(y) {
    if (!header) return;
    header.classList.toggle("is-scrolled", y > 20);
    header.classList.toggle("is-hidden", y > 300 && y > lastY && !document.body.classList.contains("drawer-open"));
    lastY = y;
  }
  if (lenis) lenis.on("scroll", function (l) { onScroll(l.scroll); });
  else window.addEventListener("scroll", function () { onScroll(window.scrollY); }, { passive: true });

  var menuBtn = $(".menu-btn");
  function closeMenu() { document.body.classList.remove("menu-open"); if (menuBtn) menuBtn.setAttribute("aria-expanded", "false"); }
  if (menuBtn) menuBtn.addEventListener("click", function () {
    var open = document.body.classList.toggle("menu-open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });

  /* ---------------- Cart drawer ---------------- */
  var drawerHtml =
    '<div class="drawer-overlay" data-close-cart></div>' +
    '<aside class="cart-drawer" aria-label="Shopping cart" aria-hidden="true" tabindex="-1">' +
    '  <header class="drawer-head"><h3>Your cart <span class="drawer-count"></span></h3>' +
    '    <button class="icon-btn" data-close-cart aria-label="Close cart"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>' +
    '  <div class="ship-meter"><p class="ship-text"></p><div class="ship-bar"><span></span></div></div>' +
    '  <div class="cart-lines" data-lenis-prevent></div>' +
    '  <footer class="drawer-foot">' +
    '    <div class="row"><span>Subtotal</span><strong class="cart-subtotal">₹0</strong></div>' +
    '    <p class="muted small">Delivery calculated at checkout.</p>' +
    '    <a href="checkout.html" class="btn btn-primary btn-block checkout-link">Checkout securely</a>' +
    '  </footer>' +
    '</aside>' +
    '<div class="toast-stack" aria-live="polite"></div>';
  document.body.insertAdjacentHTML("beforeend", drawerHtml);

  var drawer = $(".cart-drawer");
  function openCart() {
    renderCart();
    document.body.classList.add("drawer-open");
    drawer.setAttribute("aria-hidden", "false");
    if (lenis) lenis.stop();
    setTimeout(function () { drawer.focus(); }, 50);
    if (hasGsap && !reduceMotion) {
      gsap.fromTo($$(".cart-line", drawer), { x: 40, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.05, duration: 0.5, ease: "power3.out", delay: 0.15 });
    }
  }
  function closeCart() {
    document.body.classList.remove("drawer-open");
    drawer.setAttribute("aria-hidden", "true");
    if (lenis) lenis.start();
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest(".cart-btn")) { e.preventDefault(); openCart(); }
    if (e.target.closest("[data-close-cart]")) closeCart();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeCart(); closeMenu(); } });

  function renderCart() {
    var lines = Store.lines();
    var t = Store.totals(lines);
    var wrap = $(".cart-lines", drawer);
    $(".drawer-count", drawer).textContent = lines.length ? "(" + Store.count() + ")" : "";
    if (!lines.length) {
      wrap.innerHTML = '<div class="cart-empty"><div class="cart-empty-art">' + emptyJar() + '</div>' +
        '<p><strong>Your cart is empty</strong></p><p class="muted">Homemade goodness is just a click away.</p>' +
        '<a href="index.html#shop" class="btn btn-outline" data-close-cart>Start shopping</a></div>';
    } else {
      wrap.innerHTML = lines.map(function (l) {
        return '<div class="cart-line" data-key="' + l.key + '">' +
          '<div class="cart-thumb">' + window.PithinArt.media(l.product) + '</div>' +
          '<div class="cart-info"><p class="cart-name">' + l.product.name + '</p>' +
          '<p class="muted small">' + l.w + ' · ' + Store.format(l.unit) + '</p>' +
          '<div class="qty"><button data-qty="-1" aria-label="Decrease">−</button><span>' + l.qty + '</span><button data-qty="1" aria-label="Increase">+</button></div></div>' +
          '<div class="cart-right"><strong>' + Store.format(l.total) + '</strong>' +
          '<button class="link-btn" data-remove>Remove</button></div></div>';
      }).join("");
    }
    $(".cart-subtotal", drawer).textContent = Store.format(t.subtotal);
    $(".checkout-link", drawer).classList.toggle("is-disabled", !lines.length);

    var free = cfg.shipping.freeAbove;
    var pct = Math.min(100, (t.subtotal / free) * 100);
    $(".ship-bar span", drawer).style.width = pct + "%";
    $(".ship-text", drawer).innerHTML = t.subtotal >= free
      ? "🎉 You've unlocked <strong>free delivery</strong>!"
      : "Add <strong>" + Store.format(free - t.subtotal) + "</strong> more for free delivery";
  }

  drawer.addEventListener("click", function (e) {
    var line = e.target.closest(".cart-line");
    if (!line) return;
    var key = line.getAttribute("data-key");
    var q = e.target.closest("[data-qty]");
    if (q) {
      var cur = Store.lines().find(function (l) { return l.key === key; });
      if (cur) Store.setQty(key, cur.qty + Number(q.getAttribute("data-qty")));
    }
    if (e.target.closest("[data-remove]")) {
      if (hasGsap) gsap.to(line, { x: 60, opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, duration: 0.35, onComplete: function () { Store.remove(key); } });
      else Store.remove(key);
    }
  });

  /* ---------------- Badge ---------------- */
  function updateBadge(bump) {
    var n = Store.count();
    $$(".cart-count").forEach(function (el) {
      el.textContent = n;
      el.classList.toggle("is-empty", n === 0);
      if (bump && hasGsap) gsap.fromTo(el, { scale: 1.8 }, { scale: 1, duration: 0.6, ease: "elastic.out(1, 0.4)" });
    });
  }
  document.addEventListener("cart:change", function () {
    updateBadge(true);
    if (document.body.classList.contains("drawer-open")) renderCart();
  });
  updateBadge(false);

  /* ---------------- Toasts ---------------- */
  function toast(html, action) {
    var stack = $(".toast-stack");
    var el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = '<span class="toast-icon">✓</span><span class="toast-text">' + html + '</span>' +
      (action ? '<button class="toast-action">' + action.label + "</button>" : "");
    stack.appendChild(el);
    if (action) el.querySelector(".toast-action").addEventListener("click", function () { action.onClick(); dismiss(); });
    requestAnimationFrame(function () { el.classList.add("is-in"); });
    var timer = setTimeout(dismiss, 3200);
    function dismiss() {
      clearTimeout(timer);
      el.classList.remove("is-in");
      setTimeout(function () { el.remove(); }, 400);
    }
  }

  /* ---------------- Fly to cart ---------------- */
  function flyToCart(sourceEl) {
    var cartBtn = $(".site-header .cart-btn");
    if (!sourceEl || !cartBtn || !hasGsap || reduceMotion) return;
    if (header) header.classList.remove("is-hidden");
    var from = sourceEl.getBoundingClientRect();
    var to = cartBtn.getBoundingClientRect();
    var clone = sourceEl.cloneNode(true);
    clone.classList.add("fly-clone");
    clone.style.cssText = "position:fixed;left:" + from.left + "px;top:" + from.top + "px;width:" + from.width + "px;height:" + from.height + "px;z-index:999;pointer-events:none;margin:0";
    document.body.appendChild(clone);
    var dx = to.left + to.width / 2 - (from.left + from.width / 2);
    var dy = to.top + to.height / 2 - (from.top + from.height / 2);
    var tl = gsap.timeline({ onComplete: function () { clone.remove(); } });
    tl.to(clone, { duration: 0.85, x: dx, ease: "power1.inOut" }, 0)
      .to(clone, { duration: 0.85, y: dy, ease: "back.in(1.6)" }, 0)
      .to(clone, { duration: 0.85, scale: 0.12, rotate: 25, opacity: 0.6, ease: "power2.in" }, 0)
      .to(cartBtn, { keyframes: [{ scale: 1.25, rotate: -12, duration: 0.15 }, { scale: 1, rotate: 0, duration: 0.5, ease: "elastic.out(1,0.35)" }] }, 0.8);
  }

  /* ---------------- Generic scroll reveals ---------------- */
  function splitWords(el) {
    if (el.dataset.splitDone) return;
    el.dataset.splitDone = "1";
    var walk = function (node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            var w = document.createElement("span"); w.className = "w";
            var i = document.createElement("span"); i.className = "wi"; i.textContent = part;
            w.appendChild(i); frag.appendChild(w);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1 && child.tagName !== "BR") walk(child);
      });
    };
    walk(el);
  }

  function initReveals(root) {
    if (!hasGsap || reduceMotion) return;
    $$("[data-split]", root).forEach(function (el) {
      splitWords(el);
      gsap.from($$(".wi", el), {
        yPercent: 110, rotateX: -60, opacity: 0, stagger: 0.06, duration: 0.9, ease: "power3.out",
        scrollTrigger: { trigger: el, start: "top 85%" }
      });
    });
    $$("[data-reveal]", root).forEach(function (el) {
      var type = el.getAttribute("data-reveal");
      var from = { opacity: 0, y: 60 };
      if (type === "left") from = { opacity: 0, x: -80 };
      if (type === "right") from = { opacity: 0, x: 80 };
      if (type === "tilt") from = { opacity: 0, y: 80, rotateX: -40, transformPerspective: 900 };
      if (type === "zoom") from = { opacity: 0, scale: 0.85 };
      gsap.from(el, Object.assign(from, {
        duration: 1, ease: "power3.out", delay: Number(el.getAttribute("data-delay") || 0),
        scrollTrigger: { trigger: el, start: "top 88%" }
      }));
    });
    $$("[data-parallax]", root).forEach(function (el) {
      var amt = Number(el.getAttribute("data-parallax")) || 80;
      gsap.fromTo(el, { y: -amt / 2 }, { y: amt / 2, ease: "none", scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom top", scrub: true } });
    });
    $$("[data-count]", root).forEach(function (el) {
      var end = Number(el.getAttribute("data-count"));
      var obj = { v: 0 };
      gsap.to(obj, {
        v: end, duration: 1.8, ease: "power2.out",
        scrollTrigger: { trigger: el, start: "top 90%" },
        onUpdate: function () { el.textContent = Math.round(obj.v); }
      });
    });
  }

  function emptyJar() {
    return '<svg viewBox="0 0 80 100"><rect x="22" y="8" width="36" height="12" rx="3" fill="#F2711C"/>' +
      '<path d="M18 24h44c4 0 6 3 6 7v56c0 5-4 9-9 9H21c-5 0-9-4-9-9V31c0-4 2-7 6-7z" fill="#FFF4D6" stroke="#F2B544" stroke-width="2"/>' +
      '<rect x="16" y="46" width="48" height="24" rx="3" fill="#FFC83D"/><text x="40" y="62" text-anchor="middle" font-size="9" font-weight="700" fill="#7A3A06">PITHIN</text></svg>';
  }

  /* ---------------- Fill contact placeholders from config ---------------- */
  function fillConfig() {
    var c = cfg.contact;
    $$("[data-config]").forEach(function (el) {
      var k = el.getAttribute("data-config");
      if (k === "phone") { el.textContent = c.phone; if (el.tagName === "A") el.href = "tel:" + c.phone.replace(/\s/g, ""); }
      if (k === "email") { el.textContent = c.email; if (el.tagName === "A") el.href = "mailto:" + c.email; }
      if (k === "whatsapp" && el.tagName === "A") el.href = "https://wa.me/" + c.whatsapp;
      if (k === "address") el.textContent = c.address;
      if (k === "hours") el.textContent = c.hours;
      if (k === "instagram" && el.tagName === "A") el.href = c.instagram;
    });
    $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
  }
  fillConfig();

  /* ---------------- Page loader ---------------- */
  function hideLoader() {
    var loader = $(".loader");
    if (!loader || loader.classList.contains("is-done")) return;
    loader.classList.add("is-done");
    document.dispatchEvent(new Event("pithin:ready"));
  }
  window.addEventListener("load", function () { setTimeout(hideLoader, 350); });
  setTimeout(hideLoader, 3500);

  window.PithinUI = {
    lenis: lenis, reduceMotion: reduceMotion, hasGsap: hasGsap,
    openCart: openCart, closeCart: closeCart, toast: toast, flyToCart: flyToCart,
    initReveals: initReveals, splitWords: splitWords, scrollTo: scrollTo, $: $, $$: $$
  };
})();
