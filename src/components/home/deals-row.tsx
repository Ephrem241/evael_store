import { ArrowRight, Zap } from "lucide-react"
import { cn } from "cn"

import { getT } from "@/lib/i18n/server"
import type { ProductSummary } from "@/lib/services/catalog"
import { RemoteProductImage } from "@/components/product/remote-product-image"
import { ProductCard } from "@/components/product/product-card"
import { Reveal } from "@/components/motion/reveal"
import { Button } from "@/components/ui/button"
import { DealsCountdown } from "@/components/home/deals-countdown"
import { DealsRowMore } from "@/components/home/deals-row-more"
import { FIRST_CARDS } from "@/components/home/feed-grid"
import { ProductRail } from "@/components/home/product-rail"
import { IntentLink as Link } from "@/components/ui/intent-link"

// Phones and tablets: a fixed share of the width, so the last card peeks out
// (the cue that the row scrolls). Desktop: four across plus a peek of the fifth.
const ITEM_WIDTH = "w-[44%] sm:w-[31%] lg:w-[calc((100%-3rem)/4.3)]"
// The photo itself: the item less the card's border and the photo's padding.
const CARD_SIZES = "(min-width: 1024px) 180px, (min-width: 640px) calc(31vw - 50px), calc(44vw - 54px)"
const RAIL_ID = "deals-rail"

// The homepage's Flash Deals: a deep burgundy panel. On the left (above, on
// phones and tablets): a red bolt, "FLASH DEALS" in gold capitals, its line,
// the countdown (only for a real, admin-set end date) and a gold "View All
// Deals" button; on the right a row of compact white product cards.
//
// Above both, the admin's Flash Deals banners (Admin → Homepage), when there
// are any: wide 3:1 pictures, together one link to the deals page. Phones
// stack them; wider screens put two (from 640px) or three (from 1024px) side
// by side. The pictures are the admin's artwork, so they carry no alt text of
// their own; the link is named in words.
//
// The heading and its line are the admin's (Admin → Homepage) when set;
// empty means the built-in text.
async function DealsRow({
  products,
  countdown,
  images = [],
  title: customTitle = "",
  subtitle: customSubtitle = "",
}: {
  products: ProductSummary[]
  countdown?: { endsAt: string; initialRemainingMs: number }
  images?: string[]
  title?: string
  subtitle?: string
}) {
  if (products.length === 0) return null
  const t = await getT()
  const title = customTitle || t("home.flashTitle")
  const subtitle = customSubtitle || t("home.flashSubtitle")
  const columns = images.length >= 3 ? "lg:grid-cols-3" : images.length === 2 ? "sm:grid-cols-2" : ""
  const imageSizes =
    images.length >= 3
      ? "(min-width: 1280px) 390px, (min-width: 1024px) 31vw, 100vw"
      : images.length === 2
        ? "(min-width: 1280px) 600px, (min-width: 640px) 48vw, 100vw"
        : "(min-width: 1280px) 1200px, 100vw"

  return (
    <Reveal>
      <section
        aria-labelledby="deals-row-heading"
        className="grid grid-cols-1 gap-5 rounded-hero bg-brand-deepest p-4 sm:p-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-center lg:gap-8"
      >
        {images.length > 0 && (
          <Link
            href="/deals"
            aria-label={t("home.flashBanners")}
            className={cn(
              "grid grid-cols-1 gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-brand-deepest lg:col-span-2",
              columns
            )}
          >
            {images.map((src) => (
              <span key={src} className="relative block aspect-[3/1] overflow-hidden rounded-xl bg-brand-deep">
                <RemoteProductImage
                  src={src}
                  alt=""
                  sizes={imageSizes}
                  className="transition-transform duration-300 hover:scale-[1.02] motion-reduce:transition-none motion-reduce:hover:scale-100"
                />
              </span>
            ))}
          </Link>
        )}
        <div className="space-y-4 text-white lg:space-y-5">
          <div className="space-y-1.5">
            <h2 id="deals-row-heading" className="flex items-center gap-2 text-xl font-extrabold tracking-wide text-gold uppercase">
              <Zap aria-hidden className="size-6 shrink-0 fill-sale text-sale" />
              {title}
            </h2>
            <p className="text-sm text-white/90">{subtitle}</p>
          </div>
          {countdown && <DealsCountdown {...countdown} />}
          <Button variant="gold" asChild>
            <Link href="/deals">
              {t("home.flashViewAll")}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
        <ProductRail
          id={RAIL_ID}
          label={t("home.carousel.rail", { title })}
          itemClassName={ITEM_WIDTH}
          bleed={false}
          items={products.slice(0, FIRST_CARDS).map((product) => ({
            key: product.id,
            node: <ProductCard product={product} t={t} sizes={CARD_SIZES} density="compact" className="h-full shadow-none" />,
          }))}
        >
          {products.length > FIRST_CARDS && (
            <DealsRowMore products={products.slice(FIRST_CARDS)} itemClassName={ITEM_WIDTH} sizes={CARD_SIZES} />
          )}
        </ProductRail>
      </section>
    </Reveal>
  )
}

export { DealsRow }
