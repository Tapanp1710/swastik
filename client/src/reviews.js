/* Customer reviews on the home page (between "Cooked at home" and "Prefer to order on WhatsApp?").
   Only real reviews from real customers, with their permission. With an empty list the section isn't shown.
   { name: "First name", rating: 4.5, products: ["sakinalu"], verified: true, text: "What they wrote" }
   products: ids from shared/catalogue.json (shows photo and name). verified: true only if they ordered from this shop.
   text: their own words, never written for them; leave it out if they only gave a rating. */
export const REVIEWS = [
  { name: "Chetana", rating: 5, products: ["murukulu", "gaarelu"], verified: true },
  { name: "Tapan", rating: 4.5, products: ["laddulu"], verified: true },
  { name: "Yash", rating: 5, products: ["flax-seed-laddu"], verified: true }
];
