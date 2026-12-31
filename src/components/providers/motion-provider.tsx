"use client"

import type { ReactNode } from "react"
import { LazyMotion, MotionConfig, domAnimation } from "framer-motion"

// How framer-motion behaves. Wraps the one component that uses it (the deal
// popup, loaded on its own after the page); the rest of the site animates with CSS.
//  - LazyMotion + domAnimation: only the DOM animation features. `strict` makes
//    any component that imports the full `motion.*` (instead of the lightweight
//    `m.*`) throw in development, so the saving can't be lost by accident.
//  - reducedMotion="user": anyone whose system asks for less motion gets
//    instant state changes instead of transitions.
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  )
}
