# List order

Without an `ORDER BY`, PostgreSQL may move an updated row, so every list needs an order that ends on a unique key.

## Who sorts what

| Order | Owner |
|---|---|
| Dates, rankings, paged lists, CSV reports | Server |
| Names on screen | Frontend: only it knows the display language, and seeded names are translated there |

## Server

- A list the frontend sorts by name comes back in id order.
- A dated list breaks a day's tie on creation time, then id (`application/shared/ListOrder.java`); a paged one appends the tie-break in the controller (`infrastructure/web/DatedPageables.java`).
- A ranking's comparator ends on an id.
- A name order the server does own uses `ListOrder.byName()`, never `String`'s own order, which puts "Água" after "Zoo".

## Frontend

- `src/utils/sortByName.ts` is the one name comparator.
- A list with its own names is sorted in its query hook (`src/api/core/useNameOrder.ts`), so pages and dropdowns agree; a page that regroups it (`sortCategories`, `sortInstitutions`) must not re-sort by the stored name.
- A response that carries only ids (budgets, holdings, pending occurrences) is sorted where the names are joined.

## Testing an order

Insert rows against the expected order and, for a dated list, stamp `created_at` in neither insertion nor reverse order: after an update, an index scan still returns a row from its old position, so a test that only updates one can pass without any `ORDER BY` (`ListOrderTest`).
