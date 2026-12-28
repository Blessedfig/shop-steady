# Desk station: legal check

This covers the Send to desk button in Shopify POS and the Desk screen (`#/desk`, app/desk.js).
Christian asked on Dec 20, 2026 for the desk station to be checked "to the legal point of the law", using the same
legal checking that is built into the app.
This is a research check, not legal advice. Have a Wisconsin lawyer look at it before the app is sold to other
stores.

## What the feature does with people's information

- **The counter's question.** It holds the kind of question, the words typed or dictated, the Shopify POS staff id (a number, not a name), the iPad's name, and the time.
- **Contact details.** Phone numbers and email addresses are removed on the server before anything is saved. In `wantbook.js`, `deskScrub` turns them into `[phone]` and `[email]`. The counter screen asks for first names only.
- **The answer.** The answer text, who answered, and when.
- **Recordings.** Nothing is recorded. Talking goes through the iPad keyboard's own dictation, and the app only ever gets the finished text.
- **How long it's kept.** 90 days (`DESK_KEEP_DAYS`). Older entries are removed every time the list is saved, and the list is capped at 400.
- **Who sees it.** On the iPad, only the person at the counter sees their own asks and answers; `desk-check` returns only the ids that iPad sent. The Desk screen is for managers and the owner.
  - The data itself is in the shared area `posdesk`. Like the customer orders list (`wants`), a staff login can read that area. If that changes, add `posdesk` to the private-areas list in SQL.

## Rules checked

| Rule | What it says | How the desk station meets it |
|---|---|---|
| Wisconsin recording law, Wis. Stat. 968.31(2)(c) | One-party consent for recording conversations | Nothing is recorded or stored as audio. Dictation is done by the iPad. |
| Employee monitoring in Wisconsin | No notice law for employers. Connecticut, Delaware, New York and Maine have one. A written policy still matters, because courts look at whether staff could expect privacy. | The counter screen says the store keeps questions and answers for 90 days. Put one line in the handbook too: "Messages sent through Send to desk are store records." |
| Wis. Stat. 995.55 (personal internet accounts) | An employer can't ask for staff passwords to their personal accounts | Never asked for. Staff use their own Shopify POS login. |
| FLSA (federal) and Wisconsin DWD 272/274, paid time | Hourly staff must be paid for answering work messages off the clock. Short "de minimis" time is a narrow exception. | The Desk screen tells anyone who isn't the owner and isn't clocked in that answering counts as paid work time, and to add the minutes. Policy for the handbook: hourly staff answer the desk only on shift, unless the owner asks and pays for it. |
| Shopify API Terms 2.3(10) | Don't substantially copy a Shopify product | Shopify POS has no staff-to-desk messaging. Payments, refunds and staff permissions stay in Shopify. |
| Shopify protected customer data (Level 1 and Level 2) | Use the least customer data possible, set retention periods, encrypt, and limit staff access | Doesn't read Shopify customer data at all. Typed contact details are removed, entries are kept 90 days, and Supabase encrypts data at rest and in transit. If this is sold on the App Store, say so in the listing's data section. |
| TCPA (federal), texts to customers | Marketing texts need written consent. One-to-one transactional texts from a person are allowed. | The Desk's "Text" button opens the store phone's own messages app with the number filled in. A person sends each text, and it's about an order. No automatic or marketing texts. |
| Wisconsin data breach law, Wis. Stat. 134.98 | Notice is required if certain personal information leaks: a name together with an SSN, a driver's license number or a financial account number | None of those are stored, and card numbers never leave Shopify. |
| Refunds, App Store 1.1.15 | Refunds go back through the original payment processor | The desk only answers "store credit OK" or "refund OK". The refund itself is done in Shopify POS. |

## For the owner, once

1. Add the handbook line above, about desk messages being store records.
2. Add the paid-time policy above.
3. If a manager is paid by the hour, they answer from the Desk only while clocked in.

Sources:
- [Shopify: protected customer data](https://shopify.dev/docs/apps/launch/protected-customer-data)
- [Wisconsin employee monitoring laws](https://www.recordinglaw.com/us-laws/employee-monitoring-laws/wisconsin-employee-monitoring-laws/)
- [Wis. Stat. 995.55](https://law.justia.com/codes/wisconsin/chapter-995/section-995-55/)
- [SHRM: FLSA claims for after-hours technology use](https://www.shrm.org/topics-tools/news/hr-magazine/how-to-avoid-flsa-claims-hours-technology-use)
