"use client"

import { useState, type ComponentProps } from "react"
import Link from "next/link"

// next/link, fetching the page behind it when the shopper shows interest (the
// pointer on it, a finger touching it, keyboard focus) instead of as soon as the
// link is on screen. The shop's pages are full of links, and every page is
// rendered per request, so the default asked the server for dozens of pages
// nobody opened, competing with the photos on a slow phone connection.
//
// Use it for the shop's links; import it as `Link`.
function IntentLink({ onMouseEnter, onTouchStart, onFocus, ...props }: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const [wanted, setWanted] = useState(false)
  return (
    <Link
      {...props}
      prefetch={wanted ? null : false}
      onMouseEnter={(event) => {
        setWanted(true)
        onMouseEnter?.(event)
      }}
      onTouchStart={(event) => {
        setWanted(true)
        onTouchStart?.(event)
      }}
      onFocus={(event) => {
        setWanted(true)
        onFocus?.(event)
      }}
    />
  )
}

export { IntentLink }
