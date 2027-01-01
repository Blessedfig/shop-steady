// Tax records: the things owners forget until tax time.
//   - Mileage log (what the IRS asks for: date, where, business purpose, miles), with saved places for one tap.
//   - Receipts with a photo, in the same expense list the Expenses screen uses.
//   - Write-offs of stock: damaged, stolen, expired, donated or given away, at cost.
//   - Anything else for the books (cash paid out, a home-office change, a question for the accountant).
// Staff can log from the store-mode screen during a shift; a manager or owner approves before it counts.
// Year-end summary and a QuickBooks-ready file. This is record keeping, not tax advice: the accountant decides.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, download, toCsv, money, isoDay, uid } = A;
  const S = () => A.state();
  const MGR = ['manager', 'owner'];
  const isMgr = () => MGR.includes(S().tier);
  // Write-offs and giveaways, grouped by how an accountant usually treats them. Managers and owners only.
  //   group: promo = advertising and promotion (at cost), charity = charitable gift (at cost, keep the letter),
  //          loss = inventory loss (usually through cost of goods sold), sales = discounts (lower sales, not an expense),
  //          giftcard = donated gift cards (no cost until redeemed; track what is still out).
  const REASONS = {
    promo: { l: 'Free samples, candy or promo items', g: 'promo' },
    sponsor: { l: 'Event sponsorship (store named or shown)', g: 'promo' },
    raffle: { l: 'Raffle basket or prize for an event', g: 'promo' },
    charity: { l: 'Donation to a charity, school or library', g: 'charity' },
    giftcard: { l: 'Gift card donated (event, raffle, charity)', g: 'giftcard' },
    discount: { l: 'Discount or comp for a customer', g: 'sales' },
    damaged: { l: 'Damaged', g: 'loss' },
    stolen: { l: 'Stolen or missing', g: 'loss' },
    expired: { l: 'Expired or spoiled', g: 'loss' },
    used: { l: 'Used in the store', g: 'loss' },
    donated: { l: 'Donated (older entry)', g: 'charity' },
    giveaway: { l: 'Given away (older entry)', g: 'promo' },
  };
  const GROUPS = {
    promo: 'Advertising and promotion (at cost)',
    charity: 'Charitable donations (at cost)',
    loss: 'Inventory losses (at cost)',
    sales: 'Discounts and comps (retail value, reduces sales)',
    giftcard: 'Gift cards donated (face value still out)',
  };
  const rl = k => (REASONS[k] || { l: k }).l;
  const canWriteOff = () => MGR.includes(actorTier()); // write-offs, giveaways and trips: store manager or owner only
  const OTHER = {
    cashout: 'Cash paid out of the drawer',
    homeoffice: 'Home office or home storage',
    question: 'Question for the accountant',
    other: 'Something else for the books',
  };

  // The rate for a year comes from one place (books.js A.mileRate: the IRS table, or the owner's own rate for that year).
  const rateOf = y => (A.mileRate ? A.mileRate(y) : T().rate);
  const rateSays = y => (A.mileRateText ? A.mileRateText(y) : rateTxt(rateOf(y)));
  const worth = (trips, y) => (A.mileValue ? A.mileValue(trips) : trips.reduce((a, x) => a + x.mi, 0) * rateOf(y));
  // 72.5 cents shows as "72.5¢", not a rounded "$0.73" (an accountant checks the rate against the IRS notice).
  const rateTxt = r => +(r * 100).toFixed(1) + '¢';
  function T() {
    const s = S();
    s.tax = s.tax || {
      trips: [],
      writeoffs: [],
      notes: [],
      places: [],
      rate: 0.7,
      rateYear: 2025,
      vehicle: '',
      office: { sqft: 0, method: 'simplified' },
    };
    const t = s.tax;
    ['trips', 'writeoffs', 'notes', 'places'].forEach(k => (t[k] = t[k] || []));
    t.office = t.office || { sqft: 0, method: 'simplified' }; // wave 9: a saved opening day alone made tax {opened}
    // Trips have their own shared area ('trips') that only a store manager or the owner can read (supabase/private-areas.sql).
    // Older copies kept them in tax.trips; a manager's or owner's device moves them over. Staff devices leave them alone.
    // Receipts and write-offs logged on a login below manager wait here the same way (handIn).
    if (!A.myRole || MGR.includes(A.myRole))
      ['trips', 'writeoffs', 'exp'].forEach(k => {
        const to = (s[k] = s[k] || []);
        if (!Array.isArray(t[k]) || !t[k].length) return;
        const ids = new Set(to.map(x => x.id));
        t[k].forEach(
          x => ids.has(x.id) || to.push(x.status === 'ok' && A.sb ? Object.assign({}, x, { status: 'pending' }) : x),
        );
        t[k] = [];
      });
    ['trips', 'writeoffs', 'exp'].forEach(k => (s[k] = s[k] || []));
    if (!t.places.length)
      t.places = [
        { n: 'Post office', mi: 2 },
        { n: 'Bank', mi: 2 },
        { n: 'Office supply store', mi: 6 },
      ];
    return t;
  }
  const here = list => list.filter(x => x.site === S().site);
  const who = () => A.me();
  // In store mode the person who tapped in counts, not the device's view: their entries wait for a manager unless they are one.
  const actorTier = () => {
    const k = S().kioskWho;
    if (!k) return S().tier;
    return A.levelOf(k);
  };
  // A login below manager can't save to the store's expenses, trips and write-offs (supabase/private-areas.sql), whoever
  // tapped in. What it logs goes to the shared "tax" area, and a manager's device brings it in (T above) to be checked.
  const low = () => A.lowLogin();
  const status = () => (!low() && MGR.includes(actorTier()) ? 'ok' : 'pending');
  const handIn = (k, x) => {
    if (!low()) return S()[k].push(x);
    const t = T();
    (t[k] = t[k] || []).push(x);
  };

  // ---------- receipt photos live in IndexedDB (too big for the main saved state) ----------
  const PH = {
    db: null,
    open() {
      return (
        this.db ||
        (this.db = new Promise((ok, no) => {
          try {
            const r = indexedDB.open('shop-steady-photos', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('p');
            r.onsuccess = () => ok(r.result);
            r.onerror = () => no(r.error);
          } catch (e) {
            no(e);
          }
        }))
      );
    },
    async put(id, data) {
      const db = await this.open();
      return new Promise((ok, no) => {
        const t = db.transaction('p', 'readwrite');
        t.objectStore('p').put(data, id);
        t.oncomplete = ok;
        t.onerror = () => no(t.error);
      });
    },
    async local(id) {
      const db = await this.open();
      return new Promise(ok => {
        const q = db.transaction('p').objectStore('p').get(id);
        q.onsuccess = () => ok(q.result);
        q.onerror = () => ok(null);
      });
    },
    // this device first, then the shared copy (supabase/photos.sql), so a photo taken on the phone shows on the tablet
    async get(id) {
      const d = await this.local(id);
      if (d || A.demo || !A.sb || !id) return d;
      try {
        const r = await A.sb.from('app_photos').select('data').eq('id', String(id)).maybeSingle();
        if (r.data && r.data.data) {
          this.cache(id, r.data.data);
          return r.data.data;
        }
      } catch (e) {}
      return null;
    },
    async cache(id, data) {
      try {
        const db = await this.open();
        db.transaction('p', 'readwrite').objectStore('p').put(data, id);
      } catch (e) {}
    },
  };
  // Every photo also goes to the shared copy. Until it is there its id waits in a list on this device (it survives a
  // reload or sign-out) and is sent again after each sync, so a photo taken with no wifi isn't stuck on one phone.
  const PQ = 'shop-steady-photoq';
  const queue = () => {
    try {
      return JSON.parse(localStorage.getItem(PQ) || '[]') || [];
    } catch (e) {
      return [];
    }
  };
  const setQueue = q => {
    try {
      localStorage.setItem(PQ, JSON.stringify(q));
    } catch (e) {}
  };
  let pumping = false;
  A.photoQueue = {
    waiting: () => queue().length,
    async pump() {
      if (pumping || A.demo || !A.sb || !A.myEmail) return;
      pumping = true;
      try {
        for (const id of queue()) {
          const data = await PH.local(id);
          if (data) {
            const r = await A.sb
              .from('app_photos')
              .upsert({ id: String(id), data }, { onConflict: 'id', ignoreDuplicates: true });
            if (r.error) {
              if (/relation|app_photos|schema cache/i.test(r.error.message || '')) break; // photos.sql not run yet: they stay here
              if (/fetch|network|load failed/i.test(r.error.message || '')) break;
              continue;
            }
          }
          setQueue(queue().filter(x => x !== id));
        }
      } finally {
        pumping = false;
      }
    },
  };
  const put0 = PH.put.bind(PH);
  PH.put = async (id, data) => {
    await put0(id, data);
    if (!A.demo) {
      const q = queue();
      if (!q.includes(id)) {
        q.push(id);
        setQueue(q);
      }
      setTimeout(() => A.photoQueue.pump(), 50);
    }
  };
  A.photos = PH;
  // camera on a phone or tablet, photo picker on a computer; null if cancelled (scan.js)
  function takePhoto() {
    return A.scanner.photo({ max: 1400, quality: 0.75 });
  }
  const viewPhoto = async (id, x) => {
    let d = await PH.get(id);
    if (!d && A.receiptStore && x) {
      try {
        d = await A.receiptStore.get(x);
      } catch (e) {}
    }
    if (!d) return toast('That photo is only on the device that took it');
    const w = window.open();
    if (w) {
      w.document.title = 'Receipt';
      const im = w.document.createElement('img');
      im.src = d;
      im.style.maxWidth = '100%';
      w.document.body.append(im);
    }
  };

  // ---------- the quick log forms (used on the Log it screen and in store mode) ----------
  function forms(onDone) {
    const t = T(),
      box = h('div', { class: 'grid' });
    const mgr = canWriteOff();
    const tabs = (mgr ? [['trip', '🚗 Trip']] : [])
      .concat([['receipt', '🧾 Receipt']])
      .concat(mgr ? [['writeoff', '🎁 Write-off or giveaway']] : [])
      .concat([['other', '📝 Other']]);
    let cur = tabs[0][0];
    const bar = h('div', { class: 'row', role: 'tablist' }),
      body = h('div');
    const draw = () => {
      bar.replaceChildren(
        ...tabs.map(([k, l]) =>
          h(
            'button',
            {
              class: 'btn sm ' + (k === cur ? '' : 'quiet'),
              type: 'button',
              role: 'tab',
              'aria-selected': String(k === cur),
              onclick: () => {
                cur = k;
                draw();
              },
            },
            l,
          ),
        ),
      );
      body.replaceChildren({ trip, receipt, writeoff, other }[cur]());
    };
    const done = msg => {
      A.save();
      toast(msg + (status() === 'ok' ? '' : ' A manager will check it.'));
      onDone ? onDone() : A.route();
    };

    function trip() {
      if (!canWriteOff()) return h('p', { class: 'muted' }, 'Only a store manager or the owner logs trips.');
      const f = h(
        'form',
        { class: 'grid' },
        h(
          'p',
          { class: 'small muted' },
          'Driving for the business: bank, post office, picking up stock, ' +
            (A.words().isBook ? 'a book fair' : 'a trade show') +
            '. Not your commute from home to the store.',
        ),
        h(
          'div',
          { class: 'row' },
          t.places.map(p =>
            h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () => {
                  f.to.value = p.n;
                  f.mi.value = p.mi;
                  f.why.focus();
                },
              },
              p.n + ' · ' + p.mi + ' mi',
            ),
          ),
        ),
        h(
          'label',
          { class: 'f' },
          'Date',
          h('input', { type: 'date', name: 'date', value: isoDay(new Date()), required: true }),
        ),
        h(
          'label',
          { class: 'f' },
          'Where to',
          h('input', { type: 'text', name: 'to', maxlength: '80', required: true }),
        ),
        h(
          'label',
          { class: 'f' },
          'Business purpose',
          h('input', {
            type: 'text',
            name: 'why',
            maxlength: '120',
            required: true,
            placeholder: 'e.g. Deposit and mail special orders',
          }),
        ),
        h(
          'label',
          { class: 'f' },
          'Miles (one way)',
          h('input', { type: 'number', name: 'mi', step: '0.1', min: '0.1', required: true }),
        ),
        h(
          'label',
          { class: 'checkrow' },
          h('input', { type: 'checkbox', name: 'rt', checked: true }),
          'Round trip (doubles the miles)',
        ),
        h(
          'label',
          { class: 'checkrow' },
          h('input', { type: 'checkbox', name: 'save' }),
          'Save this place for one tap next time',
        ),
        h('button', { class: 'btn', type: 'submit' }, 'Log trip'),
      );
      f.addEventListener('submit', e => {
        e.preventDefault();
        A.timing && A.timing.unit(1);
        const d = new FormData(f),
          mi = +d.get('mi') * (d.get('rt') ? 2 : 1),
          to = String(d.get('to')).trim();
        handIn('trips', {
          id: uid(),
          site: S().site,
          date: String(d.get('date')),
          to,
          why: String(d.get('why')).trim(),
          mi: Math.round(mi * 10) / 10,
          by: who(),
          status: status(),
        });
        if (d.get('save') && !t.places.some(p => p.n.toLowerCase() === to.toLowerCase()))
          t.places.push({ n: to, mi: +d.get('mi') });
        done('Trip logged: ' + Math.round(mi * 10) / 10 + ' miles.');
      });
      return f;
    }

    function receipt() {
      let photo = null;
      const pv = h('p', { class: 'small muted' }, 'No photo yet.');
      const f = h(
        'form',
        { class: 'grid' },
        h(
          'button',
          {
            class: 'btn ghost',
            type: 'button',
            onclick: async () => {
              photo = await takePhoto();
              pv.textContent = photo ? '✓ Photo added' : 'No photo yet.';
              if (rr && photo) rr.read(photo);
            },
          },
          '📷 Photo of the receipt',
        ),
        pv,
        h(
          'p',
          { class: 'small muted' },
          // Dec 27 (a04): promise the reading only when it is on (the same test as receiptread.js)
          A.demo || !A.ai || A.ai.ready()
            ? 'Take the photo first: the app reads it and fills in the rest for you to check.'
            : 'The photo is kept as proof. Type the rest below.',
        ),
        h(
          'label',
          { class: 'f' },
          'Date',
          h('input', { type: 'date', name: 'date', value: isoDay(new Date()), required: true }),
        ),
        h(
          'label',
          { class: 'f' },
          'Paid to',
          h('input', { type: 'text', name: 'payee', maxlength: '80', required: true, placeholder: 'Store or company' }),
        ),
        h(
          'label',
          { class: 'f' },
          'Category',
          h(
            'select',
            { name: 'cat' },
            A.D.EXP_CATS.map(c => h('option', null, c)),
          ),
        ),
        h(
          'label',
          { class: 'f' },
          'Amount ($)',
          h('input', { type: 'number', name: 'amt', step: '0.01', min: '0', required: true }),
        ),
        h(
          'label',
          { class: 'f' },
          'Paid with',
          h(
            'select',
            { name: 'pay' },
            ['Business card', 'Business account', 'Cash from the drawer', 'My own money (pay me back)'].map(x =>
              h('option', null, x),
            ),
          ),
        ),
        h('label', { class: 'f' }, 'What it was for', h('input', { type: 'text', name: 'note', maxlength: '120' })),
        h(
          'p',
          { class: 'small muted' },
          'Meals: write who you met and the business reason. Usually only half of a business meal counts.',
        ),
        h('button', { class: 'btn', type: 'submit' }, 'Save receipt'),
      );
      // reads the photo into the fields (receiptread.js); the person checks and saves
      const rr = A.receiptReader
        ? A.receiptReader.attach({
            form: f,
            date: f.date,
            payee: f.payee,
            amt: f.amt,
            cat: f.cat,
            note: f.note,
            list: () => S().exp,
            hasPhoto: () => !!photo,
          })
        : null;
      if (rr) f.insertBefore(rr.box, f.lastChild);
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const d = new FormData(f),
          id = uid();
        A.timing && A.timing.unit(1);
        let rid = null;
        if (photo) {
          try {
            await PH.put(id, photo);
            rid = id;
          } catch (err) {
            toast('The photo could not be saved on this device');
          }
        }
        const x = {
          id,
          site: S().site,
          date: String(d.get('date')),
          cat: String(d.get('cat')),
          amt: +d.get('amt'),
          note: String(d.get('note') || ''),
          payee: String(d.get('payee')).trim(),
          pay: String(d.get('pay')),
          receipt: rid,
          by: who(),
          status: status(),
        };
        if (rr) {
          rr.extras(x);
          rr.record(x);
        }
        handIn('exp', x);
        // signed in as a manager or owner: also keep the photo in the store's receipts (so it isn't only on this phone)
        if (photo && A.receiptStore && !A.demo && A.sb && !low() && MGR.includes(actorTier())) {
          try {
            await A.receiptStore.save(x, photo);
            x.cloud = true;
          } catch (err) {
            /* stays on this device */
          }
        }
        done('Receipt saved.');
      });
      return f;
    }

    function writeoff() {
      if (!canWriteOff())
        return h('p', { class: 'muted' }, 'Only a store manager or the owner records write-offs and giveaways.');
      let photo = null;
      const pv = h('span', { class: 'small muted' }, '');
      const f = h(
        'form',
        { class: 'grid' },
        h(
          'p',
          { class: 'small muted' },
          'Anything that leaves without a full sale: candy and samples, raffle baskets, gift cards for events, donations, discounts, damaged or stolen stock. Record it the day it happens.',
        ),
        h(
          'label',
          { class: 'f' },
          'Date',
          h('input', { type: 'date', name: 'date', value: isoDay(new Date()), required: true }),
        ),
        h(
          'label',
          { class: 'f' },
          'What happened',
          h(
            'select',
            { name: 'why', onchange: () => show() },
            Object.entries(REASONS)
              .filter(([k]) => k !== 'donated' && k !== 'giveaway')
              .map(([k, r]) => h('option', { value: k }, r.l)),
          ),
        ),
        h(
          'label',
          { class: 'f' },
          'Item or items',
          h('input', {
            type: 'text',
            name: 'item',
            maxlength: '160',
            required: true,
            placeholder: 'e.g. Fig candy bags, 3 novels and a mug',
          }),
        ),
        h(
          'label',
          { class: 'f qty' },
          'How many',
          h('input', { type: 'number', name: 'qty', min: '1', value: '1', required: true }),
        ),
        h(
          'label',
          { class: 'f cost' },
          'Cost each ($, what you paid)',
          h('input', { type: 'number', name: 'cost', step: '0.01', min: '0' }),
        ),
        h(
          'label',
          { class: 'f retail' },
          'Retail value each ($, optional)',
          h('input', { type: 'number', name: 'retail', step: '0.01', min: '0' }),
        ),
        h(
          'label',
          { class: 'f gc', hidden: true },
          'Gift card amount ($)',
          h('input', { type: 'number', name: 'face', step: '0.01', min: '0' }),
        ),
        h(
          'label',
          { class: 'f to' },
          'Given to or event',
          h('input', { type: 'text', name: 'to', maxlength: '100', placeholder: 'Charity, school, event or customer' }),
        ),
        h(
          'label',
          { class: 'checkrow c501', hidden: true },
          h('input', { type: 'checkbox', name: 'c501' }),
          'They are a registered charity (501(c)(3)) and gave a receipt or letter',
        ),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: async () => {
                photo = await takePhoto();
                pv.textContent = photo ? '✓ Photo added' : '';
              },
            },
            '📷 Photo (letter, receipt or the items)',
          ),
          pv,
        ),
        h(
          'label',
          { class: 'checkrow' },
          h('input', { type: 'checkbox', name: 'stock', checked: true }),
          'It came out of stock (lower the count in Shopify)',
        ),
        h('p', { class: 'small muted tip' }, ''),
        h('button', { class: 'btn', type: 'submit' }, 'Save'),
      );
      const TIPS = {
        promo: 'Usually advertising: what it cost you.',
        sponsor: 'Usually advertising when the store is named or shown. Keep a photo of the sign or program.',
        raffle: 'Advertising if it promotes the store; a donation if it goes to a charity. Note which.',
        charity:
          'For stock given to a charity, the deduction is usually what it cost you. Keep their letter or receipt.',
        giftcard: 'A donated gift card costs nothing until someone uses it. Track it here; it shows as still out.',
        discount: 'A discount lowers the sale; it is not an expense. Ring it in the register too so sales are right.',
        damaged: 'Usually goes through cost of goods sold. Lower the Shopify count.',
        stolen: 'Usually goes through cost of goods sold. Lower the Shopify count.',
        expired: 'Usually goes through cost of goods sold.',
        used: 'Supplies taken from stock for the store.',
      };
      const q = sel => f.querySelector(sel);
      function show() {
        const k = f.why.value,
          g = REASONS[k].g;
        q('.gc').hidden = g !== 'giftcard';
        q('.qty').hidden = q('.cost').hidden = g === 'giftcard';
        q('.c501').hidden = !(g === 'charity' || k === 'raffle');
        q('.tip').textContent = TIPS[k] || '';
        f.stock.checked = g !== 'giftcard' && g !== 'sales';
      }
      show();
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const d = new FormData(f),
          id = uid(),
          k = String(d.get('why'));
        let pid = null;
        if (photo) {
          try {
            await PH.put(id, photo);
            pid = id;
          } catch (err) {}
        }
        handIn('writeoffs', {
          id,
          site: S().site,
          date: String(d.get('date')),
          why: k,
          item: String(d.get('item')).trim(),
          qty: REASONS[k].g === 'giftcard' ? 1 : +d.get('qty') || 1,
          cost: REASONS[k].g === 'giftcard' ? 0 : +d.get('cost') || 0,
          retail: +d.get('retail') || 0,
          face: +d.get('face') || 0,
          to: String(d.get('to') || '').trim(),
          c501: !!d.get('c501'),
          stock: !!d.get('stock'),
          photo: pid,
          redeemed: 0,
          by: who(),
          status: status(),
        });
        done(d.get('stock') ? 'Saved. Remember to lower the count in Shopify.' : 'Saved.');
      });
      return f;
    }

    function other() {
      const ta = h('textarea', { name: 'text', rows: '3', maxlength: '1000', required: true });
      const f = h(
        'form',
        { class: 'grid' },
        h(
          'label',
          { class: 'f' },
          'Type',
          h(
            'select',
            { name: 'kind' },
            Object.entries(OTHER).map(([k, l]) => h('option', { value: k }, l)),
          ),
        ),
        h(
          'label',
          { class: 'f' },
          'Date',
          h('input', { type: 'date', name: 'date', value: isoDay(new Date()), required: true }),
        ),
        h(
          'label',
          { class: 'f' },
          'Amount ($, if any)',
          h('input', { type: 'number', name: 'amt', step: '0.01', min: '0' }),
        ),
        h('label', { class: 'f' }, 'Details', ta),
        A.polishButton ? A.polishButton(ta, { kind: 'update' }) : null,
        h('button', { class: 'btn', type: 'submit' }, 'Save'),
      );
      f.addEventListener('submit', e => {
        e.preventDefault();
        const d = new FormData(f);
        T().notes.push({
          id: uid(),
          site: S().site,
          date: String(d.get('date')),
          kind: String(d.get('kind')),
          amt: +d.get('amt') || 0,
          text: String(d.get('text')).trim(),
          by: who(),
          status: status(),
        });
        done('Saved.');
      });
      return f;
    }

    draw();
    box.append(bar, body);
    return box;
  }
  // Store mode (shifts.js) shows this under the checklist. Wave 9 (zv327 #5): not for Front desk, where it read as
  // money work a new clerk might break at close (null: nothing to show).
  A.quickLog = () =>
    !['lead', 'manager', 'owner'].includes(actorTier())
      ? null
      : h(
          'details',
          { class: 'card' },
          h(
            'summary',
            null,
            h('b', null, canWriteOff() ? 'Log a trip, receipt or write-off' : 'Log a receipt or note for the books'),
          ),
          forms(() => A.route()),
        );

  // ---------- screens ----------
  function logView(v) {
    v.append(
      head(
        'Tax records · ' + A.site().name,
        'Log it for the books',
        (isMgr() ? 'Trips, receipts, write-offs' : 'Receipts') +
          ' and anything your accountant will ask about. Takes a minute now, saves hours in April.',
      ),
    );
    v.append(h('div', { class: 'card' }, forms()));
    const t = T(),
      pend = [
        ...here(S().trips).map(x => ['Trip', x, x.date + ' · ' + x.mi + ' mi to ' + x.to + ' · ' + x.why]),
        ...here(S().exp)
          .filter(x => x.status === 'pending')
          .map(x => ['Receipt', x, x.date + ' · ' + money(x.amt) + ' · ' + (x.payee || '') + ' · ' + x.cat]),
        ...here(S().writeoffs).map(x => ['Write-off', x, x.date + ' · ' + x.qty + ' × ' + x.item + ' · ' + rl(x.why)]),
        ...here(t.notes).map(x => ['Note', x, x.date + ' · ' + OTHER[x.kind] + ' · ' + x.text.slice(0, 80)]),
      ].filter(([, x]) => x.status === 'pending');
    if (isMgr())
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Waiting for your OK'),
          pend.length
            ? h(
                'div',
                { class: 'list' },
                pend.map(([k, x, txt]) =>
                  h(
                    'div',
                    { class: 'item' },
                    h('b', null, k),
                    h('span', { class: 'small' }, txt),
                    h('span', { class: 'small muted' }, 'Logged by ' + x.by),
                    h(
                      'div',
                      { class: 'row' },
                      x.receipt
                        ? h(
                            'button',
                            { class: 'btn quiet sm', type: 'button', onclick: () => viewPhoto(x.receipt, x) },
                            'See receipt',
                          )
                        : null,
                      h(
                        'button',
                        {
                          class: 'btn sm',
                          type: 'button',
                          onclick: () => {
                            x.status = 'ok';
                            A.save();
                            A.route();
                          },
                        },
                        'Approve',
                      ),
                      h(
                        'button',
                        {
                          class: 'btn quiet sm',
                          type: 'button',
                          onclick: () => {
                            x.status = 'no';
                            A.save();
                            A.route();
                          },
                        },
                        'Not business',
                      ),
                    ),
                  ),
                ),
              )
            : h('p', { class: 'muted' }, 'Nothing waiting.'),
        ),
      );
  }

  // fixp4 (p09): the Year-end summary opens last year from Jan 1 to 15 when no year was picked (it opened an empty 2027)
  function yearOf(sum) {
    const n = new Date(),
      y = +(S().taxYear || (sum && n.getMonth() === 0 && n.getDate() <= 15 ? n.getFullYear() - 1 : n.getFullYear()));
    return y;
  }
  function mileage(v) {
    const t = T(),
      y = String(yearOf());
    v.append(
      head(
        'Tax records · ' + A.site().name,
        'Mileage log',
        'The record the IRS asks for: date, destination, business purpose and miles for every trip.',
      ),
    );
    const trips = here(S().trips)
      .filter(x => x.date.startsWith(y) && x.status === 'ok')
      .sort((a, b) => a.date.localeCompare(b.date));
    const miles = trips.reduce((a, x) => a + x.mi, 0);
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, y + ': ' + miles.toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' business miles'),
        h(
          'p',
          null,
          'At ' +
            rateSays(y) +
            ' a mile (' +
            (A.mileRateSays ? A.mileRateSays(y) : 'your rate') +
            ') that is about ' +
            money(worth(trips, y)) +
            '.',
        ),
        h(
          'p',
          { class: 'small muted' },
          'The standard rate usually changes each January, and sometimes mid-year: in 2026 it is 72.5¢ through June 30 and 76¢ from July 1. Each trip here uses the rate for its date. Type a rate below only if you want your own for all of ' +
            y +
            ". If you deduct mileage this way, you usually can't also deduct gas and repairs for that vehicle.",
        ),
        isMgr()
          ? h(
              'form',
              {
                class: 'row',
                onsubmit: e => {
                  e.preventDefault();
                  const d = new FormData(e.target);
                  t.vehicle = String(d.get('veh') || '');
                  // Left empty = the IRS rate for each trip's date
                  if (+d.get('rate') > 0) {
                    t.rate = +d.get('rate');
                    t.rateYear = +y;
                  } else if (+t.rateYear === +y) t.rateYear = 0;
                  A.save();
                  toast('Saved');
                  A.route();
                },
              },
              h(
                'label',
                { class: 'f' },
                'Your own rate per mile ($), or leave empty for the IRS rate',
                h('input', {
                  type: 'number',
                  name: 'rate',
                  step: '0.005',
                  min: '0',
                  value: A.mileOwn && A.mileOwn(y) ? String(A.mileOwn(y)) : '',
                }),
              ),
              h(
                'label',
                { class: 'f' },
                'Vehicle',
                h('input', {
                  type: 'text',
                  name: 'veh',
                  maxlength: '60',
                  value: t.vehicle,
                  placeholder: 'e.g. 2019 Subaru Outback',
                }),
              ),
              h('button', { class: 'btn sm', type: 'submit' }, 'Save'),
            )
          : null,
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () =>
                download(
                  'mileage-log-' + y + '.csv',
                  'text/csv',
                  toCsv([
                    ['Date', 'Destination', 'Business purpose', 'Miles', 'Driver', 'Vehicle'],
                    ...trips.map(x => [x.date, x.to, x.why, x.mi, x.by, t.vehicle]),
                  ]),
                ),
            },
            'Download mileage log (.csv)',
          ),
        ),
      ),
    );
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Trips'),
        trips.length
          ? h(
              'div',
              { class: 'list' },
              trips
                .slice()
                .reverse()
                .map(x =>
                  h(
                    'div',
                    { class: 'item' },
                    h('b', null, x.mi + ' mi · ' + x.to),
                    h('span', { class: 'small muted' }, A.fmtDate(x.date) + ' · ' + x.why + ' · ' + x.by),
                  ),
                ),
            )
          : h('p', { class: 'muted' }, 'No trips logged for ' + y + ' yet.'),
      ),
    );
  }

  // fixp1 (p03 PAYING-BLOCKER): the year's numbers for the accountant, from Tax year's own sum (books.js compute):
  // sales, cost of goods with the stock counts, wages with the time clock's pay, payroll taxes, other write-offs, profit
  function yrNums(c, y) {
    const L = c.lines || {},
      wages = L['26'] || 0,
      tx = L['23'] || 0,
      other = c.deductions - wages - tx,
      inv = v => (v ? money(v.v) : 'not typed yet'),
      cogsHow =
        c.cogsSrc === 'books'
          ? 'Stock on Jan 1 ' +
            inv(c.beg) +
            ' + stock bought ' +
            money(c.purchases) +
            ' − stock on Dec 31 ' +
            inv(c.end) +
            (c.end && c.end.soFar ? ' (latest value so far: count it on Dec 31)' : '') +
            '.'
          : c.cogsSrc === 'shopify'
            ? "From Shopify's item costs. Jan 1 stock " + inv(c.beg) + ' · Dec 31 stock ' + inv(c.end) + '.'
            : 'Stock bought, until both stock values are in: Jan 1 ' + inv(c.beg) + ' · Dec 31 ' + inv(c.end) + '.',
      row = (t, v, b) =>
        h('tr', null, h('td', null, b ? h('b', null, t) : t), h('td', null, b ? h('b', null, money(v)) : money(v)));
    const go = e => {
      S().booksYear = +y;
      try {
        S().booksYearAt = { y: +y, at: sessionStorage.getItem('ss-books-session') || '' };
      } catch (er) {}
      A.save(true);
    };
    return h(
      'div',
      null,
      h(
        'table',
        { class: 't' },
        h(
          'tbody',
          null,
          row('Sales (before sales tax)', c.salesTotal),
          row('Cost of goods sold', c.cogs),
          row('Wages (incl. time clock pay)', wages),
          row('Taxes and licenses (incl. employer payroll tax)', tx),
          row('Other write-offs', other),
          row(c.profit < 0 ? 'Loss' : 'Profit', c.profit, true),
        ),
      ),
      h('p', { class: 'small' }, 'Cost of goods: ' + cogsHow),
      h(
        'p',
        { class: 'small muted' },
        'The same figures as Tax year (all stores). ',
        h('a', { href: '#/books', onclick: go }, 'Open ' + y + ' on Tax year ›'),
      ),
    );
  }
  function strayFor(y) {
    const el = A.strayLine('', y),
      p = el && el.querySelector('p');
    if (!p || !A.liveSites || A.liveSites().length > 1) return el;
    const tn = p.firstChild;
    if (tn && tn.nodeType === 3)
      tn.textContent = tn.textContent
        .replace(/ have no store/, " aren't marked for " + A.site().name + ' yet')
        .replace(/ has no store/, " isn't marked for " + A.site().name + ' yet');
    return el;
  }
  function summary(v) {
    const t = T(),
      y = String(yearOf(true)),
      inY = x => x.date && x.date.startsWith(y) && x.status !== 'pending' && x.status !== 'no';
    v.append(
      head(
        'Tax records · ' + (A.liveSites && A.liveSites().length < 2 ? A.site().name : 'all locations'),
        'Year-end summary',
        'Everything logged for the year, in one place for your accountant. Record keeping only, not tax advice.',
      ),
    );
    // What you owe and when: the same next-payment line as Tax year, Year-end plan, Owner pay and Today.
    // fixp1 (p03 PAYING-BLOCKER): for the year picked below (it showed 2026's next payment with 2025 picked), and the
    // year's numbers from Tax year's own sum (books.js compute), so the accountant gets one set of figures
    const B = A.books && A.books.compute && A.books.isOwner && A.books.isOwner() ? A.books : null,
      taxCard = B ? h('div', { class: 'card' }, h('h2', null, 'Income tax: what you owe and when'), h('span')) : null,
      yrCard = B
        ? h(
            'div',
            { class: 'card yrnums' },
            h('h2', null, 'Your ' + y + ' in numbers'),
            h('p', { class: 'small muted' }, 'Adding up…'),
          )
        : null;
    const cP = B ? B.compute(+y, 'all') : null;
    let cNow = null; // the year's numbers once added up, for the records file
    if (B) {
      v.append(taxCard, yrCard);
      cP.then(c => {
        cNow = c;
        taxCard.lastChild.replaceWith(B.taxHeadFor(c));
        yrCard.lastChild.replaceWith(yrNums(c, y));
      }).catch(e => {
        console.error(e);
        taxCard.lastChild.replaceWith(B.taxHeadFor(null));
        yrCard.remove();
      });
    }
    // w31 (a07): payroll taxes too (federal deposit, 941, state unemployment), from the saved pay runs
    const pt = A.payroll && A.payroll.taxSay && A.payroll.taxSay();
    if (pt)
      v.append(
        h(
          'div',
          { class: 'card paytaxsum' },
          h('h2', null, 'Payroll taxes: what you owe and when'),
          h('p', { class: 'small' }, pt),
        ),
      );
    if (A.VIEWS.books)
      v.append(
        h(
          'p',
          { class: 'small' },
          "For cost of goods sold, equipment depreciation, each purchase's tax line and what to set aside, open ",
          h('a', { href: '#/books' }, 'Tax year'),
          '.',
        ),
      );
    if (A.daySales) v.append(A.daySales.yearCard(+y));
    const years = [
      ...new Set([new Date().getFullYear(), new Date().getFullYear() - 1, ...S().exp.map(x => +x.date.slice(0, 4))]),
    ].sort((a, b) => b - a);
    v.append(
      h(
        'label',
        { class: 'f' },
        'Tax year',
        h(
          'select',
          {
            onchange: e => {
              S().taxYear = +e.target.value;
              A.save();
              A.route();
            },
          },
          years.map(n => h('option', { value: String(n), selected: String(n) === y }, String(n))),
        ),
      ),
    );
    // Dec 27 (a05): only stores the owner made; expenses with no store are named below, with Move
    const ex = S().exp.filter(x => inY(x) && !x.notStore && !(A.siteGone && A.siteGone(x.site))),
      byCat = {};
    ex.forEach(x => (byCat[x.cat] = (byCat[x.cat] || 0) + x.amt));
    const trips = S().trips.filter(inY),
      miles = trips.reduce((a, x) => a + x.mi, 0);
    const wo = (S().writeoffs || []).filter(inY),
      woBy = {},
      gc = [];
    wo.forEach(x => {
      const g = (REASONS[x.why] || { g: 'loss' }).g;
      if (g === 'giftcard') {
        gc.push(x);
        return;
      }
      woBy[g] = woBy[g] || { cost: 0, retail: 0, n: 0 };
      woBy[g].cost += x.qty * x.cost;
      woBy[g].retail += x.qty * (x.retail || 0);
      woBy[g].n++;
    });
    const noLetter = wo.filter(x => (REASONS[x.why] || {}).g === 'charity' && !x.c501).length;
    const notes = t.notes.filter(inY),
      owed = ex.filter(x => /own money/.test(x.pay || ''));
    // rent, payroll and utilities need no receipt photo (inventory.js)
    const noReceipt = ex.filter(x => x.amt >= 75 && !x.receipt && !(A.noRcptOk && A.noRcptOk(x))).length;
    const sq = +(t.office.sqft || 0),
      office = Math.min(sq, 300) * 5;
    // fixp1 (p03): staff pay from the time clock not paid through Expenses yet (December's), as Tax year counts it
    const clockLi = h('p', { class: 'small clockpay', hidden: true });
    if (cP)
      cP.then(c => {
        if (!(c.clockPay >= 0.5)) return;
        clockLi.textContent =
          'Plus staff pay from the time clock, not in Expenses yet: ' +
          money(c.clockPay) +
          ' (wages and employer taxes). Tax year counts it.';
        clockLi.hidden = false;
      }).catch(() => null);
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Expenses by category'),
        Object.keys(byCat).length
          ? h(
              'ul',
              null,
              Object.entries(byCat)
                .sort((a, b) => b[1] - a[1])
                .map(([c, a]) =>
                  h(
                    'li',
                    null,
                    c +
                      ': ' +
                      money(a) +
                      (/meal/i.test(c) ? ' (usually 50% counts: ' + money(a / 2) + ')' : '') +
                      (c === 'Owner draw or personal' ? ' (not a write-off)' : ''),
                  ),
                ),
            )
          : h('p', { class: 'muted' }, 'No expenses for ' + y + '.'),
        clockLi,
        // fixp1 (p03): the year picked only; one store: "aren't marked for <store> yet", not "have no store"
        A.strayLine ? strayFor(y) : null,
        noReceipt
          ? h('p', { class: 'small' }, '⚠ ' + noReceipt + ' expenses of $75 or more have no receipt photo.')
          : null,
        owed.length
          ? h(
              'p',
              { class: 'small' },
              'Paid with personal money (check they were paid back): ' + money(owed.reduce((a, x) => a + x.amt, 0)),
            )
          : null,
      ),
    );
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Mileage'),
        h(
          'p',
          null,
          miles.toLocaleString(undefined, { maximumFractionDigits: 1 }) +
            ' business miles · about ' +
            money(worth(trips, y)) +
            ' at ' +
            rateSays(y) +
            ' a mile',
        ),
        h('a', { href: '#/mileage' }, 'Open the mileage log'),
      ),
    );
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Write-offs and giveaways'),
        Object.keys(woBy).length || gc.length
          ? h(
              'ul',
              null,
              Object.entries(woBy).map(([g, a]) =>
                h(
                  'li',
                  null,
                  GROUPS[g] +
                    ': ' +
                    (g === 'sales' ? money(a.retail) : money(a.cost)) +
                    ' · ' +
                    a.n +
                    ' entr' +
                    (a.n === 1 ? 'y' : 'ies'),
                ),
              ),
              gc.length
                ? h(
                    'li',
                    null,
                    GROUPS.giftcard +
                      ': ' +
                      money(gc.reduce((a, x) => a + x.face - (x.redeemed || 0), 0)) +
                      ' of ' +
                      money(gc.reduce((a, x) => a + x.face, 0)) +
                      ' donated',
                  )
                : null,
            )
          : h('p', { class: 'muted' }, 'None logged.'),
        noLetter
          ? h(
              'p',
              { class: 'small' },
              '⚠ ' +
                noLetter +
                ' donation' +
                (noLetter > 1 ? 's' : '') +
                ' without a charity receipt or letter marked.',
            )
          : null,
        gc.length && isMgr()
          ? h(
              'details',
              null,
              h('summary', null, 'Mark donated gift cards as used'),
              h(
                'div',
                { class: 'list' },
                gc.map(x =>
                  h(
                    'div',
                    { class: 'item' },
                    h('b', null, money(x.face) + ' · ' + (x.to || x.item)),
                    h(
                      'span',
                      { class: 'small muted' },
                      A.fmtDate(x.date) + (x.redeemed ? ' · ' + money(x.redeemed) + ' used' : ' · not used yet'),
                    ),
                    h(
                      'label',
                      { class: 'f' },
                      'Amount used so far ($)',
                      h('input', {
                        type: 'number',
                        step: '0.01',
                        min: '0',
                        max: String(x.face),
                        value: String(x.redeemed || ''),
                        onchange: e => {
                          x.redeemed = Math.min(x.face, +e.target.value || 0);
                          A.save();
                          A.route();
                        },
                      }),
                    ),
                  ),
                ),
              ),
            )
          : null,
        h(
          'p',
          { class: 'small muted' },
          'Your accountant decides the final treatment. Charities: keep their letter. Discounts: ring them in the register too.',
        ),
      ),
    );
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Home office'),
        h(
          'p',
          { class: 'small muted' },
          'If you use part of your home only and regularly for the business. The simplified method is $5 a square foot, up to 300 square feet.',
        ),
        isMgr()
          ? h(
              'label',
              { class: 'f' },
              'Square feet used only for the business',
              h('input', {
                type: 'number',
                min: '0',
                max: '2000',
                value: String(sq || ''),
                onchange: e => {
                  t.office.sqft = +e.target.value || 0;
                  A.save();
                  A.route();
                },
              }),
            )
          : null,
        sq ? h('p', null, 'Simplified method: about ' + money(office)) : null,
      ),
    );
    if (notes.length)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Other notes for the books'),
          h(
            'div',
            { class: 'list' },
            notes.map(x =>
              h(
                'div',
                { class: 'item' },
                h('b', null, OTHER[x.kind] + (x.amt ? ' · ' + money(x.amt) : '')),
                h('span', { class: 'small' }, x.text),
                h('span', { class: 'small muted' }, A.fmtDate(x.date) + ' · ' + x.by),
              ),
            ),
          ),
        ),
      );
    // exports
    const qb = () =>
      download(
        'quickbooks-expenses-' + y + '.csv',
        'text/csv',
        toCsv([
          ['Date', 'Payee', 'Account', 'Amount', 'Memo', 'Payment', 'Location'],
          ...ex.map(x => [
            x.date,
            x.payee || '',
            x.cat,
            x.amt.toFixed(2),
            x.note || '',
            x.pay || '',
            A.setupOf(x.site).name,
          ]),
        ]),
      );
    const pack = () =>
      download(
        'tax-records-' + y + '.csv',
        'text/csv',
        toCsv([
          ['Section', 'Date', 'Item', 'Amount', 'Detail', 'Logged by'],
          ...ex.map(x => [
            'Expense',
            x.date,
            x.cat + (x.payee ? ' · ' + x.payee : ''),
            x.amt.toFixed(2),
            (x.note || '') + (x.receipt ? ' (receipt photo)' : ''),
            x.by || '',
          ]),
          ...trips.map(x => [
            'Mileage',
            x.date,
            x.to,
            (x.mi * rateOf(x.date)).toFixed(2),
            x.mi + ' mi · ' + x.why,
            x.by,
          ]),
          ...wo.map(x => [
            'Write-off: ' + GROUPS[(REASONS[x.why] || { g: 'loss' }).g],
            x.date,
            x.item,
            ((REASONS[x.why] || {}).g === 'giftcard'
              ? x.face
              : (REASONS[x.why] || {}).g === 'sales'
                ? x.qty * (x.retail || 0)
                : x.qty * x.cost
            ).toFixed(2),
            x.qty +
              ' × ' +
              rl(x.why) +
              (x.to ? ' · to ' + x.to : '') +
              (x.c501 ? ' · charity letter' : '') +
              (x.photo ? ' (photo)' : ''),
            x.by,
          ]),
          ...notes.map(x => ['Note', x.date, OTHER[x.kind], x.amt ? x.amt.toFixed(2) : '', x.text, x.by]),
          ...(sq ? [['Home office', y + '-12-31', sq + ' sq ft (simplified)', office.toFixed(2), '', '']] : []),
          // fixp1 (p03): the year's totals, the same as Tax year
          ...(cNow
            ? [
                ['Sales (before sales tax)', cNow.salesTotal],
                ['Inventory Jan 1', cNow.beg ? cNow.beg.v : ''],
                ['Inventory bought', cNow.purchases],
                ['Inventory Dec 31', cNow.end ? cNow.end.v : ''],
                ['Cost of goods sold', cNow.cogs],
                ['Wages (incl. time clock pay)', (cNow.lines || {})['26'] || 0],
                ['Taxes and licenses (incl. employer payroll tax)', (cNow.lines || {})['23'] || 0],
                ['Profit', cNow.profit],
              ].map(([t, a]) => [
                'Year total',
                y + '-12-31',
                t,
                a === '' ? '' : (+a).toFixed(2),
                'Same as Tax year',
                '',
              ])
            : []),
        ]),
      );
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Send to your accountant or QuickBooks'),
        h(
          'p',
          { class: 'small muted' },
          "The QuickBooks file lists each expense with its account, ready to map in QuickBooks' import. The full records file has everything above in one sheet. Receipt photos stay on the device that took them for now.",
        ),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn', type: 'button', onclick: qb }, 'QuickBooks expenses (.csv)'),
          h('button', { class: 'btn ghost', type: 'button', onclick: pack }, 'Full tax records (.csv)'),
        ),
        A.guide ? A.guide('quickbooks', 'How to bring this into QuickBooks') : null,
      ),
    );
  }

  A.register({
    id: 'taxlog',
    name: 'Tax records',
    what: 'Mileage log (managers and owner), receipt photos, stock write-offs and notes for the books, logged during shifts. Year-end summary and QuickBooks-ready export.',
    tiers: ['lead', 'manager', 'owner'],
    views: {
      taxlog: { t: 'Tax records', ic: '🗂️', render: logView },
      mileage: { t: 'Mileage log', ic: '🚗', render: mileage, min: 'manager' },
      taxsum: { t: 'Tax summary', ic: '📒', render: summary, min: 'owner' },
    },
  });
  // Nobody was told: what the team logged waited on Tax records until someone happened to open it.
  if (window.SSAreas)
    SSAreas.needs.push(() => {
      if (!isMgr()) return [];
      const t = T(),
        n = here([...S().trips, ...S().writeoffs, ...t.notes, ...S().exp]).filter(x => x.status === 'pending').length;
      return n
        ? [
            {
              t: n + (n > 1 ? ' receipts or notes' : ' receipt or note') + ' for the books from the team to check',
              href: '#/taxlog',
              area: 'money',
              hiddenOk: true,
            },
          ]
        : [];
    });
  A.ownerHooks.push(v => {
    const t = T(),
      y = String(new Date().getFullYear()),
      miles = S()
        .trips.filter(x => x.date.startsWith(y) && x.status === 'ok')
        .reduce((a, x) => a + x.mi, 0);
    const pend = [...S().trips, ...(S().writeoffs || []), ...t.notes, ...S().exp].filter(
      x => x.status === 'pending',
    ).length;
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Tax records ' + y),
        h(
          'p',
          null,
          miles.toLocaleString(undefined, { maximumFractionDigits: 1 }) +
            ' business miles' +
            (pend ? ' · ' + pend + ' items waiting for your OK' : ''),
        ),
        h('a', { href: '#/taxsum' }, 'See the year-end summary'),
      ),
    );
  });
})();
