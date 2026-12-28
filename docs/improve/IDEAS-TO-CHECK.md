# Ideas to check

Ideas from playtests that need a decision or server work before anyone builds them.

## Let a team member pick their own tablet PIN (Dec 28, anchor 19, a06)
- Ask: the owner sets each PIN, so the owner knows it and could clock in as that person. Offer "Let Sam pick it on the
  tablet next time": Sam's first tap on his name asks him to choose a PIN, started by an owner's or manager's PIN.
- Not built: `set_pin` (supabase/pins.sql) is manager-only (`role_rank(my_role()) < 3` raises). The store tablet is
  signed in as a Front desk login, so it can't save a PIN. It needs a server change, for example a one-time
  "pick your PIN" ticket made by a manager (`pin_invite(site, person)`, expires in a day) and a `claim_pin(site, person,
  pin)` the tablet may call once while the ticket is open. Needs the security thread's review first.
