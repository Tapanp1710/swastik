/* Motion helpers. Everything respects prefers-reduced-motion and only animates transform/opacity/clip-path,
   so nothing shifts the layout. */
import { useEffect } from "react";

const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/* Reveal-on-scroll for any element with data-reveal (also ones added later, e.g. after filtering products).
   CSS hides them only once <html> has .motion, so crawlers and no-JS visitors always see the content. */
export function useReveal() {
  useEffect(() => {
    const root = document.documentElement;
    if (reduced() || !("IntersectionObserver" in window)) return;
    root.classList.add("motion");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
      }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    const scan = () => document.querySelectorAll("[data-reveal]:not(.is-in)").forEach((el) => io.observe(el));
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); root.classList.remove("motion"); };
  }, []);
}

/* Gentle parallax: sets --py (px) on the element from its position in the viewport. Direct DOM writes in
   requestAnimationFrame, so scrolling doesn't re-render React. */
export function useParallax(ref, strength = 0.08) {
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const offset = (r.top + r.height / 2 - window.innerHeight / 2) * -strength;
      el.style.setProperty("--py", offset.toFixed(1) + "px");
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); cancelAnimationFrame(frame); };
  }, [ref, strength]);
}
