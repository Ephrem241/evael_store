import { describe, expect, it } from "vitest"

import { firstImageStage, nextImageStage, parseSizedPhoto, photoUrlForWidth, smallCopySize } from "./remote-image"

const SUPABASE = "https://shop.supabase.co"
const PUBLIC = `${SUPABASE}/storage/v1/object/public`

describe("photoUrlForWidth", () => {
  it("picks the smallest copy that is wide enough, else the photo itself", () => {
    const src = `${PUBLIC}/products/a.webp`
    expect(photoUrlForWidth(src, 100, SUPABASE)).toBe(`${PUBLIC}/products/sized/320/a.webp`)
    expect(photoUrlForWidth(src, 320, SUPABASE)).toBe(`${PUBLIC}/products/sized/320/a.webp`)
    expect(photoUrlForWidth(src, 321, SUPABASE)).toBe(`${PUBLIC}/products/sized/640/a.webp`)
    expect(photoUrlForWidth(src, 1600, SUPABASE)).toBe(src)
  })

  it("keeps folders", () => {
    expect(photoUrlForWidth(`${PUBLIC}/categories/photos/home.jpg`, 320, `${SUPABASE}/`)).toBe(
      `${PUBLIC}/categories/sized/320/photos/home.jpg`
    )
  })

  it("leaves every other address alone", () => {
    for (const src of [
      "/images/home/deals-tile.jpg",
      "https://example.com/a.jpg",
      `${PUBLIC}/banners/a.webp`,
      `${PUBLIC}/products/sized/320/a.webp`,
      `${SUPABASE}.evil.com/storage/v1/object/public/products/a.webp`,
    ]) {
      expect(photoUrlForWidth(src, 320, SUPABASE)).toBe(src)
    }
    expect(parseSizedPhoto(`${PUBLIC}/products/a.webp`, "")).toBeNull()
    expect(parseSizedPhoto(`${PUBLIC}/products/a.webp`, "not a url")).toBeNull()
  })
})

describe("smallCopySize", () => {
  it("gives the short side the target and never enlarges", () => {
    expect(smallCopySize(1600, 800, 320)).toEqual({ width: 640, height: 320 })
    expect(smallCopySize(800, 1600, 320)).toEqual({ width: 320, height: 640 })
    expect(smallCopySize(300, 200, 320)).toEqual({ width: 300, height: 200 })
  })
})

describe("image stages", () => {
  it("falls back from the small copies to the original, then gives up", () => {
    const first = firstImageStage(`${PUBLIC}/products/a.webp`, SUPABASE)
    expect(first).toBe("sized")
    expect(nextImageStage(first)).toBe("original")
    expect(nextImageStage("original")).toBe("failed")
    expect(nextImageStage("failed")).toBe("failed")
  })

  it("starts with the original where there are no small copies", () => {
    expect(firstImageStage(`${PUBLIC}/banners/a.webp`, SUPABASE)).toBe("original")
    expect(firstImageStage("https://example.com/a.jpg", SUPABASE)).toBe("original")
  })
})
