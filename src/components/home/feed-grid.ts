// The "For You" grid, shared by its server-rendered first page and the pages
// added below it, so the new cards continue the same columns.
export const FEED_GRID_CLASS = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-6"
export const FEED_CARD_SIZES = "(min-width: 1280px) 200px, (min-width: 1024px) 23vw, (min-width: 640px) 31vw, 48vw"

// Pages up to this one load by themselves as the shopper scrolls; after it a
// "View more" button takes over, so the footer can always be reached.
export const AUTO_LOAD_PAGES = 3

export type FeedNext = "auto" | "button" | "done"

/** How the page after `lastPage` (of `totalPages`) is loaded, if there is one. */
export function nextFeedLoad(lastPage: number, totalPages: number, autoPages: number = AUTO_LOAD_PAGES): FeedNext {
  if (lastPage >= totalPages) return "done"
  return lastPage < autoPages ? "auto" : "button"
}
