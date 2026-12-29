import { photoUrlForWidth } from "./remote-image"

// Next's <Image> asks this for the address of each width (images.loaderFile in
// next.config.ts), so nothing goes through Vercel's metered image optimizer.
export default function imageLoader({ src, width }: { src: string; width: number }): string {
  return photoUrlForWidth(src, width)
}
