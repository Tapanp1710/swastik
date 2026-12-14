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
