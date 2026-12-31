import { revalidateTag } from "next/cache"
import { NextResponse } from "next/server"

import { SHOP_CACHE_TAG } from "@/lib/shop-cache"
import { createClient } from "@/lib/supabase/server"

// "Something in the shop changed": drops the server's shared copy of the
// catalogue and settings (lib/shop-cache.ts), so the next page reads the
// database. The browser calls it right after an admin's save or an order
// (services/shop-refresh.ts), since those writes go straight to Supabase.
//
// Signed-in users only, so a stranger can't keep emptying the cache. It takes no
// input, changes no data and reveals nothing; the worst a customer could do with
// it is make the server read the database again.
export async function POST() {
  const { data } = await (await createClient()).auth.getClaims()
  if (!data?.claims?.sub) return NextResponse.json({ refreshed: false }, { status: 401 })
  // expire: 0 — never serve the old copy again, not even once.
  revalidateTag(SHOP_CACHE_TAG, { expire: 0 })
  return NextResponse.json({ refreshed: true })
}
