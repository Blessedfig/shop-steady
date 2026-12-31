// Hire someone you can trust (manager and owner, People › Hiring). Content: hiretrust-data.js.
//   - A formality dial (Light / Standard / Full): small owners run on relationships, so the forms stay as light as
//     the hire allows. Legal must-dos still show whenever they apply.
//   - "Will they work inside clients' homes?" turns on the trial, in-home rules, found-it log and client note.
//   - Ten steps, each taught by one of the cast, with why it helps you, tick-offs, folded detail and sources.
//     New: the next step opens with the full explanation. Expert: a checklist, with "Explain this" folded.
//   - Candidates: how they were found, interview scores (same questions for everyone), references, the background
//     check in legal order with dates, the Wisconsin weighing written down, the trial, and the decision.
//   - Everything lives in the private 'hr' area (managers and owner only; this device only until hr.sql has run).
//     No Social Security numbers, birth dates or the report itself: those stay in the locked file.
// A.hireTrustNext() -> {t, href} for the next unfinished step, or null (for the ramp's "Do this next").
(function () {
  const A = window.SSApp,
    D = window.SSHireData;
  if (!A || !D) return;
  const { h, head, toast, uid, isoDay } = A;
  const S = () => A.state();
  const MGR = ['manager', 'owner'];
  const isMgr = () => MGR.includes(S().tier) && (A.demo || MGR.includes(A.myRole));
  const today = () => isoDay(new Date());
  const T = () => {
    const s = S();
    s.hr = s.hr && typeof s.hr === 'object' ? s.hr : {};
    const t = (s.hr.trust = s.hr.trust || {});
    t.level = t.level || 'light';
    t.ticks = t.ticks || {};
    t.cands = t.cands || [];
    t.found = t.found || [];
    t.job = t.job || {};
    return t;
  };
  const RANKL = { light: 1, standard: 2, full: 3 };
  // Wave 2 (zv264): in-home steps and house-cleaning costs only for service store types; shops get shop words.
  const svc = () => ((A.btype && A.btype()) || {}).base === 'services';
  const inHome = () => svc() && !!T().home;
  // fixw40 (r01): the workers' comp note names Wisconsin only for a Wisconsin store
  const wcSay = t =>
    /Wisconsin/.test(t) && A.taxState && !A.taxState().wi
      ? 'Your state sets when it is required; many states need it from the first employee. Price depends on payroll and job type.'
      : t;
  const qsFor = () =>
    D.QUESTIONS.filter(q => q[0] !== 'home' || inHome()).map(q =>
      svc() || !/clean a kitchen/.test(q[1])
        ? q
        : ['work', "Walk me through how you'd open the store from start to finish.", q[2]],
    );
  const expert = () => !!(A.helpLevel && A.helpLevel() === 'expert');
  const shown = () => {
    const t = T();
    return D.STEPS.filter(s => RANKL[s.lv] <= RANKL[t.level] && (!s.home || inHome())).map(s =>
      svc() ? s : Object.assign({}, s, D.RETAIL[s.id] || {}),
    );
  };
  const stepDone = s => s.steps.every((_, i) => T().ticks[s.id + ':' + i]);
  const esc = s =>
    String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const store = () => (A.site() && A.site().name) || 'our business';

  // ---------- the cast ----------
  const BM = (window.SSBasicsData && window.SSBasicsData.mentors) || {};
  function face(id) {
    const m = D.CAST[id],
      b = h('span', { class: 'bas-face', 'aria-hidden': 'true' }, m.ic),
      art = BM[id] && BM[id].art;
    if (art) {
      const img = new Image();
      img.onload = () => {
        b.textContent = '';
        b.style.cssText =
          'background-image:url("' +
          art +
          '");background-size:480% auto;background-position:' +
          (BM[id].face ? Math.round(BM[id].face[0] / 7.2) + '% 20%' : '50% 20%');
      };
      img.src = art;
    }
    return b;
  }
  const says = s =>
    h(
      'div',
      { class: 'bas-say' },
      face(s.who),
      h(
        'div',
        null,
        h('b', { class: 'small' }, D.CAST[s.who].name + ' · ' + D.CAST[s.who].role),
        h('p', null, '“' + s.say + '”'),
      ),
    );
  const sources = ids =>
    ids && ids.length
      ? h(
          'p',
          { class: 'small muted' },
          'Sources (checked ' + A.fmtDate(D.CHECKED) + '): ',
          ids.map((k, i) => [
            i ? ' · ' : '',
            h('a', { href: D.SRC[k].u, target: '_blank', rel: 'noopener' }, D.SRC[k].t),
          ]),
        )
      : null;

  function printPage(title, body) {
    const w = window.open('', '_blank');
    if (!w) return toast('Allow pop-ups to print');
    w.document.write(
      '<!doctype html><meta charset="utf-8"><title>' +
        esc(title) +
        '</title><style>body{font:14px/1.55 system-ui;max-width:700px;margin:2rem auto;padding:0 1rem}h1{font-size:20px}h2{font-size:16px;margin-top:1.4rem}.line{border-bottom:1px solid #999;height:1.8rem}.box{border:1px solid #bbb;height:5rem;margin:.3rem 0 1rem}.sig{margin-top:2.5rem;display:flex;gap:2rem}.sig div{flex:1;border-top:1px solid #000;padding-top:.3rem}small{color:#555}</style>' +
        body,
    );
    w.document.close();
    w.focus();
    w.print();
  }

  // ---------- the tools inside each step ----------
  // A shop's insurance: the policies to ask about, no house-cleaning prices (zv264).
  function insureShop() {
    return h(
      'div',
      null,
      h(
        'div',
        { style: 'overflow-x:auto' },
        h(
          'table',
          { class: 'tbl small' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              ['Policy', 'Covers', "Doesn't cover, or the catch"].map(c => h('th', null, c)),
            ),
          ),
          h(
            'tbody',
            null,
            D.INSURANCE_RETAIL.map(r =>
              h('tr', null, h('td', null, h('b', null, r[0])), h('td', null, r[1]), h('td', null, wcSay(r[2]))),
            ),
          ),
        ),
      ),
      h(
        'p',
        null,
        h('b', null, 'Before the first shift: '),
        "workers' comp, and general liability if you don't have it yet. Price depends on your building, sales and payroll, so get two or three quotes, through an independent agent if you can.",
      ),
      h('h3', null, 'Ask your agent, in writing'),
      h(
        'ol',
        { class: 'small' },
        D.AGENT_QS_RETAIL.map(q => h('li', null, q)),
      ),
      h(
        'button',
        {
          class: 'btn quiet sm',
          type: 'button',
          onclick: e => A.copy(D.AGENT_QS_RETAIL.map((q, i) => i + 1 + '. ' + q).join('\n'), e.target),
        },
        'Copy the questions for an email',
      ),
    );
  }
  const TOOLS = {
    job() {
      const j = T().job;
      const f = h(
        'form',
        { class: 'grid' },
        h(
          'label',
          { class: 'f' },
          'The job in three lines',
          h('textarea', { name: 'what', rows: '3', maxlength: '600' }, j.what || ''),
        ),
        h(
          'label',
          { class: 'f' },
          'Three must-haves',
          // fixp1 (p04): a box that shows all three, not one cut-off line
          h('textarea', { name: 'musts', rows: '3', maxlength: '200' }, j.musts || ''),
        ),
        h(
          'label',
          { class: 'f' },
          'Pay from ($/hour)',
          h('input', { name: 'lo', type: 'number', step: '0.25', min: '0', value: j.lo || '' }),
        ),
        h(
          'label',
          { class: 'f' },
          'Pay up to ($/hour)',
          h('input', { name: 'hi', type: 'number', step: '0.25', min: '0', value: j.hi || '' }),
        ),
        h('button', { class: 'btn sm', type: 'submit' }, 'Save'),
      );
      f.addEventListener('submit', e => {
        e.preventDefault();
        const d = new FormData(f);
        T().job = {
          what: String(d.get('what') || '').trim(),
          musts: String(d.get('musts') || '').trim(),
          lo: +d.get('lo') || '',
          hi: +d.get('hi') || '',
        };
        A.save();
        toast('Saved');
      });
      const box = h('div');
      const btn = h(
        'button',
        {
          class: 'btn quiet sm',
          type: 'button',
          onclick: () => {
            btn.remove();
            // fixp1 (p04): the slider starts at the job's pay (the low end of the range typed above)
            const lo = +f.elements.lo.value || +T().job.lo || 0,
              hi = +f.elements.hi.value || +T().job.hi || 0,
              rate = lo || hi;
            if (A.ripplePanel) A.ripplePanel(box, 'hire', rate > 0 ? { rate } : null, null, 'True cost of this hire');
            else box.append(h('a', { href: '#/ripple/hire' }, 'Open Ripple effects'));
          },
        },
        '📊 See the true cost per hour',
      );
      return h('div', null, f, btn, box);
    },
    find() {
      const t1 =
          "We're hiring at " +
          store() +
          '! Looking for someone dependable and honest for part-time work. If you know someone ' +
          (svc() ? "you'd trust in your own home" : "you'd trust with the register and the keys") +
          ', please send them our way.',
        t2 =
          "Hi! I'm looking to hire someone I can really trust and thought of asking you first. Do you know anyone reliable who might want part-time work? It means a lot coming from you.";
      const one = (lab, t) =>
        h(
          'div',
          { class: 'card soft' },
          h('b', { class: 'small' }, lab),
          h('p', null, t),
          h('button', { class: 'btn quiet sm', type: 'button', onclick: e => A.copy(t, e.target) }, 'Copy'),
        );
      return h('div', null, one('Post for a local group', t1), one('Text to someone you trust', t2));
    },
    interview() {
      const qs = qsFor();
      return h(
        'div',
        null,
        h(
          'ol',
          { class: 'small' },
          qs.map(q => h('li', null, q[1], q[2] ? h('span', { class: 'muted' }, ' (' + q[2] + ')') : null)),
        ),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn quiet sm',
              type: 'button',
              onclick: () =>
                printPage(
                  'Interview sheet',
                  '<h1>' +
                    esc(store()) +
                    ' · Interview</h1><p>Candidate: ______________________ Date: __________</p><p><small>Same questions, same order, for everyone. Score 1 (weak) to 5 (strong) right after, before talking it over. Never ask about arrests, age, religion, health, pregnancy or family plans.</small></p>' +
                    qs
                      .map(
                        (q, i) =>
                          '<h2>' +
                          (i + 1) +
                          '. ' +
                          esc(q[1]) +
                          '</h2><div class="box"></div><p>Score: 1 &nbsp; 2 &nbsp; 3 &nbsp; 4 &nbsp; 5</p>',
                      )
                      .join(''),
                ),
            },
            '🖨️ Print the interview sheet',
          ),
          h(
            'button',
            {
              class: 'btn quiet sm',
              type: 'button',
              onclick: () => {
                const el = document.getElementById('hire-cands');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              },
            },
            'Score a candidate',
          ),
        ),
      );
    },
    refs() {
      return h(
        'div',
        null,
        h(
          'ol',
          { class: 'small' },
          D.REFS.map(q => h('li', null, q)),
        ),
        h('p', { class: 'small muted' }, "Write the answers on the candidate's page, in their words."),
      );
    },
    check() {
      return h(
        'div',
        null,
        h(
          'div',
          { class: 'row' },
          h(
            'a',
            { class: 'btn quiet sm', href: D.SRC.worcs.u, target: '_blank', rel: 'noopener' },
            'Wisconsin record check (WORCS)',
          ),
          h(
            'button',
            { class: 'btn quiet sm', type: 'button', onclick: printNotice },
            '🖨️ Stand-alone notice and permission',
          ),
          h(
            'button',
            { class: 'btn quiet sm', type: 'button', onclick: () => printLetter('pre') },
            '🖨️ "Before we decide" letter',
          ),
          h(
            'button',
            { class: 'btn quiet sm', type: 'button', onclick: () => printLetter('final') },
            '🖨️ Final notice',
          ),
        ),
        h(
          'p',
          { class: 'small muted' },
          "The printed notice must stay on its own page with nothing else added: federal law says so. It is a template for learning, so check it against your screening company's form or with a lawyer first. Using a screening company? Many give you their own notice and letters; use theirs if they do. The state check through WORCS is not run by a screening company, but the Wisconsin rules below still apply.",
        ),
        h('h3', null, 'The Wisconsin test, if something comes up'),
        h(
          'ol',
          { class: 'small' },
          (svc() ? D.WEIGH : D.WEIGH_RETAIL).map(w => h('li', null, w[1])),
        ),
        h(
          'p',
          { class: 'small muted' },
          "Write your answers on the candidate's page. If it ever comes up, the written reason made at the time is your best protection.",
        ),
      );
    },
    insure() {
      if (!svc()) return insureShop();
      const total = D.INSURANCE.slice(0, inHome() ? 3 : 1).reduce((a, r) => a + r[1], 0) + (inHome() ? 0 : 1204);
      return h(
        'div',
        null,
        h(
          'div',
          { style: 'overflow-x:auto' },
          h(
            'table',
            { class: 'tbl small' },
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                ['Policy', 'Typical per year', 'Covers', "Doesn't cover, or the catch"].map(c => h('th', null, c)),
              ),
            ),
            h(
              'tbody',
              null,
              D.INSURANCE.map(r =>
                h(
                  'tr',
                  null,
                  h('td', null, h('b', null, r[0])),
                  h('td', null, '$' + r[1].toLocaleString()),
                  h('td', null, r[2]),
                  h('td', null, wcSay(r[3])),
                ),
              ),
            ),
          ),
        ),
        h(
          'p',
          null,
          h('b', null, 'Your likely starting cost: about $' + total.toLocaleString() + ' a year'),
          ' (' +
            (inHome()
              ? "general liability, janitorial bond and workers' comp"
              : "general liability and workers' comp") +
            '), or about $' +
            Math.round(total / 12) +
            ' a month. Vehicle and umbrella are on top if you need them.',
        ),
        h(
          'p',
          { class: 'small muted' },
          'Medians for small house-cleaning businesses (mostly under 5 people). Your quote will differ: get two or three, through an independent agent if you can.',
        ),
        h('h3', null, 'Ask your agent, in writing'),
        h(
          'ol',
          { class: 'small' },
          D.AGENT_QS.map(q => h('li', null, q)),
        ),
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: e => A.copy(D.AGENT_QS.map((q, i) => i + 1 + '. ' + q).join('\n'), e.target),
          },
          'Copy the questions for an email',
        ),
      );
    },
    trial() {
      return h(
        'p',
        { class: 'small muted' },
        "Log each trial shift on the candidate's page: where, how it went, and whether they're ready for the next rung.",
      );
    },
    rules() {
      return h(
        'div',
        null,
        h(
          'ol',
          { class: 'small' },
          D.VALUABLES.map(r => h('li', null, r)),
        ),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn quiet sm',
              type: 'button',
              onclick: () =>
                printPage(
                  'In-home rules',
                  '<h1>' +
                    esc(store()) +
                    ' · In-home rules</h1><p>These rules protect you as much as our clients. If anything is ever missing, your photos and clock times show what really happened.</p><ol>' +
                    D.VALUABLES.map(r => '<li>' + esc(r) + '</li>').join('') +
                    '</ol><div class="sig"><div>Employee signature and date</div><div>Owner signature and date</div></div>',
                ),
            },
            '🖨️ Print the rules to sign',
          ),
          h('a', { class: 'btn quiet sm', href: '#/team' }, 'Photo proof and clock-in (Team)'),
        ),
        foundLog(),
      );
    },
    client() {
      const t =
        'Hi! Just a note from ' +
        store() +
        " before your next visit. [Name] will be cleaning for you. They've been interviewed, reference-checked and background-checked, they're covered by our insurance and bond, and they trained side by side with me. As with any visitor, we suggest putting cash, jewelry and medicine away. Questions or anything at all, call me directly. Thank you for trusting us with your home!";
      return h(
        'div',
        { class: 'card soft' },
        h('p', null, t),
        h('button', { class: 'btn quiet sm', type: 'button', onclick: e => A.copy(t, e.target) }, 'Copy the note'),
        h('p', { class: 'small muted' }, 'Only say what is true for this person: drop the parts you skipped.'),
      );
    },
    policy() {
      const lines = [
        'Every opening starts with a written job, three must-haves and a pay range.',
        'Ask people we trust first; note who sent each candidate.',
        'Every candidate gets the same interview questions, scored 1 to 5 right after.',
        'Two references from people who supervised them.',
        'Background check: ' +
          (inHome() ? 'for every in-home job' : 'when the job handles money or keys') +
          '. Stand-alone notice and permission first; the Wisconsin test if anything comes up; "before we decide" letter, a fair wait, then the final notice.',
        "Never ask about arrests that didn't lead to a conviction.",
      ]
        .concat(
          inHome()
            ? [
                'Paid trial ladder: beside the owner, then a low-risk home, then regular clients.',
                'In-home rules signed on day one; photo proof and clock-in at every home; found-it log.',
              ]
            : [],
        )
        .concat([
          'Who interviews: ______________  Who decides: ______________',
          'Candidate notes are kept for ______ then shredded. Reports stay in the locked file.',
        ]);
      return h(
        'button',
        {
          class: 'btn quiet sm',
          type: 'button',
          onclick: () =>
            printPage(
              'Hiring policy',
              '<h1>' +
                esc(store()) +
                ' · How we hire</h1><ol>' +
                lines.map(l => '<li>' + esc(l) + '</li>').join('') +
                '</ol><p>Adopted: __________ by __________</p>',
            ),
        },
        '🖨️ Print the hiring policy',
      );
    },
    their() {
      return h(
        'div',
        { class: 'row' },
        h('a', { class: 'btn quiet sm', href: '#/ramp' }, 'First-days plan'),
        h('a', { class: 'btn quiet sm', href: '#/training' }, 'Training'),
        h('a', { class: 'btn quiet sm', href: '#/payroll' }, 'Pay'),
      );
    },
  };

  // The printed page holds only the notice and the permission: extra wording, even helpful wording, breaks the federal
  // "notice alone" rule (Walker v. Fred Meyer, 9th Cir. 2020). Advice about the form belongs on the screen.
  function printNotice() {
    printPage(
      'Background check notice',
      '<h1>' +
        esc(store()) +
        '</h1><h2>Notice: we may get a background report about you</h2><p>' +
        esc(store()) +
        ' may obtain a consumer report (a background check) about you from a consumer reporting agency for employment purposes. It may include criminal record information.</p><h2>Your permission</h2><p>I have read the notice above and authorize ' +
        esc(store()) +
        ' to obtain a consumer report about me for employment purposes.</p>' +
        '<p>Printed name: <span class="line" style="display:inline-block;width:60%"></span></p><div class="sig"><div>Signature</div><div>Date</div></div>',
    );
  }
  function printLetter(kind) {
    const pre = kind === 'pre';
    printPage(
      pre ? 'Before we decide' : 'Final notice',
      '<h1>' +
        esc(store()) +
        '</h1><p>Date: __________</p><p>Dear ______________________,</p>' +
        (pre
          ? '<p>Thank you for applying. Before we make a final decision, we want to let you know that information in your background report may lead us not to offer you the job. A copy of the report and "A Summary of Your Rights Under the Fair Credit Reporting Act" are enclosed.</p><p>If anything in the report is wrong or you would like to explain it, please contact us by __________. We will wait until then before deciding.</p>'
          : '<p>We have decided not to offer you the job, based in whole or in part on information in your background report.</p><p>The report came from: __________________________ (name, address, phone). That company did not make this decision and cannot tell you the specific reasons for it.</p><p>You have the right to dispute the accuracy or completeness of anything in the report with that company, and to get a free copy of your report from them if you ask within 60 days.</p>') +
        '<p>Sincerely,</p><p class="line" style="width:50%"></p><p><small>Template for learning. Check it against your screening company\'s own letters or with a lawyer before use.</small></p>',
    );
  }

  // ---------- found-it log (in-home) ----------
  function foundLog() {
    const t = T(),
      box = h(
        'div',
        { class: 'card soft' },
        h('h3', null, 'Found-it log'),
        h(
          'p',
          { class: 'small muted' },
          "Anything found in a client's home: what, where, a photo, and when the client was told. Shown to the client if they ever ask.",
        ),
      );
    const f = h(
      'form',
      { class: 'grid' },
      h(
        'label',
        { class: 'f' },
        'Which home (client name or nickname)',
        h('input', { name: 'home', maxlength: '80', required: true }),
      ),
      h(
        'label',
        { class: 'f' },
        'What was found, and where',
        h('input', { name: 'what', maxlength: '200', required: true }),
      ),
      h('button', { class: 'btn sm', type: 'submit' }, '📸 Add with a photo'),
    );
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const d = new FormData(f);
      const photo = A.scanner && A.scanner.photo ? await A.scanner.photo({ max: 600, quality: 0.6 }) : null;
      t.found.unshift({
        id: uid(),
        at: new Date().toISOString(),
        by: A.me(),
        home: String(d.get('home')).trim(),
        what: String(d.get('what')).trim(),
        photo: photo || '',
        told: '',
      });
      if (t.found.length > 40) t.found.length = 40;
      A.save();
      toast(photo ? 'Logged with photo' : 'Logged (no photo)');
      A.route();
    });
    box.append(
      f,
      h(
        'div',
        { class: 'list' },
        t.found.map(x =>
          h(
            'div',
            { class: 'item' },
            h('b', null, x.home),
            ' · ',
            x.what,
            h(
              'div',
              { class: 'small muted' },
              A.fmtDate(x.at) + ' · ' + x.by + (x.told ? ' · client told ' + A.fmtDate(x.told) : ''),
            ),
            x.photo ? h('img', { src: x.photo, alt: 'Found: ' + x.what, class: 'proof' }) : null,
            !x.told
              ? h(
                  'button',
                  {
                    class: 'btn quiet sm',
                    type: 'button',
                    onclick: () => {
                      x.told = today();
                      A.save();
                      A.route();
                    },
                  },
                  'Client told',
                )
              : null,
          ),
        ),
      ),
    );
    return box;
  }

  // ---------- one step ----------
  const OPEN = new Map(); // steps opened or closed by hand stay that way while you work in them
  function stepCard(s, open) {
    const done = stepDone(s),
      ex = expert();
    const ticks = h(
      'div',
      null,
      s.steps.map((t, i) => {
        const k = s.id + ':' + i;
        return h(
          'label',
          { class: 'checkrow' },
          h('input', {
            type: 'checkbox',
            checked: !!T().ticks[k],
            onchange: e => {
              if (e.target.checked) T().ticks[k] = today();
              else delete T().ticks[k];
              A.save();
              A.route();
            },
          }),
          t,
        );
      }),
    );
    const explain = [
      says(s),
      h('p', null, h('b', null, 'Why it helps you: '), s.why),
      s.more ? h('p', { class: 'small' }, s.more) : null,
      sources(s.src),
      A.researchBox && window.SSEvidence && window.SSEvidence.links['hire:' + s.id]
        ? A.researchBox('hire:' + s.id)
        : null,
    ];
    const tool = TOOLS[s.tool] ? TOOLS[s.tool]() : null;
    const isOpen = OPEN.has(s.id) ? OPEN.get(s.id) : open;
    return h(
      'details',
      { class: 'card needs', open: isOpen || null, id: 'hire-' + s.id, ontoggle: e => OPEN.set(s.id, e.target.open) },
      h(
        'summary',
        null,
        h('span', { 'aria-hidden': 'true' }, s.ic),
        h('b', null, s.t),
        done ? h('span', { class: 'chip calm' }, '✓ Done') : null,
        s.home ? h('span', { class: 'chip grey' }, 'In homes') : null,
      ),
      ...(ex
        ? [ticks, h('details', null, h('summary', { class: 'small' }, 'Explain this'), ...explain)]
        : [...explain, ticks]),
      tool,
    );
  }

  // ---------- main screen ----------
  function main(v) {
    v.append(
      head(
        'People',
        'Hire someone you can trust',
        'A calm, step-by-step way to find, check and bring on someone you can trust with your customers, your money and your name.',
      ),
    );
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'Hiring'));
      return;
    }
    const t = T();
    if (!A.demo && A.sync && A.sync.gateOk && !A.sync.gateOk())
      v.append(
        h(
          'div',
          { class: 'msg' },
          'Hiring notes stay on this device until the owner runs supabase/hr.sql. Then they sync privately to managers and the owner only.',
        ),
      );
    const seg = (opts, cur, set) =>
      h(
        'div',
        { class: 'seg', role: 'group' },
        opts.map(([k, lab]) =>
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': String(cur === k),
              onclick: () => {
                set(k);
                A.save();
                A.route();
              },
            },
            lab,
          ),
        ),
      );
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'How formal does this need to be?'),
        h(
          'p',
          { class: 'small muted' },
          'Small businesses run on trust between people, not paperwork. Use as little form as the hire needs, and add more as you grow. The legal must-dos show at every level.',
        ),
        seg(
          D.LEVELS.map(l => [l[0], l[1]]),
          t.level,
          k => (t.level = k),
        ),
        h('p', { class: 'small' }, D.LEVELS.find(l => l[0] === t.level)[2]),
        svc() ? h('h2', null, "Will they work inside clients' homes?") : null,
        svc()
          ? seg(
              [
                [true, '🏠 Yes'],
                [false, '🏪 No, at our place'],
              ].map(([k, l]) => [k, l]),
              !!t.home,
              k => (t.home = k),
            )
          : null,
        inHome()
          ? h(
              'p',
              { class: 'small' },
              'In-home steps are on: a paid trial ladder, valuables rules with photo proof, a found-it log and a note for clients.',
            )
          : null,
      ),
    );
    const list = shown(),
      left = list.filter(s => !stepDone(s));
    v.append(
      h(
        'p',
        { class: 'small muted' },
        list.length -
          left.length +
          ' of ' +
          list.length +
          ' steps done' +
          (left.length ? '. Next: ' + left[0].t + '.' : ". You're ready to hire well."),
      ),
    );
    list.forEach(s => v.append(stepCard(s, left[0] === s)));
    v.append(candidates());
  }

  // ---------- candidates ----------
  const STAGE = c =>
    c.decision === 'hired'
      ? ['Hired', 'calm']
      : c.decision === 'no'
        ? ['Not this time', 'grey']
        : c.trial && c.trial.length
          ? ['On trial', 'amber']
          : c.check && c.check.report
            ? ['Checked', 'amber']
            : c.refs && c.refs.some(r => r.notes)
              ? ['References', 'amber']
              : c.scores && Object.keys(c.scores).length
                ? ['Interviewed', 'amber']
                : ['New', ''];
  const avg = c => {
    const v = Object.values(c.scores || {}).filter(Boolean);
    return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : null;
  };
  function candidates() {
    const t = T(),
      box = h(
        'div',
        { class: 'card', id: 'hire-cands' },
        h('h2', null, 'Candidates'),
        h(
          'p',
          { class: 'small muted' },
          'One page each: who sent them, interview scores, references, the check, the trial and your decision. No Social Security numbers, birth dates or the report itself here: those stay in your locked file.',
        ),
      );
    box.append(
      h(
        'div',
        { class: 'list' },
        t.cands.map(c => {
          const [st, cl] = STAGE(c),
            a = avg(c);
          return h(
            'a',
            {
              class: 'item',
              href: '#/hirecand/' + encodeURIComponent(c.id),
              style: 'display:block;text-decoration:none;color:inherit',
            },
            h('b', null, c.n),
            ' ',
            h('span', { class: 'chip ' + cl }, st),
            a ? h('span', { class: 'small muted' }, ' · interview ' + a + '/5') : null,
            c.from ? h('div', { class: 'small muted' }, 'Sent by ' + c.from) : null,
          );
        }),
      ),
    );
    const f = h(
      'form',
      { class: 'row' },
      h('input', { name: 'n', placeholder: 'Name', maxlength: '80', required: true, 'aria-label': 'Candidate name' }),
      h('input', {
        name: 'from',
        placeholder: 'Who sent them (optional)',
        maxlength: '80',
        'aria-label': 'Who sent them',
      }),
      h('button', { class: 'btn sm', type: 'submit' }, 'Add candidate'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        c = {
          id: uid(),
          n: String(d.get('n')).trim(),
          from: String(d.get('from') || '').trim(),
          added: today(),
          scores: {},
          notes: '',
          refs: [{}, {}],
          check: {},
          weigh: {},
          trial: [],
        };
      t.cands.unshift(c);
      A.save();
      location.hash = '#/hirecand/' + encodeURIComponent(c.id);
    });
    box.append(f);
    return box;
  }

  function cand(v) {
    v.append(h('a', { class: 'small', href: '#/hire' }, '← Hire someone you can trust'));
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'Hiring'));
      return;
    }
    const t = T(),
      c = t.cands.find(x => x.id === A.param());
    if (!c) {
      v.append(h('div', { class: 'card' }, "That candidate isn't here anymore."));
      return;
    }
    c.scores = c.scores || {};
    c.refs = c.refs || [{}, {}];
    c.check = c.check || {};
    c.weigh = c.weigh || {};
    c.trial = c.trial || [];
    v.append(head('Candidate', c.n, (c.from ? 'Sent by ' + c.from + ' · ' : '') + 'added ' + A.fmtDate(c.added)));
    const save = () => {
      A.save();
      toast('Saved');
    };
    const area = (obj, key, lab, rows) =>
      h(
        'label',
        { class: 'f' },
        lab,
        h(
          'textarea',
          {
            rows: rows || '2',
            maxlength: '1500',
            onchange: e => {
              obj[key] = e.target.value.trim();
              save();
            },
          },
          obj[key] || '',
        ),
      );

    // interview
    const qs = qsFor();
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Interview'),
        h(
          'p',
          { class: 'small muted' },
          'Score each answer 1 to 5 right after, before talking it over. Same questions for everyone.',
        ),
        h(
          'div',
          { class: 'list' },
          qs.map(q =>
            h(
              'div',
              { class: 'item' },
              h('p', { class: 'small' }, q[1]),
              h(
                'div',
                { class: 'seg', role: 'group', 'aria-label': 'Score' },
                [1, 2, 3, 4, 5].map(n =>
                  h(
                    'button',
                    {
                      type: 'button',
                      'aria-pressed': String(c.scores[q[1]] === n),
                      onclick: () => {
                        c.scores[q[1]] = c.scores[q[1]] === n ? 0 : n;
                        A.save();
                        A.route();
                      },
                    },
                    String(n),
                  ),
                ),
              ),
            ),
          ),
        ),
        avg(c) ? h('p', null, h('b', null, 'Average ' + avg(c) + ' of 5')) : null,
        area(c, 'notes', 'Notes: specific things they said'),
      ),
    );

    // references
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'References'),
        h(
          'ol',
          { class: 'small muted' },
          D.REFS.map(q => h('li', null, q)),
        ),
        c.refs.map((r, i) =>
          h(
            'div',
            { class: 'grid' },
            h(
              'label',
              { class: 'f' },
              'Reference ' + (i + 1) + ': name and how they know them',
              h('input', {
                value: r.who || '',
                maxlength: '120',
                onchange: e => {
                  r.who = e.target.value.trim();
                  save();
                },
              }),
            ),
            area(r, 'notes', 'What they said', '3'),
          ),
        ),
      ),
    );

    // background check, in order
    const ck = c.check,
      date = (k, lab, hint) =>
        h(
          'label',
          { class: 'f' },
          lab,
          h('input', {
            type: 'date',
            value: ck[k] || '',
            onchange: e => {
              ck[k] = e.target.value;
              save();
              A.route();
            },
          }),
          hint ? h('span', { class: 'small muted' }, hint) : null,
        );
    // Full business days since the letter went out (weekends don't count).
    const bizDays = iso => {
      let n = 0;
      const today = new Date().setHours(12, 0, 0, 0);
      for (const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + 1) < today;) if (d.getDay() % 6) n++;
      return n;
    };
    const waitOk = ck.pre ? bizDays(ck.pre) : null;
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Background check'),
        h(
          'label',
          { class: 'f' },
          'How',
          h(
            'select',
            {
              onchange: e => {
                ck.type = e.target.value;
                save();
                A.route();
              },
            },
            [
              ['', 'Not decided'],
              ['worcs', 'Wisconsin DOJ record check (WORCS)'],
              ['cra', 'Screening company'],
              ['none', 'Skipping it (write down why below)'],
            ].map(([k, l]) => h('option', { value: k, selected: (ck.type || '') === k }, l)),
          ),
        ),
        ck.type === 'cra'
          ? date(
              'notice',
              '1. Stand-alone notice given and permission signed',
              'Before the report is ordered. Keep the signed page in your locked file.',
            )
          : null,
        ck.type ? date('report', 'Report received') : null,
        h('h3', null, 'If something came up: the Wisconsin test'),
        (svc() ? D.WEIGH : D.WEIGH_RETAIL).map(([k, q]) => area(c.weigh, k, q)),
        ck.type === 'cra'
          ? date(
              'pre',
              '2. "Before we decide" letter sent, with the report and the Summary of Rights',
              'Only if the report might be why you say no.',
            )
          : null,
        ck.type === 'cra' && ck.pre
          ? h(
              'p',
              { class: 'small' + (waitOk < 5 ? ' warn' : '') },
              waitOk < 5
                ? 'Sent ' +
                    waitOk +
                    ' business day' +
                    (waitOk === 1 ? '' : 's') +
                    ' ago. Give them a fair chance to respond: wait at least 5 business days after they receive it (skip holidays too), longer if you mailed it. Federal law sets no exact number, but California and Illinois require at least 5 business days for criminal records. Check your state.'
                : "They've had " +
                    waitOk +
                    ' business days since you sent it. If you mailed it, allow extra time for it to arrive.',
            )
          : null,
        ck.type === 'cra' && ck.pre ? date('final', '3. Final notice sent (if you decided no)') : null,
        ck.type === 'none' ? area(ck, 'why', 'Why you skipped it') : null,
        h(
          'p',
          { class: 'small muted' },
          "Never ask about arrests that didn't lead to a conviction. Pending charges may be asked about only if they could be substantially related to the job. ",
          h('a', { href: '#/hire' }, 'The full steps'),
        ),
      ),
    );

    // trial
    if (inHome() || c.trial.length) {
      const f = h(
        'form',
        { class: 'grid' },
        h(
          'label',
          { class: 'f' },
          'Where (your place, an empty home, a regular client)',
          h('input', { name: 'where', maxlength: '100', required: true }),
        ),
        h('label', { class: 'f' }, 'How it went', h('input', { name: 'how', maxlength: '300' })),
        h('label', { class: 'checkrow' }, h('input', { type: 'checkbox', name: 'ready' }), 'Ready for the next rung'),
        h('button', { class: 'btn sm', type: 'submit' }, 'Add trial shift'),
      );
      f.addEventListener('submit', e => {
        e.preventDefault();
        const d = new FormData(f);
        c.trial.push({
          at: today(),
          where: String(d.get('where')).trim(),
          how: String(d.get('how') || '').trim(),
          ready: !!d.get('ready'),
        });
        A.save();
        A.route();
      });
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Paid trial'),
          h(
            'p',
            { class: 'small muted' },
            'Beside you first, then a low-risk place, then regular clients. Always paid.',
          ),
          h(
            'div',
            { class: 'list' },
            c.trial.map(x =>
              h(
                'div',
                { class: 'item' },
                h('b', null, x.where),
                ' · ',
                A.fmtDate(x.at),
                x.ready ? h('span', { class: 'chip calm' }, 'Ready for next') : null,
                x.how ? h('div', { class: 'small' }, x.how) : null,
              ),
            ),
          ),
          f,
        ),
      );
    }

    // decision
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Decision'),
        h(
          'div',
          { class: 'seg', role: 'group' },
          [
            ['', 'Still deciding'],
            ['hired', 'Hired'],
            ['no', 'Not this time'],
          ].map(([k, l]) =>
            h(
              'button',
              {
                type: 'button',
                'aria-pressed': String((c.decision || '') === k),
                onclick: () => {
                  c.decision = k;
                  c.decided = k ? today() : '';
                  A.save();
                  A.route();
                },
              },
              l,
            ),
          ),
        ),
        c.decision === 'hired'
          ? h(
              'p',
              null,
              'Welcome them in: ',
              h('a', { href: '#/team' }, 'add them to the Team'),
              ', then their ',
              h('a', { href: '#/hr' }, 'HR file'),
              ' and ',
              h('a', { href: '#/ramp' }, 'first-days plan'),
              '.',
            )
          : null,
        c.decision === 'no' && ck.type === 'cra' && ck.report && !ck.final
          ? h(
              'p',
              { class: 'small warn' },
              'If the report played any part, send the "before we decide" letter, wait, then the final notice.',
            )
          : null,
        area(c, 'why', 'Why (in a sentence, for your own records)'),
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: () => {
              if (!confirm('Remove ' + c.n + ' and their notes from the app?')) return;
              t.cands = t.cands.filter(x => x !== c);
              A.save();
              location.hash = '#/hire';
            },
          },
          'Remove candidate',
        ),
      ),
    );
  }

  A.hireTrustNext = () => {
    try {
      if (!isMgr()) return null;
      const s = shown().find(x => !stepDone(x));
      return s ? { t: s.t, href: '#/hire' } : null;
    } catch (e) {
      return null;
    }
  };
  A.register({
    id: 'hiretrust',
    name: 'Hire someone you can trust',
    what: 'A step-by-step hiring path: job and true cost, vouched referrals, the same interview for everyone, references, a legal background check, insurance and bonding with real costs, and for in-home work a paid trial, valuables rules, photo proof and a found-it log.',
    tiers: ['manager', 'owner'],
    views: {
      hire: { t: 'Hire someone you can trust', ic: '🤝', render: main, min: 'manager' },
      hirecand: { t: 'Candidate', ic: '🤝', render: cand, min: 'manager', hidden: true },
    },
  });
})();
