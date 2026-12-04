-- 0032: allow admins to delete orders, restoring stock if an open order is deleted.
--
-- order_items, email_outbox and telegram_outbox all reference orders(id) with
-- ON DELETE CASCADE, so deleting an order cleans up its child rows.
-- If an order is still open (pending, confirmed, preparing, shipped), its
-- stock was deducted at place_order and has not been returned yet — so a
-- BEFORE DELETE trigger restores it to product_sizes (if sized) and products
-- before order_items cascades away. Delivered and cancelled orders leave stock
-- untouched (delivered stock was sold; cancelled stock was already returned).
-- Safe to re-run.

drop policy if exists "orders_admin_delete" on public.orders;
create policy "orders_admin_delete" on public.orders
  for delete using (public.is_admin());

create or replace function public.orders_restore_stock_on_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status not in ('delivered', 'cancelled') then
    update public.product_sizes s
    set stock = s.stock + oi.quantity
    from (
      select product_id, size, sum(quantity)::int as quantity
      from public.order_items
      where order_id = old.id and product_id is not null and size is not null
      group by product_id, size
    ) oi
    where oi.product_id = s.product_id and oi.size = s.label;

    update public.products p
    set stock = p.stock + oi.quantity
    from (
      select product_id, sum(quantity)::int as quantity
      from public.order_items
      where order_id = old.id and product_id is not null and size is null
      group by product_id
    ) oi
    where oi.product_id = p.id;
  end if;
  return old;
end;
$$;

revoke execute on function public.orders_restore_stock_on_delete() from public, anon, authenticated;

drop trigger if exists orders_before_delete_restore_stock on public.orders;
create trigger orders_before_delete_restore_stock
before delete on public.orders
for each row execute function public.orders_restore_stock_on_delete();
