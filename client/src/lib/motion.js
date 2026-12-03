import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Flip } from "gsap/Flip";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, Flip, useGSAP);
ScrollTrigger.config({ ignoreMobileResize: true });

export { gsap, ScrollTrigger, Flip, useGSAP };

export const reduceMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Wrap every word of an element in spans so headings can animate word-by-word. */
export function splitWords(el) {
  if (!el || el.dataset.splitDone) return;
  el.dataset.splitDone = "1";
  const walk = (node) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          const w = document.createElement("span"); w.className = "w";
          const i = document.createElement("span"); i.className = "wi"; i.textContent = part;
          w.appendChild(i); frag.appendChild(w);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1 && child.tagName !== "BR") walk(child);
    });
  };
  walk(el);
}

/**
 * Generic scroll reveals for anything inside `scope`:
 *  data-split            → heading words rise in with 3D tilt
 *  data-reveal="up|left|right|tilt|zoom" (+ data-delay)
 *  data-parallax="80"    → drifts with scroll
 *  data-count="120"      → number counts up
 */
export function useReveals(scope, deps = []) {
  useGSAP(() => {
    if (reduceMotion()) return;
    const q = gsap.utils.selector(scope);
    q("[data-split]").forEach((el) => {
      splitWords(el);
      gsap.from(el.querySelectorAll(".wi"), {
        yPercent: 110, rotateX: -70, opacity: 0, stagger: 0.06, duration: 0.95, ease: "power3.out",
        scrollTrigger: { trigger: el, start: "top 86%" }
      });
    });
    q("[data-reveal]").forEach((el) => {
      const type = el.getAttribute("data-reveal");
      const from = {
        up: { y: 60 }, left: { x: -80 }, right: { x: 80 },
        tilt: { y: 80, rotateX: -40, transformPerspective: 900 }, zoom: { scale: 0.86 }
      }[type] || { y: 60 };
      gsap.from(el, {
        ...from, opacity: 0, duration: 1, ease: "power3.out", delay: Number(el.dataset.delay || 0),
        scrollTrigger: { trigger: el, start: "top 88%" }
      });
    });
    q("[data-parallax]").forEach((el) => {
      const amt = Number(el.dataset.parallax) || 80;
      gsap.fromTo(el, { y: -amt / 2 }, {
        y: amt / 2, ease: "none",
        scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom top", scrub: true }
      });
    });
    q("[data-count]").forEach((el) => {
      const obj = { v: 0 };
      gsap.to(obj, {
        v: Number(el.dataset.count), duration: 1.8, ease: "power2.out",
        scrollTrigger: { trigger: el, start: "top 92%" },
        onUpdate: () => { el.textContent = Math.round(obj.v); }
      });
    });
  }, { scope, dependencies: deps });
}
