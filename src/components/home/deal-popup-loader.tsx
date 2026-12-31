"use client"

import { useEffect, useState, type ComponentProps } from "react"
import dynamic from "next/dynamic"

import type { DealPopup } from "@/components/home/deal-popup"

const LazyDealPopup = dynamic(() => import("@/components/home/deal-popup").then((m) => m.DealPopup), { ssr: false })

// The popup only opens seconds after the page has loaded, so its code (and the
// animation library, which nothing else in the shop uses) is fetched once the
// browser has nothing better to do, not along with the page.
function DealPopupLoader(props: ComponentProps<typeof DealPopup>) {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    // Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback !== "function") {
      const timer = setTimeout(() => setReady(true), 1500)
      return () => clearTimeout(timer)
    }
    const handle = window.requestIdleCallback(() => setReady(true), { timeout: 3000 })
    return () => window.cancelIdleCallback(handle)
  }, [])

  return ready ? <LazyDealPopup {...props} /> : null
}

export { DealPopupLoader }
