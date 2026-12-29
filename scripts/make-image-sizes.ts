// Makes the small copies (see src/lib/remote-image.ts) of every product and
// category photo that lacks them:
//
//   npm run images:sizes
//
// Photos uploaded in the admin get theirs on upload; this is for older photos
// and for those added by `npm run seed:images`. Only adds files: no photo or row
// is changed, and existing copies are skipped, so it is safe to re-run. Uses the
// service-role key (bypasses RLS) — never run as part of the app or the build.
import { createClient } from "@supabase/supabase-js"
import sharp from "sharp"

import { parseSizedPhoto, SMALL_COPY_WIDTHS, smallCopyPath, smallCopySize } from "../src/lib/remote-image"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in the environment.")
}
const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const PARALLEL = 8
const PAGE = 1000

async function retry<T>(task: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task()
    } catch (error) {
      if (attempt === 4) throw error
    }
  }
}

async function photoUrls(table: "product_images" | "categories"): Promise<string[]> {
  const urls: string[] = []
  for (let from = 0; ; from += PAGE) {
    const rows = await retry(async () => {
      const { data, error } = await supabase.from(table).select("image_url").order("id").range(from, from + PAGE - 1)
      if (error) throw new Error(`Reading ${table}: ${error.message}`)
      return data
    })
    urls.push(...rows.map((row) => row.image_url as string))
    if (rows.length < PAGE) return urls
  }
}

async function makeCopies(src: string): Promise<number> {
  const photo = parseSizedPhoto(src, supabaseUrl)
  if (!photo) return 0
  const { bucket, path } = photo

  const missing: number[] = []
  for (const width of SMALL_COPY_WIDTHS) {
    const { data } = await supabase.storage.from(bucket).exists(smallCopyPath(path, width))
    if (!data) missing.push(width)
  }
  if (missing.length === 0) return 0

  const original = await retry(async () => {
    const response = await fetch(src, { signal: AbortSignal.timeout(60_000) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return Buffer.from(await response.arrayBuffer())
  })
  // Turned upright first, so width and height are the ones people see.
  const { data: upright, info } = await sharp(original).rotate().png().toBuffer({ resolveWithObject: true })

  for (const target of missing) {
    const { width, height } = smallCopySize(info.width, info.height, target)
    const copy = await sharp(upright).resize(width, height).webp({ quality: 80 }).toBuffer()
    await retry(async () => {
      const { error } = await supabase.storage.from(bucket).upload(smallCopyPath(path, target), copy, {
        contentType: "image/webp",
        cacheControl: "31536000",
        upsert: true, // a retry after a lost reply finds its own copy there
      })
      if (error) throw new Error(error.message)
    })
  }
  return missing.length
}

async function main() {
  const urls = [...new Set((await Promise.all([photoUrls("product_images"), photoUrls("categories")])).flat())]
  let next = 0
  let made = 0
  let failed = 0
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < urls.length) {
        const src = urls[next++]
        try {
          const added = await makeCopies(src) // read `made` only after the wait
          made += added
        } catch (error) {
          failed++
          console.error(`  - ${src.split("/").pop()}: ${error instanceof Error ? error.message : error}`)
        }
      }
    })
  )
  console.log(`${urls.length} photo(s) checked, ${made} small copies made, ${failed} failed.`)
  if (failed > 0) process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
