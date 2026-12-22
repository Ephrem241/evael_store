"use client"

import { FormSkeleton } from "@/components/feedback/skeletons"
import { useMemo } from "react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"

import { useT } from "@/lib/i18n/provider"
import { useHomepageSettings } from "@/lib/hooks/use-admin-data"
import { updateHomepageSettings } from "@/lib/services/admin-homepage"
import type { HomepageSettings } from "@/lib/services/homepage"
import { BannerImagesField } from "@/components/admin/banner-images-field"
import { FormField } from "@/components/forms/form-field"
import { Button } from "@/components/ui/button"

// The placeholder an admin types into the deals headline (see fillDealTokens),
// and a private marker used to find where it belongs inside the translated hint.
const PROMO_TOKEN = "{maxDiscount}"
const TOKEN_MARK = "\u0001"

// The end date is stored as an ISO timestamp (an absolute moment), but an
// <input type="datetime-local"> speaks "YYYY-MM-DDTHH:mm" in the admin's own
// time zone. These convert between the two; an empty value means "no end date".
function toLocalInput(iso: string): string {
  const date = iso ? new Date(iso) : null
  if (!date || Number.isNaN(date.getTime())) return ""
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fromLocalInput(local: string): string {
  const date = local ? new Date(local) : null
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : ""
}

function AdminHomepageContent() {
  const t = useT()
  const { data: settings, loading, error, reload } = useHomepageSettings()

  const formValues = useMemo(
    () => (settings ? { ...settings, promoEndsAt: toLocalInput(settings.promoEndsAt) } : undefined),
    [settings]
  )
  const {
    register,
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<HomepageSettings>({ values: formValues })

  if (loading) return <FormSkeleton fields={6} />

  if (error || !settings) {
    return <p className="text-sm text-error">{t("admin.loadFailed.homepage")}</p>
  }

  async function onSubmit(values: HomepageSettings) {
    const result = await updateHomepageSettings({ ...values, promoEndsAt: fromLocalInput(values.promoEndsAt) })
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(t("admin.homepage.saved"))
    reload()
  }

  const en = (label: string) => t("admin.homepage.english", { label })
  const am = (label: string) => t("admin.homepage.amharic", { label })

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="max-w-3xl space-y-8">
      <p className="text-sm text-muted-text">{t("admin.homepage.hint")}</p>

      <section className="space-y-4 rounded-card border border-border bg-card p-5">
        <h2 className="font-medium text-charcoal">{t("admin.homepage.hero")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Two lines on purpose: a line break in the headline is shown on the storefront, and a one-line input would hide and drop it. */}
          <FormField id="heroHeadline" label={en(t("admin.homepage.headline"))} multiline registration={register("heroHeadline")} />
          <FormField id="heroHeadlineAm" label={am(t("admin.homepage.headline"))} multiline registration={register("heroHeadlineAm")} />
          <FormField id="heroSubtext" label={en(t("admin.homepage.subtext"))} registration={register("heroSubtext")} />
          <FormField id="heroSubtextAm" label={am(t("admin.homepage.subtext"))} registration={register("heroSubtextAm")} />
          <FormField id="heroCtaLabel" label={en(t("admin.homepage.primaryLabel"))} registration={register("heroCtaLabel")} />
          <FormField id="heroCtaLabelAm" label={am(t("admin.homepage.primaryLabel"))} registration={register("heroCtaLabelAm")} />
          <FormField
            id="heroSecondaryCtaLabel"
            label={en(t("admin.homepage.secondaryLabel"))}
            registration={register("heroSecondaryCtaLabel")}
          />
          <FormField
            id="heroSecondaryCtaLabelAm"
            label={am(t("admin.homepage.secondaryLabel"))}
            registration={register("heroSecondaryCtaLabelAm")}
          />
          <FormField id="heroCtaHref" label={t("admin.homepage.primaryLink")} registration={register("heroCtaHref")} />
          <FormField
            id="heroSecondaryCtaHref"
            label={t("admin.homepage.secondaryLink")}
            registration={register("heroSecondaryCtaHref")}
          />
          <FormField id="heroEyebrow" label={en(t("admin.homepage.eyebrow"))} registration={register("heroEyebrow")} />
          <FormField id="heroEyebrowAm" label={am(t("admin.homepage.eyebrow"))} registration={register("heroEyebrowAm")} />
          <FormField id="heroFlourish" label={en(t("admin.homepage.flourish"))} registration={register("heroFlourish")} />
          <FormField id="heroFlourishAm" label={am(t("admin.homepage.flourish"))} registration={register("heroFlourishAm")} />
        </div>
        <p className="text-xs leading-relaxed text-muted-text">{t("admin.homepage.heroTextHint")}</p>
        <div className="border-t border-border pt-4">
          <Controller
            name="heroImages"
            control={control}
            render={({ field }) => (
              <BannerImagesField id="heroImages" kind="hero" value={field.value ?? []} onChange={field.onChange} />
            )}
          />
        </div>
      </section>

      <section className="space-y-4 rounded-card border border-border bg-card p-5">
        <h2 className="font-medium text-charcoal">{t("admin.homepage.promo")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="promoEyebrow" label={en(t("admin.homepage.eyebrow"))} registration={register("promoEyebrow")} />
          <FormField id="promoEyebrowAm" label={am(t("admin.homepage.eyebrow"))} registration={register("promoEyebrowAm")} />
          <FormField id="promoHeadline" label={en(t("admin.homepage.headline"))} registration={register("promoHeadline")} />
          <FormField id="promoHeadlineAm" label={am(t("admin.homepage.headline"))} registration={register("promoHeadlineAm")} />
          <FormField id="promoSubtext" label={en(t("admin.homepage.subtext"))} registration={register("promoSubtext")} />
          <FormField id="promoSubtextAm" label={am(t("admin.homepage.subtext"))} registration={register("promoSubtextAm")} />
          <FormField id="promoCtaLabel" label={en(t("admin.homepage.buttonLabel"))} registration={register("promoCtaLabel")} />
          <FormField id="promoCtaLabelAm" label={am(t("admin.homepage.buttonLabel"))} registration={register("promoCtaLabelAm")} />
          <FormField id="promoCtaHref" label={t("admin.homepage.buttonLink")} registration={register("promoCtaHref")} />
          <FormField
            id="promoEndsAt"
            type="datetime-local"
            label={t("admin.homepage.endsAt")}
            registration={register("promoEndsAt")}
          />
        </div>
        <p className="text-xs leading-relaxed text-muted-text">{t("admin.homepage.endsAtHint")}</p>
        <p className="text-xs leading-relaxed text-muted-text">
          {/* The placeholder itself must be typed exactly, in Latin letters, so
              it is shown as a code chip inside the (translated) sentence. */}
          {t("admin.homepage.promoHint", { token: TOKEN_MARK })
            .split(TOKEN_MARK)
            .flatMap((part, i) => [
              i > 0 ? (
                <code key={`token-${i}`} lang="en" className="rounded bg-brand-soft px-1 py-0.5 font-mono text-[11px] text-charcoal">
                  {PROMO_TOKEN}
                </code>
              ) : null,
              part,
            ])}
        </p>
        <div className="border-t border-border pt-4">
          <Controller
            name="promoImages"
            control={control}
            render={({ field }) => (
              <BannerImagesField
                id="promoImages"
                kind="popup"
                value={field.value ?? []}
                onChange={field.onChange}
              />
            )}
          />
        </div>
      </section>

      <section className="space-y-6 rounded-card border border-border bg-card p-5">
        <div className="space-y-1">
          <h2 className="font-medium text-charcoal">{t("admin.homepage.saleBanners")}</h2>
          <p className="text-xs leading-relaxed text-muted-text">{t("admin.homepage.saleBannersHint")}</p>
        </div>
        <div className="space-y-3">
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-charcoal">{t("admin.homepage.flashText")}</h3>
            <p className="text-xs leading-relaxed text-muted-text">{t("admin.homepage.bannerTextHint")}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="flashTitle" label={en(t("admin.homepage.headline"))} registration={register("flashTitle")} />
            <FormField id="flashTitleAm" label={am(t("admin.homepage.headline"))} registration={register("flashTitleAm")} />
            <FormField id="flashSubtitle" label={en(t("admin.homepage.subtext"))} registration={register("flashSubtitle")} />
            <FormField id="flashSubtitleAm" label={am(t("admin.homepage.subtext"))} registration={register("flashSubtitleAm")} />
          </div>
        </div>
        <Controller
          name="flashImages"
          control={control}
          render={({ field }) => (
            <BannerImagesField id="flashImages" kind="flash" value={field.value ?? []} onChange={field.onChange} />
          )}
        />
        <div className="border-t border-border pt-4">
          <Controller
            name="savingsImage"
            control={control}
            render={({ field }) => (
              <BannerImagesField
                id="savingsImage"
                kind="savings"
                value={field.value ? [field.value] : []}
                onChange={(urls) => field.onChange(urls[0] ?? "")}
              />
            )}
          />
        </div>
        <div className="space-y-3">
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-charcoal">{t("admin.homepage.savingsText")}</h3>
            <p className="text-xs leading-relaxed text-muted-text">{t("admin.homepage.savingsTextHint")}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="savingsTitle" label={en(t("admin.homepage.headline"))} registration={register("savingsTitle")} />
            <FormField id="savingsTitleAm" label={am(t("admin.homepage.headline"))} registration={register("savingsTitleAm")} />
            <FormField id="savingsText" label={en(t("admin.homepage.subtext"))} registration={register("savingsText")} />
            <FormField id="savingsTextAm" label={am(t("admin.homepage.subtext"))} registration={register("savingsTextAm")} />
            <FormField id="savingsCtaLabel" label={en(t("admin.homepage.buttonLabel"))} registration={register("savingsCtaLabel")} />
            <FormField id="savingsCtaLabelAm" label={am(t("admin.homepage.buttonLabel"))} registration={register("savingsCtaLabelAm")} />
            <FormField id="savingsCtaHref" label={t("admin.homepage.buttonLink")} registration={register("savingsCtaHref")} />
          </div>
        </div>
      </section>

      <Button type="submit" disabled={isSubmitting}>
        {t("admin.homepage.save")}
      </Button>
    </form>
  )
}

export { AdminHomepageContent }
