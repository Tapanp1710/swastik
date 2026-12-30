import { Link, Navigate } from "react-router-dom";
import { useShop } from "../context/ShopContext.jsx";
import { SITE, formatPrice, waHref, waMessage } from "../config.js";
import { useMeta } from "../lib/seo.js";

/* Store policies (also what Razorpay checks before switching on live payments). */
const UPDATED = "30 December 2026";

function Contact() {
  const { contact: c } = useShop();
  return (
    <p>
      Questions? <Link to="/about#contact">Contact us</Link>
      {c.phone && <> · call {c.phone}</>}
      {waHref() && <> · <a href={waHref(waMessage("contact"))} target="_blank" rel="noopener noreferrer">WhatsApp</a></>}
      {c.email && <> · <a href={"mailto:" + c.email}>{c.email}</a></>}.
    </p>
  );
}

const PAGES = {
  terms: {
    title: "Terms & conditions",
    body: (s) => (
      <>
        <p>These terms apply when you browse or order from {SITE.brand} at {SITE.domain}. By placing an order you agree to them.</p>
        <h2>Who we are</h2>
        <p>{SITE.brand} is a small home kitchen in Hyderabad, Telangana, making Telugu snacks, sweets and podis in small batches. {SITE.brand} is run by <strong>Kolanu Nithin Reddy</strong>.</p>
        <h2>Ordering</h2>
        <p>You don't need an account to order, but you can log in with Google to see your orders in one place. Razorpay's secure checkout window asks for your name, mobile number (verified with a one-time code) and delivery address. After ordering you get an order number.</p>
        <h2>Orders and prices</h2>
        <ul>
          <li>Prices are in Indian rupees (₹) and include applicable taxes. Prices are checked again when you place the order.</li>
          <li>Delivery is free on orders of {formatPrice(s.freeAbove)} or more; otherwise a delivery charge of {formatPrice(s.fee)} applies, shown before you pay.</li>
          <li>An order is confirmed once payment is received through our secure Razorpay checkout.</li>
          <li>We may cancel an order (with a full refund of anything paid) if an item is unavailable, the address can't be served, or the order looks fraudulent.</li>
        </ul>
        <h2>Food information</h2>
        <p>Our food is homemade without preservatives. It may contain or come into contact with sesame, peanuts, cashew, milk, ghee, wheat and other allergens. Please check before ordering if you have an allergy. Vegan versions are made without ghee or dairy but in the same kitchen.</p>
        <h2>Liability</h2>
        <p>Our liability for any order is limited to the amount you paid for it.</p>
        <h2>Law</h2>
        <p>These terms are governed by the laws of India. Courts in Hyderabad, Telangana have jurisdiction.</p>
      </>
    )
  },
  privacy: {
    title: "Privacy policy",
    body: () => (
      <>
        <p>We collect only what we need to deliver your order, and we never sell your data.</p>
        <h2>What we collect</h2>
        <ul>
          <li><strong>Mobile number</strong>: to contact you about your order (on WhatsApp or by phone).</li>
          <li><strong>Name, delivery address, pincode and optional email</strong>: to deliver your order and send a receipt.</li>
          <li><strong>Order details</strong>: what you bought, amounts and order status.</li>
          <li><strong>Account details</strong>, only if you log in with Google: your name and email address from Google, and the mobile number you give us. We never see your Google password.</li>
          <li><strong>Messages</strong> you send us, for example on WhatsApp or by email.</li>
        </ul>
        <p>Card, UPI and bank details are entered on our payment partner Razorpay's secure checkout. We never see or store them.</p>
        <h2>How it's stored</h2>
        <p>Your data is stored in our database hosted by Supabase, with access limited to our server and the shop owner. Connections are encrypted (HTTPS). Your browser keeps your cart and checkout details on your device only.</p>
        <h2>Who we share it with</h2>
        <p>Only the services needed to run the shop: Razorpay (payments and, at checkout, verifying your mobile number and saving your address if you choose), Google (only if you choose to log in with it), and our courier (your name, address and phone, to deliver).</p>
        <h2>Your choices</h2>
        <p>You can ask us to correct or delete your data, including your account, at any time. We'll delete it unless we must keep an order record by law (for example, tax records).</p>
      </>
    )
  },
  refunds: {
    title: "Cancellation & refund policy",
    body: () => (
      <>
        <p>Everything is cooked fresh for your order, so we keep this simple and fair.</p>
        <h2>Cancelling</h2>
        <ul>
          <li>You can cancel any time <strong>before your order is dispatched</strong> for a full refund. Message us with your order number.</li>
          <li>Once it is dispatched, an order can't be cancelled because the food is perishable.</li>
        </ul>
        <h2>Damaged, wrong or missing items</h2>
        <p>If something arrives damaged, spoiled or wrong, or is missing, tell us within <strong>48 hours of delivery</strong> with a photo of the package and the item. We'll send a replacement or refund that item in full.</p>
        <h2>Refunds</h2>
        <p>Approved refunds go back to the original payment method within <strong>5–7 working days</strong>. Payments made by UPI or cash are refunded by UPI or bank transfer.</p>
        <h2>Returns</h2>
        <p>For food safety we can't accept returns of opened or delivered food, except as described above.</p>
      </>
    )
  },
  shipping: {
    title: "Shipping & delivery policy",
    body: (s) => (
      <>
        <ul>
          <li>We deliver <strong>across India</strong> by courier.</li>
          <li>Orders are cooked and packed within <strong>1–2 days</strong>, then delivered in <strong>3–6 working days</strong> depending on your pincode.</li>
          <li>Delivery is <strong>free on orders of {formatPrice(s.freeAbove)} or more</strong>; below that it is {formatPrice(s.fee)} per order.</li>
          <li>When your order ships we message you on WhatsApp with the courier and tracking number.</li>
          <li>Please give a complete address and a reachable mobile number. If a parcel comes back because the address was wrong or nobody was available, re-delivery is charged at cost.</li>
        </ul>
        <p>Delays caused by couriers, weather or holidays are rare but possible; we'll keep you posted.</p>
      </>
    )
  }
};

export default function Policy({ page }) {
  const { shipping } = useShop();
  const p = PAGES[page];
  useMeta({ title: `${p?.title} | Norurey`, description: `${p?.title} for Norurey, Telugu homemade food delivered across India.`, path: "/" + page });
  if (!p) return <Navigate to="/" replace />;
  return (
    <div className="about policy">
      <section className="about-intro container">
        <h1 className="page-title">{p.title}</h1>
        <p className="muted small">Last updated {UPDATED}</p>
        {p.body(shipping)}
        <Contact />
      </section>
    </div>
  );
}
