// Tells the server that something shoppers see has just changed (a product, a
// sale, stock taken by an order, ...), so it drops its shared copy and the next
// page reads the database: see lib/shop-cache.ts and app/api/shop-cache/route.ts.
//
// Admin writes wait for it, so the shop is already up to date when "Saved"
// shows. It never fails: the write itself has succeeded, and a copy that could
// not be dropped is replaced by itself within a minute or so.
export async function refreshShop(): Promise<void> {
  if (typeof window === "undefined") return
  try {
    await fetch("/api/shop-cache", { method: "POST", keepalive: true, signal: AbortSignal.timeout(5_000) })
  } catch {
    // See above.
  }
}

/**
 * Waits for a write, refreshes the shop and hands the write's result back. Also
 * after a failure: it may have failed half way (the product saved, not its photos).
 */
export async function thenRefreshShop<R>(write: Promise<R>): Promise<R> {
  const result = await write
  await refreshShop()
  return result
}
