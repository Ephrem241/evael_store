"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { cn } from "cn"

// A quiet fade-and-rise as a section scrolls into view (400ms, once). It is only
// used below the fold: anything above it (the hero) must be visible immediately,
// so it uses plain CSS animation instead. A CSS transition started by an
// IntersectionObserver, so that no page has to download an animation library for
// it. Anyone who asked their system for reduced motion gets the fade without the
// movement.
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        setShown(true)
        observer.disconnect()
      },
      { rootMargin: "0px 0px -60px 0px" }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      className={cn(
        "transition-[opacity,translate] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]",
        !shown && "translate-y-[18px] opacity-0 motion-reduce:translate-none",
        className
      )}
    >
      {children}
    </div>
  )
}
