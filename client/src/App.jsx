import { Route, Routes } from "react-router-dom";
import { ShopProvider } from "./context/ShopContext.jsx";
import { ScrollProvider } from "./context/ScrollContext.jsx";
import Header from "./components/Header.jsx";
import CartDrawer from "./components/CartDrawer.jsx";
import { Footer, Loader, Toasts } from "./components/Chrome.jsx";
import Home from "./pages/Home.jsx";
import About from "./pages/About.jsx";
import Checkout from "./pages/Checkout.jsx";

export default function App() {
  return (
    <ScrollProvider>
      <ShopProvider>
        <Loader />
        <Header />
        <main>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </main>
        <Footer />
        <CartDrawer />
        <Toasts />
      </ShopProvider>
    </ScrollProvider>
  );
}
