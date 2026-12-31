"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Loader2 } from "lucide-react"

import { useT } from "@/lib/i18n/provider"
import type { ProductSummary } from "@/lib/services/catalog"
import { Button, buttonVariants } from "@/components/ui/button"
import { ProductCard } from "@/components/product/product-card"
import { FEED_CARD_SIZES, FEED_GRID_CLASS, nextFeedLoad } from "@/components/home/feed-grid"
import { IntentLink as Link } from "@/components/ui/intent-link"

// Start loading the next page this far before the end of the feed comes into
// view, so the shopper rarely sees it loading.
const PRELOAD_MARGIN = "600px"

// The rest of the For You feed, from /api/products (recommended order). The
// first few pages are added by themselves as the end of the feed nears the
// screen (AUTO_LOAD_PAGES); after that a "View more" button adds one page at a
// time, so the footer can always be reached. Once the last page is in, a link
// to the full shop (with its filters) closes the feed.
//
// A failed load stops and offers "Try again", so it never retries in a loop.
// While scrolling, focus stays where the shopper is and a polite status line
// says more are loading; after "View more", focus moves to the first new
// product, without scrolling: the new cards appear where the button was.
function ForYouMore({ page, totalPages }: { page: number; totalPages: number }) {
  const t = useT()
  const [items, setItems] = useState<ProductSummary[]>([])
  const [lastPage, setLastPage] = useState(page)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const focusFrom = useRef<number | null>(null)
  // The observer can fire again before React re-renders; this stops a page
  // being asked for twice.
  const busy = useRef(false)
  const next = nextFeedLoad(lastPage, totalPages)
  const shownCount = items.length

  useEffect(() => {
    if (focusFrom.current == null) return
    const firstNew = listRef.current?.children[focusFrom.current]
    firstNew?.querySelector<HTMLAnchorElement>("a[href]")?.focus({ preventScroll: true })
    focusFrom.current = null
  }, [items])

  const loadMore = useCallback(
    async (moveFocus: boolean) => {
      if (busy.current) return
      busy.current = true
      setLoading(true)
      setFailed(false)
      try {
        const response = await fetch(`/api/products?page=${lastPage + 1}`)
        if (!response.ok) throw new Error(`HTTP ${response.status}`) // i18n-ignore: never shown
        const data: { products: ProductSummary[]; page: number } = await response.json()
        if (moveFocus) focusFrom.current = shownCount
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
    },
    [lastPage, shownCount]
  )

  // A fresh observer after every page: it reports straight away whether the
  // end is still in view (a short page on a tall screen) and loads again if so.
  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || next !== "auto" || failed) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore(false)
      },
      { rootMargin: `0px 0px ${PRELOAD_MARGIN} 0px` }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [next, failed, loadMore])

  return (
    <>
      {items.length > 0 && (
        <div ref={listRef} className={FEED_GRID_CLASS}>
          {items.map((product) => (
            <ProductCard key={product.id} product={product} t={t} sizes={FEED_CARD_SIZES} />
          ))}
        </div>
      )}
      <div ref={sentinelRef} className="flex min-h-10 flex-col items-center gap-3 pt-2">
        {/* While scrolling only; the button shows its own loading state. */}
        <p role="status" className="flex items-center gap-2 text-sm text-muted-text">
          {loading && next === "auto" && (
            <>
              <Loader2 aria-hidden className="size-4 animate-spin" />
              {t("catalog.pagination.loading")}
            </>
          )}
        </p>
        {failed && (
          <p role="alert" className="text-center text-sm text-error">
            {t("catalog.pagination.loadFailed")}
          </p>
        )}
        {next === "button" || (failed && next === "auto") ? (
          <Button
            variant="outline"
            size="lg"
            className="w-full max-w-xs"
            disabled={loading}
            onClick={() => void loadMore(true)}
          >
            {loading ? (
              <>
                <Loader2 aria-hidden className="animate-spin" />
                {t("catalog.pagination.loading")}
              </>
            ) : failed && next === "auto" ? (
              t("common.retry")
            ) : (
              t("home.forYouMore")
            )}
          </Button>
        ) : null}
        {next === "done" && (
          <Link href="/shop" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full max-w-xs" })}>
            {t("nav.shopAll")}
          </Link>
        )}
      </div>
    </>
  )
}

export { ForYouMore }
