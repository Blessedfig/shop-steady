// Team voice, the hearing-out part (#/teamvoice). Christian, Dec 24 2026: someone should be able to "bitch about it in
// this thing", be heard even when the answer is no, have it weighed against what the store is aiming for, and have
// what's warranted reach the manager or owner, with the answer coming back down.
//   Staff   talk or type it, see who will read it first, check "Here's what I heard", then send it or keep it to
//           themselves. They see when it's read, the answer and the reason, and can say "that doesn't settle it",
//           which opens it again and sends it to the owner.
//   Store   serious ones first (a person handles those, nothing scores them), then what several people are saying,
//           then each post with a suggested answer and its reasons. A person always decides.
// With AI on, Claude fills in the same fields the by-hand version fills from plain rules (heard-data.js). It never
// sees a serious post or one sent without a name. Storage: supabase/team-voice.sql; in the demo, this browser.
// Nothing here is linked to the employee file or to "Performance or personal?".
(function () {
  const A = window.SSApp,
    H = window.SSHeard;
  if (!A || !H) return;
  const { h, head, toast, isoDay, addDays, uid } = A;
  const S = () => A.state();
  const today = () => isoDay(new Date());
  const live = () => !A.demo && !!A.sb;
  const isMgr = () => A.RANK[A.tierHere()] >= A.RANK.manager;
  const isOwner = () => A.tierHere() === 'owner';
  // The store tablet has one sign-in for everybody, so there a post belongs to whoever tapped in with a PIN.
  const tapped = () => !!A.whoNow();
  const shared = () => A.sharedTablet() || tapped();
  const nobody = () => shared() && !tapped(); // nobody tapped in: nothing on this tablet is "yours"
  const KIND = {
    gripe: 'A rant (let it out)',
    idea: 'An idea',
    concern: 'A worry',
    want: 'Something I need',
    question: 'A question',
    praise: 'A shout-out',
  };
  const OFTEN = { once: 'It happened once', some: 'It happens now and then', always: 'It happens most shifts' };
  const LATE_DAYS = 7;

  // What the store is aiming for: up to three lines the owner writes, that everyone reads and posts are weighed against.
  const book = () => {
    const s = S();
    s.handbook = s.handbook || {};
    return (s.handbook[s.site] = s.handbook[s.site] || {});
  };
  const aims = () => (Array.isArray(book().aims) ? book().aims : []).filter(a => a && a.t);
  const rules = () => (A.storeRules ? A.storeRules() : []);

  // ---------- keys: how a post without a name finds its way back to the phone that wrote it ----------
  const KEYS = () => 'ss-heard-keys:' + S().site + ':' + A.me();
  const keys = () => {
    if (nobody()) return [];
    try {
      return JSON.parse(localStorage.getItem(KEYS()) || '[]');
    } catch (e) {
      return [];
    }
  };
  const keepKey = k => {
    if (nobody()) return;
    try {
      localStorage.setItem(KEYS(), JSON.stringify([k, ...keys()].slice(0, 100)));
    } catch (e) {}
  };
  // Posts carry a date but no time (a time next to the schedule would name the writer), so this device remembers the
  // order it sent them in, for the writer's own list.
  const ORDER = 'ss-heard-order';
  const order = () => {
    try {
      return JSON.parse(localStorage.getItem(ORDER) || '[]');
    } catch (e) {
      return [];
    }
  };
  const newestFirst = list => {
    const o = order(),
      at = x => (o.includes(x.id) ? o.indexOf(x.id) : o.length);
    return list.slice().sort((a, b) => b.day.localeCompare(a.day) || at(a) - at(b));
  };
  const newKey = () =>
    [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

  // ---------- reading and saving ----------
  function demoList() {
    const s = S();
    s.voice = s.voice || { cust: [], staff: [], checkins: [] };
    if (!Array.isArray(s.voice.heard)) {
      const d = n => addDays(today(), -n);
      const one = (n, kind, topic, said, by, more) =>
        Object.assign(
          {
            id: uid(),
            site: 'main',
            day: d(n),
            kind,
            topic,
            said,
            by,
            to: 'both',
            status: 'open',
            thread: [],
            guess: {},
          },
          more,
        );
      s.voice.heard = [
        one(
          1,
          'gripe',
          'equipment',
          'The label printer jams every single morning and I look like an idiot in front of people. (sample)',
          'Alex (sample)',
          { often: 'always' },
        ),
        one(4, 'gripe', 'equipment', 'Printer jammed twice again today. (sample)', '', { often: 'always' }),
        one(
          9,
          'want',
          'equipment',
          'Can we get a new label printer? This one eats labels. (sample)',
          'Jordan (sample)',
          { fix: 'A $90 printer', often: 'some', guess: { cost: 'some', undo: true, helps: 'yes' } },
        ),
        one(
          2,
          'gripe',
          'customers',
          'I am so tired of people who photograph books and then buy them online. (sample)',
          'Jordan (sample)',
          { fix: 'Ban phones in the store', often: 'some' },
        ),
        one(3, 'want', 'stock', 'A step stool for the top manga shelf. (sample)', 'Alex (sample)', {
          fix: 'One folding stool by the shelf',
          often: 'always',
          guess: { cost: 'free', undo: true, helps: 'yes' },
        }),
        one(8, 'gripe', 'schedule', 'Closing alone on Saturdays is a lot. (sample)', '', { often: 'always' }),
      ];
      A.save(true);
    }
    return s.voice.heard;
  }
  const demoMine = x => x.site === S().site && ((x.key && keys().includes(x.key)) || (x.by && x.by === A.me()));
  let store = [], // what the store side has loaded, for this screen, Today and the summary
    storeAt = '';
  const ERR = /could not find the function|schema cache|does not exist/i;
  const plainErr = e =>
    live() && navigator.onLine === false
      ? "You're offline, so it isn't sent. Keep this open and try again when you're back online."
      : ERR.test(e.message || '')
        ? // Wave 7 (zv314 #2): the owner gets what it does and who turns it on, not a dead end
          isOwner()
          ? 'Team voice is not on yet. It lets your team send you ideas and worries, by name or without a name. You turn it on with one setup step: Settings > Finish setup.'
          : A.RANK[A.tierHere()] >= A.RANK.manager
            ? 'Team voice is not on yet. The owner turns it on with one setup step. Until then, staff can say it in person.'
            : 'Team voice is not on yet. The owner turns it on. Until then, please say it in person.'
        : A.plain(e.message || 'It did not go through. Try again.');
  async function call(fn, args) {
    const { data, error } = await A.sb.rpc(fn, args);
    if (error) throw error;
    return data;
  }
  const who = () => ({ p_keys: keys(), p_shared: shared() });
  const api = {
    async send(rec) {
      const id = live() ? await call('voice_send', { p: rec }) : uid();
      try {
        localStorage.setItem(ORDER, JSON.stringify([id, ...order()].slice(0, 100)));
      } catch (e) {}
      if (live()) return;
      demoList().push({
        id,
        site: rec.site,
        day: today(),
        kind: rec.kind,
        topic: rec.topic,
        said: rec.said,
        fix: rec.fix,
        often: rec.often,
        score: rec.score,
        serious: rec.serious || null,
        to: rec.to,
        guess: rec.guess || {},
        by: rec.anon ? '' : A.me(),
        key: rec.key,
        status: 'open',
        thread: [],
      });
      A.save();
    },
    async mine() {
      return newestFirst(
        live()
          ? (await call('voice_mine', Object.assign({ p_site: S().site }, who()))) || []
          : demoList().filter(demoMine),
      );
    },
    async list() {
      if (!isMgr()) return [];
      // the server goes by the login; on the owner's shared tablet a manager may be the one tapped in
      if (live())
        store = ((await call('voice_list', { p_site: S().site })) || []).filter(x => isOwner() || x.to !== 'owner');
      else store = demoList().filter(x => x.site === S().site && (isOwner() || x.to === 'both'));
      storeAt = S().site;
      return store;
    },
    async seen(ids) {
      if (!ids.length) return;
      if (live()) return call('voice_seen', { p_ids: ids });
      demoList().forEach(x => ids.includes(x.id) && (x.seen = x.seen || today()));
      A.save(true);
    },
    async answer(x, p) {
      if (live()) return call('voice_answer', { p_id: x.id, p });
      if (x.answer) x.thread.push(Object.assign({ who: 'store' }, x.answer));
      x.answer = { outcome: p.outcome, why: p.why, by: A.me(), day: today(), again: p.again || null };
      x.status = 'answered';
      if (p.board) {
        x.board = p.board;
        x.boardOn = today();
      }
      A.save();
    },
    async pass(x, note) {
      if (live()) return call('voice_pass', { p_id: x.id, p_note: note });
      x.passed = today();
      x.pass_note = note;
      A.save();
    },
    async reply(x, settled, text) {
      if (live()) return call('voice_reply', Object.assign({ p_id: x.id, p_settled: settled, p_text: text }, who()));
      if (settled) x.status = 'settled';
      else {
        x.thread.push(Object.assign({ who: 'store' }, x.answer), { who: 'team', text, day: today() });
        x.answer = null;
        x.status = 'open';
        x.passed = today();
      }
      A.save();
    },
    async takeBack(x) {
      if (live()) return call('voice_takeback', Object.assign({ p_id: x.id }, who()));
      const l = demoList();
      l.splice(l.indexOf(x), 1);
      A.save();
    },
    async board() {
      if (live()) return call('voice_board', { p_site: S().site });
      return demoList()
        .filter(x => x.site === S().site && x.board)
        .map(x => ({ day: x.boardOn, t: x.board }));
    },
  };
  const last = {}; // what each list showed last time (see lists())
  // Runs one tap's work: the button waits, errors show in plain words, and what was typed stays.
  async function act(btn, work, done) {
    if (btn) btn.disabled = true;
    try {
      await work();
      for (const k in last) delete last[k]; // what was on screen is out of date now, so nothing old is painted first
      if (done) toast(done);
      A.route();
    } catch (e) {
      toast(plainErr(e));
      if (btn) btn.disabled = false;
    }
  }

  // ---------- reading it back: plain rules first, Claude on top when the store has AI on ----------
  function readByRules(d) {
    const rule = H.ruleFor(d.what, rules());
    return {
      topic: H.topicOf(d.what + ' ' + d.fix),
      serious: H.seriousOf(d.what + ' ' + d.fix),
      rule: rule ? rule.id : '',
      guess: {},
    };
  }
  async function readBack(d) {
    const r = readByRules(d);
    if (r.serious || d.anon || nobody() || !live() || !A.ai || !A.ai.ready()) return r;
    try {
      const { data, error } = await A.sb.functions.invoke('hear-out', {
        body: {
          mode: 'read',
          site: S().site,
          text: d.what,
          fix: d.fix,
          kind: d.kind,
          rules: rules().map(x => ({ id: x.id, rule: x.rule })),
          aims: aims().map(a => a.t),
        },
      });
      if (error) {
        let code = '';
        try {
          code = (await error.context.json()).error;
        } catch (e) {}
        if (code === 'ai-cap') A.ai.noteCap();
        return r;
      }
      return {
        topic: H.TOPICS[data.topic] ? data.topic : r.topic,
        serious: H.SERIOUS[data.serious] ? data.serious : null,
        rule: rules().some(x => x.id === data.rule) ? data.rule : r.rule,
        heard: data.heard || '',
        ai: true,
        guess: data.guess || {},
      };
    } catch (e) {
      return r;
    }
  }

  // Dec 27 (security read): the label is never guessed from the words (a coworker's harassment that mentions customers
  // must not read as a rude customer). Always the normal label.
  const label = k => (H.SERIOUS[k] || {}).t || 'Serious';

  // ---------- the staff side ----------
  // What is being written survives a background redraw, and is dropped when someone else taps in on a shared tablet.
  let draft = null;
  const myDraft = () => (draft && draft.by === A.me() && draft.site === S().site ? draft : null);

  function whoReads() {
    const ai = live() && A.ai && A.ai.ready();
    // Dec 27 anchor 13 (a12): one sentence on who reads it; the rest folds under "Your rights ›"
    return h(
      'div',
      { class: 'card calm heardwho' },
      h(
        'p',
        null,
        h('b', null, 'Who reads this: '),
        "the store manager and the owner (or just the owner, if you pick that). Coworkers can't see it." +
          (ai ? " The app's AI may help sort a post with your name on it." : ''),
      ),
      h('p', { class: 'small' }, h('b', null, 'Emergency? Call 911 first.')),
      h(
        'details',
        { class: 'small heardrights' },
        h('summary', null, 'Your rights ›'),
        h(
          'ul',
          null,
          h('li', null, "Owner only means the manager isn't told. Shift leads can't see it either."),
          h(
            'li',
            null,
            h('b', null, 'Your name goes with it unless you leave it off. '),
            'Then the app keeps no name and no login with it. In a small store, people may still guess from what you say.',
          ),
          h(
            'li',
            null,
            h('b', null, 'You are owed an answer. '),
            "Sometimes it will be no, with the reason. After a week without one, it goes on the owner's list.",
          ),
          h(
            'li',
            null,
            h('b', null, 'Someone in danger, harassed or not paid right? '),
            "That goes to a person as you wrote it. They have to act on it, so they can't promise to keep it fully secret.",
          ),
          ai
            ? h(
                'li',
                null,
                "Claude (the app's AI) may read a post that has your name on it, to help sort it. It never gets a post without a name. The app looks for words about harm, harassment or missing pay first and keeps those posts from Claude too, but it can miss some. To be sure, leave your name off.",
              )
            : null,
        ),
        h(
          'p',
          { class: 'small' },
          "It's fine to talk about pay and working conditions, here or with coworkers. Nothing you write here goes in your employee file by itself.",
        ),
        outside(),
      ),
    );
  }
  // Dec 27 (a12): the serious card folds the offices too, so a rude-customer post isn't a page of phone numbers
  function outside(open, title) {
    return h(
      'details',
      { class: 'small outsideoffices', open: open || null },
      h('summary', null, title || 'Is it about the owner, or not safe to say here? Offices outside the store'),
      h(
        'ul',
        null,
        H.OUTSIDE.map(o =>
          h(
            'li',
            null,
            h('b', null, o.t + ': '),
            o.who + ' ',
            h('a', { href: o.url, target: '_blank', rel: 'noopener' }, 'Their page'),
          ),
        ),
      ),
      h(
        'p',
        { class: 'muted' },
        'State numbers are for Wisconsin. In another state, look up your state labor department. Checked ' +
          A.fmtDate(H.CHECKED) +
          '.',
      ),
    );
  }

  function sayIt(v) {
    const d = myDraft() || {};
    const ta = h(
      'textarea',
      {
        name: 'what',
        rows: '8',
        maxlength: '4000',
        required: true,
        placeholder: "Say it how you'd say it to a friend.",
      },
      d.what || '',
    );
    const f = h(
      'form',
      { class: 'card grid' },
      h('label', { class: 'f' }, "What's on your mind", ta),
      A.talkButton ? A.talkButton(ta, true) : null,
      h(
        'label',
        { class: 'f' },
        'This is',
        h(
          'select',
          { name: 'kind' },
          Object.entries(KIND).map(([k, t]) => h('option', { value: k, selected: d.kind === k }, t)),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        "What would fix it? (skip it if you don't know)",
        h('input', { type: 'text', name: 'fix', maxlength: '600', value: d.fix || '' }),
      ),
      h(
        'label',
        { class: 'f' },
        'How often?',
        h(
          'select',
          { name: 'often' },
          h('option', { value: '' }, 'Skip'),
          Object.entries(OFTEN).map(([k, t]) => h('option', { value: k, selected: d.often === k }, t)),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'Who should read it?',
        h(
          'select',
          { name: 'to' },
          h('option', { value: 'both' }, 'Store manager and owner'),
          h('option', { value: 'owner', selected: d.to === 'owner' }, 'Owner only'),
        ),
      ),
      h(
        'label',
        { class: 'checkrow' },
        h('input', { type: 'checkbox', name: 'anon', checked: !!d.anon }),
        'Leave my name off',
      ),
      h('button', { class: 'btn', type: 'submit' }, 'Next: check what I heard'),
      h('p', { class: 'small muted' }, 'Nothing is sent yet.'),
    );
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const x = new FormData(f),
        get = k => String(x.get(k) || '').trim();
      if (!get('what')) return;
      const b = f.querySelector('button[type=submit]');
      b.disabled = true;
      b.textContent = 'Reading…';
      draft = {
        by: A.me(),
        site: S().site,
        what: get('what'),
        kind: get('kind'),
        fix: get('fix'),
        often: get('often'),
        to: get('to'),
        anon: !!x.get('anon'),
      };
      const mine = draft;
      mine.read = await readBack(mine);
      if (draft === mine) A.route();
    });
    v.append(f);
  }

  function checkIt(v) {
    const d = myDraft(),
      r = d.read,
      rule = rules().find(x => x.id === r.rule);
    const send = (e, extra) =>
      act(
        e.currentTarget,
        async () => {
          const key = newKey();
          await api.send(
            Object.assign(
              {
                site: S().site,
                kind: d.kind,
                topic: r.topic,
                said: d.what,
                fix: d.fix,
                often: d.often,
                to: d.to,
                anon: d.anon,
                shared: shared(),
                name: nobody() ? 'Store tablet' : A.me(),
                key,
                serious: r.serious || '',
                guess: Object.assign({}, r.guess, r.rule ? { rule: r.rule } : {}),
              },
              extra,
            ),
          );
          keepKey(key);
          // the alert carries no words from the post: a phone's lock screen is not private
          if (A.pushOut)
            A.pushOut(
              'team',
              r.serious ? 'Someone needs you to read this today' : 'New in Team voice',
              'Open the app to read it.',
              '#/teamvoice',
              d.to === 'owner' ? 'owner' : '',
            );
          draft = null;
        },
        'Sent. Thank you for saying it.',
      );
    const back = h(
      'button',
      {
        class: 'btn ghost',
        type: 'button',
        onclick: () => {
          d.read = null;
          A.route();
        },
      },
      'Change it',
    );
    const drop = h(
      'button',
      {
        class: 'btn quiet',
        type: 'button',
        onclick: () => {
          draft = null;
          toast('Gone. It was never sent.');
          A.route();
        },
      },
      "I just needed to say it. Don't send",
    );
    const said = h('blockquote', { class: 'heardsaid' }, d.what);
    const to = h(
      'select',
      { onchange: e => (d.to = e.target.value) },
      h('option', { value: 'both' }, 'Store manager and owner'),
      h('option', { value: 'owner', selected: d.to === 'owner' }, 'Owner only'),
    );

    if (r.serious) {
      const self = r.serious === 'self';
      v.append(
        h(
          'div',
          { class: 'card warn', role: 'status' },
          h('h2', null, self ? "I'm glad you said it" : 'This one goes straight to a person'),
          self
            ? h(
                'p',
                null,
                'You matter more than any of this. You can ',
                h('a', { href: 'tel:988' }, 'call'),
                ' or ',
                h('a', { href: 'sms:988' }, 'text 988'),
                ' any time, day or night, and talk to someone. In danger right now? Call 911. You choose whether to send this to the store.',
              )
            : h(
                'p',
                null,
                h('b', null, label(r.serious, d.what) + '. '),
                "Nobody scores this or files it as an idea. They'll read exactly what you wrote. In danger right now? Call 911.",
              ),
          said,
          h('label', { class: 'f' }, 'Who should read it? If it is about the store manager, pick owner only.', to),
          d.anon
            ? h(
                'p',
                { class: 'small' },
                "Your name is off. They can still act, but they can't ask you what happened. You can go back and add it.",
              )
            : null,
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              { class: 'btn', type: 'button', onclick: send },
              d.to === 'owner' ? 'Send it' : 'Send it to a person',
            ),
            back,
            drop,
          ),
          h(
            'button',
            {
              class: 'linkbtn small',
              type: 'button',
              onclick: () => {
                r.serious = null;
                A.route();
              },
            },
            "It isn't that kind of thing. Sort it like the rest",
          ),
          outside(false, 'Outside offices that can help ›'),
        ),
      );
      return;
    }
    v.append(
      h(
        'div',
        { class: 'card', role: 'status' },
        h('h2', null, "Here's what I heard"),
        r.heard ? h('p', null, r.heard) : null,
        said,
        d.fix ? h('p', null, h('b', null, 'Your fix: '), d.fix) : null,
        h(
          'label',
          { class: 'f' },
          "It's about",
          h(
            'select',
            { onchange: e => (r.topic = e.target.value) },
            Object.entries(H.TOPICS).map(([k, t]) => h('option', { value: k, selected: r.topic === k }, t.t)),
          ),
        ),
        rule
          ? h(
              'div',
              { class: 'heardrule' },
              h('p', null, h('b', null, 'A store rule may be about this: '), rule.rule),
              rule.you ? h('p', { class: 'small' }, h('b', null, 'Why it is there: '), rule.you) : null,
              h(
                'p',
                { class: 'small muted' },
                'Still think it should change? Send it. Rules change when people say what they get in the way of.',
              ),
            )
          : null,
        aims().length
          ? h(
              'div',
              null,
              h('p', { class: 'small' }, h('b', null, 'It will be weighed against what this store is aiming for:')),
              h(
                'ul',
                { class: 'small' },
                aims().map(a => h('li', null, a.t)),
              ),
            )
          : null,
        h(
          'p',
          { class: 'small muted' },
          'Goes to: ' +
            (d.to === 'owner' ? 'the owner only' : 'the store manager and the owner') +
            ' · ' +
            (d.anon ? 'no name on it' : 'from ' + A.me()) +
            (r.ai ? ' · Claude helped sort it' : ''),
        ),
        h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: send }, 'Send it'), back, drop),
        h(
          'button',
          {
            class: 'linkbtn small',
            type: 'button',
            onclick: () => {
              r.serious = 'danger';
              A.route();
            },
          },
          'This is serious. Send it straight to a person',
        ),
      ),
    );
  }

  const outcome = a => H.OUTCOMES[a.outcome] || H.OUTCOMES.talk;
  function thread(x) {
    if (!(x.thread || []).length) return null;
    return h(
      'details',
      { class: 'small' },
      h('summary', null, 'What was said before'),
      x.thread.map(t =>
        h(
          'p',
          null,
          h('b', null, (t.who === 'team' ? x.by || 'No name' : t.by || 'The store') + ', ' + A.fmtDate(t.day) + ': '),
          t.who === 'team' ? t.text : outcome(t).t + '. ' + t.why,
        ),
      ),
    );
  }

  function mineCard(x) {
    const box = h(
      'div',
      { class: 'item' },
      h('b', null, x.said),
      h(
        'span',
        { class: 'small muted' },
        A.fmtDate(x.day) +
          ' · ' +
          (x.by ? 'with your name' : 'no name') +
          (x.to === 'owner' ? ' · owner only' : '') +
          ' · ',
        h(
          'span',
          { class: 'chip ' + (x.answer ? 'calm' : x.seen ? 'grey' : 'amber') },
          x.status === 'settled'
            ? 'Settled'
            : x.answer
              ? 'Answered'
              : x.seen
                ? 'Read ' + A.fmtDate(x.seen)
                : 'Sent, not read yet',
        ),
      ),
      thread(x),
    );
    if (x.answer)
      box.append(
        h(
          'div',
          { class: 'heardanswer' },
          h('p', null, h('span', { class: 'chip ' + outcome(x.answer).chip }, outcome(x.answer).t)),
          h('p', null, x.answer.why),
          h(
            'p',
            { class: 'small muted' },
            (x.answer.by || 'The store') +
              ', ' +
              A.fmtDate(x.answer.day) +
              (x.answer.again ? ' · looking at it again ' + A.fmtDate(x.answer.again) : ''),
          ),
        ),
      );
    if (x.answer && x.status === 'answered') {
      const inp = h('input', {
        type: 'text',
        maxlength: '1000',
        'aria-label': 'What is still wrong',
        placeholder: 'What is still wrong?',
      });
      const more = h(
        'div',
        { class: 'row', hidden: true },
        inp,
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: e =>
              inp.value.trim()
                ? act(e.currentTarget, () => api.reply(x, false, inp.value.trim()), 'Sent to the owner')
                : inp.focus(),
          },
          'Send to the owner',
        ),
      );
      more.dataset.keepopen = '';
      box.append(
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: e => act(e.currentTarget, () => api.reply(x, true, ''), 'Good. Thanks for telling us.'),
            },
            'That settles it',
          ),
          h(
            'button',
            {
              class: 'btn quiet sm',
              type: 'button',
              onclick: () => {
                more.hidden = false;
                inp.focus();
              },
            },
            'Not yet',
          ),
        ),
        more,
      );
    }
    if (!x.seen && !x.answer)
      box.append(
        h(
          'button',
          {
            class: 'linkbtn small',
            type: 'button',
            onclick: e => act(e.currentTarget, () => api.takeBack(x), 'Taken back'),
          },
          'Take it back',
        ),
      );
    return box;
  }

  const CHECKIN = [
    'How was this week, 1 to 5?',
    'What got in your way?',
    'What would make your job easier?',
    'Anything you want the owner to know?',
  ];
  function checkin(v, mine) {
    const f = h(
      'form',
      { class: 'card grid' },
      h('h2', null, 'Weekly check-in'),
      h('p', { class: 'small muted' }, 'Two minutes. The store manager and the owner read it. Skip any question.'),
      CHECKIN.map((q, i) =>
        h(
          'label',
          { class: 'f' },
          q,
          i === 0
            ? h(
                'select',
                { name: 'q0' },
                ['', '1', '2', '3', '4', '5'].map(n => h('option', { value: n }, n || 'Pick one')),
              )
            : h('input', { type: 'text', name: 'q' + i, maxlength: '300' }),
        ),
      ),
      h('label', { class: 'checkrow' }, h('input', { type: 'checkbox', name: 'anon' }), 'Leave my name off'),
      h('button', { class: 'btn ghost', type: 'submit' }, 'Send check-in'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        a = CHECKIN.slice(1)
          .map((q, i) => [q, String(d.get('q' + (i + 1)) || '').trim()])
          .filter(x => x[1]),
        score = +d.get('q0') || null;
      if (!score && !a.length) return toast('Answer at least one question first.');
      const said = a.map(x => x.join(' ')).join('\n') || 'Only a score this week.',
        key = newKey();
      act(
        f.querySelector('button[type=submit]'),
        async () => {
          // a check-in can hold something serious too, and then it goes to a person like any other post
          await api.send({
            site: S().site,
            kind: 'checkin',
            topic: H.topicOf(said),
            said,
            score,
            to: 'both',
            anon: !!d.get('anon'),
            shared: shared(),
            name: nobody() ? 'Store tablet' : A.me(),
            key,
            serious: H.seriousOf(a.map(x => x[1]).join('. ')) || '',
          });
          keepKey(key);
        },
        'Check-in sent',
      );
    });
    const last = mine.find(x => x.kind === 'checkin');
    if (!last) return v.append(f);
    v.append(
      h(
        'div',
        { class: 'card calm mycheckin', role: 'status' },
        h('h2', null, 'Your check-in, ' + A.fmtDate(last.day)),
        last.score ? h('p', null, last.score + ' of 5') : null,
        last.said.split('\n').map(t => h('p', null, t)),
        h('p', { class: 'small muted' }, last.by ? 'Sent with your name.' : 'Sent anonymously.'),
        last.answer ? h('p', null, h('b', null, (last.answer.by || 'The store') + ': '), last.answer.why) : null,
      ),
      h('details', { class: 'card' }, h('summary', null, h('b', null, 'Send another check-in')), f),
    );
  }

  // Paints what this screen had last time at once (so typing and folds survive a redraw), then swaps in fresh posts,
  // unless someone is in the middle of typing or has an answer open.
  const inUse = box =>
    box.contains(document.activeElement) ||
    !!box.querySelector('.list details[open]') ||
    [...box.querySelectorAll('.mycheckin ~ details input, form input[type=text]')].some(
      i => i.value !== i.defaultValue,
    );
  function lists(box, slot, load, paint) {
    const id = slot + ':' + S().site + ':' + A.me() + ':' + A.tierHere(),
      had = last[id];
    if (had) paint(box, had.data);
    load()
      .then(data => {
        const text = JSON.stringify(data);
        last[id] = { data, text };
        if ((had && had.text === text) || !box.isConnected || (had && inUse(box))) return;
        box.replaceChildren();
        paint(box, data);
      })
      .catch(e => {
        if (had) return;
        const off = live() && navigator.onLine === false;
        box.append(
          h(
            'p',
            { class: 'muted' },
            off ? "You're offline. Posts and answers show when you're back online." : plainErr(e),
          ),
          !off && isOwner() && ERR.test(e.message || '') && A.viewOn('golive')
            ? h('a', { class: 'btn sm voiceon', href: '#/golive' }, 'Turn it on: Finish setup ›')
            : '',
        );
      });
  }
  const loadMine = async () => {
    const [mine, board] = await Promise.all([api.mine(), api.board()]);
    answered = mine.filter(x => x.status === 'answered').length;
    return { mine, board };
  };

  function staffLists(box, { mine, board }) {
    if (nobody())
      box.append(
        h(
          'p',
          { class: 'small muted' },
          'On the store tablet, tap in with your PIN first to see your own posts and answers.',
        ),
      );
    const posts = mine.filter(x => x.kind !== 'checkin');
    if (posts.length)
      box.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, "What you've said"),
          h('div', { class: 'list' }, posts.map(mineCard)),
        ),
      );
    if ((board || []).length)
      box.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'You said, we did'),
          h(
            'ul',
            null,
            board.map(b => h('li', null, b.t + ' ', h('span', { class: 'small muted' }, A.fmtDate(b.day)))),
          ),
        ),
      );
    checkin(box, mine);
  }

  // ---------- the store side ----------
  // A fold with a form in it. While it is open, a background sync waits instead of redrawing over what is being typed.
  function fold(label, body) {
    const mark = h('span', { hidden: true, 'data-keepopen': '' }),
      d = h('details', null, h('summary', null, label), mark, body);
    d.addEventListener('toggle', () => (mark.hidden = !d.open));
    return d;
  }

  const OWNERS = ['harass', 'unfair', 'threat', 'theft', 'wages'];
  const ownerOnly = x => OWNERS.includes(x.serious) && !isOwner();
  const open = x => x.status === 'open';
  const late = x => open(x) && x.day <= addDays(today(), -LATE_DAYS);
  // what belongs on the owner's list: serious, sent up, meant only for them, or left without an answer for a week
  const forOwner = x => open(x) && (x.serious || x.passed || x.to === 'owner' || late(x));

  function answerForm(x, w) {
    const why = h(
        'textarea',
        { rows: '3', maxlength: '1000', required: true, placeholder: 'The reason, in your words' },
        H.OUTCOMES[w.out].start,
      ),
      sel = h(
        'select',
        null,
        Object.entries(H.OUTCOMES).map(([k, o]) => h('option', { value: k, selected: k === w.out }, o.t)),
      ),
      again = h('input', {
        type: 'date',
        value: H.OUTCOMES[w.out].again ? addDays(today(), H.OUTCOMES[w.out].again) : '',
      }),
      board = h('input', { type: 'text', maxlength: '300', placeholder: 'Example: New label printer is here' }),
      starts = Object.values(H.OUTCOMES).map(o => o.start.trim());
    sel.addEventListener('change', () => {
      const o = H.OUTCOMES[sel.value];
      if (!why.value.trim() || starts.includes(why.value.trim())) why.value = o.start;
      again.value = o.again ? addDays(today(), o.again) : '';
    });
    const f = h(
      'form',
      { class: 'grid' },
      h('label', { class: 'f' }, 'Your answer', sel),
      h('label', { class: 'f' }, 'Why (they see this)', why),
      h('label', { class: 'f' }, 'Look at it again on (optional)', again),
      x.serious ? null : h('label', { class: 'f' }, 'Tell the whole team what changed (optional, no names)', board),
      h('button', { class: 'btn', type: 'submit' }, 'Send the answer'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const t = why.value.trim();
      if (starts.includes(t) || t.length < 10) {
        toast('Finish the reason first. A reason is what makes a no feel fair.');
        why.focus();
        return;
      }
      act(
        f.querySelector('button[type=submit]'),
        () =>
          api.answer(x, {
            outcome: sel.value,
            why: t,
            again: again.value || null,
            board: x.serious ? '' : board.value.trim(),
          }),
        'Answer sent',
      );
    });
    return f;
  }

  const picks = {}; // the manager's quick answers, kept while they work through the list
  function storeCard(x, pats) {
    const g = (picks[x.id] = picks[x.id] || Object.assign({}, x.guess)),
      pat = pats.find(p => p.ids.includes(x.id)),
      rule = g.rule && rules().find(r => r.id === g.rule);
    const box = h('div', { class: 'item' + (x.serious ? ' heardserious' : ''), 'data-heard': x.id });
    const w = H.weigh({ post: x, pattern: pat, rule, cost: g.cost, undo: g.undo, helps: g.helps, fit: g.fit });
    const pick = (label, k, opts) =>
      h(
        'label',
        { class: 'f' },
        label,
        h(
          'select',
          {
            onchange: e => {
              const val = e.target.value;
              g.touched = true;
              g[k] = val === 'true' ? true : val === 'false' ? false : val || undefined;
              box.replaceWith(storeCard(x, pats));
            },
          },
          h('option', { value: '' }, 'Not sure'),
          opts.map(([val, t]) => h('option', { value: val, selected: String(g[k]) === val }, t)),
        ),
      );
    A.add(
      box,
      x.serious
        ? h('span', { class: 'chip red' }, label(x.serious, x.said))
        : h('span', { class: 'chip grey' }, (H.TOPICS[x.topic] || H.TOPICS.other).t),
      h('b', { class: 'heardtext' }, x.said),
      x.fix ? h('p', null, h('b', null, 'Their fix: '), x.fix) : null,
      h(
        'span',
        { class: 'small muted' },
        [
          x.by || 'No name',
          A.fmtDate(x.day),
          OFTEN[x.often],
          x.score ? x.score + ' of 5 this week' : null,
          x.to === 'owner' ? 'owner only' : null,
        ]
          .filter(Boolean)
          .join(' · '),
        x.passed ? h('span', { class: 'chip amber' }, 'Sent up to the owner') : null,
        late(x) ? h('span', { class: 'chip amber' }, 'Waiting over a week') : null,
      ),
      x.pass_note ? h('p', { class: 'small' }, h('b', null, "Manager's note: "), x.pass_note) : null,
      thread(x),
      h(
        'div',
        { class: 'heardweigh' },
        h('p', null, h('b', null, (x.serious ? '' : 'Suggestion: ') + w.t)),
        h(
          'ul',
          { class: 'small' },
          w.why.map(t => h('li', null, t)),
        ),
        rule ? h('p', { class: 'small' }, h('b', null, 'The rule: '), rule.rule) : null,
      ),
      H.careful(x)
        ? h(
            'p',
            { class: 'small heardcare' },
            h('b', null, 'Careful: '),
            x.serious
              ? "don't discipline or change the hours of anyone who reports something like this. "
              : 'this may be talk the law protects. You can say no. Never punish the asking. ',
            h(
              'a',
              {
                href: '#heardlaw',
                onclick: e => {
                  e.preventDefault();
                  const l = document.getElementById('heardlaw');
                  if (l) {
                    l.open = true;
                    l.scrollIntoView({ block: 'center' });
                  }
                },
              },
              'What the law says',
            ),
          )
        : null,
      x.serious || x.kind === 'praise'
        ? null
        : h(
            'details',
            { class: 'small', open: picks[x.id].touched || null },
            h('summary', null, 'Weigh it: 4 quick questions'),
            h(
              'div',
              { class: 'grid g2' },
              pick('What would the fix cost?', 'cost', [
                ['free', 'Little or nothing'],
                ['some', 'Some money'],
                ['big', 'Real money'],
              ]),
              pick('Easy to undo?', 'undo', [
                ['true', 'Yes'],
                ['false', 'No'],
              ]),
              pick('Does it clearly help customers, the team or the money?', 'helps', [
                ['yes', 'Yes'],
                ['no', 'Not really'],
              ]),
              pick('Does it fit what the store is aiming for?', 'fit', [
                ['for', 'Yes'],
                ['against', 'It works against it'],
              ]),
            ),
          ),
      // A manager could close a complaint about themselves, and the owner never knew (stress test, Dec 24). These go to
      // the owner to answer (the database checks it too: voice_answer in team-voice.sql).
      ownerOnly(x)
        ? h(
            'p',
            { class: 'msg small' },
            h('b', null, 'The owner answers this one. '),
            'It is on their list already. Keep the person safe, change nothing about their hours, and add a note below if it helps.',
          )
        : fold(h('b', null, 'Answer'), answerForm(x, w)),
    );
    if (!isOwner() && !x.passed) {
      const note = h('input', {
        type: 'text',
        maxlength: '600',
        'aria-label': 'Note to the owner',
        placeholder: 'What the owner should know (optional)',
      });
      box.append(
        fold(
          'Send it up to the owner',
          h(
            'div',
            { class: 'row' },
            note,
            h(
              'button',
              {
                class: 'btn sm',
                type: 'button',
                onclick: e => act(e.currentTarget, () => api.pass(x, note.value.trim()), 'The owner will see it'),
              },
              'Send up',
            ),
          ),
        ),
      );
    }
    if (x.topic === 'equipment' && !x.serious && A.VIEWS.decide && A.viewOn('decide') && g.cost === 'big')
      box.append(h('a', { class: 'small', href: '#/decide' }, 'Work out the cost in Decisions'));
    return box;
  }

  function aimsCard() {
    const inputs = [0, 1, 2].map(i =>
      h('input', {
        type: 'text',
        name: 'aim' + i,
        maxlength: '140',
        value: (aims()[i] || {}).t || '',
        'aria-label': 'Aim ' + (i + 1),
        placeholder: [
          A.forKind(
            {
              bookstore: 'Example: customers leave with the right book',
              games: 'Example: new players feel welcome at the tables',
              cafe: 'Example: the line keeps moving and people still feel greeted',
              nocounter: 'Example: every house looks the same on every visit',
            },
            'Example: customers leave with what they came for',
          ),
          'Example: nobody closes alone',
          'Example: keep the lights paid',
        ][i],
      }),
    );
    const f = h(
      'form',
      {
        class: 'grid',
        onsubmit: e => {
          e.preventDefault();
          book().aims = inputs
            .map(x => x.value.trim())
            .filter(Boolean)
            .map(t => ({ id: uid(), t }));
          A.save();
          toast('Saved. Everyone sees these when they write.');
          A.route();
        },
      },
      inputs,
      h('button', { class: 'btn ghost', type: 'submit' }, 'Save'),
    );
    return h(
      'details',
      { class: 'card', open: !aims().length || null },
      h('summary', null, h('b', null, 'What this store is aiming for')),
      h(
        'p',
        { class: 'small muted' },
        'Up to three plain lines. Staff see them before they send, and posts are weighed against them, so a no has something to point to.',
      ),
      f,
    );
  }

  // Claude reads the open posts together and groups what they have in common. Only when asked, only without names,
  // never posts sent without a name or ones with serious words (the server leaves those out, supabase/functions/hear-out).
  function aiPatterns(list) {
    if (!live() || !A.ai) return null;
    if (!A.ai.ready()) return h('p', { class: 'small muted' }, A.ai.offLine('Reading all the posts together'));
    if (list.filter(x => x.by && !x.serious).length < 4) return null;
    const out = h('div');
    return h(
      'div',
      null,
      h(
        'button',
        {
          class: 'btn ghost sm',
          type: 'button',
          onclick: async e => {
            const b = e.currentTarget;
            b.disabled = true;
            b.textContent = 'Reading them all…';
            const { data, error } = await A.sb.functions.invoke('hear-out', {
              body: { mode: 'patterns', site: S().site, aims: aims().map(a => a.t) },
            });
            b.disabled = false;
            b.textContent = 'Have Claude read them all together';
            if (error) {
              let code = '';
              try {
                code = (await error.context.json()).error;
              } catch (_) {}
              if (code === 'ai-cap') A.ai.noteCap();
              out.replaceChildren(
                h(
                  'p',
                  { class: 'small muted' },
                  code === 'limit'
                    ? "That's today's limit. The list above still works."
                    : "Claude couldn't read them just now. The list above still works.",
                ),
              );
              return;
            }
            out.replaceChildren(
              ...((data.groups || []).length
                ? data.groups.map(g =>
                    h(
                      'div',
                      { class: 'item' },
                      h('b', null, g.what),
                      h('span', { class: 'small muted' }, g.n + ' posts'),
                      h('p', { class: 'small' }, h('b', null, 'Under it: '), g.cause),
                      h('p', { class: 'small' }, h('b', null, 'Smallest thing to try: '), g.try),
                    ),
                  )
                : [h('p', { class: 'small muted' }, 'Claude found no shared cause in these.')]),
              h('p', { class: 'small muted' }, "These are Claude's guesses. Ask the team before you act on one."),
            );
          },
        },
        'Have Claude read them all together',
      ),
      out,
    );
  }

  function storeSide(box, list) {
    const since = addDays(today(), -60),
      pats = H.patterns(list.filter(x => x.day >= since && x.status !== 'settled')),
      waiting = list.filter(open),
      serious = waiting.filter(x => x.serious),
      rest = waiting
        .filter(x => !x.serious)
        .sort((a, b) => (isOwner() ? !!forOwner(b) - !!forOwner(a) : 0) || a.day.localeCompare(b.day)),
      again = list.filter(x => x.status !== 'open' && x.answer && x.answer.again && x.answer.again <= today()),
      done = list.filter(x => !open(x));
    if (serious.length)
      box.append(
        h(
          'div',
          { class: 'card warn' },
          h('h2', null, 'Needs a person today'),
          h(
            'div',
            { class: 'list' },
            serious.map(x => storeCard(x, pats)),
          ),
        ),
      );
    if (pats.length)
      box.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'What keeps coming up'),
          h('p', { class: 'small muted' }, 'The same thing in 3 or more posts, last 60 days. Fix the cause once.'),
          h(
            'div',
            { class: 'list' },
            pats.map(p =>
              h(
                'div',
                { class: 'item' },
                h('b', null, H.TOPICS[p.topic].ic + ' ' + H.TOPICS[p.topic].t + (p.word ? ': "' + p.word + '"' : '')),
                h(
                  'span',
                  { class: 'small muted' },
                  p.n + ' posts, ' + (p.people >= 2 ? 'at least ' + p.people + ' people' : 'maybe one person'),
                ),
              ),
            ),
          ),
          aiPatterns(waiting),
        ),
      );
    else if (aiPatterns(waiting))
      box.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'What keeps coming up'),
          h('p', { class: 'small muted' }, 'Nothing has come up 3 times yet.'),
          aiPatterns(waiting),
        ),
      );
    box.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Waiting for an answer'),
        rest.length
          ? h(
              'div',
              { class: 'list' },
              rest.map(x => storeCard(x, pats)),
            )
          : h('p', { class: 'muted' }, serious.length ? 'Nothing else is waiting.' : 'Nobody is waiting on you.'),
      ),
    );
    if (again.length)
      box.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'You said you would look again'),
          h(
            'div',
            { class: 'list' },
            again.map(x =>
              h(
                'div',
                { class: 'item' },
                h('b', null, x.said),
                h('p', { class: 'small' }, outcome(x.answer).t + ': ' + x.answer.why),
                fold('Answer again', answerForm(x, { out: 'doing' })),
              ),
            ),
          ),
        ),
      );
    box.append(aimsCard());
    if (done.length)
      box.append(
        h(
          'details',
          { class: 'card' },
          h('summary', null, h('b', null, 'Answered (' + done.length + ')')),
          h(
            'div',
            { class: 'list' },
            done
              .slice(0, 40)
              .map(x =>
                h(
                  'div',
                  { class: 'item' },
                  h('b', null, x.said),
                  h(
                    'span',
                    { class: 'small muted' },
                    (x.by || 'No name') +
                      ' · ' +
                      A.fmtDate(x.day) +
                      (x.status === 'settled' ? ' · they said it settles it' : ''),
                  ),
                  x.answer ? h('p', { class: 'small' }, h('b', null, outcome(x.answer).t + ': '), x.answer.why) : null,
                ),
              ),
          ),
        ),
      );
    box.append(
      h(
        'details',
        { class: 'card', id: 'heardlaw' },
        h('summary', null, h('b', null, 'What the law says')),
        h(
          'ul',
          null,
          H.LAW.map(l => h('li', null, l[0] + ' ', h('a', { href: l[2], target: '_blank', rel: 'noopener' }, l[1]))),
        ),
        h(
          'p',
          { class: 'small muted' },
          'Checked ' +
            A.fmtDate(H.CHECKED) +
            '. This is a plain summary, not legal advice. For a serious one, call an employment lawyer.',
        ),
      ),
    );
    const unseen = list.filter(x => !x.seen).map(x => x.id);
    if (unseen.length) api.seen(unseen).catch(e => console.warn('Seen marks not saved', e));
  }

  // Posts from before Dec 24 2026 stay where they were written; their writer and the managers still see them.
  function older(v) {
    const list = (
      ((S().voice || {}).staff || []).filter(x => x.site === S().site && (isMgr() || (x.by && x.by === A.me()))) || []
    ).sort((a, b) => b.at.localeCompare(a.at));
    if (!list.length) return;
    v.append(
      h(
        'details',
        { class: 'card', open: (isMgr() && list.some(x => x.status === 'open')) || null },
        h('summary', null, h('b', null, 'Older posts (' + list.length + ')')),
        h(
          'div',
          { class: 'list' },
          list.map(x => {
            const it = h(
              'div',
              { class: 'item' },
              h('b', null, x.what),
              h(
                'span',
                { class: 'small muted' },
                (x.anon ? 'No name' : x.by) +
                  ' · ' +
                  A.fmtDate(x.at) +
                  ' · ' +
                  (x.status === 'open' ? 'Open' : 'Answered'),
              ),
              (x.replies || []).map(r => h('p', { class: 'small' }, h('b', null, r.by + ': '), r.text)),
            );
            if (isMgr()) {
              const inp = h('input', {
                type: 'text',
                name: 'r',
                maxlength: '300',
                'aria-label': 'Reply',
                placeholder: 'Reply',
              });
              it.append(
                h(
                  'form',
                  {
                    class: 'row',
                    onsubmit: e => {
                      e.preventDefault();
                      if (!inp.value.trim()) return;
                      (x.replies = x.replies || []).push({ by: A.me(), text: inp.value.trim() });
                      x.status = 'answered';
                      A.save();
                      A.route();
                    },
                  },
                  inp,
                  h('button', { class: 'btn sm', type: 'submit' }, 'Reply'),
                ),
              );
            }
            return it;
          }),
        ),
      ),
    );
  }

  let answered = 0; // answers this person hasn't settled yet, for the Front desk button
  function render(v) {
    const d = myDraft(),
      say = into => {
        if (d && d.read) return checkIt(into);
        into.append(whoReads());
        sayIt(into);
      };
    if (isMgr()) {
      v.append(
        head(
          'Team voice · ' + A.site().name,
          'What the team is saying',
          'Hear them out, then answer with a reason. The suggestion is a start; you decide.',
        ),
      );
      const box = h('div', { class: 'grid' });
      v.append(box);
      lists(box, 'store', api.list, storeSide);
      const mine = h('div', { class: 'grid' });
      say(mine);
      v.append(
        h(
          'details',
          { class: 'card', open: d || null },
          h('summary', null, h('b', null, 'Say something yourself')),
          mine,
        ),
      );
    } else {
      v.append(
        head(
          'Team voice · ' + A.site().name,
          'Let it out',
          'A rant, a worry, an idea. Say it however it comes. Every one is owed an answer.',
        ),
      );
      // Dec 27 (a12): a rude customer needs steps now, not a form: the starter card on Need a decision?
      if (A.VIEWS.away)
        v.append(
          h('p', { class: 'rudelink' }, h('a', { href: '#/away/rudeme' }, 'Rude or angry customer? What to do now ›')),
        );
      say(v);
      const box = h('div', { class: 'grid' });
      v.append(box);
      lists(box, 'staff', loadMine, staffLists);
    }
    older(v);
  }

  // ---------- Today, the Front desk button and the summary ----------
  // Signed in, the counts come from the server now and then; the screen itself always reads fresh.
  let checked = 0;
  async function refresh() {
    if (!live() || !A.myRole || navigator.onLine === false || document.visibilityState !== 'visible') return;
    if (storeAt === S().site && Date.now() - checked < 240000) return;
    checked = Date.now();
    try {
      if (isMgr()) {
        const was = JSON.stringify(waitingNow());
        await api.list();
        if (JSON.stringify(waitingNow()) !== was && /^#?\/?(home)?$/.test(location.hash)) A.route();
      } else {
        answered = ((await api.mine()) || []).filter(x => x.status === 'answered').length;
        storeAt = S().site;
      }
    } catch (e) {
      /* the screen says it in plain words when opened */
    }
  }
  const current = () =>
    live()
      ? storeAt === S().site
        ? store
        : []
      : demoList().filter(x => x.site === S().site && (isOwner() || x.to === 'both'));
  function waitingNow() {
    if (!isMgr()) return [];
    const list = current().filter(open),
      s = list.filter(x => x.serious).length,
      up = isOwner() ? list.filter(x => !x.serious && forOwner(x)).length : 0,
      rest = list.length - s - up,
      out = [];
    const plural = (n, t) => n + ' ' + t + (n > 1 ? 's' : '');
    if (s)
      out.push({
        t: plural(s, 'serious post') + ' in Team voice: read ' + (s > 1 ? 'them' : 'it') + ' today',
        href: '#/teamvoice',
        area: 'people',
        first: true,
      });
    if (up)
      out.push({
        t: plural(up, 'team post') + ' that ' + (up > 1 ? 'need' : 'needs') + ' the owner',
        href: '#/teamvoice',
        area: 'people',
      });
    if (rest)
      out.push({ t: plural(rest, 'team post') + ' waiting for an answer', href: '#/teamvoice', area: 'people' });
    return out;
  }
  if (window.SSAreas) window.SSAreas.needs.push(waitingNow);
  A.badges.teamvoice = () => {
    const n = live() ? answered : demoList().filter(x => demoMine(x) && x.status === 'answered').length;
    return n ? { t: n + ' answered', hot: true } : null;
  };
  if (!A.demo) {
    setInterval(refresh, 60000);
    document.addEventListener('ss-sync', refresh);
  }

  A.heard = { render, current, load: api.list, waitingNow };
})();
