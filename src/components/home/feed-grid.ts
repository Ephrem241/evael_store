// The "For You" grid, shared by its server-rendered first page and the pages
// added below it, so the new cards continue the same columns.
export const FEED_GRID_CLASS = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-6"
// How wide the photo itself is: its share of the row, less the gaps, the card's
// border and the 12px of padding on each side. Overstating it makes phones
// download the 640px copy where the 320px one is already sharp.
export const FEED_CARD_SIZES =
  "(min-width: 1280px) 170px, (min-width: 1024px) calc(25vw - 54px), (min-width: 640px) calc(33vw - 50px), calc(50vw - 48px)"

// How many cards of the feed, and of the Flash Deals row, are built with the
// page. The rest of that first page comes along as data and is built as it nears
// the screen: every card costs a phone work while the page is starting. Six fills
// two, three or six columns, and is more than the Flash Deals row ever shows.
export const FIRST_CARDS = 6

// Pages up to this one load by themselves as the shopper scrolls; after it a
// "View more" button takes over, so the footer can always be reached.
export const AUTO_LOAD_PAGES = 3

export type FeedNext = "auto" | "button" | "done"

/** How the page after `lastPage` (of `totalPages`) is loaded, if there is one. */
export function nextFeedLoad(lastPage: number, totalPages: number, autoPages: number = AUTO_LOAD_PAGES): FeedNext {
  if (lastPage >= totalPages) return "done"
  return lastPage < autoPages ? "auto" : "button"
}
