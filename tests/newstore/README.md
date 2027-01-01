# A brand-new store, played by a stranger

`tests/playtest` starts with someone already signed in. This starts before that: the website, the invitation email, the
store code, the first sign-in, the free trial, paying, bringing data in, adding staff on their own phones, the first day.

Nothing online is touched and no money moves. The store is made by the real `tools/new-store.mjs` on a local database,
its server functions are the real ones, and emails and Stripe's pages are stand-ins (`world.js`). Paying is part of it only
when this copy of the app has `supabase/functions/billing`.

```bash
bash tests/newstore/run.sh ruth dev          # make the stores and start them (people.js)
node tests/newstore/ns.js ruth mail          # read Ruth's email
node tests/newstore/ns.js ruth openmail 1    # tap the link in it
node tests/newstore/ns.js ruth quit
```

Every screen a tester sees comes back as words with numbers to tap. `device phone Gwen` picks up another person's phone,
`days 1 09:30` jumps to tomorrow morning (the app, billing and database move together), `card bad` makes the
card on file fail. Notes and pictures go to `out/<id>/`.
