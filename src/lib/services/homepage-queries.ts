import { createPublicClient } from "@/lib/supabase/public"
import { cachedRead } from "@/lib/shop-cache"
import {
  settingsFromSections,
  DEFAULT_HOMEPAGE_SETTINGS,
  type HomepageSectionRow,
  type HomepageSettings,
} from "@/lib/services/homepage"

const readSections = cachedRead("homepage-sections", async (): Promise<HomepageSectionRow[]> => {
  const { data, error } = await createPublicClient().from("homepage_sections").select("section_key, content")
  if (error) throw new Error(error.message)
  return (data ?? []) as HomepageSectionRow[]
})

// Server-side read for the storefront. `homepage_sections` is publicly
// readable (guests must see the homepage); only admins can write it.
export async function getHomepageSettings(): Promise<HomepageSettings> {
  try {
    return settingsFromSections(await readSections())
  } catch (error) {
    console.error("Failed to load homepage sections:", error instanceof Error ? error.message : error)
    return DEFAULT_HOMEPAGE_SETTINGS
  }
}
