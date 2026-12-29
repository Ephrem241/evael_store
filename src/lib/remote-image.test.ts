import { describe, expect, it } from "vitest"

import { firstImageStage, isOptimizableImage, nextImageStage } from "./remote-image"

const SUPABASE = "https://shop.supabase.co"

describe("isOptimizableImage", () => {
  it("accepts this project's public storage and the site's own files", () => {
    expect(isOptimizableImage(`${SUPABASE}/storage/v1/object/public/products/a.webp`, SUPABASE)).toBe(true)
    expect(isOptimizableImage(`${SUPABASE}/storage/v1/object/public/products/a.webp`, `${SUPABASE}/`)).toBe(true)
    expect(isOptimizableImage("/images/home/deals-kitchen.jpg", SUPABASE)).toBe(true)
  })

  it("rejects every address the optimizer is not allowed to fetch", () => {
    expect(isOptimizableImage("https://example.com/a.jpg", SUPABASE)).toBe(false)
    expect(isOptimizableImage("//example.com/a.jpg", SUPABASE)).toBe(false)
    expect(isOptimizableImage(`${SUPABASE}.evil.com/storage/v1/object/public/a.jpg`, SUPABASE)).toBe(false)
    expect(isOptimizableImage(`${SUPABASE}/storage/v1/object/sign/a.jpg`, SUPABASE)).toBe(false)
    expect(isOptimizableImage(`${SUPABASE}/storage/v1/object/public/a.jpg`, "")).toBe(false)
    expect(isOptimizableImage(`${SUPABASE}/storage/v1/object/public/a.jpg`, "not a url")).toBe(false)
  })
})

describe("image stages", () => {
  it("falls back from the resized copy to the original, then gives up", () => {
    const first = firstImageStage(`${SUPABASE}/storage/v1/object/public/products/a.webp`, SUPABASE)
    expect(first).toBe("optimized")
    expect(nextImageStage(first)).toBe("original")
    expect(nextImageStage("original")).toBe("failed")
    expect(nextImageStage("failed")).toBe("failed")
  })

  it("goes straight to the original for other sites' images", () => {
    expect(firstImageStage("https://example.com/a.jpg", SUPABASE)).toBe("original")
  })
})
