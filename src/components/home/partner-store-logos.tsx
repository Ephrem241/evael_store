import type { PartnerStoreId } from "@/lib/data/partner-stores"

const svgProps = {
  "aria-hidden": true,
  focusable: false,
  className: "h-10 w-full max-w-[134px] sm:h-12 sm:max-w-[160px]",
} as const

function Wordmark({
  x,
  y,
  fill,
  fontSize,
  fontWeight,
  letterSpacing,
  display = false,
  children,
}: {
  x: number
  y: number
  fill: string
  fontSize: string
  fontWeight: string
  letterSpacing: string
  display?: boolean
  children: string
}) {
  return (
    <text
      x={x}
      y={y}
      // i18n-ignore: SVG presentation attribute
      textAnchor="middle"
      fill={fill}
      style={{ fontFamily: display ? "var(--font-display), serif" : "var(--font-sans), sans-serif" }}
      fontSize={fontSize}
      fontWeight={fontWeight}
      letterSpacing={letterSpacing}
    >
      {children}
    </text>
  )
}

// Recognizable typographic and emblem marks for each international store we
// fulfill orders from, styled with Evael's palette tokens so the strip sits
// naturally alongside the storefront cards.
function PartnerStoreLogo({ id }: { id: PartnerStoreId }) {
  switch (id) {
    case "shein":
      return (
        <svg viewBox="0 0 120 36" {...svgProps}>
          <Wordmark x={60} y={24} fill="currentColor" fontSize="18" fontWeight="800" letterSpacing="4.5">
            {/* i18n-ignore: proper brand logo mark */}
            SHEIN
          </Wordmark>
          <line x1="26" y1="29" x2="94" y2="29" stroke="var(--evael-gold)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )

    case "temu":
      return (
        <svg viewBox="0 0 120 36" {...svgProps}>
          <rect x="6" y="4" width="28" height="28" rx="7" fill="var(--evael-primary-strong)" />
          <path
            d="M14 14.5h12l-1 9.5H15l-1-9.5Z"
            fill="none"
            stroke="var(--evael-surface)"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M17.2 14.5v-1.2a2.8 2.8 0 0 1 5.6 0v1.2"
            fill="none"
            stroke="var(--evael-gold)"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <Wordmark x={75} y={24} fill="currentColor" fontSize="16" fontWeight="800" letterSpacing="2">
            {/* i18n-ignore: proper brand logo mark */}
            TEMU
          </Wordmark>
        </svg>
      )

    case "fashionnova":
      return (
        <svg viewBox="0 0 132 36" {...svgProps}>
          <path d="M11 18l2.5-5.5L16 18l-2.5 5.5L11 18Z" fill="var(--evael-gold)" />
          <Wordmark x={72} y={16} fill="currentColor" fontSize="11.5" fontWeight="800" letterSpacing="2">
            {/* i18n-ignore: proper brand logo mark */}
            FASHION
          </Wordmark>
          <Wordmark x={72} y={28} fill="var(--evael-primary-ink)" fontSize="11.5" fontWeight="800" letterSpacing="3">
            {/* i18n-ignore: proper brand logo mark */}
            NOVA
          </Wordmark>
        </svg>
      )

    case "rnb":
      return (
        <svg viewBox="0 0 120 36" {...svgProps}>
          <rect
            x="16"
            y="5"
            width="88"
            height="26"
            rx="13"
            fill="var(--evael-primary-soft)"
            stroke="var(--evael-gold-border)"
            strokeWidth="1.2"
          />
          <Wordmark
            x={60}
            y={23.5}
            fill="var(--evael-primary-ink)"
            fontSize="17"
            fontWeight="700"
            letterSpacing="3.5"
            display
          >
            {/* i18n-ignore: proper brand logo mark */}
            R&amp;B
          </Wordmark>
        </svg>
      )

    case "victoriassecret":
      return (
        <svg viewBox="0 0 132 36" {...svgProps}>
          <Wordmark x={66} y={15} fill="currentColor" fontSize="11.5" fontWeight="600" letterSpacing="2.6" display>
            {/* i18n-ignore: proper brand logo mark */}
            VICTORIA’S
          </Wordmark>
          <line x1="30" y1="19.5" x2="102" y2="19.5" stroke="var(--evael-gold)" strokeWidth="0.9" strokeLinecap="round" />
          <Wordmark x={66} y={31} fill="var(--evael-primary-ink)" fontSize="11.5" fontWeight="600" letterSpacing="4.2" display>
            {/* i18n-ignore: proper brand logo mark */}
            SECRET
          </Wordmark>
        </svg>
      )

    case "amazon":
      return (
        <svg viewBox="0 0 120 36" {...svgProps}>
          <Wordmark x={60} y={21} fill="currentColor" fontSize="17" fontWeight="700" letterSpacing="-0.3">
            {/* i18n-ignore: proper brand logo mark */}
            amazon
          </Wordmark>
          <path
            d="M32 26.5c16 6.2 38 6.2 54.5-0.5"
            fill="none"
            stroke="var(--evael-gold)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M82.5 23.8l4.8 1.9-2.2 4.6"
            fill="none"
            stroke="var(--evael-gold)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )

    case "trendyol":
      return (
        <svg viewBox="0 0 124 36" {...svgProps}>
          <circle cx="17" cy="18" r="5" fill="var(--evael-primary)" />
          <Wordmark x={70} y={23} fill="currentColor" fontSize="15.5" fontWeight="800" letterSpacing="0.4">
            {/* i18n-ignore: proper brand logo mark */}
            trendyol
          </Wordmark>
        </svg>
      )

    case "ikea":
      return (
        <svg viewBox="0 0 120 36" {...svgProps}>
          <rect x="14" y="5" width="92" height="26" rx="4" fill="var(--evael-primary-deepest)" />
          <ellipse cx="60" cy="18" rx="41" ry="10.5" fill="var(--evael-gold)" />
          <Wordmark x={60} y={22.5} fill="var(--evael-primary-deepest)" fontSize="14.5" fontWeight="900" letterSpacing="2.2">
            {/* i18n-ignore: proper brand logo mark */}
            IKEA
          </Wordmark>
        </svg>
      )
  }
}

export { PartnerStoreLogo }
