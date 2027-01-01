// Meeting notes (#/meetings, manager and owner): an optional secretary for meetings, supplier talks and HR talks.
// Christian, Dec 24 2026: "it needs to be optional, because some people don't want to have conversations recorded for
// good reasons ... there needs to be an option to have a secretary assistant taking notes for you ... in my manager's seat."
//
// Three separate switches, all off for a new store:
//   1. the module itself (Modules screen)          -> typed notes
//   2. "Let it listen" (owner, on this screen)     -> speech to text, once every person there has said yes
//   3. "Also in HR and one-on-one talks" (owner)   -> only on a device that turns speech into words by itself
//
// What it never does: save sound; listen without a yes from everyone listed; send an HR or one-on-one talk to the app's
// AI; keep listening after you leave the screen; write down who said no.
//
// Data: S().hr.meetings [{id, site, kind, title, date, start, end, how:'listen'|'type', people:[name], yesAt, pauses,
//   decided:[t], open:[t], points:[t], todos:[{id, t, who, due, done}], words, wordsUntil, fixes:[{at, by, t}], by, at}]
//   'hr' is private to managers and the owner in the database (supabase/hr.sql). The owner's "only me" notes go to
//   S().duties[site].meetings, which only the owner can read (supabase/duties.sql). Settings: S().setup[site].meetings
//   {listen, hrListen, callName, callLink}: the database lets only the owner change them.
// A talk in progress lives on this device only (DRAFT) until it is saved or thrown away.
(function () {
  const A = window.SSApp;
  const D = window.SSMeetingsData;
  if (!A || !D) return;
  const { h, head, toast, isoDay, addDays, uid } = A;
  const S = () => A.state();
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const isMgr = () => RANK[A.tierHere()] >= 3 && (A.demo || !A.sb || RANK[A.myRole] >= 3);
  const isOwner = () => A.tierHere() === 'owner' && (A.demo || !A.sb || A.myRole === 'owner');
  const today = () => isoDay(new Date());
  const clock = at => A.clockAt(at);
  const kindOf = id => D.KINDS[id] || D.KINDS.team;

  const WORDS_DAYS = 30; // a kept word-for-word text deletes itself after this many days (never for HR talks)
  const CHECK_MIN = 60; // listening pauses itself after this long, so a forgotten phone doesn't hear the whole day

  // Off for new stores: whether talks are written down at all is the owner's call, made on purpose.
  if (A.D.PAUSED)
    A.D.PAUSED.meetings =
      'Off until you turn it on. Even then it only takes typed notes: listening is a second switch, and it always asks everyone in the room first.';

  // ---------- where things live ----------
  const settings = () => ((S().setup || {})[S().site] || {}).meetings || {};
  function setSetting(key, value) {
    const setup = (S().setup = S().setup || {});
    const store = (setup[S().site] = setup[S().site] || {});
    store.meetings = Object.assign({}, store.meetings, { [key]: value });
    A.save();
  }
  const sharedList = () => {
    const s = S();
    s.hr = s.hr && typeof s.hr === 'object' ? s.hr : {};
    if (!Array.isArray(s.hr.meetings)) s.hr.meetings = [];
    return s.hr.meetings;
  };
  const ownerList = () => {
    const s = S();
    s.duties = s.duties && typeof s.duties === 'object' ? s.duties : {};
    const mine = (s.duties[s.site] = s.duties[s.site] || {});
    if (!Array.isArray(mine.meetings)) mine.meetings = [];
    return mine.meetings;
  };
  const listOf = rec => (rec.onlyMe ? ownerList() : sharedList());
  const all = () =>
    (isMgr() ? sharedList().filter(x => x.site === S().site) : [])
      .concat(isOwner() ? ownerList() : [])
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));

  // Kept word-for-word texts of ordinary meetings go away by themselves; the short notes stay.
  function clearOldWords() {
    const old = all().filter(x => x.words && x.wordsUntil && x.wordsUntil < today());
    old.forEach(x => {
      x.words = '';
      x.wordsUntil = '';
    });
    if (old.length) A.save();
  }

  // ---------- the talk in progress ----------
  const DRAFT = 'shop-steady-meeting-draft';
  let cur = null;
  const person = () => (A.sharedTablet() ? A.me() : A.myEmail || A.me());
  // One draft per person: on a shared tablet two managers can each have a talk under way.
  const slotOf = who => DRAFT + ':' + who;
  function keepDraft() {
    try {
      if (cur) localStorage.setItem(slotOf(cur.owner), JSON.stringify(Object.assign({}, cur, { saved: Date.now() })));
      else localStorage.removeItem(slotOf(person()));
    } catch (e) {
      // a full device: the talk is still on the screen
    }
  }
  // After a reload the same person gets their talk back, paused. Nobody else on a shared tablet does, and after a day
  // it is gone.
  function loadDraft() {
    if (cur && cur.owner !== person()) {
      // someone else tapped in: the talk waits for the person who started it
      if (stopListening()) cur.pauses++;
      keepDraft();
      cur = null;
    }
    try {
      A.storeKeys()
        .filter(k => k.startsWith(DRAFT))
        .forEach(k => {
          const d = JSON.parse(localStorage.getItem(k) || 'null');
          if (!d || Date.now() - d.saved > 864e5) localStorage.removeItem(k);
          else if (!cur && k === slotOf(person()) && d.site === S().site) cur = d;
        });
    } catch (e) {
      localStorage.removeItem(slotOf(person()));
    }
  }
  function begin(kind) {
    cur = {
      id: uid(),
      owner: person(),
      site: S().site,
      step: 'who',
      kind,
      title: '',
      people: [],
      yes: {},
      how: '',
      words: '',
      pauses: 0,
    };
    keepDraft();
    A.route();
  }
  function throwAway() {
    if (!confirm('Throw this talk away? The words are gone for good.')) return;
    stopListening();
    cur = null;
    keepDraft();
    A.route();
  }

  // ---------- listening ----------
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  // 'yes': this device turns speech into words itself. 'download': it can after one download. 'no': the browser may
  // send the sound to its maker to do it.
  let onDevice = 'no';
  let asked = false;
  const LOCAL = { langs: ['en-US'], processLocally: true };
  async function checkDevice() {
    if (!Rec || !Rec.available) return;
    try {
      const r = await Rec.available(LOCAL);
      onDevice = r === 'available' ? 'yes' : r === 'unavailable' ? 'no' : 'download';
    } catch (e) {
      onDevice = 'no';
    }
  }
  // Asked only once the owner allows listening and a talk is open, never when the app loads: a browser without a speech
  // service can crash on the question (seen in headless Chromium, Dec 24 2026).
  function askDevice() {
    if (asked || !settings().listen) return;
    asked = true;
    checkDevice().then(() => {
      if (cur && cur.step !== 'talk' && /^#\/meetings/.test(location.hash)) A.route();
    });
  }
  async function download(btn) {
    btn.disabled = true;
    btn.textContent = 'Downloading…';
    let done = false;
    try {
      done = await Rec.install(LOCAL);
    } catch (e) {
      done = false;
    }
    await checkDevice();
    toast(done ? 'Ready. Speech now stays on this device.' : 'That download did not work here. You can still type.');
    A.route();
  }

  let rec = null; // the running recognizer; null means the microphone is off
  let since = 0;
  let live = null; // the parts of the screen that change while listening
  const heard = text => {
    text = text.trim();
    if (!text || !cur) return;
    cur.words = (cur.words ? cur.words.trimEnd() + '\n' : '') + text.charAt(0).toUpperCase() + text.slice(1);
    if (live && live.box.isConnected) {
      live.box.value = cur.words;
      live.box.scrollTop = live.box.scrollHeight;
    }
    keepDraft();
  };
  function listen() {
    if (rec || !cur) return;
    const mine = new Rec();
    let misses = 0;
    rec = mine;
    since = Date.now();
    mine.lang = 'en-US';
    mine.continuous = true;
    mine.interimResults = true;
    if (onDevice === 'yes') mine.processLocally = true;
    mine.onresult = e => {
      if (rec !== mine) return; // words that arrive after Pause are not kept
      misses = 0;
      let half = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) heard(e.results[i][0].transcript);
        else half += e.results[i][0].transcript;
      }
      if (live) live.half.textContent = half;
    };
    mine.onerror = e => {
      if (rec !== mine || e.error === 'no-speech' || e.error === 'aborted') return;
      misses++;
      if (e.error === 'network' && navigator.onLine === false)
        return pause('Listening needs the internet here. Type the notes instead: what you have so far is kept.');
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture' || misses > 3) {
        pause(
          e.error === 'not-allowed' || e.error === 'service-not-allowed'
            ? 'The microphone is blocked. Allow it in the browser, or type.'
            : 'It stopped hearing. Check the microphone or the internet, or type.',
        );
      }
    };
    // Browsers stop by themselves after a silence: start again while the talk is still on.
    mine.onend = () => {
      if (rec !== mine) return;
      if (Date.now() - since > CHECK_MIN * 60000)
        return pause('Paused after an hour. Still talking? Tap Listen again.');
      setTimeout(() => {
        if (rec !== mine) return;
        try {
          mine.start();
        } catch (e) {
          pause('It stopped hearing. Tap Listen again, or type.');
        }
      }, 250);
    };
    try {
      mine.start();
    } catch (e) {
      rec = null;
      toast('Could not start listening. You can type instead.');
    }
  }
  function stopListening() {
    const was = rec;
    rec = null;
    if (was) {
      try {
        was.abort();
      } catch (e) {
        // already stopped
      }
    }
    return !!was;
  }
  function pause(why) {
    if (stopListening() && cur) cur.pauses++;
    keepDraft();
    if (why) toast(why);
    if (/^#\/meetings/.test(location.hash)) A.route();
  }
  // Walking away from the screen turns the microphone off: it never listens where you can't see it.
  window.addEventListener('hashchange', () => {
    if (rec && !/^#\/meetings$/.test(location.hash))
      pause('Meeting notes stopped listening because you left the screen.');
  });
  window.addEventListener('pagehide', stopListening);
  setInterval(() => {
    if (!rec) return;
    if (Date.now() - since > CHECK_MIN * 60000) return pause('Paused after an hour. Still talking? Tap Listen again.');
    if (live && live.time.isConnected) live.time.textContent = mins(Date.now() - since);
  }, 1000);
  const mins = ms => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');

  // Why this talk can't be listened to, as { t, fix } for the screen; null when it can.
  function noListen(kind) {
    const hr = kindOf(kind).hr;
    const st = settings();
    if (!st.listen)
      return {
        t: isOwner()
          ? 'Listening is off. You can turn it on under Owner choices.'
          : 'The owner has listening turned off, so this one is typed.',
      };
    if (hr && !st.hrListen) return { t: 'Listening is off for HR and one-on-one talks, so this one is typed.' };
    if (!Rec) return { t: "This browser can't listen. Type here, or use Chrome or Edge on a computer." };
    if (hr && onDevice === 'download')
      return {
        t: 'For this kind of talk the sound has to stay on this device. It needs one download first.',
        fix: true,
      };
    if (hr && onDevice !== 'yes')
      return {
        t: "For this kind of talk the sound has to stay on this device, and this browser can't promise that. Type it, or use Chrome on a computer.",
      };
    return null;
  }
  const everyoneSaidYes = () => cur.people.length > 0 && cur.people.every(n => cur.yes[n]);

  // ---------- sorting the words into notes ----------
  function sortHere() {
    const s = window.SSMinutes.sort(cur.words, cur.people, today());
    Object.assign(cur, {
      decided: s.decided,
      open: s.open,
      points: s.points,
      todos: s.todos.map(t => Object.assign({ id: uid(), done: false }, t)),
    });
  }
  const canUseAi = () => !kindOf(cur.kind).hr && !cur.onlyMe && !A.demo && !!A.sb && !!A.ai && A.ai.ready();
  async function sortWithAi(btn) {
    btn.disabled = true;
    btn.textContent = 'Sorting…';
    const talk = cur;
    let data = null;
    try {
      const r = await A.sb.functions.invoke('meeting-notes', {
        body: { words: talk.words, people: talk.people, kind: talk.kind, today: today(), site: S().site },
      });
      if (r.error) {
        let code = '';
        try {
          code = (await r.error.context.json()).error;
        } catch (e) {
          // no readable answer
        }
        if (code === 'ai-cap') A.ai.noteCap();
      } else data = r.data;
    } catch (e) {
      data = null;
    }
    if (cur !== talk) return;
    if (!data) {
      toast("The AI helper didn't answer. The notes below are unchanged.");
      return A.route();
    }
    Object.assign(cur, {
      decided: data.decided,
      open: data.open,
      points: data.points,
      todos: data.todos.map(t => Object.assign({ id: uid(), done: false }, t)),
      byAi: true,
    });
    keepDraft();
    A.route();
  }

  // ---------- the steps ----------
  const small = (...t) => h('p', { class: 'small muted' }, ...t);
  const button = (text, onclick, cls) =>
    h('button', { class: 'btn' + (cls ? ' ' + cls : ''), type: 'button', onclick }, text);

  function stepWho(v) {
    const k = kindOf(cur.kind);
    const title = h('input', { type: 'text', maxlength: '80', value: cur.title, placeholder: 'e.g. Monday meeting' });
    title.addEventListener('input', () => {
      cur.title = title.value;
      keepDraft();
    });
    const name = h('input', {
      type: 'text',
      maxlength: '60',
      list: 'meetTeam',
      placeholder: 'Name',
      'aria-label': 'Name',
    });
    const team = ((S().shifts && S().shifts.team && S().shifts.team[S().site]) || [])
      .filter(p => !p.left)
      .map(p => p.n);
    const add = n => {
      n = String(n || '').trim();
      if (!n || cur.people.includes(n)) return;
      cur.people.push(n);
      keepDraft();
      A.route();
    };
    const form = h(
      'form',
      {
        class: 'row',
        onsubmit: e => {
          e.preventDefault();
          add(name.value);
        },
      },
      name,
      h(
        'datalist',
        { id: 'meetTeam' },
        team.map(n => h('option', { value: n })),
      ),
      h('button', { class: 'btn ghost', type: 'submit' }, 'Add'),
    );
    const next = how => {
      add(name.value); // a name typed but not added still counts
      if (!cur.people.length) return toast('Add who is there first');
      cur.how = how;
      cur.step = how === 'listen' ? 'ask' : 'talk';
      cur.start = cur.start || new Date().toISOString();
      keepDraft();
      A.route();
    };
    const no = noListen(cur.kind);
    v.append(
      h(
        'section',
        { class: 'card grid' },
        h('h2', null, k.ic + ' ' + k.t),
        h('p', null, k.tip),
        cur.kind === 'hr'
          ? h(
              'p',
              { class: 'msg' },
              'Is the complaint about you, or about another manager? Stop here and let the owner write it. Managers can read these notes.',
            )
          : null,
        h('label', { class: 'f' }, 'What is it about?', title),
        h(
          'div',
          { class: 'f' },
          h('b', null, 'Who is there?'),
          small('Everyone in the room or on the phone, and you.'),
        ),
        cur.people.length
          ? h(
              'div',
              { class: 'chips' },
              cur.people.map(n =>
                h(
                  'button',
                  {
                    class: 'chip',
                    type: 'button',
                    'aria-label': 'Take ' + n + ' off',
                    onclick: () => {
                      cur.people = cur.people.filter(x => x !== n);
                      delete cur.yes[n];
                      keepDraft();
                      A.route();
                    },
                  },
                  n + ' ✕',
                ),
              ),
            )
          : null,
        form,
        isOwner()
          ? h(
              'label',
              { class: 'checkrow' },
              h('input', {
                type: 'checkbox',
                checked: !!cur.onlyMe,
                onchange: e => {
                  cur.onlyMe = e.target.checked;
                  keepDraft();
                },
              }),
              "Only I can read this (managers can't)",
            )
          : null,
        h(
          'div',
          { class: 'row' },
          button("I'll type", () => next('type'), no ? '' : 'ghost'),
          no ? null : button('🎙️ Have it listen', () => next('listen')),
          button('Cancel', throwAway, 'quiet'),
        ),
        no ? small(no.t) : null,
        no && no.fix
          ? h(
              'div',
              { class: 'row' },
              button('Download it', e => download(e.target), 'ghost sm'),
            )
          : null,
      ),
    );
  }

  function stepAsk(v) {
    const start = button('🎙️ Start listening', () => {
      if (!everyoneSaidYes()) return toast('Tick a yes for each person first');
      cur.yesAt = cur.yesAt || new Date().toISOString();
      cur.listened = true; // stays true if a late arrival says no and the rest is typed
      cur.step = 'talk';
      keepDraft();
      listen();
      A.route();
    });
    start.disabled = !everyoneSaidYes();
    v.append(
      h(
        'section',
        { class: 'card grid' },
        h('h2', null, 'Read this out loud'),
        h('blockquote', null, D.SCRIPT),
        onDevice === 'yes'
          ? small('This device turns the speech into words by itself. The sound does not leave it.')
          : small(
              'Tell them this too: this browser may send the sound to the company that makes it, to turn it into words.',
            ),
        h('b', null, 'Who said yes?'),
        cur.people.map(n =>
          h(
            'label',
            { class: 'checkrow' },
            h('input', {
              type: 'checkbox',
              checked: !!cur.yes[n],
              onchange: e => {
                cur.yes[n] = e.target.checked;
                start.disabled = !everyoneSaidYes();
                keepDraft();
              },
            }),
            n,
          ),
        ),
        h(
          'div',
          { class: 'row' },
          start,
          button(
            'Someone would rather not',
            () => {
              cur.how = 'type';
              cur.yes = {}; // who said no is nobody's business later
              cur.step = 'talk';
              keepDraft();
              toast('No problem. Type the notes instead.');
              A.route();
            },
            'ghost',
          ),
          button(
            'Back',
            () => {
              cur.step = 'who';
              A.route();
            },
            'quiet',
          ),
        ),
      ),
    );
  }

  function stepTalk(v) {
    const on = !!rec;
    const box = h('textarea', {
      rows: '10',
      'aria-label': 'Notes',
      placeholder:
        cur.how === 'listen'
          ? 'The words show up here.'
          : 'One thing per line. For example:\nWe decided to open at 10 on Sundays\nSam will order the bags by Friday',
    });
    box.value = cur.words;
    box.addEventListener('input', () => {
      cur.words = box.value;
      keepDraft();
    });
    const time = h('span', null, on ? mins(Date.now() - since) : '');
    const half = h('p', { class: 'small muted', 'aria-hidden': 'true' });
    live = { box, time, half };
    const card = h(
      'section',
      { class: 'card grid' + (on ? ' meet-on' : '') },
      h('h2', null, cur.title || kindOf(cur.kind).t),
      cur.how === 'listen'
        ? h(
            'p',
            { class: 'meet-state', role: 'status' },
            h('span', { class: 'chip ' + (on ? 'red' : 'grey') }, on ? '● Listening' : 'Paused. Nothing is heard.'),
            ' ',
            time,
          )
        : null,
      box,
      half,
    );
    if (cur.how === 'listen') {
      card.append(
        h(
          'div',
          { class: 'row' },
          on
            ? button('Pause', () => pause(), 'ghost')
            : button(
                '🎙️ Listen again',
                () => {
                  if (noListen(cur.kind) || !everyoneSaidYes()) {
                    cur.step = 'who';
                    return A.route();
                  }
                  listen();
                  A.route();
                },
                'ghost',
              ),
          button(
            'Someone joined',
            () => {
              pause();
              cur.step = 'who';
              keepDraft();
              toast("Paused. Add them, then ask if it's okay with them.");
              A.route();
            },
            'quiet',
          ),
        ),
        small('It writes what it hears, not who said it. Say names out loud: "Sam will order the bags by Friday."'),
      );
    }
    card.append(
      h(
        'div',
        { class: 'row' },
        button('Done, make the notes', () => {
          stopListening();
          cur.words = box.value.trim();
          if (!cur.words) return toast('Nothing written yet');
          cur.end = new Date().toISOString();
          sortHere();
          cur.step = 'check';
          keepDraft();
          A.route();
        }),
        button('Throw away', throwAway, 'quiet'),
      ),
    );
    // While it listens, a background sync must not redraw the screen (see typing() in sync.js).
    if (on) card.dataset.keepopen = '1';
    v.append(card);
  }

  function lines(label, key, hint) {
    const box = h('textarea', { rows: String(Math.max(2, Math.min(8, cur[key].length + 1))), placeholder: hint });
    box.value = cur[key].join('\n');
    box.addEventListener('input', () => {
      cur[key] = box.value
        .split('\n')
        .map(x => x.trim())
        .filter(Boolean);
      keepDraft();
    });
    return h('label', { class: 'f' }, label, box);
  }
  function todoRows() {
    const set = (t, key) => e => {
      t[key] = e.target.value;
      keepDraft();
    };
    return h(
      'div',
      { class: 'grid' },
      h('b', null, 'Who does what'),
      cur.todos.map(t =>
        h(
          'div',
          { class: 'item' },
          h('input', { type: 'text', maxlength: '300', value: t.t, 'aria-label': 'To-do', oninput: set(t, 't') }),
          h(
            'div',
            { class: 'row' },
            h(
              'select',
              { 'aria-label': 'Who', onchange: set(t, 'who') },
              h('option', { value: '' }, 'Who?'),
              cur.people.map(n => h('option', { value: n, selected: n === t.who }, n)),
            ),
            h('input', { type: 'date', value: t.due, 'aria-label': 'By when', onchange: set(t, 'due') }),
            button(
              'Remove',
              () => {
                cur.todos = cur.todos.filter(x => x !== t);
                keepDraft();
                A.route();
              },
              'quiet sm',
            ),
          ),
        ),
      ),
      h(
        'div',
        { class: 'row' },
        button(
          '+ Add one',
          () => {
            cur.todos.push({ id: uid(), t: '', who: '', due: '', done: false });
            keepDraft();
            A.route();
          },
          'ghost sm',
        ),
      ),
    );
  }
  function stepCheck(v) {
    const hr = kindOf(cur.kind).hr;
    const keep = h('input', { type: 'checkbox' });
    v.append(
      h(
        'section',
        { class: 'card grid' },
        h('h2', null, 'Check it before you keep it'),
        small('It can mishear. Fix anything wrong now, while everyone remembers.'),
        hr
          ? h(
              'p',
              { class: 'msg' },
              'Keep to what was said and done. Take out guesses and anything about health; health papers go in a separate locked folder.',
            )
          : null,
        lines('What was decided', 'decided', 'One per line'),
        todoRows(),
        lines('Still open', 'open', 'Questions nobody answered yet'),
        lines('Other notes', 'points', 'One per line'),
        canUseAi()
          ? h(
              'div',
              { class: 'row' },
              button("✨ Sort it with the app's AI", e => sortWithAi(e.target), 'ghost sm'),
              h('span', { class: 'small muted' }, 'Sends the words, not sound. Replaces the notes above.'),
            )
          : null,
        h('details', null, h('summary', null, 'The words it came from'), h('p', { class: 'meet-words' }, cur.words)),
        h(
          'label',
          { class: 'checkrow' },
          keep,
          hr ? 'Also keep every word' : 'Also keep every word (deletes itself after ' + WORDS_DAYS + ' days)',
        ),
        h(
          'div',
          { class: 'row' },
          button('Save the notes', () => {
            const note = {
              id: cur.id,
              site: cur.site,
              kind: cur.kind,
              title: cur.title.trim() || kindOf(cur.kind).t,
              date: isoDay(new Date(cur.start)),
              start: cur.start,
              end: cur.end,
              how: cur.listened ? 'listen' : 'type',
              people: cur.people,
              yesAt: cur.listened ? cur.yesAt : '',
              pauses: cur.pauses,
              decided: cur.decided,
              open: cur.open,
              points: cur.points,
              todos: cur.todos.filter(t => t.t.trim()),
              words: keep.checked ? cur.words : '',
              wordsUntil: keep.checked && !hr ? addDays(today(), WORDS_DAYS) : '',
              byAi: !!cur.byAi,
              onlyMe: !!cur.onlyMe,
              fixes: [],
              by: A.me(),
              at: new Date().toISOString(),
            };
            listOf(note).unshift(note);
            cur = null;
            keepDraft();
            A.save();
            toast('Saved');
            location.hash = '#/meetings/' + note.id;
          }),
          button(
            'Back',
            () => {
              cur.step = 'talk';
              A.route();
            },
            'ghost',
          ),
          button('Throw away', throwAway, 'quiet'),
        ),
      ),
    );
  }

  // ---------- a saved note ----------
  const dueText = t => (t.who ? t.who : 'Nobody yet') + (t.due ? ' · by ' + A.fmtDate(t.due) : '');
  function asText(x) {
    const part = (name, list) => (list.length ? '\n' + name + ':\n' + list.map(t => '- ' + t).join('\n') + '\n' : '');
    return (
      x.title +
      ', ' +
      A.fmtDate(x.date) +
      '\nThere: ' +
      x.people.join(', ') +
      '\n' +
      part('Decided', x.decided) +
      part(
        'Who does what',
        x.todos.map(t => t.t + ' (' + dueText(t) + ')'),
      ) +
      part('Still open', x.open) +
      part('Notes', x.points) +
      x.fixes.map(f => '\nAdded ' + A.fmtDate(f.at) + ' by ' + f.by + ': ' + f.t).join('')
    );
  }
  function todoTick(t) {
    return h(
      'label',
      { class: 'checkrow' },
      h('input', {
        type: 'checkbox',
        checked: t.done,
        onchange: e => {
          t.done = e.target.checked;
          A.save();
        },
      }),
      h('span', null, t.t, ' ', h('span', { class: 'small muted' }, dueText(t))),
    );
  }
  function detail(v, x) {
    const k = kindOf(x.kind);
    const ul = (name, list) =>
      list.length
        ? h(
            'div',
            null,
            h('h3', null, name),
            h(
              'ul',
              null,
              list.map(t => h('li', null, t)),
            ),
          )
        : null;
    const fix = h('input', {
      type: 'text',
      maxlength: '500',
      'aria-label': 'Add to this note',
      placeholder: 'Something to add or correct',
    });
    v.append(
      head(
        k.ic + ' ' + k.t,
        x.title,
        A.fmtDate(x.date) + ', ' + clock(x.start) + ' to ' + clock(x.end) + ' · ' + x.people.join(', '),
      ),
      h(
        'section',
        { class: 'card grid' },
        ul('Decided', x.decided),
        x.todos.length ? h('div', null, h('h3', null, 'Who does what'), x.todos.map(todoTick)) : null,
        ul('Still open', x.open),
        ul('Notes', x.points),
        x.fixes.map(f =>
          h('p', { class: 'small' }, h('b', null, 'Added ' + A.fmtDate(f.at) + ' by ' + f.by + ': '), f.t),
        ),
        small(
          'Written by ' +
            x.by +
            '. ' +
            (x.how === 'listen'
              ? 'The app listened after everyone said yes at ' + clock(x.yesAt) + '. No sound was saved. '
              : 'Typed by hand. ') +
            (x.byAi ? 'AI helped sort it. ' : '') +
            (x.onlyMe ? 'Only the owner can read this.' : 'Managers and the owner can read this.'),
        ),
        x.words
          ? h(
              'details',
              null,
              h(
                'summary',
                null,
                x.wordsUntil ? 'Every word (deletes itself ' + A.fmtDate(x.wordsUntil) + ')' : 'Every word',
              ),
              h('p', { class: 'meet-words' }, x.words),
            )
          : null,
        h(
          'form',
          {
            class: 'row',
            onsubmit: e => {
              e.preventDefault();
              const t = fix.value.trim();
              if (!t) return;
              x.fixes.push({ id: uid(), at: today(), by: A.me(), t });
              A.save();
              A.route();
            },
          },
          fix,
          h('button', { class: 'btn ghost sm', type: 'submit' }, 'Add'),
        ),
        h(
          'div',
          { class: 'row' },
          button(k.hr ? 'Copy' : 'Copy to send to the team', e => A.copy(asText(x), e.target), 'ghost sm'),
          button(
            'Delete',
            () => {
              const warn = k.hr
                ? 'Staff records have to be kept at least one year, and longer if there is a complaint to a government office or a lawsuit. Delete it anyway?'
                : 'Delete this note for good?';
              if (!confirm(warn)) return;
              const list = listOf(x);
              list.splice(list.indexOf(x), 1);
              A.save();
              location.hash = '#/meetings';
            },
            'quiet sm',
          ),
        ),
      ),
      h('p', null, h('a', { href: '#/meetings' }, '‹ All meeting notes')),
    );
  }

  // ---------- the front of the screen ----------
  function callCard() {
    const st = settings();
    if (!st.callLink) return null;
    return h(
      'section',
      { class: 'card grid' },
      h('h2', null, '📞 Get everyone on a call'),
      h(
        'div',
        { class: 'row' },
        h('a', { class: 'btn', href: st.callLink, target: '_blank', rel: 'noopener' }, 'Join the call'),
        button(
          'Copy the invite',
          e => A.copy('Team call for ' + A.site().name + '. Join here: ' + st.callLink, e.target),
          'ghost',
        ),
      ),
      small('To take notes on a call, put it on speaker and start a note below. Ask everyone on the line first.'),
    );
  }
  function ownerCard() {
    const st = settings();
    const toggle = (key, label, disabled) =>
      h(
        'label',
        { class: 'checkrow' },
        h('input', {
          type: 'checkbox',
          checked: !!st[key],
          disabled,
          onchange: e => {
            setSetting(key, e.target.checked);
            A.route();
          },
        }),
        label,
      );
    const link = h('input', {
      type: 'text',
      inputmode: 'url',
      value: st.callLink || '',
      placeholder: 'https://meet.google.com/…',
      'aria-label': 'Call link',
    });
    return h(
      'details',
      { class: 'card' },
      h('summary', null, h('b', null, 'Owner choices')),
      toggle('listen', 'Let it listen, after everyone in the room says yes'),
      toggle(
        'hrListen',
        'Also in HR and one-on-one talks (only on a device that keeps the sound to itself)',
        !st.listen,
      ),
      h(
        'form',
        {
          class: 'grid',
          onsubmit: e => {
            e.preventDefault();
            const url = link.value.trim();
            if (url && !/^https:\/\/\S+\.\S+/.test(url)) return toast('Paste the whole link, starting with https://');
            setSetting('callLink', url);
            toast(url ? 'Call link saved' : 'Call link taken off');
            A.route();
          },
        },
        h('label', { class: 'f' }, 'Link for team calls (Google Meet, Zoom or another)', link),
        h('div', { class: 'row' }, h('button', { class: 'btn ghost sm', type: 'submit' }, 'Save link')),
      ),
      small('To turn all of this off, use ', h('a', { href: '#/modules' }, 'Modules'), '.'),
    );
  }
  function useCard() {
    return h(
      'details',
      { class: 'card' },
      h('summary', null, h('b', null, 'When should I use it?')),
      D.USE.map(([t, color, list]) =>
        h(
          'div',
          null,
          h('span', { class: 'chip ' + color }, t),
          h(
            'ul',
            null,
            list.map(x => h('li', null, x)),
          ),
        ),
      ),
      small('General information, not legal advice. Checked ' + A.fmtDate(D.CHECKED) + '.'),
      h(
        'ul',
        { class: 'small' },
        D.SOURCES.map(([t, url]) => h('li', null, h('a', { href: url, target: '_blank', rel: 'noopener' }, t))),
      ),
    );
  }
  function front(v) {
    const openTodos = all().flatMap(x => x.todos.filter(t => !t.done));
    openTodos.sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
    v.append(
      h(
        'section',
        { class: 'card grid' },
        h('h2', null, 'What kind of talk is it?'),
        h(
          'div',
          { class: 'grid g2' },
          Object.entries(D.KINDS).map(([id, k]) =>
            h('button', { class: 'item', type: 'button', onclick: () => begin(id) }, h('b', null, k.ic + ' ' + k.t)),
          ),
        ),
      ),
    );
    if (openTodos.length)
      v.append(
        h(
          'section',
          { class: 'card' },
          h('h2', null, 'Still to do from meetings'),
          openTodos.slice(0, 12).map(todoTick),
        ),
      );
    const list = all();
    v.append(
      h(
        'section',
        { class: 'card' },
        h('h2', null, 'Past notes'),
        list.length
          ? h(
              'div',
              { class: 'list' },
              list
                .slice(0, 60)
                .map(x =>
                  h(
                    'a',
                    { class: 'item', href: '#/meetings/' + x.id },
                    h('b', null, kindOf(x.kind).ic + ' ' + x.title),
                    h(
                      'span',
                      { class: 'small muted' },
                      A.fmtDate(x.date) + ' · ' + x.people.join(', ') + (x.onlyMe ? ' · only you' : ''),
                    ),
                  ),
                ),
            )
          : h('p', { class: 'muted' }, 'None yet.'),
      ),
    );
  }

  // Before the database keeps an area private, its notes stay on this device (same rule as HR files).
  function deviceOnly() {
    if (A.demo || !A.sync || !A.sync.gateOk || A.sync.gateOk()) return null;
    return h(
      'p',
      { class: 'msg' },
      'These notes stay on this device until the owner finishes setup (supabase/hr.sql). Then managers and the owner can see them.',
    );
  }

  function view(v) {
    if (!isMgr()) {
      v.append(head('Manager and owner', 'Meeting notes', ''), A.needLevel('manager', 'Meeting notes'));
      return;
    }
    loadDraft();
    clearOldWords();
    const id = A.param();
    const x = id && all().find(y => y.id === id);
    if (x) return detail(v, x);
    v.append(
      head(
        'People · ' + A.site().name,
        'Meeting notes',
        'Your secretary for meetings. It writes down what was decided and who does what.',
      ),
    );
    const warn = deviceOnly();
    if (warn) v.append(warn);
    if (cur) {
      askDevice();
      ({ who: stepWho, ask: stepAsk, talk: stepTalk, check: stepCheck })[cur.step](v);
      return;
    }
    const call = callCard();
    if (call) v.append(call);
    front(v);
    if (isOwner()) v.append(ownerCard());
    v.append(useCard());
  }

  A.register({
    id: 'meetings',
    name: 'Meeting notes',
    what: 'An optional secretary: notes for team meetings, supplier talks and HR talks, sorted into what was decided and who does what by when. It can listen if the owner allows it and everyone in the room says yes. Sound is never saved.',
    tiers: ['manager', 'owner'],
    views: {
      meetings: {
        t: 'Meeting notes',
        ic: '🗒️',
        render: view,
        min: 'manager',
        area: 'people',
        group: 'Hear from the team',
      },
    },
  });
  if (window.SSAreas)
    window.SSAreas.needs.push(() => {
      if (!isMgr() || !A.viewOn('meetings')) return [];
      const n = all()
        .flatMap(x => x.todos)
        .filter(t => !t.done && t.due && t.due <= today()).length;
      return n
        ? [{ t: n + ' to-do' + (n > 1 ? 's' : '') + ' from meetings due', href: '#/meetings', area: 'people' }]
        : [];
    });
  if (A.addScreenTips)
    A.addScreenTips({
      meetings:
        'Pick the kind of talk, add who is there, then type or let it listen. You check the notes before they are saved.',
    });
  window.SSMeetings = { listening: () => !!rec };
})();
