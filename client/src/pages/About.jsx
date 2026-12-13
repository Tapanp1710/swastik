import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api.js";
import { telHref, waHref } from "../config.js";
import { useShop } from "../context/ShopContext.jsx";
import { useMeta } from "../lib/seo.js";

const FAQS = [
  { q: "How long do the snacks stay fresh?", a: "Snacks and sweets keep for 3 to 4 weeks in an airtight container. Podis keep for about 2 months. There are no preservatives, so store them somewhere cool and dry." },
  { q: "Where do you deliver?", a: "Anywhere in India. We make your order within 1 to 2 days, and delivery takes 3 to 6 working days depending on your pincode." },
  { q: "Can I place a bulk or festival order?", a: "Yes. For weddings, functions, festivals or gifting, message us on WhatsApp with quantities and dates and we'll send a quote." },
  { q: "Is everything really made at home?", a: "Yes. Everything is made in our home kitchen in small batches, from family recipes." }
];

export default function About() {
  const [open, setOpen] = useState(0);
  const [form, setForm] = useState({ name: "", phone: "", email: "", message: "" });
  const [status, setStatus] = useState({ state: "idle", msg: "" });

  const submit = async (e) => {
    e.preventDefault();
    setStatus({ state: "sending", msg: "" });
    try {
      await api("/contact", { method: "POST", body: form });
      setStatus({ state: "sent", msg: "Thanks, we'll reply within a day." });
      setForm({ name: "", phone: "", email: "", message: "" });
    } catch (err) {
      setStatus({ state: "error", msg: err.message });
    }
  };
  const field = (k) => ({ value: form[k], onChange: (e) => setForm((f) => ({ ...f, [k]: e.target.value })) });
  const { contact: c, products } = useShop();
  const aboutPic = products.find((p) => p.id === "laddulu")?.gallery?.[0] || products.find((p) => p.id === "laddulu")?.image;
  useMeta({
    title: "About Norurey — Telugu Home Kitchen in Hyderabad | Contact",
    description: "Norurey is a family kitchen in Hyderabad making authentic Telugu snacks, sweets and podis by hand. Our story, how we cook, FAQs and how to contact us.",
    path: "/about"
  });

  return (
    <div className="about">
      <section className="about-intro container">
        <div className="about-copy">
          <p className="kicker"><span>Our story</span></p>
          <h1 className="page-title">A family kitchen <em>in Hyderabad.</em></h1>
          <p className="lead">Norurey is a small family kitchen in Hyderabad, cooking authentic Telugu food at home. We make the snacks, sweets and podis we grew up eating.</p>
        <p>It started with festival cooking at home: murukulu frying, ariselu cooling on banana leaves, podi ground fresh for the week. Friends and neighbours kept asking for a box, so we started selling them. The recipes and the people making them haven't changed.</p>
        <p>We fry in small batches, use rice flour, sesame, jaggery and ghee from local suppliers, and pack everything airtight the same week it's made.</p>
        </div>
        {aboutPic && <figure className="about-figure" data-reveal="image"><img src={aboutPic} alt="Homemade laddus" /></figure>}
      </section>

      <section className="contact container" id="contact">
        <header className="section-head" data-reveal>
          <p className="kicker"><span>Say hello</span></p>
          <h2 className="section-title">Contact</h2>
        </header>

        <ul className="contact-list">
          {c.phone && <li><span>Phone</span><a href={telHref(c.phone)}>{c.phone}</a></li>}
          {waHref() && <li><span>WhatsApp</span><a href={waHref("Hi Norurey!")} target="_blank" rel="noopener noreferrer">Message us</a></li>}
          {c.email && <li><span>Email</span><a href={"mailto:" + c.email}>{c.email}</a></li>}
          <li><span>Kitchen</span><span>{c.address}{c.hours && <><br /><small className="muted">{c.hours}</small></>}</span></li>
          {c.instagram && <li><span>Instagram</span><a href={c.instagram} target="_blank" rel="noopener noreferrer">Follow us</a></li>}
        </ul>

        <div className="contact-split">
          <form className="contact-form" onSubmit={submit}>
            <h3>Send a message</h3>
            <div className="field-row">
              <label className="field"><span>Name *</span><input required minLength={2} {...field("name")} autoComplete="name" /></label>
              <label className="field"><span>Phone</span><input type="tel" inputMode="tel" {...field("phone")} autoComplete="tel" /></label>
            </div>
            <label className="field"><span>Email</span><input type="email" {...field("email")} autoComplete="email" /></label>
            <label className="field"><span>Message *</span><textarea required minLength={5} rows={4} {...field("message")} /></label>
            {status.msg && <p className={"form-msg is-" + status.state}>{status.msg}</p>}
            <button className="btn btn-primary btn-block" disabled={status.state === "sending"}>
              {status.state === "sending" ? "Sending…" : "Send"}
            </button>
          </form>

          <div className="faq">
            <h3>Questions</h3>
            {FAQS.map((f, i) => (
              <div className={"faq-item" + (open === i ? " is-open" : "")} key={f.q}>
                <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
                  {f.q}<span aria-hidden="true">+</span>
                </button>
                <div className="faq-a"><div><p>{f.a}</p></div></div>
              </div>
            ))}
            <Link to="/#shop" className="btn btn-outline">Go to the shop</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
