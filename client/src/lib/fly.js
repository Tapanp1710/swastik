import { gsap, reduceMotion } from "./motion.js";

/** Clone the product art and arc it into the header cart button. */
export function flyToCart(sourceEl, cartBtn) {
  if (!sourceEl || !cartBtn || reduceMotion()) return;
  const from = sourceEl.getBoundingClientRect();
  const to = cartBtn.getBoundingClientRect();
  const clone = sourceEl.cloneNode(true);
  clone.classList.add("fly-clone");
  Object.assign(clone.style, {
    position: "fixed", left: from.left + "px", top: from.top + "px",
    width: from.width + "px", height: from.height + "px", zIndex: 999, pointerEvents: "none", margin: 0
  });
  document.body.appendChild(clone);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  gsap.timeline({ onComplete: () => clone.remove() })
    .to(clone, { duration: 0.85, x: dx, ease: "power1.inOut" }, 0)
    .to(clone, { duration: 0.85, y: dy, ease: "back.in(1.6)" }, 0)
    .to(clone, { duration: 0.85, scale: 0.12, rotate: 25, opacity: 0.7, ease: "power2.in" }, 0)
    .to(cartBtn, { keyframes: [{ scale: 1.25, rotate: -12, duration: 0.15 }, { scale: 1, rotate: 0, duration: 0.5, ease: "elastic.out(1,0.35)" }] }, 0.8);
}
