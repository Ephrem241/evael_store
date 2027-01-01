// Fails if a SECRET key (Supabase's, or the Gemini key behind the shopping
// assistant) can be found anywhere the public could get it (spec section 59,
// "No exposed Supabase service role key"):
//   1. the built site: client JavaScript and CSS (.next/static), prerendered
//      pages and server output (.next/server), the Cloudflare Worker
//      (.open-next) and the public/ folder;
//   2. the source files tracked by git, and any tracked .env file.
//
// A key is recognised by what it IS, not by where it was found: Supabase's
// JWT keys carry their role in the payload ("anon" is meant to be public,
// "service_role" is not), the newer opaque secret keys start "sb_secret_", and
// the value of SUPABASE_SERVICE_ROLE_KEY from the environment is searched for
// literally. Google API keys (the Gemini key) start "AIza", and the value of
// GEMINI_API_KEY is searched for literally too. Nothing found is ever printed
// in full.
//
//   npm run build && npm run check:secrets

import { execFileSync } from "node:child_process"
import { readFile, readdir, stat } from "node:fs/promises"
import path from "node:path"

import { JWT_PATTERN, SECRET_KEY_PATTERN, jwtRole } from "../src/lib/jwt-role"

const ROOT = process.cwd()
const MAX_BYTES = 64 * 1024 * 1024 // the Cloudflare Worker is one large file
const TEXT_EXTENSIONS = new Set([".js", ".mjs", ".cjs", ".css", ".html", ".rsc", ".json", ".txt", ".xml", ".svg", ".md", ".ts", ".tsx", ".mts", ".sql", ".yml", ".yaml", ".toml", ".env", ""])

interface Finding {
  file: string
  what: string
}

const findings: Finding[] = []
let scanned = 0
let publicKeysSeen = 0

// A Google API key: "AIza" and 35 more characters, standing on its own (not
// the middle of some longer encoded blob).
const GOOGLE_API_KEY_PATTERN = /(?<![0-9A-Za-z_-])AIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/g

interface Secrets {
  serviceKey: string | undefined
  geminiKey: string | undefined
  telegramToken: string | undefined
}

// A Telegram bot token: the bot's number, a colon and 35 characters.
const TELEGRAM_TOKEN_PATTERN = /(?<![0-9A-Za-z_-])d{8,10}:AA[0-9A-Za-z_-]{33}(?![0-9A-Za-z_-])/g

const redact = (secret: string) => `${secret.slice(0, 6)}…(${secret.length} characters)`

async function scanFile(file: string, { serviceKey, geminiKey, telegramToken }: Secrets) {
  const info = await stat(file).catch(() => null)
  if (!info?.isFile() || info.size > MAX_BYTES) return
  if (!TEXT_EXTENSIONS.has(path.extname(file).toLowerCase())) return

  const text = await readFile(file, "utf8")
  scanned++
  const relative = path.relative(ROOT, file).replaceAll("\\", "/")

  for (const token of new Set(text.match(JWT_PATTERN) ?? [])) {
    const role = jwtRole(token)
    if (role === "service_role") findings.push({ file: relative, what: `a service-role key (${redact(token)})` })
    else if (role === "anon") publicKeysSeen++
  }
  for (const secret of new Set(text.match(SECRET_KEY_PATTERN) ?? [])) {
    findings.push({ file: relative, what: `a Supabase secret key (${redact(secret)})` })
  }
  if (serviceKey && text.includes(serviceKey)) {
    findings.push({ file: relative, what: "the value of SUPABASE_SERVICE_ROLE_KEY" })
  }
  for (const key of new Set(text.match(GOOGLE_API_KEY_PATTERN) ?? [])) {
    findings.push({ file: relative, what: `a Google API key (${redact(key)})` })
  }
  if (geminiKey && text.includes(geminiKey)) {
    findings.push({ file: relative, what: "the value of GEMINI_API_KEY" })
  }
  for (const token of new Set(text.match(TELEGRAM_TOKEN_PATTERN) ?? [])) {
    findings.push({ file: relative, what: `a Telegram bot token (${redact(token)})` })
  }
  if (telegramToken && text.includes(telegramToken)) {
    findings.push({ file: relative, what: "the value of TELEGRAM_BOT_TOKEN" })
  }
}

async function scanDirectory(directory: string, secrets: Secrets) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true }).catch(() => null)
  if (!entries) return false
  for (const entry of entries) {
    if (entry.isFile() && !entry.name.endsWith(".map")) await scanFile(path.join(entry.parentPath, entry.name), secrets)
  }
  return true
}

function trackedFiles(): string[] {
  try {
    return execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean)
  } catch {
    return [] // not a git checkout (e.g. a source archive)
  }
}

async function main() {
  const secrets: Secrets = {
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined,
    geminiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
    telegramToken: process.env.TELEGRAM_BOT_TOKEN?.trim() || undefined,
  }

  // 1. The built site.
  const built: string[] = []
  for (const directory of [".next/static", ".next/server", ".open-next", "public"]) {
    if (await scanDirectory(path.join(ROOT, directory), secrets)) built.push(directory)
  }
  const hasBuild = built.some((directory) => directory.startsWith(".next"))
  if (!hasBuild) console.warn("Note: there is no build (.next) to scan. Run `npm run build` first to check what would be published.")

  // 2. What is committed.
  const tracked = trackedFiles()
  for (const file of tracked) {
    if (/(^|\/)package-lock\.json$/.test(file)) continue
    if (/(^|\/)\.env(\.|$)/.test(file) && !/\.example$/.test(file)) {
      findings.push({ file, what: "an environment file, which must never be committed" })
      continue
    }
    await scanFile(path.join(ROOT, file), secrets)
  }

  console.log(`Scanned ${scanned} files (${built.join(", ") || "no build output"}${tracked.length ? `, ${tracked.length} tracked source files` : ""}).`)
  console.log(`Public (anon) keys found: ${publicKeysSeen} — expected in the browser bundle, protected by row-level security.`)

  if (findings.length === 0) {
    console.log("No secret keys found.")
    return
  }
  console.error(`\n${findings.length} SECRET KEY EXPOSURE(S):`)
  for (const finding of findings) console.error(`  ${finding.file}\n      ${finding.what}`)
  console.error("\nRotate any key that was published (Supabase → Settings → API; a Gemini key in Google AI Studio), then remove it from the place above.")
  process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 2
})
