import { memo } from "react";
import Art from "../lib/art.js";

/** Product photo if one is set, otherwise the generated illustration. */
function FoodArt({ product, className = "" }) {
  if (!product) return null;
  if (product.image) {
    return <img className={"food-photo " + className} src={product.image} alt={product.name} loading="lazy" decoding="async"
      onLoad={(e) => e.currentTarget.classList.add("is-loaded")} ref={(el) => { if (el?.complete && el.naturalWidth) el.classList.add("is-loaded"); }} />;
  }
  // SVG markup is generated locally from our own catalogue data.
  return <div className={"food-art-wrap " + className} dangerouslySetInnerHTML={{ __html: Art.svg(product) }} />;
}

export default memo(FoodArt);
