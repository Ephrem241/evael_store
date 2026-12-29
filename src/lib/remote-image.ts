// Which image addresses may go through Next's image optimizer, and what to try
// when a photo fails to load. Pure, so it is unit-tested and usable anywhere.

/** The site's own files and this project's public Storage (see next.config.ts). */
export function isOptimizableImage(src: string, supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL): boolean {
  if (src.startsWith("/") && !src.startsWith("//")) return true
  if (!supabaseUrl) return false
  try {
    return src.startsWith(`${new URL(supabaseUrl).origin}/storage/v1/object/public/`)
  } catch {
    return false
  }
}

/** optimized: the resized copy. original: the file itself. failed: show nothing. */
export type ImageStage = "optimized" | "original" | "failed"

export function firstImageStage(src: string, supabaseUrl?: string): ImageStage {
  return isOptimizableImage(src, supabaseUrl) ? "optimized" : "original"
}

export function nextImageStage(stage: ImageStage): ImageStage {
  return stage === "optimized" ? "original" : "failed"
}
