import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import Lenis from "lenis";
import { gsap, ScrollTrigger, reduceMotion } from "../lib/motion.js";

const ScrollContext = createContext(null);

export function ScrollProvider({ children }) {
  const lenisRef = useRef(null);
  const [scrollY, setScrollY] = useState(0);
  const location = useLocation();

  useEffect(() => {
    if (reduceMotion()) {
      const onScroll = () => setScrollY(window.scrollY);
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => window.removeEventListener("scroll", onScroll);
    }
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    lenisRef.current = lenis;
    lenis.on("scroll", (l) => { ScrollTrigger.update(); setScrollY(l.scroll); });
    const raf = (t) => lenis.raf(t * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);
    return () => { gsap.ticker.remove(raf); lenis.destroy(); lenisRef.current = null; };
  }, []);

  const scrollTo = (target, opts = {}) => {
    const el = typeof target === "string" ? document.querySelector(target) : target;
    if (lenisRef.current) lenisRef.current.scrollTo(el ?? target, { offset: -70, duration: 1.4, ...opts });
    else if (el?.scrollIntoView) el.scrollIntoView({ behavior: opts.immediate ? "auto" : "smooth" });
    else window.scrollTo(0, typeof target === "number" ? target : 0);
  };

  // On route change: jump to top or to the #hash, then recalc triggers.
  useEffect(() => {
    const t = setTimeout(() => {
      if (location.hash) scrollTo(location.hash);
      else if (lenisRef.current) lenisRef.current.scrollTo(0, { immediate: true });
      else window.scrollTo(0, 0);
      ScrollTrigger.refresh();
    }, location.hash ? 120 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.hash]);

  const value = {
    scrollY,
    scrollTo,
    stop: () => lenisRef.current?.stop(),
    start: () => lenisRef.current?.start()
  };
  return <ScrollContext.Provider value={value}>{children}</ScrollContext.Provider>;
}

export const useScroll = () => useContext(ScrollContext);
