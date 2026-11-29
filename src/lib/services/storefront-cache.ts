"use server"

import { updateTag } from "next/cache"

import { createClient } from "@/lib/supabase/server"
import { CATALOG_TAG } from "@/lib/services/cache-tags"

// Called by the admin services (admin-catalog.ts, admin-sale-events.ts) after
// a successful write, so the shop shows an admin's change on the very next
// page load instead of up to CATALOG_MAX_AGE_SECONDS later. `updateTag`
// (Server Actions only) makes that next load wait for fresh data rather than
// serve the old copy.
//
// Only an admin may clear the cache: anyone else could only make the shop
// slower, but there is no reason to let them.
export async function refreshStorefrontCatalog(): Promise<void> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) return
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", userId).single()
  if (profile?.role !== "admin") return
  updateTag(CATALOG_TAG)
}
