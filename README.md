# SWASTIK Home Food

Storefront for SWASTIK Home Food: homemade Telugu snacks, sweets and podis.

- **Frontend:** React 18 + Vite, GSAP ScrollTrigger + Flip, Lenis smooth scroll, Three.js (3D jar)
- **Backend:** Node.js + Express (`/api`)
- **Database:** Supabase (Postgres)
- **Payments:** Razorpay-ready (runs in demo mode until keys are added)

## Pages
| Route | What's there |
|---|---|
| `/` | 3D pickle jar that spins 360° as you scroll, product marquee, shop with category filters / search / sort, why-us, process, CTA |
| `/about` | Story, values, contact cards, contact form (saved to Supabase), FAQ |
| `/checkout` | Delivery form, order summary, payment. `?buy=1` = Buy Now (single item, skips the cart) |

## Run locally
```bash
npm install
npm run dev          # API on :4000, site on http://localhost:5173
```
Works out of the box: without Supabase it uses `shared/catalogue.json` and keeps orders in memory; without Razorpay keys checkout runs in **demo mode**.

## Connect Supabase
1. Create a project at supabase.com.
2. SQL Editor → run `supabase/migrations/001_init.sql` (creates `products`, `orders`, `contact_messages` with RLS and seeds all 11 products).
3. Copy `server/.env.example` → `server/.env` and set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (server only, never in the client).
4. Restart. `GET /api/health` should show `"db": "supabase"`.

Edit products and prices in the Supabase `products` table. Orders land in `orders` (status `pending` → `paid`).

## Connect payments (Razorpay)
Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `server/.env`. That's it. The server creates the Razorpay order, the checkout opens Razorpay, and the server verifies the signature before marking the order `paid`. Demo payments switch off automatically once keys are set.

## Customise
- Contact details, WhatsApp number: `client/src/config.js` (placeholders marked TODO)
- Shipping rules: `FREE_SHIPPING_ABOVE`, `SHIPPING_FEE` in `server/.env`
- Product photos: set `image_url` in Supabase (or `image` in `shared/catalogue.json`); otherwise a drawn illustration is shown
- Colours: CSS variables at the top of `client/src/styles.css`

## Deploy
```bash
npm run build        # builds client/dist
npm start            # Express serves the API + the built site on PORT
```
Any Node host works (Render, Railway, etc.). Set the env vars from `server/.env.example` and add your domain to `CORS_ORIGINS`.
