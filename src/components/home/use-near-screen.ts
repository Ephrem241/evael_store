"use client"

import { useEffect, useRef, useState } from "react"

/** True for good once the element (`ref`) is within `margin` below the screen. */
export function useNearScreen<T extends Element>(margin = "600px") {
  const ref = useRef<T>(null)
  const [near, setNear] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element || near) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true)
      },
      { rootMargin: `0px 0px ${margin} 0px` }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [margin, near])

  return [ref, near] as const
}
