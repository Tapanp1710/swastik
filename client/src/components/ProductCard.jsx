import { useState } from "react";
import { formatPrice } from "../config.js";
import FoodArt from "./FoodArt.jsx";

export default function ProductCard({ product, onAdd, onBuy }) {
  const [w, setW] = useState(product.variants[0].w);
  const [vegan, setVegan] = useState(false);
  const [added, setAdded] = useState(false);
  const variant = product.variants.find((v) => v.w === w) || product.variants[0];

  const add = () => {
    onAdd(product, variant.w, vegan);
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  };

  return (
    <article className="card">
      <div className="card-media" data-cat={product.cat}>
        {product.badge && <span className="badge">{product.badge}</span>}
        <div className="card-art"><FoodArt product={product} /></div>
      </div>
      <div className="card-body">
        <p className="te" lang="te">{product.te}</p>
        <h3>{product.name}</h3>
        <p className="desc">{product.desc}</p>
        <div className="variants" role="radiogroup" aria-label={`${product.name} pack size`}>
          {product.variants.map((v) => (
            <button key={v.w} role="radio" aria-checked={v.w === w} className={"variant" + (v.w === w ? " is-active" : "")} onClick={() => setW(v.w)}>
              {v.w}
            </button>
          ))}
        </div>
        {product.vegan && (
          <label className="vegan-pick">
            <input type="checkbox" checked={vegan} onChange={(e) => setVegan(e.target.checked)} />
            Vegan <span>no ghee or dairy</span>
          </label>
        )}
        <p className="price">{formatPrice(variant.p)}</p>
        <div className="card-actions">
          <button className={"btn btn-outline" + (added ? " is-added" : "")} onClick={add}>{added ? "Added" : "Add to cart"}</button>
          <button className="btn btn-primary" onClick={() => onBuy(product, variant.w, vegan)}>Buy now</button>
        </div>
      </div>
    </article>
  );
}
