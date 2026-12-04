import { WalletCards } from "lucide-react"

import { getT } from "@/lib/i18n/server"
import { PaymentMethodGroups } from "@/components/checkout/payment-method-groups"

// "Pay your way": the heading on the left, then what works today and what is
// coming, from the one list in services/payment.ts (shared with the cart's
// "We accept"). Compact on phones and styled with warm brand/gold/semantic
// accents from the Evael palette.
async function PaymentMethods() {
  const t = await getT()

  return (
    <section
      aria-labelledby="payments-heading"
      className="relative isolate grid gap-3 overflow-hidden rounded-card border border-gold-border/70 bg-linear-to-br from-brand-soft via-surface to-warning-tint p-3.5 shadow-soft sm:gap-5 sm:p-5 lg:grid-cols-[17rem_1fr] lg:items-center lg:gap-10 lg:px-8 lg:py-6"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-12 -right-10 -z-10 size-36 rounded-full bg-gold/20 blur-2xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-12 -left-10 -z-10 size-36 rounded-full bg-brand/10 blur-2xl"
      />
      <div className="space-y-1 sm:space-y-1.5">
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-strong text-gold sm:size-8"
          >
            <WalletCards className="size-3.5 sm:size-4" />
          </span>
          <h2 id="payments-heading" className="font-display text-lg leading-tight font-bold text-charcoal sm:type-section">
            {t("home.payments.title")}
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-charcoal/80 sm:text-sm">{t("home.payments.text")}</p>
      </div>
      <PaymentMethodGroups
        t={t}
        idPrefix="payments"
        colorful
        className="gap-x-5 gap-y-2.5 sm:gap-x-10 sm:gap-y-4"
      />
    </section>
  )
}

export { PaymentMethods }
