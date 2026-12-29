"use client"

import { useState, type CSSProperties } from "react"
import Image from "next/image"
import { cn } from "cn"

import { firstImageStage, nextImageStage, type ImageStage } from "@/lib/remote-image"

// Remote product and category photos live in Supabase Storage (public buckets).
// The image optimizer is switched off for the whole site (see next.config.ts), so
// these load directly, and a photo that fails is tried once more. If the optimizer
// is switched back on, a resized copy that fails (it gives up on Storage after 7
// seconds, or runs out of allowance) falls back to the original file. Images from any other
// address skip the optimizer, which may not fetch them (see lib/remote-image.ts).

// A tiny, isolated client leaf so ImagePlaceholder itself can stay
// directive-free (it's called directly from Server Components today, e.g.
// category/[slug]/page.tsx, passing a resolved icon component — making
// ImagePlaceholder itself "use client" would break that exact call site,
// the same class of bug Phase 5 hit with ProductGallery). Only plain,
// serializable props cross into this boundary, never a component reference
// or callback, so it's safe to render from either a Server or Client parent.
// Rendered absolutely positioned OVER ImagePlaceholder's existing
// gradient+icon fallback — if the original fails too this hides itself, letting
// the fallback underneath show through with no callback back to the parent
// required.
//
// `sizes` tells the browser how wide the image is actually displayed at each
// viewport width, so it fetches a matching resized copy (not the 1600px file);
// images are lazy by default, `eager` is for the one that is the first thing a
// page shows (the product photo).
function RemoteProductImage({
  src,
  alt,
  sizes,
  eager = false,
  preload = false,
  className,
  style,
  onSettled,
}: {
  src: string
  alt: string
  sizes: string
  eager?: boolean
  /** Fetch it from the page's <head>: only for the photo at the very top. */
  preload?: boolean
  className?: string
  style?: CSSProperties
  /** The photo has loaded, or every way of loading it has failed. */
  onSettled?: () => void
}) {
  // Kept with its src, so a new photo in the same place starts afresh.
  const [progress, setProgress] = useState<{ src: string; stage: ImageStage } | null>(null)
  const stage = progress?.src === src ? progress.stage : firstImageStage(src)

  if (stage === "failed") return null

  return (
    <Image
      key={stage}
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      unoptimized={stage === "original"}
      preload={preload}
      loading={preload ? undefined : eager ? "eager" : "lazy"}
      fetchPriority={preload ? undefined : eager ? "high" : "auto"}
      onLoad={onSettled}
      onError={() => {
        const next = nextImageStage(stage)
        setProgress({ src, stage: next })
        if (next === "failed") onSettled?.()
      }}
      style={style}
      className={cn("object-cover", className)}
    />
  )
}

export { RemoteProductImage }
