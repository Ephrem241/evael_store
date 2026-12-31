import type { PostgrestError } from "@supabase/supabase-js"

import { createClient } from "@/lib/supabase/client"
import { thenRefreshShop } from "@/lib/services/shop-refresh"
import { translate } from "@/lib/i18n/translate"
import type { Product } from "@/lib/data/products"
import type { Category } from "@/lib/data/categories"
import { toProduct, type ProductRow } from "@/lib/services/catalog"
import { planImageSync, type ImageRow } from "@/lib/services/image-sync"
import { applyDiscount } from "@/lib/discount"
import { normalizeSizes, totalSizeStock, type ProductSize } from "@/lib/product-sizes"

// Admin product/category management against the real database. Authorization
// is enforced by Postgres RLS (every write requires is_admin()), not by this
// file or the UI — a customer calling these same endpoints is refused. That
// refusal shows up as ZERO affected rows rather than an error, so every
// update/delete below asks for the affected rows back (.select()) and treats
// an empty result as a failure instead of reporting a silent success.
//
// Duplicate slugs / SKUs and "category still has products" are enforced by
// real constraints (UNIQUE, ON DELETE RESTRICT). The database is the only
// place that can check them without a race between the check and the write,
// so we attempt the write and translate the constraint error into the same
// friendly messages the UI has always shown.

export interface ProductFormValues {
  name_en: string
  name_am: string
  slug: string
  description_en: string
  description_am: string
  price: number
  compare_at_price: number | null
  stock: number
  sku: string
  category_id: string
  image_urls: string[] // main photo first
  // In display order. Empty: the product isn't sold in sizes.
  sizes: ProductSize[]
  is_featured: boolean
  is_popular: boolean
  is_active: boolean
  is_flash_sale: boolean
}

export interface CategoryFormValues {
  name_en: string
  name_am: string
  slug: string
  description_en: string
  description_am: string
  image_url: string
}

type Result<T = undefined> = { success: true; data: T } | { success: false; error: string }

// Looked up when needed (not at module load) so it follows the current language.
const noPermission = () => translate("errors.notAllowed")

function isValidSlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
}

function ok<T>(data: T): Result<T> {
  return { success: true, data }
}

function fail(error: string): { success: false; error: string } {
  return { success: false, error }
}

// Postgres constraint names follow <table>_<column>_key; match on that so
// the message names the right field.
function describe(error: PostgrestError, subject: "product" | "category"): string {
  const text = `${error.message} ${error.details ?? ""}`
  if (error.code === "23505") {
    if (/_sku_key/.test(text)) return translate("admin.errors.skuExists")
    return translate(subject === "product" ? "admin.errors.productSlugExists" : "admin.errors.categorySlugExists")
  }
  if (error.code === "23503") {
    if (subject === "category") {
      return translate("admin.errors.categoryInUse")
    }
    return translate("admin.errors.invalidCategory")
  }
  if (error.code === "23514") return translate("admin.errors.outOfRange")
  return translate("common.somethingWentWrong")
}

const PRODUCT_SELECT = "*, product_images(id, image_url, sort_order), product_sizes(label, stock, sort_order)"

// ---------------------------------------------------------------------------
// Reads (admin sees inactive products/categories too — RLS: is_admin())
// ---------------------------------------------------------------------------

export async function fetchAdminProducts(): Promise<Product[]> {
  const { data, error } = await createClient()
    .from("products")
    .select(PRODUCT_SELECT)
    .order("created_at", { ascending: false })

  if (error) throw new Error(`Failed to load products: ${error.message}`) // i18n-ignore: developer-facing
  return (data as ProductRow[]).map(toProduct)
}

// `null` when the product doesn't exist (or the id isn't even a UUID).
export async function fetchAdminProduct(id: string): Promise<Product | null> {
  const { data, error } = await createClient()
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("id", id)
    .maybeSingle()

  if (error?.code === "22P02") return null
  if (error) throw new Error(`Failed to load product: ${error.message}`) // i18n-ignore: developer-facing
  return data ? toProduct(data as ProductRow) : null
}

export async function fetchAdminCategories(): Promise<Category[]> {
  const { data, error } = await createClient()
    .from("categories")
    .select("*")
    .order("sort_order", { ascending: true })

  if (error) throw new Error(`Failed to load categories: ${error.message}`) // i18n-ignore: developer-facing
  return data as Category[]
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

// The form's photo list (main photo first) becomes the product's
// `product_images` rows, sort_order 0..n. planImageSync keeps rows whose photo
// is still listed, so an unchanged save writes nothing. Returns false if any
// write failed, so the caller can say so instead of reporting success.
async function syncProductImages(productId: string, imageUrls: string[], altText: string): Promise<boolean> {
  const supabase = createClient()
  const { data: existing, error } = await supabase
    .from("product_images")
    .select("id, image_url, sort_order")
    .eq("product_id", productId)
  if (error) return false

  const plan = planImageSync((existing ?? []) as ImageRow[], imageUrls)
  const writes = [
    ...(plan.remove.length ? [supabase.from("product_images").delete().in("id", plan.remove)] : []),
    ...plan.reorder.map((row) => supabase.from("product_images").update({ sort_order: row.sort_order }).eq("id", row.id)),
    ...(plan.insert.length
      ? [supabase.from("product_images").insert(plan.insert.map((row) => ({ ...row, product_id: productId, alt_text: altText })))]
      : []),
  ]
  const results = await Promise.all(writes)
  return results.every((result) => !result.error)
}

// The form's size list becomes the product's `product_sizes` rows: sizes no
// longer listed are removed, the rest are written with their stock and order
// (sort_order 0..n). The database then re-totals the product's stock (0029).
// A cart line for a removed size shows as "no longer available".
async function syncProductSizes(productId: string, sizes: ProductSize[]): Promise<boolean> {
  const supabase = createClient()
  const { data: existing, error } = await supabase.from("product_sizes").select("id, label").eq("product_id", productId)
  if (error) return false

  const keep = new Set(sizes.map((s) => s.label))
  const remove = (existing ?? []).filter((row) => !keep.has(row.label as string)).map((row) => row.id as string)
  if (remove.length) {
    const { error: deleteError } = await supabase.from("product_sizes").delete().in("id", remove)
    if (deleteError) return false
  }
  if (sizes.length === 0) return true

  const { error: upsertError } = await supabase.from("product_sizes").upsert(
    sizes.map((size, sort_order) => ({ product_id: productId, label: size.label, stock: size.stock, sort_order })),
    { onConflict: "product_id,label" }
  )
  return !upsertError
}

function withSizes(product: Product, sizes: ProductSize[]): Product {
  return sizes.length ? { ...product, sizes, stock: totalSizeStock(sizes) } : { ...product, sizes }
}

function cleanImageUrls(urls: string[]): string[] {
  return urls.map((url) => url.trim()).filter(Boolean)
}

function withImages(row: ProductRow, imageUrls: string[]): Product {
  return toProduct({ ...row, product_images: imageUrls.map((image_url, sort_order) => ({ image_url, sort_order })) })
}

function productColumns(input: ProductFormValues) {
  const sizes = normalizeSizes(input.sizes)
  return {
    category_id: input.category_id,
    name_en: input.name_en.trim(),
    name_am: input.name_am.trim(),
    slug: input.slug.trim(),
    description_en: input.description_en.trim(),
    description_am: input.description_am.trim(),
    price: input.price,
    compare_at_price: input.compare_at_price,
    // A sized product's stock is the sum of its sizes (the database keeps it so).
    stock: sizes.length ? totalSizeStock(sizes) : input.stock,
    sku: input.sku.trim(),
    is_featured: input.is_featured,
    is_popular: input.is_popular,
    is_active: input.is_active,
    is_flash_sale: input.is_flash_sale,
  }
}

export function createProduct(input: ProductFormValues): Promise<Result<Product>> {
  return thenRefreshShop(writeCreateProduct(input))
}

async function writeCreateProduct(input: ProductFormValues): Promise<Result<Product>> {
  if (!isValidSlug(input.slug.trim())) {
    return fail(translate("admin.errors.slugInvalid"))
  }

  const { data, error } = await createClient()
    .from("products")
    .insert(productColumns(input))
    .select(PRODUCT_SELECT)
    .single()

  if (error) return fail(describe(error, "product"))

  const imageUrls = cleanImageUrls(input.image_urls)
  if (!(await syncProductImages(data.id, imageUrls, input.name_en.trim()))) return fail(translate("admin.errors.imagesNotSaved"))
  const sizes = normalizeSizes(input.sizes)
  if (!(await syncProductSizes(data.id, sizes))) return fail(translate("admin.errors.sizesNotSaved"))
  return ok(withSizes(withImages(data as ProductRow, imageUrls), sizes))
}

export function updateProduct(id: string, input: ProductFormValues): Promise<Result<Product>> {
  return thenRefreshShop(writeUpdateProduct(id, input))
}

async function writeUpdateProduct(id: string, input: ProductFormValues): Promise<Result<Product>> {
  if (!isValidSlug(input.slug.trim())) {
    return fail(translate("admin.errors.slugInvalid"))
  }

  const { data, error } = await createClient()
    .from("products")
    .update(productColumns(input))
    .eq("id", id)
    .select(PRODUCT_SELECT)

  if (error) return fail(describe(error, "product"))
  if (!data || data.length === 0) return fail(translate("admin.errors.productNotFound"))

  const imageUrls = cleanImageUrls(input.image_urls)
  if (!(await syncProductImages(id, imageUrls, input.name_en.trim()))) return fail(translate("admin.errors.imagesNotSaved"))
  const sizes = normalizeSizes(input.sizes)
  if (!(await syncProductSizes(id, sizes))) return fail(translate("admin.errors.sizesNotSaved"))
  return ok(withSizes(withImages(data[0] as ProductRow, imageUrls), sizes))
}

// No blocking guard: order line items are point-in-time snapshots whose
// product link is ON DELETE SET NULL, and cart lines / favorites / images
// cascade — deleting a product never corrupts existing orders.
export function deleteProduct(id: string): Promise<Result> {
  return thenRefreshShop(writeDeleteProduct(id))
}

async function writeDeleteProduct(id: string): Promise<Result> {
  const { data, error } = await createClient().from("products").delete().eq("id", id).select("id")
  if (error) return fail(describe(error, "product"))
  if (!data || data.length === 0) return fail(noPermission())
  return ok(undefined)
}

type QuickChanges = Partial<
  Pick<Product, "category_id" | "is_active" | "is_featured" | "is_popular" | "is_flash_sale" | "stock" | "price" | "compare_at_price">
>

function setProductFlag(id: string, changes: QuickChanges): Promise<Result> {
  return thenRefreshShop(writeSetProductFlag(id, changes))
}

async function writeSetProductFlag(id: string, changes: QuickChanges): Promise<Result> {
  const { data, error } = await createClient().from("products").update(changes).eq("id", id).select("id")
  if (error) return fail(describe(error, "product"))
  if (!data || data.length === 0) return fail(noPermission())
  return ok(undefined)
}

export const setProductCategory = (id: string, categoryId: string) => setProductFlag(id, { category_id: categoryId })
export const setProductActive = (id: string, isActive: boolean) => setProductFlag(id, { is_active: isActive })
export const setProductFeatured = (id: string, isFeatured: boolean) => setProductFlag(id, { is_featured: isFeatured })
export const setProductPopular = (id: string, isPopular: boolean) => setProductFlag(id, { is_popular: isPopular })
export const setProductFlashSale = (id: string, isFlashSale: boolean) => setProductFlag(id, { is_flash_sale: isFlashSale })
// 0 = sold out: checkout refuses it (place_order) and the shop shows "Out of stock".
export const setProductStock = (id: string, stock: number) => setProductFlag(id, { stock: Math.max(0, Math.floor(stock)) })

// `percent` off the product's original price; 0 removes the discount.
export function setProductDiscount(product: Pick<Product, "id" | "price" | "compare_at_price">, percent: number): Promise<Result> {
  return setProductFlag(product.id, applyDiscount(product, percent))
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export function createCategory(input: CategoryFormValues): Promise<Result<Category>> {
  return thenRefreshShop(writeCreateCategory(input))
}

async function writeCreateCategory(input: CategoryFormValues): Promise<Result<Category>> {
  const slug = input.slug.trim()
  if (!isValidSlug(slug)) return fail(translate("admin.errors.slugInvalid"))

  const supabase = createClient()
  const { data: last } = await supabase
    .from("categories")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)

  const { data, error } = await supabase
    .from("categories")
    .insert({
      name_en: input.name_en.trim(),
      name_am: input.name_am.trim(),
      slug,
      description_en: input.description_en.trim(),
      description_am: input.description_am.trim(),
      image_url: input.image_url.trim(),
      sort_order: (last?.[0]?.sort_order ?? 0) + 1,
      is_active: true,
    })
    .select("*")
    .single()

  if (error) return fail(describe(error, "category"))
  return ok(data as Category)
}

export function updateCategory(id: string, input: CategoryFormValues): Promise<Result<Category>> {
  return thenRefreshShop(writeUpdateCategory(id, input))
}

async function writeUpdateCategory(id: string, input: CategoryFormValues): Promise<Result<Category>> {
  const slug = input.slug.trim()
  if (!isValidSlug(slug)) return fail(translate("admin.errors.slugInvalid"))

  const { data, error } = await createClient()
    .from("categories")
    .update({
      name_en: input.name_en.trim(),
      name_am: input.name_am.trim(),
      slug,
      description_en: input.description_en.trim(),
      description_am: input.description_am.trim(),
      image_url: input.image_url.trim(),
    })
    .eq("id", id)
    .select("*")

  if (error) return fail(describe(error, "category"))
  if (!data || data.length === 0) return fail(translate("admin.errors.categoryNotFound"))
  return ok(data[0] as Category)
}

// Block, don't cascade: products.category_id is ON DELETE RESTRICT, so the
// database itself refuses (error 23503) — no window where a product could be
// assigned between a check and the delete.
export function deleteCategory(id: string): Promise<Result> {
  return thenRefreshShop(writeDeleteCategory(id))
}

async function writeDeleteCategory(id: string): Promise<Result> {
  const { data, error } = await createClient().from("categories").delete().eq("id", id).select("id")
  if (error) return fail(describe(error, "category"))
  if (!data || data.length === 0) return fail(noPermission())
  return ok(undefined)
}

export function setCategoryActive(id: string, isActive: boolean): Promise<Result> {
  return thenRefreshShop(writeSetCategoryActive(id, isActive))
}

async function writeSetCategoryActive(id: string, isActive: boolean): Promise<Result> {
  const { data, error } = await createClient()
    .from("categories")
    .update({ is_active: isActive })
    .eq("id", id)
    .select("id")
  if (error) return fail(translate("common.somethingWentWrong"))
  if (!data || data.length === 0) return fail(noPermission())
  return ok(undefined)
}

export function moveCategory(id: string, direction: "up" | "down"): Promise<Result> {
  return thenRefreshShop(writeMoveCategory(id, direction))
}

async function writeMoveCategory(id: string, direction: "up" | "down"): Promise<Result> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("categories")
    .select("id, sort_order")
    .order("sort_order", { ascending: true })

  if (error) return fail(translate("common.somethingWentWrong"))
  const sorted = data as { id: string; sort_order: number }[]

  const index = sorted.findIndex((c) => c.id === id)
  if (index === -1) return fail(translate("admin.errors.categoryNotFound"))

  const swapWith = direction === "up" ? index - 1 : index + 1
  if (swapWith < 0 || swapWith >= sorted.length) return ok(undefined)

  const reordered = [...sorted]
  ;[reordered[index], reordered[swapWith]] = [reordered[swapWith], reordered[index]]

  // Renumber 1..N so repeated moves never accumulate gaps or duplicates.
  const results = await Promise.all(
    reordered.map((c, i) =>
      c.sort_order === i + 1
        ? Promise.resolve({ error: null })
        : supabase.from("categories").update({ sort_order: i + 1 }).eq("id", c.id)
    )
  )
  const failed = results.find((r) => r.error)
  if (failed?.error) return fail(translate("common.somethingWentWrong"))
  return ok(undefined)
}
