"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Loader2 } from "lucide-react"

import { useT } from "@/lib/i18n/provider"
import type { ProductWithCategory } from "@/lib/services/catalog"
import { Button, buttonVariants } from "@/components/ui/button"
import { ProductCard } from "@/components/product/product-card"
import { FEED_CARD_SIZES, FEED_GRID_CLASS } from "@/components/home/feed-grid"

// Start loading the next page this far before the end of the feed comes into
// view, so the shopper rarely sees it loading.
const PRELOAD_MARGIN = "600px"

// The For You feed's endless scroll: when the end of the feed nears the
// screen, the next page of the catalogue (recommended order, from
// /api/products) is added below what is shown, with no button to press.
// A failed load stops the scrolling and offers "Try again" instead, so it
// can never retry in a loop. Once the last page is in, a link to the full
// shop (with its filters) closes the feed. Focus stays where the shopper is:
// new cards simply appear further down, and a polite status line says that
// more are loading.
function ForYouMore({ page, totalPages }: { page: number; totalPages: number }) {
  const t = useT()
  const [items, setItems] = useState<ProductWithCategory[]>([])
  const [lastPage, setLastPage] = useState(page)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const sentinelRef = useRef<HTMLDivElement>(null)
  // The observer can fire again before React re-renders; this stops a page
  // being asked for twice.
  const busy = useRef(false)
  const hasMore = lastPage < totalPages

  const loadMore = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setLoading(true)
    setFailed(false)
    try {
      const response = await fetch(`/api/products?page=${lastPage + 1}`)
      if (!response.ok) throw new Error(`HTTP ${response.status}`) // i18n-ignore: never shown
      const data: { products: ProductWithCategory[]; page: number } = await response.json()
      setItems((shown) => {
        const seen = new Set(shown.map((p) => p.id))
        return [...shown, ...data.products.filter((p) => !seen.has(p.id))]
      })
      setLastPage(data.page)
    } catch {
      setFailed(true)
    } finally {
      busy.current = false
      setLoading(false)
    }
  }, [lastPage])

  // A fresh observer after every page: it reports straight away whether the
  // end is still in view (a short page on a tall screen) and loads again if so.
  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || !hasMore || failed) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore()
      },
      { rootMargin: `0px 0px ${PRELOAD_MARGIN} 0px` }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasMore, failed, loadMore])

  return (
    <>
      {items.length > 0 && (
        <div className={FEED_GRID_CLASS}>
          {items.map((product) => (
            <ProductCard key={product.id} product={product} t={t} sizes={FEED_CARD_SIZES} />
          ))}
        </div>
      )}
      <div ref={sentinelRef} className="flex min-h-10 flex-col items-center gap-3 pt-2">
        <p role="status" className="flex items-center gap-2 text-sm text-muted-text">
          {loading && (
            <>
              <Loader2 aria-hidden className="size-4 animate-spin" />
              {t("catalog.pagination.loading")}
            </>
          )}
        </p>
        {failed && (
          <>
            <p role="alert" className="text-center text-sm text-error">
              {t("catalog.pagination.loadFailed")}
            </p>
            <Button variant="outline" size="lg" className="w-full max-w-xs" onClick={() => void loadMore()}>
              {t("common.retry")}
            </Button>
          </>
        )}
        {!hasMore && (
          <Link href="/shop" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full max-w-xs" })}>
            {t("nav.shopAll")}
          </Link>
        )}
      </div>
    </>
  )
}

export { ForYouMore }
