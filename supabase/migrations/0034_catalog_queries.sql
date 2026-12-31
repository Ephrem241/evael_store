-- ---------------------------------------------------------------------------
-- 0034: the shop's listings are filtered, sorted, counted and cut into pages by
-- the database, instead of the server reading every product on every request.
--
--   catalog_products: one page of product cards, and how many match in all.
--   catalog_facets:   the numbers beside the filters, the products per category
--                     and the biggest discount, for the same scope.
--
-- Both follow lib/services/catalog.ts (listProducts, computeFilterFacets), which
-- the site uses until this migration has been run. They only read, and run with
-- the caller's own rights (security invoker), so row-level security applies as
-- it does to a plain select. Prices are those of sale_price (0029), the function
-- place_order charges by.
--
-- No new index: products is small enough that Postgres reads it whole whatever
-- index exists, and the joins already have theirs (product_images_product_id_idx,
-- product_sizes_product_id_idx).
--
-- No data or table is changed. Safe to re-run.
-- ---------------------------------------------------------------------------

-- Every product a visitor may see in this scope, with the price it sells at.
create or replace function public.catalog_scope(p_category_slug text, p_query text)
returns table (
  id uuid,
  category_id uuid,
  category_order int,
  sku text,
  -- What it sells at now, and what that price is compared with (the higher of
  -- its own price and its compare-at price). On sale: selling < original.
  selling numeric,
  original numeric,
  list_price numeric,
  stock int,
  rating numeric,
  is_featured boolean,
  is_popular boolean,
  is_flash_sale boolean,
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    p.id, p.category_id, c.sort_order, p.sku,
    -- sale_price is only worth calling while some event is running.
    case when (
      select exists (select 1 from public.sale_events e where e.is_active and e.starts_at <= now() and e.ends_at > now())
    ) then public.sale_price(p.price, p.category_id) else p.price end,
    greatest(p.price, coalesce(p.compare_at_price, 0)),
    p.price, p.stock, p.rating, p.is_featured, p.is_popular, p.is_flash_sale, p.created_at
  from public.products p
  join public.categories c on c.id = p.category_id
  where p.is_active
    and c.is_active
    and (p_category_slug is null or c.slug = p_category_slug)
    and (
      p_query is null
      or strpos(lower(p.name_en), lower(btrim(p_query))) > 0
      or strpos(lower(p.name_am), lower(btrim(p_query))) > 0
    );
$$;

-- p_only: 'featured', 'popular', 'flash' (chosen for Flash Deals and really
-- discounted) or 'event' (made cheaper by a running sale event).
-- A page past the end gives the last page, as the site has always done.
create or replace function public.catalog_products(
  p_category_slug text default null,
  p_query text default null,
  p_min_price numeric default null,
  p_max_price numeric default null,
  p_in_stock boolean default false,
  p_min_rating numeric default null,
  p_on_sale boolean default false,
  p_only text default null,
  p_sort text default 'recommended',
  p_page int default 1,
  p_page_size int default 12
)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with matches as materialized (
    select s.*
    from public.catalog_scope(p_category_slug, p_query) s
    where (p_min_price is null or s.selling >= p_min_price)
      and (p_max_price is null or s.selling < p_max_price)
      and (not p_in_stock or s.stock > 0)
      and (p_min_rating is null or s.rating >= p_min_rating)
      and (not p_on_sale or s.selling < s.original)
      and case p_only
        when 'featured' then s.is_featured
        when 'popular' then s.is_popular
        when 'flash' then s.is_flash_sale and s.selling < s.original
        when 'event' then s.selling < s.list_price
        else true
      end
  ),
  paging as (
    select
      count(*)::int as total,
      least(greatest(p_page_size, 1), 100) as size,
      least(
        greatest(p_page, 1),
        greatest(ceil(count(*)::numeric / least(greatest(p_page_size, 1), 100))::int, 1)
      ) as page
    from matches
  ),
  ranked as (
    select m.id, row_number() over (
      order by
        case when p_sort = 'newest' then m.created_at end desc,
        case when p_sort = 'price-asc' then m.selling end asc,
        case when p_sort = 'price-desc' then m.selling end desc,
        case when p_sort = 'popular' then m.is_popular end desc,
        case when p_sort = 'popular' then m.id end asc,
        -- The shop's own order: by category, then SKU, compared as the site does.
        m.category_order, m.sku collate "en-x-icu"
    ) as position
    from matches m
  )
  select jsonb_build_object(
    'total', paging.total,
    'page', paging.page,
    'products', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id, 'category_id', p.category_id, 'slug', p.slug, 'sku', p.sku,
          'name_en', p.name_en, 'name_am', p.name_am,
          'price', p.price, 'compare_at_price', p.compare_at_price,
          'stock', p.stock, 'rating', p.rating,
          'is_active', p.is_active, 'is_featured', p.is_featured,
          'is_popular', p.is_popular, 'is_flash_sale', p.is_flash_sale,
          'created_at', p.created_at,
          -- A card shows the first photo only.
          'product_images', coalesce((
            select jsonb_agg(jsonb_build_object('image_url', i.image_url, 'sort_order', i.sort_order))
            from (
              select image_url, sort_order from public.product_images
              where product_id = p.id order by sort_order limit 1
            ) i
          ), '[]'::jsonb),
          'product_sizes', coalesce((
            select jsonb_agg(jsonb_build_object('label', z.label, 'stock', z.stock, 'sort_order', z.sort_order) order by z.sort_order)
            from public.product_sizes z where z.product_id = p.id
          ), '[]'::jsonb)
        ) order by r.position
      )
      from ranked r
      join public.products p on p.id = r.id
      where r.position > (paging.page - 1) * paging.size and r.position <= paging.page * paging.size
    ), '[]'::jsonb)
  )
  from paging;
$$;

-- p_price_min / p_price_max: the price ranges to count, side by side (a null
-- maximum means "and above"). p_ratings: the "N stars and up" steps. The site
-- sends its own, so they are written down once (catalog.ts).
create or replace function public.catalog_facets(
  p_category_slug text default null,
  p_query text default null,
  p_price_min numeric[] default '{}',
  p_price_max numeric[] default '{}',
  p_ratings numeric[] default '{}'
)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with scope as materialized (
    select * from public.catalog_scope(p_category_slug, p_query)
  )
  select jsonb_build_object(
    'categories', coalesce((
      select jsonb_object_agg(n.category_id, n.total)
      from (select category_id, count(*)::int as total from scope group by category_id) n
    ), '{}'::jsonb),
    'price_buckets', coalesce((
      select jsonb_agg(
        (select count(*)::int from scope s where s.selling >= b.low and (b.high is null or s.selling < b.high))
        order by b.n
      )
      from unnest(p_price_min, p_price_max) with ordinality as b(low, high, n)
    ), '[]'::jsonb),
    'ratings', coalesce((
      select jsonb_agg((select count(*)::int from scope s where s.rating >= r.step) order by r.n)
      from unnest(p_ratings) with ordinality as r(step, n)
    ), '[]'::jsonb),
    'in_stock', (select count(*)::int from scope where stock > 0),
    'on_sale', (select count(*)::int from scope where selling < original),
    -- The two prices of the biggest discount; the site rounds the percentage
    -- itself, exactly as the badge on the product's card does.
    'best_deal', (
      select jsonb_build_object('price', selling, 'original', original)
      from scope where selling < original
      order by selling / original limit 1
    )
  );
$$;

revoke execute on function public.catalog_scope(text, text) from public;
revoke execute on function public.catalog_products(text, text, numeric, numeric, boolean, numeric, boolean, text, text, int, int) from public;
revoke execute on function public.catalog_facets(text, text, numeric[], numeric[], numeric[]) from public;
grant execute on function public.catalog_scope(text, text) to anon, authenticated;
grant execute on function public.catalog_products(text, text, numeric, numeric, boolean, numeric, boolean, text, text, int, int) to anon, authenticated;
grant execute on function public.catalog_facets(text, text, numeric[], numeric[], numeric[]) to anon, authenticated;
