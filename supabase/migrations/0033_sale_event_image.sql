-- ---------------------------------------------------------------------------
-- 0033: a banner image for each holiday / special sale event.
--
-- sale_events.image_url: an optional picture the admin uploads on
-- /admin/sales (stored in the public `banners` bucket, 0006). While the sale
-- runs, its banner on the homepage and the Deals page shows it beside the
-- words. '' means no image: the banner is drawn as before.
--
-- No new policy is needed: the column belongs to sale_events, which is read
-- publicly and written by admins only (0029).
--
-- Safe to run twice.
-- ---------------------------------------------------------------------------

alter table public.sale_events
  add column if not exists image_url text not null default '';

alter table public.sale_events drop constraint if exists sale_events_image_url_length;
alter table public.sale_events
  add constraint sale_events_image_url_length check (length(image_url) <= 500);
