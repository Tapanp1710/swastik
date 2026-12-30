/* Customer reviews on the home page (between "Cooked at home" and "Prefer to order on WhatsApp?").
   Only real reviews from real customers, in their own words and with their permission. While the list is empty
   the live site shows no review section. One review:
   { name: "First name", rating: 5, text: "What they wrote", product: "sakinalu", verified: true }
   product: an id from shared/catalogue.json (shows its photo and name), or leave it out.
   verified: true only if they ordered from this shop. */
export const REVIEWS = [];

// Shown on localhost only, to see the layout: never part of the live site
const SAMPLES = [
  { name: "Customer 1", rating: 5, text: "Sample text. The first real review goes here, in the customer's own words.", product: "murukulu" },
  { name: "Customer 2", rating: 5, text: "Sample text. A short review looks like this.", product: "sakinalu" },
  { name: "Customer 3", rating: 5, text: "Sample text. A longer review looks like this one, running over a few more lines so you can see how the card holds it.", product: "laddulu" },
  { name: "Customer 4", rating: 5, text: "Sample text. The right arrow brings this one in.", product: "gaarelu" },
  { name: "Customer 5", rating: 5, text: "Sample text. The fifth and last review.", product: "boondi" }
];

export const shownReviews = () => (REVIEWS.length || !import.meta.env.DEV ? REVIEWS : SAMPLES);
