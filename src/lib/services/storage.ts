import { createClient } from "@/lib/supabase/client"
import { translate } from "@/lib/i18n/translate"
import { SMALL_COPY_WIDTHS, smallCopyPath, smallCopySize } from "@/lib/remote-image"

// Image upload to Supabase Storage (spec Section 37). Only admins can write
// to the `products` / `categories` buckets — enforced by Storage RLS, not by
// this file — and both buckets are public-read so storefront visitors can
// load the images. The buckets themselves also cap size (5MB) and restrict
// MIME types, so these client checks are a friendlier first line, not the
// only one.

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"]

// Refuse absurd inputs before decoding them into a canvas.
const MAX_INPUT_BYTES = 15 * 1024 * 1024
// Section 37: "do not upload enormous original images unnecessarily".
const MAX_DIMENSION = 1600
const IMAGE_QUALITY = 0.85
const SMALL_COPY_QUALITY = 0.8

export type ImageBucket = "products" | "categories" | "banners"

// Draws the photo at the given size and encodes it as WebP — or as JPEG in
// Safari, which cannot write WebP and silently hands back a PNG several times
// the size instead. Done in the browser with a canvas — no native image library
// and no paid Storage transformation add-on required.
async function encodeAt(bitmap: ImageBitmap, width: number, height: number, quality: number): Promise<Blob> {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) throw new Error(translate("admin.upload.browserUnsupported"))
  context.imageSmoothingQuality = "high"
  context.drawImage(bitmap, 0, 0, width, height)

  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
  let blob = await encode("image/webp")
  if (blob?.type !== "image/webp") {
    // JPEG has no transparency: put white, not black, behind see-through parts.
    context.globalCompositeOperation = "destination-over"
    context.fillStyle = "white"
    context.fillRect(0, 0, width, height)
    blob = await encode("image/jpeg")
  }
  if (!blob) throw new Error(translate("admin.upload.processFailed"))
  return blob
}

// The photo itself, downscaled (never upscaled) so the longest edge is at most
// MAX_DIMENSION, and its small copies (lib/remote-image.ts). Banners are shown
// wide, so they have no small copies.
async function preparePhoto(file: File, bucket: ImageBucket): Promise<{ photo: Blob; copies: { target: number; blob: Blob }[] }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  try {
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const photo = await encodeAt(bitmap, width, height, IMAGE_QUALITY)
    const copies: { target: number; blob: Blob }[] = []
    if (bucket !== "banners") {
      for (const target of SMALL_COPY_WIDTHS) {
        const size = smallCopySize(width, height, target)
        copies.push({ target, blob: await encodeAt(bitmap, size.width, size.height, SMALL_COPY_QUALITY) })
      }
    }
    return { photo, copies }
  } finally {
    bitmap.close()
  }
}

export async function uploadImage(
  bucket: ImageBucket,
  file: File
): Promise<{ success: true; url: string } | { success: false; error: string }> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return { success: false, error: translate("admin.upload.badType") }
  }
  if (file.size > MAX_INPUT_BYTES) {
    return { success: false, error: translate("admin.upload.tooLarge") }
  }

  let prepared: Awaited<ReturnType<typeof preparePhoto>>
  try {
    prepared = await preparePhoto(file, bucket)
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : translate("admin.upload.processFailed") }
  }

  const { photo, copies } = prepared
  // A fresh random name each time: no overwriting, and a stale cached copy
  // of a replaced image can never be served under the new URL.
  const path = `${crypto.randomUUID()}.${photo.type === "image/webp" ? "webp" : "jpg"}`
  const supabase = createClient()
  const put = (to: string, blob: Blob) =>
    supabase.storage.from(bucket).upload(to, blob, { contentType: blob.type, cacheControl: "31536000" })
  // A small copy that fails to upload is not worth losing the photo over: the
  // shop shows the original in its place, and `npm run images:sizes` adds it.
  const [{ error }] = await Promise.all([
    put(path, photo),
    ...copies.map(({ target, blob }) => put(smallCopyPath(path, target), blob)),
  ])

  if (error) return { success: false, error: translate("admin.upload.uploadFailed") }
  return { success: true, url: supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl }
}
