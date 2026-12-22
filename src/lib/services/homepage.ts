import { pickLocale } from "@/lib/i18n/content"
import type { Locale } from "@/lib/i18n/config"

// Homepage content (spec Section 33): one hero + one promo banner, stored as
// two keyed rows in `homepage_sections` (a deliberate match for Phase 11's
// "exactly one hero, one promo slot" design — not a general CMS). The promo
// row also carries the images of the Big Savings banner and the Flash Deals
// panel, so no new table or row is needed for them.
//
// Every visible text exists in English (`headline`) and Amharic
// (`headline_am`) inside the row's JSON; links and banner images are shared.
// A missing Amharic value falls back to the English one, field by field.

export interface HomepageSettings {
  heroHeadline: string
  heroHeadlineAm: string
  heroSubtext: string
  heroSubtextAm: string
  heroCtaLabel: string
  heroCtaLabelAm: string
  heroCtaHref: string
  heroSecondaryCtaLabel: string
  heroSecondaryCtaLabelAm: string
  heroSecondaryCtaHref: string
  promoEyebrow: string
  promoEyebrowAm: string
  promoHeadline: string
  promoHeadlineAm: string
  promoSubtext: string
  promoSubtextAm: string
  promoCtaLabel: string
  promoCtaLabelAm: string
  promoCtaHref: string
  /**
   * When the special deal ends, as an ISO date-time ("" = no end date). While
   * it is in the future the homepage counts down to it; otherwise the banner
   * counts down to the end of the day in Addis Ababa ("Today's Special Deals").
   */
  promoEndsAt: string
  /**
   * Custom banner image URLs for the discount popup (stored in the `banners`
   * bucket). Empty means the popup falls back to the default store photo.
   */
  promoImages: string[]
  /**
   * The hero slideshow's photos (stored in the `banners` bucket), in order.
   * Empty means the built-in store photos.
   */
  heroImages: string[]
  /** The "Big Savings" banner's photo; "" means the built-in one. */
  savingsImage: string
  /**
   * Banner images shown at the top of the homepage's Flash Deals panel, in
   * order. Empty means the panel shows only its products.
   */
  flashImages: string[]
  /*
   * The banners' other words (Admin → Homepage). Each one is optional: ""
   * means the storefront shows its built-in, translated text (home.* in the
   * dictionaries), so an untouched shop reads exactly as before.
   */
  /** The small line over the hero headline (desktop). */
  heroEyebrow: string
  heroEyebrowAm: string
  /** The handwritten note over the hero photo (desktop). */
  heroFlourish: string
  heroFlourishAm: string
  /** The Big Savings banner's headline, its small line and its button. */
  savingsTitle: string
  savingsTitleAm: string
  savingsText: string
  savingsTextAm: string
  savingsCtaLabel: string
  savingsCtaLabelAm: string
  /** Where the Big Savings button goes; "" means /deals. */
  savingsCtaHref: string
  /** The Flash Deals section's heading and its line. */
  flashTitle: string
  flashTitleAm: string
  flashSubtitle: string
  flashSubtitleAm: string
}

/** How many images the admin may give each banner. */
export const BANNER_IMAGE_LIMITS = { hero: 5, promo: 5, savings: 1, flash: 3 } as const

// Only used if the rows are missing entirely (never on a properly migrated
// project — 0005 seeds both), so the storefront can't render blank.
//
// A newline in the headline is a deliberate line break (the hero shows it, and
// draws the last line in gold). Matches migration 0025.
// `{maxDiscount}` in the promo texts is replaced with the biggest discount
// among the products actually on sale (see fillDealTokens), so the banner can
// never promise a bigger discount than exists.
export const DEFAULT_HOMEPAGE_SETTINGS: HomepageSettings = {
  heroHeadline: "Modern Shopping.\nMade for Ethiopia.",
  heroHeadlineAm: "ዘመናዊ ግብይት።\nለኢትዮጵያ የተሰራ።",
  heroSubtext: "Discover fashion, electronics, beauty, home essentials and more — all in one place.",
  heroSubtextAm: "ፋሽን፣ ኤሌክትሮኒክስ፣ የውበት ምርቶች፣ የቤት ቁሳቁሶች እና ሌሎችንም — ሁሉንም በአንድ ቦታ ያግኙ።",
  heroCtaLabel: "Shop Now",
  heroCtaLabelAm: "አሁን ይግዙ",
  heroCtaHref: "/shop",
  heroSecondaryCtaLabel: "Explore Deals",
  heroSecondaryCtaLabelAm: "ቅናሾችን ያስሱ",
  heroSecondaryCtaHref: "/deals",
  promoEyebrow: "Today's Special Deals",
  promoEyebrowAm: "የዛሬ ልዩ ቅናሾች",
  promoHeadline: "Up to {maxDiscount}% Off",
  promoHeadlineAm: "እስከ {maxDiscount}% ቅናሽ",
  promoSubtext: "On selected home, kitchen, and lifestyle products.",
  promoSubtextAm: "በተመረጡ የቤት፣ የወጥ ቤት እና የአኗኗር ዘይቤ ምርቶች ላይ።",
  promoCtaLabel: "Shop Deals",
  promoCtaLabelAm: "ቅናሾችን ይግዙ",
  promoCtaHref: "/deals",
  promoEndsAt: "",
  promoImages: [],
  heroImages: [],
  savingsImage: "",
  flashImages: [],
  heroEyebrow: "",
  heroEyebrowAm: "",
  heroFlourish: "",
  heroFlourishAm: "",
  savingsTitle: "",
  savingsTitleAm: "",
  savingsText: "",
  savingsTextAm: "",
  savingsCtaLabel: "",
  savingsCtaLabelAm: "",
  savingsCtaHref: "",
  flashTitle: "",
  flashTitleAm: "",
  flashSubtitle: "",
  flashSubtitleAm: "",
}

/**
 * The optional banner texts: stored only when the admin filled them in, and
 * read back as "" (the built-in text) when absent.
 */
const OPTIONAL_KEYS = new Set([
  "hero_eyebrow",
  "hero_eyebrow_am",
  "flourish",
  "flourish_am",
  "savings_title",
  "savings_title_am",
  "savings_text",
  "savings_text_am",
  "savings_cta_label",
  "savings_cta_label_am",
  "savings_cta_href",
  "flash_title",
  "flash_title_am",
  "flash_subtitle",
  "flash_subtitle_am",
])

export type HomepageContentValue = string | string[] | undefined

export interface HomepageSectionRow {
  section_key: "hero" | "promo"
  content: Record<string, HomepageContentValue>
}

function readString(value: HomepageContentValue, fallback: string): string {
  return typeof value === "string" ? value : fallback
}

// A list of image URLs, blanks dropped and cut to `max`.
function readUrls(value: HomepageContentValue, max: number): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((url): url is string => typeof url === "string" && url.trim() !== "")
    .map((url) => url.trim())
    .slice(0, max)
}

function readImages(promo: Record<string, HomepageContentValue>): string[] {
  if (Array.isArray(promo.images)) return readUrls(promo.images, BANNER_IMAGE_LIMITS.promo)
  if (typeof promo.image_url === "string" && promo.image_url.trim() !== "") {
    return [promo.image_url.trim()]
  }
  return []
}

export function settingsFromSections(rows: HomepageSectionRow[]): HomepageSettings {
  const hero = rows.find((r) => r.section_key === "hero")?.content ?? {}
  const promo = rows.find((r) => r.section_key === "promo")?.content ?? {}
  const d = DEFAULT_HOMEPAGE_SETTINGS

  return {
    heroHeadline: readString(hero.headline, d.heroHeadline),
    heroHeadlineAm: readString(hero.headline_am, ""),
    heroSubtext: readString(hero.subtext, d.heroSubtext),
    heroSubtextAm: readString(hero.subtext_am, ""),
    heroCtaLabel: readString(hero.cta_label, d.heroCtaLabel),
    heroCtaLabelAm: readString(hero.cta_label_am, ""),
    heroCtaHref: readString(hero.cta_href, d.heroCtaHref),
    heroSecondaryCtaLabel: readString(hero.secondary_cta_label, d.heroSecondaryCtaLabel),
    heroSecondaryCtaLabelAm: readString(hero.secondary_cta_label_am, ""),
    heroSecondaryCtaHref: readString(hero.secondary_cta_href, d.heroSecondaryCtaHref),
    promoEyebrow: readString(promo.eyebrow, d.promoEyebrow),
    promoEyebrowAm: readString(promo.eyebrow_am, ""),
    promoHeadline: readString(promo.headline, d.promoHeadline),
    promoHeadlineAm: readString(promo.headline_am, ""),
    promoSubtext: readString(promo.subtext, d.promoSubtext),
    promoSubtextAm: readString(promo.subtext_am, ""),
    promoCtaLabel: readString(promo.cta_label, d.promoCtaLabel),
    promoCtaLabelAm: readString(promo.cta_label_am, ""),
    promoCtaHref: readString(promo.cta_href, d.promoCtaHref),
    promoEndsAt: readString(promo.ends_at, ""),
    promoImages: readImages(promo),
    heroImages: readUrls(hero.images, BANNER_IMAGE_LIMITS.hero),
    savingsImage: readString(promo.savings_image, "").trim(),
    flashImages: readUrls(promo.flash_images, BANNER_IMAGE_LIMITS.flash),
    heroEyebrow: readString(hero.hero_eyebrow, ""),
    heroEyebrowAm: readString(hero.hero_eyebrow_am, ""),
    heroFlourish: readString(hero.flourish, ""),
    heroFlourishAm: readString(hero.flourish_am, ""),
    savingsTitle: readString(promo.savings_title, ""),
    savingsTitleAm: readString(promo.savings_title_am, ""),
    savingsText: readString(promo.savings_text, ""),
    savingsTextAm: readString(promo.savings_text_am, ""),
    savingsCtaLabel: readString(promo.savings_cta_label, ""),
    savingsCtaLabelAm: readString(promo.savings_cta_label_am, ""),
    savingsCtaHref: readString(promo.savings_cta_href, ""),
    flashTitle: readString(promo.flash_title, ""),
    flashTitleAm: readString(promo.flash_title_am, ""),
    flashSubtitle: readString(promo.flash_subtitle, ""),
    flashSubtitleAm: readString(promo.flash_subtitle_am, ""),
  }
}

// An empty Amharic field is stored as "no key" rather than "": absence is the
// one representation of "not translated" (the storefront treats both the same,
// but a stray empty string would also block a later data migration from
// filling the value in).
function withoutEmpty(content: Record<string, HomepageContentValue>): Record<string, HomepageContentValue> {
  return Object.fromEntries(
    Object.entries(content).filter(([key, value]) => {
      if (value === undefined) return false
      if (Array.isArray(value)) return value.length > 0
      if (typeof value === "string" && OPTIONAL_KEYS.has(key) && value.trim() === "") return false
      return !((key.endsWith("_am") || key === "ends_at" || key === "savings_image") && value === "")
    })
  )
}

export function sectionsFromSettings(s: HomepageSettings): HomepageSectionRow[] {
  const clean = (urls: string[], max: number) => urls.map((url) => url.trim()).filter(Boolean).slice(0, max)
  return [
    {
      section_key: "hero",
      content: withoutEmpty({
        headline: s.heroHeadline,
        headline_am: s.heroHeadlineAm,
        subtext: s.heroSubtext,
        subtext_am: s.heroSubtextAm,
        cta_label: s.heroCtaLabel,
        cta_label_am: s.heroCtaLabelAm,
        cta_href: s.heroCtaHref,
        secondary_cta_label: s.heroSecondaryCtaLabel,
        secondary_cta_label_am: s.heroSecondaryCtaLabelAm,
        secondary_cta_href: s.heroSecondaryCtaHref,
        images: clean(s.heroImages, BANNER_IMAGE_LIMITS.hero),
        hero_eyebrow: s.heroEyebrow,
        hero_eyebrow_am: s.heroEyebrowAm,
        flourish: s.heroFlourish,
        flourish_am: s.heroFlourishAm,
      }),
    },
    {
      section_key: "promo",
      content: withoutEmpty({
        eyebrow: s.promoEyebrow,
        eyebrow_am: s.promoEyebrowAm,
        headline: s.promoHeadline,
        headline_am: s.promoHeadlineAm,
        subtext: s.promoSubtext,
        subtext_am: s.promoSubtextAm,
        cta_label: s.promoCtaLabel,
        cta_label_am: s.promoCtaLabelAm,
        cta_href: s.promoCtaHref,
        ends_at: s.promoEndsAt,
        images: clean(s.promoImages, BANNER_IMAGE_LIMITS.promo),
        savings_image: s.savingsImage.trim(),
        flash_images: clean(s.flashImages, BANNER_IMAGE_LIMITS.flash),
        savings_title: s.savingsTitle,
        savings_title_am: s.savingsTitleAm,
        savings_text: s.savingsText,
        savings_text_am: s.savingsTextAm,
        savings_cta_label: s.savingsCtaLabel,
        savings_cta_label_am: s.savingsCtaLabelAm,
        savings_cta_href: s.savingsCtaHref,
        flash_title: s.flashTitle,
        flash_title_am: s.flashTitleAm,
        flash_subtitle: s.flashSubtitle,
        flash_subtitle_am: s.flashSubtitleAm,
      }),
    },
  ]
}

// Milliseconds from now until the promo's end date; 0 when there is no (valid)
// end date or it has passed. Read on the server for each request — the page is
// rendered per visitor, so "now" is genuinely the time of the request — and
// kept in a plain function rather than in the component so the render itself
// stays free of clock reads.
export function remainingUntil(endsAtIso: string): number {
  const end = endsAtIso ? Date.parse(endsAtIso) : NaN
  return Number.isNaN(end) ? 0 : Math.max(0, end - Date.now())
}

// Ethiopia is UTC+3 all year (no daylight saving), so "midnight in Addis
// Ababa" is a fixed offset from UTC.
const ADDIS_OFFSET_MS = 3 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** The next midnight in Addis Ababa, as an ISO date-time: when "today's" deals end. */
export function endOfDayInAddis(now: number = Date.now()): string {
  const addisNow = now + ADDIS_OFFSET_MS
  const nextAddisMidnight = (Math.floor(addisNow / DAY_MS) + 1) * DAY_MS
  return new Date(nextAddisMidnight - ADDIS_OFFSET_MS).toISOString()
}

// What the Special Deals countdown runs to — the props of DealsCountdown: the
// admin's end date while it is still in the future; otherwise midnight in
// Addis Ababa, the end of "today's" deals, rolling on to the next midnight
// when it gets there. Shared by the desktop banner and the phone carousel's
// deals slide, so the two can never disagree.
export function dealsCountdown(s: HomepageSettings): { endsAt: string; initialRemainingMs: number; rolling: boolean } {
  const hasEndDate = remainingUntil(s.promoEndsAt) > 0
  const endsAt = hasEndDate ? s.promoEndsAt : endOfDayInAddis()
  return { endsAt, initialRemainingMs: remainingUntil(endsAt), rolling: !hasEndDate }
}

// Replaces `{maxDiscount}` in the promo headline and subtext with the real
// figure (a whole percent) — see DEFAULT_HOMEPAGE_SETTINGS.
export function fillDealTokens(s: HomepageSettings, maxDiscountPercent: number): HomepageSettings {
  const fill = (text: string) => text.replaceAll("{maxDiscount}", String(maxDiscountPercent))
  return { ...s, promoHeadline: fill(s.promoHeadline), promoSubtext: fill(s.promoSubtext) }
}

// Every banner button draws its own arrow icon, so an arrow the admin typed
// at the end of a label ("Shop Christmas Deals →") would show twice.
const TRAILING_ARROWS = /(\s*(→|->|⟶|➜|➔|»|›|>))+\s*$/u

/** A button label without the arrow(s) typed at its end. */
export function buttonLabel(label: string): string {
  return label.replace(TRAILING_ARROWS, "").trim()
}

// The copy the storefront should show right now: the English fields hold the
// text for the visitor's language, so Hero and PromoBanner stay language-blind.
// The optional banner texts stay "" when neither language was filled in, so
// the components fall back to their built-in text.
export function localizeHomepage(s: HomepageSettings, locale: Locale): HomepageSettings {
  const pick = (en: string, am: string) => pickLocale(locale, en, am).trim()
  return {
    ...s,
    heroHeadline: pickLocale(locale, s.heroHeadline, s.heroHeadlineAm),
    heroSubtext: pickLocale(locale, s.heroSubtext, s.heroSubtextAm),
    heroCtaLabel: buttonLabel(pickLocale(locale, s.heroCtaLabel, s.heroCtaLabelAm)),
    heroSecondaryCtaLabel: buttonLabel(pickLocale(locale, s.heroSecondaryCtaLabel, s.heroSecondaryCtaLabelAm)),
    promoEyebrow: pickLocale(locale, s.promoEyebrow, s.promoEyebrowAm),
    promoHeadline: pickLocale(locale, s.promoHeadline, s.promoHeadlineAm),
    promoSubtext: pickLocale(locale, s.promoSubtext, s.promoSubtextAm),
    promoCtaLabel: buttonLabel(pickLocale(locale, s.promoCtaLabel, s.promoCtaLabelAm)),
    heroEyebrow: pick(s.heroEyebrow, s.heroEyebrowAm),
    heroFlourish: pick(s.heroFlourish, s.heroFlourishAm),
    savingsTitle: pick(s.savingsTitle, s.savingsTitleAm),
    savingsText: pick(s.savingsText, s.savingsTextAm),
    savingsCtaLabel: buttonLabel(pick(s.savingsCtaLabel, s.savingsCtaLabelAm)),
    savingsCtaHref: s.savingsCtaHref.trim(),
    flashTitle: pick(s.flashTitle, s.flashTitleAm),
    flashSubtitle: pick(s.flashSubtitle, s.flashSubtitleAm),
  }
}

/**
 * How big the hero headline is drawn. The design's headline is two short
 * lines ("Modern Shopping. / Made for Ethiopia."); a long line at that size
 * fills three or four lines on desktop and spills out of the phone card, so
 * a long headline is drawn a size smaller. Capitals are wider than small
 * letters, so they count for more.
 */
export type HeadlineSize = "regular" | "long"

export function headlineSize(lines: string[]): HeadlineSize {
  const width = (line: string) =>
    [...line.trim()].reduce((sum, ch) => sum + (ch !== ch.toLowerCase() ? 1.3 : 1), 0)
  return lines.some((line) => width(line) > 20) ? "long" : "regular"
}
