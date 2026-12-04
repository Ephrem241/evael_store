"use client"

import { useFieldArray, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"

import { useT } from "@/lib/i18n/provider"
import { cityLabel } from "@/lib/services/cities"
import { useStoreContactSettings, useStoreOperationsSettings } from "@/lib/hooks/use-admin-data"
import {
  updateStoreContactSettings,
  updateStoreOperationsSettings,
} from "@/lib/services/admin-store-settings"
import {
  storeOperationsSchema,
  storeSettingsSchema,
  type StoreOperationsValues,
  type StoreSettingsValues,
} from "@/components/admin/store-settings-schema"
import { FormSkeleton } from "@/components/feedback/skeletons"
import { FormField } from "@/components/forms/form-field"
import { Button } from "@/components/ui/button"

// The shop's contact details, free-delivery / return policies, and per-city
// delivery fees: the Contact, Delivery, Returns, Checkout and footer pages read
// these directly from `store_settings` and `delivery_fees`.
function AdminSettingsContent() {
  const t = useT()
  const { data: settings, loading, error, reload } = useStoreContactSettings()
  const {
    data: operations,
    loading: opsLoading,
    error: opsError,
    reload: reloadOps,
  } = useStoreOperationsSettings()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<StoreSettingsValues>({ resolver: zodResolver(storeSettingsSchema), values: settings })

  const {
    register: registerOps,
    control: opsControl,
    handleSubmit: handleOpsSubmit,
    formState: { errors: opsErrors, isSubmitting: opsSubmitting },
  } = useForm<StoreOperationsValues>({
    resolver: zodResolver(storeOperationsSchema),
    values: operations,
  })

  const { fields: feeFields } = useFieldArray({ control: opsControl, name: "deliveryFees" })

  if (loading || opsLoading) return <FormSkeleton fields={8} />

  if (error || !settings || opsError || !operations) {
    return <p className="text-sm text-error">{t("admin.loadFailed.settings")}</p>
  }

  async function onSubmit(values: StoreSettingsValues) {
    const result = await updateStoreContactSettings(values)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(t("admin.settings.saved"))
    reload()
  }

  async function onSubmitOperations(values: StoreOperationsValues) {
    const result = await updateStoreOperationsSettings(values)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(t("admin.settings.operationsSaved"))
    reloadOps()
  }

  return (
    <div className="max-w-3xl space-y-8">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <section className="space-y-4 rounded-card border border-border bg-card p-5">
          <div className="space-y-1">
            <h2 className="font-medium text-charcoal">{t("admin.settings.contactTitle")}</h2>
            <p className="text-sm text-muted-text">{t("admin.settings.hint")}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="phone"
              type="tel"
              label={t("admin.settings.phone")}
              registration={register("phone")}
              error={errors.phone?.message}
            />
            <FormField
              id="whatsapp"
              type="tel"
              label={t("admin.settings.whatsapp")}
              registration={register("whatsapp")}
              error={errors.whatsapp?.message}
            />
            <FormField
              id="telegram"
              label={t("admin.settings.telegram")}
              registration={register("telegram")}
              error={errors.telegram?.message}
            />
            <FormField
              id="email"
              type="email"
              label={t("admin.settings.email")}
              registration={register("email")}
              error={errors.email?.message}
            />
            <FormField id="address" label={t("admin.settings.address")} registration={register("address")} />
            <FormField id="hours" label={t("admin.settings.hours")} registration={register("hours")} />
          </div>
        </section>

        <Button type="submit" disabled={isSubmitting}>
          {t("admin.settings.save")}
        </Button>
      </form>

      <form onSubmit={handleOpsSubmit(onSubmitOperations)} noValidate className="space-y-4">
        <section className="space-y-4 rounded-card border border-border bg-card p-5">
          <div className="space-y-1">
            <h2 className="font-medium text-charcoal">{t("admin.settings.policiesTitle")}</h2>
            <p className="text-sm text-muted-text">{t("admin.settings.policiesHint")}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="freeDeliveryThreshold"
              type="number"
              label={t("admin.settings.freeDeliveryThreshold")}
              registration={registerOps("freeDeliveryThreshold")}
              error={opsErrors.freeDeliveryThreshold?.message}
            />
            <FormField
              id="returnWindowDays"
              type="number"
              label={t("admin.settings.returnWindowDays")}
              registration={registerOps("returnWindowDays")}
              error={opsErrors.returnWindowDays?.message}
            />
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            <div className="space-y-1">
              <h3 className="text-sm font-medium text-charcoal">{t("admin.settings.deliveryFeesTitle")}</h3>
              <p className="text-xs text-muted-text">{t("admin.settings.deliveryFeesHint")}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {feeFields.map((field, index) => (
                <FormField
                  key={field.id}
                  id={`delivery-fee-${index}`}
                  type="number"
                  label={t("admin.settings.cityFee", { city: cityLabel(field.city, t) })}
                  registration={registerOps(`deliveryFees.${index}.fee`)}
                  error={opsErrors.deliveryFees?.[index]?.fee?.message}
                />
              ))}
            </div>
          </div>
        </section>

        <Button type="submit" disabled={opsSubmitting}>
          {t("admin.settings.saveOperations")}
        </Button>
      </form>
    </div>
  )
}

export { AdminSettingsContent }
