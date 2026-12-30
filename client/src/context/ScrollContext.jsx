import { createContext, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

const ScrollContext = createContext(null);

export function ScrollProvider({ children }) {
  const [scrollY, setScrollY] = useState(0);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrollY(window.scrollY);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // On route change: go to the #hash if there is one, otherwise to the top.
  useEffect(() => {
    const t = setTimeout(() => {
      const el = location.hash && document.getElementById(location.hash.slice(1));   // not a selector: after a login the hash holds other text
      if (el) el.scrollIntoView({ behavior: "smooth" });
      else window.scrollTo(0, 0);
    }, location.hash ? 60 : 0);
    return () => clearTimeout(t);
  }, [location.pathname, location.hash]);

  // A link to the #hash we're already on (e.g. "Shop now" clicked again after scrolling up) isn't a route change,
  // so the router does nothing: scroll to it here.
  useEffect(() => {
    const onClick = (e) => {
      const a = e.target.closest?.('a[href*="#"]');
      if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const url = new URL(a.href, window.location.href);
      if (!url.hash || url.origin !== window.location.origin || url.pathname !== window.location.pathname || url.hash !== window.location.hash) return;
      document.querySelector(url.hash)?.scrollIntoView({ behavior: "smooth" });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // Lock page scroll while an overlay (cart drawer) is open.
  const stop = () => { document.documentElement.style.overflow = "hidden"; };
  const start = () => { document.documentElement.style.overflow = ""; };

  return <ScrollContext.Provider value={{ scrollY, stop, start }}>{children}</ScrollContext.Provider>;
}

export const useScroll = () => useContext(ScrollContext);
