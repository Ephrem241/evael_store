import { unstable_cache } from "next/cache"

// The server's shared copy of what every visitor sees: product listings,
// categories, sale events, the homepage's copy and the shop's settings. Without
// it every page asks the database for all of them on every visit.
//
// How it stays right:
//  * Every write the shop makes (an admin's save, an order taking stock, ...)
//    drops the copy at once, through /api/shop-cache (services/shop-refresh.ts),
//    so the next page reads the database.
//  * A change made straight in the database is picked up by the first visit
//    after SECONDS; that visit itself still gets the old copy while the new one
//    is fetched.
//  * What money depends on never comes from here: the product page's price and
//    stock, the cart, the checkout and place_order all read the database.
//
// CATALOG_CACHE_SECONDS=0 turns it off (the e2e tests, which write to the
// database directly, do that).
export const SHOP_CACHE_TAG = "shop"

const configured = Number(process.env.CATALOG_CACHE_SECONDS || "60")
const SECONDS = Number.isFinite(configured) && configured >= 0 ? configured : 60

/**
 * `read`, remembered per `name` and arguments. It must not use cookies or
 * headers, and must throw when it fails: a returned fallback would be kept.
 */
export function cachedRead<Args extends unknown[], T>(name: string, read: (...args: Args) => Promise<T>): (...args: Args) => Promise<T> {
  return SECONDS === 0 ? read : unstable_cache(read, [name], { tags: [SHOP_CACHE_TAG], revalidate: SECONDS })
}
