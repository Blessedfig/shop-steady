// Listen for an order (#/fast): one button. Christian, Dec 24 2026: he opens it when an order looks likely, talks with the
// customer the way he always does, and it fills in: what they want, stock, cheapest source, margin, the best we can do if
// the margin can't be met, the day it gets here, the customer's OK on a used copy, and one decision. "All in one little go."
//   app/listen.js        picks the order out of the talk (a fixed list of things to catch; the rest is dropped)
//   app/fastorder.js     prices it from the store's own data: the same rules as the Customer order button in Shopify
//   "Send to the register"  puts it in the Customer order button on the store's iPad, ready for the cart (Dec 26 2026)
//   app/findit.js        the rest of a series, and "the other one with the blue cover"
//   app/hearing.js       better ears than the device's own, when the store has them switched on
//   app/customer-order.js  takes it from the customer's yes until it is in their hands
// Rules only: works with no AI. When the store has AI built in, supabase/functions/order-listen reads the same talk again
// after Stop and fills gaps. The rules' answer is on the screen first either way.
// Privacy: no sound is kept and the words are never saved: they live in this variable until the order is saved or cleared.
// Typing works too: a short list ("after god 1 through 5, two of dune, by Friday, for Pat").
(function () {
  'use strict';
  const A = window.SSApp,
    FO = window.SSFastOrder,
    WB = window.SSWantBook,
    LO = window.SSListOrder,
    L = window.SSListen,
    SE = window.SSSellers,
    FI = window.SSFindIt,
    H = window.SSHearing;
  if (!A || !FO || !WB || !L || !SE || !FI) return;
  const { h, head, toast, money, isoDay, uid } = A;
  const S = () => A.state(),
    today = () => isoDay(new Date());
  const isMgr = () => /^(manager|owner)$/.test(S().tier);
  const site = () => ((S().listorders || {})[S().site] || {}).set || { target: 0.5, channels: {} };
  const offline = () => !A.sb || A.demo || navigator.onLine === false;
  const kind = () => (A.words().isBook ? 'book' : 'any');
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const PAUSE = 500,
    QUIET = 3 * 60e3, // nobody has said anything for this long: stop listening
    LONGEST = 20 * 60e3;
  const COND = ['Like new', 'Very good', 'Good', 'Acceptable'];

  // over: what a person typed or tapped, which always wins over what was heard. pick: {item: true|false} added or left out.
  const blank = () => ({
    text: '',
    spoken: false,
    fix: {},
    over: {},
    pick: {},
    series: {}, // {item: {titles, author}} once a person ticked which books of a series
    named: null, // the book they could only describe, once a person tapped its cover
    shelf: {}, // {item: extra copies for our own shelf}
    swapped: false,
    ai: null,
    open: '',
    cond: '',
    condOk: false,
    no: false,
  });
  let d = blank(),
    r = null,
    ans = null,
    seq = 0,
    timer = null,
    mic = null,
    talkNo = 0; // which listening the words belong to: late ones from before Start over are dropped

  const getBook = async url => {
    try {
      const x = await Promise.race([fetch(url), new Promise(z => setTimeout(() => z(null), 5000))]);
      return x && x.ok ? await x.json() : null;
    } catch (e) {
      return null;
    }
  };
  const oneItem = b => ({
    title: b.title || b.isbn,
    author: b.author || '',
    isbn: b.isbn || '',
    vols: [],
    have: [],
    read: [],
    stock: 0,
    all: false,
    ed: '',
    detail: [],
    qty: 1,
    qtySaid: false,
    sure: true,
    later: false,
    n: 1,
  });
  // The order so far: what was heard, then the AI's reading of it if there is one, then what a person changed
  function reading() {
    if (!d.text.trim()) return null;
    let x = L.read(d.text, { today: today(), kind: kind(), spoken: d.spoken });
    if (d.ai && d.ai.text === d.text) x = L.merge(x, d.ai.out);
    const o = d.over;
    x.items.forEach(i => {
      const p = d.pick[L.keyOf(i)];
      if (p != null) i.sure = p;
    });
    if (d.named) x.items.push(oneItem(d.named));
    // a whole series is one line until somebody says which books, then a line for each
    x.items = x.items.flatMap(i => {
      const s = d.series[L.keyOf(i)];
      return s ? s.titles.map(t => Object.assign(oneItem({ title: t, author: s.author }), { qty: i.qty })) : [i];
    });
    x.items.forEach(i => (i.stock = d.shelf[L.keyOf(i)] != null ? d.shelf[L.keyOf(i)] : i.stock || 0));
    if (d.named) x.described = '';
    x.who = { name: o.name != null ? o.name : x.who.name, phone: x.who.phone, email: x.who.email };
    x.contact = o.contact != null ? o.contact : x.who.phone || x.who.email;
    if (o.needBy != null) Object.assign(x, { needBy: o.needBy, norush: false });
    if (o.norush) Object.assign(x, { needBy: '', norush: true });
    if (o.usedOk != null) x.usedOk = o.usedOk;
    if (o.paid != null) x.paid = o.paid;
    return x;
  }
  // The store's own lookup server (it remembers what it found); null when it can't be reached, so the free lists are asked
  const asked = new Map();
  const bookServer = q => {
    if (offline()) return null;
    const id = JSON.stringify(q);
    if (!asked.has(id))
      asked.set(
        id,
        Promise.race([
          A.sb.functions.invoke('book-lookup', { body: q }).then(
            x => (x && !x.error && x.data && x.data.found) || null,
            () => null,
          ),
          new Promise(z => setTimeout(() => z(null), 5000)),
        ]).then(x => {
          if (!x) asked.delete(id);
          return x;
        }),
      );
    return asked.get(id);
  };
  let reader = null,
    missed = false; // the store's list didn't answer, so this device's own counts were used
  const onDevice = () => FO.listReader((S().inv || {})[S().site]);
  // Bad wifi (the device says online, nothing gets through): a question that couldn't be asked came back empty and read as
  // "we don't have it". Then the counts kept here answer, and the screen says so. failed stays on, so it is asked again.
  const storeReader = () => {
    if (reader) return reader;
    const db = FO.dbReader(A.sb),
      io = {};
    Object.keys(db).forEach(k => {
      io[k] = async x => {
        // one question with no answer is enough: each more would be another long wait (supabase-js tries several times)
        const none = Object.assign([], { failed: true }),
          late = new Promise(done => setTimeout(() => done(none), 5000));
        const rows = missed ? none : await Promise.race([db[k](x), late]);
        if (!rows.failed) return rows;
        missed = true;
        if (k === 'titles') return none; // the saved list has no such question
        return Object.assign(await onDevice()[k](x), { failed: true });
      };
    });
    return (reader = FO.memo(io));
  };
  const price = find =>
    FO.answer(L.asks(r), offline() ? onDevice() : storeReader(), {
      seen: SE.seen(),
      books: bookServer,
      today: today(),
      set: site(),
      fix: d.fix,
      find: find && kind() === 'book' ? getBook : null,
    });

  // One book priced the same way, for a swap on an order we already have (customer-order.js)
  window.SSFast = {
    quote: async (b, n) => {
      const item = Object.assign(oneItem(b), { qty: n || 1 }),
        a = await FO.answer(
          L.asks({ items: [item], kind: kind(), needBy: '', needWords: '', usedOk: false, who: { name: '' } }),
          offline() ? onDevice() : storeReader(),
          {
            seen: SE.seen(),
            books: bookServer,
            today: today(),
            set: site(),
            fix: {},
            find: offline() ? null : getBook,
          },
        );
      return a.lines[0] || null;
    },
  };

  // ---------- listening ----------
  // The browser stops by itself after a pause, so it is started again until Stop, a long silence, or leaving the screen.
  // One line per pause: that is where one person stops talking and the other starts.
  const DEAF = 'I can’t hear anything yet. If you’re talking, tap Stop and use the 🎤 on the keyboard.';
  // When the store has better hearing switched on (supabase/functions/hear). Asked once, before the first tap, so the tap
  // itself never waits. Anything but a clear yes means the device's own listening.
  let ears = null;
  const checkEars = () => {
    if (ears != null || !H || !H.can() || offline() || !A.ai || !A.ai.ready()) return;
    ears = false;
    const body = new FormData();
    body.append('ping', '1');
    body.append('site', S().site);
    A.sb.functions.invoke('hear', { body }).then(
      x => {
        ears = !!(x && !x.error && x.data && x.data.ok);
        if (ears) document.dispatchEvent(new Event('ss-ears'));
      },
      () => {},
    );
  };
  const sendSound = async bytes => {
    const body = new FormData();
    body.append('sound', new File([bytes], 'talk.wav', { type: 'audio/wav' }));
    body.append('site', S().site);
    body.append('terms', H.terms((S().inv || {})[S().site]).join('\n'));
    const { data, error } = await A.sb.functions.invoke('hear', { body });
    if (error || !data || typeof data.text !== 'string') throw new Error('hear');
    return data.text;
  };
  const earsReady = () => !!ears && !offline() && A.ai.ready();
  // The better listening, stopped by the same things: Stop, a long silence, leaving the screen, the app put away.
  function listenWell(onWords, onState) {
    const began = Date.now(),
      m = H.listen(
        onWords,
        (why, fallback) => {
          clearInterval(clock);
          document.removeEventListener('visibilitychange', hide);
          window.removeEventListener('hashchange', left);
          if (fallback) ears = false;
          onState(why, fallback);
        },
        sendSound,
      ),
      hide = () => document.hidden && m.stop('Stopped, because the app went to the background.'),
      left = () => m.stop(''),
      clock = setInterval(() => {
        if (Date.now() - m.heardAt() > QUIET) m.stop('Stopped, because it went quiet.');
        else if (Date.now() - began > LONGEST) m.stop('Stopped after 20 minutes.');
      }, 5000);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('hashchange', left);
    return { stop: () => m.stop('') };
  }
  function listenTo(onWords, onState, onDeaf) {
    const kept = [],
      began = Date.now();
    let on = true,
      heard = Date.now(),
      any = false,
      nudged = false,
      quick = 0,
      rec = null;
    const stop = why => {
      if (!on) return;
      on = false;
      clearInterval(clock);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('hashchange', left);
      try {
        rec.stop();
      } catch (e) {}
      onState(why || '');
    };
    const hide = () => document.hidden && stop('Stopped, because the app went to the background.');
    const left = () => stop('');
    const clock = setInterval(() => {
      // iPadOS 27 can start listening and hear nothing, with no error: start it over once, then say so
      if (!any && Date.now() - began > 9000) {
        if (!nudged) {
          nudged = true;
          try {
            rec.stop();
          } catch (e) {}
        } else if (Date.now() - began > 19000) onDeaf();
      }
      if (Date.now() - heard > QUIET) stop('Stopped, because it went quiet.');
      else if (Date.now() - began > LONGEST) stop('Stopped after 20 minutes.');
    }, 5000);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('hashchange', left);
    const begin = () => {
      const t0 = Date.now();
      let mine = 0;
      rec = new Rec();
      rec.lang = 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = e => {
        heard = Date.now();
        any = true;
        const live = [];
        Array.from(e.results).forEach((x, i) => {
          const t = x[0].transcript.trim();
          if (!x.isFinal) live.push(t);
          else if (i >= mine) {
            mine = i + 1;
            if (t) kept.push(t);
          }
        });
        onWords(kept.join('\n'), live.join(' '));
      };
      rec.onerror = e => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed')
          stop('The microphone is blocked. Allow it for this site, or use the 🎤 on the keyboard.');
        else if (e.error === 'network')
          stop('Listening needs the internet here. Type it, or use the 🎤 on the keyboard.');
      };
      rec.onend = () => {
        if (!on) return;
        quick = Date.now() - t0 < 400 ? quick + 1 : 0;
        if (quick > 4) return stop('The microphone keeps stopping. Use the 🎤 on the keyboard instead.');
        setTimeout(() => on && begin(), 150);
      };
      try {
        rec.start();
      } catch (e) {
        stop('The microphone would not start. Use the 🎤 on the keyboard instead.');
      }
    };
    begin();
    return { stop: () => stop('') };
  }

  // The optional second reading, after Stop. Nothing waits for it, and any problem leaves the rules' answer as it is.
  async function askAi(done) {
    if (offline() || !A.ai || !A.ai.ready() || d.text.trim().split(/\s+/).length < 12) return;
    const text = d.text;
    try {
      const { data, error } = await A.sb.functions.invoke('order-listen', {
        body: { text, today: today(), kind: kind(), site: S().site },
      });
      if (error) {
        const code = await error.context.json().then(
          x => x.error,
          () => '',
        );
        if (code === 'ai-cap') A.ai.noteCap();
        return;
      }
      if (text !== d.text || !data || !Array.isArray(data.items)) return;
      d.ai = { text, out: data };
      done();
    } catch (e) {}
  }

  // ---------- the screen ----------
  function view(v) {
    if (mic) mic.stop();
    mic = null;
    talkNo++;
    v.append(
      head(
        'Customers · ' + A.site().name,
        'Listen for an order',
        'Tap it when an order looks likely, then talk like you always do. It picks out the order and leaves the rest.',
      ),
    );
    if (!d.text) doneCard(v);
    const ta = h('textarea', {
      rows: '3',
      maxlength: '20000',
      'aria-label': 'What do they want',
      placeholder:
        kind() === 'book'
          ? 'Or type it: after god 1 through 5, two of dune, by Friday, for Pat'
          : 'Or type it: two blue rain jackets in a medium, by Friday, for Pat',
    });
    ta.value = d.text;
    const status = h('p', { class: 'small muted', 'aria-live': 'polite' }),
      live = h('p', { class: 'small muted fastlive' }),
      out = h('div', { class: 'fastout' }),
      cam = h('div', { class: 'camwrap' });
    // a late answer must not take the cursor out of the name box
    const paint = () => {
      const on = out.contains(document.activeElement) && document.activeElement.getAttribute('aria-label');
      out.replaceChildren(...cards(redo));
      const el = on && out.querySelector('[aria-label="' + on + '"]');
      if (el) el.focus();
    };
    // our own data first; things we never carried after, with the answer already on the screen
    const look = async () => {
      clearTimeout(timer);
      const mine = ++seq;
      r = reading();
      if (!r || !r.items.some(i => i.sure)) {
        ans = null;
        status.textContent = '';
        return paint();
      }
      status.textContent = 'Checking stock and prices…';
      missed = false;
      let a = await price(false);
      if (mine !== seq) return;
      a.finding = a.looking && !offline() && kind() === 'book';
      ans = a;
      paint();
      status.textContent = a.finding ? 'Looking up the ones we’ve never carried…' : noNet();
      if (!a.finding) return;
      a = await price(true);
      if (mine !== seq) return;
      ans = a;
      status.textContent = noNet();
      paint();
    };
    const noNet = () =>
      (offline() || missed) && !A.demo ? 'No internet: using the counts saved on this device. Check the shelf.' : '';
    const redo = () => look();
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(look, PAUSE);
    };
    ta.addEventListener('input', () => {
      d.text = ta.value;
      d.spoken = false;
      soon();
    });
    checkEars();
    const button =
      Rec || (H && H.can())
        ? h(
            'button',
            {
              class: 'btn fastmic',
              type: 'button',
              'aria-pressed': 'false',
              onclick: () => {
                if (mic) {
                  status.textContent = '';
                  return mic.stop();
                }
                if (Rec || earsReady()) return start();
                toast('To talk, tap the 🎤 on your keyboard.');
              },
            },
            '🎤 Listen for an order',
          )
        : null;
    // whose ears these are, said before the first tap
    const earsNote = h('p', { class: 'small muted' }),
      earsSay = () =>
        (earsNote.textContent =
          'We save no sound, and the words are dropped when you save or start over. ' +
          (earsReady()
            ? 'The sound goes to OpenAI to be written down, and OpenAI says it isn’t kept.'
            : 'Your browser may send the sound to its maker (Google or Apple) to turn it into words.'));
    earsSay();
    document.addEventListener('ss-ears', earsSay, { once: true });
    const start = () => {
      const before = d.text.trim();
      button.textContent = '■ Stop listening';
      button.setAttribute('aria-pressed', 'true');
      const well = earsReady(),
        no = ++talkNo;
      status.textContent = well
        ? 'Listening. The words come in after each pause.'
        : 'Listening. Talk like you always do.';
      mic = (well ? listenWell : listenTo)(
        (said, now) => {
          if (no !== talkNo) return;
          const t = [before, said].filter(Boolean).join('\n');
          live.textContent = now ? '… ' + now.slice(-90) : '';
          if (status.textContent === DEAF) status.textContent = 'Listening. Talk like you always do.';
          if (t === d.text) return;
          d.text = ta.value = t;
          d.spoken = true;
          soon();
        },
        (why, fallback) => {
          if (no !== talkNo) return;
          mic = null;
          live.textContent = '';
          button.textContent = '🎤 Listen for an order';
          button.setAttribute('aria-pressed', 'false');
          if (!button.isConnected) return;
          status.textContent = '';
          if (why) toast(why);
          earsSay();
          if (fallback && Rec) return start();
          look();
          askAi(look);
        },
        () => (status.textContent = DEAF),
      );
    };
    v.append(
      h(
        'div',
        { class: 'card grid' },
        button,
        Rec ? null : h('p', { class: 'small muted' }, 'To talk, tap the 🎤 on your keyboard.'),
        live,
        ta,
        h(
          'div',
          { class: 'row' },
          A.scanner
            ? A.scanner.camButton(
                code => {
                  const i = LO.isbn13(code);
                  if (!i) return;
                  d.text = ta.value = (d.text.trim() + '\n' + i).trim();
                  look();
                },
                cam,
                { camText: 'Scan a barcode' },
              )
            : null,
          h(
            'button',
            {
              class: 'btn ghost',
              type: 'button',
              onclick: () => {
                clear();
                A.route();
              },
            },
            'Start over',
          ),
        ),
        cam,
        earsNote,
        status,
      ),
      out,
    );
    const waiting = tillCard();
    if (waiting) v.append(waiting);
    paint();
    if (d.text) look();
  }
  // What was just saved, with the shortest way to have it ordered, until the next order is started
  let done = null;
  function doneCard(v) {
    if (!done) return;
    const PL = window.SSPayLink;
    if (PL) done.orders = PL.fresh(done.orders);
    const { c, orders } = done,
      CO = window.SSCustomerOrder,
      box = h('div', { class: 'grid', role: 'status' });
    // the books are ordered from the seller once they are paid for
    const unpaid = PL && orders.some(PL.isOpen);
    box.append(
      h('h2', null, (done.swapped ? 'Changed for ' : 'Saved for ') + c.n),
      (PL && PL.card(c, orders, () => A.route())) || '',
      ...(unpaid ? [] : SE.placeCards(orders, () => A.route())),
      h(
        'details',
        { class: 'card' },
        h('summary', null, 'Send ' + c.n + ' the list'),
        CO.tell(c, CO.receiptText(A.site().name, c, orders, A.salesTax() || 0), () => {
          orders.forEach(o =>
            (o.contacts = o.contacts || []).push({
              id: uid(),
              at: new Date().toISOString(),
              k: 'sent the order list',
              by: A.me(),
            }),
          );
          A.save();
          toast('Noted');
        }),
      ),
      h(
        'div',
        { class: 'row' },
        btn('Done', () => {
          done = null;
          A.route();
        }),
      ),
    );
    v.append(box);
  }
  function clear() {
    talkNo++;
    if (mic) mic.stop();
    seq++;
    d = blank();
    held = { id: '', el: null };
    r = ans = null;
  }
  // w29 (security): the talk, the customer's name and phone are the tapped-in person's; a lock clears them
  document.addEventListener('ss-lock', () => {
    clear();
    done = null;
  });

  const day = i => A.fmtDate(i);
  const btn = (t, on, cls) => h('button', { class: cls || 'btn quiet sm', type: 'button', onclick: on }, t);
  // One choice out of a few, as big buttons
  const choice = (label, list, now, on) =>
    h(
      'div',
      { class: 'f' },
      h('span', { class: 'small' }, label),
      h(
        'div',
        { class: 'seg', role: 'group', 'aria-label': label },
        list.map(([v, t]) =>
          h('button', { type: 'button', 'aria-pressed': String(now === v), onclick: () => on(v) }, t),
        ),
      ),
    );

  function cards(redo) {
    if (!r) return [];
    // a change to an order we already have is its own job: nothing else on this screen applies
    if (r.change && !r.items.some(i => i.sure) && !d.swapped) return [changeCard(redo)];
    const out = [checklist(redo)];
    const whole = kind() === 'book' && r.items.find(i => i.sure && i.all && !i.vols.length);
    if (kind() === 'book') {
      if (whole)
        out.push(
          same('s:' + L.keyOf(whole) + whole.read.map(x => x.t), () =>
            FI.seriesCard(whole, x => {
              d.series[L.keyOf(whole)] = x;
              redo();
            }),
          ),
        );
      else if (r.described && !r.items.some(i => i.sure))
        out.push(
          same('d:' + r.described, () =>
            h(
              'div',
              { class: 'card grid' },
              h('h2', null, 'Which book is that?'),
              h('p', { class: 'small' }, 'They said: “' + r.described + '”'),
              FI.bookCard({ about: '', color: colorIn(r.described) }, b => {
                d.named = b;
                redo();
              }),
            ),
          ),
        );
    }
    // no total for half a series
    if (!whole && ans && ans.lines.length) out.push(itemCard(redo), decision(redo));
    return out;
  }
  const colorIn = t =>
    (/\b(red|orange|yellow|green|blue|purple|pink|brown|black|white|gray|grey)\b/i.exec(t) || ['', ''])[1]
      .toLowerCase()
      .replace('grey', 'gray');
  // A card somebody is working in stays the same one while the talk goes on around it
  let held = { id: '', el: null };
  const same = (id, make) => {
    if (held.id !== id) held = { id, el: make() };
    return held.el;
  };

  // "Swap it for the one by a different author": whose order, which book, the new total, their OK, the change
  function changeCard(redo) {
    const CO = window.SSCustomerOrder,
      x = r.change,
      people = CO && CO.findOrders ? CO.findOrders(A.peopleData().customers[S().site] || [], r.who.name, x.about) : [],
      card = h('div', { class: 'card grid' }, h('h2', null, 'Change an order')),
      name = h('input', {
        type: 'text',
        maxlength: '80',
        value: r.who.name,
        placeholder: 'Whose order is it?',
        'aria-label': 'Customer name',
      }),
      box = h('div');
    name.addEventListener('change', () => {
      d.over.name = name.value.trim();
      held.id = '';
      redo();
    });
    card.append(h('label', { class: 'f' }, 'Whose order', name));
    if (!people.length)
      card.append(
        h(
          'p',
          null,
          r.who.name
            ? 'I don’t see an open order for ' + r.who.name + ' in the app, so I can’t work out the difference. '
            : 'Type the name and I’ll find the order. ',
          r.who.name ? h('a', { href: '#/neworder' }, 'Write their order down first') : null,
          r.who.name ? ', then say it again.' : null,
        ),
      );
    const show = p => {
      const ticked = p.orders.length ? p.orders : [p.open[0]];
      box.replaceChildren(
        same('c:' + p.c.id + x.about + x.color, () =>
          CO.swapForm(p.c, ticked, x, fresh => {
            done = { c: p.c, orders: fresh, swapped: true };
            clear();
            A.route();
            window.scrollTo(0, 0);
          }),
        ),
      );
    };
    if (people.length === 1) show(people[0]);
    else if (people.length)
      card.append(
        h(
          'div',
          { class: 'chips' },
          people
            .slice(0, 8)
            .map(p =>
              h(
                'button',
                { class: 'chip', type: 'button', onclick: () => show(p) },
                p.c.n +
                  (p.orders.length ? ': ' + p.orders.length + ' × ' + p.orders[0].item.replace(/\s*\(97.*$/, '') : ''),
              ),
            ),
        ),
      );
    card.append(
      box,
      h(
        'div',
        { class: 'row' },
        btn('This isn’t a change, it’s a new order', () => {
          d.swapped = true;
          redo();
        }),
      ),
    );
    return card;
  }

  // What to ask before they leave, then everything that was caught, each one fixable
  function checklist(redo) {
    const put = x => {
        Object.assign(d.over, x);
        redo();
      },
      books = kind() === 'book',
      ask = L.missing(r, { contact: r.contact }).filter(x => x.k !== 'yes' || (ans && ans.totals.get)),
      maybe = r.items.filter(i => !i.sure),
      card = h('div', { class: 'card grid' });
    if (ask.length)
      card.append(
        h('h2', null, 'Ask before they leave'),
        h(
          'ul',
          { class: 'fastask' },
          ask.map(x => h('li', null, x.must ? h('b', null, x.ask) : x.ask)),
        ),
      );
    else card.append(h('h2', null, 'Got everything'));
    if (maybe.length)
      card.append(
        h('p', { class: 'small' }, 'Also heard. Tap one if they want it:'),
        h(
          'div',
          { class: 'chips' },
          maybe.slice(0, 8).map(i =>
            h(
              'button',
              {
                class: 'chip',
                type: 'button',
                onclick: () => {
                  d.pick[L.keyOf(i)] = true;
                  redo();
                },
              },
              '+ ' + i.title,
            ),
          ),
        ),
      );
    const name = h('input', {
        type: 'text',
        maxlength: '80',
        value: r.who.name,
        placeholder: 'Their name',
        'aria-label': 'Customer name',
      }),
      contact = h('input', {
        type: 'text',
        maxlength: '120',
        value: r.contact || '',
        placeholder: 'Phone or email',
        'aria-label': 'Phone or email',
      }),
      date = h('input', { type: 'date', value: r.needBy || '', min: today(), 'aria-label': 'Needed by' });
    name.addEventListener('change', () => put({ name: name.value.trim() }));
    contact.addEventListener('change', () => put({ contact: contact.value.trim() }));
    date.addEventListener('change', () => put({ needBy: date.value, norush: false }));
    card.append(
      h('div', { class: 'grid g2' }, name, contact),
      h(
        'div',
        { class: 'row' },
        h('label', { class: 'f small' }, 'Needed by', date),
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            'aria-pressed': String(!!r.norush),
            onclick: () => put({ needBy: '', norush: !r.norush }),
          },
          r.norush ? '✓ No rush' : 'No rush',
        ),
      ),
      ...(books
        ? [
            choice(
              'Used copy',
              [
                [true, 'Used is fine'],
                [false, 'New only'],
              ],
              r.usedOk,
              x => put({ usedOk: x }),
            ),
          ]
        : []),
      choice(
        'Paid',
        [
          ['later', 'Not yet'],
          ['part', 'Deposit'],
          ['full', 'Paid in full'],
        ],
        r.paid,
        x => put({ paid: x }),
      ),
    );
    const also = [
      r.promise ? 'You told them ' + (r.promise.words || day(r.promise.by)) : '',
      r.price ? 'You said ' + money(r.price) : '',
      r.why ? cap(r.why) : '',
      r.how === 'mail' ? 'They want it mailed' : '',
    ].filter(Boolean);
    if (also.length) card.append(h('p', { class: 'small muted' }, also.join(' · ')));
    return card;
  }
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);

  function itemCard(redo) {
    return h(
      'div',
      { class: 'card' },
      h('h2', null, ans.needBy ? 'Needs it by ' + day(ans.needBy) : 'What they want'),
      h(
        'div',
        { class: 'list' },
        ans.lines.map(l => row(l, redo)),
      ),
    );
  }

  // Stock, price, margin and date boiled down to one decision
  function decision(redo) {
    const t = ans.totals,
      v = FO.decide(ans, site()),
      pct = x => Math.round(x * 100) + '%',
      say = h('div', { class: 'card soft grid' }),
      it = t.get === 1 ? 'it' : 'them',
      fix = (k, x) => {
        d.fix[k] = Object.assign({}, d.fix[k], x);
        redo();
      };
    say.append(
      h(
        'h2',
        null,
        v.go === 'wait'
          ? 'Still needs a price'
          : v.go === 'shelf'
            ? 'It’s all here'
            : v.go === 'yes'
              ? 'Yes, bring ' + it + ' in'
              : 'Your call',
        t.total ? ': ' + money(t.total) + ' plus tax' : '',
      ),
    );
    v.unknown.forEach(x =>
      say.append(
        h(
          'p',
          { class: 'small' },
          h('b', null, x.title + ': '),
          x.needs === 'price' ? 'type its price above.' : 'type what it would cost us above.',
        ),
      ),
    );
    if (isMgr()) {
      v.under.forEach(x => {
        const at = d.fix[x.key] && d.fix[x.key].cover;
        say.append(
          h(
            'div',
            null,
            h(
              'p',
              null,
              h('b', null, x.title + ': '),
              'misses ' + pct(v.target) + '. The best we can do is ' + money(x.cost) + ' from ' + x.from + '.',
            ),
            h(
              'div',
              { class: 'seg', role: 'group', 'aria-label': 'What to charge for ' + x.title },
              h(
                'button',
                { type: 'button', 'aria-pressed': String(!at), onclick: () => fix(x.key, { cover: false }) },
                'Charge ' + money(x.holds) + ', keep ' + pct(v.target),
              ),
              h(
                'button',
                { type: 'button', 'aria-pressed': String(!!at), onclick: () => fix(x.key, { cover: true }) },
                'Charge ' + money(x.list) + ', keep ' + pct(x.cover),
              ),
              h('button', { type: 'button', onclick: () => fix(x.key, { off: true }) }, 'Don’t bring it in'),
            ),
          ),
        );
      });
      if (v.under.length && r.usedOk == null && kind() === 'book')
        say.append(h('p', { class: 'small' }, 'A used copy may cost less. Ask if they would take one.'));
      if (t.margin != null)
        say.append(
          h(
            'p',
            { class: 'small muted' },
            'Costs us ' +
              money(t.cost) +
              ', ' +
              pct(t.margin) +
              ' margin' +
              (v.under.length ? '.' : ', which meets your ' + pct(v.target) + '.'),
          ),
        );
    }
    v.late.forEach(x =>
      say.append(
        h(
          'p',
          null,
          h('b', null, x.title),
          ' gets here about ' + day(x.at) + ', after they need it. Tell them before they say yes.',
        ),
      ),
    );
    if (t.pull)
      say.append(
        h(
          'p',
          { class: 'small' },
          'Pull ' + t.pull + ' from the shelf and ring ' + (t.pull === 1 ? 'it' : 'them') + ' up now.',
        ),
      );
    const own = ownCopies();
    const ownCost = isMgr() && own.every(x => x.cost) ? ', ' + money(own.reduce((a, x) => a + x.qty * x.cost, 0)) : '';
    if (own.length)
      say.append(
        h(
          'p',
          null,
          h('b', null, 'For our shelf: '),
          own.map(x => x.qty + ' × ' + x.title + (x.ven ? ' from ' + x.ven : '')).join(', ') +
            ownCost +
            '. Not on their bill.',
        ),
        SE.mayBuy() ? h('div', { class: 'row' }, btn('No customer order, just these for us', justOurs)) : '',
      );
    if (ans.say) say.append(h('p', { class: 'fastsay' }, '“' + ans.say + '”'));
    if (!t.get) {
      if (t.pull) say.append(h('div', { class: 'row' }, toTill(!!ans.finding || v.go === 'wait')));
      return say;
    }
    // The customer's OK on a used copy: which condition, and that they said yes to it
    if (v.used.length) {
      const ok = h('input', { type: 'checkbox', checked: d.condOk });
      ok.addEventListener('change', () => {
        d.condOk = ok.checked;
        redo();
      });
      say.append(
        choice(
          'Condition of the used copy',
          COND.map(c => [c, c]),
          d.cond,
          c => {
            d.cond = c;
            redo();
          },
        ),
        h('label', { class: 'checkrow' }, ok, 'They said this condition is OK'),
      );
    }
    const wait = v.go === 'wait' || !!ans.finding || (v.used.length > 0 && !(d.condOk && d.cond));
    say.append(
      h('p', { class: 'small' }, WB.STATEMENT.all),
      h(
        'div',
        { class: 'row' },
        toTill(wait),
        t.pull ? null : toPhone(wait),
        h(
          'button',
          { class: 'btn', type: 'button', disabled: wait, onclick: () => yes() },
          SE.mayBuy() ? 'OK: save it and order it' : 'Not paying now: save the order',
        ),
        btn(
          'They said no',
          () => {
            d.no = !d.no;
            redo();
          },
          'btn ghost',
        ),
      ),
    );
    if (v.used.length && wait && v.go !== 'wait')
      say.append(h('p', { class: 'small muted' }, 'Pick the condition and get their OK first.'));
    if (d.no)
      say.append(
        h(
          'div',
          { class: 'seg', role: 'group', 'aria-label': 'Why they said no' },
          Object.entries(WB.REASONS).map(([k, t]) => h('button', { type: 'button', onclick: () => keep(k) }, t)),
        ),
      );
    return say;
  }

  // Copies for the store itself, ordered along with the customer's: [{title, isbn, qty, ven, cost, ch}]
  const itemOf = l => r.items.find(i => i.sure && (i.isbn ? i.isbn === l.isbn : i.title === l.said));
  const ownCopies = () =>
    ans.lines
      .map(l => {
        const i = itemOf(l),
          p = l.pick && !l.pick.used ? l.pick : null;
        return i && i.stock
          ? {
              title: l.title || l.ask,
              isbn: l.isbn || '',
              qty: i.stock,
              ven: p ? p.t : '',
              cost: p ? p.cost : 0,
              ch: p ? p.id : '',
            }
          : null;
      })
      .filter(Boolean);
  // They wait on the running order list, tied to the customer's order when they go to the same seller
  function addOurs(own, grp) {
    const LU = LO.ui;
    if (!own.length || !LU || !LU.Q) return [];
    const made = own.map(x => ({
      id: uid(),
      at: today(),
      by: A.me(),
      isbn: x.isbn,
      title: x.title,
      qty: x.qty,
      forWho: '',
      ch: SE.sellerOf(x.ven, x.isbn) || (LO.preferred ? LO.preferred(x.isbn, '', LU.set()) : undefined),
      src: 'For the shelf, heard at the counter',
      status: '',
      note: '',
      cost: x.cost || null,
      ven: x.ven,
      with: grp || '',
    }));
    LU.Q().push(...made);
    A.save();
    return made;
  }
  function justOurs() {
    const own = addOurs(ownCopies(), '');
    if (!own.length) return;
    clear();
    toast('On the running order list: ' + own.map(x => x.qty + ' × ' + x.title).join(', '), { mood: 'happy' });
    A.route();
  }

  function row(l, redo) {
    const put = x => {
        const was = d.fix[l.key] || {};
        d.fix[l.key] = Object.assign({}, was, x, x.typed ? { typed: Object.assign({}, was.typed, x.typed) } : {});
        redo();
      },
      p = l.pick;
    const bits = [];
    if (l.shelf) bits.push(l.order ? l.shelf + ' on the shelf' : 'On the shelf (' + l.have + ' here)');
    if (l.order)
      bits.push(
        l.state === 'price'
          ? 'Needs the ' + (kind() === 'book' ? 'cover ' : '') + 'price'
          : l.state === 'cost'
            ? 'Needs our cost'
            : 'Order ' +
              (l.shelf ? l.order + ' ' : '') +
              'from ' +
              p.t +
              ', costs us ' +
              money(p.cost) +
              ' (' +
              Math.round(p.margin * 100) +
              '% at cover price), here about ' +
              day(p.at) +
              (p.fit === 'late' ? ', TOO LATE' : ''),
      );
    else if (l.lastCost) bits.push('cost us ' + money(l.lastCost));
    if (l.raised) bits.push(money(l.raised) + ' over the cover price to keep the margin');
    const box = h(
      'details',
      { class: 'item', open: d.open === l.key || l.state !== 'ok' || (!d.shut && ans.lines.length === 1) },
      h(
        'summary',
        null,
        h(
          'b',
          null,
          (l.state === 'ok' ? money(l.price) : '?') + ' · ' + (l.title || l.ask) + (l.qty > 1 ? ' × ' + l.qty : ''),
        ),
        h('br'),
        h('span', { class: 'small' }, bits.concat(l.notes).join(' · ')),
      ),
    );
    box.addEventListener('toggle', () => {
      if (box.open) d.open = l.key;
      else d.shut = true;
      if (box.open) return;
      if (d.open === l.key) d.open = '';
    });
    const num = (label, val, on, step) => {
      const i = h('input', {
        type: 'number',
        min: '0',
        step: step || '0.01',
        value: val || '',
        style: 'max-width:8rem',
      });
      i.addEventListener('change', () => on(+i.value || 0));
      return h('label', { class: 'f small' }, label, i);
    };
    const edit = h(
      'div',
      { class: 'row' },
      num('How many', l.qty, n => put({ qty: n }), '1'),
      SE.mayBuy() && itemOf(l)
        ? num(
            'Extra for our shelf',
            itemOf(l).stock,
            n => {
              d.shelf[L.keyOf(itemOf(l))] = Math.min(99, Math.round(n));
              redo();
            },
            '1',
          )
        : null,
      l.shelf && l.list
        ? null
        : num(kind() === 'book' ? 'Cover price' : 'Price', l.list, n => {
            if (n) SE.remember(Object.assign({}, l, { list: n }), {});
            put({ list: n });
          }),
    );
    if (!l.isbn && kind() === 'book') {
      const i = h('input', { type: 'text', inputmode: 'numeric', maxlength: '20', style: 'max-width:11rem' });
      i.addEventListener('change', () =>
        LO.isbn13(i.value) ? put({ isbn: i.value }) : toast('That ISBN doesn’t check out. Look at the numbers again.'),
      );
      edit.append(h('label', { class: 'f small' }, 'ISBN', i));
    }
    box.append(
      edit,
      l.order && l.options.length ? SE.board(l, LO.marginOf({}, site()).target, put, redo) : '',
      h(
        'div',
        { class: 'row' },
        l.shelf ? btn('It isn’t on the shelf: order it', () => put({ orderAll: true })) : null,
        !l.shelf && l.have ? btn('Found it on the shelf', () => put({ orderAll: false })) : null,
        l.raised ? btn('Charge the cover price, ' + money(l.list), () => put({ cover: true })) : null,
        btn('Take it off', () => put({ off: true })),
      ),
    );
    return box;
  }

  // ---------- their yes, or their no ----------
  // The order as "Take a customer order" (#/neworder, customer-order.js) wants it: filled in there, read back, then saved.
  function draft() {
    const items = ans.lines
      .filter(l => l.state === 'ok')
      .flatMap(l => {
        const used = !!(l.pick && l.pick.used),
          one = {
            item: (l.title || l.ask) + (l.isbn ? ' (' + l.isbn + ')' : '') + (used ? ', used' : ''),
            price: l.price,
            key: l.key,
          };
        return [
          l.order
            ? Object.assign(
                {
                  qty: l.order,
                  ven: l.pick.t,
                  cost: l.pick.cost,
                  ship: l.pick.ship || 0,
                  due: l.pick.at,
                  dep: l.deposit,
                  cond: used ? d.cond : 'New',
                  shelf: false,
                },
                one,
              )
            : null,
          l.shelf ? Object.assign({ qty: l.shelf, shelf: true }, one) : null,
        ].filter(Boolean);
      });
    return {
      n: r.who.name,
      contact: r.contact || '',
      needBy: r.needBy || '',
      norush: !!r.norush,
      usedOk: r.usedOk === true,
      why: r.why,
      pay: r.paid === 'later' ? '' : r.paid,
      dep: r.dep || 0,
      items,
      collects: r.items.filter(i => i.sure && (i.have || []).length).map(i => ({ s: i.title, have: i.have })),
    };
  }
  function missing() {
    if (!r.who.name) return 'Add their name first, so you know who it’s for';
    if (!r.contact) return 'Add a phone or email first, so you can tell them it’s in';
    if (!r.needBy && !r.norush) return 'Ask when they need it, or tap No rush';
    return '';
  }
  // Ready to pay: it waits in Customer order on the store's iPad. A sale straight off the shelf needs no name.
  const wantsDoc = () => {
    const s = S();
    if (!s.wants || !Array.isArray(s.wants.list)) s.wants = { list: [] };
    return s.wants;
  };
  const toTill = off =>
    h(
      'button',
      { class: 'btn', type: 'button', disabled: off, onclick: e => send(e.currentTarget) },
      'Send to the register',
    );
  function send(b, meant) {
    const no = ans.totals.get ? missing() : '';
    if (no) return toast(no);
    const CO = window.SSCustomerOrder,
      x = draft(),
      dup = meant || !CO || !CO.already ? [] : CO.already(x);
    if (dup.length) return askFirst(x, dup, () => send(b, true), b);
    const w = wantsDoc();
    w.till = (w.till || []).concat(
      FO.tillEntry(L.asks(r), ans, {
        id: 't' + uid(),
        at: new Date().toISOString(),
        by: A.me(),
        site: S().site,
        name: r.who.name,
        contact: r.contact,
        norush: r.norush,
        cond: ans.lines.some(l => l.order && l.pick && l.pick.used) ? d.cond : '',
        why: r.why,
        paid: r.paid,
        fix: d.fix,
      }),
    );
    A.save();
    clear();
    toast(
      offline() || missed
        ? 'Kept on this phone. It goes to the register when the internet is back.'
        : 'Sent. On the store iPad, open Customer order and tap the name.',
      { mood: 'happy' },
    );
    A.route();
  }
  // Or they pay on their own phone: the finished order goes to Shopify, and the code to pay it shows here (paylink.js).
  // The link comes first and the order is saved after, so a link that can't be made leaves nothing half done.
  const toPhone = off => {
    const PL = window.SSPayLink,
      part = r.paid === 'part',
      t = ans.totals;
    if (!PL || !window.SSCustomerOrder) return null;
    return h(
      'button',
      { class: 'btn', type: 'button', disabled: off, onclick: e => payByPhone(!part, e.currentTarget) },
      'Pay on their phone: ' + (part ? money(t.deposit) + ' deposit' : money(t.total) + ' plus tax'),
    );
  };
  // meant: they already have this book coming, and said yes to another copy
  async function payByPhone(full, b, meant) {
    const no = missing();
    if (no) return toast(no);
    const x = draft(),
      CO = window.SSCustomerOrder,
      dup = meant || !CO.already ? [] : CO.already(x);
    if (dup.length) return askFirst(x, dup, () => payByPhone(full, b, true), b);
    const own = ownCopies(),
      now = talkNo;
    b.disabled = true;
    const link = await window.SSPayLink.make(x, full);
    if (now !== talkNo || !b.isConnected) {
      if (link.id) window.SSPayLink.drop(link.id); // the order changed or was cleared meanwhile: this link is for an old one
      if (now === talkNo) toast('The order changed. Tap Pay on their phone again.');
      return;
    }
    if (link.error) {
      b.disabled = false;
      return toast(link.error);
    }
    done = window.SSCustomerOrder.save(x);
    window.SSPayLink.attach(done.orders, link);
    if (SE.mayBuy()) addOurs(own, done.orders[0] && done.orders[0].grp);
    clear();
    A.route();
    window.scrollTo(0, 0);
  }
  // Before a link is made or it goes to the register: the first order, and do they want another? A change to the order redraws this away.
  function askFirst(x, dup, go, b) {
    const row = b.closest('.row'),
      card = window.SSCustomerOrder.askTwice(
        dup,
        x.items.length,
        () => {
          card.remove();
          go();
        },
        bad => {
          bad.forEach(i => {
            const k = x.items[i].key;
            d.fix[k] = Object.assign({}, d.fix[k], { off: true });
          });
          A.route();
        },
      );
    if (row.nextSibling && row.nextSibling.matches && row.nextSibling.matches('.card.warn')) row.nextSibling.remove();
    row.after(card);
    card.scrollIntoView({ block: 'center' });
    card.focus({ preventScroll: true });
  }
  // What is still waiting there, so a sent order is never out of sight
  function tillCard() {
    const list = FO.tillOpen(S().wants, S().site);
    if (!list.length) return null;
    return h(
      'div',
      { class: 'card grid' },
      h('h2', null, 'Waiting at the register'),
      h('p', { class: 'small' }, 'On the store iPad, open Customer order and tap the name.'),
      list.map(x =>
        h(
          'div',
          { class: 'row' },
          h(
            'span',
            null,
            h('b', null, x.name || 'No name'),
            ', ' +
              x.count +
              (x.count === 1 ? ' item, ' : ' items, ') +
              money(x.total) +
              ', sent ' +
              new Date(x.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }),
          ),
          btn('Take it back', () => {
            FO.tillDone(wantsDoc(), x.id, '', new Date().toISOString());
            A.save();
            toast('Taken off the register');
            A.route();
          }),
        ),
      ),
    );
  }
  function yes() {
    const no = missing();
    if (no) return toast(no);
    const CO = window.SSCustomerOrder;
    // nothing paid yet and nothing left to ask: saved in this one tap, and the order to the seller is ready below
    // (a book they already have coming goes to the filled-in form instead, which shows the first order and asks)
    if (CO && CO.save && r.paid !== 'part' && r.paid !== 'full' && !CO.already(draft()).length) {
      const own = ownCopies();
      done = CO.save(draft());
      if (SE.mayBuy()) addOurs(own, done.orders[0] && done.orders[0].grp);
      clear();
      toast('Saved for ' + done.c.n, { mood: 'happy' });
      A.route();
      return window.scrollTo(0, 0);
    }
    if (CO && CO.start) {
      const x = draft();
      clear();
      return window.SSCustomerOrder.start(x);
    }
    keep('');
  }
  // Without that screen, or when they said no: the shared list the owner approves and orders from
  function keep(why) {
    const s = S(),
      w = wantsDoc();
    const base = { site: s.site, at: new Date().toISOString(), by: A.me(), via: 'listen', said: ans.say, group: uid() };
    const add = FO.wants(ans, { name: r.who.name, contact: r.contact }, base, uid);
    add.forEach(x => {
      if (x.pick && x.pick.used) x.pick.cond = d.cond;
      if (r.why) x.note = r.why;
      if (why) Object.assign(x, { status: 'declined', why });
    });
    w.list.unshift(...add);
    A.save();
    clear();
    toast(
      why ? 'Noted: ' + WB.REASONS[why] : isMgr() ? 'Saved. Approve it here to order.' : 'Sent to the owner for an OK',
      { mood: why ? 'worried' : 'happy' },
    );
    if (why) A.route();
    else A.go('wantbook');
  }

  A.register({
    id: 'fast',
    name: 'Listen for an order',
    what: 'One button at the counter: it listens while a customer talks, picks out the order, and checks stock, the cheapest source, your margin and the arrival day in one go. Tells you what to ask before they leave. Works without AI.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: { fast: { t: 'Listen for an order', ic: '🎤', render: view, area: 'stock', group: 'Ordering' } },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      fast: 'Tap Listen when an order looks likely and talk like you always do. Bold questions still need an answer before they leave. Only things they asked for are added; the rest wait under “Also heard” for a tap.',
    });
})();
