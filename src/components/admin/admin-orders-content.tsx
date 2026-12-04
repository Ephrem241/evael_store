"use client"

import { TableSkeleton } from "@/components/feedback/skeletons"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { CheckCircle2, ShoppingCart, Trash2 } from "lucide-react"

import { useT } from "@/lib/i18n/provider"
import type { OrderRecord, OrderStatus as Status } from "@/lib/types/orders"
import { useAllOrders } from "@/lib/hooks/use-orders"
import { useProfiles } from "@/lib/hooks/use-admin-data"
import { deleteOrder, updateOrderStatus } from "@/lib/services/orders"
import { useOrderAlertsStore } from "@/lib/store/order-alerts"
import { getPaymentProvider } from "@/lib/services/payment"
import {
  ORDER_HISTORY_FILTERS,
  matchesOrderHistoryFilter,
  statusMenuOptions,
  type OrderHistoryFilter,
} from "@/lib/order-status"
import { formatOrderDate } from "@/lib/date"
import { formatNumber, formatPrice } from "@/lib/currency"
import { ConfirmDeleteDialog } from "@/components/admin/confirm-delete-dialog"
import { OrderStatus } from "@/components/order/order-status"
import { EmptyState } from "@/components/feedback/empty-state"
import { CommitSelect } from "@/components/forms/commit-select"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Chip } from "@/components/ui/chip"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"

function deliveredAt(order: OrderRecord): string {
  const entry = [...order.status_history].reverse().find((event) => event.status === "delivered")
  return entry?.at ?? order.updated_at
}

function itemQuantity(order: OrderRecord): number {
  return order.items.reduce((sum, item) => sum + item.quantity, 0)
}

function AdminOrdersContent({ mode = "all" }: { mode?: "all" | "delivered" }) {
  const t = useT()
  const { data: orders, loading: ordersLoading, reload } = useAllOrders()
  const { data: profiles, loading: profilesLoading } = useProfiles()
  const unseen = useOrderAlertsStore((s) => s.unseen)
  const markSeen = useOrderAlertsStore((s) => s.markSeen)
  const unseenIds = useMemo(() => new Set(unseen.map((order) => order.id)), [unseen])
  const [filter, setFilter] = useState<OrderHistoryFilter>(mode === "delivered" ? "delivered" : "all")
  const [pendingDelete, setPendingDelete] = useState<OrderRecord | null>(null)
  const [deleting, setDeleting] = useState(false)

  // A new order the watcher found that this list doesn't have yet: reload, so
  // it appears without a page refresh.
  useEffect(() => {
    if (orders && unseen.some((alert) => !orders.some((order) => order.id === alert.id))) reload()
  }, [orders, unseen, reload])

  if (ordersLoading || profilesLoading) return <TableSkeleton columns={7} />

  if (!orders || !profiles) {
    return <p className="text-sm text-error">{t("admin.loadFailed.orders")}</p>
  }

  const isDeliveredView = mode === "delivered"
  const activeFilter: OrderHistoryFilter = isDeliveredView ? "delivered" : filter

  if (orders.length === 0) {
    return <EmptyState icon={isDeliveredView ? CheckCircle2 : ShoppingCart} title={t(isDeliveredView ? "admin.delivered.empty" : "admin.orders.empty")} />
  }

  const shown = orders
    .filter((order) => matchesOrderHistoryFilter(order.status, activeFilter))
    .sort((a, b) => {
      const timeA = new Date(isDeliveredView ? deliveredAt(a) : a.created_at).getTime()
      const timeB = new Date(isDeliveredView ? deliveredAt(b) : b.created_at).getTime()
      return timeB - timeA
    })

  const deliveredOrders = orders.filter((order) => order.status === "delivered")
  const deliveredRevenue = deliveredOrders.reduce((sum, order) => sum + order.total, 0)

  async function handleStatusChange(orderId: string, next: Status) {
    const result = await updateOrderStatus(orderId, next)
    if (!result.success) toast.error(result.error)
    // Reload either way: on a refused change the dropdown must snap back to
    // the order's real status.
    reload()
  }

  async function handleMarkAllSeen() {
    const result = await markSeen()
    if (!result.success) toast.error(result.error)
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return
    setDeleting(true)
    const result = await deleteOrder(pendingDelete.id)
    setDeleting(false)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(t("admin.orders.deleted", { number: pendingDelete.order_number }))
    setPendingDelete(null)
    reload()
  }

  return (
    <div className="space-y-4">
      {isDeliveredView ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <span>
              <span className="text-muted-text">{t("admin.delivered.countLabel")} </span>
              <strong className="font-semibold text-charcoal tabular-nums">{formatNumber(deliveredOrders.length)}</strong>
            </span>
            <span>
              <span className="text-muted-text">{t("admin.delivered.revenueLabel")} </span>
              <strong className="font-semibold text-charcoal tabular-nums">{formatPrice(deliveredRevenue, t)}</strong>
            </span>
          </div>
          <Link href="/admin/orders" className="text-sm font-medium text-brand-ink hover:underline">
            {t("admin.orders.backToOrders")}
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label={t("admin.orders.filterLabel")}
            className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
          >
            {ORDER_HISTORY_FILTERS.map((f) => {
              const count = orders.filter((o) => matchesOrderHistoryFilter(o.status, f)).length
              return (
                <Chip key={f} type="button" selected={filter === f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {t(`admin.orders.filter.${f}`)} ({count})
                </Chip>
              )
            })}
          </div>
          {unseenIds.size > 0 && (
            <Button variant="outline" size="sm" onClick={handleMarkAllSeen} className="shrink-0 self-end sm:self-auto">
              {t("admin.orderAlerts.markAllSeen")}
            </Button>
          )}
        </div>
      )}

      {shown.length === 0 ? (
        <EmptyState
          icon={isDeliveredView ? CheckCircle2 : ShoppingCart}
          title={t(isDeliveredView ? "admin.delivered.empty" : "admin.orders.emptyFilter")}
          action={
            isDeliveredView ? (
              <Button variant="outline" asChild>
                <Link href="/admin/orders">{t("admin.orders.backToOrders")}</Link>
              </Button>
            ) : (
              <Button variant="outline" onClick={() => setFilter("all")}>
                {t("admin.orders.showAll")}
              </Button>
            )
          }
        />
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {shown.map((order) => {
              const customer = profiles.find((p) => p.id === order.user_id)
              const customerName = customer?.fullName ?? order.delivery_address?.full_name ?? t("admin.orders.deletedUser")
              const isTerminal = order.status === "delivered" || order.status === "cancelled"
              const provider = getPaymentProvider(order.payment_method)
              return (
                <li key={order.id} className="space-y-3 rounded-card border border-border bg-card p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/admin/orders/${order.id}`} className="font-semibold text-charcoal hover:underline">
                          #{order.order_number}
                        </Link>
                        {!isDeliveredView && unseenIds.has(order.id) && (
                          <Badge className="bg-brand-strong text-white">{t("admin.orderAlerts.newBadge")}</Badge>
                        )}
                      </div>
                      <p className="truncate text-sm text-charcoal">{customerName}</p>
                      <p className="text-xs text-muted-text">
                        {formatOrderDate(isDeliveredView ? deliveredAt(order) : order.created_at, t.locale)}
                        {isDeliveredView && order.delivery_address?.city ? ` · ${order.delivery_address.city}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-semibold text-charcoal tabular-nums">{formatPrice(order.total, t)}</span>
                      <OrderStatus status={order.status} tone="admin" />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-text">
                    <span>
                      {t.plural("admin.dashboard.itemCount", itemQuantity(order))} ·{" "}
                      {provider ? t(provider.label) : order.payment_method}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {!isDeliveredView ? (
                      <CommitSelect
                        value={order.status}
                        disabled={isTerminal}
                        onCommit={(next) => handleStatusChange(order.id, next as Status)}
                        aria-label={t("admin.orders.changeStatus", { number: order.order_number })}
                        className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2 text-sm text-charcoal outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {statusMenuOptions(order.status).map((status) => (
                          <option key={status} value={status}>
                            {t(`order.status.${status}`)}
                          </option>
                        ))}
                      </CommitSelect>
                    ) : (
                      <span className="text-xs text-muted-text">{order.delivery_address?.phone}</span>
                    )}
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/admin/orders/${order.id}`}>{t("admin.orders.view")}</Link>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t("admin.orders.deleteFor", { number: order.order_number })}
                        onClick={() => setPendingDelete(order)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="max-md:hidden">
            <Table label={t(isDeliveredView ? "admin.delivered.title" : "admin.orders.title")}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("admin.orders.columns.order")}</TableHead>
                  <TableHead>{t("admin.orders.columns.customer")}</TableHead>
                  {isDeliveredView ? (
                    <>
                      <TableHead>{t("admin.delivered.columns.city")}</TableHead>
                      <TableHead>{t("admin.delivered.columns.items")}</TableHead>
                      <TableHead>{t("admin.delivered.columns.deliveredAt")}</TableHead>
                    </>
                  ) : (
                    <TableHead>{t("admin.orders.columns.date")}</TableHead>
                  )}
                  <TableHead>{t("admin.orders.columns.total")}</TableHead>
                  <TableHead>{t("admin.orders.columns.payment")}</TableHead>
                  {!isDeliveredView && <TableHead>{t("admin.orders.columns.status")}</TableHead>}
                  <TableHead>
                    <span className="sr-only">{t("common.actions")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((order) => {
                  const customer = profiles.find((p) => p.id === order.user_id)
                  const customerName = customer?.fullName ?? order.delivery_address?.full_name ?? t("admin.orders.deletedUser")
                  const isTerminal = order.status === "delivered" || order.status === "cancelled"
                  const provider = getPaymentProvider(order.payment_method)
                  return (
                    <TableRow key={order.id}>
                      <TableCell className="whitespace-nowrap font-medium">
                        <div className="flex items-center gap-2">
                          {order.order_number}
                          {!isDeliveredView && unseenIds.has(order.id) && (
                            <Badge className="bg-brand-strong text-white">{t("admin.orderAlerts.newBadge")}</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div>{customerName}</div>
                        {isDeliveredView && order.delivery_address?.phone && (
                          <div className="text-xs text-muted-text">{order.delivery_address.phone}</div>
                        )}
                      </TableCell>
                      {isDeliveredView ? (
                        <>
                          <TableCell className="whitespace-nowrap">{order.delivery_address?.city || "—"}</TableCell>
                          <TableCell className="whitespace-nowrap">
                            {t.plural("admin.dashboard.itemCount", itemQuantity(order))}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {formatOrderDate(deliveredAt(order), t.locale)}
                          </TableCell>
                        </>
                      ) : (
                        <TableCell className="whitespace-nowrap">{formatOrderDate(order.created_at, t.locale)}</TableCell>
                      )}
                      <TableCell className="whitespace-nowrap tabular-nums">{formatPrice(order.total, t)}</TableCell>
                      <TableCell className="whitespace-nowrap">{provider ? t(provider.label) : order.payment_method}</TableCell>
                      {!isDeliveredView && (
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <OrderStatus status={order.status} tone="admin" />
                            <CommitSelect
                              value={order.status}
                              disabled={isTerminal}
                              onCommit={(next) => handleStatusChange(order.id, next as Status)}
                              aria-label={t("admin.orders.changeStatus", { number: order.order_number })}
                              className="h-7 max-lg:h-9 max-lg:text-sm rounded-lg border border-input bg-transparent px-1.5 text-xs text-charcoal outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {statusMenuOptions(order.status).map((status) => (
                                <option key={status} value={status}>
                                  {t(`order.status.${status}`)}
                                </option>
                              ))}
                            </CommitSelect>
                          </div>
                        </TableCell>
                      )}
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Link href={`/admin/orders/${order.id}`} className="text-sm text-brand-ink hover:underline">
                            {t("admin.orders.view")}
                          </Link>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("admin.orders.deleteFor", { number: order.order_number })}
                            onClick={() => setPendingDelete(order)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <ConfirmDeleteDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        title={t("admin.orders.deleteTitle")}
        description={pendingDelete ? t("admin.orders.deleteText", { number: pendingDelete.order_number }) : ""}
        deleting={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}

export { AdminOrdersContent }
