# Credits: how many prompts and decisions directed this app

The app's Credits screen (`app/credits.js`, Settings > About this app) and the Credits section of the public site
(`index.html`, `#credits`) show how much Christian directed the work: prompts he wrote, decisions he made, pieces
of work he started, by month and by area, plus the themes of his key guidance.

**Never edit `app/credits-data.js` or the `credits:start`/`credits:end` block in `index.html` by hand.** Both are
generated (data rule, Dec 5 2026: fixed structures, no AI-managed data).

## Refresh the numbers

1. In a Claude session inside the project, export the message log (ids and dates only, never text) to
   `/mnt/project-files/credits/raw/`:
   - `read_project_chat` (all pages): Christian's messages -> `project-chat-messages.jsonl` `{"id","date","time"}`;
     `message_routed` entries -> `project-chat-routes.jsonl` `{"message_id","thread_root_id"}`;
     `thread_started` entries -> `project-chat-thread-starts.jsonl` `{"thread_root_id","time"}`;
     decision cards he answered -> `project-chat-decisions.jsonl` `{"id","date"}`.
   - `read_thread` for every thread (all pages): `threads-N.jsonl`, one line per thread
     `{"thread_id","christian_messages":[{"id","date"}],"decisions":[{"id","date"}]}`. Skip the thread's root message
     (it is a copy of a project-chat message). A decision counts only when `chosen_by` is his user id.
2. Give any new thread an area in the private export's `thread-areas.json` (unknown threads count as "Steering in the project chat").
3. Add any new rule or idea he sets to `guidance.json` (themes only; `"site": true` also puts it on the website).
4. Run `python3 tools/credits/build.py /mnt/project-files/credits/raw` and commit the two generated files.

Website only (no change in `app/`, so no release stamp): put the project's thread total and today's date in
`site-totals.json`, then run `python3 tools/credits/build.py --site`. It is used only while it is newer than the message export.

## What counts

- **Prompt:** a message he wrote, in the project chat or inside a thread (each message id counted once).
- **Decision:** a choice card he answered.
- **Pieces of work:** threads started from his asks.
- Nothing private: no message text, customer names, money figures or personal notes.
