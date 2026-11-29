import { createClient } from "@/lib/supabase/server"
import {
  ASSISTANT_RATE_WINDOWS,
  createRateLimiter,
  rateLimitKey,
  windowsForDatabase,
} from "@/lib/ai/rate-limit"

// Whether a visitor may ask the assistant another question, counted in
// Postgres so every server copy sees the same count (migration 0032). Server
// only (route handlers).
//
// If the shared count can't be reached (the database is down, or 0032 has not
// been applied yet), this copy's own memory counts instead. That is weaker
// (per copy, lost on restart) but keeps a limit, and an unreachable rate
// limiter never takes the assistant down with it.

export type RateDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number }

const fallback = createRateLimiter(ASSISTANT_RATE_WINDOWS)
const windows = windowsForDatabase(ASSISTANT_RATE_WINDOWS)
let warned = false

export async function hitAssistantRateLimit(ip: string): Promise<RateDecision> {
  try {
    const { data, error } = await (await createClient()).rpc("assistant_rate_hit", {
      p_key: rateLimitKey(ip),
      p_window_seconds: windows.seconds,
      p_max_hits: windows.maxHits,
    })
    if (error) throw new Error(error.message)
    const wait = Number(data)
    if (!Number.isFinite(wait)) throw new Error("unexpected answer") // i18n-ignore: server log
    return wait > 0 ? { allowed: false, retryAfterSeconds: Math.ceil(wait) } : { allowed: true }
  } catch (error) {
    if (!warned) {
      warned = true
      console.error( // i18n-ignore: server log
        "assistant: shared rate limit unavailable, counting in this server's memory:",
        error instanceof Error ? error.message : String(error)
      )
    }
    return fallback.hit(ip)
  }
}
