import { cache } from "react"

import { createClient } from "@/lib/supabase/server"
import { createPublicClient } from "@/lib/supabase/public"
import { cachedRead } from "@/lib/shop-cache"
import { isValidSlug } from "@/lib/slug"
import type { Category } from "@/lib/data/categories"
import {
  toProduct,
  toCatalogProduct,
  inActiveCategories,
  withCategory,
  listProducts,
  computeFilterFacets,
  facetsFromCounts,
  maxDiscountPercent,
  PRICE_BUCKETS,
  RATING_THRESHOLDS,
  PRODUCT_JOINS,
  type CatalogProduct,
  type CatalogRow,
  type CategoryWithCount,
  type FacetCounts,
  type FilterFacets,
  type GetProductsParams,
  type ProductListResult,
  type ProductRow,
  type ProductSummary,
  type ProductWithCategory,
} from "@/lib/services/catalog"
import { applySaleEvents, runningEvents, type SaleEvent } from "@/lib/sale-events"

// Server-side catalog reads (Server Components and /api/products).
//
// Listings: the database filters, sorts, counts and cuts one page
// (catalog_products), and counts the filters' numbers (catalog_facets), both
// from migration 0034. Until that has been run, the same is worked out here
// from the whole catalogue with the pure functions in catalog.ts.
//
// These reads are the same for every visitor, so the server keeps a shared copy
// that every write drops (lib/shop-cache.ts). A single product
// (getProductBySlug) is always read live: its page shows the price and stock a
// shopper is about to act on.
//
// The public storefront only ever shows ACTIVE products (RLS also enforces
// this for anonymous visitors; the explicit filter keeps it true for a
// signed-in admin browsing the shop too).
//
// `cache` below = memoized for the duration of ONE request: a page, its
// generateMetadata and its components often ask the same question.

const readSaleEvents = cachedRead("sale-events", async (): Promise<SaleEvent[]> => {
  const { data, error } = await createPublicClient()
    .from("sale_events")
    .select("*")
    .eq("is_active", true)
    .gt("ends_at", new Date().toISOString())
    .order("starts_at", { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []) as SaleEvent[]
})

// Holiday / special sale events that haven't ended (running or still to come).
// Every storefront product read lays the running ones over its prices
// (applySaleEvents), by the clock at that moment, so cards, the product page,
// the cart and the assistant all show the sale price place_order will charge.
// A failed read shows regular prices rather than breaking the page.
export const getSaleEvents = cache(async (): Promise<SaleEvent[]> => {
  try {
    return await readSaleEvents()
  } catch (error) {
    console.error("Failed to load sale events:", error instanceof Error ? error.message : error) // i18n-ignore: developer-facing
    return []
  }
})

/** The sale events running right now, biggest discount first. */
export async function getRunningSaleEvents(): Promise<SaleEvent[]> {
  return runningEvents(await getSaleEvents(), Date.now())
}

async function withSales<T extends CatalogProduct>(products: T[]): Promise<T[]> {
  const events = await getSaleEvents()
  if (events.length === 0) return products
  const now = Date.now()
  return products.map((product) => applySaleEvents(product, events, now))
}

const readCategories = cachedRead("categories", async (): Promise<Category[]> => {
  const { data, error } = await createPublicClient()
    .from("categories")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
  if (error) throw new Error(`Failed to load categories: ${error.message}`) // i18n-ignore: developer-facing
  return data as Category[]
})
const loadCategories = cache(readCategories)

// PostgREST's "there is no such function": migration 0034 has not been run.
const NO_SUCH_FUNCTION = "PGRST202"

interface PageArgs {
  p_category_slug: string | null
  p_query: string | null
  p_min_price: number | null
  p_max_price: number | null
  p_in_stock: boolean
  p_min_rating: number | null
  p_on_sale: boolean
  p_only: string | null
  p_sort: string
  p_page: number
  p_page_size: number
}

interface ProductsPage {
  total: number
  page: number
  products: CatalogRow[]
}

// null: the function isn't there (see above).
async function fetchPage(args: PageArgs): Promise<ProductsPage | null> {
  const { data, error } = await createPublicClient().rpc("catalog_products", args)
  if (error?.code === NO_SUCH_FUNCTION) return null
  if (error) throw new Error(`Failed to load products: ${error.message}`) // i18n-ignore: developer-facing
  return data as ProductsPage
}
const cachedPage = cachedRead("products-page", fetchPage)

async function fetchFacets(categorySlug: string | null, query: string | null): Promise<FacetCounts | null> {
  const { data, error } = await createPublicClient().rpc("catalog_facets", {
    p_category_slug: categorySlug,
    p_query: query,
    p_price_min: PRICE_BUCKETS.map((b) => b.min),
    p_price_max: PRICE_BUCKETS.map((b) => (b.max === Infinity ? null : b.max)),
    p_ratings: RATING_THRESHOLDS,
  })
  if (error?.code === NO_SUCH_FUNCTION) return null
  if (error) throw new Error(`Failed to load product counts: ${error.message}`) // i18n-ignore: developer-facing
  return data as FacetCounts
}
const cachedFacets = cachedRead("product-facets", fetchFacets)

// Before migration 0034 only: every product, without the long texts.
const CATALOG_COLUMNS =
  "id, category_id, slug, sku, name_en, name_am, price, compare_at_price, stock, rating, is_active, is_featured, is_popular, is_flash_sale, created_at"
const readWholeCatalog = cachedRead("whole-catalog", async (): Promise<CatalogRow[]> => {
  const { data, error } = await createPublicClient()
    .from("products")
    .select(`${CATALOG_COLUMNS}, ${PRODUCT_JOINS}`)
    .eq("is_active", true)
  if (error) throw new Error(`Failed to load products: ${error.message}`) // i18n-ignore: developer-facing
  return data as CatalogRow[]
})

const loadWholeCatalog = cache(async () => {
  const [categories, rows] = await Promise.all([loadCategories(), readWholeCatalog()])
  return { categories, products: await inShopOrder(rows.map(toCatalogProduct), categories) }
})

// "Recommended" = catalog order: by category, then SKU within it (this is
// exactly the order the seed data was authored in).
async function inShopOrder<P extends CatalogProduct>(products: P[], categories: Category[]): Promise<P[]> {
  const sortOrderById = new Map(categories.map((c) => [c.id, c.sort_order]))
  return (await withSales(inActiveCategories(products, categories))).sort(
    (a, b) =>
      (sortOrderById.get(a.category_id) ?? 0) - (sortOrderById.get(b.category_id) ?? 0) || a.sku.localeCompare(b.sku)
  )
}

const DEFAULT_PAGE_SIZE = 12
// Searches are too varied to be worth remembering, and so are pages no shop
// this size has; both go straight to the database.
const MAX_CACHED_PAGE = 50

// Keyed by the parameters written out, so that a page and its generateMetadata,
// which each build their own object, share one read.
const loadProducts = cache(async (key: string): Promise<ProductListResult> => {
  const params = JSON.parse(key) as GetProductsParams
  const pageSize = params.pageSize ?? DEFAULT_PAGE_SIZE
  const bucket = PRICE_BUCKETS.find((b) => b.id === params.priceBucket)
  const args: PageArgs = {
    p_category_slug: params.categorySlug ?? null,
    p_query: params.query ?? null,
    p_min_price: bucket?.min ?? null,
    p_max_price: bucket && bucket.max !== Infinity ? bucket.max : null,
    p_in_stock: params.inStockOnly ?? false,
    p_min_rating: params.minRating ?? null,
    p_on_sale: params.onSaleOnly ?? false,
    p_only: params.only ?? null,
    p_sort: params.sort ?? "recommended",
    // Beyond any real page, and still a number the database's int can hold.
    p_page: Math.min(params.page ?? 1, 1_000_000),
    p_page_size: pageSize,
  }
  const read = args.p_query === null && args.p_page <= MAX_CACHED_PAGE ? cachedPage : fetchPage
  const [found, categories] = await Promise.all([read(args), loadCategories()])
  if (!found) return listProducts((await loadWholeCatalog()).products, categories, params)

  const products = (await withSales(found.products.map(toCatalogProduct))).map((p) => withCategory(p, categories))
  return {
    products,
    total: found.total,
    page: found.page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(found.total / pageSize)),
  }
})

export async function getProducts(params: GetProductsParams = {}): Promise<ProductListResult> {
  // A category slug that can't exist matches nothing — never a query.
  if (params.categorySlug && !isValidSlug(params.categorySlug)) {
    return { products: [], total: 0, page: 1, pageSize: params.pageSize ?? DEFAULT_PAGE_SIZE, totalPages: 1 }
  }
  return loadProducts(JSON.stringify(params))
}

const loadFacets = cache(async (categorySlug: string | null, query: string | null) => {
  const read = query === null ? cachedFacets : fetchFacets
  const [counts, categories] = await Promise.all([read(categorySlug, query), loadCategories()])
  if (counts) {
    const best = counts.best_deal
    return {
      facets: facetsFromCounts(counts, categories),
      maxDiscountPercent: best ? maxDiscountPercent([{ price: best.price, compare_at_price: best.original }]) : 0,
    }
  }
  const { products } = await loadWholeCatalog()
  return {
    facets: computeFilterFacets(products, categories, { categorySlug: categorySlug ?? undefined, query: query ?? undefined }),
    maxDiscountPercent: maxDiscountPercent(products),
  }
})

export async function getFilterFacets(
  params: { categorySlug?: string; query?: string } = {}
): Promise<FilterFacets> {
  return (await loadFacets(params.categorySlug ?? null, params.query ?? null)).facets
}

export async function getCategories(): Promise<CategoryWithCount[]> {
  const [categories, { facets }] = await Promise.all([loadCategories(), loadFacets(null, null)])
  const counts = new Map(facets.categories.map((c) => [c.slug, c.count]))
  return categories.map((c) => ({ ...c, productCount: counts.get(c.slug) ?? 0 }))
}

export async function getCategoryBySlug(slug: string): Promise<CategoryWithCount | undefined> {
  if (!isValidSlug(slug)) return undefined
  return (await getCategories()).find((c) => c.slug === slug)
}

export const getProductBySlug = cache(async (slug: string): Promise<ProductWithCategory | undefined> => {
  // A slug that can't exist is "not found" — never a query (see lib/slug.ts).
  if (!isValidSlug(slug)) return undefined
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("products")
    // !inner + the filter: a product whose category is switched off is "not found" too.
    .select(`*, ${PRODUCT_JOINS}, categories!inner(name_en, name_am, slug)`)
    .eq("slug", slug)
    .eq("is_active", true)
    .eq("categories.is_active", true)
    .maybeSingle()

  if (error) throw new Error(`Failed to load product: ${error.message}`) // i18n-ignore: developer-facing
  if (!data) return undefined

  const { categories: category, ...row } = data as ProductRow & {
    categories: { name_en: string; name_am: string; slug: string } | null
  }
  const [product] = await withSales([toProduct(row)])
  return {
    ...product,
    categoryName: category?.name_en ?? "",
    categoryNameAm: category?.name_am ?? "",
    categorySlug: category?.slug ?? "",
  }
})

export async function getFeaturedProducts(limit = 8): Promise<ProductSummary[]> {
  return (await getProducts({ only: "featured", pageSize: limit })).products
}

export async function getPopularProducts(limit = 8): Promise<ProductSummary[]> {
  return (await getProducts({ only: "popular", pageSize: limit })).products
}

export async function getFlashDeals(limit = 8): Promise<ProductSummary[]> {
  return (await getProducts({ only: "flash", pageSize: limit })).products
}

/** The products a running holiday / special sale makes cheaper. */
export async function getSaleEventProducts(limit = 8): Promise<ProductSummary[]> {
  return (await getProducts({ only: "event", pageSize: limit })).products
}

// The newest products first (by when they were added). Products created in
// the same moment keep the catalog order.
export async function getNewArrivals(limit = 10): Promise<ProductSummary[]> {
  return (await getProducts({ sort: "newest", pageSize: limit })).products
}

// The facts behind the homepage's "Special Deals" banner, computed from the
// products actually on sale — so "Up to N% Off" is never larger than the
// biggest real discount, and the banner disappears when nothing is on sale.
export interface DealsSummary {
  count: number
  maxDiscountPercent: number
}

export async function getDealsSummary(): Promise<DealsSummary> {
  const { facets, maxDiscountPercent } = await loadFacets(null, null)
  return { count: facets.onSaleCount, maxDiscountPercent }
}

// Every product a visitor can see, with its description, in catalog order —
// what the shopping assistant is told the shop sells (lib/ai/assistant-context.ts).
// Read live, and by nothing else: it is the one read that needs the whole catalogue.
export async function getAllActiveProducts(): Promise<ProductWithCategory[]> {
  const [categories, { data, error }] = await Promise.all([
    loadCategories(),
    createPublicClient().from("products").select(`*, ${PRODUCT_JOINS}`).eq("is_active", true),
  ])
  if (error) throw new Error(`Failed to load products: ${error.message}`) // i18n-ignore: developer-facing
  const products = await inShopOrder((data as ProductRow[]).map((row) => toProduct(row)), categories)
  return products.map((product) => withCategory(product, categories))
}
