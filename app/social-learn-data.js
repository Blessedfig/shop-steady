// "Getting the word out": short, optional lessons on social media for any small store (Christian, Dec 6 2026: "How would
// I optimize my Facebook posts and reach ... And tutorial it ... I notice people making social and algorithm issues
// constantly"). Built from the Dec 6 research (doc: Facebook reach and selling plan; report evidence/22-social-media.md).
// Same lesson fields and pattern as shift-data.js: each lesson sits on the screen where the job happens (Make a post,
// Social posts) as the folded "Learn this" strip; Expert mode shows one line. Nothing here posts anything.
// Wording is for every kind of store, not only bookstores. Platform rules change: re-check these lessons every quarter
// (CHECKED below) and when Meta announces a ranking change.
(function(){
  const A = window.SSApp, B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-06';
  B.chapters.push(['social', 'Getting the word out', 'What Facebook and Instagram show, the mistakes that sink a post, selling without a checkout, and which platforms are worth your time.']);

  const ORIG = 'https://about.fb.com/news/2026/03/rewarding-original-creators/';
  const BAIT = 'https://pressgazette.co.uk/facebook-shares-publisher-dos-and-donts-to-avoid-content-demotion-in-user-news-feeds/';
  const CAP = 'https://www.socialmediatoday.com/news/meta-considering-charging-business-pages-to-post-links/808099/';
  const WVCR = 'https://www.relevantaudience.com/meta/facebook-pages-charged-for-link-posts-meta-one/';
  const SI = 'https://www.socialinsider.io/social-media-benchmarks/facebook';
  const BUF = 'https://buffer.com/library/social-media-statistics';
  const CHK = 'https://www.wittelsbach.ai/blog/do-facebook-shops-still-have-checkout/';
  const SELLER = 'https://about.fb.com/news/2026/07/introducing-seller-app-facebook-marketplace/';
  const IG = 'https://keywordseverywhere.com/news/instagram-algorithm-updates/';
  const WS = 'https://whitespark.ca/local-search-ranking-factors/';
  const SSKY = 'https://www.sterlingsky.ca/do-google-posts-impact-ranking/';
  const ND = 'https://blog.nextdoor.com/self-promotion-update';
  const BT = 'https://www.marketplace.org/story/2026/08/31/how-booktok-provides-a-boost-to-indie-booksellers';

  const L = {
  postright: {ch:'social', ic:'📷', t:'A post people stop for: your own photo, one next step', min:2, who:'staff',
    now:'Facebook and Instagram show more of the posts people stop for, and Meta says it now favors photos and videos you made yourself. A real photo from the store with one clear next step beats a polished ad.',
    tip:'Your own photo, two lines on why someone would love it, and one next step: "message us to hold one" or "on the front table now". No web link.',
    short:['The feed shows each person the posts it guesses they will look at, react to and send to a friend. Posts you shot yourself in the store are what it is built to favor; reposted videos and stock pictures are pushed down.',
      'A link in the post body is the format Facebook shows least, and many business Pages now get only about two free link posts a month. So the post itself does the selling: the photo shows the thing, the words give the price or the reason, and the last line says what to do.'],
    steps:['Take your own photo, or a 10 to 20 second clip, of the real thing in the store.',
      'Write two or three lines in your own words: what it is and why someone would love it. Add the price if it helps.',
      'End with one next step: "message us to hold one", "on the front table now", or the store phone number.',
      'Leave the web link out. If one is really needed, the owner adds it as the first comment.',
      'Skip "like and share" and "tag a friend". Ask a real question instead ("Which one should we stock next?").',
      'Send it for OK.'],
    numbers:[['Average engagement, link posts vs photo posts (Facebook business Pages, 2025)','0.05% vs 0.15%'],
      ['U.S. Facebook post views with no outside link (Q1 2026)','98.7%'],
      ['Free link posts a month for Pages in Meta\'s test','about 2']],
    roles:{staff:'Your photo, your words, one next step.', manager:'OK posts that show the real store; send back ones with links or "share to win".', owner:'Ask for 3 to 5 real posts a week, not perfect ones.'},
    deep:[{t:'Why your own photo', p:['In March 2026 Meta said Facebook favors content filmed or made by the Page itself, and pushes down reposts and lightly edited copies (a new border, a caption, a speed change). Pages that mostly repost can stop being recommended at all.']},
      {t:'Why no link', p:['Meta\'s own figures: in early 2026 only about 1.3% of U.S. post views had an outside link, down from 9.8% in 2022. And since December 2025 Meta has been testing a cap of about two link posts a month for business Pages that don\'t pay for Meta Verified or Meta One. Links in comments aren\'t counted.']},
      {t:'Which kind of post', p:['In 25 million business-Page posts, albums (several photos) got the most views, and link posts the fewest. Photos and short clips are the safe default; test the rest on your own Page.']}],
    ev:[['Meta favors original content (made by the Page itself) in Feed and Reels and pushes down reposts and lightly edited copies; repeat reposters can lose recommendations.', 'Meta Newsroom, March 2026', ORIG, 'official'],
      ['Across about 25 million posts from 139,000 business Pages, link posts averaged 0.05% engagement against 0.15% for photos and 0.18% for albums and Reels; albums got the most views.', 'Socialinsider 2026 Facebook benchmarks', SI, 'some'],
      ['About 98.7% of U.S. Facebook post views in Q1 2026 had no outside link (9.8% had one in 2022).', 'Meta Widely Viewed Content data, via Relevant Audience', WVCR, 'official']],
    links:[['Make a post','#/post']], sources:[ORIG, SI, WVCR],
    unsure:['Meta doesn\'t publish how much each signal weighs. The format numbers come from bigger business Pages (under 1,000 followers were left out) and show links, not causes.']},

  socialmistakes: {ch:'social', ic:'🚫', t:'Social mistakes owners make, and the fix', min:4, who:'manager',
    now:'Most small stores that "get no reach" are making the same few mistakes: a link in every post, "share to win", reposted videos, and slow replies. Each one has a simple fix.',
    tip:'Check each post for three things before it goes out: no link in the body, no "like, share or tag", and a photo you took yourself.',
    short:['Meta publishes what Facebook pushes down: engagement bait ("like if", "share to win", "tag a friend", vote by reacting), clickbait headlines, copied content, and links to poor websites. A post with any of these reaches fewer people, and a Page that keeps doing it can stop being recommended.',
      'The other mistakes cost sales more than reach: answering messages a day late, posting only "sale!" ads, and chasing "best time to post" charts made from millions of other accounts.'],
    steps:['Link in every post? Show the item in the photo and say "message us to hold one". Put a link in the first comment only when it really helps.',
      '"Like and share to win" or "tag a friend"? Ask a real question, or run the giveaway in the store.',
      'Reposting memes, trailers or other Pages\' videos? Shoot your own. If you use a clip, add your own voice or face on camera.',
      'A flyer with all the words in the picture? Use a real photo of the thing and put the words in the caption.',
      'Hashtag walls? Use 0 to 3 local or topic tags. Instagram allows 5 at most.',
      'Slow replies? Turn on message alerts and answer within the hour while open.',
      'Chasing "best time to post"? Look at your own Page\'s Insights for when your followers are online.',
      'Buying followers or trading likes in groups? Stop. Fake followers never buy, and Meta pushes down fake sharing.'],
    numbers:[['Free link posts a month for Pages in Meta\'s test','about 2'],['Hashtags allowed on an Instagram post (since Dec 2025)','5'],['Link post engagement compared with photo posts','about one third']],
    roles:{manager:'Send back posts that break these, with the fix in your note.', owner:'Pick the one mistake you make most and fix that first.'},
    deep:[{t:'What Meta pushes down', list:['Engagement bait: asking for likes, shares, comments, tags or votes ("comment YES if...")',
        'Clickbait: "You won\'t believe...", all capitals, piles of exclamation marks',
        'Copied or lightly edited content from other Pages',
        'Links to slow, ad-stuffed or hard-to-read web pages']},
      {t:'Myths to ignore', list:['"Hashtags boost Facebook reach": Meta has never said so.',
        '"There is one best time to post": the charts average millions of accounts. Your own Insights know your town.',
        '"Posting more always grows reach": the average business Page posted less in 2025 than in 2024; quality and originality count more.',
        '"Sends count 3 to 5 times more than likes on Instagram": Instagram\'s head said sends matter "slightly more" for people who don\'t follow you; there is no published multiplier.']},
      {t:'Why replies matter most', p:['A message asking "do you have this?" is a customer at the counter. Answer while they still want it; a reply the next day usually finds they bought it somewhere else.']}],
    ev:[['Meta reduces distribution of engagement bait (asking for votes, shares, comments, tags or likes), clickbait headlines, copied content and links to poor web pages.', 'Meta content distribution guidelines, summarized by Press Gazette', BAIT, 'official'],
      ['Meta confirmed a test limiting some business Pages and professional profiles to 2 organic link posts a month unless they pay for Meta Verified.', 'Social Media Today, Dec 2025', CAP, 'official'],
      ['Instagram\'s head named watch time, likes and sends as the top signals; hashtags were capped at 5 in Dec 2025; several popular "algorithm update" claims have no source.', 'Keywords Everywhere summary of Instagram statements', IG, 'official'],
      ['Meta favors original content and pushes down reposts and lightly edited copies.', 'Meta Newsroom, March 2026', ORIG, 'official']],
    links:[['Social posts','#/social'],['Make a post','#/post']], sources:[BAIT, CAP, IG, ORIG],
    unsure:['Meta publishes what it pushes down, not by how much. The link cap is still a test and its numbers have changed; check your Page\'s notifications.']},

  sellsocial: {ch:'social', ic:'🛍️', t:'Selling on Facebook and Instagram without a checkout', min:3, who:'manager',
    now:'Facebook and Instagram stopped checkout inside their shops in September 2025: every online sale now ends on your own website. A store without a public online shop sells through holds, events and Marketplace, and finishes the sale at the counter.',
    tip:'End product posts with "comment or message HOLD, pick up by Saturday", then answer within the hour and put it on the hold shelf.',
    short:['A hold turns a post into a sale without any website: the customer messages, you set it aside with their name, they pay when they pick it up. It works on every platform and costs nothing.',
      'Facebook Events remind interested people again before the day. Marketplace is for used, damaged, bulk or big items, with local pickup. A Facebook and Instagram shop (a product catalog) only helps once your online store is public, because shoppers pay on your site.'],
    steps:['Post the item with a photo and the price.',
      'Last line: "Comment or message HOLD to have one set aside until Saturday."',
      'Answer each HOLD within the hour while open. Write it as a special order or a note with their name.',
      'Put it on the hold shelf with the name and the date it goes back on the shelf.',
      'For events, make a Facebook Event, not just a post.',
      'For used, damaged or bulk items, list them on Marketplace with local pickup.'],
    numbers:[['When in-app checkout ended on Facebook and Instagram Shops','September 2025'],['Where Meta\'s Seller app for Marketplace works (July 2026)','U.S. only']],
    roles:{manager:'Answer holds fast and set a pick-up-by date.', owner:'Turn on a Facebook and Instagram shop only once your online store is public.', staff:'A HOLD message is a sale: tell a manager or answer it right away.'},
    deep:[{t:'Holds, not links', p:['A hold needs no link, so it doesn\'t touch the link-post cap, and the sale happens in the store where you can suggest a second item.']},
      {t:'When a catalog shop is worth it', p:['Once your online store is public, the Shopify Facebook and Instagram channel can sync your products. Shoppers browse in the app and pay on your site. Product tags on Instagram posts need that shop, and can only be added in the Instagram app, not by posting tools.']}],
    ev:[['Meta ended checkout inside Facebook and Instagram Shops (Shopify notice Aug 26, 2025; BigCommerce Sept 4, 2025); shoppers now pay on the store\'s own site.', 'Bach.ai summary of Shopify, BigCommerce and Meta help pages', CHK, 'official'],
      ['Meta\'s Seller app for Facebook Marketplace (July 2026, U.S.) adds bulk listing, inventory and AI-written listings.', 'Meta Newsroom, July 2026', SELLER, 'official']],
    links:[['Make a post','#/post'],['Store calendar','#/calendar']], sources:[CHK, SELLER],
    unsure:['No study measures how many holds turn into sales for a small store. This lesson follows the platforms\' own rules and plain store practice.']},

  whichplatforms: {ch:'social', ic:'🗺️', t:'Which platforms are worth your time', min:3, who:'owner',
    now:'Every platform wants a post a day. A small store can do two well. Pick the ones where local buyers already look, and let the others go.',
    tip:'First your Google listing and reviews, then Facebook, then Instagram. Nextdoor once a week. Everything else only if someone enjoys it.',
    short:['People searching "near me" find you on Google first. Local experts rank your category, distance, star rating and a steady flow of written reviews near the top of what decides who shows up; Google posts barely count.',
      'Facebook reaches locals and runs your events. Instagram (Reels) reaches younger buyers and hobby fans. Nextdoor now wants businesses to post from a free Business Page. TikTok mostly tells you what is about to sell; posting there pays only if someone on staff likes making videos.'],
    steps:['Google listing: right category, hours, holiday hours, 10 fresh photos, and a review card at the register.',
      'Facebook: 3 to 5 posts a week, Events for everything, replies within the hour.',
      'Instagram: the same photos, plus 1 or 2 short Reels a week.',
      'Nextdoor: claim the free Business Page and post once a week.',
      'Pinterest and TikTok: only if they fit your goods or someone enjoys them.',
      'After a month, keep what brought messages and walk-ins; drop the rest.'],
    numbers:[['Where "Google posts" rank among 187 local search factors (expert survey)','about 160th'],['Instagram\'s top signals, per its head','watch time, likes, sends'],['Nextdoor rule change for business posts','Aug 2026']],
    roles:{owner:'Choose two platforms you will keep up every week.', manager:'Keep the Google listing\'s hours and photos current.'},
    deep:[{t:'Effort and payoff, ranked', list:['Google Business Profile: 15 minutes a week; high payoff (being found).',
        'Facebook Page: 3 to 5 posts a week; high for locals, events and holds.',
        'Instagram: same photos plus Reels; medium to high for younger buyers.',
        'Nextdoor: one post a week; medium in town.',
        'Pinterest: low for walk-ins; good for gift guides and website pages.',
        'TikTok: 3 or more videos a week to matter; watch it to choose stock.']},
      {t:'One photo session, four places', p:['Shoot once a week. Use the album on Facebook, the carousel on Instagram, one photo on Nextdoor and Google. Change the caption length, not the work.']}],
    ev:[['Experts rank primary category, distance, rating and a steady flow of text reviews near the top of local ranking factors; Google posts rank about 160th of 187.', 'Whitespark 2026 Local Search Ranking Factors (survey of 47 experts)', WS, 'industry'],
      ['Weekly Google posts on three small listings for 9 weeks had no measurable effect on local rankings.', 'Sterling Sky, 2021', SSKY, 'thin'],
      ['Since Aug 19, 2026 Nextdoor requires businesses to promote from a free Business Page; neighbors\' Faves help them show in search.', 'Nextdoor blog, Aug 2026', ND, 'official'],
      ['BookTok decides which titles get popular; stores order more as buzz builds. The ABA counts over 600 new independent bookstores opened in 2025.', 'Marketplace (public radio), Aug 2026', BT, 'industry']],
    links:[['Social posts','#/social'],['Lesson: reviews','#/lesson/reviews']], sources:[WS, SSKY, ND, BT],
    unsure:['The local ranking factors are expert opinion, not Google\'s own list. No study compares platforms for a small store; the order follows where local buyers search and the effort each takes.']}
  };

  const VOICE = {
    postright:['margot','Nobody stops scrolling for a logo. They stop for a thing they want, held by someone they trust.'],
    socialmistakes:['roscoe','Sure, you can game the feed. "Share to win." Buy ten thousand followers. Kid, the feed catches on, and ten thousand fake followers never bought a single thing.'],
    sellsocial:['augustus','So the internet took away the checkout button. We had a counter long before we had the internet.'],
    whichplatforms:['margot','Pick two and do them every week. Six done badly is how owners burn out.']
  };
  const S = {strong:'strong evidence', some:'some evidence', thin:'thin evidence', official:'the platform\'s own statement or rule', industry:'industry survey or report'};
  Object.entries(L).forEach(([k, l]) => {
    l.id = k; l.checked = CHECKED;
    const v = VOICE[k]; if (v) l.mentor = {lead:v[0], say:v[1], add:null};
    l.deep.push({t:'The research behind it', list:l.ev.map(([f, who, , st]) => f+' ('+who+'; '+(S[st] || st)+')')});
    B.lessons[k] = l;
  });

  // Simple steps + quick tips (learnkit.js; merged into SSLearnData by learn-data.js through SSShiftLearn).
  // postright's first step shows the real Make a post screen, box by box (teach by doing).
  const POST_SHOW = [
    {href:'#/post', sel:'main form.card button.btn', say:'Start here: take or pick a photo you shot yourself in the store.'},
    {sel:'main form.card select[name=kind]', say:'Pick what it is: something new, a staff pick, an event...'},
    {sel:'main form.card textarea[name=caption]', say:'Two or three lines in your own words. End with one next step: "message us to hold one". No web link.'},
    {sel:'main form.card button[type=submit]', say:'Tick the checks, then send it for OK.'}];
  window.SSShiftLearn = window.SSShiftLearn || {};
  Object.assign(window.SSShiftLearn, {
    'lesson:postright': {exec:['Your own photo or short clip, never a repost.','Two lines in your words: what it is, why someone would love it.','One next step: hold it, come in, or call.','No web link in the post.','No "like, share or tag".'],
      simple:[{t:'Open Make a post.', act:'s0'},{t:'Take a photo of the real thing in the store.'},{t:'Write what it is and why someone would like it.'},{t:'Write the last line: "Message us to hold one."'},{t:'Do not add a web link.'},{t:'Tap Send for OK.'}],
      acts:{s0:[{show:POST_SHOW}]}},
    'lesson:socialmistakes': {exec:['No link in the post body; use holds or the first comment.','No "like, share, tag to win".','Shoot your own; never repost.','Answer messages within the hour.','Use your own Insights, not "best time" charts.'],
      simple:[{t:'Read the post.'},{t:'If it has a web link, take it out.'},{t:'If it asks people to like, share or tag, take that out.'},{t:'If the photo is not yours, take a new one.'},{t:'Make sure the last line says what to do.'},{t:'Post it.'}]},
    'lesson:sellsocial': {exec:['Checkout inside Facebook and Instagram shops ended in 2025.','Sell by holds: "message HOLD, pick up by Saturday".','Use Facebook Events for events.','Marketplace for used, damaged or bulk items.','Catalog shop only once your online store is public.'],
      simple:[{t:'Post the item with its price.'},{t:'Write: "Message us HOLD to set one aside."'},{t:'When someone writes HOLD, answer them.'},{t:'Write their name on a note.'},{t:'Put the item on the hold shelf.'}]},
    'lesson:whichplatforms': {exec:['Google listing and reviews first.','Facebook 3 to 5 times a week.','Instagram: same photos plus Reels.','Nextdoor once a week.','Drop what brings no messages or walk-ins after a month.'],
      simple:[{t:'Check your Google listing hours and photos.'},{t:'Ask happy customers for a Google review.'},{t:'Post on Facebook 3 times this week.'},{t:'Post the same photos on Instagram.'},{t:'In a month, keep what worked.'}]}
  });

  // Sitcom cold opens (sitcom.js): script card until the still is drawn (prompts in art/guides/prompts.json).
  // Purpose rule: each gag is the lesson's mistake, and the takeaway line is the fix.
  const SC = window.SSSitcomData;
  // Not drawn yet: the script card shows until each still is drawn, checked (art QA rule) and added to ART.
  // All drawn (Dec 8): nothing pending here.
  if (SC) Object.assign(SC.SCENES, {
    'lesson:postright': {ep:'The Stock Photo', trope:'The makeover nobody asked for', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-postright-1',
        feel:{sam:'proud: holding his phone up toward June, screen out', june:'amused: one real book held up, eyebrow raised'},
        say:[['sam','I found a gorgeous picture of this book online!', 30], ['june','Or we post the copy that\'s actually on our table.', 70], ['sam','Ours has a thumbprint on it.', 30]],
        numbers:{head:'Photo and album posts get about three times the engagement of link posts.', unit:'%',
          rows:[['good','Albums (average engagement)',0.18],['good','Photos',0.15],['bad','Link posts',0.05]],
          note:'Socialinsider, about 25 million posts from 139,000 business Pages, 2025. Pages under 1,000 followers left out.',
          src:[['Socialinsider 2026 Facebook benchmarks', SI]]},
        learn:'Margot\'s rule: shoot your own photo and end with one next step, because the feed favors what you made and shows link posts least.', step:1}
    ]},
    'lesson:socialmistakes': {ep:'Share to Win', trope:'The get-rich-quick scheme', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-socialmistakes-1',
        feel:{walt:'delighted: phone held out at arm\'s length, mug in the other hand', roscoe:'knowing: one hand up, palm out'},
        say:[['walt','"Like, share and tag ten friends to win!" Genius, right?', 30], ['roscoe','Facebook buries that. Trust me, I tried it.', 70], ['walt','You raffled off a lawyer?', 30]],
        numbers:{head:'Posts with a web link have almost vanished from Facebook feeds.', unit:'%',
          rows:[['bad','U.S. post views with a link, 2022',9.8],['bad','U.S. post views with a link, early 2026',1.3]],
          note:'Meta\'s Widely Viewed Content data. Many Pages are also capped at about 2 free link posts a month.',
          src:[['Relevant Audience, on Meta\'s data', WVCR]]},
        learn:'Roscoe\'s rule: ask a real question, never for likes, shares or tags, because Facebook pushes bait down.', step:2}
    ]},
    'lesson:sellsocial': {ep:'No Checkout Button', trope:'The old way wins', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-sellsocial-1',
        feel:{june:'frustrated: frowning down at her tablet', augustus:'deadpan: tapping the countertop'},
        say:[['june','Instagram took away the checkout button!', 30], ['augustus','We have a checkout. It\'s called a counter.', 70], ['june','"Message HOLD, pick up Saturday." Fine.', 30]],
        numbers:{head:'Checkout inside Facebook and Instagram shops ended in 2025. A hold takes three steps.', unit:'steps',
          rows:[['good','A hold: they message, you set it aside, they pay at pickup',3],['bad','Checkout steps left inside the apps',0]],
          note:'Shopify (Aug 26, 2025) and BigCommerce (Sept 4, 2025) notices. No study counts how many holds become sales.',
          src:[['Summary of the Shopify and Meta notices', CHK]]},
        learn:'Augustus\'s rule: end product posts with "message HOLD", because checkout left the apps and the sale now happens at your counter.', step:2}
    ]},
    'lesson:whichplatforms': {ep:'Six Apps', trope:'Spread too thin', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-whichplatforms-1',
        feel:{sam:'frazzled: a phone in each hand', margot:'patient but pointed: arms folded, eyebrow up'},
        say:[['sam','I\'m posting on six apps every day!', 30], ['margot','And how many customers came in from them?', 70], ['sam','Does my mom count?', 30]],
        numbers:{head:'Local search experts score Google reviews four times higher than Google posts.', unit:'pts',
          rows:[['good','Number of Google reviews with text (expert score)',170],['bad','Number of Google posts (expert score)',43]],
          note:'Whitespark 2026 Local Search Ranking Factors, a survey of 47 experts. Opinion, not Google\'s own list.',
          src:[['Whitespark Local Search Ranking Factors', WS]]},
        learn:'Margot\'s rule: Google listing and reviews first, then two platforms every week, because being found beats being everywhere.', step:1}
    ]}
  });

  Object.assign(B.learnAt, {post:['postright','socialmistakes'], social:['socialmistakes','sellsocial','whichplatforms','reviews'], socialhub:['whichplatforms','socialmistakes','reviews'], website:['whichplatforms','sellsocial'], write:['postright','socialmistakes'], brandvoice:['postright']});
  if (B.tipAt){ delete B.tipAt.post; delete B.tipAt.social; }
})();
