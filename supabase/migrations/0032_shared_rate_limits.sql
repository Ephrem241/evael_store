-- ---------------------------------------------------------------------------
-- 0032: one shared count of how often each visitor asks the shopping
-- assistant, instead of one count per server process.
--
-- The site runs as several copies at once (Vercel starts more under load) and
-- any copy may answer any request. A count kept in a copy's own memory is
-- per-copy: with five copies running, a visitor got five times the allowance,
-- and the counts vanished on every restart. The fix is the usual one for
-- stateless servers: keep the state in a place every copy can reach. This
-- shop already has one, Postgres, so no new service is added
-- (docs/architecture.md, "Stateless servers").
--
-- Fixed windows per key: (key, window length) -> how many hits since the
-- window started. The key is a SHA-256 hash of the visitor's IP address made
-- on the server (src/lib/services/assistant-rate-limit.ts), so no address is
-- stored. Nobody can read the table (RLS on, no policies); the server only
-- calls assistant_rate_hit(), which needs no secret because the worst a
-- direct caller can do is count against a key, and old rows are removed.
--
-- Safe to re-run.
-- ---------------------------------------------------------------------------

create table if not exists public.rate_limit_hits (
  key text not null check (key ~ '^[0-9a-f]{64}$'),
  window_seconds int not null check (window_seconds between 1 and 86400),
  window_start timestamptz not null,
  hits int not null check (hits >= 0),
  primary key (key, window_seconds)
);
create index if not exists rate_limit_hits_window_start_idx on public.rate_limit_hits (window_start);

alter table public.rate_limit_hits enable row level security;
revoke all on public.rate_limit_hits from anon, authenticated;

-- Records one hit for p_key in every window and returns how many seconds the
-- caller must wait: 0 = allowed. p_window_seconds[i] allows p_max_hits[i] hits.
-- A refused hit still counts, so hammering keeps a visitor refused.
create or replace function public.assistant_rate_hit(p_key text, p_window_seconds int[], p_max_hits int[])
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  i int;
  w int;
  current_hits int;
  started timestamptz;
  wait_seconds int := 0;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid rate limit key.';
  end if;
  if coalesce(array_length(p_window_seconds, 1), 0) not between 1 and 4
     or array_length(p_window_seconds, 1) is distinct from array_length(p_max_hits, 1) then
    raise exception 'Invalid rate limit windows.';
  end if;

  for i in 1 .. array_length(p_window_seconds, 1) loop
    w := p_window_seconds[i];
    if w is null or w not between 1 and 86400 or p_max_hits[i] is null or p_max_hits[i] < 1 then
      raise exception 'Invalid rate limit windows.';
    end if;

    insert into public.rate_limit_hits as t (key, window_seconds, window_start, hits)
    values (p_key, w, now(), 1)
    on conflict (key, window_seconds) do update
      set hits = case when t.window_start <= now() - make_interval(secs => w) then 1 else t.hits + 1 end,
          window_start = case when t.window_start <= now() - make_interval(secs => w) then now() else t.window_start end
    returning t.hits, t.window_start into current_hits, started;

    if current_hits > p_max_hits[i] then
      wait_seconds := greatest(
        wait_seconds,
        greatest(1, ceil(extract(epoch from (started + make_interval(secs => w) - now())))::int)
      );
    end if;
  end loop;

  -- Now and then, forget windows that ended long ago, so the table stays the
  -- size of the last day's visitors.
  if random() < 0.01 then
    delete from public.rate_limit_hits where window_start < now() - interval '1 day';
  end if;

  return wait_seconds;
end;
$$;

revoke execute on function public.assistant_rate_hit(text, int[], int[]) from public;
grant execute on function public.assistant_rate_hit(text, int[], int[]) to anon, authenticated;
