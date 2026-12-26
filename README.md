# Norurey!

Storefront for **Norurey: Authentic Telugu Homemade Food**. Homemade Telugu snacks, sweets and podis.

Live at **https://norurey.in**. Hosted on Vercel (project `norurey`), database and photos in Supabase (org *Norurey*, project *Norurey.in*), domain DNS at Hostinger.

- **Frontend:** React 18 + Vite (no animation libraries; CSS only)
- **Backend:** Node.js + Express (`/api`)
- **Database:** Supabase (Postgres)
- **Payments:** Razorpay-ready. Until keys are added, orders are *placed* with payment pending and the shop collects payment by UPI or on delivery.

## Pages
| Route | What's there |
|---|---|
| `/` | Hero, shop with category filters / search / sort, quick view, why-us, WhatsApp CTA |
| `/about` | Story, values, contact cards, contact form (saved to Supabase), FAQ |
| `/checkout` | Guest checkout (no account). Razorpay Magic Checkout for online payment or cash on delivery. `?buy=1` = Buy Now |
| `/track` | Track an order with its order number + the phone number used |
| `/login` | Admin sign-in (emailed one-time link) |
| `/8129632710` | Admin portal (admin numbers only): order overview, orders, products, messages, settings |
| `/terms` `/privacy` `/refunds` `/shipping` | Store policies (Razorpay checks these before going live) |

## Run locally
```bash
npm install
npm run dev          # API on :4000, site on http://localhost:5173
```
Without Supabase it uses `shared/catalogue.json` and keeps orders in memory (local only: on Vercel/Render the API refuses orders until the database key is set). Signing in needs the Supabase keys in `client/.env.local`.

## Launch checklist (what's left for the owner)
1. **Database key**: Supabase → Project Settings → API Keys → *Legacy API keys* → `service_role` → Copy. Vercel → project `norurey` → Settings → Environment Variables → add `SUPABASE_SERVICE_ROLE_KEY` (Production + Preview, *Sensitive*) → Deployments → Redeploy. Until then the site shows products but says "online ordering opens shortly".
2. **Admin sign-in**: open `/login`, enter the admin email, click the link in the email. Only addresses in `ADMIN_EMAILS` (Vercel) get the portal; public sign-ups are switched off in Supabase.
3. **WhatsApp order alerts**: sign in at `/8129632710` with an admin number → **Settings** → follow the two steps (one WhatsApp message to CallMeBot, paste the key) → *Send a test alert*.
4. **Contact details**: Admin → Settings → phone, email, address, hours (shown in the footer, About and policy pages).
5. **Payments** (later): see below.

## Supabase
Project ref `atqqkmsbrfaldczkpsyb`. Schema: run every file in `supabase/migrations/` in order in the SQL Editor (already done for production).
- `products` (public read of active rows), `orders`, `contact_messages`, `settings` (server-only: RLS on, no policies, browser roles revoked).
- Storage bucket `product-images` (public read, **WebP only, 1 MB max**). Built-in photos are in `products/`, admin uploads in `uploads/`. Uploads are resized to 1400 px and stored as WebP (~50–150 KB each) with a one-year cache; replaced or removed photos are deleted, so storage stays tiny.
- A daily `pg_cron` job deletes unpaid online checkouts older than 14 days.
- Free-plan headroom: 500 MB database, 1 GB storage, 5 GB/month egress. The whole catalogue is ~0.3 MB of photos; thousands of orders take a few MB.

Server env (Vercel): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (secret, server only). Client env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (public).

## Checkout, order flow and admin sign-in
Customers don't need accounts (guest checkout, like most Indian D2C shops).
1. `POST /api/orders` recomputes prices, saves the order as `pending` and creates a Razorpay order with partial payment disabled.
2. The browser opens Razorpay **Magic Checkout**: Razorpay collects the phone (verified by OTP), address and payment. When COD is enabled in Razorpay, shoppers can choose to pay the full amount on delivery. Without Razorpay keys online ordering is closed and the checkout points shoppers to WhatsApp.
3. `/api/payments/verify` (and the Razorpay webhook as a backup) ask **Razorpay itself** for the order status: `paid`, or `placed` for cash on delivery. Only then is the order confirmed, the owner gets the WhatsApp alert and the admin portal updates instantly.

Customers track orders at `/track` with the order number and phone. Limit: 10 checkouts per 10 minutes per connection.

**Admin sign-in** is email + password (the password is set in Admin → Settings → Admin password and stored hashed by Supabase Auth). "Forgot password?" falls back to an emailed one-time link (Supabase's built-in email, which delivers to the Supabase org's team members, so the admin email must be a team member or a custom SMTP must be set up). Public sign-ups are off; admins are created in Supabase → Authentication → Users → Invite. Phone sign-in is switched off (the `send_sms_hook` function only replies "not available").

## Razorpay Magic Checkout
1. Get the Razorpay account activated (KYC + website), add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` in Vercel.
2. Webhook: `https://norurey.in/api/payments/webhook`, events `payment.captured`, `order.paid`, `order.placed`.
3. Dashboard → Magic Checkout → Try Magic Checkout → Platform Setup → **Custom E-Commerce Platform**; Shipping Setup → **API** → `https://norurey.in/api/magic/shipping-info`. Coupon codes are handled on our own checkout page, so Razorpay's coupon box stays off; if the dashboard asks for coupon URLs use `https://norurey.in/api/magic/promotions` and `https://norurey.in/api/magic/apply-promotion`.
4. For cash on delivery, switch COD on in Razorpay → Magic Checkout. It is offered by the app by default when live Razorpay keys are configured; set `MAGIC_COD=false` in Vercel to disable it, then redeploy.

Admin portal (`/8129632710`):
- **Dashboard**: new orders waiting to ship, today / 7-day / 30-day / all-time orders and sales, latest orders, messages, setup checklist. New orders appear instantly: the server sends a Supabase Realtime ping (no order data) the moment an order is confirmed, and the portal reloads through the admin API. The browser tab shows "(n) New orders" and a chime plays.
- **Orders**: filter by status, search by order number, name or phone; set status, courier and tracking number and a private note; one tap to WhatsApp the customer with a ready message; export CSV.
- **Products**: add, edit or delete products. Every product needs: English and Telugu name, category, short and full description, at least one pack size (quantity) with a price, and at least one photo. Add, remove or reorder photos (first = main). Tick **Always vegan** for products with no ghee or dairy (they count in the shop's Vegan filter; no tag is shown on the product), or **Offer a vegan version** to let customers choose. Drag products by their handle to set the order they appear in the shop. Set each product's status straight from the list: **Available**, **Coming soon** or **Out of stock** (both shown in the shop, can't be ordered), or **Hidden**.
- **Offers**: coupon codes (percentage or rupees off, cap, minimum order, last day, total uses, shown in the shop or private, pause) and how much less the vegan version costs, one amount per weight for all products (the weights are read from the products' pack sizes; stored as `veganoff:<weight>` rows; 250g ₹10, 500g and 1kg ₹20 until changed; a new weight has no reduction until the owner sets it, and Products asks for it). Rules in `server/src/offers.js`; each coupon is a `coupon:<CODE>` row in `settings`. The server works out the discount and lowers the Razorpay order by it; on the order, coupon = subtotal + delivery − total, and each item carries the code.
- **Messages**: contact-form and WhatsApp messages, mark handled, reply by phone, WhatsApp or email.
- **Settings**: WhatsApp alert number and CallMeBot key (with a test button), contact details shown on the site.

## Connect payments (Razorpay)
Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `server/.env`. Also add a webhook in the Razorpay dashboard: URL `https://<your-site>/api/payments/webhook`, events `payment.captured`, `order.paid` and `order.placed`. Put its secret in `RAZORPAY_WEBHOOK_SECRET`. It confirms orders even when the shopper closes the tab before returning. The server creates the Razorpay order, the checkout opens Magic Checkout, and the server verifies the signature before marking the order `paid`.

## New-order alerts (WhatsApp and email)
Every confirmed new order (paid, or cash on delivery, through Razorpay) is sent to the owner's first working WhatsApp channel and emailed to the owner when Resend is configured. The primary channel is saved on the order (`notified_via`).

1. **CallMeBot** (free, personal; set up in Admin → Settings). The owner's number defaults to the first `ADMIN_PHONES` entry.
2. **WhatsApp Cloud API** (official): `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` and the approved template `norurey_new_order` (see *WhatsApp messages to customers* below). Tried first when set.
3. **Email** via Resend: set `RESEND_API_KEY` and `OWNER_EMAIL`. `EMAIL_FROM` can select the sender configured in Resend; it defaults to `Norurey Orders <onboarding@resend.dev>`.

## WhatsApp messages to customers (WhatsApp Business Cloud API)
Built in `server/src/whatsapp.js`: the customer gets a WhatsApp message when the order is **confirmed** (paid, or cash on delivery), and when the admin sets it to **shipped** (with the courier and tracking number), **delivered** or **cancelled** (the admin can untick "Send the customer a WhatsApp update"). The shop owner gets every new order over WhatsApp and email when configured. Every message is logged on the order (`orders.wa_log`, migration 008) and shown in Admin → Orders; the webhook updates it to delivered/read and puts customer replies in Admin → Messages. Admin → Settings → *WhatsApp Business messages* shows the status, the exact template texts (with copy buttons) and a test sender.

To connect: **Admin → Settings → WhatsApp Business messages** has the steps and one form (access token, phone number ID, WhatsApp Business Account ID, app secret, 6-digit PIN). No Vercel change or redeploy is needed. Pressing *Connect* checks the keys with Meta (nothing is saved if they're wrong), saves them as `wa_…` rows in the server-only `settings` table, registers the number, subscribes to its messages and submits the five templates for approval. The owner then pastes the callback URL and verify token shown there into Meta app → WhatsApp → Configuration (Meta has no API for this step), switches on `messages`, publishes the app and adds a payment card. The page shows each template's approval status.
- The keys never go back to the browser. The old `WHATSAPP_*` env vars still work as a fallback; keys saved in the admin win.
- Use a number that isn't on the normal WhatsApp app. Customers' WhatsApp messages to it appear in Admin → Messages, with a reply box for 24 hours (WhatsApp's rule for free text).
- Template names can be changed with `WHATSAPP_TEMPLATE` (owner) and `WHATSAPP_TPL_CONFIRMED/SHIPPED/DELIVERED/CANCELLED`.

Tests: `npm test -w server`.

## Search engines (SEO)
- Google Search Console: domain property **norurey.in** is verified (DNS TXT record at Hostinger: keep it), sitemap submitted, homepage indexing requested.
- `/sitemap.xml` is generated by the server: home, about, every product (including ones added in the admin) and the policy pages. `robots.txt` blocks the private pages.
- Every product has its own page, `/products/<id>`. The build (`client/scripts/prerender.mjs`) writes static HTML per page with its own title, description, canonical URL and Product structured data; the brand's spellings (Norurey, NORUREY, Noru Rey, నోరూరే) are in the Organization data.
- To rank for broader searches ("Telugu snacks online", "homemade ariselu"): create a free Google Business Profile for the kitchen, link the site from Instagram/WhatsApp Business, and ask happy customers for Google reviews.

## Security
- Razorpay verifies the customer's phone by OTP; prices are recomputed on the server; orders are confirmed only after Razorpay says they are paid.
- Admin API checks the signed-in email against `ADMIN_EMAILS` on every request.
- Orders, messages and settings are server-only (RLS on, no policies, browser roles revoked); the service key never reaches the browser.
- Per-IP rate limits on the contact form, order creation and payment checks.
- Content-Security-Policy, HSTS, no framing, `nosniff`. `npm audit`: 0 known vulnerabilities (Dec 2026).

## Brand (from "Norurey brand kit.pdf")
- Colours (CSS variables in `client/src/styles.css`): Blush Pink #FFD0E5, Hot Pink #EF0065, Deep Burgundy #860024, Tangerine Orange #F77622, Marigold Yellow #FFC702, Olive Gold #C8B740, Deep Olive Green #454411.
- Fonts: Adumu (English headings) and Glacial Indifference (text), self-hosted in `client/public/fonts` (SIL OFL); Ravi Prakash (Telugu) from Google Fonts.
- Logos: wide badge `logo.webp` / `logo-lg.webp` / `logo.png`; short "నో" logo for the tab and app icons (`favicon*`, `icon-*`, `apple-touch-icon.png`) and the Razorpay checkout; `og-norurey.png` (link preview) is the badge on marigold. Patterns: `patterns/muggu*.webp`, `patterns/flowers.webp`; flowers `lotus.webp`, `marigold.webp`; snacks in the moving bar and the "Cooked at home" section `ribbon-*.webp`.

## Customise
- Contact details, WhatsApp number: Admin → Settings
- Shipping rules: `FREE_SHIPPING_ABOVE`, `SHIPPING_FEE` in `server/.env`
- Products and photos: Admin → Products (the switch at the top shows or hides the descriptions on all product cards)
- Colours: CSS variables at the top of `client/src/styles.css`

## Deploy
```bash
npm run build        # builds client/dist
npm start            # Express serves the API + the built site on PORT
```
Any Node host works (Render, Railway, etc.). Set the env vars from `server/.env.example` and add your domain to `CORS_ORIGINS`.
