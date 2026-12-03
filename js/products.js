/* =========================================================
   PITHIN Home Food — product catalogue
   Prices are placeholders: update `variants` with real prices.
   `image` (optional): path to a real photo, e.g. "assets/products/murukulu.jpg".
   When no image is set, a hand-drawn illustration is shown instead.
   ========================================================= */
window.PITHIN_CATEGORIES = [
  { id: "all",   label: "All" },
  { id: "spicy", label: "Spicy" },
  { id: "sweet", label: "Sweet" },
  { id: "podi",  label: "Podi" }
];

window.PITHIN_PRODUCTS = [
  /* ---------- Spicy ---------- */
  {
    id: "murukulu", name: "Murukulu", te: "మురుకులు", cat: "spicy", art: "spiral",
    badge: "Bestseller",
    desc: "Crunchy rice-flour spirals with sesame and ajwain, pressed by hand.",
    variants: [{ w: "250g", p: 180 }, { w: "500g", p: 340 }, { w: "1kg", p: 650 }]
  },
  {
    id: "gaarelu", name: "Gaarelu", te: "గారెలు", cat: "spicy", art: "ring",
    desc: "Golden urad dal rings with green chilli, ginger and curry leaves.",
    variants: [{ w: "250g", p: 200 }, { w: "500g", p: 380 }, { w: "1kg", p: 720 }]
  },
  {
    id: "boondi", name: "Kara Boondi", te: "కారా బూందీ", cat: "spicy", art: "dots",
    desc: "Tiny crisp gram-flour pearls tossed with peanuts and red chilli.",
    variants: [{ w: "250g", p: 160 }, { w: "500g", p: 300 }, { w: "1kg", p: 570 }]
  },
  {
    id: "sakinalu", name: "Sakinalu", te: "సకినాలు", cat: "spicy", art: "loops",
    badge: "Festive Special",
    desc: "Telangana's classic sesame rings, hand-coiled and slow-fried.",
    variants: [{ w: "250g", p: 220 }, { w: "500g", p: 420 }, { w: "1kg", p: 800 }]
  },

  /* ---------- Sweet ---------- */
  {
    id: "laddulu", name: "Laddulu", te: "లడ్డూలు", cat: "sweet", art: "ball",
    badge: "Bestseller",
    desc: "Melt-in-the-mouth boondi laddus with pure ghee, cashew and cardamom.",
    variants: [{ w: "250g", p: 240 }, { w: "500g", p: 460 }, { w: "1kg", p: 880 }]
  },
  {
    id: "nuvvula-laddu", name: "Nuvvula Laddu", te: "నువ్వుల లడ్డు", cat: "sweet", art: "sesameball",
    desc: "Roasted sesame and jaggery laddus — rich in iron, full of crunch.",
    variants: [{ w: "250g", p: 260 }, { w: "500g", p: 500 }, { w: "1kg", p: 950 }]
  },
  {
    id: "neyyi-biscuits", name: "Neyyi Biscuits", te: "నెయ్యి బిస్కెట్లు", cat: "sweet", art: "biscuit",
    desc: "Buttery ghee biscuits that crumble softly with every bite.",
    variants: [{ w: "250g", p: 280 }, { w: "500g", p: 540 }, { w: "1kg", p: 1040 }]
  },
  {
    id: "ariselu", name: "Ariselu", te: "అరిసెలు", cat: "sweet", art: "disc",
    badge: "Festive Special",
    desc: "Traditional jaggery-rice discs studded with sesame, made the old way.",
    variants: [{ w: "250g", p: 300 }, { w: "500g", p: 580 }, { w: "1kg", p: 1100 }]
  },
  {
    id: "garjalu", name: "Garjalu", te: "గర్జలు", cat: "sweet", art: "crescent",
    desc: "Crisp crescent pastries stuffed with coconut, jaggery and dry fruits.",
    variants: [{ w: "250g", p: 260 }, { w: "500g", p: 500 }, { w: "1kg", p: 960 }]
  },

  /* ---------- Podi ---------- */
  {
    id: "curry-leaves-podi", name: "Curry Leaves Podi", te: "కరివేపాకు పొడి", cat: "podi", art: "curryleaf",
    desc: "Roasted curry leaves, lentils and garlic — perfect with hot rice and ghee.",
    variants: [{ w: "100g", p: 150 }, { w: "250g", p: 350 }]
  },
  {
    id: "moringa-podi", name: "Moringa Podi", te: "మునగాకు పొడి", cat: "podi", art: "moringa",
    badge: "Healthy Pick",
    desc: "Nutrient-dense drumstick leaf powder with a gentle spicy kick.",
    variants: [{ w: "100g", p: 180 }, { w: "250g", p: 420 }]
  }
];
