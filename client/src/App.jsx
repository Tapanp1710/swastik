import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useReveal } from "./lib/motion.js";
import { ShopProvider } from "./context/ShopContext.jsx";
import { ScrollProvider } from "./context/ScrollContext.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import Header from "./components/Header.jsx";
import CartDrawer from "./components/CartDrawer.jsx";
import { Footer, Toasts, WhatsAppButton } from "./components/Chrome.jsx";
import Home from "./pages/Home.jsx";
import About from "./pages/About.jsx";
import Checkout from "./pages/Checkout.jsx";
import Login from "./pages/Login.jsx";
import Track from "./pages/Track.jsx";
import Admin from "./pages/Admin.jsx";
import Policy from "./pages/Policy.jsx";
import { ADMIN_PATH } from "./adminPath.js";

// Shortcut for the shop owner: typing the 10-digit admin code anywhere (outside form fields) opens the admin portal; on phones (no
// keyboard) tapping the header logo 5 times within 3 seconds does the same.
// Not a security measure: the admin portal still asks for the admin sign-in.
const ADMIN_CODE = ADMIN_PATH.slice(1);
const TAPS = 5, TAP_WINDOW = 3000;
function useAdminShortcut() {
  const navigate = useNavigate();
  useEffect(() => {
    let typed = "", taps = [];
    const onKey = (e) => {
      const t = e.target;
      if (e.ctrlKey || e.metaKey || e.altKey || t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      typed = (typed + e.key).slice(-ADMIN_CODE.length);
      if (typed === ADMIN_CODE) { typed = ""; navigate(ADMIN_PATH); }
    };
    // A single tap on the logo still goes home, after a short pause so quick repeat taps can stay on the page and count.
    let home = 0;
    const onClick = (e) => {
      if (!e.target.closest?.(".site-header .brand, .hero-fly, .hero-logo-slot") || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();                                                // the logo's own link waits (see below)
      const now = Date.now();
      taps = [...taps.filter((t) => now - t < TAP_WINDOW), now];
      clearTimeout(home);
      if (taps.length >= TAPS) { taps = []; navigate(ADMIN_PATH); return; }
      home = setTimeout(() => { navigate("/"); window.scrollTo(0, 0); }, 450);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick, true);   // capture: runs before the logo's own link to the home page
    return () => { clearTimeout(home); window.removeEventListener("keydown", onKey); document.removeEventListener("click", onClick, true); };
  }, [navigate]);
}

export default function App() {
  useReveal();
  useAdminShortcut();
  const { pathname } = useLocation();
  // product pop-ups (/products/x) stay on the home page; other routes fade in
  const page = pathname.startsWith("/products/") ? "/" : pathname;
  return (
    <ScrollProvider>
      <AuthProvider>
      <ShopProvider>
        <Header />
        <main key={page} className="page">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/products/:id" element={<Home />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/login" element={<Login />} />
            <Route path="/track" element={<Track />} />
            <Route path="/account" element={<Navigate to="/track" replace />} />
            <Route path={ADMIN_PATH} element={<Admin />} />
            <Route path="/contact" element={<About />} />
            {["terms", "privacy", "refunds", "shipping"].map((p) => <Route key={p} path={"/" + p} element={<Policy page={p} />} />)}
            <Route path="*" element={<Home />} />
          </Routes>
        </main>
        <Footer />
        <WhatsAppButton />
        <CartDrawer />
        <Toasts />
      </ShopProvider>
      </AuthProvider>
    </ScrollProvider>
  );
}
