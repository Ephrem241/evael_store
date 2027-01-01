# Evael Store

A modern online marketplace for Ethiopia: browse and search a catalog, add to
cart, check out with cash on delivery, follow an order, and manage everything
from an admin area. English and Amharic throughout, prices in ETB.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 ·
shadcn/ui · Framer Motion · Supabase (Postgres, Auth, Storage, Row Level
Security) · Zod · React Hook Form · Zustand.

> This is a newer Next.js than most documentation describes. Read the guides in
> `node_modules/next/dist/docs/` before changing framework-level code (see
> [AGENTS.md](AGENTS.md)).

## Getting started

```bash
npm install
cp .env.example .env        # then fill in the three Supabase values
```

1. **Create the database.** Apply the files in `supabase/migrations/` in order
   (Supabase CLI, or paste them into the SQL editor).
   `supabase/combined-migration.sql` is the same set as a single file.
2. **Seed it** (uses the service-role key, run once, from the repo root):

   ```bash
   npm run seed:catalog   # 8 categories and 32 products
   npm run seed:admin     # the first admin account (prints its password once)
   npm run seed:images    # real photos for those products and categories
   npm run images:sizes   # small copies of those photos, for thumbnails
   ```

3. **Run it:** `npm run dev` → http://localhost:3000

The service-role key is server-only. It must never be prefixed with
`NEXT_PUBLIC_` and never reach the browser.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Develop, build, serve the build |
| `npm run lint` | ESLint (also enforces React purity rules) |
| `npm run check:i18n` | Fails if any UI text is hard-coded instead of coming from the dictionaries |
| `npm test` | Unit tests (Vitest) — no network, a few seconds |
| `npm run test:e2e` | Browser tests (Playwright) against a running build — see [Testing](#testing) |
| `npm run check:secrets` | Fails if a Supabase secret key is in the built site or committed to git — see [Going live](#going-live) |
| `npm run smoke -- <address>` | Read-only health check of a running site (safe on the live shop) |
| `npm run seed:catalog` | Categories and products (idempotent) |
| `npm run seed:admin` | The first admin user |
| `npm run seed:images` | Uploads `scripts/seed-images/` to Storage and points the rows at them (idempotent). `-- --cleanup-test-images` removes leftover `perf-test/` files |
| `npm run images:sizes` | Makes the 320 and 640 px copies of product and category photos that lack them (admin uploads get theirs automatically). Only adds files; safe to re-run |

Type-check with `npx tsc --noEmit`.

## Testing

**Unit tests** (`npm test`, Vitest, `src/**/*.test.ts`) cover the logic that has
no screen: prices and cart maths, the cart/favorites sync merge, phone numbers,
slugs, redirect safety, translations (every English key has an Amharic one, same
placeholders, real Ethiopic script), database-error translation, listing URLs,
SEO metadata and structured data, and the form schemas. They need no network.

**Browser tests** (`npm run test:e2e`, Playwright, `e2e/`) drive the real site
in Chrome:

| File | What it proves |
| --- | --- |
| `flow-1-guest` | Home → search → product → add to cart → cart (desktop and phone) |
| `flow-2-customer` | Register → browse → cart → checkout → order placed → order page; free delivery over the threshold; today's price is charged |
| `flow-3-returning` | Log in → account → orders → order details |
| `flow-4-admin` | Log in → create a product → edit it → open an order → change its status |
| `flow-5-language` | English → Amharic → English while browsing; `?lang=` links; Amharic page titles and alternate links; a bad language value falls back to English (desktop and phone) |
| `errors` | The ten error states: no internet, bad login, bad checkout, empty cart, out of stock, invalid product/category, unauthorized admin access, database failure, image failure — each with a useful screen |
| `cart-sync` | An item added just before a reload is not lost when the server missed the save (the cart re-sends it) |
| `admin-homepage` | The hero headline is a multi-line field, so the line break the storefront shows can be seen and kept |
| `assistant` | The shopping assistant, with Gemini's answer faked (no call is made): open it, ask, a streamed reply with a product link and card, the conversation kept across pages, Clear, the "too many questions" message, and the button clear of the bottom bar on a phone. Needs the server started with `GEMINI_API_KEY` set (any value), and is skipped otherwise |
| `security-headers` | Every response carries the security headers and the Content-Security-Policy; the design-system page is a 404 in production (run against a production build) |
| `quality-audit` | Every route at 1280, 768 and 390 px: status, one `<h1>`, title, SEO tags (or `noindex` on private pages), no console errors, failed requests, broken images or sideways scrolling, and zero accessibility violations (axe, WCAG 2.2 AA); plus an internal-link crawl and the sitemap |

To run them:

```bash
npm run build
npm run test:e2e              # or: npx playwright test flow-2 --project=desktop
```

Playwright starts `npm run start` itself when nothing is listening on port 3000
(so build first), and reuses a server that is already running.
`E2E_BASE_URL` points the suite at another server instead, and
`E2E_BROWSER_CHANNEL` picks the browser (default: the installed Google Chrome).
Results and traces land in `playwright-report/` and `test-results/`
(git-ignored).

**These tests use the real Supabase project in `.env`, and need the
service-role key there** — only to create and remove their own data, never in
the app. What that means in practice:

- Accounts are `e2e-*@example.com`, products have slugs starting `e2e-`. Nothing
  else is ever deleted — the setup and teardown refuse any other address.
- Before a run the catalog is snapshotted; after it, any price, stock or
  visibility the tests changed is put back and every test account, order, cart,
  address and favorite is removed. A crashed run is cleaned up by the next one.
- Don't run them against a production database with real orders in flight.

Not covered: a complete server-side database outage can't be simulated (the
public Supabase address is fixed into the build), so "database failure" is
tested from the browser side; and nothing here replaces a pass with a real
screen reader.

## What an admin controls

- **Products, categories, orders, customers** — Admin → the matching page.
  Products can be filtered and re-assigned to a category right in the catalog
  list, or deleted with confirmation from the list or product form. Orders can
  be filtered by status, opened in the dedicated **Delivered** list
  (`/admin/orders/delivered`), or deleted (deleting an open order returns its
  stock).
- **Dashboard** — Admin → Dashboard: revenue, orders and average order value
  for the last 7, 30 or 90 days (each compared with the same number of days
  before, cancelled orders left out), active products in stock, a daily sales
  chart (revenue or orders), the period's orders by status, the five newest
  orders, the four best sellers by units sold and the products at 5 units or
  fewer. Days are Addis Ababa days.
- **Customer service on Telegram** — Admin → Settings → Telegram
  (`contact_telegram`, `@EVAELSTORES` since `0030`). It drives the floating
  "Customer service" button on every shop page (above "Ask Evael"), the
  Telegram buttons on the Contact page and in the footer, and the Customer
  service link in the admin sidebar. Empty it and the button disappears.
- **New-order messages on Telegram** — every order placed sends a message from
  the shop's Telegram bot (order number, customer, phone, address, items,
  total and a link to the order in the admin) to the chat in
  `TELEGRAM_CHAT_ID`. See [Telegram order alerts](#7-telegram-order-alerts).
- **Homepage copy & banner images** — Admin → Homepage: the hero and the
  "Special Deals" promotion (the popup a few seconds into a visit), each in
  English and Amharic, plus the banner images, all stored in the `banners`
  bucket: up to 5 hero slideshow photos, up to 5 discount popup banners, up to
  3 wide banners at the top of the Flash Deals section (they link to `/deals`)
  and 1 Big Savings banner photo. Leave any of them empty to use the default
  photos (Flash Deals then shows only its products). The banners' words are
  editable too, in English and Amharic: the hero's eyebrow and handwritten
  note, the Flash Deals heading and line, and the Big Savings headline, line,
  button label and link (the "Up to N% OFF" figure is always the real one).
  Leave a text empty to use the built-in one. No migration is needed:
  they live in the existing `homepage_sections` rows. In
  the deals headline or subtext, write `{maxDiscount}` and the storefront
  replaces it with the biggest discount among products actually on sale ("Up to
  23% Off"). The promotion and the "Big Savings" banner disappear while nothing
  is on sale. In the hero headline, put the punchline on its own last line
  ("Modern Shopping.⏎Made for Ethiopia."): the storefront draws that line in
  gold.
- **Homepage sections** — "Trending Products" lists the products marked
  *featured*; "Flash Deals" and the Deals page every product whose
  compare-at price is above its price; "New Arrivals" the newest products.
  "Shop by Category" shows the categories that have products, with the photo
  set in Admin → Categories. Products marked *popular* (product form) fill the
  "Popular picks" of an empty search and the "Popular" sort. The hero
  cross-fades three store photographs from `public/images/home/`.
- **Sizes** — product form → Sizes. Add the sizes a product is sold in
  ("Clothing sizes" fills XS–XXL, "Shoe sizes" 36–45, "Add size" anything
  else), each with its own stock; the product's stock is then their total and
  is edited per size, not in the product list. Shoppers must pick a size on the
  product page before adding to the cart (cards say "Choose size"), a sold-out
  size is struck through, the cart can hold the same product in several sizes,
  and orders, the admin's order page and the emails show the size. The
  database checks and takes stock per size when the order is placed, and
  cancelling puts it back on that size. Leave Sizes empty for products without.
- **Holiday and special sales** — Admin → Sales. A sale takes a percentage
  (1–90) off every product in the shop or in one category, between a start and
  an end (Addis Ababa time). "Holiday" fills in the names for Genna, Timket,
  Fasika, Eid, Enkutatash, Meskel, Black Friday or a weekend special in both
  languages; the discount and dates are always the admin's. While a sale runs,
  the homepage and the Deals page show its banner with a live countdown to the
  real end, products carry its name and the lower price (struck-through old
  price), the product page counts down, and checkout charges the sale price —
  `place_order` works it out in the database, never the browser. Where two
  sales overlap, a product gets the bigger discount. A sale can be switched off
  at any time. Each sale can have an optional banner image (stored in the
  `banners` bucket, needs migration `0033`), shown beside its name on the
  banner.
- **Deals countdown** — Admin → Homepage → "Offer ends". While that moment is
  in the future the banner shows a live countdown; leave it empty for none. A
  countdown is never invented.
- **Free delivery** — Admin → Settings → Delivery & store policies
  (`free_delivery_threshold` in `store_settings`, ETB). Orders whose subtotal
  is strictly above it ship free; the database applies it when it prices the
  order. The announcement bar, cart hint and product page mention the offer
  only while it is set — leave it empty and save to switch the offer off
  everywhere.
- **Delivery fees** — Admin → Settings → Delivery fees by city (`delivery_fees`
  table, `Other` is the fallback). The checkout and Delivery page read these
  live.
- **Contact details and return window** — Admin → Settings (`contact_*`,
  `support_hours`, `return_window_days` in `store_settings`). Until they are
  set the Contact page says the details are coming and the Returns page states
  no time limit — nothing is invented.
- **Privacy policy and terms** — plain-language drafts that describe what the
  store actually does (cash on delivery, the data it keeps, the cookies it
  sets). Have the owner, ideally with a lawyer, review both — and the Amharic
  wording — before launch. Bump `LEGAL_LAST_UPDATED` in
  `src/components/info/info-page.tsx` whenever they change.

## How it is put together

- `src/app` — routes. `src/components` — UI by area (`home`, `product`,
  `catalog`, `cart`, `checkout`, `account`, `admin`, …).
  `src/lib/services` — every data access; components never query Supabase
  directly.
- **Design system** — the burgundy and gold palette (warm cream page, white
  surfaces, charcoal type, burgundy for actions, gold for accents on dark
  burgundy) lives as `--evael-*` tokens in `src/app/globals.css`, exposed as
  Tailwind colours (`brand`, `brand-strong`, `brand-ink`, `brand-soft`,
  `gold`, `gold-ink`, `subtle`, `sale`, …). Every colour in the app comes
  from that file; the only exceptions are `src/lib/brand-mark.ts` (the icons
  and share image, drawn where CSS variables don't exist) and
  `src/lib/email/templates.ts` (inline e-mail styles), which mirror the same
  values. White text sits on `brand-strong`, small burgundy text uses
  `brand-ink` and small gold text `gold-ink`, so everything keeps WCAG AA
  contrast (the comment there has the numbers). Headings use `font-display`
  (Playfair Display), body text Inter, the hero's flourish Caveat. All
  typefaces are self-hosted in `src/app/fonts`, so nothing needs the network
  to build. `/style-guide` (development only) shows the tokens, type scale and
  primitives; the design brief and mockups are in `docs/design/`.
- **Images** — the homepage photography is in `public/images/home/`; product
  and category photos are in Supabase Storage. Photo sources and licences:
  `scripts/seed-images/CREDITS.md`.
- **Languages** — `src/locales/en` is the source of truth and `src/locales/am`
  must provide every key (a missing translation is a compile error). The
  Amharic wording is a first draft: have a native speaker review it.
- **Security** — Row Level Security everywhere; the order, its prices, delivery
  fee and payment status are decided inside the database (`place_order`), never
  by the browser. `/admin` is authorized on the server.

## Going live

The site is built for Cloudflare + Supabase. Do these in order; each step says where.

### 1. Supabase project

1. **Database.** Apply `supabase/migrations/0001` … `0034` in order (or
   `supabase/combined-migration.sql`, which holds `0001` … `0017`, then the
   later files one by one). `0017` is the production hardening from the
   advisors' report (see [Security](#security)); `0024` and `0025` are the
   redesigned homepage's hero copy (each changes it only while the previous
   wording is still there).
2. **Seed** (from your computer, uses the service-role key): `npm run seed:catalog`,
   `npm run seed:admin` (prints the admin password once — **log in and change
   it**), `npm run seed:images`, `npm run images:sizes`.
3. **Shop details.** In `store_settings` set `contact_email`, `contact_phone`,
   `contact_address`, `support_hours`, `return_window_days`, and check
   `free_delivery_threshold` and the `delivery_fees` rows
   (see [What an admin controls](#what-an-admin-controls)). Until they are set the
   Contact and Returns pages say the details are coming — nothing is invented.
4. **Dashboard settings** (SQL cannot do these):
   - *Authentication → URL Configuration*: **Site URL** = the public address
     (`https://www.your-shop.com`). **Redirect URLs** (the allow-list): add
     `https://www.your-shop.com/**` and, for local work, `http://localhost:3000/**`.
     The app sends people through `/auth/callback` (Google sign-in and password
     reset); an address that is not on the list is refused. Add the
     Worker's `https://evael-store.<account>.workers.dev/**` too if you test
     sign-in there.
   - *Authentication → Providers → Google*: the OAuth client's redirect URI is
     `https://<project>.supabase.co/auth/v1/callback`.
   - *Authentication → Emails → SMTP Settings*: send through Resend, like
     the store's own emails. See [5. Email](#5-email-resend), step 5.
     Supabase's built-in mailer allows only a few e-mails an hour, so password
     resets stop working under real traffic without it.
   - *Authentication → Passwords*: turn on "Prevent use of leaked passwords"
     (a Pro-plan feature) and pick a minimum length.
   - *Database → Backups*: daily backups (or point-in-time recovery) before
     real orders arrive. The free plan has neither.

### 2. Hosting (Cloudflare Workers)

[OpenNext](https://opennext.js.org/cloudflare) turns the Next.js build into a
Cloudflare Worker. `wrangler.jsonc` describes the Worker and
`open-next.config.ts` its cache. Use the Workers Paid plan: the free plan's CPU
limit per request is too small for pages rendered on the server.

1. **Cache storage**, once:

   ```bash
   npx wrangler r2 bucket create evael-store-opennext-cache
   npx wrangler d1 create evael-store-tag-cache    # put the id it prints in wrangler.jsonc
   ```

2. **Deploys from GitHub.** Cloudflare dashboard → *Workers & Pages* → *Create* →
   import this repository, with the Worker name `evael-store`:
   - Build command: `npm run cf:build && npm run check:secrets`
   - Deploy command: `npx opennextjs-cloudflare deploy -- --keep-vars`
   - Build variables: the three `NEXT_PUBLIC_` values below, and `NODE_VERSION` = `24`
3. **Server settings.** Add the other variables below to the Worker (*Settings →
   Variables and Secrets*, type *Secret*, or `npx wrangler secret put NAME`).
4. **Domain.** Add the domain to Cloudflare and copy **every** existing DNS
   record first, the e-mail ones (MX, SPF, DKIM) included. Change the nameservers
   at the registrar, then attach the address under *Settings → Domains & Routes*.

`npm run cf:deploy` deploys from your computer instead, and `npm run cf:preview`
runs the Worker locally. On Windows both need a current
[Visual C++ Redistributable](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist).
Always deploy with these commands: OpenNext on its own copies all of `.env` into
the Worker, and `cf:build` takes the secrets out again
(`scripts/strip-worker-env.ts`).

| Variable | | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | required | Supabase → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | required | the **anon / publishable** key — never the service-role/secret key |
| `NEXT_PUBLIC_SITE_URL` | recommended | the public address, e.g. `https://www.your-shop.com`, no trailing slash (canonical links, sitemap, share previews). |
| `RESEND_API_KEY`, `EMAIL_FROM`, `SHOP_NOTIFY_EMAIL`, `EMAIL_DISPATCH_SECRET` | recommended | the store's emails — see [5. Email](#5-email-resend). Without them the shop works, but no email is sent |
| `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) | optional | the AI shopping assistant — see [6. AI shopping assistant](#6-ai-shopping-assistant-gemini). Without it there is no chat button |
| `SUPABASE_SERVICE_ROLE_KEY` | **do not set** | The site never uses it; only the seed scripts and the test suite do. The server prints a warning at start-up if it is present |

The server checks its configuration when it starts. In production it refuses to
start — with the reason in the deployment log — if the Supabase address or key
is missing, or if a secret key has been put where a public one belongs
(`src/lib/env-check.ts`). `placement` in `wrangler.jsonc` runs the Worker next to
this shop's Supabase project (AWS `eu-west-1`): every page asks the database for
something, so the two must be close. If your project is in another region,
change it there.

What every visitor sees (listings, categories, settings) is kept in a shared
copy on the server for up to `CATALOG_CACHE_SECONDS` (60 when unset) and
refreshed at once by every admin save and every order. A change made straight in
the Supabase dashboard therefore shows from
the second visit after that time.

### 3. Before every release

```bash
npm run lint && npx tsc --noEmit && npm run check:i18n && npm test
npm run build
npm run check:secrets     # no service-role or Gemini key in the build output or in git
npm run test:e2e          # against a TEST Supabase project — it creates accounts and orders
```

### 4. After deploying

```bash
npm run smoke -- https://www.your-shop.com
```

`smoke` is read-only, so it is safe on the live shop. It checks the public pages,
404s and sign-in redirects, the security headers, that robots.txt, the sitemap
and the canonical links use the real address (not localhost), and — with only
the public key — that a visitor cannot read orders, customers, addresses,
carts or hidden products. Then submit `/sitemap.xml` in Google Search Console.

### 5. Email (Resend)

The store sends four emails, through [Resend](https://resend.com). Supabase's
own account emails (password reset, sign-up) go through Resend too.

| Email | To | When |
| --- | --- | --- |
| Order confirmation | the customer, in their language | right after they order |
| Order update | the customer, in their language | the admin moves the order to Confirmed, Out for delivery, Delivered or Cancelled |
| New-order alert | you (`SHOP_NOTIFY_EMAIL`), in English | every new order; replying writes to the customer |
| Contact form | you, in English | a visitor sends the form on the Contact page; replying writes to them |

**How it works.**
- The database queues every email itself (migration `0019`). Right after an
  order, a status change or a contact message, the browser asks
  `/api/email/dispatch` to send what is queued, and the server sends it with
  Resend's API (`src/lib/email/resend.ts`).
- A failed send stays queued and is retried by the next dispatch, up to 5
  times. Each email carries an idempotency key, so a retry can't deliver it
  twice. Anything still unsent after 3 days is dropped, so switching email on
  later doesn't send old confirmations.
- Test addresses (`@example.com` and similar) are never mailed.
- The site still needs no service-role key: the server reads the queue with a
  secret of its own (`EMAIL_DISPATCH_SECRET`).

1. **Resend account.** Sign up at resend.com. The free plan has daily and
   monthly limits (see resend.com/pricing); a shop's order emails usually fit.
2. **Your domain.** *Domains* → **Add Domain** → your shop's domain (a
   subdomain like `mail.your-shop.com` works too). Add the DNS records Resend
   shows (SPF and DKIM; DMARC is recommended) at your domain registrar, then
   **Verify**. This is required: until a domain is verified, Resend only
   delivers to your own account's address, so customers would get nothing.
   It also keeps your emails out of spam.
3. **API key.** *API Keys* → **Create API Key** → permission **Sending
   access**, limited to that domain. Copy it (it starts with `re_` and is shown
   only once).
4. **The server's settings.** Add these to `.env` (local) and to the
   Cloudflare Worker (as secrets):

   | Variable | Value |
   | --- | --- |
   | `RESEND_API_KEY` | the key from step 3 (`re_…`) |
   | `EMAIL_FROM` | `Evael Store <orders@your-shop.com>`, any address on the verified domain |
   | `SHOP_NOTIFY_EMAIL` | where new-order alerts and contact messages go, e.g. your Gmail |
   | `EMAIL_DISPATCH_SECRET` | a long random value (below) |

   Generate the secret once:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Then give the database the same value: Supabase → *SQL Editor*, run

   ```sql
   select public.set_email_dispatch_secret('PASTE-THE-SAME-VALUE-HERE');
   ```

   To change it later, run the same line with a new value and update the
   variable. `select public.set_email_dispatch_secret(null);` switches sending
   off completely.
5. **Account emails (password reset, sign-up) through Resend.** Supabase sends
   these itself.
   - **One click (easiest):** in Resend → *Settings → Integrations* → **Connect
     to Supabase**. Sign in to Supabase if asked, pick this project, pick your
     verified domain, and let Resend create an API key for it. Then add a
     sender name (`Evael Store`) and click **Configure SMTP Integration**.
     Resend fills in Supabase's SMTP settings for you.
   - **By hand (same result):** Supabase → *Authentication → Emails → SMTP
     Settings* → **Enable custom SMTP**. Sender email `orders@your-shop.com`,
     sender name `Evael Store`, host `smtp.resend.com`, port `465`, username
     `resend`, password = a Resend API key.
   - Then, under *Authentication → Rate Limits*, raise "emails sent per hour"
     (Supabase keeps it very low until custom SMTP is on).
   - Under *Emails → Templates → Reset Password*, set the link to
     `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`
     so that a reset link also works when it is opened on another device.
   - Sign-up currently signs the customer in at once (*Sign In / Providers →
     Email → Confirm email* is off). If you turn it on, customers must click
     the mailed link and then sign in.
6. **Test.** Send the Contact form with your own address. Place a test order
   with a real email address, and move it to Out for delivery in the admin. Use
   "Forgot password" once. Every email, including Supabase's, shows up in
   Resend's *Emails* log with its delivery status. Check the spam folder the
   first time.
7. **Optional safety net.** Queued emails normally go out within seconds. If
   a send fails, it waits for the next order or message. To retry sooner,
   have any free uptime/cron service (cron-job.org, UptimeRobot…) send
   `POST https://www.your-shop.com/api/email/dispatch` every 5–10 minutes.
   Anyone may call it: it only sends what is already queued.

**What's in the queue** (SQL Editor): `select kind, state, attempts, last_error,
created_at from email_outbox order by created_at desc limit 20;` An invalid
key or an unverified sender domain shows up in `last_error`; those emails stay queued without
using up their tries (migration 0027) until the setup is fixed, and expire after 3 days. To resend
ones that failed for an unverified domain, run `supabase/requeue-unverified-domain-emails.sql`
once the domain is verified. Contact messages are also kept in
the `contact_messages` table, and admins read and answer them under **Admin → Messages**
(migration 0020): a reply is emailed to the customer, in the language they wrote in, with
`SHOP_NOTIFY_EMAIL` as Reply-To.

### 6. AI shopping assistant (Gemini)

With a Gemini key set, every shop page shows an **Ask Evael** button (bottom
right; off the checkout and the admin). It opens a chat where shoppers ask
things like "a gift under 2,000 ETB", "what's on sale?" or "how much is
delivery to Adama?". Google Gemini writes the answer, in English or Amharic.
Without a key there is no button, and the shop works as before.

**What it knows.** Before every answer the server reads the live catalog
(active products: names, prices, discounts, stock, ratings) and the same shop
settings the information pages show: payment methods, free-delivery threshold,
delivery fees, return window and contact details (`src/lib/ai/assistant-prompt.ts`).
It is told to use only those facts. When it doesn't know, it says so and points
to Contact. It links the products it recommends, and the server checks every
link against the catalog. A product it made up gets no card and no link.
Answers can still be wrong, and the panel says so.

**What it can't do.** It can't see carts, orders or accounts, and it can't
place or change orders.

**Privacy.** The conversation is kept in the shopper's tab (session storage)
and is gone when the tab closes. Questions are sent to Google to be answered and
are not stored by the shop. The privacy policy says this.

1. **Key.** Go to [Google AI Studio](https://aistudio.google.com) and choose
   **Get API key** → **Create API key**. Use a project with billing enabled
   (paid tier). On the free tier Google may use prompts to improve its products,
   and the limits are low.
2. **Spending cap.** Every question is one Gemini call. In the Google Cloud
   console for that project, set a budget alert, and a quota on the Generative
   Language API if you want a hard ceiling. The app also limits each visitor to
   10 questions a minute and 60 an hour (`src/lib/ai/rate-limit.ts`). That limit
   is kept in each server instance's memory, so on Cloudflare it is best effort, not
   a ceiling.
3. **The server's settings.** Add these to `.env` (local) and to the
   Cloudflare Worker (as secrets):

   | Variable | | Value |
   | --- | --- | --- |
   | `GEMINI_API_KEY` | required for the assistant | the key from step 1. Server-only: never `NEXT_PUBLIC_` (the server refuses to start if it is) |
   | `GEMINI_MODEL` | optional | the model; default `gemini-3.5-flash-lite`, which answered as well as `gemini-3.8-flash` in tests, usually in 3–7 s, and costs less. Set `gemini-3.8-flash` for the stronger (slower, dearer) model |

4. **Test.** Ask a few questions in both languages: a gift under a price, the
   delivery fee to a city, something the shop hasn't set (it should say it
   doesn't know). Check that the product links open the right pages.

### 7. Telegram order alerts

Every new order is queued in the `telegram_outbox` table by the database
(migration 0031) and sent by the same `/api/email/dispatch` ping as the emails,
so it goes out within seconds and works with or without email. Test orders
(the e2e suite's `@example.com` shoppers) are never sent.

1. In Telegram, open **@BotFather**, send `/newbot`, choose a name (Evael
   Store Orders) and a username ending in `bot`. It replies with the **token**.
2. Choose where the messages go:
   - *Just you:* open your new bot and press **Start**.
   - *Your staff:* create a group, add the bot to it and send any message in it.
3. Find the chat id: open `https://api.telegram.org/bot<TOKEN>/getUpdates` in a
   browser and copy `"chat":{"id": … }` (a group's id is negative, e.g.
   `-1001234567890`). A public channel can use `@channelname` instead, with
   the bot added as an admin.
4. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in `.env` and on Cloudflare
   (server-only: never `NEXT_PUBLIC_`). `EMAIL_DISPATCH_SECRET` must be set too,
   and the database must know it (`select public.set_email_dispatch_secret('…');`,
   as in [Email](#5-email-resend)).

**What's in the queue** (SQL Editor): `select state, attempts, last_error,
created_at from telegram_outbox order by created_at desc limit 20;` A wrong
token or a bot removed from the group shows up in `last_error`; a failed
message is retried with the next ping (up to 5 tries, for 3 days).

### Security

- **Database.** Row-level security is on for every table; customers can only
  read and change their own carts, addresses, favorites and orders. Orders are
  created only by the `place_order` function, which prices them on the server.
  Storage is public-read but admin-write, limited to JPEG/PNG/WebP up to 5 MB.
  `/admin` is checked on the server and again by the database.
- **Browser.** Every response carries `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` and a
  Content-Security-Policy: code and requests only to this site and this Supabase
  project, no framing, no plug-ins, and pictures from any https address (an
  administrator can paste an outside photo link into a product) (`next.config.ts`). Scripts and styles
  still allow `'unsafe-inline'`, because Next.js hydrates pages with inline
  scripts; a per-request nonce would remove that, but forces every page to be
  rendered on each request. The site has no user-written HTML, which is why it
  is not worth that today.
- **Secrets.** `npm run check:secrets` recognises Supabase keys by what they are
  (a JWT's `role` claim, the `sb_secret_` prefix, the literal value of your
  service-role key) and fails if one is in the built site or committed to git.
- **Accepted on purpose.** Supabase's advisors still list `is_admin()` and
  `subscribe_to_newsletter()` as callable by visitors. `is_admin()` runs inside
  the row-level-security rules with the visitor's own privileges and only
  answers about the caller; the newsletter sign-up is meant to be public. It has
  no rate limit, so if it is abused, add a Cloudflare rate-limiting rule.
- **Not included.** No error-monitoring service (server errors go to the
  Worker's logs; `instrumentation.ts` is where to attach Sentry or similar), and the CSP
  is not nonce-based (above).
