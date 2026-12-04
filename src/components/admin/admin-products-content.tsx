"use client"

import { TableSkeleton } from "@/components/feedback/skeletons"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { Ban, PackageX, Pencil, Trash2 } from "lucide-react"

import { nameOf } from "@/lib/i18n/content"
import { useT } from "@/lib/i18n/provider"
import { useAdminCategories, useAdminProducts } from "@/lib/hooks/use-admin-data"
import {
  deleteProduct,
  setProductActive,
  setProductCategory,
  setProductDiscount,
  setProductFeatured,
  setProductFlashSale,
  setProductStock,
} from "@/lib/services/admin-catalog"
import type { Product } from "@/lib/data/products"
import { discountPercent, MAX_DISCOUNT_PERCENT } from "@/lib/discount"
import { hasSizes } from "@/lib/product-sizes"
import { getCategoryIcon } from "@/components/product/category-icons"
import { ImagePlaceholder } from "@/components/product/image-placeholder"
import { formatPrice } from "@/lib/currency"
import { ConfirmDeleteDialog } from "@/components/admin/confirm-delete-dialog"
import { EmptyState } from "@/components/feedback/empty-state"
import { CommitSelect } from "@/components/forms/commit-select"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Chip } from "@/components/ui/chip"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"

// A sized product's stock is the sum of its sizes, so it is changed per size
// in the product form, not here: the total, and how many sizes it is spread over.
function SizedStock({ product }: { product: Product }) {
  const t = useT()
  return (
    <span className="inline-flex items-baseline gap-1.5 text-sm tabular-nums text-charcoal">
      {product.stock}
      <span className="text-xs text-muted-text">{t("admin.products.inSizes", { count: product.sizes?.length ?? 0 })}</span>
    </span>
  )
}

// A small number box in a table row that saves when the admin leaves it or
// presses Enter — and only if the number actually changed. Remounted (key) on
// every reload, so it always starts from the saved value.
function QuickNumberInput({
  value,
  min,
  max,
  label,
  suffix,
  onCommit,
}: {
  value: number
  min: number
  max?: number
  label: string
  suffix?: string
  onCommit: (next: number) => void
}) {
  const [draft, setDraft] = useState(String(value))

  function commit() {
    const next = draft.trim() === "" ? min : Number(draft)
    if (!Number.isFinite(next) || next < min || (max != null && next > max)) {
      setDraft(String(value))
      return
    }
    if (Math.round(next) !== value) onCommit(Math.round(next))
  }

  return (
    <div className="flex items-center gap-1">
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={draft}
        aria-label={label}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault()
            e.currentTarget.blur()
          }
        }}
        className="h-8 w-16 px-2"
      />
      {suffix && <span className="text-xs text-muted-text">{suffix}</span>}
    </div>
  )
}

function AdminProductsContent() {
  const t = useT()
  const { data: products, loading: productsLoading, reload } = useAdminProducts()
  const { data: categories, loading: categoriesLoading } = useAdminCategories()
  const [selectedCategory, setSelectedCategory] = useState<string>("all")
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null)
  const [deleting, setDeleting] = useState(false)

  if (productsLoading || categoriesLoading) return <TableSkeleton columns={10} />

  if (!products || !categories) {
    return <p className="text-sm text-error">{t("admin.loadFailed.products")}</p>
  }

  // The "Add product" button lives in the list's header below, which this
  // early return skips — so the empty state must offer it too, or a shop with
  // no products has no way to create its first one.
  if (products.length === 0) {
    return (
      <EmptyState
        icon={PackageX}
        title={t("admin.products.empty")}
        action={
          <Button asChild>
            <Link href="/admin/products/new">{t("admin.products.add")}</Link>
          </Button>
        }
      />
    )
  }

  const sortedCategories = [...categories].sort((a, b) => a.sort_order - b.sort_order)
  const shown =
    selectedCategory === "all" ? products : products.filter((product) => product.category_id === selectedCategory)

  async function handleToggleActive(id: string, next: boolean) {
    const result = await setProductActive(id, next)
    if (!result.success) toast.error(result.error)
    reload()
  }

  async function handleCategoryChange(id: string, nextCategoryId: string) {
    const result = await setProductCategory(id, nextCategoryId)
    if (result.success) toast.success(t("admin.products.categoryUpdated"))
    else toast.error(result.error)
    reload()
  }

  async function handleToggleFeatured(id: string, next: boolean) {
    const result = await setProductFeatured(id, next)
    if (!result.success) toast.error(result.error)
    reload()
  }

  async function handleToggleFlashSale(id: string, next: boolean) {
    const result = await setProductFlashSale(id, next)
    if (!result.success) toast.error(result.error)
    reload()
  }

  async function handleDiscount(product: Product, percent: number) {
    const result = await setProductDiscount(product, percent)
    if (result.success) toast.success(t("admin.products.discountUpdated"))
    else toast.error(result.error)
    reload()
  }

  async function handleStock(id: string, stock: number, name?: string) {
    const result = await setProductStock(id, stock)
    if (result.success) {
      toast.success(stock === 0 && name ? t("admin.products.markedSoldOut", { name }) : t("admin.products.stockUpdated"))
    } else {
      toast.error(result.error)
    }
    reload()
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setDeleting(true)
    const result = await deleteProduct(pendingDelete.id)
    setDeleting(false)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(t("admin.products.deleted", { name: pendingDelete.name }))
    setPendingDelete(null)
    reload()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label={t("admin.products.filterCategory")}
          className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
        >
          <Chip
            type="button"
            selected={selectedCategory === "all"}
            aria-pressed={selectedCategory === "all"}
            onClick={() => setSelectedCategory("all")}
          >
            {t("admin.products.allCategories")} ({products.length})
          </Chip>
          {sortedCategories.map((category) => {
            const count = products.filter((p) => p.category_id === category.id).length
            return (
              <Chip
                key={category.id}
                type="button"
                selected={selectedCategory === category.id}
                aria-pressed={selectedCategory === category.id}
                onClick={() => setSelectedCategory(category.id)}
              >
                {nameOf(category, t.locale)} ({count})
              </Chip>
            )
          })}
        </div>
        <Button asChild className="shrink-0 self-end sm:self-auto">
          <Link href="/admin/products/new">{t("admin.products.add")}</Link>
        </Button>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={PackageX}
          title={t("admin.products.emptyCategory")}
          action={
            <Button variant="outline" onClick={() => setSelectedCategory("all")}>
              {t("admin.products.showAll")}
            </Button>
          }
        />
      ) : (
        <>
          {/* Phones: a card per product, so the switches (Flash sale among them) are
              in reach without scrolling a ten-column table sideways. */}
          <ul className="space-y-3 md:hidden">
            {shown.map((product) => {
              const category = sortedCategories.find((c) => c.id === product.category_id)
              const productName = nameOf(product, t.locale)
              const percent = discountPercent(product.price, product.compare_at_price)
              const soldOut = product.stock <= 0
              return (
                <li key={product.id} className="space-y-3 rounded-card border border-border bg-card p-3">
                  <div className="flex items-center gap-3">
                    <div className="relative size-12 shrink-0">
                      <ImagePlaceholder
                        seed={product.id}
                        icon={getCategoryIcon(category?.slug ?? "")}
                        label={productName}
                        decorative
                        imageUrl={product.image_url}
                        sizes="48px"
                        className={soldOut ? "grayscale" : undefined}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{productName}</p>
                      <p className="text-sm">
                        {formatPrice(product.price, t)}
                        {percent > 0 && (
                          <span className="ml-2 text-xs text-muted-text line-through">{formatPrice(product.compare_at_price!, t)}</span>
                        )}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon-sm" aria-label={t("admin.products.edit")} asChild>
                      <Link href={`/admin/products/${product.id}/edit`}>
                        <Pencil className="size-4" />
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("admin.products.delete")}
                      onClick={() => setPendingDelete({ id: product.id, name: productName })}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted-text">{t("admin.products.columns.category")}</span>
                    <CommitSelect
                      value={product.category_id}
                      onCommit={(next) => handleCategoryChange(product.id, next)}
                      aria-label={t("admin.products.categoryFor", { name: productName })}
                      className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2 text-sm text-charcoal outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {sortedCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {nameOf(c, t.locale)}
                        </option>
                      ))}
                    </CommitSelect>
                  </div>

              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-muted-text">{t("admin.products.columns.discount")}</span>
                  <QuickNumberInput
                    key={`discount-${product.id}-${percent}`}
                    value={percent}
                    min={0}
                    max={MAX_DISCOUNT_PERCENT}
                    suffix="%"
                    label={t("admin.products.discountFor", { name: productName })}
                    onCommit={(next) => handleDiscount(product, next)}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-text">{t("admin.products.columns.stock")}</span>
                  {hasSizes(product) ? (
                    <SizedStock product={product} />
                  ) : (
                    <QuickNumberInput
                      key={`stock-${product.id}-${product.stock}`}
                      value={product.stock}
                      min={0}
                      label={t("admin.products.stockFor", { name: productName })}
                      onCommit={(next) => handleStock(product.id, next)}
                    />
                  )}
                  {soldOut && <Badge variant="destructive">{t("admin.products.soldOut")}</Badge>}
                </div>
              </div>

              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <Switch
                    checked={product.is_flash_sale ?? false}
                    onCheckedChange={(checked) => handleToggleFlashSale(product.id, checked)}
                    aria-label={t("admin.products.toggleFlashSale", { name: productName })}
                  />
                  <span>{t("admin.products.columns.flashSale")}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={product.is_featured}
                    onCheckedChange={(checked) => handleToggleFeatured(product.id, checked)}
                    aria-label={t("admin.products.toggleFeatured")}
                  />
                  <span>{t("admin.products.columns.featured")}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={product.is_active}
                    onCheckedChange={(checked) => handleToggleActive(product.id, checked)}
                    aria-label={t("admin.products.toggleActive")}
                  />
                  <span>{t("admin.products.columns.active")}</span>
                </div>
              </div>
              {product.is_flash_sale && percent === 0 && (
                <p className="text-xs text-warning-text">{t("admin.products.flashNeedsDiscount")}</p>
              )}
            </li>
          )
        })}
      </ul>

      <div className="max-md:hidden">
      <Table label={t("admin.products.title")}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("admin.products.columns.product")}</TableHead>
            <TableHead>{t("admin.products.columns.sku")}</TableHead>
            <TableHead>{t("admin.products.columns.category")}</TableHead>
            <TableHead>{t("admin.products.columns.price")}</TableHead>
            <TableHead>{t("admin.products.columns.discount")}</TableHead>
            <TableHead>{t("admin.products.columns.stock")}</TableHead>
            <TableHead>{t("admin.products.columns.flashSale")}</TableHead>
            <TableHead>{t("admin.products.columns.featured")}</TableHead>
            <TableHead>{t("admin.products.columns.active")}</TableHead>
            <TableHead>
              <span className="sr-only">{t("common.actions")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((product) => {
            const category = sortedCategories.find((c) => c.id === product.category_id)
            const productName = nameOf(product, t.locale)
            const percent = discountPercent(product.price, product.compare_at_price)
            const soldOut = product.stock <= 0
            return (
              <TableRow key={product.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div className="relative size-10 shrink-0">
                      <ImagePlaceholder
                        seed={product.id}
                        icon={getCategoryIcon(category?.slug ?? "")}
                        label={productName}
                        decorative
                        imageUrl={product.image_url}
                        sizes="40px"
                        className={soldOut ? "grayscale" : undefined}
                      />
                      {/* Mirrors the storefront's SOLD OUT stamp; too small for text, and
                          the Sold out badge in the stock column already says it. */}
                      {soldOut && (
                        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-image bg-error/20 ring-2 ring-error ring-inset" />
                      )}
                    </div>
                    <span className="max-w-40 truncate font-medium">{productName}</span>
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap">{product.sku}</TableCell>
                <TableCell className="whitespace-nowrap">
                  <CommitSelect
                    value={product.category_id}
                    onCommit={(next) => handleCategoryChange(product.id, next)}
                    aria-label={t("admin.products.categoryFor", { name: productName })}
                    className="h-8 max-w-40 rounded-lg border border-input bg-transparent px-2 text-xs text-charcoal outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {sortedCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {nameOf(c, t.locale)}
                      </option>
                    ))}
                  </CommitSelect>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <div>{formatPrice(product.price, t)}</div>
                  {percent > 0 && (
                    <div className="text-xs text-muted-text line-through">{formatPrice(product.compare_at_price!, t)}</div>
                  )}
                </TableCell>
                <TableCell>
                  <QuickNumberInput
                    key={`discount-${product.id}-${percent}`}
                    value={percent}
                    min={0}
                    max={MAX_DISCOUNT_PERCENT}
                    suffix="%"
                    label={t("admin.products.discountFor", { name: productName })}
                    onCommit={(next) => handleDiscount(product, next)}
                  />
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    {hasSizes(product) ? (
                      <SizedStock product={product} />
                    ) : (
                      <QuickNumberInput
                        key={`stock-${product.id}-${product.stock}`}
                        value={product.stock}
                        min={0}
                        label={t("admin.products.stockFor", { name: productName })}
                        onCommit={(next) => handleStock(product.id, next)}
                      />
                    )}
                    {soldOut ? (
                      <Badge variant="destructive">{t("admin.products.soldOut")}</Badge>
                    ) : hasSizes(product) ? null : (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title={t("admin.products.markSoldOut", { name: productName })}
                        aria-label={t("admin.products.markSoldOut", { name: productName })}
                        onClick={() => handleStock(product.id, 0, productName)}
                      >
                        <Ban className="size-4" />
                      </Button>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    <Switch
                      checked={product.is_flash_sale ?? false}
                      onCheckedChange={(checked) => handleToggleFlashSale(product.id, checked)}
                      aria-label={t("admin.products.toggleFlashSale", { name: productName })}
                    />
                    {product.is_flash_sale && percent === 0 && (
                      <span className="text-xs whitespace-nowrap text-warning-text">
                        {t("admin.products.flashNeedsDiscount")}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <Switch
                    checked={product.is_featured}
                    onCheckedChange={(checked) => handleToggleFeatured(product.id, checked)}
                    aria-label={t("admin.products.toggleFeatured")}
                  />
                </TableCell>
                <TableCell>
                  <Switch
                    checked={product.is_active}
                    onCheckedChange={(checked) => handleToggleActive(product.id, checked)}
                    aria-label={t("admin.products.toggleActive")}
                  />
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={t("admin.products.edit")} asChild>
                      <Link href={`/admin/products/${product.id}/edit`}>
                        <Pencil className="size-4" />
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("admin.products.delete")}
                      onClick={() => setPendingDelete({ id: product.id, name: productName })}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      </div>
        </>
      )}

      <ConfirmDeleteDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        title={t("admin.products.deleteTitle")}
        description={pendingDelete ? t("admin.products.deleteText", { name: pendingDelete.name }) : ""}
        deleting={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  )
}

export { AdminProductsContent }
