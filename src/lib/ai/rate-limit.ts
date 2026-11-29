import { createHash } from "node:crypto"

// How often one visitor may ask the assistant: every question costs the shop
// a Gemini call.
//
// The count that matters is shared by every server copy, in Postgres
// (migration 0032, lib/services/assistant-rate-limit.ts): a host like Vercel
// runs several copies, and a count in one copy's memory would let a visitor
// ask once per copy. The in-memory limiter below is only the fallback for
// when that shared count can't be reached, so the chat keeps a limit even
// then. The real ceiling stays the spending cap on the Gemini key (README).

export interface RateWindow {
  /** Window length in milliseconds. */
  ms: number
  /** Requests allowed per window. */
  max: number
}

export const ASSISTANT_RATE_WINDOWS: RateWindow[] = [
  { ms: 60_000, max: 10 },
  { ms: 60 * 60_000, max: 60 },
]

// Bounds the memory one server process can spend on remembering visitors.
const MAX_KEYS = 10_000

export interface RateLimiter {
  /** Records a request for `key` and says whether it is allowed. */
  hit(key: string): { allowed: true } | { allowed: false; retryAfterSeconds: number }
}

export function createRateLimiter(windows: RateWindow[], now: () => number = Date.now): RateLimiter {
  const longest = Math.max(...windows.map((w) => w.ms))
  const hits = new Map<string, number[]>()

  return {
    hit(key) {
      const time = now()
      const recent = (hits.get(key) ?? []).filter((at) => time - at < longest)

      for (const window of windows) {
        const inWindow = recent.filter((at) => time - at < window.ms)
        if (inWindow.length >= window.max) {
          hits.set(key, recent)
          const retryAfterMs = inWindow[0] + window.ms - time
          return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) }
        }
      }

      recent.push(time)
      hits.delete(key) // re-insert, so the Map's order is least recently seen first
      hits.set(key, recent)
      if (hits.size > MAX_KEYS) hits.delete(hits.keys().next().value!)
      return { allowed: true }
    },
  }
}

// The shared count's key for a visitor: a SHA-256 hash of the address, so the
// database never stores an IP address. Same address, same key, on every copy.
export function rateLimitKey(ip: string): string {
  return createHash("sha256").update(`assistant:${ip}`).digest("hex")
}

// The windows as the database function takes them: lengths in whole seconds
// and the hits each allows.
export function windowsForDatabase(windows: RateWindow[]): { seconds: number[]; maxHits: number[] } {
  return {
    seconds: windows.map((w) => Math.max(1, Math.round(w.ms / 1000))),
    maxHits: windows.map((w) => w.max),
  }
}
