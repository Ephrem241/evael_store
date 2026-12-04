"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import Image, { getImageProps } from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, m } from "framer-motion"
import { Dialog as DialogPrimitive } from "radix-ui"
import { ArrowRight, Timer, XIcon } from "lucide-react"
import { cn } from "cn"

import { useT } from "@/lib/i18n/provider"
import {
  DEAL_POPUP_DELAY_MS,
  readDealPopupMemory,
  rememberDealPopupShown,
  shouldAutoOpenDealPopup,
} from "@/lib/deal-popup"
import { Button } from "@/components/ui/button"
import { countdownParts, useDealCountdown } from "@/components/home/deals-countdown"

// The homepage's "limited time deal" popup: the admin's promo copy
// (homepage_sections.promo, localized and with {maxDiscount} filled in by the
// page), a live countdown to the promo's real end, and a button to the deals.
//
// It never opens straight away: a few seconds after the homepage loads, once
// per browsing session (see lib/deal-popup.ts), and never while the shopper is
// typing or another dialog is open. After that, a small floating button
// reopens it. It is only rendered by the homepage, so it can't follow the
// shopper into product pages or checkout.
//
// Phones get a bottom sheet (a card resting just above the bottom edge);
// tablets and desktops a centred card. Radix supplies the dialog semantics,
// Escape, the focus trap and the page scroll lock; framer-motion (through the
// site's MotionProvider, which honours reduced motion) the open/close motion.
//
// When a fixed end date passes, the popup says the offer has ended, the
// floating button goes away, and the page is refreshed once so the server can
// send whatever promotion is current now (today's deals, or none).

const EASE_OUT = [0.22, 1, 0.36, 1] as const
const BANNER_INTERVAL_MS = 4500

// The existing Special Deals photograph (fallback when no custom banners are uploaded).
const DEFAULT_PHOTO_SRC = "/images/home/deals-kitchen.jpg"
const PHOTO_SIZES = "(min-width: 640px) 456px, calc(100vw - 48px)"

function isRemoteUrl(src: string): boolean {
  return src.startsWith("http://") || src.startsWith("https://")
}

// The photo only renders once the popup opens, so it would still be loading
// as the card appears. Fetch it a little before then (by the time the page's
// own images are done), with the same srcset the <Image> will ask for, so the
// browser picks the same file and it is in the cache.
function warmPhotos(srcs: string[]) {
  for (const src of srcs) {
    const img = new window.Image()
    if (isRemoteUrl(src)) {
      img.src = src
    } else {
      const { props } = getImageProps({ src, sizes: PHOTO_SIZES, alt: "", fill: true })
      if (props.sizes) img.sizes = props.sizes
      if (props.srcSet) img.srcset = props.srcSet
      img.src = props.src
    }
  }
}

interface DealPopupProps {
  eyebrow: string
  headline: string
  subtext: string
  ctaLabel: string
  ctaHref: string
  /** Admin-uploaded banner images; empty falls back to the default store photo. */
  images?: string[]
  /** The biggest discount currently on sale, for the floating button. */
  percent: number
  endsAt: string
  initialRemainingMs: number
  rolling: boolean
}

// Storage has no change event within the tab; the value is re-read each render.
const subscribeToNothing = () => () => {}

// Someone typing (the header search) or in another dialog is not interrupted.
function shopperIsBusy(): boolean {
  const el = document.activeElement
  const typing =
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement ||
    (el instanceof HTMLElement && el.isContentEditable)
  return typing || document.querySelector('[role="dialog"], [role="alertdialog"]') !== null
}

function DealPopup({
  eyebrow,
  headline,
  subtext,
  ctaLabel,
  ctaHref,
  images,
  percent,
  endsAt,
  initialRemainingMs,
  rolling,
}: DealPopupProps) {
  const t = useT()
  const router = useRouter()
  const remaining = useDealCountdown(endsAt, initialRemainingMs, rolling)
  const active = remaining > 0
  const hasCustomBanners = Boolean(images && images.length > 0)
  const slides = useMemo(() => (images && images.length > 0 ? images : [DEFAULT_PHOTO_SRC]), [images])

  const [open, setOpen] = useState(false)
  const [bannerIndex, setBannerIndex] = useState(0)
  const [bannerPaused, setBannerPaused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  // Shown already in this session (or very recently in another tab): the
  // floating button takes over from here. Read from storage on every render
  // (the server has none, so its HTML never has the button); `openedHere`
  // covers browsers where storage is unavailable.
  const [openedHere, setOpenedHere] = useState(false)
  const remembered = useSyncExternalStore(
    subscribeToNothing,
    () => !shouldAutoOpenDealPopup(readDealPopupMemory(), Date.now()),
    () => false
  )
  const seen = openedHere || remembered
  // Where focus goes back to on close (Radix only returns it to a Trigger).
  const openerRef = useRef<HTMLElement | null>(null)
  const activeRef = useRef(active)
  const slidesRef = useRef(slides)

  useEffect(() => {
    activeRef.current = active
  }, [active])

  useEffect(() => {
    slidesRef.current = slides
  }, [slides])

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => setReducedMotion(query.matches)
    update()
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [])

  useEffect(() => {
    if (!open || slides.length <= 1 || bannerPaused || reducedMotion) return
    const timer = setInterval(() => setBannerIndex((i) => (i + 1) % slides.length), BANNER_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [open, slides.length, bannerPaused, reducedMotion])

  // The one automatic opening.
  useEffect(() => {
    if (!shouldAutoOpenDealPopup(readDealPopupMemory(), Date.now())) return

    let timer: ReturnType<typeof setTimeout> | undefined
    let warmTimer: ReturnType<typeof setTimeout> | undefined
    const schedule = () => {
      clearTimeout(timer)
      timer = setTimeout(attempt, DEAL_POPUP_DELAY_MS)
      warmTimer ??= setTimeout(() => warmPhotos(slidesRef.current), DEAL_POPUP_DELAY_MS / 2)
    }
    const attempt = () => {
      if (!activeRef.current) return stop()
      if (document.visibilityState !== "visible") return // resumes on return
      if (shopperIsBusy()) return schedule()
      stop()
      rememberDealPopupShown(Date.now())
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setOpenedHere(true)
      setOpen(true)
    }
    // The wait only counts while the tab is in front: a tab opened in the
    // background gets its full delay once the shopper actually looks at it.
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") schedule()
      else clearTimeout(timer)
    }
    const stop = () => {
      clearTimeout(timer)
      clearTimeout(warmTimer)
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }

    document.addEventListener("visibilitychange", onVisibilityChange)
    if (document.visibilityState === "visible") schedule()
    return stop
  }, [])

  // A fixed end date has passed: ask the server (once per end date) for the
  // promotion that is current now. If there is one, it arrives as new props
  // and the countdown restarts; if not, the page stops rendering the popup.
  const refreshedFor = useRef<string | null>(null)
  useEffect(() => {
    if (active || rolling || refreshedFor.current === endsAt) return
    refreshedFor.current = endsAt
    router.refresh()
  }, [active, rolling, endsAt, router])

  const { days, hours, minutes, seconds } = countdownParts(remaining)
  const clock = [
    ...(days > 0 ? [{ value: days, label: t("home.deals.days") }] : []),
    { value: hours, label: t("home.deals.hours") },
    { value: minutes, label: t("home.deals.minutes") },
    { value: seconds, label: t("home.deals.seconds") },
  ]

  return (
    <>
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <AnimatePresence>
          {open && (
            <DialogPrimitive.Portal key="deal-popup" forceMount>
              <DialogPrimitive.Overlay forceMount asChild>
                <m.div
                  className="fixed inset-0 z-50 bg-black/50 supports-backdrop-filter:backdrop-blur-[3px]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                />
              </DialogPrimitive.Overlay>
              {/* Positions the card; lets clicks through to the overlay (which closes it). */}
              <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center pt-3 pr-[max(12px,env(safe-area-inset-right))] pb-[calc(12px+env(safe-area-inset-bottom))] pl-[max(12px,env(safe-area-inset-left))] sm:items-center sm:p-4">
                <DialogPrimitive.Content
                  forceMount
                  asChild
                  aria-modal="true"
                  onCloseAutoFocus={(event) => {
                    const opener = openerRef.current
                    if (opener?.isConnected && opener !== document.body) {
                      event.preventDefault()
                      opener.focus({ preventScroll: true })
                    }
                  }}
                >
                  <m.div
                    className="pointer-events-auto relative flex max-h-[75dvh] w-full flex-col overflow-y-auto overscroll-contain rounded-[1.75rem] bg-[linear-gradient(165deg,color-mix(in_srgb,var(--color-footer),var(--color-brand)_14%)_0%,var(--color-footer)_100%)] text-white shadow-(--shadow-popup) ring-1 ring-gold/25 outline-none sm:max-h-[min(600px,calc(100dvh-2rem))] sm:w-[480px]"
                    initial={{ opacity: 0, scale: 0.96, y: 16 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.18, ease: "easeIn" } }}
                    transition={{ duration: 0.3, ease: EASE_OUT }}
                  >
                    {/* First in the DOM so it is where focus lands on opening. */}
                    <DialogPrimitive.Close asChild>
                      <button
                        type="button"
                        className="absolute top-5 right-5 z-10 flex size-11 items-center justify-center rounded-full bg-charcoal/85 text-white ring-1 ring-white/20 backdrop-blur-sm transition-[background-color,scale] outline-none hover:bg-brand-deep focus-visible:ring-3 focus-visible:ring-gold active:scale-95"
                      >
                        <XIcon aria-hidden className="size-5" />
                        <span className="sr-only">{t("common.close")}</span>
                      </button>
                    </DialogPrimitive.Close>

                    <div
                      className="relative m-3 mb-0 aspect-[5/2] shrink-0 overflow-hidden rounded-[1.25rem] bg-charcoal sm:aspect-[21/10]"
                      onMouseEnter={() => setBannerPaused(true)}
                      onMouseLeave={() => setBannerPaused(false)}
                    >
                      {slides.map((src, i) => {
                        const activeSlide = i === bannerIndex % slides.length
                        return (
                          <Image
                            key={`${src}-${i}`}
                            src={src}
                            alt={hasCustomBanners ? (i === 0 ? headline : "") : t("home.deals.imageAlt")}
                            fill
                            sizes={PHOTO_SIZES}
                            unoptimized={isRemoteUrl(src)}
                            className={cn(
                              "object-cover transition-opacity duration-500",
                              hasCustomBanners ? "object-center" : "object-[45%_55%]",
                              activeSlide ? "opacity-100" : "pointer-events-none opacity-0",
                              !active && "grayscale"
                            )}
                          />
                        )
                      })}
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 bg-linear-to-t from-charcoal/75 via-charcoal/10 to-transparent"
                      />
                      {active && (
                        <p className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-charcoal/85 px-3 py-1 text-xs font-medium text-white ring-1 ring-gold/40">
                          <Timer aria-hidden className="size-3.5 text-gold" />
                          {t("home.deals.limitedTime")}
                        </p>
                      )}
                      {slides.length > 1 && (
                        <div className="absolute right-3 bottom-3 flex items-center gap-1 rounded-full bg-charcoal/75 px-2 py-1 ring-1 ring-white/15 backdrop-blur-xs">
                          {slides.map((src, i) => {
                            const selected = i === bannerIndex % slides.length
                            return (
                              <button
                                key={`${src}-dot-${i}`}
                                type="button"
                                onClick={() => setBannerIndex(i)}
                                aria-label={t("home.dealPopup.showBanner", { index: i + 1, total: slides.length })}
                                aria-current={selected ? "true" : undefined}
                                className="flex size-5 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-gold"
                              >
                                <span
                                  aria-hidden
                                  className={cn(
                                    "block h-1.5 rounded-full transition-[width,background-color]",
                                    selected ? "w-3.5 bg-gold" : "w-1.5 bg-white/50 hover:bg-white/80"
                                  )}
                                />
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    <div className="px-4 pt-4 pb-5 sm:px-7 sm:pb-5">
                      {active && (
                        <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-gold uppercase">{eyebrow}</p>
                      )}
                      <DialogPrimitive.Title className="font-display text-[1.75rem] leading-[1.1] font-bold tracking-tight sm:text-4xl">
                        {active ? headline : t("home.deals.ended")}
                      </DialogPrimitive.Title>
                      <DialogPrimitive.Description className="mt-2 text-sm leading-relaxed text-white/85 sm:text-base">
                        {active ? subtext : t("home.dealPopup.endedText")}
                      </DialogPrimitive.Description>

                      {active && (
                        // role="timer" is not announced on every tick (its live
                        // region is off by default); the label says what it counts.
                        <div role="timer" aria-label={t("home.deals.timeLeft")} className="mt-4 sm:mt-5">
                          <p className="text-xs font-medium text-white/80">{t("home.deals.endsIn")}</p>
                          <div className="mt-2 flex gap-1.5 sm:gap-2">
                            {clock.map((part) => (
                              <div
                                key={part.label}
                                className="flex flex-1 flex-col items-center rounded-xl bg-white/[0.07] py-2.5 ring-1 ring-gold/30 ring-inset"
                              >
                                <span className="text-xl leading-none font-semibold tabular-nums min-[380px]:text-2xl sm:text-[1.75rem]">
                                  {String(part.value).padStart(2, "0")}
                                </span>
                                <span className="mt-1.5 text-[10px] leading-none text-gold sm:text-[11px]">{part.label}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="mt-5 flex flex-col gap-1.5">
                        {active ? (
                          <>
                            <Button
                              size="lg"
                              asChild
                              className="w-full focus-visible:border-gold focus-visible:ring-gold/60"
                            >
                              <Link href={ctaHref} onClick={() => setOpen(false)}>
                                {ctaLabel}
                                <ArrowRight aria-hidden />
                              </Link>
                            </Button>
                            <DialogPrimitive.Close asChild>
                              <Button
                                size="lg"
                                variant="ghost"
                                className="w-full text-white hover:bg-white/10 hover:text-white focus-visible:border-gold focus-visible:ring-gold/60 active:bg-white/15"
                              >
                                {t("home.dealPopup.notNow")}
                              </Button>
                            </DialogPrimitive.Close>
                          </>
                        ) : (
                          <DialogPrimitive.Close asChild>
                            <Button
                              size="lg"
                              className="w-full focus-visible:border-gold focus-visible:ring-gold/60"
                            >
                              {t("common.close")}
                            </Button>
                          </DialogPrimitive.Close>
                        )}
                      </div>
                    </div>
                  </m.div>
                </DialogPrimitive.Content>
              </div>
            </DialogPrimitive.Portal>
          )}
        </AnimatePresence>
      </DialogPrimitive.Root>

      {/* Reopens the popup once it has been seen, while the deal lasts. Bottom
          left, since the assistant button holds the bottom right; on phones,
          above the bottom navigation, level with that button. mb-0 undoes the
          gap the homepage's `space-y-*` gives its children, which would lift it.
          It stays mounted (faded out) while the popup is open so focus can come
          back to it. */}
      <AnimatePresence>
        {seen && active && (
          <m.button
            key="deal-badge"
            type="button"
            aria-haspopup="dialog"
            aria-label={t("home.dealPopup.badgeLabel", { percent })}
            tabIndex={open ? -1 : undefined}
            onClick={(event) => {
              openerRef.current = event.currentTarget
              setOpen(true)
            }}
            className={cn(
              "fixed bottom-[calc(5.625rem+env(safe-area-inset-bottom))] left-[max(1rem,env(safe-area-inset-left))] z-30 mb-0 flex h-11 items-center gap-1.5 rounded-full bg-brand-strong pr-4 pl-3.5 text-sm font-semibold text-white shadow-lift ring-1 ring-gold/50 transition-colors outline-none hover:bg-brand-deep focus-visible:ring-3 focus-visible:ring-gold active:bg-brand-deep lg:bottom-6 lg:left-6",
              open && "pointer-events-none"
            )}
            initial={{ opacity: 0, y: 12, scale: 0.9 }}
            animate={open ? { opacity: 0, y: 0, scale: 0.9 } : { opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            whileTap={{ scale: 0.95 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
          >
            <Timer aria-hidden className="size-4" />
            {t("home.dealPopup.badge", { percent })}
          </m.button>
        )}
      </AnimatePresence>
    </>
  )
}

export { DealPopup }
