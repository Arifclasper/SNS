# Terminal log — local setup and feature phases

Working directory: `F:\feshoe`
Recorded: 30 November 2026
Database used for all local work: **`SNS_Collection_local`** (Atlas, same cluster as
production). Production DB **`SNS_Collection`** was not modified.

Secrets are intentionally omitted: connection strings, API keys, passwords and the
JWT secret are never printed by the scripts, and are not reproduced here.

---

## 1. Commands added

| Command | What it does |
| --- | --- |
| `npm run db:backup` | EJSON dump of every collection + indexes + per-collection sha256 digests into `data/backup-<timestamp>/` |
| `npm run db:clone -- --from <dump> --to SNS_Collection_local --drop` | Restores a dump into a target DB, recreates indexes, verifies counts + digests |
| `npm run db:verify -- --db <name> [--against <dump>]` | Referential integrity, counters, unique indexes, settings and (since Phase 3a) variant checks |
| `npm run db:positions [-- --apply]` | One-time backfill of dense `products.position` for the Featured order |
| `npm run img:audit` | Scans every image URL in the DB over HTTP, writes CSV + manifest |
| `npm run img:import -- --from data/images-incoming [--apply] [--live SNS_Collection]` | Matches replacement photos by `expected_filename`, uploads to Cloudinary, rewrites URLs |
| `node scripts/migrate-variants.mjs [--apply] [--db <name>] [--product <slug>]` | Phase 3a: builds `product_variants` from colours + sizes, dry-run by default |
| `npm run dev` | Next dev server (port 3000, or the next free port) |
| `npm run build` | Production build + type/lint check |

Scripts in the repo: `scripts/backup-mongo.mjs`, `clone-mongo.mjs`, `db-verify.mjs`,
`backfill-product-positions.mjs`, `migrate-variants.mjs`, `image-audit.mjs`,
`image-import.mjs`, plus the pre-existing `_mongo.mjs`, `verify-*.mjs`,
`backfill-order-tokens.mjs`, `debug-checkout.mjs`.

> `scripts/verify-checkout.mjs` and `scripts/verify-order.mjs` place real orders and
> restore stock. They are safe only against the local clone — never production.

---

## 2. Snapshot → clone → verify (production to local copy)

```powershell
npm run db:backup
```

```
{
  "ok": true,
  "outDir": "F:\\feshoe\\data\\backup-20261130-011041",
  "sourceDb": "SNS_Collection",
  "createdAt": "2026-11-29T19:10:43.215Z",
  "counts": { "categories": 9, "counters": 10, "ledger_entries": 0,
              "manual_receipts": 10, "media": 3, "order_items": 9,
              "orders": 9, "product_colors": 33, "products": 12,
              "reviews": 1, "settings": 22, "stock_moves": 67, "Users": 0 },
  "totals": { "collections": 13, "documents": 185 }
}
```

```powershell
npm run db:clone -- --from data/backup-20261130-011041 --to SNS_Collection_local --drop
```

```
13/13 collections, 185/185 documents, every collection digestMatch: true,
21 non-builtin indexes created, 0 conflicts, ok: true
```

```powershell
npm run db:verify -- --db SNS_Collection_local --against data/backup-20261130-011041
```

```
clone matches backup: 13/13 countMatch, 13/13 digestMatch
ok: false (expected)
failures (all pre-existing in production data):
  order_items.product_id -> products has 3 orphan(s)
  stock_moves.product_id -> products has 3 orphan(s)
  manual_receipts.items[].product_id -> products has 1 orphan(s)
  manual_receipts.items[].color_id -> product_colors has 1 orphan(s)
warnings:
  hero productId ... used twice
  5 legacy order codes skipped by the counter check
```

Production remained byte-identical to the backup after cloning:

```powershell
node scripts/db-verify.mjs --db SNS_Collection --against data/backup-20261130-011041
```

```
prod ok: False            (same 4 pre-existing orphan failures)
digest mismatches: 0 / 13
docs: 185
```

`.env.local` then changed one line:

```
MONGODB_DB="SNS_Collection_local"
```

---

## 3. Image audit (expired Facebook CDN links)

```powershell
npm run img:audit -- --db SNS_Collection_local
```

```
Found 61 image rows (54 unique URLs)
CSV:      F:\feshoe\data\image-report-20261130-011238.csv
Manifest: F:\feshoe\data\image-manifest-20261130-011238.json
byStatus: { "ok": 9, "broken": 52, "error": 0 }
byHost:   fbcdn 50, res.cloudinary.com 7, others 4
filesNeededCount: 50
```

Dry run of the importer (no uploads, no writes):

```powershell
npm run img:import -- --from data/images-incoming --manifest data/image-manifest-20261130-011238.json --db SNS_Collection_local
```

```
Dry run against "SNS_Collection_local" — no uploads, no database writes.
groupsToFix: 44, plannedUploads: 0, skippedAlreadyOk: 11
Missing files: 50
```

When the originals exist, the apply commands are:

```powershell
npm run img:import -- --from data/images-incoming                                  # dry run
npm run img:import -- --from data/images-incoming --apply                          # fix local clone
npm run img:import -- --from data/images-incoming --apply --live SNS_Collection    # fix the public site
```

---

## 4. Phase 1 — hero autoplay, company name, logo, upload picker, dashboard deletes

Verification build:

```powershell
npm run build
```

```
✓ Compiled successfully
Linting and checking validity of types ...
✓ Generating static pages (6/6)
```

Headless checks (dev server, temporary JWT cookie minted with the local secret;
admin pages fetched with `curl.exe` because PowerShell drops a manual Cookie header):

```
home: carousel=True productLink=True
company name (temporary "SNS Test Co"): homepage=True title=True settingsInput=True
settings: companyCard=True beforeAdminProfile=True field=True
dashboard: logo=True tempRow=True deleteBtn=True
picker: uploadZone=True linkOption=True
store_name restored: 'SNS Collection'
```

Port 3000 was occupied by another `next dev`, so the test instance ran on 3001 and
was stopped afterwards. `data/backup-20261130-015953/` is the rollback point for
this phase.

---

## 5. Phase 2 — product arrange order and ledger edit

Position backfill (dry run, then apply):

```powershell
node scripts/backfill-product-positions.mjs
node scripts/backfill-product-positions.mjs --apply
```

```
apply: false → 12 products, 12 changes, modified: 0
apply: true  → 12 products, 12 changes, modified: 12
first: Golden Belt Shoe (position 0), Rose Gold V1 (1), high (2) ...
```

Headless checks:

```
storefront first 3: golden-belt-shoe, rose-gold-v1, high
arrange page: hasSave=True hasGB=True hiddenOrder=True hasArrows=True
admin products: arrangeLink=True
after position swap first 3: rose-gold-v1, golden-belt-shoe, high
after backfill first 3: golden-belt-shoe, rose-gold-v1, high
ledger edit: title=True amount=True save=True cancel=True
accounts row: editLink=True
temp ledger removed
```

`npm run build` was clean, with new routes `/admin/products/arrange` and
`/admin/accounts/[id]/edit`.

---

## 6. Phase 3a — size × colour stock (product_variants)

Snapshot before migrating the clone:

```powershell
npm run db:backup
```

```
outDir: data\backup-20261130-183326
counts: products 13, product_colors 34, stock_moves 68, media 6, ... (the owner
        had added a product and uploads since the previous snapshot)
totals: 13 collections, 191 documents
```

First dry run aborted because the product aggregate disagreed with the colour rows:

```
ok: false, difference: -10
mismatch: Sliver Pointed Flat  before 305 → after 295
Aborted: 1 product(s) would change total stock. No database changes were made.
```

Inspection:

```
product.stock 305 | sizes ["36".."41"] | colours 6 | sum 295
recent moves: 10 return (no colour) | 10 received | 30 received | 45 correction ...
```

The migration was changed to treat the **colour rows as the source of truth** when
colours exist, record the drift as a warning, and correct `Product.stock`.

Dry run after the fix:

```
ok: true, products: 13, plannedVariants: 199
totals: { before: 1807, after: 1807, difference: 0 }
stockWarnings: [{ slug: "sliver-pointed-flat", productStock: 305, colourTotal: 295 }]
```

Apply:

```powershell
node scripts/migrate-variants.mjs --apply
```

```
ok: true, migrated: 13, plannedVariants: 199
totals: before 1807 → after 1807
report: data\migration-variants-2026-11-30T12-34-51-451Z.json
```

Database check afterwards:

```
variants: 199
products: 13
indexes: _id_, product_id_1_size_1_color_id_1
```

The migration script now also creates the unique variant index itself, so production
gets it the moment the migration finishes.

Build (after fixing one TypeScript union in `ProductForm.tsx`):

```powershell
npm run build
```

```
✓ Compiled successfully
✓ Generating static pages (6/6)
/product/[slug]  5.28 kB
```

End-to-end order test against the dev-only endpoint (local DB only):

```
product: Red Wine Flat Shoe-RW-02
size:    35# | 233MM | 23.3C
before:        variant 454, colour 454, product 454
create:        ok true, code SNS-261130-0001
after create:  variant 452, colour 452, product 452
               move { delta: -2, reason: sold, size: 35# | 233MM | 23.3C }
cancel:        ok true
after cancel:  variant 454, colour 454, product 454
               moves: { +2, return, size recorded }, { -2, sold, size recorded }
stray test orders: 0   (test order, items and stock moves deleted)
```

Storefront/admin render checks:

```
product page: sizeShown=True stockText=True
admin edit:   matrix=True variantsInput=True
stock page:   sizeSelect=True
sums:         products 13, variants 199, mismatches []
```

`db:verify` afterwards:

```
ok: false (same 4 pre-existing orphan failures)
variant_coverage: warning only — 1 legacy order item with size "36" that no longer
                  matches the current size labels
```

Dev log from the test run (400s were the earlier malformed PowerShell JSON bodies,
200s are the successful create/cancel):

```
GET  /product/red-wine-flat-shoe-rw-02 200
GET  /admin/products/6aee26b0a7f825709f56d215 200
GET  /admin/stock 200
POST /api/test-order 400   (mangled body)
POST /api/test-order 400   (mangled body)
POST /api/test-order 200   (create)
POST /api/test-order 200   (cancel)
```

---

## 7b. Phase 3b — receipts with stock, delete order / receipt

Receipt form now submits `item_product_id`, `item_size`, `item_color_id`, `item_qty`
per row. Creating a receipt deducts the exact variant, writes a `receipt-sale` stock
move and creates one linked ledger income entry (`receipt_id`, category
`offline-sale`, amount = receipt total). Deleting it reverses both.

End-to-end check against the dev server (server actions submitted as real HTML forms
with a minted admin cookie; test records removed afterwards):

```
receipt create: 303 → /admin/receipts/6b0d754f361d43fe3b5655d5?saved=1
  receipt: true | item size 35# | 233MM | 23.3C | colour RW_1 | total 2640
  ledger:  true | amount 2640 | category offline-sale
  variant: 454 → 452
  move:    { delta: -2, reason: "receipt-sale", size: 35# | 233MM | 23.3C }

receipt delete: 303 → /admin/receipts?deleted=1
  receipt gone: true | ledger gone: true | variant: 454
  move: { delta: +2, reason: "receipt-return", size: 35# | 233MM | 23.3C }

order create: SNS-261130-0005, variant 454 → 452
order delete:  303 → /admin/orders?deleted=1
  order gone: true | items gone: true | moves gone: true | variant: 454
```

Fix applied during verification: the order-deletion return move no longer stores
`order_id` (the order is deleted in the same transaction, so a foreign key would
be an orphan); the note still records `Order deleted <code>`. The receipt "new"
page also gained the `?error=` banner so stock errors are visible.

Cleanup afterwards:

```
removed test moves: 2
counts: products 13, product_colors 34, product_variants 199,
        orders 9, order_items 9, manual_receipts 10,
        ledger_entries 0, stock_moves 71
db:verify: only the same 4 pre-existing orphan failures
           variant_coverage: 1 legacy warning
```

`npm run build` was clean; new routes/size used by `/admin/receipts/*`,
`/admin/orders/[id]` and the dashboard delete controls.

---

## 7c. Phase 3c — order/receipt editing + homepage copy

New: full order edit (customer, delivery, item rows), full receipt edit, row actions on
the order/receipt lists, and three editable homepage welcome lines.

```
homepage: form found; save 303 → /admin/homepage?saved=1
  render: kicker true, heading true (two lines), subtitle true
  keys deleted → defaults render again (all three true)

order create SNS-261130-0008 (qty 2) → edit to qty 3:
  303 → /admin/orders/<id>?updated=1
  customer changed | item qty 3 | subtotal 3840 | total 3920
  variant 454 → 451 | moves: +2 return, -3 sold (both "Order edited")
  delete → 303, order gone, variant back to 454

receipt create (qty 2, subtotal 2560) → edit to qty 1:
  303 → /admin/receipts/<id>?saved=1
  qty 1 | subtotal 1280 | total 1360 | ledger amount 1360
  variant 454 → 453 | moves: +2 receipt-return, -1 receipt-sale
  delete → 303, receipt + ledger gone, variant back to 454
```

Final counts after cleanup: orders 9, order_items 9, manual_receipts 10,
ledger_entries 0, product_variants 199, products 13, stock_moves 72, settings 22
(the three homepage keys were removed so the code defaults apply).
`db:verify`: only the same 4 pre-existing orphan failures.

`npm run build` clean; new routes:
`/admin/orders/[id]/edit`, `/admin/receipts/[id]/edit`.

---

## 7. Known caveats


- Four orphan references to deleted products exist in the original production data
  (3 order items, 3 stock moves, 1 receipt item product + 1 colour). They are
  inherited by the clone; `db:verify` reports them but they do not affect the app.
- 50 product/colour photos were pasted as Facebook CDN links and expired
  (18–26 Nov 2026). The DB keeps the URLs; the images must be re-uploaded. The new
  upload-first picker covers new work; `img:import` covers a batch repair.
- Legacy ledger entries and order items created before the size model carry
  `size: null`, so stock restore for those cannot target a size-specific variant.
  New records are exact.
- Editing a product form is last-write-wins vs. a concurrent stock adjustment; the
  order/stock/ledger paths themselves are guarded (`STOCK_CHANGED`).
- Production (`SNS_Collection`) has **not** been migrated or deployed. Phase 4 will:
  `db:backup` → `migrate-variants --db SNS_Collection` → `db:positions --apply` →
  deploy → `db:verify --against`.
