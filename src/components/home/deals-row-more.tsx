"use client"

import { cn } from "cn"

import { useT } from "@/lib/i18n/provider"
import type { ProductSummary } from "@/lib/services/catalog"
import { ProductCard } from "@/components/product/product-card"
import { useNearScreen } from "@/components/home/use-near-screen"

// The Flash Deals cards past the ones any screen shows at first. They come with
// the page as data and are only built as the row nears the screen, so a phone
// doesn't set up a dozen cards while the page is starting.
function DealsRowMore({
  products,
  itemClassName,
  sizes,
}: {
  products: ProductSummary[]
  itemClassName: string
  sizes: string
}) {
  const t = useT()
  const [ref, near] = useNearScreen<HTMLSpanElement>()

  // Positioned against ProductRail's outer box, so it adds no gap to the row
  // and the row's own clipping doesn't hide it from the observer.
  if (!near) return <span ref={ref} aria-hidden className="pointer-events-none absolute top-0 left-0 size-px" />

  return products.map((product) => (
    <div key={product.id} className={cn("shrink-0 snap-start", itemClassName)}>
      <ProductCard product={product} t={t} sizes={sizes} density="compact" className="h-full shadow-none" />
    </div>
  ))
}

export { DealsRowMore }
