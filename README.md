# SNS Collection

Owner-managed catalogue and storefront for SNS Collection — a small shop selling
ballerina shoes, bags and sweet little extras for girls.

Built with Next.js 15 (App Router), React 19 and Tailwind CSS 4. Product data
lives in a MongoDB Atlas database accessed through Mongoose, and uploaded images
are stored in Cloudinary.

## Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

You need a MongoDB Atlas connection string and Cloudinary credentials before the
app can start serving data. Copy the environment template first if you do not
have `.env.local`:

```bash
cp .env.example .env.local
```

A fresh database is seeded with the demo catalogue on first request (see
[Seeding](#seeding)). Uploaded images go to Cloudinary; nothing is written to the
local filesystem.

Production build locally:

```bash
npm run build
npm start
```

## Environment variables

Create `.env.local` for local development, and set the same keys in your
deployment project settings.

| Variable | Required | Purpose |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Yes | Owner console password. |
| `JWT_SECRET` | Yes | Signs the admin JWT (HS256). Required, 32+ characters. |
| `SESSION_COOKIE_NAME` | No | Admin cookie name. Defaults to `sns_session`. |
| `SESSION_MAX_AGE_SECONDS` | No | Admin session lifetime. Defaults to 43200 (12 hours). |
| `APP_BASE_URL` | Scripts | Base URL used by `scripts/verify-*.mjs`. |
| `PORT` | No | Port for `next dev` / `next start`. Defaults to 3000. |
| `MONGODB_URI` | Yes* | Full MongoDB Atlas connection string. When set it takes precedence over the three credential variables below. |
| `MONGODB_USER` | Yes* | Atlas database username (used when `MONGODB_URI` is empty). |
| `MONGODB_PASSWORD` | Yes* | Atlas database password (used when `MONGODB_URI` is empty). URL-encoding is applied automatically. |
| `MONGODB_HOST` | Yes* | Atlas cluster host, for example `your-cluster.mongodb.net`. |
| `MONGODB_HOSTS` | No | Optional comma-separated `host:port` seed list. Use when a local resolver blocks SRV lookups; takes precedence over `MONGODB_HOST`. |

\* Set either `MONGODB_URI`, or all three of `MONGODB_USER`, `MONGODB_PASSWORD`, `MONGODB_HOST` (optionally with `MONGODB_HOSTS`).
| `MONGODB_DB` | Yes | Database name inside the cluster. Use `SNS_Collection`. |
| `CLOUDINARY_CLOUD_NAME` | Yes | Cloudinary cloud name. |
| `CLOUDINARY_API_KEY` | Yes | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | Yes | Cloudinary API secret. |
| `CLOUDINARY_URL` | Alternative | A single `cloudinary://<api_key>:<api_secret>@<cloud_name>` URL instead of the three keys above. |
| `CLOUDINARY_FOLDER` | No | Folder for uploaded images inside Cloudinary. Defaults to `sns-shoes`. Use `sns-shoes-local` locally. |
| `CLOUDINARY_ALLOW_DELETE` | No | Set to `true` to let admin edits/replacements delete the Cloudinary asset. Off by default so local work cannot break live images. |
| `ALLOW_LIVE_DB_IN_DEV` | No | Set to `true` to let `next dev` connect to `SNS_Collection`. Refused by default. |
| `NEXT_PUBLIC_DIRECT_IMAGE_MAX_BYTES` | No | Large-image limit for direct-to-Cloudinary phone uploads. Defaults to 10485760 (10 MB). |
| `NEXT_PUBLIC_AUDIO_ACCEPT` | No | Comma-separated audio types for the music picker. |
| `AUDIO_ALLOWED_MIME_TYPES` | No | Comma-separated audio types accepted by the upload signature route. |
| `NEXT_PUBLIC_MAX_AUDIO_UPLOAD_BYTES` | No | Music upload limit. Defaults to 20971520 (20 MB). |
| `SEED_DEMO_DATA` | No | Set to `false` to start with an empty database instead of the demo catalogue. |
| `STORE_TIME_ZONE` | No | IANA timezone for order-number days and displayed dates. Defaults to `Asia/Dhaka`. |
| `NEXT_PUBLIC_STORE_NAME` | No | Store name used in metadata, header, footer and receipts. |
| `NEXT_PUBLIC_STORE_SHORT_NAME` | No | Short brand mark (e.g. `SNS`). |
| `NEXT_PUBLIC_STORE_DESCRIPTION` | No | Store description used in metadata and the footer. |
| `NEXT_PUBLIC_STORE_LOGO` | No | Logo path or URL. Defaults to `/logo.jpeg`. |
| `NEXT_PUBLIC_STORE_LANG` | No | `<html lang>` value. Defaults to `en`. |
| `NEXT_PUBLIC_STORE_PHONE` | No | Fallback company phone when the `store_phone` setting is empty. |
| `NEXT_PUBLIC_STORE_PHONE_DISPLAY` | No | Fallback phone text for the footer. |
| `NEXT_PUBLIC_STORE_ADDRESS` | No | Fallback company address when the `store_address` setting is empty. |
| `NEXT_PUBLIC_SITE_URL` | No | Canonical public address used for absolute metadata URLs. Defaults to `https://snscollection.com.bd`. |
| `NEXT_PUBLIC_CURRENCY_SYMBOL` | No | Currency symbol. Defaults to `৳`. |
| `NEXT_PUBLIC_CURRENCY_CODE` | No | Currency code shown in settings. Defaults to `BDT`. |
| `NEXT_PUBLIC_STORE_NUMBER_LOCALE` | No | Number formatting locale. Defaults to `en-US`. |
| `NEXT_PUBLIC_STORE_DATE_LOCALE` | No | Date formatting locale. Defaults to `en-GB`. |
| `STORE_ISO_LOCALE` | No | Locale used for order-code day keys. Defaults to `en-CA`. |
| `NEXT_PUBLIC_DELIVERY_FEE_DHAKA` | No | Header delivery fee inside Dhaka. Defaults to `80`. |
| `NEXT_PUBLIC_DELIVERY_FEE_OUTSIDE` | No | Header delivery fee outside Dhaka. Defaults to `150`. |
| `DEFAULT_SHIPPING_FEE` | No | Fallback shipping fee when the setting is missing. Defaults to `80`. |
| `DEFAULT_FREE_SHIPPING_THRESHOLD` | No | Fallback free-delivery threshold. Defaults to `3000`. |
| `ORDER_CODE_PREFIX` | No | Prefix for order codes. Defaults to `SNS`. |
| `DEFAULT_LOW_STOCK_THRESHOLD` | No | Default low-stock threshold. Defaults to `5`. |
| `MAX_QTY_PER_LINE` | No | Maximum quantity per cart line. Defaults to `20`. |
| `COURIERS` | No | Comma-separated courier options in the admin order page. |
| `META_GRAPH_VERSION` | No | Graph API version used by the optional Meta Conversions API. Defaults to `v23.0`. |
| `NEXT_PUBLIC_MAX_UPLOAD_BYTES` | No | Maximum upload size in bytes. Defaults to 4194304 (4 MB). |
| `NEXT_PUBLIC_UPLOAD_ACCEPT` | No | Comma-separated MIME types for the file picker. |
| `UPLOAD_ALLOWED_MIME_TYPES` | No | Comma-separated MIME types accepted by the upload API. |
| `STOREFRONT_PAGE_SIZE` | No | Products per storefront page. Defaults to `12`. |
| `CATALOG_PAGE_SIZE` | No | Default catalogue page size. Defaults to `24`. |
| `ADMIN_PRODUCTS_PAGE_SIZE` | No | Products per admin page. Defaults to `20`. |
| `ADMIN_ORDERS_PAGE_SIZE` | No | Orders per admin page. Defaults to `20`. |
| `ADMIN_STOCK_PAGE_SIZE` | No | Stock rows per admin page. Defaults to `25`. |
| `HOMEPAGE_PRODUCT_PICKER_LIMIT` | No | Products loaded in the homepage picker. Defaults to `200`. |
| `RELATED_PRODUCTS_LIMIT` | No | Related products shown on a product page. Defaults to `4`. |
| `NEW_ARRIVALS_LIMIT` | No | New arrivals shown on the homepage. Defaults to `8`. |
| `MONGODB_MAX_POOL_SIZE` | No | Mongo connection pool size. Defaults to `10`. |
| `MONGODB_SERVER_SELECTION_TIMEOUT_MS` | No | Mongo server-selection timeout. Defaults to `10000`. |

## Data storage

The app uses the MongoDB Atlas database named by `MONGODB_DB` (`SNS_Collection`).
These collections are created automatically as needed:

- `categories`
- `products`
- `product_colors`
- `product_variants`
- `stock_moves`
- `orders`
- `order_items`
- `counters`
- `settings`
- `media`
- `reviews`
- `messages` (storefront contact messages; admin can delete them)
- `tracking_attempts` (hashed tracking rate-limit rows, auto-expire)

Uploaded product, colour and hero images are stored in Cloudinary. MongoDB keeps
their URLs and Cloudinary `public_id` values (the `media` collection is the
upload record; products and colours store their image URL directly). There is no
local data folder or database file.

## Working against a copy of live data

`npm run dev` connects to whatever `MONGODB_DB` names, so out of the box it shares
the production database with https://snscollection.com.bd. Reads are harmless,
but every admin action — saving a product, adjusting stock, deleting a review —
writes to live data. Work against a copy instead. (`data/` below is used only by
these maintenance scripts; the app itself still has no local data folder.)

```bash
npm run db:backup
npm run db:clone -- --from data/backup-<timestamp> --to SNS_Collection_local --drop
```

`db:backup` writes `data/backup-<timestamp>/` as EJSON, together with the indexes
and a metadata file with digests. `db:clone` recreates the collections, documents
and indexes in the target database; `--drop` replaces the target so the copy is a
clean snapshot rather than a merge.

Point the app at the copy by setting this in `.env.local`, then restart the dev
server:

```bash
MONGODB_DB="SNS_Collection_local"
```

As a safety net, `lib/mongoose.ts` refuses to connect to `SNS_Collection` from
`next dev` unless `ALLOW_LIVE_DB_IN_DEV=true` is also set. Do not set that flag
unless you genuinely intend to edit live data. For the same reason, use a
separate Cloudinary folder locally:

```bash
CLOUDINARY_FOLDER="sns-shoes-local"
```

```bash
npm run db:verify   # referential integrity, counters and indexes
npm run dev
```

Nothing else changes: the Vercel project keeps its own environment variables and
still points at `SNS_Collection`, so the public store is untouched. To refresh the
copy later, run `db:backup` and `db:clone --drop` again, then restart `npm run dev`.

`data/` is gitignored, so backups and image folders never reach the repository.
Backups contain customer names, phones and addresses, so keep them out of shared
or public storage.

### What is not copied

- **Admin credentials.** The password and JWT signing key live in
  `ADMIN_PASSWORD` and `JWT_SECRET`, not in MongoDB. A copied database still logs
  in with the values from your local `.env.local`.
- **Cloudinary images.** Mongo stores only URLs and `public_id` values. The
  binaries stay in the Cloudinary account (`ww8hc6uk`, folder `sns-shoes`), and
  the copy points at the same assets.
- **`counters`, if you copy by hand.** The collection holds
  `order-day:<YYYY-MM-DD>` and `receipt-day:<YYYY-MM-DD>` documents with
  `last_value`; without them order and receipt codes restart at `0001` and
  collide with the unique indexes. `db:backup` and `db:clone` copy every
  collection, so this only matters for manual exports.

### Destructive verification scripts

`scripts/verify-checkout.mjs` and `scripts/verify-order.mjs` place real orders,
decrement stock and then restore it and delete their test records. They are meant
for a local database only; pointed at production they would corrupt live orders
and stock levels. `scripts/verify-admin.mjs` also writes categories and products.
Run all three against the local copy, never against `SNS_Collection`.

## Repairing broken product images

Most product and colour photos were uploaded to Facebook's CDN, and those links
expired (HTTP 403) during November 2026. The storefront uses plain `<img>` tags
with no error fallback, so an expired URL renders as a broken image.

Start with an audit:

```bash
npm run img:audit
```

This writes `data/image-report-<timestamp>.csv` and a manifest of every image
reference. Open the CSV and read the `expected_filename` column — each row names
the file that should replace the dead URL. Drop the original photos into
`data/images-incoming/` with exactly those names (the naming rules are in
[`data/images-incoming/README.md`](data/images-incoming/README.md)), then dry-run
the import:

```bash
npm run img:import -- --from data/images-incoming
```

The dry run reports which rows would be fixed and changes nothing. When the
mapping looks right, upload the files and rewrite the URLs:

```bash
npm run img:import -- --from data/images-incoming --apply
```

`--apply` uploads each file to Cloudinary and updates the local database
(products, colours, categories, reviews, settings and media records). The public
store keeps the old URLs until production is updated too:

```bash
npm run img:import -- --from data/images-incoming --apply --live SNS_Collection
```

Only run that when the owner wants the broken images fixed on
https://snscollection.com.bd.

> **Warning:** Cloudinary deletion is not reference-counted, and local and
> production share the same Cloudinary account. Cloudinary deletion is now
> **off by default**: assets are only destroyed when
> `CLOUDINARY_ALLOW_DELETE=true` is set. The database record is still updated or
> removed, but the underlying asset is kept, so a local edit can never break the
> live storefront. Only enable deletion in a dedicated environment.

## Seeding

A fresh database is seeded with the demo catalogue and default settings on the
first request, unless `SEED_DEMO_DATA=false` is set. Seeding is claimed
atomically, so concurrent cold starts cannot create the catalogue twice.

With `SEED_DEMO_DATA=false` the app starts empty: create your first category and
product from the owner console. To start over, point the app at an empty
database (or drop the collections) and request the site again.

## Owner console

- Storefront: `http://localhost:3000`
- Admin: `http://localhost:3000/admin`

Set `ADMIN_PASSWORD` to your own value in `.env.local`. Production requires at
least 6 characters and refuses a few known placeholders; use a long unique value
for a public store. Set a 32+ character `JWT_SECRET`; there is no fallback secret.

The admin session is a 12-hour JWT signed with `JWT_SECRET` and stored in the
HttpOnly `sns_session` cookie. `middleware.ts` verifies it before `/admin/*`
pages and `/api/admin/*` routes run; the admin layout and server actions verify
it again as defence in depth. Logging out clears the cookie. Because JWTs are
stateless, rotating `JWT_SECRET` invalidates every existing session.

### Change password

**Admin → Change password** (sidebar, above Sign out) asks for the secret code
(`ADMIN_RESET_CODE`, default `1971`), then for a new password. The new password
is stored as a salted scrypt hash in the `settings` collection
(`admin_password_hash`), and the admin is signed out and asked to log in again.

The login screen now has a **Forgot password?** link that asks for the same
`ADMIN_RESET_CODE` and lets the owner set a new password without signing in.
The reset code is shared with the logged-in Change password page.

After a password change, the database hash takes priority over
`ADMIN_PASSWORD`; the environment value only works while no hash exists. If the
new password is lost, clear the `admin_password_hash` setting from MongoDB and
the environment password becomes usable again. Changing the password does not
invalidate admin sessions on other devices; they last until the JWT expires
(up to 12 hours).

Admin detail pages use MongoDB ObjectId strings in the URL, for example
`/admin/products/<objectid>` and `/admin/orders/<objectid>`. The cart is stored
in the browser under the localStorage key `sns_cart_v2`; cart lines reference
products by ObjectId string.

## Meta ads and the Pixel

**Admin → Meta ads** connects the storefront to Meta Business Suite. Ads themselves
are created and paid for in Meta Business Suite / Ads Manager; this page only makes
the website report the events Meta needs.

1. On a computer, open [Meta Events Manager](https://business.facebook.com/events_manager2)
   and create/select a Pixel for the store.
2. Copy the 15–16 digit **Pixel ID** into Admin → Meta ads and save it.
3. Switch Pixel tracking on.
4. Open Events Manager → **Test Events** and load the storefront. `PageView`,
   `ViewContent`, `AddToCart`, `InitiateCheckout` and `Purchase` are reported.
5. Paste the **domain verification** code from Meta Business Settings; the site adds
   the `facebook-domain-verification` meta tag automatically.
6. In Ads Manager, choose this Pixel and the **Purchase** event for the campaign.

The Pixel is loaded on the customer site only, never in the owner console. A
**Conversions API access token** is optional: with a token, purchases are also sent
from the server using hashed customer data, so blocked or closed tabs do not hide
them. The token is stored server-side and masked in the admin form. The built-in
**campaign link builder** generates UTM-tagged destination URLs for ads.

The editable privacy page at `/privacy` (Admin → Settings → Privacy page) mentions
the Pixel and ad measurement and is linked in the storefront footer. Meta often
requires a privacy-policy URL during ad review.

## Deploy to Vercel

Production: **https://snscollection.com.bd** (Vercel project `sns.collection`).
The old `https://snscollection.vercel.app` address 301-redirects to the custom
domain (see `next.config.ts`).

1. **Create the database.** In MongoDB Atlas, create a cluster and a database
   user, then copy the `mongodb+srv://...` connection string. The application
   creates its collections and indexes on demand.

2. **Create a Cloudinary account.** Copy the cloud name, API key and API secret
   (or the single `CLOUDINARY_URL`). Uploads will not work without them.

3. **Push the project to Git.** This folder is not a Git repository yet.

   ```bash
   git init
   git add .
   git commit -m "Prepare SNS Collection for deployment"
   git branch -M main
   git remote add origin <your-repo-url>
   git push -u origin main
   ```

4. **Import the repository on Vercel.** Framework preset: Next.js. Build command
   `npm run build`, output is detected automatically. Set the project's Node.js
   version to **22.x**. `vercel.json` contains only `"framework": "nextjs"`; do
   not add a catch-all rewrite to `index.html` — Next.js is server-rendered and
   has no `index.html`.

5. **Add environment variables** in Vercel → Project → Settings → Environment
   Variables:

   - `ADMIN_PASSWORD` — 16+ characters, unique
   - `JWT_SECRET` — 32+ characters, unique
   - `MONGODB_URI` — the Atlas SRV URI
   - `MONGODB_DB` (`SNS_Collection`)
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
     (or `CLOUDINARY_URL`)
   - `SEED_DEMO_DATA=false`
   - `STORE_TIME_ZONE` (`Asia/Dhaka`)
   - the `NEXT_PUBLIC_*` store, currency and delivery values

   `NEXT_PUBLIC_*` values are baked in at build time: set them before the build,
   and redeploy after changing them. Do not set `MONGODB_HOSTS`, `PORT` or
   `APP_BASE_URL` in Vercel. Do not commit real secrets.

   With the Vercel CLI, deploy a preview first with `vercel`, then production
   with `vercel --prod`. `.vercelignore` keeps `.env.local` out of CLI uploads.

6. **Allow Vercel to reach Atlas.** In Atlas → Network Access, add the Vercel
   egress ranges or allow `0.0.0.0/0` (typical for Vercel's dynamic IPs).

7. **Deploy.** No persistent filesystem is required: product data lives in
   Atlas and images live in Cloudinary, so serverless instances can be created
   and discarded freely. If `SEED_DEMO_DATA` is not `false`, an empty database
   receives the demo catalogue and default settings; edit or delete those from
   the owner console.

8. **Smoke-test the deployment.** Visit `/`, `/products`, log in at `/admin`, and
   place a test order through `/checkout`.

### Notes

- Vercel's Hobby plan is intended for non-commercial projects. A real shop should
  use a Pro plan.
- Atlas free tiers are enough to start. Back up the cluster before large changes.
- Keep Atlas Network Access restricted once your deployment addresses are known.
- Cloudinary stores the originals; deleting a product or image in the console
  does not necessarily delete the Cloudinary asset.

## What is included

**Storefront**
- Home, all products, category and subcategory listings, product detail
- Optional product sizes and colours, selected before adding to the cart and
  carried through the order into both receipts
- Cart (localStorage, key `sns_cart_v2`), delivery-details checkout, order
  confirmation
- Automatic PDF receipt download on the confirmation page, with a manual fallback
- Cash-on-delivery flow: orders are placed now and confirmed by phone
- bKash booking-money note in the cart, checkout, confirmation page and receipt,
  using the number saved in Settings
- Facebook, Instagram and WhatsApp links in the header, footer and mobile menu
- **Track order** in the header — plain pin icon on phones, pink button on
  desktop, hideable from Admin → Homepage — plus tracking by order number
- Contact form with an admin message inbox (mark read, reply via WhatsApp, delete)
- Owner-editable landing page text, buttons, info rows, promise cards, section
  headings and top announcement bar
- Optional spoken welcome or uploaded background music
- Responsive 2-up mobile grid, 4-up desktop grid, stock status on every product

**Owner console**
- Dashboard with product, stock and order counters
- Categories: two levels, ordering, show/hide, guarded delete; subcategories can
  be added from a category row or directly inside the product form
- Products: search, filters, sorting, pagination, create/edit/delete, image
  upload to Cloudinary
- Stock: inline adjustments with reason and note, plus an adjustment log
- Orders: status pipeline (new → confirmed → shipped → delivered), cancellation
  returns items to stock and records the reversal
- Orders: courier and third-party tracking ID, saved to the order and printed on
  the receipt; print and download buttons for the PDF invoice
- Accounts: day, month, year, custom range and all-time totals for delivered
  orders, delivery collected, other sales and expenses, with a ledger of manual
  income and costs; an "other sale" can be linked to a product, which reduces
  stock (and restores it when the entry is deleted)
- Settings: delivery fee, free-delivery threshold, company phone and address,
  booking money amount, bKash and WhatsApp numbers, Facebook and Instagram links
- Homepage: full landing-page copy, hero boxes, logo, watermark, announcement
  bar, info rows, promise cards, section headings and audio/music
- Messages: unread count, filter/search, mark read, one-tap WhatsApp reply and
  delete
- Change password: secret-code confirmation, salted scrypt hash in MongoDB,
  sign-out and re-login with the new password

Changing stock anywhere writes a `stock_moves` document, so the on-hand number
and the history always agree. Cancelling an order reverses its stock
automatically.

## Order numbers and receipts

New orders receive a daily sequential code in the form
`SNS-YYMMDD-0001`. The first order on 5 November 2026 is `SNS-261105-0001`, the
second `SNS-261105-0002`. The counter lives in the `counters` collection, resets
at midnight in `STORE_TIME_ZONE`, and is allocated atomically alongside the
order so failed checkouts never burn a number.

Every order also receives an unguessable `public_token`. Customer-facing links
use that token, never the sequential code, so order details cannot be enumerated:

- `/order/<public_token>` shows the confirmation page.
- `/api/orders/<public_token>/receipt` downloads the customer copy.
- `/api/admin/orders/<id>/receipt` is the owner-only receipt endpoint.
- `?inline=1` opens the PDF in the browser, ready to print.
- The PDF embeds `assets/fonts/HindSiliguri-*.ttf` (SIL Open Font License) so the
  `৳` symbol renders correctly. Without those files it falls back to `Tk`.
- The tracking ID is only shown once the owner saves one on the order page.

Run `node scripts/backfill-order-tokens.mjs` once if the database contains
orders created before this change; new orders get a token automatically.

## Homepage content

**Admin → Homepage** controls the whole customer landing page, not just the
pictures:

- Welcome text: kicker, big heading and sentence.
- Both hero buttons: text, link and an on/off switch. The “See new arrivals”
  button is off by default; enable it in Admin → Homepage if wanted.
- The header Track order button: on/off. It shows a plain pin icon on phones
  and the pink button on desktop; the mobile-menu and footer links stay.
- The three info rows (Delivery / Payment / Exchange): label, value and on/off.
- The three promise cards: title, body and on/off.
- Section headings and links: the categories heading (hidden by default),
  "New arrivals" and the reviews block.
- The site-wide top announcement bar: master on/off plus free-typed items.
  `{currency}`, `{dhaka_fee}` and `{outside_fee}` tokens stay in sync with
  Settings → Delivery; a "Fill from current delivery fees" button writes plain
  values when the owner prefers full manual control.
- Logo, background watermark, the three hero boxes and the slider.
- Audio: off, spoken welcome (browser voice) or an uploaded music track with
  volume and loop.

New values are stored as additional `settings` keys (`homepage_*`). A missing
key falls back to the built-in copy, so older databases keep working and no
existing value is overwritten by deploying the code.

The three hero boxes remain owner-controlled: a large offer, an upcoming
product (catalogue product or custom teaser) and an ordered product/slide
carousel. Any empty slot falls back to the newest products, so the hero never
renders blank.

## Phone photo and music uploads

Phone photos up to **10 MB** are uploaded directly from the browser to
Cloudinary using a short-lived signature, so Vercel's request-size limit no
longer rejects them. HEIC/HEIF photos from iPhones are accepted and delivered
as modern browser formats. Large photos are downscaled in the browser when the
device supports it, with a safer fallback for Safari and in-app browsers.

Music tracks (MP3, M4A, OGG, WAV, WebM) up to **20 MB** use the same direct
upload. The admin preview and storefront player are in Homepage settings.
Browsers do not allow sound before the first tap/click; the track starts after
the visitor interacts and can be muted with the corner button.

## Customer messages

**Contact** in the storefront header/footer opens a message form (name, phone,
message and optional order number). Messages are stored in the `messages`
collection and appear in **Admin → Messages**, where the owner can:

- see the unread count and filter/search messages,
- switch the contact form **On / Paused** (the page still shows WhatsApp and phone),
- mark them read,
- reply with a one-tap WhatsApp link,
- delete the stored message.

Deleting removes only the website copy; it never deletes anything from the
customer's or shop's WhatsApp app. There is no SMS gateway or WhatsApp API
dependency.

## Order tracking

Customers track an order with the **order number only** — no phone number.
Because order codes are sequential, the public result is deliberately limited:
status timeline, courier, courier tracking number and dates. It never shows the
customer's name, phone, address, items, total or private order token. A per-IP
rate limit slows down guess attempts. The private `/order/<token>` link from the
confirmation page still shows full details.

## Design tokens

All colours, fonts, radii and spacing tokens live in the `@theme` block at the top
of `app/globals.css`. Change those values to re-skin the whole application.

## Verification scripts

These drive the running app over HTTP and inspect the MongoDB database. Start the
dev server first, make sure `MONGODB_URI` and `MONGODB_DB` are set, then run any
of them from the project root:

```bash
node scripts/verify-admin.mjs      # categories, products, stock, delete guards
node scripts/verify-checkout.mjs   # checkout -> order -> stock decrement
node scripts/verify-order.mjs      # order create/cancel via the test endpoint
```

The scripts use the MongoDB driver and are intended for local development only;
they should not be run against a production database. `/api/test-order` is
disabled when `NODE_ENV=production`; it exists only for these checks.
