import { PARTNER_STORES } from "@/lib/data/partner-stores"
import { getT } from "@/lib/i18n/server"
import { PartnerStoreLogo } from "@/components/home/partner-store-logos"
import { SectionHeading } from "@/components/home/section-heading"
import { Reveal } from "@/components/motion/reveal"

// International marketplaces Evael Store accepts custom order links from,
// placed directly beneath the category grid.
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
        />
        <ul
          aria-label={t("home.partnerStores.listLabel")}
          className="grid grid-cols-2 gap-2.5 min-[420px]:grid-cols-3 sm:grid-cols-4 sm:gap-3 lg:grid-cols-7"
        >
          {PARTNER_STORES.map((store) => (
            <li
              key={store.id}
              className="flex flex-col items-center justify-center gap-1.5 rounded-card border border-border bg-surface px-3 py-3.5 text-center text-charcoal shadow-soft"
            >
              <PartnerStoreLogo id={store.id} />
              <span className="text-[11px] font-medium text-muted-text">{store.name}</span>
            </li>
          ))}
        </ul>
      </section>
    </Reveal>
  )
}

export { PartnerStores }
