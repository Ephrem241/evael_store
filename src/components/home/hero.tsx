import { ArrowRight } from "lucide-react"
import { cn } from "cn"

import { getT } from "@/lib/i18n/server"
import { headlineSize, type HomepageSettings } from "@/lib/services/homepage"
import { Button } from "@/components/ui/button"
import { HeroSlideshow, type HeroPhoto } from "@/components/home/hero-slideshow"
import { IntentLink as Link } from "@/components/ui/intent-link"

// Each photo's subject stands on the right, beside a calm cream wall on the
// left where the words go; `position` keeps the subject in frame on a phone.
const PHOTOS: HeroPhoto[] = [
  { src: "/images/home/hero-shopper.jpg", position: "68% 40%" },
  { src: "/images/home/hero-couple.jpg", position: "75% 40%" },
  { src: "/images/home/hero-living-room.jpg", position: "72% 50%" },
]

// Where an admin's own photos (Admin → Homepage) are anchored: right of
// centre, where the admin is asked to put the subject.
const UPLOADED_POSITION = "70% 50%"

// The homepage's opening: the photographs (cross-fading, see HeroSlideshow)
// with the cream fading in from the left, and on it the eyebrow, the
// headline, its line and two buttons.
//
// The copy is the admin's (homepage_sections), and so are the photos once
// the admin has uploaded some; until then the built-in PHOTOS are shown. Each line break in the
// headline is kept: the LAST line is the big gold one ("Made for Ethiopia."),
// in gold-display — at 24px+ bold it is large text, which needs 3:1 and gets
// 3.5:1 on cream. On desktop the lines before it are as big, in the text
// colour; on phones they become the small capitals over it ("MODERN
// SHOPPING."), where a two-line display headline wouldn't fit beside the
// photo. A one-line headline is drawn big, in the text colour. This is the
// page's one <h1>.
//
// Phones keep to the left half of the card, clear of the subject: no eyebrow
// or line there. Instead, under the headline, the biggest discount really on
// sale (`dealPercent`; none when nothing is discounted), and both buttons,
// small and in the same colours as on desktop; they wrap rather than run
// onto the photo when a label is long.
//
// A long headline ("CHRISTMAS & GENNA SPECIAL OFFERS") is drawn a size
// smaller (headlineSize), so it stays within three lines on desktop and
// inside the card on phones.
//
// The eyebrow and the handwritten note are the admin's too when set; empty
// means the built-in text.
async function Hero({ settings, dealPercent }: { settings: HomepageSettings; dealPercent: number | null }) {
  const t = await getT()
  const photos = settings.heroImages.length
    ? settings.heroImages.map((src) => ({ src, position: UPLOADED_POSITION }))
    : PHOTOS
  const lines = settings.heroHeadline.split("\n").filter((line) => line.trim() !== "")
  const long = headlineSize(lines) === "long"
  const big = long
    ? "text-[1.0625rem] leading-[1.15] sm:text-[1.625rem] lg:text-[2.75rem] lg:leading-[1.1]"
    : "text-[1.5rem] leading-[1.1] sm:text-[2.25rem] lg:text-[3.75rem] lg:leading-[1.05]"

  return (
    <HeroSlideshow
      photos={photos}
      labelledBy="hero-heading"
      flourish={settings.heroFlourish || t("home.hero.flourish")}
    >
      <div className="animate-fade-up max-lg:max-w-[52%] lg:max-w-[38rem]">
        <p className="mb-3 type-eyebrow text-gold-ink max-lg:hidden">{settings.heroEyebrow || t("home.hero.eyebrow")}</p>
        <h1 id="hero-heading" className="font-display font-bold tracking-[-0.02em] text-balance break-words">
          {lines.map((line, i) => {
            const last = i === lines.length - 1
            return (
              <span
                key={i}
                className={cn(
                  "block",
                  last
                    ? big
                    : cn(
                        "text-[10px] text-charcoal max-lg:mb-1 max-lg:font-sans max-lg:font-semibold max-lg:tracking-[0.18em] max-lg:uppercase sm:text-xs",
                        long ? "lg:text-[2.75rem] lg:leading-[1.1]" : "lg:text-[3.75rem] lg:leading-[1.05]"
                      ),
                  last && (lines.length > 1 ? "text-gold-display" : "text-charcoal")
                )}
              >
                {line}
              </span>
            )
          })}
        </h1>
        {dealPercent != null && (
          <p className="mt-1.5 text-sm font-extrabold tracking-wide text-sale uppercase sm:text-base lg:hidden">
            {t("home.savings.upTo", { percent: dealPercent })}
          </p>
        )}
        <p className="mt-5 max-w-md text-base leading-[1.55] text-charcoal/85 max-lg:hidden">{settings.heroSubtext}</p>
        <div className="mt-2.5 flex flex-wrap gap-1.5 sm:gap-3 lg:mt-8">
          <Button
            variant="hero"
            asChild
            className="max-lg:h-auto max-lg:min-h-7.5 max-lg:max-w-full max-lg:rounded-sm max-lg:py-1.5 max-lg:text-left max-lg:leading-tight max-lg:whitespace-normal max-lg:px-3.5 max-lg:text-[11px] max-lg:font-bold max-lg:tracking-wider max-lg:uppercase"
          >
            <Link href={settings.heroCtaHref}>
              {settings.heroCtaLabel}
              <ArrowRight aria-hidden className="max-lg:hidden" />
            </Link>
          </Button>
          <Button
            variant="outline-gold"
            asChild
            className="bg-background/90 max-lg:h-auto max-lg:min-h-7.5 max-lg:max-w-full max-lg:rounded-sm max-lg:py-1.5 max-lg:text-left max-lg:leading-tight max-lg:whitespace-normal max-lg:px-3.5 max-lg:text-[11px] max-lg:font-bold max-lg:tracking-wider max-lg:uppercase"
          >
            <Link href={settings.heroSecondaryCtaHref}>{settings.heroSecondaryCtaLabel}</Link>
          </Button>
        </div>
      </div>
    </HeroSlideshow>
  )
}

export { Hero }
