import { unstable_cache } from "next/cache"
import { cache } from "react"

import { createPublicClient } from "@/lib/supabase/public"
import { CATALOG_MAX_AGE_SECONDS, CATALOG_TAG } from "@/lib/services/cache-tags"
import { isValidSlug } from "@/lib/slug"
import type { Category } from "@/lib/data/categories"
import {
  toProduct,
  inActiveCategories,
  listCategoriesWithCount,
  pickFeatured,
  pickPopular,
  pickFlashDeals,
  withCategory,
  isOnSale,
  listProducts,
  computeFilterFacets,
  type ProductRow,
  type ProductWithCategory,
  type CategoryWithCount,
  type GetProductsParams,
  type ProductListResult,
  type FilterFacets,
  PRODUCT_JOINS,
} from "@/lib/services/catalog"
import { applySaleEvents, runningEvents, type SaleEvent } from "@/lib/sale-events"
import type { Product } from "@/lib/data/products"

// Server-side catalog reads (Server Components and the assistant route).
//
// Two layers of caching, because the catalog is read on almost every page and
// changes only when an admin edits it (docs/architecture.md, "Caching"):
//
// 1. `unstable_cache` keeps the raw rows the database returned, shared by
//    every visitor and every server instance, for up to
//    CATALOG_MAX_AGE_SECONDS. An admin's save clears it at once
//    (storefront-cache.ts), so the only thing that can lag is stock after
//    other customers' orders, and place_order always checks the real stock.
//    The rows are read with a session-less client (lib/supabase/public.ts):
//    the same public data for everyone, which is what makes sharing them safe.
// 2. React's `cache` memoizes per request on top, so a page, its
//    generateMetadata and the components under it share one copy.
//
// Time-dependent work stays OUTSIDE the shared cache: sale prices are laid
// over the cached rows on every request with the current time, so a sale
// starts and ends on the minute it is set to, whatever the cache holds.
//
// The public storefront only ever shows ACTIVE products (RLS also enforces
// this for anonymous visitors; the explicit filter keeps it stated here).
//
// Filtering, sorting and facets run on the fetched arrays via the pure
// functions in catalog.ts. That is a deliberate choice at this catalog's
// size (tens of rows) and can move into SQL later without changing any call
// site.

const sharedCache = { tags: [CATALOG_TAG], revalidate: CATALOG_MAX_AGE_SECONDS }

// Sale events that haven't ended when the rows were read. A failed read
// throws, so it is never cached; getSaleEvents turns it into "no sales".
const readSaleEventRows = unstable_cache(
  async (): Promise<SaleEvent[]> => {
    const { data, error } = await createPublicClient()
      .from("sale_events")
      .select("*")
      .eq("is_active", true)
      .gt("ends_at", new Date().toISOString())
      .order("starts_at", { ascending: true })
    if (error) throw new Error(error.message)
    return (data ?? []) as SaleEvent[]
  },
  ["storefront-sale-events"],
  sharedCache
)

// Holiday / special sale events that haven't ended (running or still to
// come), read once per request. Every storefront product read lays the running
// ones over its prices (applySaleEvents), so cards, the product page, the
// cart and the assistant all show the sale price place_order will charge.
// A failed read shows regular prices rather than breaking the page.
export const getSaleEvents = cache(async (): Promise<SaleEvent[]> => {
  try {
    const now = Date.now()
    // The cached list may be up to a minute old: drop what has ended since.
    return (await readSaleEventRows()).filter((event) => new Date(event.ends_at).getTime() > now)
  } catch (error) {
    console.error(`Failed to load sale events: ${error instanceof Error ? error.message : String(error)}`) // i18n-ignore: developer-facing
    return []
  }
})

/** The sale events running right now, biggest discount first. */
export async function getRunningSaleEvents(): Promise<SaleEvent[]> {
  return runningEvents(await getSaleEvents(), Date.now())
}

async function withSales<T extends Product>(products: T[]): Promise<T[]> {
  const events = await getSaleEvents()
  if (events.length === 0) return products
  const now = Date.now()
  return products.map((product) => applySaleEvents(product, events, now))
}

const readCatalogRows = unstable_cache(
  async (): Promise<{ categories: Category[]; productRows: ProductRow[] }> => {
    const supabase = createPublicClient()
    const [categoriesResult, productsResult] = await Promise.all([
      supabase.from("categories").select("*").order("sort_order", { ascending: true }),
      supabase.from("products").select(`*, ${PRODUCT_JOINS}`).eq("is_active", true),
    ])

    if (categoriesResult.error) throw new Error(`Failed to load categories: ${categoriesResult.error.message}`) // i18n-ignore: developer-facing
    if (productsResult.error) throw new Error(`Failed to load products: ${productsResult.error.message}`) // i18n-ignore: developer-facing

    return {
      categories: categoriesResult.data as Category[],
      productRows: productsResult.data as ProductRow[],
    }
  },
  ["storefront-catalog-rows"],
  sharedCache
)

const loadCatalog = cache(async () => {
  const { categories, productRows } = await readCatalogRows()
  const sortOrderById = new Map(categories.map((c) => [c.id, c.sort_order]))

  // "Recommended" = catalog order: by category, then SKU within it (this is
  // exactly the order the seed data was authored in).
  const products = (await withSales(inActiveCategories(productRows.map(toProduct), categories)))
    .sort(
      (a, b) =>
        (sortOrderById.get(a.category_id) ?? 0) - (sortOrderById.get(b.category_id) ?? 0) ||
        a.sku.localeCompare(b.sku)
    )

  return { categories, products }
})

export async function getCategories(): Promise<CategoryWithCount[]> {
  const { categories, products } = await loadCatalog()
  return listCategoriesWithCount(categories, products)
}

export async function getCategoryBySlug(slug: string): Promise<CategoryWithCount | undefined> {
  if (!isValidSlug(slug)) return undefined
  return (await getCategories()).find((c) => c.slug === slug)
}

type ProductRowWithCategory = ProductRow & {
  categories: { name_en: string; name_am: string; slug: string } | null
}

// One product's row, shared like the catalog (the slug is part of the cache
// key). null = no such active product, which is cached too: a missing page
// stays cheap to ask for again.
const readProductRow = unstable_cache(
  async (slug: string): Promise<ProductRowWithCategory | null> => {
    const { data, error } = await createPublicClient()
      .from("products")
      // !inner + the filter: a product whose category is switched off is "not found" too.
      .select(`*, ${PRODUCT_JOINS}, categories!inner(name_en, name_am, slug)`)
      .eq("slug", slug)
      .eq("is_active", true)
      .eq("categories.is_active", true)
      .maybeSingle()

    if (error) throw new Error(`Failed to load product: ${error.message}`) // i18n-ignore: developer-facing
    return (data as ProductRowWithCategory | null) ?? null
  },
  ["storefront-product-by-slug"],
  sharedCache
)

export const getProductBySlug = cache(async (slug: string): Promise<ProductWithCategory | undefined> => {
  // A slug that can't exist is "not found" — never a query (see lib/slug.ts).
  if (!isValidSlug(slug)) return undefined
  const data = await readProductRow(slug)
  if (!data) return undefined

  const { categories: category, ...row } = data
  const [product] = await withSales([toProduct(row)])
  return {
    ...product,
    categoryName: category?.name_en ?? "",
    categoryNameAm: category?.name_am ?? "",
    categorySlug: category?.slug ?? "",
  }
})

export async function getFeaturedProducts(limit = 8): Promise<ProductWithCategory[]> {
  const { categories, products } = await loadCatalog()
  return pickFeatured(products, categories, limit)
}

export async function getPopularProducts(limit = 8): Promise<ProductWithCategory[]> {
  const { categories, products } = await loadCatalog()
  return pickPopular(products, categories, limit)
}

export async function getFlashDeals(limit = 8): Promise<ProductWithCategory[]> {
  const { categories, products } = await loadCatalog()
  return pickFlashDeals(products, categories, limit)
}

// The newest products first (by when they were added). Products created in
// the same moment keep the catalog order, since the sort is stable.
export async function getNewArrivals(limit = 10): Promise<ProductWithCategory[]> {
  const { categories, products } = await loadCatalog()
  return [...products]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, limit)
    .map((product) => withCategory(product, categories))
}

// The facts behind the homepage's "Special Deals" banner, computed from the
// products actually on sale — so "Up to N% Off" is never larger than the
// biggest real discount, and the banner disappears when nothing is on sale.
export interface DealsSummary {
  count: number
  maxDiscountPercent: number
}

export async function getDealsSummary(): Promise<DealsSummary> {
  const { products } = await loadCatalog()
  const onSale = products.filter(isOnSale)
  // Rounded exactly like the "-23%" badge on a product card (DiscountBadge), so
  // the banner's "Up to N%" is always the largest badge a shopper can see.
  const maxDiscountPercent = onSale.reduce(
    (max, product) => Math.max(max, Math.round((1 - product.price / product.compare_at_price!) * 100)),
    0
  )
  return { count: onSale.length, maxDiscountPercent }
}

// Every product a visitor can see, in catalog order — what the shopping
// assistant is told the shop sells (lib/ai/assistant-context.ts).
export async function getAllActiveProducts(): Promise<ProductWithCategory[]> {
  const { categories, products } = await loadCatalog()
  return products.map((product) => withCategory(product, categories))
}

export async function getProducts(params: GetProductsParams = {}): Promise<ProductListResult> {
  const { categories, products } = await loadCatalog()
  return listProducts(products, categories, params)
}

export async function getFilterFacets(
  params: { categorySlug?: string; query?: string } = {}
): Promise<FilterFacets> {
  const { categories, products } = await loadCatalog()
  return computeFilterFacets(products, categories, params)
}
