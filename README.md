# NORURE

Storefront for **NORURE: Authentic Telugu Homemade Food**. Homemade Telugu snacks, sweets and podis.

Live at **https://norure.vercel.app** (the old swastik-home-food.vercel.app address still works).

- **Frontend:** React 18 + Vite (no animation libraries; CSS only)
- **Backend:** Node.js + Express (`/api`)
- **Database:** Supabase (Postgres)
- **Payments:** Razorpay-ready (runs in demo mode until keys are added)

## Pages
| Route | What's there |
|---|---|
| `/` | Hero, shop with category filters / search / sort, quick view, why-us, WhatsApp CTA |
| `/about` | Story, values, contact cards, contact form (saved to Supabase), FAQ |
| `/checkout` | Delivery form, order summary, payment. `?buy=1` = Buy Now (single item, skips the cart) |
| `/login` | Sign in with mobile number + OTP |
| `/account` | My orders: status and tracking for every order placed with that number |
| `/admin` | Admin portal (admin numbers only): dashboard, orders, products, messages |

## Run locally
```bash
npm install
npm run dev          # API on :4000, site on http://localhost:5173
```
Works out of the box: without Supabase it uses `shared/catalogue.json` and keeps orders in memory; without Razorpay keys checkout runs in **demo mode**.

## Connect Supabase
1. Create a project at supabase.com.
2. SQL Editor → run every file in `supabase/migrations/` in order (creates `products`, `orders`, `contact_messages` with RLS and seeds all 11 products).
3. Copy `server/.env.example` → `server/.env` and set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (server only, never in the client).
4. Restart. `GET /api/health` should show `"db": "supabase"`.

Edit products and prices in the Supabase `products` table. Orders land in `orders` (status `pending` → `paid`).

## Sign-in with mobile OTP, and the admin portal
Sign-in uses **Supabase Auth phone OTP**: Supabase makes, expires and rate-limits the codes and keeps the session.
1. Supabase → Authentication → Sign In / Providers → **Phone**: enable it and pick an SMS provider. For India, **Twilio Verify** is the easiest (no DLT registration of your own; it can also send the code on WhatsApp). For testing without SMS, add test numbers with fixed codes on the same page.
2. Authentication → URL Configuration → Site URL: your live URL.
3. Client env (`client/.env.local`, or Vercel env vars): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
4. Server env: `ADMIN_PHONES=9876543210` (comma-separated). Those numbers see **Admin** after signing in at `/login`.

Admin portal (`/admin`):
- **Dashboard**: today's and 30-day sales, orders to ship, unhandled messages, a setup checklist, and a *send test order alert* button.
- **Orders**: filter by status, search by order number, name or phone; set status, courier and tracking number and a private note; one tap to WhatsApp the customer with a ready message; export CSV.
- **Products**: edit names, prices, pack sizes, badges and descriptions; upload photos (Supabase Storage `product-images`); hide or show items; add new products.
- **Messages**: contact-form messages, mark handled, reply by phone, WhatsApp or email.

Customers who sign in see their orders (matched by mobile number, so orders placed before signing in show up too) with status and tracking.

## Connect payments (Razorpay)
Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `server/.env`. Also add a webhook in the Razorpay dashboard: URL `https://<your-site>/api/payments/webhook`, events `payment.captured` and `order.paid`. Put its secret in `RAZORPAY_WEBHOOK_SECRET`. It marks orders paid even when the shopper closes the tab before returning. The server creates the Razorpay order, the checkout opens Razorpay, and the server verifies the signature before marking the order `paid`. Demo payments switch off automatically once keys are set.

## New-order alerts (WhatsApp, then email)
When an order is paid, the server messages the shop owner. It tries each configured channel in this order and stops at the first that works:

1. **WhatsApp Cloud API** (official). In Meta for Developers create an app → add WhatsApp → note the *Phone number ID* and create a permanent token (System User). Create a **Utility** template named `new_order`, language English, body:
   ```
   New order {{1}} for {{2}}
   Customer: {{3}}
   Items: {{4}}
   Deliver to: {{5}}
   ```
   Set `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `OWNER_WHATSAPP`.
2. **CallMeBot** (free, personal). From the owner's WhatsApp, send `I allow callmebot to send me messages` to +34 644 51 95 23; you get an API key back. Set `CALLMEBOT_API_KEY` and `OWNER_WHATSAPP`.
3. **Email** via Resend. Sign up at resend.com and create an API key. Set `RESEND_API_KEY` and `OWNER_EMAIL` (use the email you signed up with, unless you verify a domain).

The channel used is saved on the order (`notified_via`). Test with `npm test -w server`.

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
