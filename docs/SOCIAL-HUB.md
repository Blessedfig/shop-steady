# Social hub (#/socialhub)

Every social account in one spot, for whoever runs the store's social media. Owner controls who that is.

## Works with no setup
- This week: posts out vs the weekly goal, posts waiting for an OK, posts ready to go out.
- An Open button for each account (Facebook, Instagram, Pinterest, Google Business Profile, TikTok, YouTube, Twitch) once the
  owner pastes its address or @name under Owner controls, plus a Messages button that opens Meta's inbox.
- Ready to go out: share or copy posts the owner already OK'd.
- Ideas to post from the calendar and the social quests.
- Video and going live: upload/live pages for TikTok, Facebook, Instagram, YouTube and Twitch (store camera or OBS
  streams with each network's own key; keys never go in the app).

## Live numbers and answering comments (one-time setup)
1. Connect the accounts once: Social posts > Accounts > Advanced (same tokens as one-tap posting).
   The Facebook Page token also needs `pages_read_engagement` and `pages_manage_engagement` (to reply);
   Instagram needs `instagram_basic` and `instagram_manage_comments`. Pinterest is read-only (no comment API).
2. Supabase > SQL Editor: run `supabase/social-hub.sql` once (after `social.sql`).
3. Deploy the function: `supabase functions deploy social-feed`.

Direct messages stay in Meta's own inbox: Meta only lets apps it has reviewed for Messenger read them.
Meta retired the old "reach" numbers in Graph API v25; the hub shows `post_total_media_view_unique` as "viewers".

## Who sees it
- Owner: everything, including Owner controls.
- Store managers: see and answer (owner can change to see only, or none).
- Named people (any level): a "Social media" button on their Front desk home; per person "may answer comments" and
  "posts skip the OK". On the store tablet, the person is whoever tapped their PIN; add the tablet's own login to the
  team too so live numbers load there.

## Website (#/website)
Status (is it up, how fast, last change from GitHub), the home page sections in order with show/hide, and one line at
the top (holiday hours, an event) that takes itself down after its date. Works for any site builder: Shopify,
Squarespace, Wix and WordPress get their editor button and a notice to copy.
- Sites that read a `site.json` (The Blessed Fig Tree: blessedfig-shop PR 220, `site-layout.js`) can be changed here.
- No setup: Copy the settings + Open the file on GitHub, paste, Commit changes.
- One-tap Publish: run `supabase/social-hub.sql`, deploy `supabase functions deploy site-publish`, then Website ›
  Setup: paste a fine-grained GitHub token limited to that one repository with Contents: Read and write.
- Who: the owner, and people on the social team with "May change the website". Managers see the status.
