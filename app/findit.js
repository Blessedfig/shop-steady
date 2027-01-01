// "Which book is that?": the two lookups Claude did in the chat that the app could not (Dec 26 2026). Christian: "I need
// the app to do the job that this is doing right now."
//   the whole series   a customer wants "the whole series" and names one or two of its books. The box sets in the free
//                      book list spell out what is in a series ("... 3 Books Collection Set (One, Two and Three)"), so
//                      the list of books comes from there. A person ticks which ones, and the store keeps that list.
//   the other one      "the same title by a different author, with a blue cover": every book with that word
//                      as its title, without the author they don't mean, the covers in that color first. A person taps
//                      the cover they mean.
// Rules only: no AI, no key. The words come from what was said or typed; no customer's name is ever sent.
// The first part has no page code: tests/counterjob-test.js runs it on its own.
(function () {
  'use strict';
  const inNode = typeof module !== 'undefined' && module.exports;
  const LO = inNode ? require('./listorder.js') : window.SSListOrder;
  const plain = s =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const bare = s => plain(s).replace(/^(?:the|a|an) /, '');
  const one = w => bare(w).replace(/s$/, '');
  const OL = 'https://openlibrary.org/search.json?';
  const url = (q, limit, fields) =>
    OL + 'limit=' + limit + '&fields=' + (fields || 'title,author_name') + '&q=' + encodeURIComponent(q);
  const byline = d => ((d.author_name || [])[0] || '').trim();

  // ---------- the whole series ----------
  const SETWORD =
    /\b(?:sets?|collections?|box(?:ed)?|bundle|books?|series|serise|trilogy|duology|quartet|saga|vol(?:ume)?s?|edition|hardcover|paperback|story)\b/i;
  // The books a set's own title lists: "Set, One, Two, by Somebody", "(One, Two and Three)", "One / Two / Three"
  function booksIn(title, author) {
    const inside = /\(([^()]*(?:,| and |\/|&)[^()]*)\)/.exec(title),
      isSet = SETWORD.test(title) || /\s\/\s/.test(title);
    if (!isSet) return [];
    const text = inside ? inside[1] : title;
    return text
      .split(/\s\/\s/.test(text) ? /\s*\/\s*/ : /\s*(?:[,;/&]|\band\b)\s*/i)
      .map(t => t.replace(/^\s*(?:by\b.*|vol\S*\s*\S+\.)\s*/i, '').replace(/[\s.:]+$/, ''))
      .map(t => t.replace(/^.*\bset(?: of \d+ books?)?\b[.:\s]*/i, '').replace(/\s+collection$/i, ''))
      .filter(t => t && t.length < 80 && !SETWORD.test(t) && plain(t) !== plain(author) && !/^by\b/i.test(t));
  }
  // heard: titles they named. docs: what the book list answered. -> {author, titles} or null
  function seriesOf(docs, heard) {
    const want = heard.map(bare).filter(Boolean),
      names = d =>
        [bare(String(d.title).replace(/\s*(?:\(|\s-\s).*$/, ''))].concat(booksIn(d.title, byline(d)).map(bare)),
      score = {};
    docs.forEach((d, i) => {
      const a = byline(d);
      if (!a) return;
      const got = names(d).filter(n => want.includes(n));
      (score[a] = score[a] || { hit: new Set(), n: 0, at: i }).n += got.length ? 1 : 0;
      got.forEach(n => score[a].hit.add(n));
    });
    const author = Object.keys(score)
      .filter(a => score[a].hit.size)
      .sort((a, b) => score[b].hit.size - score[a].hit.size || score[b].n - score[a].n || score[a].at - score[b].at)[0];
    if (!author) return null;
    const mine = docs.filter(d => byline(d) === author),
      lists = mine
        .map(d => booksIn(d.title, author))
        .concat(numbered(mine, want))
        .filter(l => l.length > 1 && l.some(t => want.includes(bare(t))))
        .sort((a, b) => b.length - a.length);
    if (!lists.length) return { author, titles: [] };
    const titles = [];
    lists[0].concat(heard).forEach(t => titles.some(x => bare(x) === bare(t)) || titles.push(t));
    return { author, titles: titles.slice(0, 30) };
  }
  // "Ember (The Lantern Trilogy)", "Ash - The Lanterns #2": books that name the same series
  function numbered(docs, want) {
    const by = {};
    docs.forEach(d => {
      const m =
        /^(.+?)\s*\((?:the )?([^()#]+?)(?:,? (?:series|trilogy|saga))?\s*(?:#?\s*(\d+))?\)$/i.exec(d.title) ||
        /^(.+?)\s+-\s+(?:the )?([^#]+?)\s*#(\d+)$/i.exec(d.title);
      if (m && !SETWORD.test(m[1])) (by[bare(m[2])] = by[bare(m[2])] || []).push({ t: m[1], n: +m[3] || 99 });
    });
    return Object.values(by)
      .filter(l => l.some(x => want.includes(bare(x.t))))
      .map(l => l.sort((a, b) => a.n - b.n).map(x => x.t));
  }
  // get(url) -> parsed JSON or null. known: the author, when it was said.
  async function findSeries(heard, get, known) {
    const q = heard.map(t => t.replace(/[^\w\s'’-]/g, ' ')).join(' ');
    const [all, some] = await Promise.all([
      heard.length > 1 ? get(url(q, 20)) : null,
      get(url((known ? 'author:"' + known + '" ' : '') + heard[0] + ' (series OR trilogy OR set OR collection)', 20)),
    ]);
    let docs = [all, some].flatMap(j => (j && j.docs) || []),
      s = seriesOf(docs, heard);
    // the author is known now: their sets say the rest
    if (s && s.titles.length < 3) {
      const more = await get(url('author:"' + s.author + '" (set OR collection OR trilogy OR series)', 40));
      docs = docs.concat((more && more.docs) || []);
      s = seriesOf(docs, heard) || s;
    }
    return s;
  }

  // ---------- the other one ----------
  // want: {about, author, color, notAuthor: [names], notIsbn: [the book they don't mean], otherAuthor: true}. docs -> one row per book, the best fit first
  function rank(docs, want) {
    const about = one(want.about),
      words = about.split(' ').filter(Boolean),
      nope = want.notIsbn || [],
      theirs = d => (d.isbn || []).some(x => nope.includes(LO.isbn13(x))),
      not = (want.notAuthor || [])
        .concat(want.otherAuthor ? docs.filter(theirs).map(byline) : [])
        .map(plain)
        .filter(Boolean),
      by = plain(want.author),
      out = [];
    docs.forEach(d => {
      const t = one(String(d.title || '').replace(/[:(].*$/, '')),
        whole = plain(d.title),
        a = (d.author_name || []).join(', ');
      if (!t || theirs(d) || not.some(n => plain(a).includes(n))) return;
      const has = words.filter(w => whole.includes(w)).length / (words.length || 1);
      if (has < 0.6) return;
      const s = (t === about ? 3 : t.startsWith(about) ? 1 : 0) + has + (by && plain(a).includes(by) ? 3 : 0);
      const same = out.find(x => plain(x.author) === plain(a) && one(x.title) === one(d.title));
      const isbns = (d.isbn || []).map(x => LO.isbn13(x)).filter(x => /^(?:978[01]|9798)/.test(x)),
        isbn = isbns[0] || '';
      if (same) {
        same.isbn = same.isbn || isbn;
        same.cover = same.cover || d.cover_i || 0;
        return;
      }
      out.push({
        title: d.title,
        author: a,
        isbn,
        many: new Set(isbns).size > 1,
        year: d.first_publish_year || '',
        cover: d.cover_i || 0,
        have: d.have || 0,
        s,
      });
    });
    return out.sort((x, y) => y.s - x.s || y.have - x.have).slice(0, 24);
  }
  const FIELDS = 'title,author_name,cover_i,isbn,first_publish_year';
  // A one-word name ("farmer") is almost always "The Farmer", which the plain search buries under thousands of others.
  async function findOther(want, get) {
    const about = plain(want.about)
      .replace(/\b(?:the|a|an|book|books|one|about|with|cover|its|it|is|that|and|of|in)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!about) return [];
    const w = about.split(' '),
      by = want.author ? ' author:"' + plain(want.author) + '"' : '',
      asks =
        w.length < 3
          ? ['title:"the ' + about + '" isbn:* cover_i:*' + by, 'title:"' + about + '" isbn:* cover_i:*' + by]
          : [about + by];
    const got = await Promise.all(asks.map((q, i) => get(url(q, w.length < 3 ? (i ? 200 : 1000) : 30, FIELDS))));
    const part = got.some(j => !j);
    const list = rank(
      got.flatMap(j => (j && j.docs) || []),
      w.length < 3 ? Object.assign({}, want, { about }) : Object.assign({}, want, { about: '' }),
    );
    list.part = part; // some of the list didn't answer, so the right one may be missing
    return list;
  }
  // How much of a picture is one color, 0 to 1. px: RGBA bytes.
  const HUES = {
    red: h => h >= 345 || h < 12,
    orange: h => h >= 12 && h < 42,
    yellow: h => h >= 42 && h < 70,
    gold: h => h >= 35 && h < 60,
    green: h => h >= 70 && h < 170,
    blue: h => h >= 170 && h < 258,
    purple: h => h >= 258 && h < 300,
    pink: h => h >= 300 && h < 345,
    brown: h => h >= 12 && h < 45,
  };
  function share(px, color) {
    let n = 0;
    const all = px.length / 4;
    for (let k = 0; k < px.length; k += 4) {
      const r = px[k],
        g = px[k + 1],
        b = px[k + 2],
        mx = Math.max(r, g, b),
        d = mx - Math.min(r, g, b),
        sat = mx ? d / mx : 0,
        v = mx / 255;
      if (color === 'black') n += v < 0.22;
      else if (color === 'white') n += v > 0.85 && sat < 0.12;
      else if (color === 'gray' || color === 'grey') n += sat < 0.12 && v >= 0.22 && v <= 0.85;
      else {
        const f = HUES[color];
        if (!f || sat < 0.18 || v < 0.2) continue;
        const h = ((mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
        if (f(h) && (color !== 'brown' || v < 0.65)) n++;
      }
    }
    return n / (all || 1);
  }
  // The exact name first, then the color they remember
  const byColor = list =>
    list.slice().sort((a, b) => Math.floor(b.s) - Math.floor(a.s) || (b.c || 0) - (a.c || 0) || b.s - a.s);

  const api = { plain, bare, booksIn, seriesOf, findSeries, rank, findOther, share, byColor };
  if (inNode) {
    module.exports = api;
    return;
  }
  window.SSFindIt = api;
  const A = window.SSApp;
  if (!A) return;

  // ==================== the screen ====================
  const { h, toast } = A;
  const S = () => A.state();
  const offline = () => navigator.onLine === false;
  const once = async u => {
    try {
      const r = await Promise.race([fetch(u), new Promise(z => setTimeout(() => z(null), 12000))]);
      return r && r.ok ? await r.json() : null;
    } catch (e) {
      return null;
    }
  };
  // The free list drops a call now and then, so each one gets a second try
  const get = async u => (await once(u)) || (await new Promise(z => setTimeout(z, 700)), once(u));
  const coverUrl = id => 'https://covers.openlibrary.org/b/id/' + id + '-M.jpg';
  const btn = (t, on, cls) => h('button', { class: 'btn ' + (cls || 'quiet sm'), type: 'button', onclick: on }, t);

  // Series the store already sorted out once, by the title they are known under
  const kept = () => {
    const s = S();
    s.listorders = s.listorders || {};
    const m = (s.listorders[s.site] = s.listorders[s.site] || { lists: [], set: { target: 0.5, channels: {} } });
    return (m.series = m.series || {});
  };
  const known = t => {
    const all = ((S().listorders || {})[S().site] || {}).series || {};
    return Object.values(all).find(x => x.t.some(y => bare(y) === bare(t)) || bare(x.n) === bare(t)) || null;
  };
  function keep(name, titles, author) {
    const all = kept(),
      ids = Object.keys(all);
    if (ids.length >= 200) delete all[ids.sort((a, b) => String(all[a].on).localeCompare(String(all[b].on)))[0]];
    all[bare(name)] = { n: name, t: titles, a: author || '', on: A.isoDay(new Date()) };
    A.save();
  }

  // item: one from listen.js with all: true. use({titles, author}) when a person has ticked them.
  const asked = new Map();
  api.seriesCard = (item, use) => {
    const heard = [item.title]
        .concat((item.read || []).map(x => x.t))
        .filter((t, i, a) => a.findIndex(y => bare(y) === bare(t)) === i),
      box = h('div', { class: 'card grid' }, h('h2', null, 'The whole series: ' + item.title)),
      list = h('div', { class: 'grid', 'aria-live': 'polite' }),
      more = h('input', {
        type: 'text',
        maxlength: '120',
        'aria-label': 'Add another title in the series',
        placeholder: 'Add another title',
      }),
      rows = [];
    let author = item.author || '';
    const readOf = t => (item.read || []).find(x => bare(x.t) === bare(t));
    const add = t => {
      const box1 = h('input', { type: 'checkbox', checked: true }),
        r = readOf(t);
      rows.push({ t, box: box1 });
      return h(
        'label',
        { class: 'checkrow' },
        box1,
        h(
          'span',
          null,
          t,
          r ? h('span', { class: 'small muted' }, r.now ? ' (reading it now)' : ' (read it already)') : null,
        ),
      );
    };
    const show = (titles, by, note) => {
      author = author || by || '';
      rows.length = 0;
      list.replaceChildren(h('p', { class: 'small' }, note), ...titles.map(add));
    };
    const go = () => {
      const titles = rows.filter(r => r.box.checked).map(r => r.t);
      if (!titles.length) return toast('Tick at least one');
      if (rows.length > 1)
        keep(
          item.title,
          rows.map(r => r.t),
          author,
        );
      use({ titles, author });
    };
    const mine = known(item.title);
    if (mine) show(mine.t, mine.a, 'From the last time we sorted this one out. Untick any they don’t need.');
    else {
      show(heard, '', offline() ? 'No internet, so add the others by hand.' : 'Finding the rest of the series…');
      if (!offline()) {
        const id = heard.join('|');
        if (!asked.has(id)) asked.set(id, findSeries(heard, get, item.author));
        asked.get(id).then(s => {
          if (!s) asked.delete(id);
          if (s && s.titles.length > 1)
            show(
              s.titles,
              s.author,
              'By ' + s.author + '. Untick any they don’t need. Check the list if a new one just came out.',
            );
          else
            show(heard, s && s.author, 'I couldn’t find the full list. Add the others by hand and I’ll remember them.');
        });
      }
    }
    const put = () => {
      const t = more.value.trim();
      if (!t) return more.focus();
      list.append(add(t));
      more.value = '';
    };
    more.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      put();
    });
    box.append(
      list,
      h('div', { class: 'row' }, more, btn('Add', put, 'ghost sm')),
      h('div', { class: 'row' }, btn('Price these', go, 'sm')),
    );
    return box;
  };

  // How much of a cover is that color. Covers may be read here because the site that keeps them allows it.
  const colorOf = (id, color) =>
    new Promise(z => {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.onerror = () => z(0);
      i.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = c.height = 24;
          const x = c.getContext('2d');
          x.drawImage(i, 0, 0, 24, 24);
          z(share(x.getImageData(0, 0, 24, 24).data, color));
        } catch (e) {
          z(0);
        }
      };
      i.src = coverUrl(id);
    });

  // want: as in rank(). pick({title, author, isbn, cover}) when a person taps the one they mean.
  api.bookCard = (want, pick) => {
    const box = h('div', { class: 'grid' }),
      about = h('input', {
        type: 'text',
        maxlength: '80',
        value: want.about || '',
        'aria-label': 'Words in the title',
      }),
      by = h('input', {
        type: 'text',
        maxlength: '80',
        value: want.author || '',
        'aria-label': 'Author, if they know it',
        placeholder: 'Author, if they know it',
      }),
      color = h(
        'select',
        { 'aria-label': 'Cover color' },
        h('option', { value: '' }, 'Any cover'),
        ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'brown', 'black', 'white', 'gray'].map(c =>
          h(
            'option',
            { value: c, selected: (want.color === 'gold' ? 'yellow' : want.color) === c },
            c[0].toUpperCase() + c.slice(1) + ' cover',
          ),
        ),
      ),
      status = h('p', { class: 'small muted', 'aria-live': 'polite' }),
      out = h('div', { class: 'covers' }),
      num = h('input', {
        type: 'text',
        inputmode: 'numeric',
        maxlength: '20',
        'aria-label': 'Or type its ISBN',
        placeholder: 'Or type its ISBN',
      });
    let seq = 0;
    const draw = list =>
      out.replaceChildren(
        ...list
          .slice(0, 12)
          .map(b =>
            h(
              'button',
              { class: 'coverpick', type: 'button', onclick: () => pick(b) },
              b.cover
                ? h('img', { src: coverUrl(b.cover), alt: '', loading: 'lazy' })
                : h('span', { class: 'nocover' }, 'No picture'),
              h('b', null, b.title),
              h('span', { class: 'small' }, b.author || 'Author not listed'),
              b.have ? h('span', { class: 'chip calm' }, b.have + ' here') : null,
            ),
          ),
      );
    const look = async () => {
      const w = Object.assign({}, want, { about: about.value.trim(), author: by.value.trim(), color: color.value }),
        mine = ++seq;
      if (!w.about) return about.focus();
      if (offline()) return (status.textContent = 'No internet. Type the ISBN from the back of the book.');
      status.textContent = 'Looking for every book called that…';
      let list = await findOther(w, get);
      if (mine !== seq) return;
      draw(list);
      if (!list.length) return (status.textContent = 'Nothing found. Try one word from the title, or type the ISBN.');
      const say =
        (list.part ? 'Part of the book list didn’t answer. If it isn’t here, tap Look again. ' : '') +
        'Tap the one they mean. Show them the cover first.';
      status.textContent = say;
      if (!w.color) return;
      await Promise.all(list.map(async b => (b.c = b.cover ? await colorOf(b.cover, w.color) : 0)));
      if (mine !== seq) return;
      draw(byColor(list));
      status.textContent = 'Covers with the most ' + w.color + ' are first. ' + say;
    };
    [about, by].forEach(i =>
      i.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        look();
      }),
    );
    color.addEventListener('change', look);
    num.addEventListener('change', () => {
      const isbn = LO.isbn13(num.value);
      if (!isbn) return toast('That ISBN doesn’t check out. Look at the numbers again.');
      pick({ isbn, title: about.value.trim(), author: by.value.trim(), cover: 0 });
    });
    box.append(
      h('div', { class: 'grid g2' }, about, by),
      h('div', { class: 'row' }, color, btn('Look again', look, 'ghost sm')),
      status,
      out,
      num,
    );
    if (want.about) look();
    return box;
  };
})();
