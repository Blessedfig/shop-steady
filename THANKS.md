# Thanks

> _"If I have seen further, it is by standing on the shoulders of giants."_ (Isaac Newton, 1675)

A small bookstore in Antigo, Wisconsin can have software like this because thousands of people gave their work
away, and millions more taught each other how. This page says thank you.

## The shoulders this app stands on

| Project                                                                                                                                          | What it does here                                              | License                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- | ----------------------- |
| [PostgreSQL](https://www.postgresql.org/)                                                                                                        | Every record, every lock, every rule about who sees what       | PostgreSQL              |
| [Supabase](https://supabase.com/) and [supabase-js](https://github.com/supabase/supabase-js)                                                     | Sign-in, the database online, the server functions             | MIT / Apache-2.0        |
| [Deno](https://deno.com/)                                                                                                                        | Runs the server functions                                      | MIT                     |
| [pg_cron](https://github.com/citusdata/pg_cron) and [pg_net](https://github.com/supabase/pg_net)                                                 | The timers that keep Shopify, email and the phone line in step | PostgreSQL / Apache-2.0 |
| [PDF.js](https://mozilla.github.io/pdf.js/) by Mozilla                                                                                           | Reads invoices and papers in the browser                       | Apache-2.0              |
| [Mammoth](https://github.com/mwilliamson/mammoth.js) by Michael Williamson                                                                       | Reads Word documents                                           | BSD-2-Clause            |
| [ZXing](https://github.com/zxing/zxing), [zxing-wasm and barcode-detector](https://github.com/Sec-ant/barcode-detector) by Ze-Zheng Wu           | Reads barcodes with the camera                                 | Apache-2.0 / MIT        |
| [QR Code Generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase                                                         | Draws the code a customer pays with                            | MIT                     |
| [Capacitor](https://capacitorjs.com/)                                                                                                            | The Android and iPhone test wrappers                           | MIT                     |
| [Playwright](https://playwright.dev/) and [axe-core](https://github.com/dequelabs/axe-core)                                                      | Test every screen, on every level, for people of every ability | Apache-2.0 / MPL-2.0    |
| [ESLint](https://eslint.org/), [Prettier](https://prettier.io/), [typescript-eslint](https://typescript-eslint.io/)                              | Keep the code honest and tidy                                  | MIT                     |
| [Work Sans](https://fonts.google.com/specimen/Work+Sans) by Wei Huang, [Shrikhand](https://fonts.google.com/specimen/Shrikhand) by Jonny Pinhorn | The letters on every screen                                    | OFL-1.1                 |

Full license texts for the copies kept in this repository are next to them in `app/vendor/`.

## The people who came before

To everyone who wrote code so the rest of us could write less of it. In particular:

- **Ada Lovelace**, who in 1843 saw that a machine could do more than arithmetic.
- **Grace Hopper**, whose team taped the most famous bug of all (a real moth) into a logbook in 1947, and who
  insisted computers should speak our language, not the other way around.
- **Margaret Hamilton**, who helped give _software engineering_ its name, and whose team's code landed on the Moon.
- **Ken Thompson, Dennis Ritchie and Brian Kernighan**, for Unix, C, and `hello, world`.
- **Edgar F. Codd**, for the relational model every table here follows, and **Michael Stonebraker**,
  whose Postgres project became PostgreSQL.
- **Tim Berners-Lee**, who gave the web away.
- **Brendan Eich**, who wrote the first JavaScript in ten days, and everyone who has improved it since.
- **Richard Stallman, Linus Torvalds** and the open-source movement, for showing that sharing builds better
  things than hoarding.
- **Ward Cunningham**, for the wiki, and every stranger who ever answered a question on a forum at 2 a.m.

And to the countless developers whose names never made it into a history book: the ones who fixed the bug,
wrote the docs, reviewed the pull request, and went home. This app runs on your work.

## The people who made this one

- **Christian**, owner of The Blessed Fig Tree in Antigo, Wisconsin, who wanted software that teaches as it
  helps, so that people who can't afford experts can still run a shop well. His decisions and guidance are
  counted on the app's own Credits screen (`app/credits.js`).
- Built with **Claude** (Anthropic), working as many hands on one codebase.
- Reuses the good parts of **Steady Shift** ([github.com/Blessedfig/steady-shift](https://github.com/Blessedfig/steady-shift)).

_Prost!_ 🍺
