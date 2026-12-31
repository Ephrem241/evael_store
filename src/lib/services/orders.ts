import { createClient } from "@/lib/supabase/client"
import { refreshShop, thenRefreshShop } from "@/lib/services/shop-refresh"
import { translateDbError } from "@/lib/i18n/db-errors"
import { translate } from "@/lib/i18n/translate"
import { ORDER_STATUSES } from "@/lib/order-status"
import { requestEmailDispatch } from "@/lib/services/email-ping"
import type { OrderItemRecord, OrderRecord, OrderStatus } from "@/lib/types/orders"

// Real order reads and status changes against Postgres. Who can see what is
// enforced by the database (RLS), not by this file: a customer's queries can
// only ever return their own orders; an admin's return everyone's; and only
// an admin's UPDATE is accepted at all.

interface OrderRow extends Omit<OrderRecord, "items"> {
  order_items: OrderItemRecord[] | null
}

const ORDER_SELECT = "*, order_items(*)"

export function toOrderRecord(row: OrderRow): OrderRecord {
  const { order_items, ...order } = row
  return { ...order, items: order_items ?? [] }
}

const NEWEST_FIRST = { ascending: false } as const

export async function fetchMyOrders(userId: string): Promise<OrderRecord[]> {
  const { data, error } = await createClient()
    .from("orders")
    .select(ORDER_SELECT)
    .eq("user_id", userId)
    .order("created_at", NEWEST_FIRST)

  if (error) throw new Error(`Failed to load orders: ${error.message}`) // i18n-ignore: developer-facing
  return (data as OrderRow[]).map(toOrderRecord)
}

// Admin only in practice — for anyone else RLS narrows this to their own.
export async function fetchAllOrders(): Promise<OrderRecord[]> {
  const { data, error } = await createClient()
    .from("orders")
    .select(ORDER_SELECT)
    .order("created_at", NEWEST_FIRST)

  if (error) throw new Error(`Failed to load orders: ${error.message}`) // i18n-ignore: developer-facing
  return (data as OrderRow[]).map(toOrderRecord)
}

export async function fetchOrder(orderId: string): Promise<OrderRecord | null> {
  const { data, error } = await createClient()
    .from("orders")
    .select(ORDER_SELECT)
    .eq("id", orderId)
    .maybeSingle()

  // A malformed id (not a UUID) is "no such order", not a crash.
  if (error?.code === "22P02") return null
  if (error) throw new Error(`Failed to load order: ${error.message}`) // i18n-ignore: developer-facing
  return data ? toOrderRecord(data as OrderRow) : null
}

export type UpdateOrderStatusResult =
  | { success: true; order: OrderRecord }
  | { success: false; error: string }

// Skipping a stage is allowed (a real operator correcting a step); going
// backwards is not. The rules — forward only or to cancelled, delivered /
// cancelled final, no no-op change, the timeline entry, and cancelling puts
// the items back in stock — live in a Postgres trigger (migrations 0003,
// 0018), so they can't be bypassed through the REST API; allowedNextStatuses
// (lib/order-status.ts) mirrors them for the admin's menu. The trigger's
// (English) error text is shown translated.
export async function updateOrderStatus(
  orderId: string,
  nextStatus: OrderStatus
): Promise<UpdateOrderStatusResult> {
  if (!ORDER_STATUSES.includes(nextStatus)) {
    return { success: false, error: translate("order.errors.invalidStatus") }
  }

  const { data, error } = await createClient()
    .from("orders")
    .update({ status: nextStatus })
    .eq("id", orderId)
    .select(ORDER_SELECT)

  if (error) return { success: false, error: translateDbError(error.message) }

  // RLS turns "not allowed" (or "no such order") into zero updated rows
  // rather than an error, so an empty result must not be read as success.
  if (!data || data.length === 0) {
    return { success: false, error: translate("order.errors.notFoundOrDenied") }
  }
  // The database queued the customer's status email (confirmed, shipped,
  // delivered, cancelled; migration 0019); send it now.
  requestEmailDispatch()
  // Cancelling put its items back in stock.
  if (nextStatus === "cancelled") await refreshShop()
  return { success: true, order: toOrderRecord(data[0] as OrderRow) }
}

export type DeleteOrderResult = { success: true } | { success: false; error: string }

// Admin-only (RLS: orders_admin_delete, migration 0032). Open orders restore
// their stock in a BEFORE DELETE trigger before order_items cascades.
export function deleteOrder(orderId: string): Promise<DeleteOrderResult> {
  return thenRefreshShop(writeDeleteOrder(orderId))
}

async function writeDeleteOrder(orderId: string): Promise<DeleteOrderResult> {
  const { data, error } = await createClient().from("orders").delete().eq("id", orderId).select("id")
  if (error) return { success: false, error: translateDbError(error.message) }
  if (!data || data.length === 0) {
    return { success: false, error: translate("order.errors.notFoundOrDenied") }
  }
  return { success: true }
}
