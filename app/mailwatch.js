// Email watch: order, shipping, receipt and bill emails read by themselves, from every mailbox that is connected.
// The mailbox Edge Function keeps each vendor email once (Zoho Mail, and Gmail when connected; supabase/order-watch.sql).
// When a manager or the owner opens the app, each new email goes through ONE reader:
//   - "Are my orders all in?" (window.SSAllIn): Faire, PRH, Amazon, eBay and AbeBooks orders, shipments, cancellations
//   - "Bills and accounts" (window.SSBills): statements, due dates, past due, declined payments
// The same reader is behind the paste box here, so a pasted email and an automatic one can never disagree, and the
// two screens don't each keep their own copy of an email.
// The only manual step left is the physical one: counting the box when it comes in. Shopify's counts change only when
// someone presses "Add to Shopify now" on a box they checked in (allin.js), never by themselves.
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

  // ---------- one reader for every email ----------
  // meta.at: when the email came. The readers stamp "today" on what they find; an email read later keeps its own date.
  function readEmail(body, meta) {
    meta = meta || {};
    const text = String(body || ''),
      day = meta.at ? String(meta.at).slice(0, 10) : today(),
      now = today();
    const out = { notices: [], bills: [], code: '' };
    if (window.SSAllIn)
      out.notices = window.SSAllIn.readNotices(text).map(n => {
        if (!n.date || n.date === now) n.date = day;
        if (n.deliveredOn === now) n.deliveredOn = day;
        return n;
      });
    if (window.SSBills) {
      try {
        out.bills = window.SSBills.readBill(text, day) || [];
      } catch (e) {
        out.bills = [];
      }
    }
    // Airbnb booking confirmations and cancellations -> the stay list and Everything at a glance (glance.js)
    out.stays = [];
    if (window.SSGlance) {
      try {
        out.stays =
          window.SSGlance.readBooking(text, { at: meta.at || day, from: meta.from, subject: meta.subject }) || [];
      } catch (e) {
        out.stays = [];
      }
    }
    // a forwarding or sign-in check from Zoho or Google: show the code so it can be typed in
    const c = /(?:verification|confirmation) code[^0-9]{0,60}?(\d{4,9})\b/i.exec(plain(text));
    if (c && /zoho|google|gmail/i.test((meta.from || '') + ' ' + text.slice(0, 4000))) out.code = c[1];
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
  // add what an email said to the two screens; returns how many things changed
  function useEmail(r, how) {
    let n = 0;
    if (r.notices.length && window.SSAllIn) n += window.SSAllIn.addNotices(r.notices, how);
    if ((r.stays || []).length && window.SSGlance) n += window.SSGlance.addBookings(r.stays);
    if (r.bills.length && window.SSBills) {
      r.bills.forEach(window.SSBills.apply);
      window.SSBills.syncForecast();
      A.save();
      n += r.bills.length;
    }
    return n;
  }

  // ---------- automatic: new emails from the server ----------
  let running = false,
    lastRun = 0;
  const status = {};
  async function pull(manual) {
    if (!live() || !isMgr() || running) return status;
    running = true;
    lastRun = Date.now();
    try {
      for (let round = 0; round < 5; round++) {
        // up to 500 at a time, oldest first so the newest bill wins
        const { data, error } = await A.sb
          .from('order_mail')
          .select('id,mailbox,sender,subject,received_at,body')
          .is('read_at', null)
          .order('received_at')
          .limit(100);
        if (error) {
          status.error = /order_mail|schema cache|does not exist/.test(error.message) ? 'setup' : error.message;
          break;
        }
        if (!data.length) break;
        const done = [];
        let added = 0;
        data.forEach(m => {
          const r = readEmail(m.body || '', { at: m.received_at, from: m.sender, subject: m.subject });
          added += useEmail(r, m.mailbox === 'gmail' ? 'Gmail' : 'Zoho Mail');
          done.push({ id: m.id, result: summary(r) });
        });
        const rr = await A.sb.rpc('order_mail_read', { p: done });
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
      if (manual)
        toast(
          status.error
            ? 'Could not read: ' + status.error
            : status.read
              ? status.read + ' email' + (status.read > 1 ? 's' : '') + ' read, ' + (status.added || 0) + ' updates'
              : 'No new vendor email',
        );
    } finally {
      running = false;
    }
    return status;
  }
  // every time the app opens (and at most every 10 minutes after that) for a manager or the owner
  A.homeHooks.push(() => {
    if (Date.now() - lastRun > 10 * 60 * 1000)
      pull().then(() => {
        if (status.added && /^#\/(home)?$/.test(location.hash || '#/')) A.route();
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
      const { data: rows, error } = await A.sb
        .from('order_mail')
        .select('mailbox,sender,subject,received_at,read_at,result')
        .order('received_at', { ascending: false })
        .limit(60);
      if (error) {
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
          r => /Code \d/.test(r.result || '') && Date.now() - new Date(r.received_at) < 3 * 864e5,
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
                      r.read_at ? r.result || '' : 'Waiting to be read (opens with the app)',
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
                          const n = useEmail(r, 'pasted');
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
  window.SSMailWatch = { readEmail, summary, useEmail, pull, status };
})();
