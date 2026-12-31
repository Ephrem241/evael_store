import { readSettings } from "@/lib/services/store-info"

// Server-side read of shop-wide settings (`store_settings`, public read).
//
// The free-delivery threshold is the one the database applies when it prices
// an order (place_order, 0014). The storefront advertises it ONLY when it is
// set, so the banner can never promise something checkout doesn't do. `null`
// means "no free-delivery offer".
export async function getFreeDeliveryThreshold(): Promise<number | null> {
  const value = (await readSettings()).get("free_delivery_threshold")
  return typeof value === "number" && value > 0 ? value : null
}
