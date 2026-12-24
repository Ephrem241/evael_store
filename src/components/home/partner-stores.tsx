import Image from "next/image"

import { PARTNER_STORES, type PartnerStore } from "@/lib/data/partner-stores"
import { getT } from "@/lib/i18n/server"
import { SectionHeading } from "@/components/home/section-heading"
import { Reveal } from "@/components/motion/reveal"

function StoreCard({ store }: { store: PartnerStore }) {
  return (
    <li className="flex w-44 shrink-0 flex-col items-center justify-center gap-2 rounded-card border border-border bg-surface px-4 py-4 text-center text-charcoal shadow-soft sm:w-56 sm:py-5 motion-reduce:w-auto motion-reduce:sm:w-auto">
      {/* The store's own logo, in its own colours. The name below labels it. */}
      <span className="relative block h-8 w-full max-w-[120px] sm:h-10 sm:max-w-[150px]">
        <Image
          src={`/images/partner-stores/${store.id}.svg`}
          alt=""
          fill
          unoptimized
          // Lazy loading would let cards slide into the marquee blank.
          loading="eager"
          className="object-contain"
        />
      </span>
      <span className="text-xs font-medium text-muted-text sm:text-[13px]">{store.name}</span>
    </li>
  )
}

// International marketplaces Evael Store accepts custom order links from,
// shown as a continuous promotional marquee beneath the category grid (and as
// a static grid when reduced motion is requested).
async function PartnerStores() {
  const t = await getT()

  return (
    <Reveal>
      <section aria-labelledby="partner-stores-heading" className="space-y-4 lg:space-y-5">
        <SectionHeading
          id="partner-stores-heading"
          title={t("home.partnerStores.title")}
          subtitle={t("home.partnerStores.subtitle")}
          href="/contact"
          linkLabel={t("home.partnerStores.cta")}
          // On phones the link goes under the text, so the title fits on one line.
          className="max-sm:flex-col max-sm:items-start max-sm:gap-1"
        />
        <div className="group/marquee relative overflow-hidden py-1 [mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)] motion-reduce:[mask-image:none]">
          <div className="flex w-max animate-partner-marquee group-hover/marquee:[animation-play-state:paused] group-focus-within/marquee:[animation-play-state:paused] motion-reduce:w-auto motion-reduce:animate-none">
            <ul
              aria-label={t("home.partnerStores.listLabel")}
              className="flex shrink-0 gap-3 pr-3 motion-reduce:grid motion-reduce:w-full motion-reduce:grid-cols-2 motion-reduce:gap-2.5 motion-reduce:pr-0 motion-reduce:min-[420px]:grid-cols-3 motion-reduce:sm:grid-cols-4 motion-reduce:lg:grid-cols-8"
            >
              {PARTNER_STORES.map((store) => (
                <StoreCard key={store.id} store={store} />
              ))}
            </ul>
            <ul aria-hidden="true" className="flex shrink-0 gap-3 pr-3 motion-reduce:hidden">
              {PARTNER_STORES.map((store) => (
                <StoreCard key={`${store.id}-copy`} store={store} />
              ))}
            </ul>
          </div>
        </div>
      </section>
    </Reveal>
  )
}

export { PartnerStores }
