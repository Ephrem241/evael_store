import { afterEach, describe, expect, it, vi } from "vitest"

import {
  BANNER_IMAGE_LIMITS,
  buttonLabel,
  headlineSize,
  DEFAULT_HOMEPAGE_SETTINGS,
  dealsCountdown,
  endOfDayInAddis,
  fillDealTokens,
  localizeHomepage,
  remainingUntil,
  sectionsFromSettings,
  settingsFromSections,
} from "@/lib/services/homepage"

afterEach(() => {
  vi.useRealTimers()
})

describe("endOfDayInAddis", () => {
  // Addis Ababa is UTC+3 all year, so its midnight is 21:00 UTC the day before.
  it("is the next midnight in Addis Ababa, expressed in UTC", () => {
    expect(endOfDayInAddis(Date.UTC(2026, 8, 24, 12, 0, 0))).toBe("2026-09-24T21:00:00.000Z") // noon UTC = 15:00 in Addis
  })

  it("rolls over to the following day once it is already past 21:00 UTC", () => {
    // 22:00 UTC is 01:00 the next day in Addis, so the next midnight there is a day later
    expect(endOfDayInAddis(Date.UTC(2026, 8, 24, 22, 0, 0))).toBe("2026-09-25T21:00:00.000Z")
  })

  it("moves to the next midnight exactly at midnight Addis time", () => {
    expect(endOfDayInAddis(Date.UTC(2026, 8, 24, 21, 0, 0))).toBe("2026-09-25T21:00:00.000Z")
    expect(endOfDayInAddis(Date.UTC(2026, 8, 24, 20, 59, 59))).toBe("2026-09-24T21:00:00.000Z")
  })

  it("is always in the future and less than a day away", () => {
    for (const hour of [0, 5, 11, 18, 20, 21, 23]) {
      const now = Date.UTC(2026, 0, 15, hour, 30, 0)
      const ms = Date.parse(endOfDayInAddis(now)) - now
      expect(ms).toBeGreaterThan(0)
      expect(ms).toBeLessThanOrEqual(24 * 60 * 60 * 1000)
    }
  })

  it("uses the current time by default", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-24T12:00:00.000Z"))
    expect(endOfDayInAddis()).toBe("2026-09-24T21:00:00.000Z")
  })
})

describe("remainingUntil", () => {
  it("counts the milliseconds left", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-24T12:00:00.000Z"))
    expect(remainingUntil("2026-09-24T12:00:10.000Z")).toBe(10_000)
  })

  it("is zero once the date has passed, or when there is no usable date", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-24T12:00:00.000Z"))
    expect(remainingUntil("2026-09-24T11:00:00.000Z")).toBe(0)
    expect(remainingUntil("")).toBe(0)
    expect(remainingUntil("not a date")).toBe(0)
  })
})

describe("dealsCountdown", () => {
  it("runs to the admin's end date while it is still ahead, without rolling", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-24T12:00:00.000Z"))
    const settings = { ...DEFAULT_HOMEPAGE_SETTINGS, promoEndsAt: "2026-09-30T09:00:00.000Z" }
    expect(dealsCountdown(settings)).toEqual({
      endsAt: "2026-09-30T09:00:00.000Z",
      initialRemainingMs: Date.parse("2026-09-30T09:00:00.000Z") - Date.parse("2026-09-24T12:00:00.000Z"),
      rolling: false,
    })
  })

  it("runs to midnight in Addis Ababa, rolling, when the end date is missing or past", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-24T12:00:00.000Z"))
    for (const promoEndsAt of ["", "2026-09-20T09:00:00.000Z", "not a date"]) {
      expect(dealsCountdown({ ...DEFAULT_HOMEPAGE_SETTINGS, promoEndsAt })).toEqual({
        endsAt: "2026-09-24T21:00:00.000Z",
        initialRemainingMs: 9 * 60 * 60 * 1000,
        rolling: true,
      })
    }
  })
})

describe("fillDealTokens", () => {
  it("puts the biggest discount into the promo headline and subtext", () => {
    const settings = { ...DEFAULT_HOMEPAGE_SETTINGS, promoHeadline: "Up to {maxDiscount}% Off", promoSubtext: "Save {maxDiscount}% today, {maxDiscount}!" }
    const filled = fillDealTokens(settings, 30)
    expect(filled.promoHeadline).toBe("Up to 30% Off")
    expect(filled.promoSubtext).toBe("Save 30% today, 30!")
  })

  it("leaves text without the token, and everything else, untouched", () => {
    const filled = fillDealTokens({ ...DEFAULT_HOMEPAGE_SETTINGS, promoHeadline: "Big sale" }, 30)
    expect(filled.promoHeadline).toBe("Big sale")
    expect(filled.heroHeadline).toBe(DEFAULT_HOMEPAGE_SETTINGS.heroHeadline)
  })
})

describe("localizeHomepage", () => {
  const settings = { ...DEFAULT_HOMEPAGE_SETTINGS, heroHeadline: "Hello", heroHeadlineAm: "ሰላም", heroSubtext: "Sub", heroSubtextAm: "" }

  it("shows English fields in English", () => {
    expect(localizeHomepage(settings, "en").heroHeadline).toBe("Hello")
  })

  it("shows the Amharic field in Amharic, field by field, falling back to English where it is empty", () => {
    const am = localizeHomepage(settings, "am")
    expect(am.heroHeadline).toBe("ሰላም")
    expect(am.heroSubtext).toBe("Sub") // no Amharic entered
  })
})

describe("homepage settings <-> stored sections", () => {
  it("round-trips through the two database rows", () => {
    const custom = { ...DEFAULT_HOMEPAGE_SETTINGS, heroHeadline: "A different headline", promoCtaLabelAm: "ቅናሾች" }
    expect(settingsFromSections(sectionsFromSettings(custom))).toEqual(custom)
  })

  it("falls back to the default English copy and links when the rows are missing", () => {
    const settings = settingsFromSections([])
    for (const key of ["heroHeadline", "heroSubtext", "heroCtaLabel", "heroCtaHref", "promoHeadline", "promoCtaHref"] as const) {
      expect(settings[key], key).toBe(DEFAULT_HOMEPAGE_SETTINGS[key])
    }
  })

  it("treats a missing Amharic value as 'not translated' (empty, so the page shows the English one)", () => {
    const settings = settingsFromSections([])
    expect(settings.heroHeadlineAm).toBe("")
    expect(localizeHomepage(settings, "am").heroHeadline).toBe(DEFAULT_HOMEPAGE_SETTINGS.heroHeadline)
  })

  it("reads Amharic and English values from the stored rows", () => {
    const settings = settingsFromSections([
      { section_key: "hero", content: { headline: "Hi", headline_am: "ሰላም", cta_href: "/deals" } },
      { section_key: "promo", content: { ends_at: "2026-12-31T00:00:00.000Z" } },
    ])
    expect(settings).toMatchObject({ heroHeadline: "Hi", heroHeadlineAm: "ሰላም", heroCtaHref: "/deals", promoEndsAt: "2026-12-31T00:00:00.000Z" })
  })

  it("ships a complete default set: every English text has an Amharic draft", () => {
    const d = DEFAULT_HOMEPAGE_SETTINGS
    // The optional banner texts (heroEyebrow, savingsCtaLabel, ...) default to
    // "" in both languages: the storefront shows its translated built-in text.
    const texts = Object.keys(d).filter(
      (k) => /(Headline|Subtext|CtaLabel|Eyebrow)$/.test(k) && d[k as keyof typeof d] !== ""
    )
    expect(texts.length).toBeGreaterThan(0)
    for (const key of texts) {
      expect(d[(key + "Am") as keyof typeof d], `${key}Am`).toBeTruthy()
    }
  })

  it("never writes an empty Amharic key into a row (an empty value would hide the English fallback)", () => {
    const rows = sectionsFromSettings({ ...DEFAULT_HOMEPAGE_SETTINGS, heroSubtextAm: "", heroHeadlineAm: "" })
    const hero = rows.find((r) => r.section_key === "hero")!
    for (const [key, value] of Object.entries(hero.content as Record<string, unknown>)) {
      if (key.endsWith("_am")) expect(value, key).not.toBe("")
    }
  })

  it("round-trips popup banner images and omits the key when empty", () => {
    const withBanners = {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      promoImages: ["https://example.com/banner-1.webp", "https://example.com/banner-2.webp"],
    }
    expect(settingsFromSections(sectionsFromSettings(withBanners)).promoImages).toEqual(withBanners.promoImages)

    const emptyPromo = sectionsFromSettings(DEFAULT_HOMEPAGE_SETTINGS).find((r) => r.section_key === "promo")!
    expect(emptyPromo.content).not.toHaveProperty("images")
  })

  it("round-trips hero, Flash Deals and Big Savings images into their rows", () => {
    const withImages = {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      heroImages: ["https://example.com/hero-1.webp", "https://example.com/hero-2.webp"],
      flashImages: ["https://example.com/flash-1.webp"],
      savingsImage: "https://example.com/savings.webp",
    }
    const rows = sectionsFromSettings(withImages)
    expect(rows.find((r) => r.section_key === "hero")!.content.images).toEqual(withImages.heroImages)
    const promo = rows.find((r) => r.section_key === "promo")!.content
    expect(promo.flash_images).toEqual(withImages.flashImages)
    expect(promo.savings_image).toBe(withImages.savingsImage)

    const back = settingsFromSections(rows)
    expect(back.heroImages).toEqual(withImages.heroImages)
    expect(back.flashImages).toEqual(withImages.flashImages)
    expect(back.savingsImage).toBe(withImages.savingsImage)
  })

  it("leaves the image keys out when no images are set, so the storefront uses its defaults", () => {
    const rows = sectionsFromSettings(DEFAULT_HOMEPAGE_SETTINGS)
    expect(rows.find((r) => r.section_key === "hero")!.content).not.toHaveProperty("images")
    const promo = rows.find((r) => r.section_key === "promo")!.content
    expect(promo).not.toHaveProperty("flash_images")
    expect(promo).not.toHaveProperty("savings_image")

    const settings = settingsFromSections([])
    expect(settings.heroImages).toEqual([])
    expect(settings.flashImages).toEqual([])
    expect(settings.savingsImage).toBe("")
  })

  it("drops blank URLs, ignores non-strings and caps each banner at its limit", () => {
    const tooMany = Array.from({ length: BANNER_IMAGE_LIMITS.flash + 2 }, (_, i) => `https://example.com/f${i}.webp`)
    const settings = settingsFromSections([
      { section_key: "hero", content: { images: [" https://example.com/h.webp ", "", "  "] } },
      { section_key: "promo", content: { flash_images: tooMany, savings_image: ["not", "a", "string"] } },
    ])
    expect(settings.heroImages).toEqual(["https://example.com/h.webp"])
    expect(settings.flashImages).toEqual(tooMany.slice(0, BANNER_IMAGE_LIMITS.flash))
    expect(settings.savingsImage).toBe("")

    const written = sectionsFromSettings({ ...DEFAULT_HOMEPAGE_SETTINGS, flashImages: tooMany })
    expect(written.find((r) => r.section_key === "promo")!.content.flash_images).toHaveLength(BANNER_IMAGE_LIMITS.flash)
  })

  it("reads a single legacy image_url on promo into promoImages", () => {
    const settings = settingsFromSections([
      { section_key: "promo", content: { image_url: "https://example.com/legacy.webp" } },
    ])
    expect(settings.promoImages).toEqual(["https://example.com/legacy.webp"])
  })
})

describe("banner texts", () => {
  it("round-trips the optional banner texts and stores none when they are empty", () => {
    const custom = {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      heroEyebrow: "Holiday season",
      heroFlourishAm: "መልካም በዓል",
      savingsTitle: "Genna savings",
      savingsCtaHref: "/category/gifts",
      flashTitle: "Holiday Flash Deals",
      flashSubtitleAm: "ለበዓል ብቻ",
    }
    expect(settingsFromSections(sectionsFromSettings(custom))).toEqual(custom)

    const rows = sectionsFromSettings({ ...DEFAULT_HOMEPAGE_SETTINGS, savingsTitle: "  " })
    for (const row of rows) {
      for (const key of ["hero_eyebrow", "flourish", "savings_title", "savings_cta_href", "flash_title", "flash_subtitle"]) {
        expect(row.content).not.toHaveProperty(key)
      }
    }
  })

  it("picks the visitor's language and leaves unset texts empty for the built-in ones", () => {
    const s = { ...DEFAULT_HOMEPAGE_SETTINGS, flashTitle: "Holiday Deals", flashTitleAm: "የበዓል ቅናሾች", savingsTitle: "Big Genna" }
    expect(localizeHomepage(s, "am").flashTitle).toBe("የበዓል ቅናሾች")
    expect(localizeHomepage(s, "en").flashTitle).toBe("Holiday Deals")
    expect(localizeHomepage(s, "am").savingsTitle).toBe("Big Genna")
    expect(localizeHomepage(s, "en").heroEyebrow).toBe("")
    expect(localizeHomepage(s, "am").flashSubtitle).toBe("")
  })
})

describe("buttonLabel", () => {
  it("drops arrows typed at the end, since the button draws its own", () => {
    expect(buttonLabel("Shop Christmas Deals →")).toBe("Shop Christmas Deals")
    expect(buttonLabel("Shop now ->")).toBe("Shop now")
    expect(buttonLabel("Shop now » ›")).toBe("Shop now")
    expect(buttonLabel("ቅናሾችን ይግዙ")).toBe("ቅናሾችን ይግዙ")
    expect(buttonLabel("A → B deals")).toBe("A → B deals")
  })

  it("is applied to the localized button labels", () => {
    const s = localizeHomepage({ ...DEFAULT_HOMEPAGE_SETTINGS, heroCtaLabel: "Shop Christmas Deals →" }, "en")
    expect(s.heroCtaLabel).toBe("Shop Christmas Deals")
  })
})

describe("headlineSize", () => {
  it("keeps the designed two short lines at full size", () => {
    expect(headlineSize(["Modern Shopping.", "Made for Ethiopia."])).toBe("regular")
    expect(headlineSize(["ዘመናዊ ግብይት።", "ለኢትዮጵያ የተሰራ።"])).toBe("regular")
  })

  it("draws a long line, especially in capitals, a size smaller", () => {
    expect(headlineSize(["CHRISTMAS & GENNA SPECIAL OFFERS"])).toBe("long")
    expect(headlineSize(["Christmas and Genna special offers for you"])).toBe("long")
    expect(headlineSize(["HOLIDAY SALE", "CHRISTMAS & GENNA"])).toBe("long")
  })
})
