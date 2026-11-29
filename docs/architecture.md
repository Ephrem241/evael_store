# Architecture: what scales Evael Store, and what doesn't need to yet

This goes through the standard scaling layers in the order a growing app
meets them. For each one it says where Evael Store stands, what that layer
costs, and the sign that it's time to change. The rule: **add a layer only
when something actually breaks, and know what it costs before you do.**

```
 Browser ──► Vercel edge / load balancer ──► N identical Next.js instances (stateless)
                                                 │        │
                         shared catalog cache ◄──┘        ├──► Supabase Postgres (via PostgREST, pooled)
                         (Next data cache, 60 s max)      │       ├─ RLS, place_order (prices, stock)
                                                          │       ├─ rate_limit_hits (0032)
                                                          │       └─ email_outbox / telegram_outbox (queues)
                                                          └──► /api/email/dispatch (worker) ──► Resend, Telegram
```

## 1. More servers behind a load balancer: provided by Vercel

Vercel runs as many copies of the app as traffic needs and spreads requests
across them. There is nothing to configure. **Cost:** every copy must be
interchangeable, which is the next layer.

## 2. Stateless servers: done (fixed in this change)

No server copy may keep anything about a visitor in its own memory, because
the next request can land on a different copy.

- **Sessions** are already stateless: Supabase Auth keeps the session in a
  signed cookie (JWT), and `src/proxy.ts` checks it on every request.
- **Cart, favorites**: in the database for signed-in shoppers, and in the
  browser (Zustand) for guests. Never in server memory.
- **The assistant's rate limit** *was* in server memory
  (`createRateLimiter` in a module variable), so each copy counted on its own
  and a visitor got the allowance once per running copy. It now counts in
  Postgres (`rate_limit_hits`, `assistant_rate_hit()`, migration 0032), the
  shared store this shop already runs. The video reaches for Redis here.
  Adding Redis just for this would be a new service to run and pay for, with
  no benefit at this traffic.
  - **Cost:** one small database call per assistant question, next to a
    Gemini call that takes seconds. If the database can't be reached, each
    copy falls back to counting in its own memory
    (`src/lib/services/assistant-rate-limit.ts`), so the chat keeps a limit
    and stays up.

## 3. Database connections and capacity: covered

- **Connection pooling:** the app never opens Postgres connections itself.
  Every query goes through Supabase's HTTP API (PostgREST), which keeps its
  own pool. Serverless spikes therefore can't exhaust `max_connections`. Keep
  it that way: if a direct `pg` or Prisma connection is ever added, use
  Supabase's pooler URL (Supavisor, port 6543), never the direct one.
- **Indexes before anything clever:** migration 0015 and later add indexes
  for the queries the app really runs (orders by user and date, the queue
  scans, the foreign keys). A slow query is first a missing-index question.
- **Read replicas: not needed.** The catalog cache (next section) already
  takes most read traffic off the database. **When to add one:** Supabase's
  database CPU stays high *after* caching and indexes. **Cost:** replication
  lag. Anything a shopper just wrote (their order, their cart) must keep
  reading from the primary.

## 4. Caching: added in this change

The catalog is the textbook case: read on almost every page, changed only when
an admin edits it. Before this change every page view re-read every category
and product. Now (`src/lib/services/catalog-queries.ts`, `nav-queries.ts`):

| Data | Cached? | May be stale for | Why |
| --- | --- | --- | --- |
| Categories, products, images, sizes, sale events | Yes, shared by all visitors and copies | ≤ 60 s, and **0 s after an admin saves** | Same for everyone; an admin edit clears it (`storefront-cache.ts`, `updateTag`) |
| Stock shown on product pages | Yes (it's on the product row) | ≤ 60 s after *other customers'* orders | `place_order` checks real stock at checkout, so stale "in stock" can never oversell |
| Sale prices | Rows cached, **applied per request with the current time** | 0 s | A sale starts and ends on the minute set, whatever the cache holds |
| Order totals, delivery fees, payment status | **Never** | none | `place_order` decides them in the database. Money is never cached |
| Cart, orders, account, admin pages | **Never** | none | Per person; read with the visitor's session |

The cached reads use a session-less client (`src/lib/supabase/public.ts`), so
they can only ever contain what an anonymous visitor may see. That is what
makes it safe to share them between visitors.

**The trade-off, stated plainly:** the shop is now faster and *slightly* out of
date on purpose, and only for data where a minute doesn't matter. To change
the window, edit `CATALOG_MAX_AGE_SECONDS` in `src/lib/services/cache-tags.ts`.
Shorter means fresher stock and more database reads.

## 5. Queues and background workers: already in place

Order emails, status emails, contact replies and Telegram order alerts are not
sent while the shopper waits. `place_order` and the triggers write a row to
`email_outbox` / `telegram_outbox` (the queue), and `/api/email/dispatch` (the
worker) sends them. The worker runs on a ping after each action, plus a
5–10-minute cron (README, Email). This already covers what the pattern
requires:

- Checkout never fails because Resend or Telegram is down.
- Failed sends are retried, up to 5 attempts, then marked `failed`.
- Idempotency keys stop a retry from sending an email twice.

**Gap worth closing next:** a `failed` row is only visible in SQL. Add a small
"Emails that couldn't be sent" list in Admin, or an alert, so a person
actually sees them. A queued job nobody checks is a job silently not done.

## 6. Sharding: not needed, and should not be

Sharding is for data that no longer fits on one database machine. A shop's
catalog and orders will fit on one Supabase instance for a very long time, and
sharding would make every cross-customer query (admin dashboard totals,
search) touch every shard. **When to revisit:** never, until the database's
disk size, not its traffic, is the problem.

## Checklist when adding a feature

1. Does a server copy remember anything between requests? Put it in the
   database or the browser instead.
2. Is the data the same for every visitor and read far more than written?
   Cache it with `CATALOG_TAG` (or a new tag), clear the tag when admins
   write, and decide how stale it may be.
3. Does it involve money, stock or anything a person just changed? Don't
   cache it. Let the database decide.
4. Does the shopper have to wait for a third-party service? Queue it in an
   outbox table and let the dispatch worker send it.
