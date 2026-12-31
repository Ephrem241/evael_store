// Small copies of the shop's photos. Every photo in the `products` and
// `categories` buckets has copies next to it, made on upload
// (lib/services/storage.ts) or by `npm run images:sizes`:
//
//   products/<path>  ->  products/sized/320/<path>  and  products/sized/640/<path>
//
// The address is worked out from the photo's own, so nothing about the copies is
// stored in the database. Pure, so the browser, the scripts and the tests share it.

/** Every width used here is also listed in next.config.ts (images.imageSizes / deviceSizes). */
export const SMALL_COPY_WIDTHS = [320, 640] as const

const SIZED_BUCKETS = ["products", "categories"]

export function smallCopyPath(path: string, width: number): string {
  return `sized/${width}/${path}`
}

/** Where a photo lives, if it is one that has small copies; otherwise null. */
export function parseSizedPhoto(
  src: string,
  supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
): { base: string; bucket: string; path: string } | null {
  if (!supabaseUrl) return null
  let base: string
  try {
    base = `${new URL(supabaseUrl).origin}/storage/v1/object/public/`
  } catch {
    return null
  }
  if (!src.startsWith(base)) return null
  const [bucket, ...rest] = src.slice(base.length).split("/")
  const path = rest.join("/")
  if (!SIZED_BUCKETS.includes(bucket) || !path || path.startsWith("sized/")) return null
  return { base, bucket, path }
}

/**
 * The site's own photos (public/images/home) and the widths of their WebP copies,
 * made by `npm run images:built-in`. A test checks that every copy is there.
 */
export const BUILT_IN_COPIES: Record<string, readonly number[]> = {
  "/images/home/deals-tile.jpg": [320, 640],
  "/images/home/addis-skyline.jpg": [640, 960],
  "/images/home/savings-banner.jpg": [640, 960, 1600],
  "/images/home/hero-shopper.jpg": [640, 960, 1600],
  "/images/home/hero-couple.jpg": [640, 960, 1600],
  "/images/home/hero-living-room.jpg": [640, 960, 1600],
}

/** /images/home/a.jpg -> /images/home/sized/640/a.webp */
export function builtInCopyPath(src: string, width: number): string {
  return src.replace(/\/([^/]+)\.jpg$/, `/sized/${width}/$1.webp`)
}

/** The smallest copy at least `width` wide, or the photo itself. */
export function photoUrlForWidth(src: string, width: number, supabaseUrl?: string): string {
  if (Object.hasOwn(BUILT_IN_COPIES, src)) {
    const copy = BUILT_IN_COPIES[src].find((w) => w >= width)
    return copy ? builtInCopyPath(src, copy) : src
  }
  const photo = parseSizedPhoto(src, supabaseUrl)
  const copy = SMALL_COPY_WIDTHS.find((w) => w >= width)
  return photo && copy ? `${photo.base}${photo.bucket}/${smallCopyPath(photo.path, copy)}` : src
}

/**
 * The size of a small copy. The SHORT side gets the target, because photos fill
 * square tiles: a wide photo cut to 320px across would be blurry in one. Never enlarges.
 */
export function smallCopySize(width: number, height: number, target: number): { width: number; height: number } {
  const scale = Math.min(1, target / Math.min(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** sized: small copies offered. original: the file itself. failed: show nothing. */
export type ImageStage = "sized" | "original" | "failed"

export function firstImageStage(src: string, supabaseUrl?: string): ImageStage {
  return Object.hasOwn(BUILT_IN_COPIES, src) || parseSizedPhoto(src, supabaseUrl) ? "sized" : "original"
}

export function nextImageStage(stage: ImageStage): ImageStage {
  return stage === "sized" ? "original" : "failed"
}
