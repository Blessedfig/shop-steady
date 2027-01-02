// Quick notes: "a customer wants this book" in one box, for when the counter is slammed.
//   #/jot    one big box (type or talk), optional name and phone or email, one Save. Anyone, any level.
//            The app opens here first on this device until you switch that off (work mode). Store mode has a
//            "Customer wants a book" button on the PIN pad, no PIN needed, that only adds a note.
//   #/wants  shift lead and up: the notes to sort later. Match each to a title, then make it a special order
//            (priced with the owner's margin rules), put it on the reorder list, or mark it done.
//            Owners and managers also make private quick-note links here (app/jot.html, no sign-in, add-only).
// Data: shared area 'wants' {list:[{id, site, at, by, via, text, name, contact, status, title, done...}]}.
// Statuses: new, special (special order made), reorder (on the reorder list), done, skip.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, uid, isoDay, money, download, toCsv } = A;
  const S = () => A.state();
  const LEAD = ['lead', 'manager', 'owner'],
    MGR = ['manager', 'owner'];
  const W = () => {
    const s = S();
    if (!s.wants || !Array.isArray(s.wants.list)) s.wants = { list: [] };
    return s.wants.list;
  };
  const here = () => W().filter(x => x.site === S().site);
  const FIRST = 'shop-steady-jot-first';
  // Dec 2026: off unless someone turns it on for this device. Leads and up have a note box on Today instead.
  const firstOn = () => {
    try {
      return localStorage.getItem(FIRST) === 'on';
    } catch (e) {
      return false;
    }
  };
  const setFirst = on => {
    try {
      localStorage.setItem(FIRST, on ? 'on' : 'off');
    } catch (e) {}
  };
  const kiosk = () => document.body.classList.contains('kiosk');

  // "Abby wants I Have No Mouth by Harlan Ellison 715-555-0100" -> name, what, contact. Anything it can't split stays in the note.
  // round 31 (zv155): no digit right after, so 715-555-01234 isn't cut to 715-555-0123 with a stray 4 left over
  const PHONE = /(?<!\d)(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?![\d-])/,
    EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
  // council r42: title words after a comma ("Dune, Part One") are not a customer's name
  const NOTNAME = /^(part|book|vol|volume|the|a|an|box|set|season|series|edition|deluxe|special|collector'?s?)\b/i;
  // council r97: words after "for" that are not a person (relatives, groups, times, gifts). A word in this list never
  // becomes a name; a word in NAMEWORD (also a name: Hope, Will) is asked about, never guessed.
  const NAMESTOP = new Set(
    (
      'a an the my our his her their your me us him them you it this that these those someone somebody everyone her ' +
      'mom dad mother father mum mommy daddy mama papa parents parent nana nan gran grams gram grandma grandpa granny gramps grandmother ' +
      'grandfather grandson granddaughter grandkids grandkid grandchild grandchildren son sons daughter daughters kid ' +
      'kids child children baby babies boy boys girl girls teen teens toddler twins wife husband partner sister sisters ' +
      'brother brothers sis bro aunt aunts uncle uncles cousin cousins niece nieces nephew nephews family friend friends ' +
      'boyfriend girlfriend fiance fiancee boss coworker coworkers neighbor neighbors teacher teachers student students ' +
      'class classes school church work office library club group team book books reading readers reader gift gifts ' +
      'present presents christmas xmas birthday bday easter halloween thanksgiving valentines valentine anniversary ' +
      'graduation wedding shower party holiday holidays later now today tomorrow tonight next week weekend monday tuesday ' +
      'wednesday thursday friday saturday sunday pickup delivery shipping order hold sale cash card store home sure real ' +
      'free fun herself himself themselves myself self one two three set series collection copy copies new used whole ' +
      'all both each sale everybody secret santa exchange stocking stocking stuffer swap'
    ).split(' '),
  );
  const NAMEWORD = new Set(
    (
      'hope joy will grace faith rose may june april august art bill dawn iris ivy jack jade lily mark max pat penny ray ' +
      'rich rob ruby sue summer autumn sky angel amber crystal daisy holly robin violet hunter chase chance frank gene ' +
      'guy honor jasmine lane mason page sage storm wade willow winter lucky sunny star bob don drew'
    ).split(' '),
  );
  const cap = w => w.replace(/(^|[\s'’-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
  function split(text, name, contact) {
    let t = String(text || '')
        .replace(/\s+/g, ' ')
        .trim(),
      n = String(name || '').trim(),
      c = String(contact || '').trim(),
      atEnd = false;
    if (!c) {
      // round 30 (zv153): a mistyped number ("555-01999") is still the phone, so add() can ask about it
      const m =
        t.match(EMAIL) ||
        t.match(PHONE) ||
        t.match(/(?<!\d)\d{3}[-.]\d{4}(?![\d-])/) ||
        t.match(/\b\d{3}[-. ]\d{3,6}(?:[-. ]\d{2,5})?\b/); // a local 7-digit number too (round 22)
      if (m) {
        // council r64: an extension ("ext 12", "x12") stays with the number, not in the title
        const ext = t.slice(t.indexOf(m[0]) + m[0].length).match(/^\s*,?\s*(?:ext\.?|x)\s*\d{1,5}\b/i);
        if (ext) m[0] += ext[0];
        c = m[0].trim();
        atEnd = !/[a-z0-9]/i.test(t.slice(t.indexOf(m[0]) + m[0].length));
        // Round 30 (zv151, zv153, council r62): the word right before the number ("call", "phone:") goes with it,
        // and only that one, so a title like "The Last Phone Call, Bo 555-0101" keeps its words.
        const at = t.indexOf(m[0]);
        // round 31 (zv155): "Wings of Fire book 5 Mrs Vang 715-…": Mr/Mrs/Ms/Dr and a name just before the number
        const hon = !n && t.slice(0, at).match(/\s((?:Mr|Mrs|Ms|Miss|Dr)\.?\s[A-Z][\w'’-]+)[\s,:-]*$/);
        if (hon) {
          n = hon[1];
          // round 32 (zv162): "Hold Fourth Wing for Mr Lee 715…": the "for" goes with the name, not the title
          t = t.slice(0, at - hon[0].length).replace(/\s+(?:for|to)$/i, '') + ' ' + t.slice(at);
        }
        const at2 = t.indexOf(m[0]),
          before = t
            .slice(0, at2)
            .replace(/[\s,.;:-]*\b(?:call|text|phone|cell|ph|tel|number|reach (?:her|him|them) at)\b[\s:#.]*$/i, '');
        t = (before + ' ' + t.slice(at2 + m[0].length)).replace(/\s+/g, ' ').trim();
      }
    }
    // Round 30 (zv151, zv154): a labelled name ("Name Sarah Lin") leaves the title; "Mr. Chen wants", "Raj Patel holds"
    // and "for Mrs Abbott" read as names.
    t = t.replace(/\s+([,.;])/g, '$1').trim();
    if (!n) {
      const m = t.match(
        /(?:^|[\s,.;-])[Nn]ame[:\s]+((?:(?:Mr|Mrs|Ms|Miss|Dr)\.?\s)?[A-Z][\w'’-]*(?:\s[A-Z][\w'’-]*)?)/,
      );
      if (m) {
        n = m[1];
        t = t.replace(m[0], ' ').replace(/\s+/g, ' ').trim();
      }
    }
    if (!n) {
      const m = t.match(
        /^((?:(?:Mr|Mrs|Ms|Miss|Dr)\.?\s)?[A-Z][\w'’-]*(?:\s(?:and|&)\s[A-Z][\w'’-]*|\s[A-Z][\w'’-]*)?)\s+(?:wants|would like|is looking for|asked for|needs|holds|is holding|wants to hold)\s+(.+)$/,
      );
      if (m) {
        n = m[1];
        t = m[2];
      }
    }
    // "Iron Flame by Rebecca Yarros - Barb 715-555-0142": a name typed just before the phone, after a dash, comma or "for"
    if (!n && c) {
      const m = t.match(/^(.+?)\s*(?:[-–—,;]|\bfor\b)\s*([A-Z][\w'’-]+(?:\s[A-Z][\w'’-]+)?)[\s,.;-]*$/);
      if (m && !/\bby$/i.test(m[1].trim()) && !NOTNAME.test(m[2])) {
        n = m[2];
        t = m[1];
      }
    }
    // Round 46 (zv208, zv213, zv215, zv217; council r97): names typed all lowercase on a phone ("six of crows for tess
    // 7155550293") were saved with no name. Only right before the phone: "for tess" is read as the name when neither
    // word is a common word; a word that is also a name ("for hope") or a lone word with no "for" ("percy jackson 6
    // nora 715…") is never guessed: the save message asks with one tap.
    let guess = '',
      ask = '';
    if (!n && c && atEnd) {
      const m = t.match(/^(.+?)\s+for\s+([a-z][a-z'’-]+(?:\s[a-z][a-z'’-]+)?)[\s,.;-]*$/);
      if (m && !/\bby$/i.test(m[1].trim())) {
        const ws = m[2].split(' ');
        if (ws.every(w => !NAMESTOP.has(w) && !NAMEWORD.has(w) && w.length > 1)) {
          n = ws.map(cap).join(' ');
          t = m[1];
          guess = m[2];
        } else if (ws.length === 1 && NAMEWORD.has(ws[0])) ask = ws[0];
      } else if (!m) {
        // only after a number or a dash/comma ("percy jackson 6 nora"), so "the hobbit 715…" never asks about "hobbit"
        const l = t.match(/(?:\d|[,;–—-])\s*([a-z][a-z'’-]{1,14})[\s,.;-]*$/);
        if (l && /[a-z]/i.test(t.slice(0, l.index)) && !NAMESTOP.has(l[1])) ask = l[1];
      }
    }
    // "Lonesome Dove for Mrs Abbott": with Mr/Mrs/Ms/Dr it's a person even with no phone
    if (!n) {
      const m = t.match(/^(.+?)\s*(?:[-–—,;]|\bfor\b)\s*((?:Mr|Mrs|Ms|Miss|Dr)\.?\s[A-Z][\w'’-]+)[\s,.;-]*$/);
      if (m) {
        n = m[2];
        t = m[1];
      }
    }
    // Round 39 (zv187, council r81): "Lady wants The Book of Hope" lost "The Book". Only a lowercase lead-in goes.
    t = t.replace(/^(?:[Tt]he book|[Aa] book called|book)\s+/, '').replace(/[\s,.;-]+$/, '');
    return { text: t, name: n, contact: c, ...(guess ? { guess } : {}), ...(ask ? { ask } : {}) };
  }

  // ---------- one-box capture ----------
  function add(text, name, contact, extra, say) {
    const s = split(text, name, contact);
    if (!s.text) return null;
    // Round 42-43 (zv199, zv203; council r89): the typed verb stayed in the title ("order Iron Flame", "Hold Babel").
    // A lowercase "order"/"get" goes ("order of the phoenix" stays); a hold's "Hold" goes (its chip says hold).
    const bare = s.text
      .replace(/^(?:please\s+)?(?:order|get)\s+(?!of\b)(?=\S)/, '')
      .replace(/^special order\s*[:–-]\s*(?=\S)/i, ''); // fixp4 (p10)
    if (bare.trim()) s.text = bare;
    if (extra && extra.hold) {
      const nh = s.text.replace(/^hold\s+(?=\S)/i, '');
      if (nh.trim()) s.text = nh;
    }
    // Round 23 (zv125, zv123, council r38): money taken or a book kept aside needs someone to give it back to. Without a
    // name and a phone (or email) it could not be found again, and saving it twice doubled the deposit.
    // Council r38: the phone is checked loosely (7+ digits or an @); "they won't give one" is allowed, the name is not.
    const okContact = c => /@/.test(c) || String(c || '').replace(/\D/g, '').length >= 7;
    if (extra && (+extra.paid > 0 || extra.hold) && !(s.name && (okContact(s.contact) || extra.noContact))) {
      const msg =
        (extra.hold ? 'A hold' : 'A deposit') +
        " needs the customer's name and a phone (or email), so it can be found and given back. Add them, then save.";
      if (s.name && !s.contact)
        A.undoToast(
          msg,
          () => {
            if (add(text, name, contact, { ...extra, noContact: true })) A.route();
          },
          12000,
          "They won't give a phone: save with the name",
        );
      else toast(msg);
      return null;
    }
    // Round 30 (zv153, council r62): a phone with one digit too many or too few was saved without a word. It saves as
    // typed (nothing extra to tap at a busy counter), marked "check this number", with a Fix that opens it on Customer pickup.
    const digits = /@/.test(s.contact || '')
      ? 0
      : String(s.contact || '')
          .replace(/\s*(?:ext\.?|x)\s*\d+$/i, '')
          .replace(/\D/g, '').length;
    // an 11-digit number is only a phone with the country code 1 in front
    const phoneCheck = digits && !(digits === 7 || digits === 10 || (digits === 11 && /^\D*1/.test(s.contact)));
    if (phoneCheck)
      setTimeout(
        () =>
          A.undoToast(
            'Saved. That phone has ' +
              digits +
              ' digits (a phone has 7 or 10): ' +
              s.contact +
              '. Check it with the customer.',
            () => {
              A.pickupFind = s.name || s.contact;
              location.hash = '#/pickup';
            },
            20000,
            'Fix it',
            { keep: true },
          ),
        60,
      );
    // the same title with the same deposit saved in the last hour: say so instead of saving it again
    if (extra && +extra.paid > 0) {
      const norm = v =>
          String(v || '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ' ')
            .trim(),
        t = norm(s.text),
        dup = W().find(
          x =>
            x.status === 'new' && norm(x.text) === t && +x.paid === +extra.paid && Date.now() - new Date(x.at) < 36e5,
        );
      if (dup && !extra.again) {
        A.undoToast(
          'Already saved ' +
            Math.max(1, Math.round((Date.now() - new Date(dup.at)) / 6e4)) +
            ' min ago with the same $' +
            (+dup.paid).toFixed(2) +
            ' deposit. Find it under Customer pickup and fix it there. Really a second one?',
          () => {
            if (add(text, name, contact, { ...extra, again: true })) A.route();
          },
          12000,
          'Save anyway',
        );
        return null;
      }
    }
    A.timing && A.timing.unit(1);
    W().unshift({
      id: uid(),
      site: S().site,
      at: new Date().toISOString(),
      by: A.me(),
      via: kiosk() ? 'store tablet' : 'app',
      text: s.text,
      name: s.name,
      contact: s.contact,
      status: 'new',
      ...(extra || {}), // wantbook.js: needBy and any deposit already taken (paid)
      again: undefined,
      ...(phoneCheck ? { phoneCheck: true } : {}),
      ...(s.guess ? { nameGuess: s.guess } : s.ask ? { nameAsk: s.ask } : {}),
    });
    if (W().length > 1000) {
      const keep = W().filter(x => x.status === 'new');
      S().wants.list = keep.concat(
        W()
          .filter(x => x.status !== 'new')
          .slice(0, Math.max(0, 1000 - keep.length)),
      );
    }
    if (A.offline)
      A.offline.label(
        extra && extra.hold ? 'Hold' : 'Request',
        extra && extra.hold ? '' : s.text.split(/\s+/).slice(0, 3).join(' '),
      ); // pass 3 (p05)
    A.save();
    if (kiosk()) tabSaved(W()[0].id);
    // Say back exactly what was kept, so a rushed person at the counter can trust it (bot playtest, Dec 9).
    // Round 27 (zv140, council r54): a wrong save could not be found or taken back; Undo removes it right away.
    const id = W()[0].id;
    // council r72: a caller with its own words passes them here, so one save says one thing
    // council r89: name the likely twin first (and only it), so nobody reads the other book as the match
    const dupLine = () =>
      A.sameCustomer && A.sameCustomer(W()[0]).length
        ? (() => {
            const tw = A.sameCustomer(W()[0]),
              t = tw[0];
            return (
              ' ' +
              (W()[0].name || 'This customer') +
              ' already has ' +
              (A.reqTitle ? A.reqTitle(t) : t.text) +
              (t.hold && t.holdUntil && A.fmtDate ? ' (hold until ' + A.fmtDate(t.holdUntil) + ')' : '') +
              (tw.length > 1 ? ' +' + (tw.length - 1) + ' more' : '') +
              '. Same ' +
              (A.words ? A.words().thing : 'book') +
              '? Tap Undo.'
            );
          })()
        : A.alsoForCustomer && A.alsoForCustomer(W()[0]).length
          ? ' ' +
            (W()[0].name || 'This customer') +
            ' also has: ' +
            A.alsoForCustomer(W()[0])
              .slice(0, 3)
              .map(y => (A.reqTitle ? A.reqTitle(y) : y.text))
              .join('; ') +
            '.'
          : '';
    const dup = dupLine();
    if (say) return (nameFix(id, s, sayUndo(id, (/already has/.test(dup) ? dup.trim() + ' ' : '') + say(s))), s);
    const lack = !s.name && !okContact(s.contact) ? 'the name and phone' : !s.name ? "the customer's name" : 'a phone';
    const shown = sayUndo(
      id,
      (/already has/.test(dup) ? dup.trim() + ' ' : '') +
        'Saved: ' +
        s.text.slice(0, 60) +
        (s.name ? ' · for ' + s.name : '') +
        (s.contact ? ' · ' + s.contact : '') +
        (extra && extra.needBy && A.fmtDate ? ' · needed by ' + A.fmtDate(extra.needBy) : '') +
        (extra ? (extra.paid ? ' · $' + (+extra.paid).toFixed(2) + ' deposit' : ' · no deposit') : '') +
        // Only requests with a name or phone are listed on Customer pickup (round 20, zv111 looked there and found nothing).
        // Dec 27 anchor 14 (a12): the toast's own end names Customer pickup, so it is said once, there.
        (s.name || s.contact ? '.' : ". No name or phone, so it goes on the owner's list.") +
        // council r86: on a training week, say when a save doesn't count as taking an order (and what would)
        (!(extra && (extra.hold || +extra.paid > 0 || extra.needBy)) &&
        !(s.name && okContact(s.contact)) &&
        A.runWeek &&
        A.runWeek.myWeek &&
        A.runWeek.myWeek()
          ? ' Training: add ' + lack + ' (or a date or deposit) to count as taking an order.'
          : '') +
        (/already has/.test(dup) ? '' : dup),
    );
    nameFix(id, s, shown);
    return s;
  }
  // council r97: a name read from lowercase words can be taken back in one tap, and a maybe-name is asked, never guessed.
  // What was tapped is kept on the request (nameFix) so wrong guesses can be counted.
  function nameFix(id, s, t) {
    // Round 50 (zv233, council r105): with no name at all ("dog man 5 for grandma") there was no button, only a training
    // line; "Add the name" opens the same box (relatives stay in the title as a note, never guessed).
    const addMode = !s.name && !s.guess && !s.ask;
    if (!t || !t.querySelector || !(s.guess || s.ask || addMode)) return;
    const word = s.guess || s.ask || '';
    // council r98: a person's typed name keeps its own capitals ("McKay"); only an all-lowercase one gets them
    const nice = v => (v === v.toLowerCase() ? cap(v) : v);
    // council r101: every name change says "Saved for X: title." with an Undo that puts the name and title back
    // Dec 27 anchor 9 (a11): this Undo took the name off and the request left Customer pickup, which read as deleted.
    // It says what it does, and after it, that the request is still saved.
    const told = (x, was) =>
      A.undoToast(
        'Saved for ' +
          (x.name || 'no name') +
          (x.contact && x.contact !== was.contact ? ' · ' + x.contact : '') +
          ': ' +
          x.text +
          '.',
        () => {
          const y = W().find(z => z.id === id) || x;
          Object.assign(y, was);
          delete y.nameFix;
          A.save();
          A.route();
          toast('Name undone. The request is still saved: ' + y.text + (y.name ? ' (for ' + y.name + ')' : '') + '.');
        },
        20000,
        'Undo the name',
      );
    // Round 51 (zv237, council r106): an old pop-up's "Yes" overwrote a name fixed by hand since. Its buttons act only
    // while the request is exactly as saved (name, title and its edit count); otherwise they just say what is saved.
    const stamp = x => [x.name || '', x.text, (x.edits || []).length, x.nameFix || ''].join('|');
    const x0 = W().find(y => y.id === id);
    const at = x0 ? stamp(x0) : '';
    const go = mode => {
      const x = W().find(y => y.id === id);
      if (!x) return;
      if (stamp(x) !== at) {
        t.remove();
        return toast('Already fixed: saved for ' + (x.name || 'no name') + ': ' + x.text + '.');
      }
      const was = { name: x.name, text: x.text, contact: x.contact };
      const adding = addMode || mode === 'no';
      if (mode === 'no') {
        // council r106: "No" is a real answer: the word stays in the title, and the name is asked for
        x.nameFix = 'no';
        A.save();
      }
      if (s.ask && mode === 'yes') {
        // round 49 (zv228, council r103): "the women for rob" + Yes left "the women for": the "for" goes too
        x.text = x.text
          .replace(new RegExp('[\\s,;–—-]*(?:\\bfor\\s+)?' + word.replace(/[^a-z]/gi, '') + '[\\s,.;-]*$'), '')
          .trim();
        x.name = cap(word);
        x.nameFix = 'yes';
        A.save();
        t.remove();
        A.route();
        return told(x, was);
      }
      // Round 47-48 (zv219, zv223; councils r98, r101): a wrong guess ("for sam" when it's under Jess) is changed right
      // here: the box starts with the guess, selected, so typing replaces it; the old name does not go into the title.
      // "It's part of the title" is the other way out, for a title word read as a name.
      t.remove();
      const inp = h('input', {
        class: 'namefixin',
        'aria-label': 'Customer name',
        autocomplete: 'off',
        autocapitalize: 'words',
        value: x.name || '',
      });
      // Dec 27 anchor 9 (a11): adding a name can take a phone too (optional), so someone can call them back
      const ph =
        adding && !x.contact
          ? h('input', {
              class: 'namefixph',
              type: 'tel',
              'aria-label': 'Phone (optional)',
              placeholder: 'Phone (optional)',
              autocomplete: 'off',
            })
          : null;
      const save = () => {
        const v = inp.value.trim(),
          pv = ph ? ph.value.trim() : '';
        if (pv) x.contact = pv;
        if (pv && (!v || v === x.name)) {
          A.save();
          A.route();
          return told(x, was);
        }
        if (!v || v === x.name)
          return toast(
            x.name
              ? 'Nothing changed: it stays saved for ' + x.name + '.'
              : 'Kept with no name for now. Add it later with Fix on Saved by you today.',
          );
        x.name = nice(v);
        x.nameFix = adding ? 'added' : 'changed';
        A.save();
        A.route();
        told(x, was);
      };
      if (adding) inp.value = '';
      const q = A.undoToast(
        adding
          ? 'Who is it for? (the person picking it up: ' + x.text + ')'
          : 'What name is it under? (' + x.text + ')',
        save,
        120000,
        'Save name',
      );
      if (adding && q && q.querySelector)
        setTimeout(() => q.querySelector('.titlepart') && q.querySelector('.titlepart').remove(), 0);
      if (q && q.insertBefore) {
        q.insertBefore(inp, q.querySelector('button'));
        q.insertBefore(document.createTextNode(' '), q.querySelector('button'));
        if (ph) {
          q.insertBefore(ph, q.querySelector('button'));
          q.insertBefore(document.createTextNode(' '), q.querySelector('button'));
          ph.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              q.remove();
              save();
            }
          });
        }
        q.append(
          ' ',
          h(
            'button',
            {
              class: 'linkbtn titlepart',
              type: 'button',
              // round 49 (zv229, council r103): the title is fixed and the name is asked for right away (it fell to
              // the owner's notes as "Saved for no name" before); an empty box keeps it as a note
              onclick: () => {
                x.text = x.text + ' for ' + word;
                x.name = '';
                x.nameFix = 'title word';
                A.save();
                A.route();
                q.firstChild.textContent = 'Title fixed: ' + x.text + '. Who is it for? ';
                q.querySelector('.titlepart').remove();
                inp.value = '';
                q.dataset.at = String(Date.now());
                setTimeout(() => inp.focus(), 0);
              },
            },
            '"' + word + '" is part of the title',
          ),
        );
        inp.addEventListener('keydown', e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            q.remove();
            save();
          } else if (e.key === 'Escape') q.remove();
        });
        setTimeout(() => {
          inp.focus();
          inp.select();
        }, 0);
      }
    };
    const b = h(
      'button',
      { class: 'linkbtn namefix', type: 'button', onclick: () => go('yes') },
      addMode ? 'Add the name' : s.guess ? 'Wrong name? Change it' : 'Is "' + word + '" the name? Yes',
    );
    t.insertBefore(b, t.querySelector('button'));
    t.insertBefore(document.createTextNode(' '), t.querySelector('button'));
    if (s.ask) {
      const no = h(
        'button',
        { class: 'linkbtn namefixno', type: 'button', onclick: () => go('no') },
        "No, it's the title",
      );
      t.insertBefore(no, t.querySelector('button'));
      t.insertBefore(document.createTextNode(' '), t.querySelector('button'));
    }
  }

  function sayUndo(id, msg) {
    // Wave 2 (zv270, council r120): the Undo names its request, and taking it back says what was removed, with a
    // "Put it back" (it said "nothing was saved" after removing a real request with the customer's phone).
    const x0 = W().find(x => x.id === id),
      what = x =>
        (x.hold ? 'hold on ' : 'request for ') +
        String(x.text || '')
          .replace(/^hold\s+(?=\S)/i, '')
          .slice(0, 30) +
        (x.name ? ' (for ' + x.name + ')' : '');
    const undo = () => {
      const L = W(),
        i = L.findIndex(x => x.id === id && x.status === 'new');
      if (i < 0) return toast('Already picked up by someone: find it under Customer pickup.');
      const gone = L[i],
        out = [];
      // council r84: a hold and the order typed with it go back together
      for (let j = L.length - 1; j >= 0; j--)
        if (j === i || (L[j].status === 'new' && (L[j].pair === id || (gone.pair && L[j].id === gone.pair))))
          out.unshift([j, L.splice(j, 1)[0]]);
      A.save();
      A.route();
      const back = () => {
        out.forEach(([j, x]) => W().splice(Math.min(j, W().length), 0, x));
        A.save();
        A.route();
        toast('Put back: ' + out.map(([, x]) => what(x)).join(' and ') + '.');
      };
      if (A.undoToast)
        A.undoToast(
          'Request deleted: the ' + out.map(([, x]) => what(x)).join(' and ') + '.',
          back,
          20000,
          'Put it back',
        );
      else toast('Request deleted: the ' + what(gone) + '.');
    };
    // Round 33 (zv163, council r72): one save showed two messages, each with its own Undo, and after one Undo the other
    // still said "Saved". One message per saved item: a newer one replaces the older. "More room page" named a page
    // nobody could find: the real place is said instead.
    document.querySelectorAll('.toast[data-saveid="' + id + '"]').forEach(t => t.remove());
    if (A.undoToast) {
      const t = A.undoToast(
        msg + ' Wrong? Undo it, or find it later under',
        undo,
        20000,
        x0 ? 'Undo: ' + what(x0).replace(/ \(for .*\)$/, '') : 'Undo',
      );
      // Round 38 (zv179, zv185, zv186; council r80): "Saved by you today" was named but not a link, and hard to find.
      // Anchor 4 (a11): a request with a name or phone is listed on Customer pickup, not on Quick note: link there.
      if (t && t.dataset) {
        t.dataset.saveid = id;
        // fixw37 (anchor 25, a11): on the store tablet the save goes back to the PIN pad, and the next tap (the link
        // below) closed the Undo. It stays its whole time there, and the link opens this tablet's saves.
        if (kiosk()) delete t.dataset.page;
        const req = !kiosk() && x0 && (x0.name || x0.contact || +x0.paid > 0 || x0.hold);
        t.insertBefore(
          req
            ? h('a', { class: 'linkbtn mysavedlink', href: '#/pickup' }, 'Customer pickup (Saved requests)')
            : h('a', { class: 'linkbtn mysavedlink', href: '#/jot/mine' }, 'Saved by you today'),
          t.querySelector('button'),
        );
        // fixp5 (p14): no lone "." between the two links (it sat on a line of its own with big text)
        t.insertBefore(document.createTextNode(' '), t.querySelector('button'));
      }
      return t;
    } else toast(msg);
  }
  // Money or a date in the words (round 19, zv109) and what they say (round 21, zv116: "10 deposit" and a name before
  // "special order" were missed). Shared by the box on Today and the "More room" page.
  const MD =
    /\$\s?\d|\b(deposit|dep|pd|paid|prepaid|pre-paid|special order|needed? (it )?by|in \d+ (days?|weeks?)|next (week|month)|(by|next) (mon|tues|wednes|thurs|fri|satur|sun)day)\b/i;
  // fixp4 (p10): "Special order: The Wager" has no deposit or date, so the ask says what it did see
  const MDONLY =
    /\$\s?\d|\b(deposit|dep|pd|paid|prepaid|pre-paid|needed? (it )?by|in \d+ (days?|weeks?)|next (week|month)|(by|next) (mon|tues|wednes|thurs|fri|satur|sun)day)\b/i;
  const mdSay = (el, v) => {
    const p = el.querySelector('p');
    if (p)
      p.replaceChildren(
        ...(MDONLY.test(v)
          ? [h('b', null, 'Looks like a deposit or a date. '), 'The order form keeps those; a plain note does not.']
          : [
              h('b', null, 'Looks like a special order. '),
              'The order form keeps the price and deposit; a plain note does not.',
            ]),
      );
  };
  // Round 22 (zv120, council r34): a hold is a book on our shelf, kept behind the counter. It was saved as an order.
  const HOLD =
    /\b(hold|holding|held (?:till|til|until|for)|keep (?:it |this |them )?(?:till|til|until) |put (it |this |them )?(aside|back)|set (it |this |them )?aside|save (it|this|them) for|until payday|till payday)\b/i;
  const holdDays = () => {
    const r = A.situationRule && A.situationRule('holds'),
      m = r && /up to (\d+) days?/i.exec(r.t);
    return m ? +m[1] : 3;
  };
  A.holdDays = holdDays;
  // Round 25 (zv131): "the hobbit hold til fri" was saved as the title. The hold words go; the book stays.
  // Council r46: only a lowercase command at the start or end goes ("The Hold Steady", "Hold Me Closer" stay).
  const HW =
    '(?:(?:please )?(?:on )?hold(?:ing)?(?: it| this| them)?(?: for (?:me|them|her|him))?|(?:put|set) (?:it |this |them )?(?:aside|back)|save (?:it|this|them) for)';
  const holdTitle = t => {
    const o = String(t || '');
    const c = o
      .replace(/^\s*hold\s*:\s*(?=\S)/i, '') // fixp1 (p02): "Hold: Piranesi" is the command with a colon
      .replace(/^\s*Hold(?=\s+(?:The|A|An|My|Our|This|That)\b)\s*/, '') // round 26: "Hold The Night Circus" (zv135)
      .replace(/[\s,:;-]*\b(?:until|till|by)\s*$/i, '') // a date word left behind once the date was read
      .replace(new RegExp('^\\s*' + HW + '\\b[\\s,:;-]*'), '')
      .replace(new RegExp('[\\s,:;-]*\\b' + HW + '\\s*$'), '')
      .trim();
    return c || o;
  };
  A.holdTitle = holdTitle;
  // Round 40 (zv193, council r84): "hold Iron Flame for Jess till Sunday and also order Onyx Storm for her" saved one hold
  // titled "Iron Flame and order Onyx Storm", and the order was never made. The order part is split off and saved too.
  const twoAsk = t => {
    const m = String(t || '').match(
      /^(.*?\S)(?:\s*[,;]\s*(?:[Aa]nd\s+)?|\s+[Aa]nd\s+)(?:[Aa]lso\s+)?(?:(?:[Ss]pecial[\s-]+)?[Oo]rder|get (?:her|him|them))\s+(.+)$/,
    );
    if (!m) return null;
    const ord = m[2]
      .replace(/[\s,;]+(?:for (?:her|him|them)(?: too)?|too|as well)\b.*$/i, '')
      .replace(/[\s,;]+$/, '')
      .trim();
    return ord && /^hold\b|\bhold\b/i.test(m[1]) ? { hold: m[1], order: ord } : null;
  };
  // The hold choice, shared by the Today box and the More room page. vals() gives [text, name, contact].
  function holdAsk(vals, after, no, keepKey) {
    // Council r34: show the date read from the words (or the store's limit) and let them fix it before saving.
    const localToday = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const until = h('input', { type: 'date', 'aria-label': 'Hold until' }),
      dep = h('input', {
        type: 'number',
        min: '0',
        step: '0.01',
        inputmode: 'decimal',
        'aria-label': 'Deposit taken, in dollars',
        placeholder: 'none',
      }),
      note = h('p', { class: 'small' }),
      twoBox = h('input', { type: 'checkbox', checked: true }),
      twoHold = h('b'),
      twoOrd = h('b'),
      // council r84: a box per thing, not a sentence (zv193 skips long text)
      twoNote = h(
        'div',
        { class: 'twoask', hidden: true },
        h('p', { class: 'small' }, 'Hold: ', twoHold),
        h('label', { class: 'checkrow' }, twoBox, h('span', null, 'Also save order: ', twoOrd)),
      ),
      // Round 23 (zv123, council r38): name and phone on the hold itself, so it can be found and they can be called
      hn = h('input', { type: 'text', maxlength: '80', 'aria-label': 'Hold for (name)', autocomplete: 'off' }),
      hp = h('input', { type: 'tel', maxlength: '120', 'aria-label': 'Their phone or email', autocomplete: 'off' });
    const noPh = h('input', { type: 'checkbox' }),
      longSay = h('span', { class: 'small holdlong', role: 'status', hidden: true });
    const el = h(
      'div',
      // fixp3 (p06): the form is not a live region (it was read out whole); one short line is
      { class: 'msg', hidden: true, 'data-keepopen': keepKey || 'hold' },
      h('p', { class: 'sr', role: 'status' }, 'Hold form open'),
      h(
        'p',
        null,
        h('b', null, 'A hold? '),
        "Find it on the shelf first. A hold isn't an order: it goes behind the counter with a slip.",
      ),
      h(
        'div',
        { class: 'grid g2' },
        h('label', { class: 'f' }, 'Name', hn),
        // fixp2 (p06): the tick box has its own label, not inside the phone's (a screen reader read both as one)
        h(
          'div',
          { class: 'holdph' },
          h('label', { class: 'f' }, 'Phone or email', hp),
          h('label', { class: 'checkrow small' }, noPh, " They won't give one"),
        ),
        // fixw42 (b02): the hold limit warning sits under the date itself, as soon as the date passes it
        h('label', { class: 'f' }, 'Hold until', until, longSay),
        h('label', { class: 'f' }, 'Deposit taken ($)', dep),
      ),
      note,
      twoNote,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn sm holdsave',
            type: 'button',
            onclick: function saveHold(again) {
              const [t, n, c] = vals(),
                o = orderFrom(t, n, c),
                max = holdDays(),
                u = until.value,
                paid = Math.round((+dep.value || 0) * 100) / 100,
                long = u && A.addDays && u > A.addDays(localToday(), max);
              const nm2 = hn.value.trim(),
                ph2 = hp.value.trim();
              if (!nm2 || (!ph2 && !noPh.checked)) {
                toast("A hold needs the customer's name and phone (or email). Add them, then save.");
                return (nm2 ? hp : hn).focus();
              }
              // round 39 (zv189, zv185): "…for Theo" is the name, so it leaves the title
              const esc = nm2.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              const two = twoAsk(o.ask);
              const ttl = holdTitle(two ? two.hold : o.ask)
                .replace(new RegExp('\\s*\\bfor\\s+' + esc + '\\b', 'i'), ' ')
                .replace(/\s+/g, ' ')
                .trim();
              // fixp1 (p02): a second customer got a hold on the same last copy with no word. Asked first.
              const held = again === true || !A.heldElse ? [] : A.heldElse({ text: ttl, name: nm2, contact: ph2 });
              if (held.length)
                return A.undoToast(
                  A.heldSay(held) + ' Hold another copy only if we have one.',
                  () => saveHold(true),
                  15000,
                  'We have another copy: hold it',
                );
              // fixp3 (p06): one message for the save (it was "Saved: …" and then "Hold saved …", both read out)
              const said = sv =>
                'Hold saved: ' +
                sv.text.slice(0, 60) +
                (sv.name ? ' · for ' + sv.name : '') +
                (sv.contact ? ' · ' + sv.contact : '') +
                (u ? ' · until ' + A.fmtDate(u) : '') +
                '. Put it behind the counter with a slip: name, phone, hold-until date.' +
                (long
                  ? paid > 0
                    ? " Longer than the store's " + max + ' days, with a deposit: OK.'
                    : " That is longer than the store's " + max + ' days: ask for a deposit, or ask the owner.'
                  : '') +
                (paid > 0
                  ? ' Ring the $' +
                    paid.toFixed(2) +
                    ' on the register as a deposit (Ring up a sale > Take a deposit).' +
                    (A.afterCountOut ? A.afterCountOut() : '')
                  : ''); // the message's own end names Customer pickup (sayUndo)
              const both = two && twoBox.checked;
              const s = add(
                ttl,
                nm2,
                ph2,
                {
                  hold: true,
                  holdUntil: u,
                  ...(o.whenSaid ? { said: o.whenSaid } : {}),
                  ...(paid > 0 ? { paid } : {}),
                  // council r52: cash taken after count-out sits in an envelope; the owner's list says so
                  ...(paid > 0 && A.afterCountOut && A.afterCountOut() ? { envelope: true } : {}),
                  ...(!ph2 ? { noContact: true } : {}),
                },
                both ? () => '' : said,
              );
              if (!s) return;
              if (both)
                add(
                  two.order,
                  nm2,
                  ph2,
                  { pair: W()[0].id },
                  s2 => said(s) + ' Also saved the order: ' + s2.text.slice(0, 60) + '.',
                );
              el.hidden = true;
              after();
            },
          },
          'Save as a hold',
        ),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: no }, "No, it's an order or a note"),
      ),
    );
    el.show = () => {
      const [t, n, c] = vals(),
        o = orderFrom(t, n, c),
        max = holdDays();
      let usedMax = false;
      [note, longSay].forEach(x => (x.style.minHeight = ''));
      const short = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      // fixp6 (p14): the hold page shows the date box before Save; a date changed there comes along
      const pick = vals()[3];
      until.value = pick || o.needBy || (A.addDays ? A.addDays(localToday(), max) : '');
      // Round 39 (zv189, zv185; council r81): "hold Spy x Family 12 for Theo til Saturday" left the name empty. A hold is
      // for someone, so a capitalised name after "for" is the name (not a title word like "for Book Club").
      const forName = (() => {
        const m = String(t || '').match(
          /\bfor\s+((?:(?:Mr|Mrs|Ms|Miss|Dr)\.?\s)?[A-Z][\w'’-]+)(?=\s*(?:$|[,.;]|\s(?:til|till|until|by|on|next|tomorrow|tmrw|mon|tue|wed|thu|fri|sat|sun)))/,
        );
        if (m && !NOTNAME.test(m[1])) return m[1];
        // Round 47 (zv220, council r98): "hold the women for hope 715…" left the box empty. One lowercase word after "for"
        // at the end is put in the box to check (never mom, gran, book club…).
        const l = String(t || '').match(
          /\bfor\s+([a-z][a-z'’-]{1,14})(?=\s*(?:$|[,.;]|\s+[\d(+]|\s(?:til|till|until|by|on|next|tomorrow|tmrw|mon|tue|wed|thu|fri|sat|sun)))/,
        );
        return l && !NAMESTOP.has(l[1]) ? cap(l[1]) : '';
      })();
      const two = twoAsk(o.ask);
      twoNote.hidden = !two;
      if (two) {
        twoHold.textContent = holdTitle(two.hold);
        twoOrd.textContent = two.order;
        twoBox.checked = true;
      }
      hn.value = o.name || n || forName;
      hp.value = o.contact || c || '';
      dep.value = o.paid ? String(o.paid) : '';
      const say = () => {
        const long = until.value && A.addDays && until.value > A.addDays(localToday(), max),
          // fixp1 (p02): "Tuesday = Jan 5", read from the words, while the date is still that day
          said = o.daySaid && until.value === o.needBy ? o.daySaid + ' = ' + short(o.needBy) : '';
        if (usedMax && A.addDays && until.value !== A.addDays(localToday(), max)) usedMax = false;
        // Round 25 (zv131, council r46): the store's hold rule shows before saving, while the customer is still here,
        // with a one-tap way back to the limit.
        // round 26 (zv135): replaceChildren writes a bare null as the word "null"; only real parts go in
        const parts = [
          (said
            ? said + ': check the date. '
            : pick && until.value === pick
              ? 'Check the date. '
              : o.needBy
                ? 'Read from what you typed: check the date. '
                : 'No date typed: the store keeps holds up to ' + max + ' days. ') +
            (+dep.value > 0
              ? 'Deposit read as $' +
                (+dep.value).toFixed(2) +
                ': check it.' +
                (A.afterCountOut ? A.afterCountOut() : '')
              : 'No deposit read. Took one? Type it.'),
          // fixp1 (p02): the button used to vanish once tapped, the buttons below moved up, and the next tap
          // landed on "No, it's an order". It stays the same size, used.
          (long || usedMax) && A.addDays
            ? h(
                'button',
                {
                  class: 'btn quiet sm holdmax',
                  type: 'button',
                  disabled: !long,
                  onclick: () => {
                    // the text above the buttons gets shorter: its room is kept, so nothing below moves
                    const hs = [note, longSay].map(x => x.offsetHeight);
                    until.value = A.addDays(localToday(), max);
                    usedMax = true;
                    say();
                    [note, longSay].forEach((x, i) => (x.style.minHeight = hs[i] + 'px'));
                  },
                },
                long ? 'Use the ' + max + '-day limit' : max + '-day limit used ✓',
              )
            : null,
        ];
        note.replaceChildren(...parts.filter(Boolean));
        longSay.hidden = !long && !usedMax;
        longSay.textContent = !long
          ? usedMax
            ? 'Set to ' + short(until.value) + ', the ' + max + '-day limit.'
            : ''
          : +dep.value > 0
            ? // round 28 (zv145): the warning stayed after the deposit was typed
              "Past the store's " + max + '-day hold limit, with a deposit: OK.'
            : (said ? said + ', past the ' : "That date is past the store's ") +
              max +
              '-day ' +
              (said ? 'limit' : 'hold limit') +
              ': ask for a deposit, or a shorter date, or ask the owner.';
      };
      until.onchange = say;
      until.oninput = say;
      dep.oninput = say;
      say();
      el.hidden = false;
      el.querySelector('.row button').focus();
    };
    // After a redraw (shell.js): open again with what was typed in the box itself kept, not read again from the words.
    el.reopen = () => {
      const had = [hn, hp, until, dep].map(x => x.value),
        f = document.activeElement;
      el.show();
      [hn, hp, until, dep].forEach((x, i) => {
        if (had[i] !== '') x.value = had[i];
      });
      dep.oninput();
      if (f && f !== document.body && f.isConnected) f.focus({ preventScroll: true });
    };
    return el;
  }
  // Round 24 (zv129): counter shorthand. "$15 dep pd", "dep $15", "pd 10" read as a deposit, and the words leave the title.
  const shorthand = v =>
    String(v || '')
      .replace(/\bdep(?:osit)?\.?\s*(?:pd|paid)\b\.?/gi, 'deposit')
      .replace(/\bdep\b\.?/gi, 'deposit')
      .replace(/\b(?:pd|ppd)\b\.?/gi, 'paid')
      // round 25 (zv131): "til fri", "thru sat", "tmrw"
      .replace(/\b(?:til|thru|through)\b/gi, 'until')
      .replace(/\b(?:tmrw|tmw|tmr|tomorow)\b/gi, 'tomorrow')
      .replace(
        /\b(until|till|by|next|on)\s+(mon|tue|tues|wed|weds|thu|thur|thurs|fri|sat|sun)\b\.?/gi,
        (m, w, d) =>
          w +
          ' ' +
          {
            mon: 'monday',
            tue: 'tuesday',
            tues: 'tuesday',
            wed: 'wednesday',
            weds: 'wednesday',
            thu: 'thursday',
            thur: 'thursday',
            thurs: 'thursday',
            fri: 'friday',
            sat: 'saturday',
            sun: 'sunday',
          }[d.toLowerCase()],
      );
  A.jotShorthand = shorthand;
  function orderFrom(v, name, contact) {
    v = shorthand(v);
    const s = split(v, name, contact);
    // Round 22 (zv120): "boxed set 32 dollars, 10 dollar deposit" filled 32. The amount next to the word wins; a lone
    // amount counts only when it is the only one typed.
    const v2 = v
      .replace(EMAIL, ' ')
      .replace(PHONE, ' ')
      .replace(/\b\d{3}[-.]\d{4}\b/, ' ');
    const near = v2.match(
        /\b(?:paid|deposit(?: of)?)\s?\$?(\d+(?:\.\d{1,2})?)\b|\$?\b(\d+(?:\.\d{1,2})?)\s?(?:dollars?\s|bucks\s)?(?:deposit|paid)\b/i,
      ),
      amts = v2.match(/\$\s?\d+(?:\.\d{1,2})?|\b\d+(?:\.\d{1,2})?\s?(?:dollars?|bucks)\b/gi) || [];
    const paid =
      /\b(deposit|paid|prepaid|pre-paid)\b/i.test(v) &&
      ((near && (near[1] || near[2])) || (amts.length === 1 ? amts[0].replace(/[^\d.]/g, '') : null));
    const m = v.match(/\bin (\d+) (days?|weeks?)\b/i),
      // fixp1 (p02): "pick up Tuesday" was not read, so the hold got the 3-day date while the words said Tuesday
      wd = v.match(
        /\b(?:by|next|until|till|on|(?:pick(?:s|ing)?[\s-]?up|come(?:s|ing)? (?:in|back))(?: on| by| next)?) (mon|tues|wednes|thurs|fri|satur|sun)day\b/i,
      ),
      md = v.match(
        /\b(?:by|until|till|on|for)?\s?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b|\b(?:by|until|till|on) (\d{1,2})\/(\d{1,2})\b/i,
      ),
      today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10); // local day, not UTC
    let daySaid = '',
      needBy = m && A.addDays ? A.addDays(today, +m[1] * (/week/i.test(m[2]) ? 7 : 1)) : '';
    if (!needBy && /\btomorrow\b/i.test(v) && A.addDays) needBy = A.addDays(today, 1);
    if (!needBy && wd && A.addDays) {
      const want = ['sun', 'mon', 'tues', 'wednes', 'thurs', 'fri', 'satur'].indexOf(wd[1].toLowerCase()),
        now = new Date(today + 'T12:00:00').getDay();
      needBy = A.addDays(today, (want - now + 7) % 7 || 7);
      daySaid = wd[1].charAt(0).toUpperCase() + wd[1].slice(1).toLowerCase() + 'day';
    }
    if (!needBy && md) {
      const mo = md[1]
          ? 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(md[1].toLowerCase().slice(0, 3)) / 3
          : +md[3] - 1,
        dd = +(md[2] || md[4]),
        y = +today.slice(0, 4);
      if (mo >= 0 && mo < 12 && dd >= 1 && dd <= 31) {
        let d = y + '-' + String(mo + 1).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
        if (d < today) d = y + 1 + d.slice(4);
        needBy = d;
      }
    }
    let text = s.text,
      nm = s.name || '',
      guessed = false; // a name read from "X special order" (it may really be the title: zv141)
    // "Tou Vang special order, 10 deposit, needs in 10 days": the name before "special order" / "wants"
    if (!nm) {
      const n2 = text.match(/^([A-Z][\w'’-]+(?:\s[A-Z][\w'’-]+)?)\s+(?:special order|wants|needs|would like)\b/);
      if (n2) {
        nm = n2[1];
        guessed = true;
      }
    }
    // the money and date words are in their own fields now: keep the book words
    text = text
      .replace(/,?\s*(?:paid\s*)?\$?\d+(?:\.\d{1,2})?\s?(?:dollars?\s)?(?:deposit|paid)\b/gi, '')
      .replace(/,?\s*(?:paid|deposit(?: of)?)\s?\$?\d+(?:\.\d{1,2})?(?:\s?deposit)?/gi, '')
      .replace(/,?\s*(?:needs?|needed|wants? it)?\s*(?:by|in)\s+\d+\s(?:days?|weeks?)\b/gi, '')
      .replace(
        /,?\s*(?:needs?|needed|wants? it)?(?:\s+it\b)?\s*(?:(?:by|until|till) next|by|next|until|till) (?:mon|tues|wednes|thurs|fri|satur|sun)day\b/gi,
        '',
      )
      // fixp1 (p02): "pick up by Mon" left "pick up" in the title; the words are kept on the hold as what they said
      .replace(
        /,?\s*(?:(?:will|to|can|they'll|she'll|he'll)\s+)?(?:pick(?:s|ing)?[\s-]?up|come(?:s|ing)? (?:in|back))(?: on| next)? (?:mon|tues|wednes|thurs|fri|satur|sun)day\b/gi,
        '',
      )
      .replace(/,?\s*(?:(?:will|to|can)\s+)?pick(?:s|ing)?[\s-]?up\s*$/i, '')
      .replace(
        /,?\s*(?:needs?|needed|wants? it)?(?:\s+it\b)?\s*(?:by|until|till) (?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}(?:st|nd|rd|th)?|\d{1,2}\/\d{1,2})\b/gi,
        '',
      )
      // fixp4 (p10): "…for Jo, pick up tomorrow" left ", pick up" in the title
      .replace(
        /,?\s*(?:(?:will|to|can|they'll|she'll|he'll)\s+)?(?:pick(?:s|ing)?[\s-]?up|come(?:s|ing)? (?:in|back))\s+tomorrow\b/gi,
        '',
      )
      .replace(/,?\s*(?:needs?|needed|wants? it)?\s*(?:by|until|till)?\s*tomorrow\b/gi, '')
      .replace(
        /[,.;\s]*\b(?:paid nothing(?: yet)?|nothing paid(?: yet)?|no deposit(?: yet)?|not paid(?: yet)?)\b/gi,
        '',
      ) // round 26 (zv137)
      .replace(/\.{2,}/g, '.')
      .replace(/^\s*special order\s*[:–-]\s*/i, '') // fixp4 (p10): "Special order: The Wager" kept the colon
      .replace(/\s*special order\b/i, '')
      .replace(/,?\s*(?:until|till|on|by) (?:pay ?day|next pay ?check)\b/gi, '')
      .replace(/[\s,.;-]+$/, '')
      .trim();
    if (!nm) {
      const n3 = text.match(/(?:\s(?:for|-)\s|,\s*)([A-Z][\w'’-]+(?:\s[A-Z][\w'’-]+)?)$/); // round 24: "Dune, Maria Lopez, 715…" too
      // council r42: "Dune, Part One" is a title, not a name
      if (n3 && s.contact && !NOTNAME.test(n3[1])) {
        nm = n3[1];
        text = text.slice(0, n3.index).trim();
      }
    }
    if (nm && text.startsWith(nm))
      text = text
        .slice(nm.length)
        .replace(/^[\s,:-]+/, '')
        .trim();
    // Round 27 (zv141, council r51): "Demon Copperhead special order $15 dep pd" filed the deposit under the book's
    // name. A guessed name that leaves no title is the title.
    if (guessed && !text.replace(/[\s,.;:-]+/g, '')) {
      text = nm;
      nm = '';
    }
    return {
      ask: text || s.text,
      name: nm,
      contact: s.contact || '',
      paid: paid ? +paid : null,
      needBy,
      need: needBy ? 'date' : '',
      ...(daySaid ? { daySaid, whenSaid: wd[0] } : {}),
    };
  }
  A.orderFrom = orderFrom;
  // The one-line box at the top of Today (areas.js): type and Enter, or open the full screen to talk or scan.
  // fixw37 (anchor 25, a11): the saves made on this store tablet today (ids only, on this device)
  const TABKEY = 'ss-jot-tabsaves';
  const tabIds = () => {
    try {
      const d = JSON.parse(localStorage.getItem(TABKEY) || 'null');
      return d && d.day === new Date().toDateString() ? d.ids : [];
    } catch (e) {
      return [];
    }
  };
  const tabSaved = id => {
    try {
      localStorage.setItem(
        TABKEY,
        JSON.stringify({ day: new Date().toDateString(), ids: tabIds().concat(id).slice(-40) }),
      );
    } catch (e) {}
  };
  // what this person saved today (same rule as the list on the More room page)
  const mineNow = () =>
    here().filter(x => x.status === 'new' && x.by === A.me() && Date.now() - new Date(x.at) < 12 * 36e5);
  // Round 41 (zv197, zv190; council r85): "Saved by you today (0)" after a refund decision and an owner question read as
  // lost work. Those count too, and are listed (they live on their own pages).
  const otherToday = () => {
    const day = A.isoDay(new Date()),
      me = A.me(),
      hb = (S().handbook || {})[S().site] || {},
      L = (hb.awayLog || []).filter(x => x.by === me && A.dayOf(x.at) === day),
      // Dec 27 anchor 10 (a12): a note (a rude customer, a spill) is something that happened, not a decision.
      // A question asked there is already under asks.
      note = x => !x.amt && x.ok == null;
    return {
      // w28 (a12): a rough moment is sent as an ask too; it is counted once, as a thing that happened
      asks: (A.knowMine ? A.knowMine() : []).filter(a => A.dayOf(a.at) === day && !a.rough),
      decs: L.filter(x => !note(x)),
      happened: L.filter(x => note(x) && !x.asked),
    };
  };
  const otherCount = () => {
    const o = otherToday();
    return o.asks.length + o.decs.filter(x => !x.undone).length + o.happened.length;
  };
  // council r85: say what the number counts ("3: 1 request, 1 question, 1 decision")
  const savedLabel = () => {
    const o = otherToday(),
      r = mineNow().length,
      q = o.asks.length,
      d = o.decs.filter(x => !x.undone).length,
      t = o.happened.length,
      pl = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'),
      parts = [
        r ? pl(r, 'request') : '',
        q ? pl(q, 'question') : '',
        d ? pl(d, 'decision') : '',
        t ? (t === 1 ? '1 thing that happened' : t + ' things that happened') : '',
      ].filter(Boolean);
    return (
      '📝 Saved by you today (' +
      (r + q + d + t) +
      (parts.length > 1 || q || d || t ? ': ' + parts.join(', ') : '') +
      ')'
    );
  };
  A.quickJot = () => {
    if (!A.viewOn('jot')) return null;
    const box = h('input', {
      type: 'text',
      maxlength: '400',
      autocomplete: 'off',
      placeholder: A.words().quick,
      'aria-label': 'A customer wants',
    });
    // Round 46 (zv215, council r96): the Home box lost what was typed when someone was pulled away; More room kept it
    // (fix 93). Same keeping here: per person, 8 hours, cleared once saved, held, sent to the order form or signed out.
    const hKey = 'ss-jot-page-home-' + A.me();
    const hDrop = () => {
      try {
        localStorage.removeItem(hKey);
      } catch (e) {}
    };
    box.addEventListener('input', () => {
      try {
        if (box.value.trim()) localStorage.setItem(hKey, JSON.stringify({ w: box.value, at: Date.now() }));
        else hDrop();
      } catch (e) {}
    });
    let hWas = null;
    try {
      hWas = JSON.parse(localStorage.getItem(hKey) || 'null');
    } catch (e) {}
    if (hWas && Date.now() - hWas.at > 8 * 36e5) (hDrop(), (hWas = null));
    if (hWas && hWas.w) box.value = hWas.w;
    const hNote =
      hWas && hWas.w
        ? h(
            'p',
            { class: 'small hkept', role: 'status' },
            'Kept what you typed before you left (on this device only). ',
            h(
              'button',
              {
                class: 'linkbtn',
                type: 'button',
                onclick: e => {
                  box.value = '';
                  hDrop();
                  e.currentTarget.parentNode.remove();
                  box.focus();
                },
              },
              'Clear it',
            ),
          )
        : '';
    let plainOk = false,
      holdNo = false;
    const toForm = () => (hDrop(), A.startWant(orderFrom(box.value)));
    const askHold = holdAsk(
      () => [box.value, '', ''],
      () => {
        box.value = '';
        hDrop();
        A.route();
      },
      () => {
        holdNo = true;
        askHold.hidden = true;
        go();
      },
      'hold-today',
    );
    const ask = h(
      'div',
      { class: 'msg', hidden: true, 'data-keepopen': 'md-today' }, // fixp3: only the first line is read out
      h(
        'p',
        { role: 'status' },
        h('b', null, 'Looks like a deposit or a date. '),
        'The order form keeps those; a plain note does not.',
      ),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn sm', type: 'button', onclick: toForm }, 'Finish on the order form'),
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              plainOk = true;
              go();
            },
          },
          'Save as a plain note',
        ),
      ),
    );
    // Round 20 (zv111, council r29): "customer wants refund 40 dollars" was saved as a request nobody could find.
    // A refund or return goes to its own card, which checks the limit and tells the owner.
    // Round 21 (zv118): "25% off" was saved as a note; the discount card says what staff can give on their own.
    const DS = /\b\d{1,2}\s?(?:%|percent)(?:\s?off)?|\b(?:a )?discount\b|\$\d+(?:\.\d\d)? off\b/i;
    const askDisc = h(
      'div',
      { class: 'msg', hidden: true }, // fixp3: only the first line is read out
      h(
        'p',
        { role: 'status' },
        h('b', null, 'A discount? '),
        'The discount card says how much you can give on your own and tells the owner.',
      ),
      h(
        'div',
        { class: 'row' },
        h(
          'a',
          {
            class: 'btn sm',
            href: '#/away/discount',
            onclick: () => {
              box.value = '';
              hDrop();
            },
          },
          'Open the discount card',
        ),
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              plainOk = true;
              go();
            },
          },
          'No, save it as a note',
        ),
      ),
    );
    const RF =
      /\b(refund\w*|money back)\b|\b(return|exchange)\s+(it|this|that|them|a book|the book|for)\b|\bwants? to (return|exchange)\b|\b(a|make a) return\b/i; // not "The Return of the King"
    const askRefund = h(
      'div',
      { class: 'msg', hidden: true }, // fixp3: only the first line is read out
      h(
        'p',
        { role: 'status' },
        h('b', null, 'A refund or return? '),
        'Those have their own card: it checks what you can do on your own and tells the owner.',
      ),
      h(
        'div',
        { class: 'row' },
        h(
          'a',
          {
            class: 'btn sm',
            href: '#/away/refund',
            onclick: () => {
              box.value = '';
              hDrop();
            },
          },
          'Open the refund card',
        ),
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              plainOk = true;
              go();
            },
          },
          'No, save it as a note',
        ),
      ),
    );
    // Round 32 (zv162, council r67): "gift card" was saved as a note for the owner. Selling one has steps on Ring up a
    // sale; using one or checking what is left is the Gift card balance card.
    const GC = /\bgift ?(card|certificate)s?\b/i;
    const askGift = h(
      'div',
      { class: 'msg giftask', hidden: true }, // fixp3: only the first line is read out
      h(
        'p',
        { role: 'status' },
        h('b', null, 'A gift card? '),
        'Selling one, or checking what is left on one, has its own steps.',
      ),
      h(
        'div',
        { class: 'row' },
        h(
          'a',
          {
            class: 'btn sm',
            href: '#/ringup/giftcard',
            onclick: () => {
              box.value = '';
              hDrop();
            },
          },
          'Sell a gift card',
        ),
        h(
          'a',
          {
            class: 'btn ghost sm',
            href: '#/away/giftcard',
            onclick: () => {
              box.value = '';
              hDrop();
            },
          },
          'Check or use one',
        ),
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              plainOk = true;
              go();
            },
          },
          'No, save it as a note',
        ),
      ),
    );
    const go = () => {
      if (GC.test(box.value) && !plainOk) {
        askGift.hidden = false;
        ask.hidden = true;
        return askGift.querySelector('a').focus();
      }
      askGift.hidden = true;
      if (A.viewOn('away') && DS.test(box.value) && !RF.test(box.value) && !plainOk) {
        askDisc.hidden = false;
        ask.hidden = true;
        return askDisc.querySelector('a').focus();
      }
      askDisc.hidden = true;
      if (A.viewOn('away') && RF.test(box.value) && !plainOk) {
        askRefund.hidden = false;
        ask.hidden = true;
        return askRefund.querySelector('a').focus();
      }
      askRefund.hidden = true;
      if (HOLD.test(box.value) && !holdNo && !plainOk && split(box.value).text) {
        ask.hidden = true;
        return askHold.show();
      }
      holdNo = false;
      askHold.hidden = true;
      // Money or a date in the words (round 19, zv109: "paid $10, needed in 2 weeks" became a plain note). Council r26:
      // ask, one tap either way, since a title can hold those words too ("Paid in Full").
      if (A.startWant && A.viewOn('wantbook') && MD.test(box.value) && !plainOk) {
        const s = split(box.value);
        if (s.text) {
          mdSay(ask, box.value);
          ask.hidden = false;
          return ask.querySelector('button').focus();
        }
      }
      const wasMD = plainOk;
      plainOk = false;
      ask.hidden = true;
      if (wasMD) {
        const typed = box.value,
          s = add(
            typed,
            undefined,
            undefined,
            undefined,
            s =>
              (MD.test(typed) ? 'Saved as a plain note: no deposit and no date kept.' : 'Saved as a note.') +
              (s.name || s.contact
                ? ' Find it under Customer pickup (Saved requests).'
                : " It waits on the owner's list to sort."),
          );
        if (s) {
          box.value = '';
          hDrop();
          A.route();
        }
        return;
      }
      if (add(box.value)) {
        box.value = '';
        hDrop();
        A.route();
        // Round 35 (zv171, zv168; council r75): after Enter the page was redrawn and the cursor left the box, so the
        // next request typed right away went nowhere. The cursor goes back into the new box.
        if (byKey) refocus();
      } else box.focus();
    };
    let byKey = false;
    const refocus = () => {
      const nb = document.querySelector('main input[aria-label="A customer wants"]');
      if (nb && document.activeElement !== nb) nb.focus({ preventScroll: true });
    };
    box.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        byKey = true;
        try {
          go();
        } finally {
          byKey = false;
        }
      }
    });
    const n = here().filter(x => x.status === 'new').length,
      mine = mineNow().length + otherCount();
    // Scan right here (Dec 9, the counter moment): the book's title and ISBN drop into the box.
    const camBox = h('div', { class: 'camwrap' });
    const scanned = async code => {
      const r = await A.scanner.lookup(code);
      const t = (r.title ? A.scanner.label(r) + ' ' : '') + (r.isbn ? 'ISBN ' + r.isbn : r.code);
      box.value = box.value.trim() ? box.value.trim() + ', ' + t : t;
      box.focus();
    };
    if (A.scanner) A.scanner.listen(box, scanned);
    // Round 24 (zv129): an order left half done on "A book we don't have" (maybe with a deposit) shows here until it is
    // finished, so ← Home never hides it.
    let wd = null;
    try {
      wd = A.wantDraft
        ? A.wantDraft()
        : (o => (o && Date.now() - o.at < 12 * 36e5 && (o.ask || o.title || +o.paid > 0) ? o : null))(
            JSON.parse(localStorage.getItem(A.personKey ? A.personKey('ss-wantdraft') : 'ss-wantdraft') || 'null'),
          );
    } catch (e) {}
    // w29 (security): one left by someone else on the store tablet says who started it, never the customer
    const left = (A.wantLeft ? A.wantLeft() : []).map(o => {
      const n = String(o.byN).replace(/ \(sample\)$/, '');
      return h(
        'p',
        { class: 'small wantleft' },
        h('b', null, 'Unfinished order started by ' + (n || 'someone') + ': '),
        (o.title || 'a book') +
          ' · $' +
          o.paid.toFixed(2) +
          ' deposit taken. ' +
          (n || 'They') +
          ' finish' +
          (n ? 'es' : '') +
          ' it after tapping in.',
      );
    });
    const unfinished = wd
      ? h(
          'div',
          { class: 'card ' + (+wd.paid > 0 ? 'warn' : 'soft') + ' wantdraft', role: 'note' },
          h(
            'p',
            null,
            h('b', null, 'Unfinished order: '),
            wd.title || wd.ask || 'no title yet',
            wd.name ? ' · for ' + wd.name : '',
            +wd.paid > 0 ? ' · $' + (+wd.paid).toFixed(2) + ' deposit taken' : '',
          ),
          h('a', { class: 'btn sm', href: '#/wantbook' }, 'Finish it ›'),
        )
      : null;
    return h(
      'div',
      { class: 'card soft jotcard' },
      h('b', { class: 'jothead' }, 'A customer wants…'),
      unfinished,
      ...left,
      hNote,
      h(
        'div',
        { class: 'quickjot' },
        box,
        h('button', { class: 'btn sm', type: 'button', onclick: go }, 'Save'),
        A.scanner ? A.scanner.camButton(scanned, camBox, { once: true, camText: '📷 Scan' }) : null,
      ),
      // council r94: as they type "Heartstopper 5 for Robin 715-…", say if Robin already has it, before Save
      A.dupHint
        ? A.dupHint(box, () => {
            const q = split(box.value, '', '');
            return [q.text, q.name, q.contact];
          })
        : '',
      ask,
      askHold,
      askRefund,
      askGift,
      askDisc,
      camBox,
      h(
        'p',
        { class: 'small muted' },
        h('a', { href: '#/jot' }, 'More room: name, phone, or talk'),
        ' · ',
        kiosk()
          ? ''
          : [h('a', { href: '#/jot/mine', class: 'mysavedlink' + (mine ? '' : ' muted') }, savedLabel()), ' · '],
        h('a', { href: '#/cwant', class: 'havelink' }, '🔎 Do we have it?'),
        n && A.viewOn('wants') ? [' · ', h('a', { href: '#/wants' }, n + ' waiting to sort')] : null,
      ),
    );
  };
  function jot(v) {
    const holdMode = A.param() === 'hold'; // from Customer wants > Hold something we have (round 22)
    v.append(
      head(
        'Quick note · ' + A.site().name,
        holdMode ? 'Hold something we have' : 'A customer wants…',
        holdMode
          ? 'What it is, their name and phone, and when they will pick it up. It goes behind the counter with a slip.'
          : 'Type or talk. ' + A.words().caught + ' The rest can wait.',
      ),
    );
    if (A.viewOn('wantbook') && !kiosk() && !holdMode)
      v.append(
        h(
          'p',
          null,
          h(
            'a',
            { class: 'btn ghost sm', href: A.viewOn('fast') ? '#/fast' : '#/wantbook' },
            '⚡ Customer still here? Price it and get it ordered',
          ),
        ),
      );
    const what = h('textarea', {
      rows: '3',
      maxlength: '400',
      autocomplete: 'off',
      'aria-label': 'What do they want',
      placeholder: A.words().example,
      style: 'font-size:1.25rem',
    });
    const name = h('input', {
      type: 'text',
      maxlength: '80',
      autocomplete: 'off',
      placeholder: 'Their name (optional)',
      'aria-label': 'Customer name (optional)',
    });
    const contact = h('input', {
      type: 'text',
      maxlength: '120',
      autocomplete: 'off',
      inputmode: 'tel',
      placeholder: 'Phone or email (optional)',
      'aria-label': 'Phone or email (optional)',
    });
    // Round 45 (zv213, council r93): a half-typed request was lost on leaving this page (Home, Back). It is kept per
    // person for 8 hours and comes back with a note and a Clear; a save, a hold or the order form clears it.
    const pgKey = 'ss-jot-page-' + A.me();
    const pgDrop = () => {
      try {
        localStorage.removeItem(pgKey);
      } catch (e) {}
    };
    const pgKeep = () => {
      try {
        if (what.value.trim() || name.value.trim() || contact.value.trim())
          localStorage.setItem(
            pgKey,
            JSON.stringify({ w: what.value, n: name.value, c: contact.value, at: Date.now() }),
          );
        else pgDrop();
      } catch (e) {}
    };
    [what, name, contact].forEach(x => x.addEventListener('input', pgKeep));
    let pgWas = null;
    try {
      pgWas = JSON.parse(localStorage.getItem(pgKey) || 'null');
    } catch (e) {}
    if (pgWas && Date.now() - pgWas.at > 8 * 36e5) (pgDrop(), (pgWas = null));
    const pgNote = h('p', { class: 'msg pgkept', role: 'status', hidden: true });
    // council r93: a page opened with words already in it keeps them; the older draft is offered, not swapped in
    if (pgWas && (what.value || name.value || contact.value) && pgWas.w !== what.value) {
      pgNote.hidden = false;
      pgNote.append(
        h('b', null, 'You also had a half-typed request: '),
        String(pgWas.w || pgWas.n || '').slice(0, 60) + ' ',
        h(
          'button',
          {
            class: 'linkbtn',
            type: 'button',
            onclick: () => {
              what.value = pgWas.w || '';
              name.value = pgWas.n || '';
              contact.value = pgWas.c || '';
              pgNote.hidden = true;
              pgKeep();
            },
          },
          'Use that one instead',
        ),
      );
    } else if (pgWas && !what.value && !name.value && !contact.value) {
      what.value = pgWas.w || '';
      name.value = pgWas.n || '';
      contact.value = pgWas.c || '';
      pgNote.hidden = false;
      pgNote.append(
        h('b', null, 'Kept what you typed before you left. '),
        'Check it, then Save. ',
        h(
          'button',
          {
            class: 'linkbtn',
            type: 'button',
            onclick: () => {
              what.value = name.value = contact.value = '';
              pgDrop();
              pgNote.hidden = true;
              what.focus();
            },
          },
          'Clear it',
        ),
      );
    }
    // Round 21 (zv116, council r33): this page saved "$10 deposit, needed in 10 days" as a plain note. Same check as Today.
    let plainOk = false;
    const ask = h(
      'div',
      { class: 'msg', hidden: true, 'data-keepopen': 'md-page' }, // fixp3: only the first line is read out
      h(
        'p',
        { role: 'status' },
        h('b', null, 'Looks like a deposit or a date. '),
        'The order form keeps those; a plain note does not.',
      ),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              pgDrop();
              A.startWant(orderFrom(what.value, name.value, contact.value));
            },
          },
          'Finish on the order form',
        ),
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              plainOk = true;
              save();
            },
          },
          'Save as a plain note',
        ),
      ),
    );
    // fixp6 (p14): "when they will pick it up" had no date box until after Save. In hold mode it is here from the
    // start, filled from the typed words (or the store's hold limit) until it is changed by hand.
    const until0 = holdMode ? h('input', { type: 'date', 'aria-label': 'Hold until' }) : null,
      until0Box = holdMode ? h('label', { class: 'f holdfirst' }, 'Hold until', until0) : '';
    if (until0) {
      const guess = () => {
        if (until0.dataset.set) return;
        const nb = orderFrom(what.value, name.value, contact.value).needBy;
        until0.value = nb || (A.addDays ? A.addDays(A.isoDay(new Date()), holdDays()) : '');
      };
      guess();
      what.addEventListener('input', guess);
      // fixp7 (p18): a date typed in (input) counts as set by hand too, not only a picked one (change)
      ['input', 'change'].forEach(ev => until0.addEventListener(ev, () => (until0.dataset.set = '1')));
    }
    let holdNo = false;
    const askHold = holdAsk(
      () => [what.value, name.value, contact.value, until0 && until0.dataset.set ? until0.value : ''],
      () => {
        what.value = '';
        pgDrop();
        A.go('jot');
      },
      () => {
        holdNo = true;
        askHold.hidden = true;
        save();
      },
      'hold-page',
    );
    const save = () => {
      if ((holdMode || HOLD.test(what.value)) && !holdNo && !plainOk && what.value.trim()) {
        ask.hidden = true;
        if (until0) until0Box.hidden = true; // the hold form below has the same date
        askHold.show();
        // fixp7 (p18): Hold was already picked and the name and phone are typed: save it now, no second "Save as a hold".
        // The form still stays when there is something to check: a date past the store's limit, a deposit, or two asks.
        const q = x => askHold.querySelector(x),
          sv =
            holdMode &&
            name.value.trim() &&
            contact.value.trim() &&
            !q('.holdmax:not([disabled])') &&
            !(+(q('input[aria-label^="Deposit"]') || {}).value > 0) &&
            q('.twoask').hidden &&
            q('.holdsave');
        if (sv) sv.click();
        return;
      }
      holdNo = false;
      askHold.hidden = true;
      if (A.startWant && A.viewOn('wantbook') && !kiosk() && MD.test(what.value) && !plainOk) {
        mdSay(ask, what.value);
        ask.hidden = false;
        return ask.querySelector('button').focus();
      }
      plainOk = false;
      ask.hidden = true;
      const s = add(what.value, name.value, contact.value);
      if (!s) {
        toast('Type what they want first');
        what.focus();
        return;
      }
      what.value = name.value = contact.value = '';
      pgDrop();
      if (kiosk()) {
        location.hash = '#/kiosk';
        return;
      }
      A.route();
    };
    what.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        save();
      }
    });
    [name, contact].forEach(x =>
      x.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          save();
        }
      }),
    );
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const mic = Rec
      ? h(
          'button',
          {
            class: 'btn ghost',
            type: 'button',
            style: 'min-height:3rem',
            onclick: () => {
              const r = new Rec();
              r.lang = navigator.language || 'en-US';
              r.interimResults = false;
              r.maxAlternatives = 1;
              mic.textContent = '🎙️ Listening…';
              mic.disabled = true;
              r.onresult = e => {
                const said = e.results[0][0].transcript;
                what.value = (what.value ? what.value + ' ' : '') + said;
              };
              r.onend = r.onerror = () => {
                mic.textContent = '🎙️ Talk';
                mic.disabled = false;
                what.focus();
              };
              try {
                r.start();
              } catch (e) {
                r.onend();
              }
            },
          },
          '🎙️ Talk',
        )
      : null;
    // a scanned book (scanner anywhere on this screen, or the camera) goes into the box as its title and ISBN
    const scanned = async code => {
      const r = await A.scanner.lookup(code);
      const t = (r.title ? A.scanner.label(r) + ' ' : '') + (r.isbn ? 'ISBN ' + r.isbn : r.code);
      what.value = what.value.trim() ? what.value.trim() + ', ' + t : t;
      what.focus();
      toast(r.title ? 'Added ' + r.title : 'Added the code. Add the title if you know it.');
    };
    A.scanner.listen(what, scanned);
    const camBox = h('div', { class: 'camwrap' });
    v.append(
      h(
        'div',
        { class: 'card' },
        pgNote,
        what,
        h('div', { class: 'grid g2' }, name, contact),
        until0Box,
        // council r94: the same customer's same book, named before saving
        A.dupHint
          ? (() => {
              const hb = h('div');
              [what, name, contact].forEach(x =>
                x.addEventListener('input', () => hb.dispatchEvent(new Event('input'))),
              );
              return [
                hb,
                A.dupHint(hb, () => {
                  const q = split(what.value, name.value, contact.value);
                  return [q.text, q.name, q.contact];
                }),
              ];
            })()
          : '',
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            { class: 'btn', type: 'button', style: 'min-height:3rem;font-size:1.1rem;flex:1', onclick: save },
            'Save',
          ),
          mic,
          A.scanner.camButton(scanned, camBox, { once: true, camText: '📷 Scan the ' + A.words().thing }),
        ),
        ask,
        askHold,
        camBox,
        h(
          'p',
          { class: 'small muted' },
          Rec
            ? 'Talk fills the box. You can also say "Abby wants…" and the name is picked out for you.'
            : 'Tip: tap the microphone on your keyboard to talk instead of typing.',
        ),
      ),
    );
    {
      const carried = A.scanner.take();
      if (carried) scanned(carried);
    }
    // Round 25 (zv131, council r46): orders and holds saved here showed both in this list and under Saved requests, so
    // it looked unfinished. This list is notes to sort; saved orders and holds are named once, with where they are.
    const isReq = x => +x.paid > 0 || x.hold || !!x.needBy;
    // Council r54 (zv140): what I saved today, each with Remove, so a wrong save can be taken back after the toast is gone
    const mineToday = mineNow().slice(0, 10);
    // Wave 2 (zv270): on a device that asks for PINs, this list opens with your PIN (shifts.js)
    const mineGate =
      !kiosk() && A.pinGate && (mineToday.length || A.param() === 'mine') ? A.pinGate('Saved by you today') : null;
    if (mineGate) v.append(mineGate);
    const mineOf = x => h('span', { class: 'sr' }, ': ' + x.text + (x.name ? ', for ' + x.name : ''));
    if (mineToday.length && !kiosk() && !mineGate)
      v.append(
        h(
          'div',
          { class: 'card soft mysaved' },
          h('h2', null, 'Saved by you today (' + mineToday.length + ')'),
          h('p', { class: 'small muted' }, 'Saved one by mistake? Remove it here until someone picks it up.'),
          h(
            'ul',
            { class: 'list' },
            mineToday.map(x =>
              h(
                'li',
                null,
                h(
                  'span',
                  null,
                  x.text,
                  x.name ? ' · ' + x.name : '',
                  h(
                    'span',
                    { class: 'small muted' },
                    ' · ' +
                      A.fmtTime(x.at) +
                      (A.offline && A.offline.notSent('wants', x.id) // pass 3 (p05)
                        ? ' · saved on ' + A.offline.where() + ', not sent yet'
                        : isReq(x)
                          ? ' · in Customer pickup'
                          : " · on the owner's list to sort (you can still see it here)"),
                  ),
                ),
                ' ',
                // Round 48 (zv223, council r101): only Remove was here, so a wrong name meant removing and retyping it all.
                // Fix opens the same form as Customer pickup (with its history and undo), right in the row.
                A.reqEdit && x.status === 'new'
                  ? h(
                      'button',
                      {
                        class: 'btn ghost sm minefix',
                        type: 'button',
                        onclick: e => {
                          const li = e.currentTarget.closest('li');
                          li.append(A.reqEdit(x, () => A.route()));
                          e.currentTarget.remove();
                        },
                      },
                      'Fix',
                      mineOf(x), // fixp3 (p06): which one, in words inside the button
                    )
                  : '',
                ' ',
                h(
                  'button',
                  {
                    class: 'btn ghost sm',
                    type: 'button',
                    onclick: () => {
                      const L = W(),
                        i = L.findIndex(y => y.id === x.id && y.status === 'new');
                      if (i < 0) return toast('Someone already picked it up: find it under Customer pickup.');
                      const [gone] = L.splice(i, 1);
                      A.save();
                      A.route();
                      if (A.undoToast)
                        A.undoToast(
                          'Removed: ' + gone.text.slice(0, 40) + '.',
                          () => {
                            W().unshift(gone);
                            A.save();
                            A.route();
                          },
                          20000,
                          'Put it back',
                        );
                    },
                  },
                  'Remove',
                  mineOf(x),
                ),
              ),
            ),
          ),
        ),
      );
    // fixw37 (anchor 25, a11): on the store tablet, "Saved by you today" lists this tablet's saves by the same
    // person (or by whoever used the locked screen), each with Remove. Only what they saved: no customer name or phone.
    if (kiosk() && A.param() === 'mine') {
      // security (v420 read): with nobody tapped in, only the last 5 minutes, words only when the name was split out,
      // and never Remove on a hold or anything paid
      const ids = tabIds(),
        open = !(A.whoNow && A.whoNow()),
        tab = mineNow().filter(x => ids.includes(x.id) && (!open || Date.now() - new Date(x.at) < 5 * 60e3)),
        sayOf = x => (!open || x.name ? x.text : 'Note saved at ' + A.fmtTime(x.at)),
        keep = x => !!(x.hold || x.paid || x.amt > 0 || x.holdUntil);
      v.append(
        h(
          'div',
          { class: 'card soft mysaved tabsaved' },
          h('h2', null, 'Saved on this tablet today (' + tab.length + ')'),
          tab.length
            ? h(
                'ul',
                { class: 'list' },
                tab.map(x =>
                  h(
                    'li',
                    null,
                    h(
                      'span',
                      null,
                      sayOf(x),
                      x.name ? h('span', { class: 'small muted' }, ' · ' + A.fmtTime(x.at)) : '',
                    ),
                    ' ',
                    keep(x)
                      ? h(
                          'span',
                          { class: 'small muted' },
                          open ? ' Tap in to change it.' : ' A hold or deposit: change it on Customer pickup.',
                        )
                      : h(
                          'button',
                          {
                            class: 'btn ghost sm',
                            type: 'button',
                            onclick: () => {
                              const L = W(),
                                i = L.findIndex(y => y.id === x.id && y.status === 'new');
                              if (i < 0) return toast('Someone already picked it up.');
                              const [gone] = L.splice(i, 1);
                              A.save();
                              A.route();
                              if (A.undoToast)
                                A.undoToast(
                                  'Removed: ' + sayOf(gone).slice(0, 40) + '.',
                                  () => {
                                    W().unshift(gone);
                                    A.save();
                                    A.route();
                                  },
                                  10000,
                                  'Put it back',
                                );
                            },
                          },
                          'Remove',
                          h('span', { class: 'sr' }, ': ' + sayOf(x)), // fixp3 (p06): in words inside the button
                        ),
                  ),
                ),
              )
            : h('p', { class: 'small muted' }, 'Nothing saved on this tablet today, or someone already picked it up.'),
        ),
      );
    }
    // council r80: the link from Today and from the save message lands here
    if (A.param() === 'mine' && !mineGate && !kiosk()) {
      const o = otherToday();
      if (!mineToday.length)
        v.append(
          h(
            'p',
            { class: 'card soft mysaved' },
            o.asks.length || o.decs.length || o.happened.length
              ? 'No customer requests saved by you today.'
              : 'Nothing saved by you today yet.',
          ),
        );
      if (o.asks.length || o.decs.length || o.happened.length)
        v.append(
          h(
            'div',
            { class: 'card soft mysavedmore' },
            o.asks.length
              ? [
                  h('h2', null, 'Questions to the owner today (' + o.asks.length + ')'),
                  h(
                    'ul',
                    { class: 'list' },
                    o.asks.map(a =>
                      h(
                        'li',
                        null,
                        a.q.slice(0, 120),
                        h('span', { class: 'small muted' }, a.done ? ' · answered' : ' · waiting'),
                      ),
                    ),
                  ),
                  h('p', { class: 'small' }, h('a', { href: '#/needowner' }, 'See them under I need the owner ›')),
                ]
              : '',
            o.decs.length
              ? [
                  h('h2', null, 'Decisions you wrote down today (' + o.decs.filter(x => !x.undone).length + ')'),
                  h(
                    'ul',
                    { class: 'list' },
                    o.decs.map(x =>
                      h(
                        'li',
                        x.amt && x.ok === false ? { class: 'notgiven' } : null,
                        // council r92: a refused amount is marked apart, not listed like one given
                        x.amt && x.ok === false
                          ? h(
                              'span',
                              { class: 'chip amber' },
                              x.how === 'ask'
                                ? 'Not given: ask the owner'
                                : 'Not given: over your ' +
                                    (x.lim && A.fmtSitAmt ? A.fmtSitAmt(x.sit, x.lim) + ' ' : '') +
                                    'limit',
                            )
                          : '',
                        x.amt && x.ok === false ? ' ' : '',
                        // Wave 9 (zv326 #1): a return shows its result and how they paid ("Full refund to their card: $18.99")
                        (x.res
                          ? (A.retLine ? A.retLine(x) : x.res + (x.amt ? ': $' + (+x.amt).toFixed(2) : '')) + ' · '
                          : x.amt
                            ? (A.fmtSitAmt ? A.fmtSitAmt(x.sit, x.amt) : '$' + (+x.amt).toFixed(2)) + ' · '
                            : '') +
                          ((A.situationInfo && (A.situationInfo(x.sit) || {}).t) || x.sit) +
                          (x.note ? ' · ' + x.note : ''),
                        h(
                          'span',
                          { class: 'small muted' },
                          ' · ' + A.fmtTime(x.at) + '' + (x.undone ? ' · taken back' : ''),
                        ),
                        // anchor 10 (a08): a decision sent as needed today says so
                        x.sent && !x.undone ? h('span', { class: 'chip calm decsent' }, ' Sent to the owner ✓') : '',
                      ),
                    ),
                  ),
                  h('p', { class: 'small' }, h('a', { href: '#/away' }, 'See them under Need a decision? ›')),
                ]
              : '',
            o.happened.length
              ? [
                  h('h2', null, 'Things that happened (' + o.happened.length + ')'),
                  h(
                    'ul',
                    { class: 'list happened' },
                    o.happened.map(x =>
                      h(
                        'li',
                        null,
                        ((A.situationInfo && (A.situationInfo(x.sit) || {}).t) || x.sit) +
                          (x.note ? ' · ' + x.note : ''),
                        h('span', { class: 'small muted' }, ' · ' + A.fmtTime(x.at)),
                      ),
                    ),
                  ),
                  h('p', { class: 'small muted' }, 'The owner sees these too.'),
                ]
              : '',
          ),
        );
      setTimeout(() => {
        const el = document.querySelector('main .mysaved');
        if (el) {
          el.setAttribute('tabindex', '-1');
          el.scrollIntoView({ block: 'start' });
          el.focus({ preventScroll: true });
        }
      }, 80);
    }
    // Wave 3 (zv275): a note already under "Saved by you today" isn't listed again here (it read as saved twice)
    const shownMine = new Set(mineToday.length && !kiosk() && !mineGate ? mineToday : []);
    const allNew = here().filter(x => x.status === 'new'),
      reqs = allNew.filter(isReq),
      others = allNew.filter(x => !isReq(x) && !shownMine.has(x)),
      mine = others.slice(0, 8);
    if (reqs.length && !kiosk())
      v.append(
        h(
          'p',
          { class: 'card soft small savedwhere' },
          h('b', null, reqs.length + (reqs.length === 1 ? ' order or hold saved. ' : ' orders and holds saved. ')),
          'Nothing more to do here: they wait under ',
          h('a', { href: '#/pickup' }, 'Customer pickup › Saved requests'),
          '.',
        ),
      );
    if (mine.length && !kiosk())
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Notes waiting to be sorted (' + others.length + ')'),
          shownMine.size ? h('p', { class: 'small muted' }, 'Yours from today are in the list above.') : null,
          h(
            'ul',
            null,
            mine.map(x =>
              h(
                'li',
                null,
                x.text,
                x.name ? ' · ' + x.name : '',
                h('span', { class: 'small muted' }, ' · ' + A.fmtTime(x.at)),
              ),
            ),
          ),
          LEAD.includes(S().tier) ? h('a', { class: 'btn quiet sm', href: '#/wants' }, 'Sort them now') : null,
        ),
      );
    if (kiosk()) v.append(h('a', { class: 'btn ghost', href: '#/kiosk' }, '← Back to the PIN pad'));
    else
      v.append(
        h(
          'div',
          { class: 'card soft' },
          h(
            'label',
            { class: 'checkrow' },
            h('input', {
              type: 'checkbox',
              checked: firstOn(),
              onchange: e => {
                setFirst(e.target.checked);
                toast(e.target.checked ? 'The app will open here on this device' : 'The app opens on Home');
              },
            }),
            'Open the app on this screen on this device (for a phone kept at the counter).',
          ),
          h('a', { class: 'small tapa', href: '#/home' }, 'Go to Home'),
        ),
      );
    // preventScroll: a redraw (sync, a save) must not pull someone who scrolled down back to the box at the top.
    setTimeout(() => what.focus({ preventScroll: true }), 50);
  }

  // ---------- sort them later (shift lead and up) ----------
  const findStock = t => {
    const q = String(t || '')
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, '');
    if (q.length < 4) return null;
    const inv = (S().inv && S().inv[S().site]) || [];
    return (
      inv.find(x => {
        const tt = String(x.t || '')
          .toLowerCase()
          .replace(/[^a-z0-9 ]/g, '');
        return tt && (tt.includes(q) || q.includes(tt));
      }) || null
    );
  };
  const ol = t => 'https://openlibrary.org/search?q=' + encodeURIComponent(t);
  const people = () => (A.peopleData ? A.peopleData() : null);

  function makeSpecial(x, title, cost, ven) {
    const P = people();
    if (!P) {
      toast('Turn on Vendors and customers first');
      return false;
    }
    const list = (P.customers[S().site] = P.customers[S().site] || []);
    const nm = (x.name || 'Walk-in (no name)').trim();
    let c = A.custMatch(list, nm, x.contact);
    if (!c) {
      c = {
        id: uid(),
        n: nm,
        email: EMAIL.test(x.contact) ? x.contact : '',
        phone: EMAIL.test(x.contact) ? '' : x.contact || '',
        bday: '',
        likes: '',
        consent: false,
        notes: ['Added from a quick note', A.custTwinNote(list, nm)].filter(Boolean).join('. '),
        orders: [],
        since: isoDay(new Date()),
      };
      list.push(c);
    } else if (x.contact && !c.phone && !c.email) {
      if (EMAIL.test(x.contact)) c.email = x.contact;
      else c.phone = x.contact;
    }
    const q = cost > 0 && A.specialQuote ? A.specialQuote(cost, 0) : null;
    c.orders.push({
      id: uid(),
      at: isoDay(new Date()),
      item: title,
      ven: ven || '',
      cost: cost > 0 ? cost : 0,
      ship: 0,
      price: q ? q.price : 0,
      status: 'To order',
      from: 'quick note',
      // Round 13 (Dec 19, council): the deposit and the needed-by date move with it, or pickup charges in full.
      paid: Math.round((+x.paid || 0) * 100) / 100,
      needBy: x.needBy || '',
    });
    x.status = 'special';
    x.title = title;
    x.cust = c.id;
    x.doneBy = A.me();
    x.doneAt = isoDay(new Date());
    return true;
  }

  let sortedAt = 0;
  // The year run: 177 notes by December, each with its six controls, on one page 67,000 pixels tall with no search. The
  // list now shows 15 at a time, finds a word, counts what is asked for again and again, and clears old ones together.
  let wantQ = '',
    wantN = 15;
  window.addEventListener('hashchange', () => {
    if (!/^#\/wants/.test(location.hash)) {
      wantQ = '';
      wantN = 15;
    }
  });
  const wantHit = (x, q) =>
    !q ||
    [x.text, x.title, x.name, x.contact, x.by].filter(Boolean).join(' ').toLowerCase().includes(q.trim().toLowerCase());
  // the title inside a note: "Do you get The Hobbit? For Gus Meyer" and "the hobbit" are the same book
  const wantTitle = x =>
    String(x.title || x.text || '')
      .replace(/^\s*(do you (get|have|carry|sell)|have you got|looking for|asked (for|about)|wants?)\s+/i, '')
      .replace(/[?.!]\s*(for|from)\s.*$/i, '')
      .replace(/\s+for [A-Z][\w'’-]+( [A-Z][\w'’-]+)?\s*$/, '')
      .replace(/[?.!,\s]+$/, '')
      .trim();
  function wantTools(v, open, draw) {
    const day = x => isoDay(new Date(x.at)),
      ago = n => A.addDays(isoDay(new Date()), -n);
    if (open.length > 8) {
      const by = {};
      open.forEach(x => {
        const t = wantTitle(x),
          k = t.toLowerCase();
        if (k.length > 2 && k.length < 70) (by[k] = by[k] || { t, n: 0 }).n++;
      });
      const top = Object.values(by)
          .filter(g => g.n > 1)
          .sort((a, b) => b.n - a.n)
          .slice(0, 8),
        find = h('input', {
          type: 'search',
          value: wantQ,
          placeholder: 'A title, a name…',
          'aria-label': 'Find a note',
        }),
        days = h(
          'select',
          { 'aria-label': 'How old' },
          [30, 60, 90].map(n => h('option', { value: n, selected: n === 60 || null }, n + ' days')),
        ),
        // money taken or a hold is never cleared in a batch
        old = () =>
          open.filter(x => wantHit(x, wantQ) && day(x) < ago(+days.value) && !(+x.paid > 0) && !x.hold && !x.owe),
        clear = h('button', { class: 'btn ghost sm wantclear', type: 'button' }),
        say = () => {
          const n = old().length;
          clear.textContent = n ? 'Mark ' + n + (wantQ.trim() ? ' of these' : '') + ' done' : 'None that old';
          clear.disabled = !n;
        };
      find.addEventListener('input', () => {
        wantQ = find.value;
        wantN = 15;
        say();
        draw();
      });
      days.addEventListener('change', say);
      clear.addEventListener('click', () => {
        const l = old(),
          at = isoDay(new Date());
        if (!l.length) return;
        l.forEach(x => Object.assign(x, { status: 'done', doneBy: A.me(), doneAt: at }));
        A.save();
        A.route();
        A.undoToast(
          l.length + (l.length === 1 ? ' old note' : ' old notes') + ' marked done. They stay under Sorted.',
          () => {
            l.forEach(x => {
              x.status = 'new';
              delete x.doneBy;
              delete x.doneAt;
            });
            A.save();
            A.route();
          },
        );
      });
      say();
      const month = open.filter(x => day(x) >= ago(30)).length;
      v.append(
        h(
          'div',
          { class: 'card wanttools' },
          h('h2', null, open.length + ' notes to sort'),
          h('p', { class: 'small' }, month + ' from the last 30 days, ' + (open.length - month) + ' older.'),
          h('label', { class: 'f' }, 'Find', find),
          top.length
            ? h(
                'div',
                { class: 'small wanttop' },
                h('b', null, 'Asked for more than once: '),
                h(
                  'div',
                  { class: 'row' },
                  top.map(g =>
                    h(
                      'button',
                      {
                        class: 'btn quiet sm',
                        type: 'button',
                        onclick: () => {
                          find.value = wantQ = g.t;
                          wantN = 15;
                          say();
                          draw();
                        },
                      },
                      g.t + ' (' + g.n + ')',
                    ),
                  ),
                ),
              )
            : null,
          h(
            'div',
            { class: 'row small' },
            h('span', null, 'Too old to call about? Older than '),
            days,
            clear,
            h('span', { class: 'muted' }, 'Notes with a deposit or a hold stay.'),
          ),
        ),
      );
    }
    draw();
  }
  function wants(v) {
    v.append(
      head(
        'Customers · ' + A.site().name,
        'Customer wants',
        'Quick notes from the counter. Match each one to ' +
          (A.words().isBook ? 'a title' : 'an item') +
          ', then make it a ' +
          A.words().so +
          ' or put it on the reorder list.',
      ),
    );
    v.append(h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/jot' }, '+ New quick note')));
    const open = here().filter(x => x.status === 'new');
    if (!open.length) v.append(h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Nothing to sort. Nice.')));
    // Council r38: money or a hold with nobody to call. Counted at the top so they get fixed, not just shown.
    const lost = open.filter(x => (+x.paid > 0 || x.hold) && !(x.name && (x.contact || x.noContact))).length;
    if (lost)
      v.append(
        h(
          'div',
          { class: 'msg', role: 'note' },
          h('b', null, lost + (lost > 1 ? ' have' : ' has') + ' money or a hold but no name or phone. '),
          'Add who it is for on each one below (or on Customer pickup), so the deposit can be given back.',
        ),
      );
    const vens = ((people() && people().vendors[S().site]) || [])
      .filter(y => y.status !== 'Not using')
      .map(y => y.name);
    const list = h('div', { class: 'wantlist' });
    const wantCard = x => {
      const title = h('input', {
        type: 'text',
        maxlength: '160',
        value: x.title || x.text,
        'aria-label': A.words().isBook ? 'Title or ISBN' : 'Item name or barcode',
      });
      const cost = h('input', {
        type: 'number',
        step: '0.01',
        min: '0',
        placeholder: 'Your cost (optional)',
        'aria-label': 'Your cost in dollars (optional)',
      });
      const ven = h(
        'select',
        { 'aria-label': 'Vendor' },
        h('option', { value: '' }, 'Vendor (pick later)'),
        vens.map(n => h('option', null, n)),
      );
      const price = h('p', { class: 'small muted', 'aria-live': 'polite' });
      const stockMsg = h('p', { class: 'small' });
      const look = () => {
        const s = findStock(title.value);
        stockMsg.textContent = s
          ? 'In stock here: ' + s.t + ' · ' + (s.have || 0) + ' on hand. Pull it and set it aside.'
          : '';
      };
      cost.addEventListener('input', () => {
        const c = +cost.value;
        if (!(c > 0) || !A.specialQuote) {
          price.textContent = '';
          return;
        }
        const q = A.specialQuote(c, 0);
        price.textContent =
          'Charge ' +
          money(q.price) +
          ' · margin ' +
          Math.round(q.m * 100) +
          '% · you make ' +
          money(q.profit) +
          '. Your target is 40 to 50% on single ' +
          A.words().things +
          '.';
      });
      title.addEventListener('input', look);
      look();
      // Sorting one want moves the next card up under the finger: a double tap must not sort that one too (playtest Dec 9).
      // Each sort also offers Undo for a few seconds.
      const act = (t, fn, cls) =>
        h(
          'button',
          {
            class: 'btn sm ' + (cls || ''),
            type: 'button',
            onclick: () => {
              if (Date.now() - sortedAt < 1500) return;
              const was = JSON.stringify(x);
              fn();
              if (x.status === 'new') return;
              sortedAt = Date.now();
              if (A.undoToast && (x.status === 'done' || x.status === 'skip'))
                A.undoToast(
                  'Sorted: ' + (x.title || x.text).slice(0, 40) + '.',
                  () => {
                    Object.keys(x).forEach(k => delete x[k]);
                    Object.assign(x, JSON.parse(was));
                    A.save();
                    A.route();
                  },
                  8000,
                );
            },
          },
          t,
        );
      list.append(
        h(
          'div',
          { class: 'card' },
          h(
            'div',
            null,
            h('b', { style: 'font-size:1.1rem' }, x.text),
            x.name ? h('span', null, ' · for ', h('b', null, x.name)) : null,
          ),
          x.hold
            ? h(
                'div',
                { class: 'msg' },
                'Hold: it is on our shelf, behind the counter' +
                  (x.holdUntil ? ' until ' + A.fmtDate(x.holdUntil) : '') +
                  (x.paid
                    ? ', $' +
                      (+x.paid).toFixed(2) +
                      ' deposit taken' +
                      (x.envelope ? ' (in an envelope, after count-out)' : '')
                    : '') +
                  '. Not an order.',
              )
            : null,
          h(
            'p',
            { class: 'small muted' },
            [x.contact, x.by ? 'noted by ' + x.by : '', x.via === 'link' ? 'via quick-note link' : '', A.fmtTime(x.at)]
              .filter(Boolean)
              .join(' · '),
          ),
          !(x.name && x.contact) && (+x.paid > 0 || x.hold)
            ? h(
                'div',
                { class: 'grid g2' },
                h(
                  'label',
                  { class: 'f' },
                  'Name',
                  h('input', {
                    type: 'text',
                    value: x.name || '',
                    'aria-label': 'Customer name',
                    onchange: e => {
                      x.name = e.target.value.trim();
                      A.save();
                    },
                  }),
                ),
                h(
                  'label',
                  { class: 'f' },
                  'Phone or email',
                  h('input', {
                    type: 'tel',
                    value: x.contact || '',
                    'aria-label': 'Phone or email',
                    onchange: e => {
                      x.contact = e.target.value.trim();
                      A.save();
                    },
                  }),
                ),
              )
            : null,
          x.paid || x.hold
            ? h(
                'p',
                { class: 'small' },
                [
                  x.paid
                    ? '$' +
                      (+x.paid).toFixed(2) +
                      ' deposit taken' +
                      (x.envelope ? ' (cash in an envelope: taken after count-out)' : '')
                    : '',
                  x.needBy ? 'needed by ' + A.fmtDate(x.needBy) : '',
                ]
                  .filter(Boolean)
                  .join(' · '),
              )
            : null,
          h(
            'label',
            { class: 'f' },
            A.words().isBook ? 'Title or ISBN (fix it up)' : 'Item name or barcode (fix it up)',
            title,
          ),
          stockMsg,
          h(
            'div',
            { class: 'row small' },
            h(
              'a',
              {
                href: ol(title.value),
                target: '_blank',
                rel: 'noopener noreferrer',
                onclick: e => {
                  e.currentTarget.href = ol(title.value);
                },
              },
              'Look it up on Open Library ↗',
            ),
          ),
          h(
            'details',
            null,
            h('summary', null, (A.words().isBook ? 'Special' : 'Customer') + ' order details (cost and vendor)'),
            h('div', { class: 'grid g2' }, cost, ven),
            price,
          ),
          h(
            'div',
            { class: 'row' },
            act('Make it a ' + A.words().so, () => {
              const t = title.value.trim();
              if (!t) return toast('Add the ' + (A.words().isBook ? 'title' : A.words().name) + ' first');
              if (makeSpecial(x, t, +cost.value, ven.value)) {
                A.save();
                toast(
                  (A.words().isBook ? 'Special order' : 'Customer order') + ' saved' + (x.name ? ' for ' + x.name : ''),
                );
                A.route();
              }
            }),
            act(
              'Add to reorder list',
              () => {
                const t = title.value.trim();
                if (!t) return toast('Add the ' + (A.words().isBook ? 'title' : A.words().name) + ' first');
                const s = S();
                if (!Array.isArray(s.requests)) s.requests = [];
                s.requests.unshift({
                  id: uid(),
                  site: s.site,
                  at: new Date().toISOString(),
                  by: A.me(),
                  code: /^[\dXx -]{10,17}$/.test(t) ? t.replace(/[\s-]/g, '') : '',
                  t,
                  kind: 'out',
                  asked: true,
                  status: 'open',
                  from: 'quick note',
                });
                x.status = 'reorder';
                x.title = t;
                x.doneBy = A.me();
                x.doneAt = isoDay(new Date());
                A.save();
                toast('On the reorder list');
                A.route();
              },
              'quiet',
            ),
            act(
              'Done',
              () => {
                x.status = 'done';
                x.doneBy = A.me();
                x.doneAt = isoDay(new Date());
                A.save();
                A.route();
              },
              'ghost',
            ),
            act(
              "Can't get it",
              () => {
                A.closeWant(x, 'skip', 'we could not get it');
                if (x.owe)
                  toast('Give back ' + A.money(x.owe.amt) + '. It stays on Where is it until you tap Refund given.');
                x.doneBy = A.me();
                x.doneAt = isoDay(new Date());
                A.save();
                A.route();
              },
              'ghost',
            ),
          ),
        ),
      );
    };
    wantTools(v, open, () => {
      const l = open.filter(x => wantHit(x, wantQ));
      list.replaceChildren();
      l.slice(0, wantN).forEach(wantCard);
      if (l.length > wantN)
        list.append(
          h(
            'button',
            {
              class: 'btn ghost wantmore',
              type: 'button',
              onclick: () => {
                wantN += 15;
                A.route();
              },
            },
            'Show 15 more (' + (l.length - wantN) + ' left)',
          ),
        );
      if (open.length && !l.length) list.append(h('p', { class: 'muted' }, 'No note here matches "' + wantQ + '".'));
    });
    v.append(list);
    const past = here()
      .filter(x => x.status !== 'new')
      .slice(0, 30);
    const LBL = {
      special: 'Special order',
      reorder: 'Reorder list',
      done: 'Done',
      skip: "Can't get it",
      request: "Waiting for the owner's OK",
      buying: 'Being ordered',
      declined: 'Customer said no',
      removed: 'Removed by staff (a mistake or saved twice)',
    };
    if (past.length)
      v.append(
        h(
          'details',
          { class: 'card' },
          h('summary', null, 'Sorted' + (past.length < 30 ? ' (' + past.length + ')' : ' (the last 30)')),
          h(
            'div',
            { class: 'list' },
            past.map(x =>
              h(
                'div',
                { class: 'item' },
                h('b', null, x.title || x.text),
                x.name ? ' · ' + x.name : '',
                h(
                  'span',
                  { class: 'small muted' },
                  ' · ' +
                    (LBL[x.status] || x.status) +
                    (x.doneBy ? ' · ' + x.doneBy : '') +
                    (x.doneAt ? ' · ' + A.fmtDate(x.doneAt) : ''),
                ),
                h(
                  'button',
                  {
                    class: 'linkbtn small',
                    type: 'button',
                    onclick: () => {
                      x.status = 'new';
                      A.save();
                      A.route();
                    },
                  },
                  ' put back',
                ),
              ),
            ),
          ),
        ),
      );
    if (MGR.includes(S().tier))
      v.append(
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn quiet sm',
              type: 'button',
              onclick: () =>
                download(
                  'customer-wants-' + isoDay(new Date()) + '.csv',
                  'text/csv',
                  toCsv([
                    ['When', 'What they asked for', 'Matched title', 'Name', 'Contact', 'Status', 'Noted by'],
                    ...here().map(x => [
                      x.at,
                      x.text,
                      x.title || '',
                      x.name || '',
                      x.contact || '',
                      LBL[x.status] || 'New',
                      x.by || '',
                    ]),
                  ]),
                ),
            },
            'Download (.csv)',
          ),
        ),
      );
    links(v);
  }

  // ---------- private no-sign-in links (manager and owner, live app only) ----------
  function links(v) {
    if (!MGR.includes(S().tier)) return;
    const card = h(
      'details',
      { class: 'card' },
      h('summary', null, 'Quick-note link for your phone (no sign-in)'),
      h(
        'p',
        { class: 'small' },
        "A private link that opens one box and can only add a note. It can't see any store data, not even the notes it sent. Save it to your phone's home screen. If a phone is lost, stop its link here.",
      ),
    );
    v.append(card);
    if (A.demo || !A.sb) {
      card.append(h('p', { class: 'small muted' }, 'Links work in the live app, after supabase/jot.sql has been run.'));
      return;
    }
    const box = h('div', { class: 'list' }),
      made = h('div');
    const base = A.storeLink('jot.html') + '#k=';
    const load = async () => {
      const r = await A.sb.rpc('jot_links_list', { p_site: S().site });
      if (r.error) {
        box.replaceChildren(
          h(
            'p',
            { class: 'small muted' },
            'Run supabase/jot.sql in Supabase first, then reload.',
            A.sqlLinks('jot.sql'),
          ),
        );
        return;
      }
      box.replaceChildren(
        ...(r.data.length
          ? r.data.map(l =>
              h(
                'div',
                { class: 'item' },
                h('b', null, l.label),
                h(
                  'span',
                  { class: 'small muted' },
                  ' · made ' +
                    A.fmtDate(l.made_at) +
                    ' · used ' +
                    l.uses +
                    ' times' +
                    (l.last_used ? ', last ' + A.fmtTime(l.last_used) : ''),
                ),
                l.stopped
                  ? h('span', { class: 'chip grey' }, 'Stopped')
                  : h(
                      'button',
                      {
                        class: 'btn ghost sm',
                        type: 'button',
                        onclick: async () => {
                          if (!confirm('Stop this link? Anyone using it will no longer be able to add notes.')) return;
                          await A.sb.rpc('jot_link_stop', { p_id: l.id });
                          toast('Stopped');
                          load();
                        },
                      },
                      'Stop this link',
                    ),
              ),
            )
          : [h('p', { class: 'small muted' }, 'No links yet.')]),
      );
    };
    const label = h('input', {
      type: 'text',
      maxlength: '60',
      placeholder: "Whose phone, e.g. Alex's phone",
      'aria-label': 'Link name',
    });
    card.append(
      h(
        'div',
        { class: 'row' },
        label,
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: async () => {
              const r = await A.sb.rpc('jot_link_new', {
                p_site: S().site,
                p_label: label.value.trim() || 'Quick note link',
              });
              if (r.error) return toast('Could not make a link: ' + r.error.message);
              const url = base + r.data;
              label.value = '';
              made.replaceChildren(
                h(
                  'div',
                  { class: 'msg' },
                  h('b', null, 'Open this on the phone, then Share › Add to Home Screen. It is shown only once.'),
                  h('p', { class: 'small', style: 'word-break:break-all' }, url),
                  h(
                    'button',
                    { class: 'btn quiet sm', type: 'button', onclick: e => A.copy(url, e.currentTarget) },
                    'Copy link',
                  ),
                ),
              );
              load();
            },
          },
          'Make a link',
        ),
      ),
      made,
      box,
    );
    card.addEventListener(
      'toggle',
      () => {
        if (card.open) load();
      },
      { once: true },
    );
  }

  // Home: a card for leads and up while notes wait; Front desk gets the big button (shell.js SIMPLE list).
  A.homeHooks.push(v => {
    if (!LEAD.includes(S().tier)) return;
    const open = here().filter(x => x.status === 'new');
    if (!open.length) return;
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Customer wants (' + open.length + ')'),
        h(
          'ul',
          null,
          open.slice(0, 5).map(x => h('li', null, x.text + (x.name ? ' · ' + x.name : ''))),
        ),
        h('a', { class: 'btn sm', href: '#/wants' }, 'Sort them'),
      ),
    );
  });

  A.register({
    id: 'frontdesk',
    name: 'Front desk',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: {
      jot: { t: 'Customer wants a book', ic: '✍️', render: jot },
      wants: { t: 'Customer wants', ic: '📚', render: wants, min: 'lead' },
    },
  });

  // Opens first: on this device, unless switched off (work mode) or the device is the store tablet.
  let kioskDev = false;
  try {
    kioskDev = !!localStorage.getItem('shop-steady-kiosk');
  } catch (e) {}
  if (firstOn() && !kioskDev && (!location.hash || location.hash === '#/' || location.hash === '#/home'))
    location.replace('#/jot');
  A.jotSplit = split; // for tests
  // fixp4 (p10): requests and special orders saved today that still need a call (Pass on today's numbers)
  // fixp5 (p14): a hold sits behind the counter until picked up: no call to make, so it is not counted
  // fixp11 (p25 #9): an order saved for the owner's order list said "Not needed. The owner will see it": not counted
  A.jotCallsToday = () =>
    here().filter(
      x =>
        (x.status === 'new' || x.status === 'special') &&
        x.via !== 'order request' &&
        !x.hold &&
        x.contact &&
        new Date(x.at).toDateString() === new Date().toDateString(),
    ).length;
  A.jotAdd = add; // other screens save a request here when they can't finish (wantbook.js: lookup down)
})();
