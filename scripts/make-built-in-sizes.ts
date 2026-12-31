// Makes the small WebP copies of the site's own photos (public/images/home)
// listed in BUILT_IN_COPIES, src/lib/remote-image.ts:
//
//   npm run images:built-in
//
// Run it after changing one of those photos or the list, and commit the result.
import { mkdir } from "node:fs/promises"
import path from "node:path"
import sharp from "sharp"

import { BUILT_IN_COPIES, builtInCopyPath } from "../src/lib/remote-image"

async function main() {
  for (const [src, widths] of Object.entries(BUILT_IN_COPIES)) {
    for (const width of widths) {
      const file = path.join("public", builtInCopyPath(src, width))
      await mkdir(path.dirname(file), { recursive: true })
      const { size } = await sharp(path.join("public", src))
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 78 })
        .toFile(file)
      console.log(`${file}  ${Math.round(size / 1024)} KB`)
    }
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
