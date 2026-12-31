import { cache } from "react"

import { createPublicClient } from "@/lib/supabase/public"
import { cachedRead } from "@/lib/shop-cache"

// What the information pages (contact, delivery, returns, FAQ) need from the
// database, read on the server. Everything here is public by design: the
// `store_settings` and `delivery_fees` tables are readable by anyone (RLS), and
// the pages show only what has actually been set — nothing is invented.
//
// `store_settings` keys used here (JSON values; the admin edits the contact
// ones on /admin/settings):
//   contact_email, contact_phone, contact_whatsapp, contact_telegram,
//   contact_address, support_hours                                -> text
//   return_window_days                                            -> number

const fetchSettings = cachedRead("store-settings", async (): Promise<[string, unknown][]> => {
  const { data, error } = await createPublicClient().from("store_settings").select("key, value")
  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => [row.key as string, row.value as unknown])
})

// The whole (tiny, public) table at once: the layout and the page under it each
// need a few keys of it.
export const readSettings = cache(async (): Promise<Map<string, unknown>> => {
  try {
    return new Map(await fetchSettings())
  } catch (error) {
    // A page must still render if the lookup fails.
    console.error("Failed to load store settings:", error instanceof Error ? error.message : error) // i18n-ignore: developer-facing
    return new Map()
  }
})

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim().slice(0, 200) : null
}

export interface StoreContact {
  email: string | null
  phone: string | null
  whatsapp: string | null
  telegram: string | null
  address: string | null
  hours: string | null
}

export const STORE_CONTACT_KEYS = [
  "contact_email",
  "contact_phone",
  "contact_whatsapp",
  "contact_telegram",
  "contact_address",
  "support_hours",
] as const

// Each field is null until the shop has set it; the contact page shows only the
// ones that exist.
export const getStoreContact = cache(async (): Promise<StoreContact> => {
  const settings = await readSettings()
  return {
    email: text(settings.get("contact_email")),
    phone: text(settings.get("contact_phone")),
    whatsapp: text(settings.get("contact_whatsapp")),
    telegram: text(settings.get("contact_telegram")),
    address: text(settings.get("contact_address")),
    hours: text(settings.get("support_hours")),
  }
})

// How many days after delivery a return may be requested; null = the shop has
// not set a window, so no number is promised.
export const getReturnWindowDays = cache(async (): Promise<number | null> => {
  const value = (await readSettings()).get("return_window_days")
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 365 ? value : null
})

export interface DeliveryFeeRow {
  city: string
  fee: number
}

// The fee for each city, cheapest first; the "Other" row is the fee for every
// city not listed by name.
export const getDeliveryFees = cache(async (): Promise<DeliveryFeeRow[]> => {
  try {
    return await fetchDeliveryFees()
  } catch (error) {
    console.error("Failed to load delivery fees:", error instanceof Error ? error.message : error) // i18n-ignore: developer-facing
    return []
  }
})

const fetchDeliveryFees = cachedRead("delivery-fees", async (): Promise<DeliveryFeeRow[]> => {
  const { data, error } = await createPublicClient().from("delivery_fees").select("city, fee")
  if (error) throw new Error(error.message)
  return (data ?? [])
    .map((row) => ({ city: row.city as string, fee: Number(row.fee) }))
    .sort((a, b) => (a.city === "Other" ? 1 : b.city === "Other" ? -1 : a.fee - b.fee || a.city.localeCompare(b.city)))
})
