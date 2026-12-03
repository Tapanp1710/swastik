import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useShop } from "../context/ShopContext.jsx";
import { gsap, useGSAP, useReveals, reduceMotion } from "../lib/motion.js";
import { api } from "../lib/api.js";
import { SITE, telHref, waHref } from "../config.js";
import FoodArt from "../components/FoodArt.jsx";

const FAQS = [
  { q: "How long do the snacks stay fresh?", a: "Our snacks and sweets stay fresh for 3–4 weeks in an airtight container. Podis stay good for about 2 months. We never add preservatives, so a cool, dry shelf is best." },
  { q: "Where do you deliver?", a: "We ship across India. Orders are usually made within 1–2 days and delivered in 3–6 working days depending on your pincode." },
  { q: "Can I place a bulk or festive order?", a: "Yes! For weddings, functions, festivals or corporate gifting, message us on WhatsApp and we'll put together a custom quote." },
  { q: "Are your products made at home?", a: "Absolutely. Everything is made in our home kitchen in small batches, using family recipes and the same ingredients we feed our own family." }
];

export default function About() {
  const { product } = useShop();
  const root = useRef(null);
  const [open, setOpen] = useState(0);
  const [form, setForm] = useState({ name: "", phone: "", email: "", message: "" });
  const [status, setStatus] = useState({ state: "idle", msg: "" });

  useReveals(root);

  useGSAP(() => {
    if (reduceMotion()) return;
    const q = gsap.utils.selector(root);
    gsap.from(q(".about-hero .line > span"), { yPercent: 120, rotateX: -60, stagger: 0.12, duration: 1.1, ease: "power4.out", delay: 0.4 });
    gsap.from(q(".float-tile"), { scale: 0, rotate: (i) => (i % 2 ? 40 : -40), opacity: 0, stagger: 0.1, duration: 1.2, ease: "back.out(1.6)", delay: 0.6 });
    // tiles orbit/drift in 3D as you scroll past the hero
    q(".float-tile").forEach((el, i) => {
      gsap.to(el, {
        y: -120 - i * 40, rotateY: i % 2 ? 180 : -180, rotateZ: i % 2 ? 20 : -20, ease: "none",
        scrollTrigger: { trigger: q(".about-hero")[0], start: "top top", end: "bottom top", scrub: 1 }
      });
    });
    // story cards fan out
    const stack = q(".story-stack")[0];
    gsap.fromTo(q(".story-card"), { rotate: 0, x: 0, y: 0, rotateY: 0 }, {
      rotate: (i) => [-14, 0, 14][i], x: (i) => [-90, 0, 90][i], y: (i) => [30, -20, 30][i], rotateY: (i) => [20, 0, -20][i],
      ease: "power2.out",
      scrollTrigger: { trigger: stack, start: "top 80%", end: "center 45%", scrub: 1 }
    });
    gsap.from(q(".contact-card"), {
      y: 80, rotateX: -45, opacity: 0, transformPerspective: 900, stagger: 0.1, duration: 0.9, ease: "power3.out",
      scrollTrigger: { trigger: q(".contact-cards")[0], start: "top 85%" }
    });
  }, { scope: root });

  const submit = async (e) => {
    e.preventDefault();
    setStatus({ state: "sending", msg: "" });
    try {
      await api("/contact", { method: "POST", body: form });
      setStatus({ state: "sent", msg: "Thank you! We'll get back to you within a day." });
      setForm({ name: "", phone: "", email: "", message: "" });
    } catch (err) {
      setStatus({ state: "error", msg: err.message });
    }
  };
  const field = (k) => ({ value: form[k], onChange: (e) => setForm((f) => ({ ...f, [k]: e.target.value })) });
  const c = SITE.contact;

  return (
    <div ref={root} className="about">
      {/* Hero */}
      <section className="about-hero">
        <div className="float-layer" aria-hidden="true">
          {["laddulu", "murukulu", "ariselu", "moringa-podi", "garjalu"].map((id, i) => (
            <div key={id} className={"float-tile t" + (i + 1)}><FoodArt product={product(id)} /></div>
          ))}
        </div>
        <div className="container about-hero-inner">
          <p className="eyebrow">About SWASTIK Home Food</p>
          <h1 className="hero-title">
            <span className="line"><span>Made at home.</span></span>{" "}
            <span className="line"><span>Shared with <em>love.</em></span></span>
          </h1>
          <p className="lead">We're a small family kitchen bringing the snacks, sweets and podis we grew up on to tables everywhere.</p>
        </div>
      </section>

      {/* Story */}
      <section className="story container">
        <div className="story-copy">
          <p className="eyebrow" data-reveal>Our story</p>
          <h2 className="section-title" data-split>It started with amma's kitchen</h2>
          <p data-reveal>Every festival at home meant the smell of murukulu frying, ariselu cooling on banana leaves and fresh podi being ground for the week. Friends and neighbours kept asking for “just one more box”.</p>
          <p data-reveal>SWASTIK Home Food is how we share it. Same recipes, same hands, same care — packed fresh and sent to your door.</p>
          <div className="stats">
            <div data-reveal="tilt"><strong><span data-count="100">0</span>%</strong><span>Homemade</span></div>
            <div data-reveal="tilt" data-delay=".1"><strong><span data-count="0">0</span></strong><span>Preservatives</span></div>
            <div data-reveal="tilt" data-delay=".2"><strong><span data-count="11">0</span></strong><span>Family recipes</span></div>
          </div>
        </div>
        <div className="story-stack" aria-hidden="true">
          {["sakinalu", "laddulu", "curry-leaves-podi"].map((id) => (
            <div className="story-card" key={id}><FoodArt product={product(id)} /><span>{product(id)?.name}</span></div>
          ))}
        </div>
      </section>

      {/* Values */}
      <section className="values">
        <div className="container values-grid">
          {[
            ["🌾", "Honest ingredients", "Rice flour, sesame, jaggery and ghee from trusted local sources."],
            ["🤲", "Made by hand", "Pressed, coiled and rolled by hand — the way it's always been done."],
            ["🫙", "Small batches", "We cook in small quantities so every pack is fresh."],
            ["🚚", "Packed with care", "Airtight, food-safe packaging that keeps the crunch intact."]
          ].map(([icon, t, d], i) => (
            <div className="value" key={t} data-reveal="tilt" data-delay={i * 0.08}>
              <span className="value-icon" aria-hidden="true">{icon}</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Contact */}
      <section className="contact container" id="contact">
        <div className="section-head">
          <p className="eyebrow" data-reveal>Contact us</p>
          <h2 className="section-title" data-split>We'd love to hear from you</h2>
          <p className="section-sub" data-reveal>Questions, bulk orders or just want to say hi — reach us any way you like.</p>
        </div>

        <div className="contact-cards">
          <a className="contact-card" href={telHref(c.phone)}><span className="cc-icon">📞</span><span className="cc-label">Call us</span><strong>{c.phone}</strong></a>
          <a className="contact-card" href={waHref("Hi SWASTIK Home Food!")} target="_blank" rel="noopener noreferrer"><span className="cc-icon">💬</span><span className="cc-label">WhatsApp</span><strong>Chat with us</strong></a>
          <a className="contact-card" href={"mailto:" + c.email}><span className="cc-icon">✉️</span><span className="cc-label">Email</span><strong>{c.email}</strong></a>
          <div className="contact-card"><span className="cc-icon">📍</span><span className="cc-label">Kitchen</span><strong>{c.address}</strong><span className="muted small">{c.hours}</span></div>
        </div>

        <div className="contact-split">
          <form className="contact-form" onSubmit={submit} data-reveal="left">
            <h3>Send us a message</h3>
            <div className="field-row">
              <label className="field"><span>Your name *</span><input required minLength={2} {...field("name")} autoComplete="name" /></label>
              <label className="field"><span>Phone</span><input type="tel" inputMode="tel" {...field("phone")} autoComplete="tel" /></label>
            </div>
            <label className="field"><span>Email</span><input type="email" {...field("email")} autoComplete="email" /></label>
            <label className="field"><span>Message *</span><textarea required minLength={5} rows={4} {...field("message")} /></label>
            {status.msg && <p className={"form-msg is-" + status.state}>{status.msg}</p>}
            <button className="btn btn-primary btn-block" disabled={status.state === "sending"}>
              {status.state === "sending" ? "Sending…" : "Send message"}
            </button>
          </form>

          <div className="faq" data-reveal="right">
            <h3>Frequently asked</h3>
            {FAQS.map((f, i) => (
              <div className={"faq-item" + (open === i ? " is-open" : "")} key={f.q}>
                <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
                  {f.q}<span aria-hidden="true">+</span>
                </button>
                <div className="faq-a"><div><p>{f.a}</p></div></div>
              </div>
            ))}
            <Link to="/#shop" className="btn btn-outline">Browse the shop →</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
