# NORURE

Storefront for **NORURE: Authentic Telugu Homemade Food**. Homemade Telugu snacks, sweets and podis.

Live at **https://norurey.in** (also norure.vercel.app). Hosted on Vercel (project `norure`), database and photos in Supabase (org *Norurey*, project *Norurey.in*), domain DNS at Hostinger.

- **Frontend:** React 18 + Vite (no animation libraries; CSS only)
- **Backend:** Node.js + Express (`/api`)
- **Database:** Supabase (Postgres)
- **Payments:** Razorpay-ready. Until keys are added, orders are *placed* with payment pending and the shop collects payment by UPI or on delivery.

## Pages
| Route | What's there |
|---|---|
| `/` | Hero, shop with category filters / search / sort, quick view, why-us, WhatsApp CTA |
| `/about` | Story, values, contact cards, contact form (saved to Supabase), FAQ |
| `/checkout` | Sign-in required. Delivery form, order summary, payment. `?buy=1` = Buy Now (single item, skips the cart) |
| `/login` | Sign in with mobile number + OTP |
| `/account` | My orders: status and tracking for every order placed with that number |
| `/admin` | Admin portal (admin numbers only): order overview, orders, products, messages, settings |
| `/terms` `/privacy` `/refunds` `/shipping` | Store policies (Razorpay checks these before going live) |

## Run locally
```bash
npm install
npm run dev          # API on :4000, site on http://localhost:5173
```
Without Supabase it uses `shared/catalogue.json` and keeps orders in memory (local only: on Vercel/Render the API refuses orders until the database key is set). Signing in needs the Supabase keys in `client/.env.local`.

## Launch checklist (what's left for the owner)
1. **Database key**: Supabase → Project Settings → API Keys → *Legacy API keys* → `service_role` → Copy. Vercel → project `norure` → Settings → Environment Variables → add `SUPABASE_SERVICE_ROLE_KEY` (Production + Preview, *Sensitive*) → Deployments → Redeploy. Until then the site shows products but says "online ordering opens shortly".
2. **Demo-phase sign-in**: phone login is on, using a Supabase *test number* for the admin (Auth → Providers → Phone → Test numbers; it expires automatically). No SMS is sent. Other numbers get "SMS sign-in is not available yet" from the `send_sms_hook` database function (Auth → Hooks).
   **Before going live** pick an SMS route: Twilio Verify (disable the hook, choose *Twilio Verify* under Auth → Providers → Phone) or point the hook at an Indian SMS gateway such as MSG91 (needs DLT registration). Then delete the test number.
3. **WhatsApp order alerts**: sign in at `/admin` with an admin number → **Settings** → follow the two steps (one WhatsApp message to CallMeBot, paste the key) → *Send a test alert*.
4. **Contact details**: Admin → Settings → phone, email, address, hours (shown in the footer, About and policy pages).
5. **Payments** (later): see below.

## Supabase
Project ref `atqqkmsbrfaldczkpsyb`. Schema: run every file in `supabase/migrations/` in order in the SQL Editor (already done for production).
- `products` (public read of active rows), `orders`, `contact_messages`, `settings` (server-only: RLS on, no policies, browser roles revoked).
- Storage bucket `product-images` (public read, **WebP only, 1 MB max**). Built-in photos are in `products/`, admin uploads in `uploads/`. Uploads are resized to 1400 px and stored as WebP (~50–150 KB each) with a one-year cache; replaced or removed photos are deleted, so storage stays tiny.
- A daily `pg_cron` job deletes unpaid online checkouts older than 14 days.
- Free-plan headroom: 500 MB database, 1 GB storage, 5 GB/month egress. The whole catalogue is ~0.3 MB of photos; thousands of orders take a few MB.

Server env (Vercel): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (secret, server only). Client env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (public).

## Sign-in with mobile OTP, and the admin portal
Sign-in uses **Supabase Auth phone OTP**: Supabase makes, expires and rate-limits the codes and keeps the session. Customers must sign in to place an order; the order uses the verified number. Email sign-up is switched off. Site URL is `https://norurey.in`.

`ADMIN_PHONES=9876543210` (comma-separated, Vercel env) are the numbers that see **Admin** after signing in.

Admin portal (`/admin`):
- **Dashboard**: new orders waiting to ship, today / 7-day / 30-day / all-time orders and sales, latest orders, messages, setup checklist. New orders appear instantly: the server sends a Supabase Realtime ping (no order data) the moment an order is confirmed, and the portal reloads through the admin API. The browser tab shows "(n) New orders" and a chime plays.
- **Orders**: filter by status, search by order number, name or phone; set status, courier and tracking number and a private note; one tap to WhatsApp the customer with a ready message; export CSV.
- **Products**: add, edit or delete products. Every product needs: English and Telugu name, category, short and full description, at least one pack size (quantity) with a price, and at least one photo. Add, remove or reorder photos (first = main). Hide products without deleting them.
- **Messages**: contact-form messages, mark handled, reply by phone, WhatsApp or email.
- **Settings**: WhatsApp alert number and CallMeBot key (with a test button), contact details shown on the site.

## Connect payments (Razorpay)
Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `server/.env`. Also add a webhook in the Razorpay dashboard: URL `https://<your-site>/api/payments/webhook`, events `payment.captured` and `order.paid`. Put its secret in `RAZORPAY_WEBHOOK_SECRET`. It marks orders paid even when the shopper closes the tab before returning. The server creates the Razorpay order, the checkout opens Razorpay, and the server verifies the signature before marking the order `paid`. Demo payments switch off automatically once keys are set.

## New-order alerts (WhatsApp, then email)
Every new order (placed without the gateway, or paid through Razorpay) is sent to the owner's WhatsApp. Channels are tried in order and the first that works wins; the channel used is saved on the order (`notified_via`).

1. **CallMeBot** (free, personal; set up in Admin → Settings). The owner's number defaults to the first `ADMIN_PHONES` entry.
2. **WhatsApp Cloud API** (official, optional): `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` and an approved Utility template `new_order` with body `New order {{1}} for {{2}} / Customer: {{3}} / Items: {{4}} / Deliver to: {{5}}`. Tried first when set.
3. **Email** via Resend (optional): `RESEND_API_KEY`, `OWNER_EMAIL`.

Tests: `npm test -w server`.

## Search engines (SEO)
- Google Search Console: domain property **norurey.in** is verified (DNS TXT record at Hostinger: keep it), sitemap submitted, homepage indexing requested.
- `/sitemap.xml` is generated by the server: home, about, every product (including ones added in the admin) and the policy pages. `robots.txt` blocks the private pages.
- Every product has its own page, `/products/<id>`. The build (`client/scripts/prerender.mjs`) writes static HTML per page with its own title, description, canonical URL and Product structured data; the brand's spellings (NORURE, Norure, Norurey, Noru Ray, నోరూరే) are in the Organization data.
- To rank for broader searches ("Telugu snacks online", "homemade ariselu"): create a free Google Business Profile for the kitchen, link the site from Instagram/WhatsApp Business, and ask happy customers for Google reviews.

## Security
- Ordering needs an OTP sign-in; orders use the verified number; prices are recomputed on the server.
- Admin API checks the signed-in number against `ADMIN_PHONES` on every request.
- Orders, messages and settings are server-only (RLS on, no policies, browser roles revoked); the service key never reaches the browser.
- Per-IP rate limits on the contact form, order creation and payment checks, plus 5 orders/hour per account.
- Content-Security-Policy, HSTS, no framing, `nosniff`. `npm audit`: 0 known vulnerabilities (Dec 2026).

## Customise
- Contact details, WhatsApp number: Admin → Settings
- Shipping rules: `FREE_SHIPPING_ABOVE`, `SHIPPING_FEE` in `server/.env`
- Products and photos: Admin → Products
- Colours: CSS variables at the top of `client/src/styles.css`

## Deploy
```bash
npm run build        # builds client/dist
npm start            # Express serves the API + the built site on PORT
```
Any Node host works (Render, Railway, etc.). Set the env vars from `server/.env.example` and add your domain to `CORS_ORIGINS`.
