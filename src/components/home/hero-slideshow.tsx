"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Pause, Play } from "lucide-react"
import { cn } from "cn"

import { useT } from "@/lib/i18n/provider"
import { Container } from "@/components/layout/container"
import { RemoteProductImage } from "@/components/product/remote-product-image"

const INTERVAL_MS = 6000
const SWIPE_PX = 40
const PREPARE_MS = 3000

export interface HeroPhoto {
  src: string
  /** CSS object-position: where the subject is, so phones keep it in frame. */
  position: string
}

// The hero's photographs behind the (server-rendered) copy: they cross-fade
// every 6 seconds. The words and buttons never change — only the picture —
// so the photos are decorative (empty alt).
//
// Desktop: full-bleed, at least 480px tall, right under the header. Phones and
// tablets: a rounded card inset on a band of the header's burgundy, so the
// header seems to carry on behind it. The card (2.15:1) is wider than the
// photos, so each is seen across its whole width — the cream wall on the left
// for the words, the subject on the right — and only trimmed top and bottom.
//
// Stops while the pointer is over the hero or focus is inside it, for good
// once the shopper presses pause (WCAG 2.2.2), and never starts for anyone
// whose system asks for reduced motion. On touch screens a swipe moves to the
// next or previous photo. The dots (bottom left under the text on desktop,
// bottom centre on phones) jump to a photo. The first photo loads on its own.
// Each of the others is fetched PREPARE_MS before its turn, so a shopper who
// scrolls straight on never downloads them; all of them as soon as someone
// points at, touches or tabs into the hero, since they may be about to jump.
function HeroSlideshow({
  photos,
  labelledBy,
  flourish,
  children,
}: {
  photos: HeroPhoto[]
  labelledBy: string
  /** The handwritten note over the photo (decorative, desktop only). */
  flourish: string
  children: ReactNode
}) {
  const t = useT()
  const [index, setIndex] = useState(0)
  // How many photos, from the first on, may be on the page.
  const [allowed, setAllowed] = useState(1)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [stopped, setStopped] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const touchStart = useRef<number | null>(null)
  const many = photos.length > 1

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => setReducedMotion(query.matches)
    update()
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [])

  const playing = many && !stopped && !reducedMotion && !hovered && !focused

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => setIndex((i) => (i + 1) % photos.length), INTERVAL_MS)
    return () => clearInterval(timer)
  }, [playing, photos.length])

  useEffect(() => {
    if (!playing || allowed >= photos.length) return
    const timer = setTimeout(() => setAllowed(index + 2), INTERVAL_MS - PREPARE_MS)
    return () => clearTimeout(timer)
  }, [playing, allowed, index, photos.length])
  const loadAll = () => setAllowed(photos.length)

  const go = (step: 1 | -1) => setIndex((i) => (i + step + photos.length) % photos.length)

  return (
    <section
      aria-labelledby={labelledBy}
      onMouseEnter={() => {
        setHovered(true)
        loadAll()
      }}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => {
        setFocused(true)
        loadAll()
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
      }}
      onTouchStart={(event) => {
        loadAll()
        touchStart.current = event.touches[0]?.clientX ?? null
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current
        const end = event.changedTouches[0]?.clientX
        touchStart.current = null
        if (!many || start == null || end == null || Math.abs(end - start) < SWIPE_PX) return
        go(end < start ? 1 : -1)
      }}
      // The band's sides match Container's, so the card lines up with the page.
      className="relative left-1/2 w-screen -translate-x-1/2 bg-brand-deep pt-1 pr-[max(1rem,env(safe-area-inset-right))] pb-4 pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] lg:bg-background lg:p-0"
    >
      <div className="relative isolate flex min-h-[calc((100vw-2rem)/2.15)] items-center sm:min-h-[calc((100vw-3rem)/2.15)] overflow-hidden rounded-xl bg-background lg:aspect-auto lg:min-h-[480px] lg:rounded-none">
        {photos.map((photo, i) => (i < allowed || i === index) && (
          <RemoteProductImage
            key={photo.src}
            src={photo.src}
            alt=""
            sizes="100vw"
            preload={i === 0}
            style={{ objectPosition: photo.position }}
            className={cn(
              "-z-20 transition-opacity duration-500 ease-in-out",
              i === index ? "opacity-100" : "opacity-0"
            )}
          />
        ))}
        {/* The cream rises from the left, so the words always sit on the page colour. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-r from-background/90 from-25% via-background/50 via-45% to-transparent to-58% lg:from-background lg:via-background/70 lg:via-40% lg:to-60%"
        />
        <p
          aria-hidden
          className="pointer-events-none absolute top-10 right-[7%] hidden -rotate-6 font-script text-[2rem] leading-tight font-semibold text-brand-deep lg:block"
        >
          {flourish}
        </p>

        <Container className="pt-3 pb-7 lg:py-14">{children}</Container>

        {many && (
          <Container className="absolute inset-x-0 bottom-0.5 flex items-center justify-center gap-0.5 lg:bottom-6 lg:justify-start lg:gap-1">
            {photos.map((photo, i) => (
              <button
                key={photo.src}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={t("home.hero.showPhoto", { index: i + 1, total: photos.length })}
                aria-current={i === index ? "true" : undefined}
                className="group flex size-6 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden
                  className={cn(
                    "block h-1.5 rounded-full transition-[width,background-color] duration-300 lg:h-2",
                    i === index ? "w-4 bg-brand lg:w-5" : "w-1.5 bg-charcoal/25 group-hover:bg-charcoal/45 lg:w-2"
                  )}
                />
              </button>
            ))}
            {!reducedMotion && (
              <button
                type="button"
                onClick={() => setStopped((value) => !value)}
                aria-label={stopped ? t("home.hero.play") : t("home.hero.pause")}
                className="flex size-6 items-center justify-center rounded-full text-charcoal/60 outline-none hover:text-charcoal focus-visible:ring-2 focus-visible:ring-ring lg:ml-1"
              >
                {stopped ? <Play aria-hidden className="size-3" /> : <Pause aria-hidden className="size-3" />}
              </button>
            )}
          </Container>
        )}
      </div>
    </section>
  )
}

export { HeroSlideshow }
