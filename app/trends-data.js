// Outside trend signals for "What will sell" (trends.js). Christian, Dec 4 2026: "I also need a market trend assistant,
// what series are popular, in stock and will sell".
//
// RULES
//   - Free, public sources only, each entry checked on the linked page. Never invent a rank, a date or an anime season.
//   - Every entry carries the month it describes. Signals older than about 3 months count for less (trends.js fades them).
//   - Re-check monthly: ICv2 posts the Circana BookScan Top 20 around the 10th-20th of the next month. Update CHECKED.
//   - The owner can paste a newer chart on the screen itself; those pasted charts sit on top of this file.
//
// What needs paid access (said plainly on the screen too):
//   - Circana BookScan's own data (unit sales by title, by region) is paid. ICv2's monthly Top 20 lists are free;
//     ICv2 Pro's "actual sales" numbers are paid.
//   - Edelweiss+ is free for booksellers (sign up as a store) and shows upcoming catalogs. PRH's title/stock feed is free
//     once PRH approves the data-feed questionnaire (see CATALOG.md).
//   - Google Trends and TikTok are free to look at, but neither has an official public API for this, so the screen links
//     to them instead of reading them (no scraping).
(function () {
  const CHECKED = '2026-12-04';
  const SOURCES = {
    bs10: {
      t: 'Circana BookScan Top 20 Manga, October 2026 (Oct 4-31), via ICv2',
      url: 'https://icv2.com/print/article/63851',
      month: '2026-10',
      kind: 'chart',
    },
    bs10a: {
      t: 'Circana BookScan Top 20 Adult Graphic Novels, October 2026, via ICv2',
      url: 'https://icv2.com/print/article/63838',
      month: '2026-10',
      kind: 'chart',
    },
    bs09: {
      t: 'Circana BookScan Top 20 Manga, September 2026 (Aug 30-Oct 3), via ICv2',
      url: 'https://icv2.com/print/article/63689',
      month: '2026-09',
      kind: 'chart',
    },
    au10: {
      t: 'Circana BookScan Top 20 Author Graphic Novels, October 2026, via ICv2',
      url: 'https://icv2.com/print/article/63851',
      month: '2026-10',
      kind: 'chart',
    },
    fall: {
      t: 'Anime Corner Fall 2026 weekly rankings (week 3)',
      url: 'https://animecorner.me/fall-2026-anime-rankings-week-3/',
      month: '2026-10',
      kind: 'anime',
    },
    win27: {
      t: 'Winter 2027 anime season guide (January 2027 premieres)',
      url: 'https://nerdsnack.com/winter-2027-anime-season-guide/',
      month: '2027-01',
      kind: 'anime',
    },
    picks: {
      t: 'ICv2 Manga Week: manga pick hits for fall 2026',
      url: 'https://icv2.com/articles/news/view/63185/manga-week-manga-pick-hits-fall-2026',
      month: '2026-11',
      kind: 'release',
    },
    vizf: {
      t: 'VIZ fall 2026 publishing announcements',
      url: 'https://www.viz.com/blog/posts/viz-fall-2026-publishing-announcements',
      month: '2026-10',
      kind: 'release',
    },
  };
  // Where each publisher's books come from for this store (Christian's routing, Dec 4 2026). trends.js uses the keep-in-stock
  // "Order through" when a series has one, and this otherwise. status: 'open' (order today), 'paused', 'pending'.
  const ROUTES = {
    VIZ: {
      via: 'Faire (Simon & Schuster)',
      status: 'paused',
      note: 'Faire ordering is paused until the overdue balance is paid, and a 76-item VIZ order from Nov 7 never shipped. Check it first.',
    },
    'Yen Press': {
      via: 'Faire (Hachette)',
      status: 'paused',
      note: 'Faire ordering is paused until the overdue balance is paid.',
    },
    'Ize Press': {
      via: 'Faire (Hachette)',
      status: 'paused',
      note: "Ize Press is Yen's Korean-comics imprint. Faire is paused.",
    },
    Kodansha: { via: 'PRH direct', status: 'open' },
    'Square Enix': { via: 'PRH direct', status: 'open' },
    'Seven Seas': { via: 'PRH direct', status: 'open' },
    'Dark Horse': { via: 'PRH direct', status: 'open' },
    'Vault Comics': {
      via: 'PRH direct',
      status: 'open',
      note: 'PRH shipped Dungeon Crawler Carl to the store in October.',
    },
    Image: { via: 'Bookazine (pending) or Amazon', status: 'pending' },
  };
  // One entry per series. chart: [source, rank, the exact title that charted]. anime: now (airing this season),
  // next (announced for the coming season), recent (aired in the last year). release: a new book or edition worth knowing.
  // tags help match a store's own customers (what they ask for) to series they haven't asked for yet.
  const SERIES = [
    {
      series: 'Jujutsu Kaisen',
      pub: 'VIZ',
      tags: ['dark action', 'shonen', 'anime'],
      chart: [
        ['bs10', 2, 'Vol. 1'],
        ['bs10', 5, 'Vol. 30'],
        ['bs10', 7, 'Vol. 2'],
        ['bs10', 13, 'Vol. 0'],
        ['bs10', 16, 'Vol. 3'],
        ['bs10', 19, 'Vol. 26'],
        ['bs09', 1, 'Vol. 1'],
        ['bs09', 3, 'Vol. 2'],
        ['bs09', 5, 'Vol. 29'],
        ['bs09', 6, 'Vol. 0'],
        ['bs09', 12, 'Vol. 3'],
        ['bs09', 13, 'Vol. 26'],
        ['bs09', 17, 'Vol. 30'],
        ['bs09', 18, 'Vol. 4'],
      ],
      release: { t: 'Jujutsu Kaisen Complete Box Set (vols 0-30)', when: 'Fall 2026', src: 'vizf' },
      start: 'Vol. 0 and Vol. 1',
    },
    {
      series: 'Chainsaw Man',
      pub: 'VIZ',
      tags: ['dark action', 'death game', 'anime'],
      chart: [['bs10', 1, 'Vol. 22']],
      start: 'Vol. 1, and the newest volume',
    },
    {
      series: 'The Summer Hikaru Died',
      pub: 'Yen Press',
      tags: ['horror', 'anime'],
      chart: [
        ['bs10', 3, 'Vol. 8'],
        ['bs10', 9, 'Vol. 1'],
        ['bs10', 15, 'Vol. 2'],
        ['bs09', 4, 'Vol. 1'],
        ['bs10a', 7, 'Vol. 1'],
      ],
      start: 'Vol. 1',
    },
    {
      series: "The Guy She Was Interested in Wasn't a Guy at All",
      pub: 'Yen Press',
      tags: ['romance', 'yuri'],
      chart: [
        ['bs10', 4, 'Vol. 1'],
        ['bs10', 6, 'Vol. 4'],
      ],
      anime: { state: 'next', t: 'TV anime premieres January 2027', src: 'win27' },
      start: 'Vol. 1',
    },
    {
      series: 'Dandadan',
      pub: 'VIZ',
      tags: ['action', 'comedy', 'anime'],
      chart: [['bs10', 8, 'Vol. 21']],
      start: 'Vol. 1',
    },
    {
      series: 'Spy x Family',
      pub: 'VIZ',
      tags: ['comedy', 'family', 'anime'],
      chart: [
        ['bs09', 2, 'Vol. 16'],
        ['bs10a', 5, 'Vol. 16'],
      ],
      start: 'Vol. 1',
    },
    { series: 'Phantom Busters', pub: 'VIZ', tags: ['action'], chart: [['bs10', 10, 'Vol. 5']], start: 'Vol. 1' },
    {
      series: 'Demon Slayer: Kimetsu no Yaiba',
      pub: 'VIZ',
      tags: ['action', 'shonen', 'anime'],
      chart: [
        ['bs10', 11, 'Vol. 1'],
        ['bs09', 8, 'Vol. 1'],
      ],
      start: 'Vol. 1',
    },
    {
      series: 'One Piece (Omnibus Edition)',
      pub: 'VIZ',
      tags: ['shonen', 'big editions', 'anime'],
      chart: [
        ['bs10', 12, 'Omnibus Vol. 1'],
        ['bs09', 10, 'Omnibus Vol. 1'],
      ],
      anime: { state: 'next', t: 'THE ONE PIECE remake listed for Winter 2027', src: 'win27' },
      start: 'Omnibus Vol. 1',
    },
    {
      series: 'Gachiakuta',
      pub: 'Kodansha',
      tags: ['dark action', 'anime'],
      chart: [
        ['bs10', 14, 'Vol. 1'],
        ['bs09', 9, 'Vol. 1'],
      ],
      start: 'Vol. 1',
    },
    {
      series: 'Apothecary Diaries',
      pub: 'Square Enix',
      tags: ['mystery', 'historical', 'anime'],
      chart: [
        ['bs10', 17, 'Vol. 1'],
        ['bs09', 16, 'Vol. 1'],
      ],
      anime: { state: 'now', t: 'Season 3 is #3 of the fall 2026 season', src: 'fall' },
      release: {
        t: 'VIZ\'s new adaptation "Maomao\'s Notes on the Inner Palace" Vol. 1 (Oct 20, $22.99)',
        when: '2026-10-20',
        src: 'picks',
      },
      start: 'Vol. 1',
    },
    {
      series: 'Witch Hat Atelier',
      pub: 'Kodansha',
      tags: ['fantasy', 'big editions'],
      chart: [
        ['bs10', 18, 'Grimoire Edition Vol. 1'],
        ['bs09', 11, 'Grimoire Edition Vol. 2'],
        ['bs09', 15, 'Grimoire Edition Vol. 1'],
      ],
      start: 'Grimoire Edition Vol. 1',
    },
    {
      series: "JoJo's Bizarre Adventure: Part 7--Steel Ball Run",
      aka: ['Steel Ball Run'],
      pub: 'VIZ',
      tags: ['big editions', 'anime'],
      chart: [
        ['bs10', 20, 'Vol. 9 HC'],
        ['bs09', 7, 'Vol. 9'],
      ],
      anime: { state: 'now', t: 'Steel Ball Run anime is #4 of the fall 2026 season', src: 'fall' },
      start: 'Vol. 1 HC',
    },
    { series: 'Kaiju No. 8', pub: 'VIZ', tags: ['action', 'anime'], chart: [['bs09', 14, 'Vol. 16']], start: 'Vol. 1' },
    {
      series: 'Blue Lock',
      pub: 'Kodansha',
      tags: ['sports', 'anime'],
      chart: [['bs09', 19, 'Vol. 1']],
      start: 'Vol. 1',
    },
    {
      series: 'The Amazing Digital Circus',
      pub: 'VIZ',
      tags: ['horror', 'kids', 'new series'],
      chart: [['bs09', 20, 'Vol. 1']],
      release: { t: 'Vol. 1, manga of the web series', when: 'Fall 2026', src: 'vizf' },
      start: 'Vol. 1',
    },
    {
      series: 'Solo Leveling',
      pub: 'Ize Press',
      tags: ['litrpg', 'action', 'anime'],
      chart: [
        ['au10', 6, 'Ragnarok Vol. 2'],
        ['au10', 10, 'Vol. 1'],
        ['au10', 14, 'Ragnarok Vol. 1'],
      ],
      start: 'Vol. 1',
    },
    {
      series: 'Dungeon Crawler Carl',
      pub: 'Vault Comics',
      tags: ['litrpg', 'graphic novel'],
      chart: [
        ['au10', 1, 'Vol. 2'],
        ['au10', 2, 'Vol. 1'],
        ['bs10a', 2, 'Vol. 1'],
      ],
      start: 'Graphic novel Vol. 1 and 2',
    },
    {
      series: 'Bleach',
      pub: 'VIZ',
      tags: ['shonen', 'box set', 'anime'],
      anime: { state: 'now', t: 'Thousand-Year Blood War: The Calamity is #1 of the fall 2026 season', src: 'fall' },
      start: '3-in-1 Vol. 1 or a box set',
    },
    {
      series: 'Black Clover',
      pub: 'VIZ',
      tags: ['shonen', 'anime'],
      anime: { state: 'now', t: 'Season 2 is airing this fall (#7)', src: 'fall' },
      start: 'Vol. 1',
    },
    {
      series: 'Blue Box',
      pub: 'VIZ',
      tags: ['sports', 'romance', 'anime'],
      anime: { state: 'now', t: 'Season 2 is airing this fall', src: 'fall' },
      start: 'Vol. 1',
    },
    {
      series: 'Ranma 1/2',
      pub: 'VIZ',
      tags: ['comedy', 'classic', 'anime'],
      anime: { state: 'now', t: 'Season 3 is airing this fall', src: 'fall' },
      start: '2-in-1 Vol. 1',
    },
    {
      series: 'Reincarnated as a Sword',
      pub: 'Seven Seas',
      tags: ['isekai', 'light novels', 'anime'],
      anime: { state: 'now', t: 'Season 2 is airing this fall', src: 'fall' },
      start: 'Manga Vol. 1',
    },
    {
      series: 'Dragon Ball Super',
      pub: 'VIZ',
      tags: ['shonen', 'anime'],
      anime: { state: 'now', t: 'Dragon Ball Super: Beerus is airing this fall', src: 'fall' },
      start: 'Vol. 1',
    },
    {
      series: 'Sakamoto Days',
      pub: 'VIZ',
      tags: ['action', 'comedy', 'anime'],
      anime: { state: 'next', t: 'Season 2 premieres January 2027', src: 'win27' },
      start: 'Vol. 1',
    },
    {
      series: 'Mashle: Magic and Muscles',
      pub: 'VIZ',
      tags: ['comedy', 'anime'],
      anime: { state: 'next', t: 'Season 3 premieres January 2027', src: 'win27' },
      start: 'Vol. 1',
    },
    {
      series: 'One-Punch Man',
      pub: 'VIZ',
      tags: ['action', 'comedy', 'anime'],
      anime: { state: 'next', t: 'Season 3 Part 2 premieres January 2027', src: 'win27' },
      start: 'Vol. 1',
    },
    {
      series: 'Spice and Wolf',
      aka: ['Wolf & Parchment'],
      pub: 'Yen Press',
      tags: ['fantasy', 'light novels', 'anime'],
      anime: { state: 'next', t: 'Merchant Meets the Wise Wolf Season 2, January 2027', src: 'win27' },
      start: 'Manga Vol. 1 or Wolf & Parchment',
    },
    {
      series: 'Shangri-La Frontier',
      pub: 'Kodansha',
      tags: ['litrpg', 'anime'],
      anime: { state: 'next', t: 'Season 3 premieres January 2027', src: 'win27' },
      start: 'Vol. 1',
    },
    {
      series: 'Black Jack',
      pub: 'Kodansha',
      tags: ['classic', 'big editions'],
      release: { t: 'Black Jack Deluxe Edition Vol. 1 HC ($54.95, Nov 3)', when: '2026-11-03', src: 'picks' },
      start: 'Deluxe Edition Vol. 1',
    },
    {
      series: 'Terrarium in a Drawer',
      pub: 'Yen Press',
      tags: ['fantasy', 'one-shot'],
      release: {
        t: 'One-shot from the creator of Delicious in Dungeon ($15, Nov 24)',
        when: '2026-11-24',
        src: 'picks',
      },
      start: 'The book',
    },
  ];
  window.SSTrendsData = { CHECKED, SOURCES, ROUTES, SERIES };
})();
