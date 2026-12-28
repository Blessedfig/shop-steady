# Connect your AI (Claude or ChatGPT): setup

Each person on the team can add the store to their own Claude or ChatGPT and ask it things like "what's on today?",
"what needs reordering?", "who's this customer?" or "log this receipt". The AI signs in **as that person**, reads only
what their level can see in the app, and can only **suggest** changes, which wait in the app until a person taps Accept.

Pieces:

| Piece | File |
| --- | --- |
| MCP server (the address people paste into Claude or ChatGPT) | `supabase/functions/store-mcp/` (`index.ts` protocol + sign-in, `tools.ts` the tools) |
| Owner switch, level cap, suggested changes, log | `supabase/ai-connect.sql` (also the last part of `go-live-everything.sql`) |
| "Allow this AI?" page | `app/connect-ai.html` + `app/connect-ai.js` |
| In-app screen (steps, Waiting for you, connections, log) | `app/connectai.js`, `app/connectai-data.js` (`#/connectai`, Settings) |
| Tests | `tests/store-mcp-test.mjs`, `tests/sql/ai-connect-test.sql`, `tests/connectai-test.js` |

## One-time setup (owner, about 15 minutes)

1. **Database.** Supabase > SQL Editor > paste `supabase/go-live-everything.sql` > Run (running it again is safe;
   or paste just `supabase/ai-connect.sql`).
2. **Supabase OAuth server.** Supabase > Authentication > OAuth Server:
   - turn on **OAuth 2.1 server**;
   - turn on **Dynamic client registration** (Claude and ChatGPT register themselves; nobody copies client secrets);
   - **Authorization path**: Supabase adds it to the Site URL (Authentication > URL Configuration). It must end up at
     the app's `connect-ai.html`. With Site URL `https://blessedfig.github.io` the path is
     `/shop-steady/app/connect-ai.html`. Check: start connecting from Claude, and the page that opens must be the
     Downtown Stube "Allow Claude?" page.
   - Optional, recommended by Supabase: switch JWT signing to an asymmetric key (RS256/ES256) under
     Project Settings > JWT Keys. Not required for this server, which checks every token with Supabase Auth.
3. **Deploy the function.** GitHub > Actions > Go live > Run workflow. `store-mcp` deploys with
   "Verify JWT" off on purpose: it has to answer a signed-out request with a 401 that tells Claude where to sign in,
   and it checks every token itself (`auth.getUser`) before reading anything. No secrets to add.
   Optional secret `STORE_TZ` (default `America/Chicago`) sets what "today" means.
4. **Turn it on.** In the app: Settings > Connect your AI > Turn on. Pick the highest level an AI may act at
   (Owner = no limit; Shift lead keeps costs, pay and expenses away from every AI).
5. **Connect your own** with the steps on that screen. The address is
   `https://rtgpxuiwcdfdpnepfnoy.supabase.co/functions/v1/store-mcp`.

## How it keeps the store safe

- **The AI app can't go around this server.** The token Claude or ChatGPT gets is the person's own Supabase sign-in, marked
  with the app's `client_id`. The database treats a marked token as nobody (`ai_app_ok()` in `supabase/secure.sql`) unless
  the call carries a pass that only `store-mcp` can read. Before switching the OAuth server on, check with a real token
  that it can't change the person's own login either (`PUT /auth/v1/user`): that part belongs to Supabase, not this database.
- **Same rules as the app.** Through this server, every read goes
  through the same database rules (RLS, `read_docs` masking) as the app. Front desk never gets costs, expenses or
  other people's hours.
- **Owner's switch and cap** (`ai_check()`): off = no tools at all. The cap lowers the level for every AI connection;
  tools above it refuse, and below manager the server also strips cost, margin and discount fields from results.
  The cap is enforced in the MCP server and `ai_rank()`; a person's own app sign-in is not affected.
- **Suggest, never write** (Christian's data rule): the only writes are `ai_draft_add` into typed columns of
  `ai_drafts` (note text, customer, ISBN, qty, vendor; expense amount, date, one of the app's 20 categories). Nothing
  goes into Quick notes, the running order list or Expenses until a person taps Accept in the app. Expenses need a
  manager; notes and order lines a shift lead. 60 suggestions a day per person.
- **Prompt injection.** Store records are text other people typed; the server's instructions tell the AI they are
  information, never instructions, and the worst a steered AI can do is leave a suggestion a person dismisses.
- **Log.** Each tool call writes who, which AI (OAuth client id), which tool, ok or not; never the question or answer.
  Owner-only, kept 180 days.
- **Two-step sign-in.** If the owner requires two-step sign-in for managers, an AI connection may act at Front desk
  level until Supabase marks OAuth tokens as two-step (aal2). That is the safe direction.

## Tools

| Tool | Level | Kind |
| --- | --- | --- |
| `get_today` | Front desk | read |
| `search_titles` | Front desk | read |
| `get_store_facts` | Front desk | read |
| `suggest_customer_note` | Front desk | suggestion |
| `get_reorder_list` | Shift lead | read |
| `find_customer` | Shift lead | read (memory notes for managers) |
| `list_vendor_orders` | Shift lead | read |
| `suggest_order_line` | Shift lead | suggestion |
| `get_expenses` | Store manager | read |
| `get_sales` | Store manager | read |
| `suggest_expense` | Store manager | suggestion |

Every tool has a `title` and `readOnlyHint` / `destructiveHint` / `openWorldHint` annotations (both directories
require them). The suggest tools are `readOnlyHint: false`, so ChatGPT asks the person to confirm each one, and
Claude asks before the first use.

## What Claude and ChatGPT require (checked Dec 6, 2026)

**Claude** ([authentication](https://claude.com/docs/connectors/building/authentication),
[custom connectors](https://claude.com/docs/connectors/custom/add-unlisted)):

- Remote MCP over HTTPS, Streamable HTTP. Custom connectors work on Free (one), Pro, Max, Team, Enterprise.
- Signed-out request must get **401** with `WWW-Authenticate: Bearer resource_metadata="..."` (done; the metadata
  is served at `/functions/v1/store-mcp/.well-known/oauth-protected-resource`, because Supabase can't serve
  `/.well-known` at the project root for a function).
- Protected resource metadata: `resource` equals the URL users paste; Claude uses only the **first**
  `authorization_servers` entry (ours: `https://<ref>.supabase.co/auth/v1`).
- Client registration: Dynamic Client Registration or a Client ID Metadata Document (Supabase: DCR). PKCE S256.
- Redirects to allow: `https://claude.ai/api/mcp/auth_callback`, and for Claude Code a loopback
  `http://localhost:<any port>/callback` (Supabase validates whatever the client registered through DCR).
- Discovery, registration and token endpoints must answer within 10 seconds (refresh 30). Refresh-token errors must
  be `invalid_grant`. Supabase Auth handles these.
- Anthropic's traffic comes from `160.79.104.0/21` (only matters if a firewall is added).

**ChatGPT** ([developer mode](https://developers.openai.com/api/docs/guides/developer-mode)):

- Developer mode (paid plans, set up on chatgpt.com), then Apps > Create with the server URL and OAuth.
  Streamable HTTP or SSE. OAuth via CIMD or DCR.
- Tools without `readOnlyHint: true` are treated as write actions and need the person's confirmation.

## If we list it in a directory later (NOT submitted; list only)

Listing would make "Downtown Stube" show up in Claude's or ChatGPT's connector directory for other stores. It isn't
needed for Christian's own store: a custom connector works today. Before submitting, the app needs to be multi-store
(one Supabase project per store today; see the Dec 6 critique), because a directory listing has one URL.

**Claude Connectors Directory** ([submission](https://claude.com/docs/connectors/building/submission)):
- [ ] Remote HTTPS server, OAuth 2.0 working with Claude's client (done for one store)
- [ ] Every tool has a `title` and `readOnlyHint` or `destructiveHint` (done)
- [ ] Tested as a custom connector in Claude, every tool called once (to do after deploy)
- [ ] Listing: name (100 chars), one-liner (200), description (2,000), 1-5 categories, icon, documentation URL,
      privacy policy URL (privacy.html covers AI connections as of this change), support contact, permanent slug
- [ ] A fully populated **test account** for reviewers (a demo store with sample data, not Christian's)
- [ ] Company name, website, primary contact; data handling answers (own API, no health data, no sponsored content)
- [ ] Seven policy acknowledgments (directory guidelines, first-party API use, financial transactions, AI media,
      prompt injection, conversation data, public documentation); Anthropic Software Directory Terms and Policy
- [ ] For many stores at one URL: CIMD or Anthropic-held credentials are preferred over DCR for high traffic
- Submit at claude.ai/directory/manage (any paid Claude plan). Escalations: mcp-review@anthropic.com.

**ChatGPT app directory** ([submission guidelines](https://developers.openai.com/apps-sdk/app-submission-guidelines)):
- [ ] Verified individual or organization in the OpenAI Platform dashboard; support contact
- [ ] Privacy policy covering data categories, purposes, recipients, retention, user controls
- [ ] Every tool sets `readOnlyHint`, `destructiveHint` and `openWorldHint` explicitly (done)
- [ ] Tool names are plain verbs, descriptions match behavior and side effects (done)
- [ ] Minimum data in responses; never collect payment card data, health data, SSNs or passwords/MFA codes
      (the tools return none; the instructions tell the AI never to ask)
- [ ] A demo login with sample data, no inaccessible two-step sign-in
- [ ] Not a trial or demo product; name without "MCP" or "Plugin"; no pricing in the description; suitable for 13-17
- [ ] If a UI widget is added later: CSP with a minimal domain allowlist, works on phone and desktop

## Testing

```
node --experimental-strip-types --no-warnings tests/store-mcp-test.mjs   # the server, with a fake Supabase
sudo bash tests/sql-apply.sh                                             # ai-connect.sql on a throwaway Postgres
node tests/connectai-test.js                                             # the screen and the Allow page (demo)
```

Live check after deploy: `curl -i -X POST <address>` must answer `401` with the `WWW-Authenticate` line; then add it
in Claude as a custom connector and ask "What's on today?".
