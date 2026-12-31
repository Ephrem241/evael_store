import { createClient } from "@/lib/supabase/client"
import { thenRefreshShop } from "@/lib/services/shop-refresh"
import { translate } from "@/lib/i18n/translate"
import { DELIVERY_CITIES } from "@/lib/services/cities"

// Browser-side read/write of the shop's contact details, policies and delivery
// fees (`store_settings` and `delivery_fees`) for /admin/settings. Writes are
// refused by the database itself unless the caller is an admin (RLS: is_admin()).

export interface StoreContactSettings {
  phone: string
  whatsapp: string
  telegram: string
  email: string
  address: string
  hours: string
}

// Form field -> store_settings key (read by getStoreContact on the storefront).
const KEYS: Record<keyof StoreContactSettings, string> = {
  phone: "contact_phone",
  whatsapp: "contact_whatsapp",
  telegram: "contact_telegram",
  email: "contact_email",
  address: "contact_address",
  hours: "support_hours",
}

const FIELDS = Object.keys(KEYS) as (keyof StoreContactSettings)[]

export async function fetchStoreContactSettings(): Promise<StoreContactSettings> {
  const { data, error } = await createClient().from("store_settings").select("key, value").in("key", Object.values(KEYS))
  if (error) throw new Error(`Failed to load store settings: ${error.message}`) // i18n-ignore: developer-facing
  const values = new Map((data ?? []).map((row) => [row.key as string, row.value as unknown]))
  return Object.fromEntries(
    FIELDS.map((field) => {
      const value = values.get(KEYS[field])
      return [field, typeof value === "string" ? value : ""]
    })
  ) as unknown as StoreContactSettings
}

// A filled-in field is saved; an emptied one is removed, so the storefront
// stops showing it.
export function updateStoreContactSettings(
  settings: StoreContactSettings
): Promise<{ success: true } | { success: false; error: string }> {
  return thenRefreshShop(writeUpdateStoreContactSettings(settings))
}

async function writeUpdateStoreContactSettings(
  settings: StoreContactSettings
): Promise<{ success: true } | { success: false; error: string }> {
  const supabase = createClient()
  const filled = FIELDS.filter((field) => settings[field].trim() !== "")
  const emptied = FIELDS.filter((field) => settings[field].trim() === "")

  if (filled.length > 0) {
    // .select() so a write RLS silently refused (0 rows) is detected rather
    // than reported as success.
    const { data, error } = await supabase
      .from("store_settings")
      .upsert(
        filled.map((field) => ({ key: KEYS[field], value: settings[field].trim(), updated_at: new Date().toISOString() })),
        { onConflict: "key" }
      )
      .select("key")
    if (error) return { success: false, error: translate("common.somethingWentWrong") }
    if (!data || data.length !== filled.length) return { success: false, error: translate("admin.settings.noPermission") }
  }

  if (emptied.length > 0) {
    const { error } = await supabase
      .from("store_settings")
      .delete()
      .in(
        "key",
        emptied.map((field) => KEYS[field])
      )
    if (error) return { success: false, error: translate("common.somethingWentWrong") }
  }

  return { success: true }
}

export interface DeliveryFeeEntry {
  city: string
  fee: string
}

export interface StoreOperationsSettings {
  freeDeliveryThreshold: string
  returnWindowDays: string
  deliveryFees: DeliveryFeeEntry[]
}

export async function fetchStoreOperationsSettings(): Promise<StoreOperationsSettings> {
  const supabase = createClient()
  const [settingsResult, feesResult] = await Promise.all([
    supabase.from("store_settings").select("key, value").in("key", ["free_delivery_threshold", "return_window_days"]),
    supabase.from("delivery_fees").select("city, fee"),
  ])

  if (settingsResult.error) {
    throw new Error(`Failed to load store settings: ${settingsResult.error.message}`) // i18n-ignore: developer-facing
  }
  if (feesResult.error) {
    throw new Error(`Failed to load delivery fees: ${feesResult.error.message}`) // i18n-ignore: developer-facing
  }

  const settingsMap = new Map((settingsResult.data ?? []).map((row) => [row.key as string, row.value as unknown]))
  const threshold = settingsMap.get("free_delivery_threshold")
  const returnDays = settingsMap.get("return_window_days")

  const feeMap = new Map((feesResult.data ?? []).map((row) => [row.city as string, Number(row.fee)]))
  const cities = [...new Set([...DELIVERY_CITIES, ...feeMap.keys()])].sort((a, b) => {
    if (a === "Other") return 1
    if (b === "Other") return -1
    const indexA = DELIVERY_CITIES.indexOf(a)
    const indexB = DELIVERY_CITIES.indexOf(b)
    if (indexA !== -1 && indexB !== -1) return indexA - indexB
    if (indexA !== -1) return -1
    if (indexB !== -1) return 1
    return a.localeCompare(b)
  })

  return {
    freeDeliveryThreshold: typeof threshold === "number" && threshold > 0 ? String(threshold) : "",
    returnWindowDays:
      typeof returnDays === "number" && Number.isInteger(returnDays) && returnDays > 0 ? String(returnDays) : "",
    deliveryFees: cities.map((city) => ({
      city,
      fee: feeMap.has(city) ? String(feeMap.get(city)!) : "",
    })),
  }
}

export function updateStoreOperationsSettings(
  settings: StoreOperationsSettings
): Promise<{ success: true } | { success: false; error: string }> {
  return thenRefreshShop(writeUpdateStoreOperationsSettings(settings))
}

async function writeUpdateStoreOperationsSettings(
  settings: StoreOperationsSettings
): Promise<{ success: true } | { success: false; error: string }> {
  const supabase = createClient()
  const now = new Date().toISOString()

  const upserts: { key: string; value: number; updated_at: string }[] = []
  const removals: string[] = []

  const thresholdText = settings.freeDeliveryThreshold.trim()
  if (thresholdText === "") {
    removals.push("free_delivery_threshold")
  } else {
    upserts.push({ key: "free_delivery_threshold", value: Number(thresholdText), updated_at: now })
  }

  const returnText = settings.returnWindowDays.trim()
  if (returnText === "") {
    removals.push("return_window_days")
  } else {
    upserts.push({ key: "return_window_days", value: Number(returnText), updated_at: now })
  }

  if (upserts.length > 0) {
    const { data, error } = await supabase.from("store_settings").upsert(upserts, { onConflict: "key" }).select("key")
    if (error) return { success: false, error: translate("common.somethingWentWrong") }
    if (!data || data.length !== upserts.length) return { success: false, error: translate("admin.settings.noPermission") }
  }

  if (removals.length > 0) {
    const { error } = await supabase.from("store_settings").delete().in("key", removals)
    if (error) return { success: false, error: translate("common.somethingWentWrong") }
  }

  const feeRows = settings.deliveryFees
    .filter((row) => row.fee.trim() !== "")
    .map((row) => ({ city: row.city, fee: Number(row.fee.trim()) }))

  if (feeRows.length > 0) {
    const { data, error } = await supabase.from("delivery_fees").upsert(feeRows, { onConflict: "city" }).select("city")
    if (error) return { success: false, error: translate("common.somethingWentWrong") }
    if (!data || data.length !== feeRows.length) return { success: false, error: translate("admin.settings.noPermission") }
  }

  return { success: true }
}
