"use client"

import { useT } from "@/lib/i18n/provider"
import { BANNER_IMAGE_LIMITS } from "@/lib/services/homepage"
import { MultiImageUploadField } from "@/components/admin/multi-image-upload-field"

export type BannerKind = "popup" | "hero" | "savings" | "flash"

// The preview's shape follows the banner it is for, so the admin sees roughly
// how the photo will be cropped on the storefront.
const ASPECT: Record<BannerKind, string> = {
  popup: "aspect-[21/10]",
  hero: "aspect-[2.15/1]",
  savings: "aspect-[2/1]",
  flash: "aspect-[3/1]",
}

const LIMIT: Record<BannerKind, number> = {
  popup: BANNER_IMAGE_LIMITS.promo,
  hero: BANNER_IMAGE_LIMITS.hero,
  savings: BANNER_IMAGE_LIMITS.savings,
  flash: BANNER_IMAGE_LIMITS.flash,
}

// Banner images for one homepage banner, uploaded to the `banners` bucket.
// Nothing is saved until the homepage form is.
function BannerImagesField({
  id,
  kind,
  value,
  onChange,
  error,
}: {
  id: string
  kind: BannerKind
  value: string[]
  onChange: (urls: string[]) => void
  error?: string
}) {
  const t = useT()
  const max = LIMIT[kind]

  // Each banner has its own title and hint; the rest of the wording is shared.
  const own = {
    popup: { legend: t("admin.homepage.banners.title"), hint: t("admin.homepage.banners.hint", { max }) },
    hero: { legend: t("admin.homepage.heroImages.title"), hint: t("admin.homepage.heroImages.hint", { max }) },
    savings: { legend: t("admin.homepage.savingsImage.title"), hint: t("admin.homepage.savingsImage.hint") },
    flash: { legend: t("admin.homepage.flashImages.title"), hint: t("admin.homepage.flashImages.hint", { max }) },
  }[kind]

  return (
    <MultiImageUploadField
      id={id}
      bucket="banners"
      max={max}
      value={value}
      onChange={onChange}
      // i18n-ignore: Tailwind width class
      previewClassName="w-40"
      aspectClassName={ASPECT[kind]}
      error={error}
      labels={{
        ...own,
        add: max === 1 ? t("admin.homepage.savingsImage.add") : t("admin.homepage.banners.add"),
        limit: t("admin.homepage.banners.limit", { max }),
        primaryBadge: max === 1 ? "" : t("admin.homepage.banners.first"),
        itemLabel: (n) => t("admin.homepage.banners.item", { n }),
        moveEarlier: (n) => t("admin.homepage.banners.moveEarlier", { n }),
        moveLater: (n) => t("admin.homepage.banners.moveLater", { n }),
        remove: (n) => t("admin.homepage.banners.remove", { n }),
        moved: (to) => t("admin.homepage.banners.moved", { to }),
        removed: t("admin.homepage.banners.removed"),
      }}
    />
  )
}

export { BannerImagesField }
