# Kinds of business

Christian, Dec 9 2026: the kind of business is "a choice at the beginning, and a potential business they want to do".
One core app; each kind changes words, starter lists, tools and the "What it takes" page. Regional flavors
(region-data.js) sit on top of a kind, not instead of it.

## Where it lives

- `app/biztypes-data.js`: the list (data only). Fills `D.BUSINESS_TYPES`. Old ids `bookstore`, `retail`, `cafe`,
  `services` still work. A kind's tools list is its base kind's array, so modules that add themselves to every kind reach it.
- `app/biztypes.js`: `#/whatittakes` (pick a kind) and `#/whatittakes/<id>` (one kind), plus the "Planning: ..." card
  at the top of Today.
- `app/start.js`: Quick start step 1 asks "What do you run?" grouped by family, with "Not open yet? See what it takes".
- `app/shell.js`: `hide` starts tools off, `hideViews` hides single book screens (Title search, Catalog imports),
  `titles` renames screens, `A.word(k)` gives the kind's words.
- Read by: `shifts.js` (today's checklist), `knowhow.js` (Teach your store starter jobs via `D.TYPE_JOBS`),
  `govpath.js` (picks the matching paperwork path), `storeway.js` (message example).
- `tests/biztypes-test.js` (CI): every kind complete, every number on a full kind has a source and a strength.

## Depth

| Depth | Kinds |
|---|---|
| Full (day, opening, money with sources, vendors, hiring, pitfalls, checklists, starter jobs) | Bookstore, Coffee shop or café, Home or office cleaning, Game and hobby shop |
| Starter (words, role names, tools on/off, one-line plan, pitfalls, vendor kinds; page says "Starter version") | Gift shop, Clothing boutique, Hardware, Thrift or consignment, Florist, Pet store, Bakery, Restaurant or diner, Salon, barber, spa or other service, Fitness or yoga studio, Auto repair, Child care center, Lawn and landscaping, Contractor or handyman, Used-car lot, Short-term rentals, plus "Another kind of shop / service" |

Numbers rule: a starter kind shows no numbers until each one has a source. Strength labels: Official rule, Solid,
Rough guide, Owner's own.

## To add or deepen a kind

1. Copy a full kind in `biztypes-data.js`; set `depth:'full'` only when every `plan` field is filled and checked.
2. Add its `checklists`, `jobs` (Teach your store) and `titles`.
3. Run `node tests/biztypes-test.js`.

## Next slices (from the Dec 9 bot playtest)

- Cleaning: a job card (customer, address, time, crew, house checklist, done photos). The schedule doesn't know houses yet.
- Café: temperature log screen and catering/custom orders with a date and deposit.
- Game shop: event nights with time, repeat and sign-ups; CSV import on empty Inventory/Customers.
- Remaining "book" words on shared screens (counter lessons, Ask June answers, sample data) by kind.
- Deepen starter kinds two or three at a time, each with sourced numbers and its own checklist.
