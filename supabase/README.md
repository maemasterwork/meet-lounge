# Meet Lounge database

`migrations/` run in filename order and are safe to run on a fresh project. `seed.sql` is re-runnable.
`tests/` run the real migrations on an in-process Postgres (PGlite) with Supabase's `auth` schema stubbed: `npm run test:db`.

## Who can do what (row level security is on for every table)

| Table | Guest / customer | Staff | Owner |
|---|---|---|---|
| `menu_items` | read (not archived) | read all | read, insert, update, delete |
| `offers` | read active, in date range | read active | read all, insert, update, delete |
| `settings` | read | read | read, update |
| `profiles` | read own; update own name/phone/locale (never `role`) | read all | read all; change roles only through `set_role()` |
| `orders` | read own; **no insert/update**; cancel own `new` order via `cancel_order()` | read all; move status forward via `advance_order()` | same as staff |
| `order_items` | read own | read all | read all |
| `coin_ledger` | read own; **no write** | read own | read all; adjust only through `adjust_coins()` |
| `push_subscriptions` | read and delete own; add only through `register_push()` | same | same |
| Storage `menu-images` | public read | read | upload, replace, delete |

Orders come into existence only through `create_order()` or the staff-only `create_staff_order()` RPC. Both run in Postgres,
ignore any price from the browser, and recompute prices from `menu_items`, `settings` and active `offers`. Staff-created
in-person orders are marked paid, do not use customer rewards, and do not earn customer coins. Customer orders spend rewards
in the same transaction; one coin is added by a trigger when a customer order reaches `done`, with a unique index ensuring
that awards and refunds happen only once.
