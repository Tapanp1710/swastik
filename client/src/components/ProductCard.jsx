import { useEffect, useState } from "react";
import { formatPrice, packPrice, STOCK_LABEL } from "../config.js";
import FoodArt from "./FoodArt.jsx";

export default function ProductCard({ product, preferVegan = false, onAdd, onBuy, onView, index = 0 }) {
  const [w, setW] = useState(product.variants[0].w);
  const [vegan, setVegan] = useState(preferVegan);
  useEffect(() => { setVegan(preferVegan); }, [preferVegan]); // the shop's Vegan toggle ticks (or clears) the card's own box
  const [added, setAdded] = useState(false);
  const variant = product.variants.find((v) => v.w === w) || product.variants[0];

  const asVegan = vegan && !!product.vegan;   // only products with a vegan version have the choice (always-vegan ones just show the tag)
  const save = variant.p - packPrice(variant, true);
  const stock = STOCK_LABEL[product.status];   // "Coming soon" / "Out of stock": shown, but can't be ordered

  const add = () => {
    onAdd(product, variant.w, asVegan);
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  };

  return (
    // tapping the card (but not its controls) opens the quick view; the photo is the keyboard-reachable button for it
    <article className="card" data-status={product.status} data-reveal style={{ "--i": index % 4 }} onClick={(e) => { if (!e.target.closest("button, input, label, a")) onView(product); }}>
      <button type="button" className="card-media" data-cat={product.cat} onClick={() => onView(product)} aria-label={`View details: ${product.name}`}>
        {stock && <span className="badge">{stock}</span>}
        {product.veganTag && <span className="vegan-tag">Vegan</span>}
        <div className="card-art"><FoodArt product={product} /></div>
      </button>
      <div className="card-body">
        <div className="name-row">
          <div>
            <p className="te" lang="te">{product.te}</p>
            <h3><a href={"/products/" + product.id} onClick={(e) => { e.preventDefault(); onView(product); }}>{product.name}</a></h3>
          </div>
          {product.badge && <span className="name-tag">{product.badge}</span>}
        </div>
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
            Vegan{save > 0 && <b>{formatPrice(save)} less</b>} <span>no ghee or dairy</span>
          </label>
        )}
        <div className="card-foot">
          <p className="price">{formatPrice(packPrice(variant, asVegan))}</p>
          {stock ? <p className="stock-note">{stock}</p> : (
            <div className="card-actions">
              <button className={"btn btn-outline" + (added ? " is-added" : "")} onClick={add}>{added ? "Added ✓" : "Add to cart"}</button>
              <button className="btn btn-primary" onClick={() => onBuy(product, variant.w, asVegan)}>Buy now</button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
