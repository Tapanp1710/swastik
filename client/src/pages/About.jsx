import { useState } from "react";
import { igHref, igName, showPhone, telHref, waHref, waMessage, waNumber } from "../config.js";
import { useShop } from "../context/ShopContext.jsx";
import { useMeta } from "../lib/seo.js";

const FAQS = [
  { q: "How long do the snacks stay fresh?", a: "Snacks and sweets keep for 3 to 4 weeks in an airtight container. Podis keep for about 2 months. There are no preservatives, so store them somewhere cool and dry." },
  { q: "Where do you deliver?", a: "Anywhere in India. We make your order within 1 to 2 days, and delivery takes 3 to 6 working days depending on your pincode." },
  { q: "Can I place a bulk or festival order?", a: "Yes. For weddings, functions, festivals or gifting, message us on WhatsApp with quantities and dates and we'll send a quote." },
  { q: "Is everything really made at home?", a: "Yes. Everything is made in our home kitchen in small batches, from family recipes." }
];

const ICONS = {
  phone: <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" />,
  whatsapp: <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />,
  instagram: <path fillRule="evenodd" d="M7.5 2h9A5.5 5.5 0 0 1 22 7.5v9a5.5 5.5 0 0 1-5.5 5.5h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2zm0 2A3.5 3.5 0 0 0 4 7.5v9A3.5 3.5 0 0 0 7.5 20h9a3.5 3.5 0 0 0 3.5-3.5v-9A3.5 3.5 0 0 0 16.5 4zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm5.25-3.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5z" />,
  email: <path d="M4 5h16a2 2 0 0 1 2 2v.4l-10 6-10-6V7a2 2 0 0 1 2-2zm-2 4.7V17a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9.7l-10 6z" />
};

export default function About() {
  const [open, setOpen] = useState(-1);
  const { contact: c } = useShop();
  const wa = waHref(waMessage("contact"));
  const channels = [
    c.phone && { id: "phone", label: "Call us", value: showPhone(c.phone), href: telHref(c.phone) },
    wa && { id: "whatsapp", label: "WhatsApp", value: showPhone(waNumber()), href: wa, out: true },
    { id: "instagram", label: "Instagram", value: igName(), href: igHref(), out: true },
    c.email && { id: "email", label: "Email", value: c.email, href: "mailto:" + c.email }
  ].filter(Boolean);
  useMeta({
    title: "About Norurey — Telugu Home Kitchen in Hyderabad | Contact",
    description: "Norurey is a family kitchen in Hyderabad making authentic Telugu snacks, sweets and podis by hand. Our story, how we cook, FAQs and how to contact us.",
    path: "/about"
  });

  return (
    <div className="about">
      <section className="about-intro container">
        <div className="about-copy">
          <h1 className="page-title">A family kitchen <em>in Hyderabad.</em></h1>
          <p className="lead"><strong>Norurey</strong> (నోరూరే, Telugu for "mouth-watering") is a small family kitchen in Hyderabad, cooking authentic Telugu food at home. We make the snacks, sweets and podis we grew up eating.</p>
        <p>It started with festival cooking at home: murukulu frying, ariselu cooling on banana leaves, podi ground fresh for the week. Friends and neighbours kept asking for a box, so we started selling them. The recipes and the people making them haven't changed.</p>
        <p>We fry in small batches, use rice flour, sesame, jaggery and ghee from local suppliers, and pack everything airtight the same week it's made.</p>
        </div>
        <figure className="about-figure" data-reveal="image"><img src="/about-kitchen.webp" alt="A mother pressing murukulu by hand while her child watches" width="1080" height="620" /></figure>
      </section>

      <section className="contact container" id="contact">
        <div className="contact-info">
          <h2 className="section-title" data-reveal>Get in <em>touch</em></h2>
          <ul className="contact-cards">
            {channels.map((ch) => (
              <li key={ch.id}>
                <a className={"contact-card is-" + ch.id} href={ch.href} {...(ch.out && { target: "_blank", rel: "noopener noreferrer" })}>
                  <span className="contact-icon"><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[ch.id]}</svg></span>
                  <span className="contact-text"><small>{ch.label}</small><strong>{ch.value}</strong></span>
                </a>
              </li>
            ))}
          </ul>
          <p className="contact-place">Our kitchen: {c.address}</p>
        </div>

        <div className="contact-faq">
          <h2 className="section-title" data-reveal>Common <em>questions</em></h2>
          <div className="faq">
            {FAQS.map((f, i) => (
              <div className={"faq-item" + (open === i ? " is-open" : "")} key={f.q}>
                <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
                  {f.q}<span aria-hidden="true">+</span>
                </button>
                <div className="faq-a"><div><p>{f.a}</p></div></div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
