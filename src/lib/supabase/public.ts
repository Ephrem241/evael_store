import { createClient } from "@supabase/supabase-js"

// Server-side reads of what every visitor may see (the catalogue, the shop's
// settings), made as an anonymous visitor: no cookies, no session, so the
// answer is the same for everyone and may be cached and shared (lib/shop-cache.ts).
// Row-level security applies as for any signed-out visitor. For anything that
// depends on who is asking, use server.ts instead.
export function createPublicClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
