"use client"

import { useT } from "@/lib/i18n/provider"
import { MultiImageUploadField } from "@/components/admin/multi-image-upload-field"

const MAX_POPUP_BANNERS = 5

function BannerImagesField({
  id,
  value,
  onChange,
  error,
}: {
  id: string
  value: string[]
  onChange: (urls: string[]) => void
  error?: string
}) {
  const t = useT()

  return (
    <MultiImageUploadField
      id={id}
      bucket="banners"
      max={MAX_POPUP_BANNERS}
      value={value}
      onChange={onChange}
      // i18n-ignore: Tailwind width class
      previewClassName="w-40"
      aspectClassName="aspect-[21/10]"
      error={error}
      labels={{
        legend: t("admin.homepage.banners.title"),
        hint: t("admin.homepage.banners.hint", { max: MAX_POPUP_BANNERS }),
        add: t("admin.homepage.banners.add"),
        limit: t("admin.homepage.banners.limit", { max: MAX_POPUP_BANNERS }),
        primaryBadge: t("admin.homepage.banners.first"),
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
