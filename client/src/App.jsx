import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useReveal } from "./lib/motion.js";
import { ShopProvider } from "./context/ShopContext.jsx";
import { ScrollProvider } from "./context/ScrollContext.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import Header from "./components/Header.jsx";
import CartDrawer from "./components/CartDrawer.jsx";
import { Footer, Toasts } from "./components/Chrome.jsx";
import Home from "./pages/Home.jsx";
import About from "./pages/About.jsx";
import Checkout from "./pages/Checkout.jsx";
import Login from "./pages/Login.jsx";
import Track from "./pages/Track.jsx";
import Admin from "./pages/Admin.jsx";
import Policy from "./pages/Policy.jsx";

// Shortcut for the shop owner: typing 81720 anywhere (outside form fields) opens the admin portal.
// Not a security measure: the admin portal still asks for the admin sign-in.
const ADMIN_CODE = "81720";
function useAdminShortcut() {
  const navigate = useNavigate();
  useEffect(() => {
    let typed = "";
    const onKey = (e) => {
      const t = e.target;
      if (e.ctrlKey || e.metaKey || e.altKey || t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      typed = (typed + e.key).slice(-ADMIN_CODE.length);
      if (typed === ADMIN_CODE) { typed = ""; navigate("/admin"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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
            <Route path="/admin" element={<Admin />} />
            <Route path="/contact" element={<About />} />
            {["terms", "privacy", "refunds", "shipping"].map((p) => <Route key={p} path={"/" + p} element={<Policy page={p} />} />)}
            <Route path="*" element={<Home />} />
          </Routes>
        </main>
        <Footer />
        <CartDrawer />
        <Toasts />
      </ShopProvider>
      </AuthProvider>
    </ScrollProvider>
  );
}
