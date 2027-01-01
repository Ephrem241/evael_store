// Runs after `opennextjs-cloudflare build` (npm run cf:build).
//
// OpenNext copies EVERY value in the local .env files into the Worker, the
// Supabase service-role key included. This rewrites that file so that only the
// public NEXT_PUBLIC_ values stay; the server's secrets are set on Cloudflare
// (`npx wrangler secret put NAME`). On a build machine without .env files the
// public values come from its environment: the start-up check
// (src/lib/env-check.ts) needs them while the site runs, not only in the build.

import { existsSync } from "node:fs"
import { glob, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"

const FILE = path.join(process.cwd(), ".open-next/cloudflare/next-env.mjs")
const MODES = ["production", "development", "test"] as const

type Env = Record<string, string | undefined>

const publicOnly = (env: Env) => Object.fromEntries(Object.entries(env).filter(([name]) => name.startsWith("NEXT_PUBLIC_")))

async function main() {
  // A changed file layout must stop the deploy, not let secrets through.
  if (!existsSync(FILE)) throw new Error(`${FILE} does not exist: has OpenNext changed where it keeps the .env values?`)
  const built = (await import(pathToFileURL(FILE).href)) as Record<string, Env>

  const lines = MODES.map((mode) => `export const ${mode} = ${JSON.stringify({ ...publicOnly(built[mode] ?? {}), ...publicOnly(process.env) })};\n`)
  await writeFile(FILE, lines.join(""))

  // Next's standalone build also carries copies of the .env files themselves.
  for await (const file of glob(".open-next/server-functions/**/.env*", { exclude: (name) => name === "node_modules" })) await rm(file)

  const removed = Object.keys(built.production ?? {}).filter((name) => !name.startsWith("NEXT_PUBLIC_"))
  console.log(`Left out of the Worker: ${removed.join(", ") || "nothing"}.`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
