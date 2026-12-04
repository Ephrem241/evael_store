import { Banknote, Landmark, Smartphone } from "lucide-react"
import { cn } from "cn"

import type { Translator } from "@/lib/i18n/translator"
import { paymentMethods, type PaymentMethod } from "@/lib/services/payment"

const ICONS = { cash: Banknote, wallet: Smartphone, bank: Landmark } as const

function methodName(method: PaymentMethod, t: Translator): string {
  return "key" in method.label ? t(method.label.key) : method.label.name
}

const COLORFUL_METHOD_STYLE: Record<string, { chip: string; badge: string }> = {
  cod: {
    chip: "border-success/35 bg-success-tint text-charcoal",
    badge: "bg-success text-white",
  },
  telebirr: {
    chip: "border-brand/25 bg-brand-soft text-brand-ink",
    badge: "bg-brand-strong text-white",
  },
  cbe: {
    chip: "border-info/25 bg-surface text-info",
    badge: "bg-info text-white",
  },
  awash: {
    chip: "border-gold-border bg-warning-tint text-warning-text",
    badge: "bg-gold text-brand-deepest",
  },
  dashen: {
    chip: "border-brand/25 bg-surface text-brand-ink",
    badge: "bg-brand text-white",
  },
  abyssinia: {
    chip: "border-gold-border bg-warning-tint text-charcoal",
    badge: "bg-brand-deepest text-gold",
  },
}

// One group of methods under a small label pill: "Available" in the success
// colour, "Coming Soon" in the secondary one (or gold when `colorful`). Each
// method is a chip with an icon and its name.
function MethodGroup({
  id,
  label,
  tone,
  methods,
  size,
  colorful,
  t,
}: {
  id: string
  label: string
  tone: "success" | "muted"
  methods: PaymentMethod[]
  size: "md" | "sm"
  colorful: boolean
  t: Translator
}) {
  return (
    <div className={cn(colorful ? "space-y-1.5 sm:space-y-2" : "space-y-2")}>
      <p
        id={id}
        className={cn(
          "inline-flex h-5 items-center rounded-full px-2.5 text-[11px] font-semibold",
          tone === "success"
            ? colorful
              ? "bg-success text-white"
              : "bg-success/10 text-success"
            : colorful
              ? "bg-gold text-brand-deepest"
              : "bg-subtle text-muted-text"
        )}
      >
        {label}
      </p>
      <ul aria-labelledby={id} className={cn("flex flex-wrap", colorful ? "gap-1.5 sm:gap-2" : "gap-2")}>
        {methods.map((method) => {
          const Icon = ICONS[method.kind]
          const style = colorful ? COLORFUL_METHOD_STYLE[method.id] : undefined
          return (
            <li
              key={method.id}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-(--radius-control) border font-medium sm:gap-2",
                style ? style.chip : "border-border bg-surface text-charcoal",
                size === "md"
                  ? colorful
                    ? "h-8 px-2.5 text-xs sm:h-10 sm:px-3 sm:text-sm"
                    : "h-10 px-3 text-sm"
                  : "h-8 px-2.5 text-xs"
              )}
            >
              {style ? (
                <span
                  aria-hidden
                  className={cn("flex size-4.5 shrink-0 items-center justify-center rounded-full sm:size-5", style.badge)}
                >
                  <Icon className="size-3" strokeWidth={2} />
                </span>
              ) : (
                <Icon
                  aria-hidden
                  className={cn(size === "md" ? "size-4" : "size-3.5", method.available ? "text-success" : "text-muted-text")}
                  strokeWidth={1.5}
                />
              )}
              {methodName(method, t)}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// What can pay for an order: the methods checkout really takes ("Available")
// and those still to come ("Coming Soon"), from the one list in
// services/payment.ts. Used by the home page's "Pay your way" and the cart's
// "We accept", so the two can never disagree. Takes the translator as a prop,
// so server and client components can both render it. `idPrefix` keeps the
// label ids unique on a page.
function PaymentMethodGroups({
  t,
  idPrefix,
  size = "md",
  colorful = false,
  className,
}: {
  t: Translator
  idPrefix: string
  size?: "md" | "sm"
  colorful?: boolean
  className?: string
}) {
  const available = paymentMethods.filter((method) => method.available)
  const upcoming = paymentMethods.filter((method) => !method.available)

  return (
    <div className={cn("flex flex-wrap items-start gap-x-8 gap-y-4", className)}>
      {available.length > 0 && (
        <MethodGroup
          id={`${idPrefix}-available`}
          label={t("home.payments.available")}
          tone="success"
          methods={available}
          size={size}
          colorful={colorful}
          t={t}
        />
      )}
      {upcoming.length > 0 && (
        <MethodGroup
          id={`${idPrefix}-upcoming`}
          label={t("home.payments.comingSoon")}
          tone="muted"
          methods={upcoming}
          size={size}
          colorful={colorful}
          t={t}
        />
      )}
    </div>
  )
}

export { PaymentMethodGroups }
