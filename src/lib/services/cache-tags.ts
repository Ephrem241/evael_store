// Names and lifetimes for storefront data cached across requests (see
// catalog-queries.ts and docs/architecture.md). Pure constants, so both the
// server reads and the admin's "refresh the shop" action can import them.

// Categories, active products (with their images and sizes) and sale events.
export const CATALOG_TAG = "storefront-catalog"

// The longest a visitor can see catalog data older than the database, in
// seconds, when nothing told the cache to refresh (an admin's edit does, at
// once). Stock left after other customers' orders is the main thing this
// delays: place_order still checks the real stock, so a stale "in stock" can
// never sell what isn't there.
export const CATALOG_MAX_AGE_SECONDS = 60
