import type { ReactNode } from "react"

import { AdminShell } from "@/components/admin/admin-shell"
import { LocaleProvider } from "@/lib/i18n/provider"
import { getAdminDictionary, getLocale } from "@/lib/i18n/server"

// The root layout's dictionary leaves the admin's texts out (getClientDictionary),
// so shoppers don't download them; here they are added back.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale()
  return (
    <LocaleProvider locale={locale} dictionary={await getAdminDictionary(locale)}>
      <AdminShell>{children}</AdminShell>
    </LocaleProvider>
  )
}
