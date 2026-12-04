"use client"

import { useT } from "@/lib/i18n/provider"
import { MAX_PRODUCT_IMAGES } from "@/lib/services/image-sync"
import { MultiImageUploadField } from "@/components/admin/multi-image-upload-field"

function ProductImagesField({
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
      bucket="products"
      max={MAX_PRODUCT_IMAGES}
      value={value}
      onChange={onChange}
      error={error}
      labels={{
        legend: t("admin.productForm.images"),
        hint: t("admin.productForm.imagesHint", { max: MAX_PRODUCT_IMAGES }),
        add: t("admin.productForm.addPhotos"),
        limit: t("admin.productForm.photoLimit", { max: MAX_PRODUCT_IMAGES }),
        primaryBadge: t("admin.productForm.mainPhoto"),
        itemLabel: (n) => t("admin.productForm.photo", { n }),
        moveEarlier: (n) => t("admin.productForm.moveEarlier", { n }),
        moveLater: (n) => t("admin.productForm.moveLater", { n }),
        remove: (n) => t("admin.productForm.removePhoto", { n }),
        moved: (to) => t("admin.productForm.photoMoved", { to }),
        removed: t("admin.productForm.photoRemoved"),
      }}
    />
  )
}

export { ProductImagesField }
