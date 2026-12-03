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
      const el = location.hash && document.querySelector(location.hash);
      // state.instant: jump (e.g. closing checkout) instead of gliding, which would replay the jar intro on the way
      if (el) el.scrollIntoView({ behavior: location.state?.instant ? "instant" : "smooth" });
      else window.scrollTo(0, 0);
    }, location.hash ? 60 : 0);
    return () => clearTimeout(t);
  }, [location.pathname, location.hash]);

  // Lock page scroll while an overlay (cart drawer) is open.
  const stop = () => { document.documentElement.style.overflow = "hidden"; };
  const start = () => { document.documentElement.style.overflow = ""; };

  return <ScrollContext.Provider value={{ scrollY, stop, start }}>{children}</ScrollContext.Provider>;
}

export const useScroll = () => useContext(ScrollContext);
