// Who is who when two people share a name (stress test, Dec 24): two Kaylas on the team were each paid for both
// Kaylas' hours, and a new hire was given another Kayla's finished lessons.
//
//   A.samePerson(a, b)     do two saved names mean the same teammate? "Kayla Berg" (a login) and "Kayla" (the team
//                          list) do, but only while the store has one Kayla.
//   A.custMatch(list, ..)  the customer an order belongs to: the name and the phone or email, never the name alone
//                          when the phone or email says otherwise.
//   A.sameNameCard(redraw) what the owner sees: give each person their own name, then say whose the leftovers are.
//
// Nothing here guesses. A clock-in kept with a person's id is theirs. One kept with only a shared name counts for
// nobody until a manager or the owner says whose it is, and a pay run waits for that.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, toast } = A;
  const S = () => A.state();
  const clean = n =>
    String(n || '')
      .replace(/ \(sample\)$/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  const parts = n => clean(n).split(/[ @.]/);
  const team = () => ((S().shifts || {}).team || {})[S().site] || [];
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager && (A.demo || !A.myRole || A.RANK[A.myRole] >= A.RANK.manager);

  // The signed-in person's login name stands for their name on the team list, which is linked by id.
  function teamName(n) {
    if (A.myRole && A.myPay && clean(n) === clean(A.me())) {
      const me = team().find(p => p.id === A.myPay.id);
      if (me) return me.n;
    }
    return n;
  }
  A.samePerson = (a, b) => {
    a = teamName(a);
    b = teamName(b);
    if (!clean(a) || !clean(b)) return false;
    if (clean(a) === clean(b)) return true;
    const [fa, la] = parts(a),
      [fb, lb] = parts(b);
    if (!fa || fa !== fb) return false;
    if (la && lb && !la.startsWith(lb) && !lb.startsWith(la)) return false;
    return team().filter(p => parts(p.n)[0] === fa).length <= 1; // people who left count too
  };

  // ---------- customers ----------
  const phone = x => String(x || '').replace(/\D/g, '').slice(-10);
  const isMail = x => /@/.test(x || '');
  A.custMatch = (list, name, contact) => {
    const same = list.filter(c => clean(c.n) === clean(name));
    if (!contact) return same.length === 1 ? same[0] : null;
    const hit = same.find(c => (isMail(contact) ? clean(c.email) === clean(contact) : phone(c.phone) && phone(c.phone) === phone(contact)));
    if (hit) return hit;
    const bare = same.filter(c => !c.phone && !c.email);
    return same.length === 1 && bare.length === 1 ? bare[0] : null;
  };
  // A second customer with a name already on the list says so on their card, so the owner can check.
  A.custTwinNote = (list, name) =>
    list.some(c => clean(c.n) === clean(name)) ? 'Another customer has this name too. Check the phone or email before you hand anything over.' : '';

  // ---------- the owner's card ----------
  A.sameNameCard = redraw => {
    const T = window.SSShifts;
    if (!T || !T.sharedNames || !isMgr()) return null;
    const groups = T.sharedNames(),
      left = T.unclear();
    if (!groups.length && !left.length) return null;
    const box = h('div', { class: 'card warn samename' }, h('h2', null, 'Whose hours are these?'));
    groups.forEach(g => box.append(nameForm(g, redraw)));
    if (left.length)
      box.append(
        h('p', null, 'These were saved under a name two people share. They count for nobody until you say whose they are. Not sure? Ask them first.'),
        h('div', { class: 'list' }, left.slice(0, 40).map(x => leftover(x, redraw))),
      );
    if (left.length > 40) box.append(h('p', { class: 'small muted' }, 'And ' + (left.length - 40) + ' more after these.'));
    return box;
  };
  function nameForm(g, redraw) {
    const T = window.SSShifts,
      ins = g.people.map(p =>
        h('input', { type: 'text', maxlength: '40', required: true, value: '', placeholder: g.n + ' B', 'aria-label': 'New name for ' + T.tellApart(p) }),
      ),
      f = h(
        'form',
        { class: 'grid' },
        h('p', null, g.people.length + ' people are called ' + g.n + '. Give each one their own name, like a last initial, so their shifts, hours and pay stay apart.'),
        g.people.map((p, i) => h('label', { class: 'f' }, T.tellApart(p), ins[i])),
        h('p', { class: 'small muted' }, "Clock-ins made with their own PIN or phone move with them. Lessons and drawer training saved under " + g.n + ' stay under that name, because the app can’t tell whose they were.'),
        h('button', { class: 'btn', type: 'submit' }, 'Save the names'),
      );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const err = T.splitName(g.n, g.people.map((p, i) => [p.id, ins[i].value]));
      if (err) return toast(err);
      toast('Saved. Each person has their own name now.');
      redraw();
    });
    return f;
  }
  function leftover(x, redraw) {
    const T = window.SSShifts;
    return h(
      'div',
      { class: 'item' },
      h('b', null, x.say),
      h(
        'div',
        { class: 'row' },
        x.people.map(p =>
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () => {
                const undo = T.giveTo(x, p.id);
                redraw();
                A.undoToast('Given to ' + p.n + '.', () => {
                  undo();
                  redraw();
                });
              },
            },
            x.named ? p.n : T.tellApart(p),
          ),
        ),
      ),
    );
  }
})();
