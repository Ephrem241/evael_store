import { cache } from "react"

import { createPublicClient } from "@/lib/supabase/public"
import { cachedRead } from "@/lib/shop-cache"

// The header and footer list the shop's categories on every page. This is a
// deliberately tiny query (four columns, active categories only) rather than
// getCategories() — that one also loads every product to count them, which the
// layout must not pay for on pages that never show a catalog (cart, account…).
export interface NavCategory {
  id: string
  slug: string
  name_en: string
  name_am: string | null
}

const readNavCategories = cachedRead("nav-categories", async (): Promise<NavCategory[]> => {
  const { data, error } = await createPublicClient()
    .from("categories")
    .select("id, slug, name_en, name_am")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })

  if (error) throw new Error(error.message)
  return data ?? []
})

// `cache` = one read per request, however many components ask.
export const getNavCategories = cache(async (): Promise<NavCategory[]> => {
  try {
    return await readNavCategories()
  } catch (error) {
    // Navigation must never take a page down; fall back to no category links.
    console.error("Failed to load navigation categories:", error instanceof Error ? error.message : error) // i18n-ignore: developer-facing
    return []
  }
})
