import { refreshStorefrontCatalog } from "@/lib/services/storefront-cache"

// Asks the server to clear the shop's shared catalog cache after an admin's
// write (storefront-cache.ts). Awaited, so the admin's next look at the shop
// is fresh, but it can never fail the write that caused it: the change is
// already saved, and the cache catches up on its own within
// CATALOG_MAX_AGE_SECONDS.
export async function refreshStorefront(): Promise<void> {
  try {
    await refreshStorefrontCatalog()
  } catch {
    // Offline or the action failed; the timed expiry covers it.
  }
}
