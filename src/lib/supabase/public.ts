import { createClient as createSupabaseClient } from "@supabase/supabase-js"

// A client with NO session: it reads exactly what an anonymous visitor may read
// (RLS as `anon`). Only for public storefront data that is the same for every
// visitor, which is what makes it safe to cache across requests and visitors
// (lib/services/catalog-queries.ts). It never reads or writes cookies, so it
// can run inside `unstable_cache`, where `cookies()` is not allowed.
//
// Anything that depends on who is asking (orders, cart, account, admin) keeps
// using lib/supabase/server.ts.
export function createPublicClient() {
  return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
