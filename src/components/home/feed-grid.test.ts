import { describe, expect, it } from "vitest"

import { AUTO_LOAD_PAGES, nextFeedLoad } from "@/components/home/feed-grid"

describe("nextFeedLoad", () => {
  it("loads by itself until the auto-load limit", () => {
    expect(nextFeedLoad(1, 10)).toBe("auto")
    expect(nextFeedLoad(AUTO_LOAD_PAGES - 1, 10)).toBe("auto")
  })

  it("asks for the button once the limit is reached", () => {
    expect(nextFeedLoad(AUTO_LOAD_PAGES, 10)).toBe("button")
    expect(nextFeedLoad(AUTO_LOAD_PAGES + 4, 10)).toBe("button")
  })

  it("is done after the last page, whichever way it was loaded", () => {
    expect(nextFeedLoad(2, 2)).toBe("done")
    expect(nextFeedLoad(7, 7)).toBe("done")
    expect(nextFeedLoad(1, 1)).toBe("done")
  })

  it("takes a custom limit", () => {
    expect(nextFeedLoad(1, 5, 1)).toBe("button")
    expect(nextFeedLoad(1, 5, 2)).toBe("auto")
  })
})
