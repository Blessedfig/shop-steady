// Who fits which job (manager and owner, People > Hiring, #/rightfit). Content: rightfit-data.js.
//   1. Pick the job, and how much of it is theirs to run. The screen describes who does well in it, who to pass on,
//      a line for the ad, two questions about that freedom and two about the job, and a short tryout.
//   2. What counts, and how much: interview, tryout, references and résumé, weighted for that job. A personality
//      questionnaire is off until switched on, and never counts for more than QUIZ_MAX in 100. There is no IQ score.
//   3. Each candidate page (hiretrust.js) gets a "How they add up" card; people up for the same job are listed here.
// Saved with the other hiring notes in the private 'hr' area: trust.fit = {job, free, quiz}, and on each candidate
// fit = {job, free, tryout, refs, resume, quiz}, scores 1 to 5. The interview score comes from the candidate page.
// A.rightFit = {page, card, questions(fit), total(candidate), start()} for hiretrust.js.
(function () {
  const A = window.SSApp,
    D = window.SSFitData;
  if (!A || !D) return;
  const { h, head, toast } = A;
  const H = () => A.hireTrust;
  const cfg = () => {
    const t = H().notes();
    return (t.fit = t.fit || { job: '', free: 0, quiz: false });
  };
  const jobOf = id => D.JOBS.find(j => j.id === id);
  const freeOf = f => D.FREE[f.free || (jobOf(f.job) || {}).free];

  // What each part counts for, out of 100. The questionnaire takes its share evenly from the rest.
  function weights(job) {
    const quiz = cfg().quiz ? D.QUIZ_MAX : 0;
    const out = Object.entries(job.w).map(([k, n]) => [k, (n * (100 - quiz)) / 100]);
    if (quiz) out.push(['quiz', quiz]);
    return out;
  }
  // The questions this job adds to the interview: two about freedom, two about the work.
  function questions(fit) {
    const job = fit && jobOf(fit.job);
    return job ? [...job.qs, ...freeOf(fit).qs].map(([q, hint]) => ['fit', q, hint]) : [];
  }
  function total(c) {
    const job = c.fit && jobOf(c.fit.job);
    if (!job) return null;
    const missing = [];
    let sum = 0,
      seen = 0;
    for (const [k, w] of weights(job)) {
      const score = k === 'interview' ? +H().interviewAvg(c) || 0 : +c.fit[k] || 0;
      if (score) {
        sum += score * w;
        seen += w;
      } else missing.push(D.PARTS[k].t);
    }
    return { score: seen ? sum / seen : null, missing, job };
  }

  const seg = (label, opts, cur, set) =>
    h(
      'div',
      { class: 'seg', role: 'group', 'aria-label': label },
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
  const bar = pct => h('div', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: 'width:' + pct + '%' }));
  const sources = ids =>
    h(
      'p',
      { class: 'small muted' },
      'Sources (checked ' + A.fmtDate(D.CHECKED) + '): ',
      ids.map((k, i) => [i ? ' · ' : '', h('a', { href: D.SRC[k].u, target: '_blank', rel: 'noopener' }, D.SRC[k].t)]),
    );
  const ask = qs =>
    h(
      'ul',
      { class: 'small' },
      qs.map(([q, hint]) => h('li', null, h('b', null, q), h('br'), hint)),
    );

  // ---------- the screen ----------
  function pick(f) {
    return h(
      'div',
      { class: 'card' },
      h('h2', null, 'What is the job?'),
      h(
        'div',
        { class: 'fitjobs', role: 'group', 'aria-label': 'Kind of job' },
        D.JOBS.map(j =>
          h(
            'button',
            {
              type: 'button',
              class: 'fitjob',
              'data-job': j.id,
              'aria-pressed': String(f.job === j.id),
              onclick: () => {
                f.job = j.id;
                f.free = j.free;
                A.save();
                A.route();
              },
            },
            h('span', { 'aria-hidden': 'true' }, j.ic),
            h('b', null, j.t),
            h('span', { class: 'small muted' }, j.ex),
          ),
        ),
      ),
    );
  }

  function freedom(f, job) {
    const lvl = f.free || job.free,
      fr = D.FREE[lvl];
    return h(
      'div',
      { class: 'card', id: 'fit-free' },
      h('h2', null, 'How much of it is theirs to run?'),
      seg(
        'How much of the job is theirs to run',
        [1, 2, 3].map(n => [n, D.FREE[n].t]),
        lvl,
        n => (f.free = n),
      ),
      h('p', null, fr.d),
      h('p', null, h('b', null, 'Look for: '), fr.look),
      h('p', null, h('b', null, 'Not a fit: '), fr.watch),
      h(
        'p',
        { class: 'small muted' },
        lvl === 3
          ? "A builder in a job with no room gets bored. A builder with room stays interested. Be sure you're ready to hand it over."
          : "It's easy to like someone who reminds you of yourself. If you wouldn't be happy doing this job for two years, you may be the wrong yardstick for it.",
      ),
      h(
        'p',
        { class: 'small muted' },
        'Having owned a business is no reason to say no. In a large Australian survey, people who came straight from running their own were less likely to quit and start again. Ask what they want now.',
      ),
      h(
        'div',
        { class: 'card soft' },
        h('b', { class: 'small' }, 'A line for the ad'),
        h('p', null, fr.ad),
        h('button', { class: 'btn quiet sm', type: 'button', onclick: e => A.copy(fr.ad, e.target) }, 'Copy'),
      ),
    );
  }

  function person(job, f) {
    return h(
      'div',
      { class: 'card', id: 'fit-who' },
      h('h2', null, job.ic + ' Who does well: ' + job.t.toLowerCase()),
      h('p', null, job.who),
      h(
        'ul',
        null,
        job.need.map(x => h('li', null, x)),
      ),
      h('p', null, h('b', null, "You don't need: "), job.skip),
      h('p', null, h('b', null, 'The tryout: '), job.tryout),
      h('p', null, h('b', null, 'Does being a quick learner matter? '), D.LEARN[job.learn]),
      h(
        'details',
        { open: true },
        h('summary', null, h('b', null, 'Four questions to ask, and what to listen for')),
        ask([...job.qs, ...freeOf(f).qs]),
        h(
          'p',
          { class: 'small muted' },
          'These are now on your interview sheet and on new candidate pages. If someone brings up family, health or religion, move on and do not write it down.',
        ),
      ),
      h('a', { class: 'btn', href: '#/hire' }, 'Go to the hiring steps'),
    );
  }

  function counts(job) {
    return h(
      'div',
      { class: 'card', id: 'fit-weights' },
      h('h2', null, 'What counts, and how much'),
      weights(job).map(([k, w]) =>
        h(
          'div',
          { class: 'fitrow' },
          h('b', null, D.PARTS[k].t),
          h('span', null, Math.round(w) + ' of 100'),
          bar(w),
          h('span', { class: 'small muted' }, D.PARTS[k].d),
        ),
      ),
      h(
        'p',
        { class: 'small muted' },
        'The order comes from research on what predicts good work. The exact numbers are our judgment for a small shop, so treat the total as a guide. You decide.',
      ),
      h(
        'details',
        null,
        h('summary', null, h('b', null, 'What the research says each one is worth')),
        D.PREDICT.map(([t, r, words]) =>
          h(
            'div',
            { class: 'fitrow' },
            h('b', null, t),
            h('span', null, r.toFixed(2)),
            bar(r * 100),
            h('span', { class: 'small muted' }, words),
          ),
        ),
        h(
          'p',
          { class: 'small muted' },
          '0 means it tells you nothing and 1 would be a crystal ball. Nothing comes close to 1, which is why you use several.',
        ),
        A.researchBox ? A.researchBox('hire:fit') : null,
      ),
    );
  }

  function tests(f, job) {
    return h(
      'div',
      { class: 'card', id: 'fit-tests' },
      h('h2', null, 'Personality and IQ tests'),
      h(
        'p',
        null,
        h('b', null, 'Personality (Big Five): '),
        'a small, real help. For this job it leans on ' +
          job.traits.map(([t, r]) => t.toLowerCase() + ' (' + r.toFixed(2) + ')').join(' and ') +
          '. People applying for work also answer a bit rosier than everyone else, so it never counts for more than ' +
          D.QUIZ_MAX +
          ' in 100, and never rules anyone out alone.',
      ),
      seg(
        'Count a personality questionnaire',
        [
          [false, "Don't count it"],
          [true, 'Count it, up to ' + D.QUIZ_MAX],
        ],
        !!f.quiz,
        on => (f.quiz = on),
      ),
      f.quiz
        ? h(
            'p',
            { class: 'small' },
            'Give it after you have scored the interview, so it cannot color what you heard. Score only ' +
              job.traits.map(t => t[0].toLowerCase()).join(' and ') +
              ', 1 to 5.',
          )
        : null,
      h(
        'p',
        null,
        h('b', null, 'IQ: '),
        'no score here, on purpose. ' +
          (job.learn === 3
            ? 'Quick thinking matters more in hard jobs like this one. But the work itself tells you more, and is safer to ask for.'
            : 'For this job a short tryout tells you more, with less legal risk.'),
      ),
      h(
        'p',
        null,
        'Think of a surgeon. You want the one who does the better surgery. When surgeons rated videos of 20 others operating, patients of the low-rated ones had complications 14.5% of the time, against 5.2% for the high-rated ones. Watching the work told them that.',
      ),
      h(
        'details',
        null,
        h('summary', null, h('b', null, '⚖️ If you use any test, the rules')),
        h(
          'ul',
          { class: 'small' },
          D.LAW.map(x => h('li', null, x)),
        ),
        h('p', { class: 'small muted' }, 'Wisconsin and federal rules; other states differ. This is not legal advice.'),
        sources(['eeoc', 'eeocmed', 'karraker', 'wi', 'sackett', 'wilmot']),
      ),
    );
  }

  const outOf5 = n => n.toFixed(1) + ' of 5';
  function sideBySide(job) {
    const rows = H()
      .notes()
      .cands.filter(c => c.fit && c.fit.job === job.id && c.decision !== 'no')
      .map(c => [c, total(c)])
      .sort((a, b) => (b[1].score || 0) - (a[1].score || 0));
    return h(
      'div',
      { class: 'card', id: 'fit-cands' },
      h('h2', null, 'People up for this job'),
      rows.length
        ? h(
            'div',
            { class: 'list' },
            rows.map(([c, r]) =>
              h(
                'a',
                {
                  class: 'item',
                  href: '#/hirecand/' + encodeURIComponent(c.id),
                  style: 'display:block;text-decoration:none;color:inherit',
                },
                h('b', null, c.n),
                ' ',
                r.score
                  ? h('span', { class: 'chip calm' }, outOf5(r.score) + (r.missing.length ? ' so far' : ''))
                  : null,
                r.missing.length
                  ? h('div', { class: 'small muted' }, 'Still to score: ' + r.missing.join(', ').toLowerCase())
                  : null,
              ),
            ),
          )
        : h('p', { class: 'muted' }, 'Nobody yet. Add a candidate on the hiring steps and they show up here.'),
    );
  }

  function page(v) {
    v.append(
      head(
        'People',
        'Who fits which job',
        'Pick the job. See who does well in it, what to ask, and how much each part of hiring should count.',
      ),
    );
    if (!H().isMgr()) {
      v.append(A.needLevel('manager', 'Hiring'));
      return;
    }
    const f = cfg(),
      job = jobOf(f.job);
    v.append(pick(f));
    if (A.knowMe && A.tierHere() === 'owner' && A.knowMe.status() !== 'done')
      v.append(
        h(
          'p',
          { class: 'small' },
          'Hiring to work beside you? ',
          h('a', { href: '#/knowme' }, 'Take 20 quick questions about yourself first'),
          '.',
        ),
      );
    if (!job) return;
    v.append(freedom(f, job), person(job, f), counts(job), tests(f, job), sideBySide(job));
  }

  // ---------- on each candidate page ----------
  function card(c) {
    const f = (c.fit = c.fit || {}),
      r = total(c);
    const parts = r ? weights(r.job).filter(([k]) => k !== 'interview') : [];
    return h(
      'div',
      { class: 'card', id: 'fit-card' },
      h('h2', null, 'How they add up'),
      h(
        'label',
        { class: 'f' },
        'The job they are up for',
        h(
          'select',
          {
            onchange: e => {
              f.job = e.target.value;
              f.free = (jobOf(f.job) || {}).free || 0;
              A.save();
              toast('Saved');
              A.route();
            },
          },
          [['', 'Pick the job'], ...D.JOBS.map(j => [j.id, j.t])].map(([k, l]) =>
            h('option', { value: k, selected: (f.job || '') === k }, l),
          ),
        ),
      ),
      parts.map(([k, w]) =>
        h(
          'div',
          null,
          h(
            'p',
            { class: 'small' },
            h('b', null, D.PARTS[k].t + ' (' + Math.round(w) + ' of 100). '),
            k === 'tryout' ? r.job.tryout : D.PARTS[k].d,
          ),
          seg(
            D.PARTS[k].t + ' score',
            [1, 2, 3, 4, 5].map(n => [n, String(n)]),
            f[k] || 0,
            n => (f[k] = f[k] === n ? 0 : n),
          ),
        ),
      ),
      r && r.score
        ? h(
            'p',
            { role: 'status' },
            h('b', null, outOf5(r.score) + (r.missing.length ? ' so far' : '')),
            r.missing.length ? '. Still to score: ' + r.missing.join(', ').toLowerCase() + '.' : '.',
          )
        : null,
      r
        ? h(
            'p',
            { class: 'small muted' },
            'A guide, not a verdict. You decide, and write down why. ',
            h('a', { href: '#/rightfit' }, 'What counts for this job'),
          )
        : null,
    );
  }

  A.rightFit = { page, card, questions, total, start: () => ({ job: cfg().job, free: cfg().free }) };
})();
