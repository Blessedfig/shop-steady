// Email watch: order, shipping, receipt and bill emails read by themselves, from every mailbox that is connected.
// The mailbox Edge Function keeps each vendor email once (Zoho Mail, and Gmail when connected; supabase/order-watch.sql).
// When a manager or the owner opens the app, each new email goes through ONE reader:
//   - "Are my orders all in?" (window.SSAllIn): Faire, PRH, Amazon, eBay and AbeBooks orders, shipments, cancellations
//   - "Bills and accounts" (window.SSBills): statements, due dates, past due, declined payments
// The same reader is behind the paste box here, so a pasted email and an automatic one can never disagree, and the
// two screens don't each keep their own copy of an email.
// The only manual step left is the physical one: counting the box when it comes in. Shopify's counts change only when
// someone presses "Add to Shopify now" on a box they checked in (allin.js), never by themselves.
// Each reader only takes emails from its own sender (Dec 31 2026), and a cancellation, a past-due notice or a bill far
// above what is on file waits for someone to press "Use this". Until then the email stays unread, so nothing changes.
// Christian, Dec 4 2026: "make the cross monitoring system lock into multiple email places if need be for correct
// inventory automation except for the physical scanning".
(function () {
  'use strict';
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, isoDay } = A;
  const S = () => A.state();
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const live = () => !A.demo && !!A.sb;
  const today = () => isoDay(new Date());
  const plain = s =>
    String(s || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ');

  // ---------- who sent it ----------
  // The address in the last < >; the name in front of it is whatever the sender typed. A line that lists a second sender
  // counts as nobody. The mailbox function checks the same way before it keeps an email (tests/mailbox-fn-test.mjs runs both
  // on the same list).
  function addressOf(from) {
    const s = String(from == null ? '' : from)
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim();
    const m = /<([^<>]*)>$/.exec(s),
      a = (m ? m[1] : s).trim().toLowerCase(),
      name = m ? s.slice(0, m.index).replace(/"(?:[^"\\]|\\.)*"/g, ' ') : '';
    if (
      /[<>]/.test(name) ||
      (name.match(/[^\s@,;:"()]+@[^\s@,;:"()]+/g) || []).some(x => x.split('@')[1].toLowerCase() !== a.split('@')[1])
    )
      return '';
    return /^[^\s@<>,;:"()]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(a) ? a : '';
  }
  // Addresses these shops lend to their sellers and buyers: the words in that mail are a stranger's, not the shop's.
  const LENT = ['marketplace.amazon.com', 'members.ebay.com'];
  // who: a domain ("faire.com", also mail.faire.com)
  function isFrom(from, who) {
    const d = addressOf(from).split('@')[1] || '',
      at = x => d === x || d.endsWith('.' + x);
    return at(who) && !LENT.some(at);
  }
  const VENDOR = [
    [/penguin|random house|\bprh\b/i, ['prh.com', 'penguinrandomhouse.com']],
    [/amazon/i, ['amazon.com']],
    [/ebay/i, ['ebay.com']],
    [/abebooks/i, ['abebooks.com']],
    [/faire/i, ['faire.com']],
  ];
  const CODES = ['google.com', 'zoho.com'];

  // ---------- one reader for every email ----------
  // meta.at: when the email came. The readers stamp "today" on what they find; an email read later keeps its own date.
  // meta.from: who sent it, as the mailbox says. Left out for a pasted email: the person pasting it has seen it.
  function readEmail(body, meta) {
    meta = meta || {};
    const text = String(body || ''),
      day = meta.at ? String(meta.at).slice(0, 10) : today(),
      now = today();
    const by = list => meta.from == null || list.some(d => isFrom(meta.from, d));
    const out = { notices: [], bills: [], code: '' };
    if (window.SSAllIn)
      out.notices = window.SSAllIn.readNotices(text)
        .filter(n => by((VENDOR.find(([re]) => re.test(n.ven)) || [0, []])[1]))
        .map(n => {
          if (!n.date || n.date === now) n.date = day;
          if (n.deliveredOn === now) n.deliveredOn = day;
          return n;
        });
    if (window.SSBills) {
      try {
        out.bills = (window.SSBills.readBill(text, day) || []).filter(b => by(window.SSBills.senders(b)));
      } catch (e) {
        out.bills = [];
      }
    }
    // Airbnb booking confirmations and cancellations -> the stay list and Everything at a glance (glance.js)
    out.stays = [];
    if (window.SSGlance && by(['airbnb.com'])) {
      try {
        out.stays =
          window.SSGlance.readBooking(text, { at: meta.at || day, from: meta.from, subject: meta.subject }) || [];
      } catch (e) {
        out.stays = [];
      }
    }
    // a forwarding or sign-in check from Zoho or Google: show the code so it can be typed in
    const c = /(?:verification|confirmation) code[^0-9]{0,60}?(\d{4,9})\b/i.exec(plain(text));
    if (c && by(CODES) && /zoho|google|gmail/i.test((meta.from || '') + ' ' + text.slice(0, 4000))) out.code = c[1];
    return out;
  }
  const KIND = { order: 'order', ship: 'shipment', cancel: 'cancellation', payment: 'payment notice' };
  function summary(r) {
    const parts = r.notices.map(
      n =>
        n.ven +
        ' ' +
        (KIND[n.kind] || n.kind) +
        (n.order || n.po ? ' ' + (n.order || n.po) : '') +
        ((n.lines || []).length ? ' (' + n.lines.length + ' title' + (n.lines.length > 1 ? 's' : '') + ')' : ''),
    );
    r.bills.forEach(b => parts.push(b.problem ? b.problem.t : 'Bill: ' + (b.note || b.acct)));
    (r.stays || []).forEach(b =>
      parts.push(
        b.cancelled
          ? 'Booking ' + b.code + ' cancelled'
          : 'Booking: ' + (b.guest || 'guest') + ' ' + b.checkIn + ' to ' + b.checkOut,
      ),
    );
    if (r.code) parts.push('Code ' + r.code);
    return parts.join(' · ') || 'Nothing to do in this one';
  }
  // add what an email said to the two screens; returns how many things changed. yes: a person pressed "Use this".
  function useEmail(r, how, yes) {
    let n = 0;
    if (r.notices.length && window.SSAllIn) n += window.SSAllIn.addNotices(r.notices, how);
    if ((r.stays || []).length && window.SSGlance) n += window.SSGlance.addBookings(r.stays);
    if (r.bills.length && window.SSBills) {
      r.bills.forEach(b => window.SSBills.apply(b, yes));
      window.SSBills.syncForecast();
      A.save();
      n += r.bills.length;
    }
    return n;
  }

  // What to ask about before this email changes anything by itself: { now } says what is on file. null: just use it.
  function askFirst(r) {
    const bill = window.SSBills ? r.bills.map(window.SSBills.askFirst).find(Boolean) : '';
    if (bill) return { now: bill };
    if (r.notices.some(n => n.kind === 'cancel') || (r.stays || []).some(b => b.cancelled)) return { now: '' };
    return null;
  }

  // ---------- automatic: new emails from the server ----------
  const asks = []; // emails waiting for "Use this" or "Not this": {m, r, now}. They stay unread on the server.
  const howOf = m => (m.mailbox === 'gmail' ? 'Gmail' : 'Zoho Mail');
  async function answer(x, use) {
    // Mark it first: when someone answered on another device, nothing is marked and nothing is used twice.
    const r = await A.sb.rpc('order_mail_read', {
      p: [{ id: x.m.id, result: (use ? '' : 'Not used: ') + summary(x.r) }],
    });
    if (r.error) return toast('Could not save that: ' + r.error.message);
    const i = asks.findIndex(y => y.m.id === x.m.id);
    if (i >= 0) asks.splice(i, 1);
    if (r.data === 0) toast('Someone already answered this one');
    else if (use) toast(useEmail(x.r, howOf(x.m), true) ? 'Added' : 'Already had that one');
    else toast('Left out');
    A.route();
  }
  function askCard() {
    if (!asks.length) return null;
    return h(
      'div',
      { class: 'card amber mailasks' },
      h('h2', null, 'Use this?'),
      h('p', { class: 'small' }, 'These emails would change something important, so nothing changes until you say so.'),
      asks.map(x => {
        const b = (cls, t, use) =>
          h(
            'button',
            {
              class: cls,
              type: 'button',
              onclick: async e => {
                e.currentTarget.disabled = true;
                await answer(x, use);
              },
            },
            t,
          );
        return h(
          'div',
          { class: 'item' },
          h('b', null, summary(x.r)),
          h('span', { class: 'small muted' }, 'From ' + addressOf(x.m.sender) + ' · ' + when(x.m.received_at)),
          x.now ? h('span', { class: 'small' }, x.now) : null,
          h('div', { class: 'row' }, b('btn sm', 'Use this', true), b('btn ghost sm', 'Not this', false)),
        );
      }),
    );
  }
  let running = false,
    lastRun = 0;
  const status = {};
  async function pull(manual) {
    if (!live() || !isMgr() || running) return status;
    running = true;
    lastRun = Date.now();
    const had = asks.map(x => x.m.id).join(),
      held = [];
    try {
      for (let round = 0; round < 5; round++) {
        // up to 500 at a time, oldest first so the newest bill wins
        const { data, error } = await A.sb
          .from('order_mail')
          .select('id,mailbox,sender,subject,received_at,body')
          .is('read_at', null)
          .order('received_at')
          .range(held.length, held.length + 99); // the ones waiting for an answer stay unread, so step past them
        if (error) {
          status.error = /order_mail|schema cache|does not exist/.test(error.message) ? 'setup' : error.message;
          break;
        }
        if (!data.length) break;
        const done = [];
        let added = 0;
        data.forEach(m => {
          const r = readEmail(m.body || '', { at: m.received_at, from: m.sender || '', subject: m.subject }),
            ask = askFirst(r);
          if (ask && Date.now() - new Date(m.received_at) < 45 * 864e5) return held.push({ m, r, now: ask.now });
          if (!ask) added += useEmail(r, howOf(m));
          done.push({ id: m.id, result: (ask ? 'Not used: ' : '') + summary(r) });
        });
        const rr = done.length ? await A.sb.rpc('order_mail_read', { p: done }) : {};
        if (rr.error) {
          status.error = rr.error.message;
          break;
        }
        status.read = (status.read || 0) + done.length;
        status.added = (status.added || 0) + added;
        delete status.error;
        if (data.length < 100) break;
      }
      status.at = new Date().toISOString();
      if (!status.error) asks.splice(0, asks.length, ...held);
      if (manual)
        toast(
          status.error
            ? 'Could not read: ' + status.error
            : status.read
              ? status.read + ' email' + (status.read > 1 ? 's' : '') + ' read, ' + (status.added || 0) + ' updates'
              : asks.length
                ? asks.length + ' email' + (asks.length > 1 ? 's' : '') + ' waiting for your answer'
                : 'No new vendor email',
        );
    } finally {
      running = false;
      status.asked = asks.map(x => x.m.id).join() !== had;
    }
    return status;
  }
  // every time the app opens (and at most every 10 minutes after that) for a manager or the owner
  A.homeHooks.push(() => {
    if (Date.now() - lastRun > 10 * 60 * 1000)
      pull().then(() => {
        if ((status.added || status.asked) && /^#\/(home)?$/.test(location.hash || '#/')) A.route();
      });
  });

  // ---------- screen ----------
  const when = s => (s ? A.fmtDate(String(s).slice(0, 10)) : '');
  async function view(v) {
    v.append(
      head(
        'Stock · ' + A.site().name,
        'Email watch',
        'Order, shipping and bill emails from your vendors and banks are read by themselves, from every mailbox you connect. You only count the boxes.',
      ),
    );
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'Email watch'));
      return;
    }

    const waiting = askCard();
    if (waiting) v.append(waiting);

    // how it is doing
    const st = h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Checking…'));
    v.append(st);
    const nowBtn = h(
      'button',
      {
        class: 'btn',
        type: 'button',
        onclick: async () => {
          nowBtn.disabled = true;
          nowBtn.textContent = 'Checking your email…';
          try {
            const { data, error } = await A.sb.functions.invoke('mailbox', { body: { action: 'now' } });
            if (error) throw error;
            if (data && data.error) throw new Error(data.error);
            toast((data.kept || 0) + ' new vendor email' + (data.kept === 1 ? '' : 's') + ' found');
          } catch (e) {
            toast(
              /not connected|409/.test(e.message || '')
                ? 'No mailbox is connected yet: see "Connect a mailbox" below'
                : 'Could not check: ' + (e.message || e),
            );
          }
          await pull(true);
          A.route();
        },
      },
      'Check email now',
    );
    if (live()) {
      // Nothing read here is kept on the device (sign-in codes come by email), so with no internet there is nothing to show.
      const noNet = { error: new Error('Failed to fetch') };
      const { data: rows, error } = await (navigator.onLine === false
        ? noNet
        : Promise.race([
            A.sb
              .from('order_mail')
              .select('id,mailbox,sender,subject,received_at,read_at,result')
              .order('received_at', { ascending: false })
              .limit(60),
            new Promise(ok => setTimeout(() => ok(noNet), 12000)),
          ]));
      if (error && A.netFail(error)) {
        st.replaceWith(
          A.offCard({
            what: 'Reading your mailboxes',
            by: 'if the email is open on your phone, copy it and paste it in the box below. The app reads it right here.',
          }),
        );
      } else if (error) {
        st.replaceChildren(
          h(
            'p',
            null,
            'Email watch is not set up in the database yet. Run supabase/order-watch.sql (also in the go-live file).',
          ),
          A.sqlLinks ? A.sqlLinks('order-watch.sql') : '',
        );
      } else {
        const by = m => (rows || []).filter(r => r.mailbox === m);
        const line = (m, name) => {
          const r = by(m);
          return h(
            'li',
            null,
            h('b', null, name + ': '),
            r.length ? 'connected, newest vendor email ' + when(r[0].received_at) : 'not connected',
          );
        };
        st.replaceChildren(
          h('h2', null, 'Mailboxes'),
          h('ul', null, line('zoho', 'Zoho Mail (store inbox)'), line('gmail', 'Gmail')),
          h(
            'p',
            { class: 'small muted' },
            'Checked every 30 minutes. ' + (status.at ? 'Last read in this app ' + A.fmtTime(status.at) + '.' : ''),
          ),
          h(
            'div',
            { class: 'row' },
            nowBtn,
            h('a', { class: 'btn ghost', href: '#/allin' }, 'Are my orders all in?'),
            h('a', { class: 'btn ghost', href: '#/orderlog' }, 'Order log'),
          ),
        );
        const codes = (rows || []).filter(
          r =>
            /Code \d/.test(r.result || '') &&
            CODES.some(d => isFrom(r.sender, d)) &&
            Date.now() - new Date(r.received_at) < 3 * 864e5,
        );
        if (codes.length)
          v.append(
            h(
              'div',
              { class: 'card amber' },
              h('h2', null, 'A code to type in'),
              codes.map(r =>
                h(
                  'p',
                  null,
                  h('b', null, (/Code (\d+)/.exec(r.result) || [])[1]),
                  ' from ' + r.sender + ' · ' + when(r.received_at),
                ),
              ),
            ),
          );
        if ((rows || []).length)
          v.append(
            h(
              'div',
              { class: 'card' },
              h('h2', null, 'What it read'),
              h(
                'div',
                { class: 'list' },
                rows.map(r =>
                  h(
                    'div',
                    { class: 'item' },
                    h('b', null, r.subject || '(no subject)'),
                    h(
                      'span',
                      { class: 'small muted' },
                      [when(r.received_at), r.sender, r.mailbox === 'gmail' ? 'Gmail' : 'Zoho']
                        .filter(Boolean)
                        .join(' · '),
                    ),
                    h(
                      'span',
                      { class: 'small' },
                      r.read_at
                        ? r.result || ''
                        : asks.some(x => x.m.id === r.id)
                          ? 'Waiting for your answer, at the top'
                          : 'Waiting to be read (opens with the app)',
                    ),
                  ),
                ),
              ),
            ),
          );
      }
    } else
      st.replaceChildren(
        h(
          'p',
          null,
          'Email watch reads your mailboxes through the shared database, so it works in your store account, not the sample store. Pasting an email below works everywhere.',
        ),
      );

    // paste any email
    const ta = h('textarea', {
      rows: '5',
      'aria-label': 'Paste a vendor or bank email',
      placeholder: 'Paste any order, shipping, cancellation or bill email here',
    });
    const res = h('div');
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'Paste an email'),
        h(
          'p',
          { class: 'small muted' },
          "For an email that went somewhere the app doesn't watch. The same reader as the automatic one, so nothing gets counted twice.",
        ),
        ta,
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () => {
                const r = readEmail(ta.value, {});
                res.replaceChildren(h('p', { class: 'small' }, summary(r)));
                if (r.notices.length || r.bills.length || (r.stays || []).length)
                  res.append(
                    h(
                      'button',
                      {
                        class: 'btn sm',
                        type: 'button',
                        onclick: () => {
                          const n = useEmail(r, 'pasted', true);
                          toast(n ? 'Added' : 'Already had that one');
                          ta.value = '';
                          A.route();
                        },
                      },
                      'Use this',
                    ),
                  );
              },
            },
            'Read it',
          ),
        ),
        res,
      ),
    );

    // connect a mailbox: API keys and tokens, so owners only, under "For whoever set up the app" (zv258, zv259)
    if (S().tier !== 'owner') {
      v.append(h('p', { class: 'small muted' }, 'The owner connects the store mailbox (technical steps, owner only).'));
      return;
    }
    v.append(
      (A.devFold || (x => x))(
        h(
          'div',
          null,
          h('h3', null, 'Connect a mailbox'),
          h(
            'p',
            { class: 'small' },
            "The app reads with a read-only key from Zoho or Google. It never sees your password, and it can't send, move or delete mail. It only keeps emails from these senders: Faire, Penguin Random House, Amazon, eBay, AbeBooks, U.S. Bank, some credit unions, Shopify and the city utility.",
          ),
          h('h3', null, 'Zoho Mail (the store inbox)'),
          h(
            'p',
            { class: 'small' },
            'This is the same connection that reads PRH ship notices. If shipments already show up on their own, it is connected. If not: the steps are in supabase/CATALOG.md under "Connecting the store mailbox" (a Zoho "Self Client" with read-only mail access; three Supabase secrets).',
          ),
          h('h3', null, 'Gmail'),
          h(
            'p',
            { class: 'small' },
            'Easiest: if some vendor email goes to a Gmail address, have Gmail pass it on to the store inbox. In Gmail: Settings, See all settings, Forwarding and POP/IMAP, Add a forwarding address (your store address; Gmail sends a code there, type it in). Then make a filter: From "faire.com OR amazon.com OR ebay.com OR abebooks.com OR prh.com", Forward it to the store address. Now one inbox has everything.',
          ),
          h(
            'p',
            { class: 'small' },
            'Or read Gmail directly (for a Google Workspace address): in Google Cloud, make a project, turn on the Gmail API, set the consent screen to Internal, and make an OAuth client. Get a refresh token with only the gmail.readonly scope, then add GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET and GMAIL_REFRESH_TOKEN as Supabase secrets. A personal @gmail.com address works too, but Google makes the token expire every 7 days until the app is verified, so forwarding is the better way there.',
          ),
          h('p', { class: 'small muted' }, 'Last checked Dec 4, 2026.'),
        ),
        'Connect a mailbox (owner only)',
      ),
    );
  }

  A.register({
    id: 'mailwatch',
    name: 'Email watch',
    what: 'Reads order, shipping and bill emails by themselves from the store inbox and Gmail, and feeds "Are my orders all in?", the order log and Bills. Read-only.',
    tiers: ['manager', 'owner'],
    views: { mailwatch: { t: 'Email watch', ic: '📬', render: view, min: 'manager' } },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      mailwatch:
        "Vendor and bank emails are read by themselves every 30 minutes. Paste one here only if it went to a mailbox the app doesn't watch.",
    });
  if (window.SSAreas && window.SSAreas.needs)
    window.SSAreas.needs.push(() =>
      !isMgr() || !asks.length
        ? []
        : [
            {
              t:
                asks.length > 1
                  ? asks.length + ' emails to check: a cancellation or a changed bill'
                  : 'Email to check: ' + summary(asks[0].r).slice(0, 120),
              href: '#/mailwatch',
              area: 'money',
              first: true,
            },
          ],
    );
  window.SSMailWatch = { readEmail, summary, useEmail, askFirst, addressOf, isFrom, asks, pull, status };
})();
