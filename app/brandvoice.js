// The store's voice: one recognizable way of writing, set up by the owner, used wherever the app writes for people.
// Christian, Dec 22 2026: "in the age of AI, you need to stylize your own writing ... select a custom or set up a custom
// way the AI writes for you", and "be consistent within it for marketing and everything else. Same with how we write our
// emails."
//   #/brandvoice  the owner picks a style or builds one from their own writing, then keeps refining it. Managers see it.
//   #/write       say what you mean, get a draft in the store's voice: post, blog, sign, email, reply, letter.
// Rules it keeps:
//   - One voice for posts, signs and customers. Banks, vendors and legal letters are plain, unless the owner says no.
//   - AI drafts, a person decides. Nothing is sent or posted from here, and the AI may not add facts.
//   - Heartfelt messages (a thank-you, an apology, sympathy) are written by the person; the app only fixes spelling.
//   - No AI, offline or out of AI budget: the voice check, the message templates and the voice guide all still work, and
//     the guide can be copied into any AI or handed to a person.
//   - Until the owner picks a voice, every message in the app reads exactly as it did before.
// Data: S().setup[site].brand (owner-only area) = {base, dials:{}, say, never, notes:[], samples:[{id, t, at}], plain,
//   arrived, bye}. The AI call is supabase/functions/voice-write.
(function () {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const { STYLES, DIALS, KINDS, AI_TELLS } = node ? require('./brandvoice-data.js') : window.SSBrandVoiceData;
  const MAX_SAMPLES = 8;
  const MAX_SAMPLE = 1500;
  const ENOUGH = 150; // words before the numbers mean anything

  // ================= the rules, no screen needed =================
  const styleOf = id => STYLES.find(s => s.id === id) || STYLES[0];
  const listOf = s =>
    String(s || '')
      .split(/[\n,]/)
      .map(x => x.trim())
      .filter(Boolean)
      .slice(0, 40);
  const EMOJI = /\p{Extended_Pictographic}/gu;
  const count = (text, re) => (String(text).match(re) || []).length;
  const wordsOf = text => String(text || '').match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu) || [];
  const sentencesOf = text =>
    String(text || '')
      .split(/(?<=[.!?…])\s+|\n+/)
      .filter(x => wordsOf(x).length);
  const COMMON = new Set(
    (
      'about after again all also and any are back been before being but can come could day did does each even every few for from get got had has have her here him his how into its just know like make many more most much ' +
      'need new not now off one only other our out over own really she should some still such than that the their them then there these they thing this those time too two very want was way well were what when where which who will with would you your'
    ).split(' '),
  );

  // How someone writes, counted from their own words. Counting only, so it works with no AI.
  function measure(texts) {
    const text = [].concat(texts || []).join('\n');
    const words = wordsOf(text);
    const sentences = sentencesOf(text);
    const n = words.length;
    if (!n) return null;
    const lengths = sentences.map(s => wordsOf(s).length);
    const average = n / sentences.length;
    const tally = {};
    words.forEach(w => {
      const k = w.toLowerCase();
      if (k.length > 3 && !COMMON.has(k) && !/['’]/.test(k)) tally[k] = (tally[k] || 0) + 1;
    });
    return {
      words: n,
      average: Math.round(average),
      short: lengths.filter(x => x <= 6).length / lengths.length,
      long: lengths.filter(x => x >= 20).length / lengths.length,
      contractions: (100 * count(text, /\p{L}['’](?:t|s|re|ll|ve|d|m)\b/giu)) / n,
      exclaim: count(text, /!/g) / sentences.length,
      ask: count(text, /\?/g) / sentences.length,
      emoji: count(text, EMOJI),
      dashes: count(text, /—/g),
      I: count(text, /\b(I|I['’]m|I['’]ve|I['’]ll|my|me)\b/g),
      we: count(text, /\b(we|we['’]re|we['’]ve|we['’]ll|our|us)\b/gi),
      favorites: Object.keys(tally)
        .filter(k => tally[k] >= 3)
        .sort((a, b) => tally[b] - tally[a])
        .slice(0, 8),
    };
  }

  // The dials the samples themselves show. Humor can't be counted, so it stays the owner's call.
  function dialsFrom(m) {
    if (!m || m.words < ENOUGH) return {};
    return {
      len: m.average <= 10 ? 'short' : m.average >= 19 ? 'long' : 'mixed',
      formal: m.contractions >= 2.5 ? 'casual' : m.contractions < 0.3 ? 'polished' : 'everyday',
      who: m.I > m.we ? 'I' : 'we',
      emoji: m.emoji ? 'some' : 'no',
    };
  }

  // What the counting found, in plain words, for the owner to check.
  function readOut(m) {
    if (!m) return [];
    const out = [
      'About ' +
        m.average +
        ' words in a sentence' +
        (m.long > 0.2 && m.short > 0.2 ? ', and you mix very short ones with long ones.' : '.'),
    ];
    out.push(
      m.contractions >= 0.3
        ? 'You write the way you talk ("we\'re", "don\'t").'
        : 'You write words out in full ("we are", "do not").',
    );
    if (m.I || m.we) out.push(m.I > m.we ? 'You say "I" more than "we".' : 'You say "we" more than "I".');
    if (m.exclaim > 0.3) out.push('You use a lot of exclamation points.');
    else if (!m.exclaim) out.push('You never use exclamation points.');
    if (m.ask > 0.15) out.push('You like to ask questions.');
    if (m.emoji) out.push('You use emoji.');
    if (m.favorites.length) out.push('Words you lean on: ' + m.favorites.join(', ') + '.');
    return out;
  }

  const samplesOf = b => ((b && b.samples) || []).map(s => s.t);
  // Style defaults, then what the samples show (when building your own), then what the owner set by hand.
  function dialsOf(b) {
    const shown = b.base === 'own' ? dialsFrom(measure(samplesOf(b))) : {};
    return Object.assign({}, styleOf(b.base).dials, shown, b.dials || {});
  }
  const isPlain = (b, kind) => (KINDS[kind] || KINDS.post).aud === 'business' && b.plain !== false;

  // The voice guide: what the AI is given, and what the owner can copy for their own AI, a designer or a new hire.
  function guide(b, kind, store) {
    if (isPlain(b, kind))
      return [
        'HOW TO WRITE FOR ' + store + ' (business letters)',
        'Plain, courteous and businesslike. Say what we want in the first two sentences.',
        'Short complete sentences. No jokes, no slang, no emoji, no sales talk.',
        'Give dates, amounts and account or order numbers exactly as provided.',
      ].join('\n');
    const s = styleOf(b.base);
    const d = dialsOf(b);
    const own = samplesOf(b);
    const usesDash = own.some(t => t.includes('—'));
    const lines = ['HOW ' + store + ' WRITES', 'Style: ' + s.t + '. ' + s.line];
    if (s.id !== 'own') lines.push('It sounds like this: ' + s.ex);
    lines.push('', 'The basics:');
    DIALS.forEach(([k, label, options]) => lines.push('- ' + label + ': ' + options[d[k]]));
    s.rules.forEach(r => lines.push('- ' + r));
    if (listOf(b.say).length)
      lines.push('', 'Words and sayings we use (only where they fit): ' + listOf(b.say).join('; '));
    if (listOf(b.never).length) lines.push('', 'Never use: ' + listOf(b.never).join('; '));
    if ((b.notes || []).length) lines.push('', 'Always:', ...b.notes.map(n => '- ' + n));
    lines.push('', 'Never use these worn-out AI phrases: ' + AI_TELLS.map(t => t[1]).join('; ') + '.');
    if (!usesDash) lines.push('No em dashes.');
    if (own.length) {
      lines.push('', 'REAL WRITING FROM THE OWNER. Copy the rhythm and word choice, never the facts:');
      own.forEach(t => lines.push('"""', t, '"""'));
    }
    return lines.join('\n');
  }

  // Does this sound like the store? [key, what, how to fix]. Tips only; it never blocks anything.
  const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function check(text, b, kind) {
    const t = String(text || '');
    const out = [];
    if (!t.trim()) return out;
    const never = listOf(b.never).filter(w =>
      new RegExp('(^|[^\\p{L}\\p{N}])' + escapeRe(w) + '($|[^\\p{L}\\p{N}])', 'iu').test(t),
    );
    if (never.length)
      out.push(['never', 'You said never to use: ' + never.join(', ') + '.', 'Swap it for a word you would say.']);
    const tells = AI_TELLS.filter(([re]) => re.test(t)).map(x => x[1]);
    if (tells.length)
      out.push([
        'ai',
        'Sounds like an AI wrote it: ' + tells.join(', ') + '.',
        'Say it the way you would across the counter.',
      ]);
    if (t.includes('—') && !samplesOf(b).some(x => x.includes('—')))
      out.push(['dash', 'It has a long dash (—).', 'Many readers take that as AI now. Use a comma or a period.']);
    const plain = isPlain(b, kind);
    const d = dialsOf(b);
    if (count(t, EMOJI) && (plain || d.emoji === 'no'))
      out.push([
        'emoji',
        'It has emoji.',
        plain ? 'Leave them out of business letters.' : "Your voice doesn't use them.",
      ]);
    const m = measure(t);
    if (m && m.words >= 25 && !plain && d.len === 'short' && m.average > 20)
      out.push([
        'long',
        'Long sentences (about ' + m.average + ' words each).',
        'Your voice is short. Split the longest one.',
      ]);
    if (plain && count(t, /!/g))
      out.push(['bang', 'It has an exclamation point.', 'Use a period in a business letter.']);
    return out;
  }

  // "Your order is in", in the store's voice. `middle` is the money and hold-time sentence, which the voice never touches.
  const goodTemplate = t => /\{what\}/.test(String(t || ''));
  function arrivedText(b, o) {
    const s = styleOf(b.base);
    const line = goodTemplate(b.arrived) ? b.arrived : s.arrived;
    const fill = line.replace(/\{(store|what)\}/g, (_, k) => o[k]);
    return [o.greet + ', ' + fill, o.middle, b.bye || s.bye]
      .map(x => String(x || '').trim())
      .filter(Boolean)
      .join(' ');
  }

  const rules = {
    STYLES,
    KINDS,
    measure,
    dialsFrom,
    dialsOf,
    readOut,
    guide,
    check,
    arrivedText,
    listOf,
    goodTemplate,
    isPlain,
  };
  if (node) {
    module.exports = rules;
    return;
  }

  // ================= in the app =================
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, uid } = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner';
  const store = () => A.site().name;
  const saved = () => ((S().setup || {})[S().site] || {}).brand;
  const chosen = () => !!(saved() && saved().base);
  const current = () => saved() || { base: 'neighbor' };
  function edit(change) {
    const s = S();
    s.setup = s.setup || {};
    const here = (s.setup[s.site] = s.setup[s.site] || {});
    here.brand = Object.assign({}, here.brand, change);
    A.save();
  }
  const hint = (...t) => h('p', { class: 'small muted' }, ...t);

  function flagsBox(list) {
    if (!list.length) return h('p', { class: 'small postcheck ok' }, '✓ Sounds like the store.');
    return h(
      'div',
      { class: 'postcheck', role: 'status' },
      h('p', { class: 'small' }, h('b', null, 'Voice check'), ' · tips, not rules'),
      h(
        'ul',
        { class: 'small' },
        list.map(([k, what, fix]) => h('li', { 'data-voice': k }, h('b', null, what), ' ', fix)),
      ),
    );
  }

  // ---------- drafting ----------
  // {text, missing, basic}. basic = the reason no AI draft came back; text is then the person's own words, tidied.
  async function draft({ kind, notes, context, tweak, last }) {
    const byHand = why => ({ text: A.tidy ? A.tidy(notes) : notes, missing: [], basic: why });
    if (A.demo || !A.sb)
      return byHand('Drafting works once you sign in to your own store. This is your own wording, tidied.');
    if (A.ai && !A.ai.ready()) return byHand(A.ai.why() + ', so this is your own wording, tidied.');
    const body = {
      site: S().site,
      kind,
      store: store(),
      voice: guide(current(), kind, store()),
      notes,
      context: context || '',
      tweak: tweak || '',
      last: last || '',
    };
    const { data, error } = await A.sb.functions.invoke('voice-write', { body });
    if (!error && data && data.text) return { text: data.text, missing: data.missing || [] };
    const e = await A.fnErr('voice-write', error, data);
    return byHand(e.msg + ' Below is your own wording, tidied.');
  }

  const ownAi = (kind, notes, context) =>
    [
      'Write ' +
        KINDS[kind].say +
        ' for ' +
        store() +
        ', following this guide. Use only the facts in my notes. If something is missing, ask me.',
      '',
      guide(current(), kind, store()),
      '',
      context ? 'I am answering this: ' + context + '\n' : '',
      'MY NOTES: ' + (notes || '(tell the AI what you want to say)'),
    ].join('\n');

  // "Put it in our voice" under any text box: the suggestion can be edited, and nothing changes until "Use this".
  function button(field, options) {
    const box = h('div', { class: 'polish' });
    const open = h('button', { class: 'btn ghost sm', type: 'button' }, '✍️ Put it in our voice');
    const close = () => box.replaceChildren(open);
    open.addEventListener('click', async () => {
      const notes = field.value.trim();
      const { kind, context } = typeof options === 'function' ? options() : options;
      if (!notes) return toast('Write what you want to say first, in any words');
      open.disabled = true;
      open.textContent = 'Writing…';
      let r;
      try {
        r = await draft({ kind, notes, context });
      } catch (e) {
        r = { text: notes, missing: [], basic: "Couldn't reach the writing helper. Your words are still here." };
      }
      open.disabled = false;
      open.textContent = '✍️ Put it in our voice';
      const out = h('textarea', { rows: '5', 'aria-label': "In the store's voice" }, r.text);
      box.replaceChildren(
        h(
          'div',
          { class: 'card inset grid' },
          h('b', null, 'In your voice (you can edit it)'),
          out,
          missingBox(r.missing),
          r.basic ? hint(r.basic) : hint('Check the facts. The AI may only use what you wrote.'),
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn sm',
                type: 'button',
                onclick: () => {
                  field.value = out.value.trim();
                  field.dispatchEvent(new Event('input', { bubbles: true }));
                  close();
                  field.focus();
                },
              },
              'Use this',
            ),
            h('button', { class: 'btn quiet sm', type: 'button', onclick: close }, 'Keep mine'),
            r.basic ? copyForAi(() => ownAi(kind, notes, context)) : null,
          ),
        ),
      );
    });
    close();
    return box;
  }
  const missingBox = list =>
    list && list.length
      ? h(
          'div',
          { class: 'small' },
          h('b', null, 'It would help to add:'),
          h(
            'ul',
            null,
            list.map(q => h('li', null, q)),
          ),
        )
      : null;
  const copyForAi = text =>
    h(
      'button',
      { class: 'btn ghost sm', type: 'button', onclick: e => A.copy(text(), e.target) },
      'Copy for my own AI',
    );

  // ---------- #/brandvoice ----------
  function voiceView(v) {
    v.append(
      head(
        'This store',
        "Your store's voice",
        'One way of writing people come to recognize, on every post, sign, text and email.',
      ),
    );
    if (!isOwner()) {
      v.append(A.needLevel('owner', "Changing the store's voice", { inline: true }));
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, chosen() ? styleOf(current().base).ic + ' ' + styleOf(current().base).t : 'Not picked yet'),
          chosen()
            ? h(
                'details',
                null,
                h('summary', null, 'The voice guide'),
                h('pre', { class: 'small postcap' }, guide(current(), 'post', store())),
              )
            : hint("The owner picks it. Until then, messages use the app's plain wording."),
        ),
      );
      return;
    }
    const refine = h('div', { class: 'grid' });
    const cards = h('div', { class: 'qstypes bv-styles', role: 'radiogroup', 'aria-label': 'Pick a voice' });
    STYLES.forEach(s => {
      const card = h(
        'button',
        {
          type: 'button',
          class: 'qstype',
          role: 'radio',
          'data-style': s.id,
          'aria-checked': String(chosen() && current().base === s.id),
          onclick: () => {
            // a new style starts from its own settings; the owner's words, notes and samples stay
            if (current().base !== s.id || !chosen()) edit({ base: s.id, dials: {} });
            cards.querySelectorAll('.qstype').forEach(x => x.setAttribute('aria-checked', String(x === card)));
            drawRefine();
            toast('Saved: ' + s.t);
          },
        },
        h('b', null, s.ic + ' ' + s.t),
        h('span', { class: 'small bv-ex' }, s.id === 'own' ? s.ex : '“' + s.ex + '”'),
        h('span', { class: 'small muted' }, h('b', null, 'Good for: '), s.best),
        h('span', { class: 'small muted' }, h('b', null, 'Watch out: '), s.not),
      );
      cards.append(card);
    });
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, '1. Pick a voice'),
        hint('Most of these say the same news, so you can compare. You can change your mind any time.'),
        adviceBox(),
        cards,
      ),
      refine,
    );
    function drawRefine() {
      if (!chosen()) return refine.replaceChildren();
      refine.replaceChildren(samplesCard(drawRefine), tuneCard(), whereCard(), guideCard());
    }
    drawRefine();
  }

  function adviceBox() {
    return h(
      'details',
      { class: 'small' },
      h('summary', null, 'By the book, or something that stands out?'),
      h(
        'p',
        null,
        'Both, in different places. Online tests found that a human voice makes people more likely to buy when they browse for fun. When the choice feels risky or serious, the same voice made them less likely to buy. So sound like yourself on posts, signs and texts, and go plain with banks, vendors and legal letters. This screen starts out that way.',
      ),
      h(
        'p',
        null,
        h('b', null, 'When not to stand out: '),
        'someone is upset, the news is bad, or money is owed. Clear beats clever every time.',
      ),
      A.whyDeep ? A.whyDeep('brandvoice', 'The research') : null,
    );
  }

  function samplesCard(redraw) {
    const b = current();
    const list = b.samples || [];
    const m = measure(samplesOf(b));
    const field = h('textarea', {
      rows: '5',
      maxlength: String(MAX_SAMPLE),
      'aria-label': 'Something you wrote',
      placeholder: 'Paste a post, an email or a note you wrote yourself',
    });
    const add = () => {
      const t = field.value.trim();
      if (wordsOf(t).length < 8) return toast('Paste a little more, at least a sentence or two');
      if (list.length >= MAX_SAMPLES) return toast("That's " + MAX_SAMPLES + '. Take one out to add another.');
      edit({ samples: list.concat({ id: uid(), t, at: new Date().toISOString() }) });
      const tells = AI_TELLS.filter(([re]) => re.test(t)).map(x => x[1]);
      toast(
        tells.length
          ? 'Added. Did an AI write that one? It says "' + tells[0] + '". Your own words work better.'
          : 'Added',
      );
      redraw();
    };
    return h(
      'div',
      { class: 'card grid', id: 'bv-samples' },
      h('h2', null, '2. Teach it how you write'),
      hint(
        b.base === 'own'
          ? 'Paste things you wrote yourself. Three or four posts or emails is plenty.'
          : 'Optional. A few things you wrote yourself make "' + styleOf(b.base).t + '" sound like you.',
      ),
      field,
      h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', onclick: add }, 'Add it')),
      hint('Your team can see these, so leave out anything private.'),
      list.length
        ? h(
            'div',
            { class: 'list' },
            list.map(s =>
              h(
                'div',
                { class: 'item' },
                h('p', { class: 'small postcap' }, s.t.length > 160 ? s.t.slice(0, 160) + '…' : s.t),
                h(
                  'button',
                  {
                    class: 'linkbtn small',
                    type: 'button',
                    'aria-label': 'Take out: ' + s.t.slice(0, 40),
                    onclick: () => {
                      edit({ samples: list.filter(x => x.id !== s.id) });
                      redraw();
                    },
                  },
                  'Take out',
                ),
              ),
            ),
          )
        : null,
      m && m.words < ENOUGH
        ? hint(m.words + ' words so far. At about ' + ENOUGH + ' the app can tell how you write.')
        : null,
      m && m.words >= ENOUGH
        ? h(
            'div',
            { class: 'card soft', id: 'bv-readout' },
            h('b', null, 'How you write'),
            h(
              'ul',
              { class: 'small' },
              readOut(m).map(x => h('li', null, x)),
            ),
          )
        : null,
    );
  }

  function tuneCard() {
    const b = current();
    const d = dialsOf(b);
    const text = (key, label, placeholder) =>
      h(
        'label',
        { class: 'f' },
        label,
        h(
          'textarea',
          {
            rows: '2',
            maxlength: '600',
            placeholder,
            'data-bv': key,
            onchange: e => edit({ [key]: e.target.value.trim() }),
          },
          b[key] || '',
        ),
      );
    const notes = h('div', { class: 'list' });
    const drawNotes = () =>
      notes.replaceChildren(
        ...(current().notes || []).map(n =>
          h(
            'div',
            { class: 'item row' },
            h('span', { class: 'small' }, n),
            h(
              'button',
              {
                class: 'linkbtn small',
                type: 'button',
                'aria-label': 'Take out: ' + n,
                onclick: () => {
                  edit({ notes: current().notes.filter(x => x !== n) });
                  drawNotes();
                },
              },
              'Take out',
            ),
          ),
        ),
      );
    drawNotes();
    const noteField = h('input', {
      type: 'text',
      maxlength: '200',
      placeholder: "Example: always mention we're downtown",
      'aria-label': 'A rule for your voice',
    });
    return h(
      'div',
      { class: 'card grid', id: 'bv-tune' },
      h('h2', null, '3. Fine-tune it'),
      DIALS.map(([key, label, options]) => {
        const group = h('div', { class: 'row', role: 'group', 'aria-label': label });
        Object.entries(options).forEach(([value, name]) => {
          const chip = h(
            'button',
            {
              class: 'chip grey',
              type: 'button',
              'aria-pressed': String(d[key] === value),
              'data-dial': key + ':' + value,
              onclick: () => {
                edit({ dials: Object.assign({}, current().dials, { [key]: value }) });
                group.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', String(x === chip)));
              },
            },
            name,
          );
          group.append(chip);
        });
        return h('div', null, h('span', { class: 'small' }, h('b', null, label)), group);
      }),
      text('say', 'Words and sayings you use (commas between)', 'Example: come on in, you bet'),
      text('never', 'Words you never want to see', 'Example: valued customer, amazing'),
      h('b', { class: 'small' }, 'Always do this'),
      notes,
      h(
        'div',
        { class: 'row' },
        noteField,
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: () => {
              if (remember(noteField.value)) {
                noteField.value = '';
                drawNotes();
              }
            },
          },
          'Add',
        ),
      ),
    );
  }
  function remember(note) {
    const n = String(note || '').trim();
    const have = current().notes || [];
    if (!n || have.includes(n)) return false;
    if (have.length >= 12) {
      toast("That's 12 rules. Take one out first.");
      return false;
    }
    edit({ notes: have.concat(n) });
    return true;
  }

  function whereCard() {
    const b = current();
    const s = styleOf(b.base);
    const preview = h('p', { class: 'card soft', id: 'bv-preview' });
    const show = () =>
      (preview.textContent = arrivedText(current(), {
        greet: A.storeWay ? A.storeWay.greet('Margaret Kowalski') : 'Hi Margaret',
        store: store(),
        what: 'Your order',
        middle: 'It is already paid for.',
      }));
    show();
    const line = (key, label, value) =>
      h(
        'label',
        { class: 'f' },
        label,
        h('input', {
          type: 'text',
          maxlength: '200',
          value,
          'data-bv': key,
          onchange: e => {
            const t = e.target.value.trim();
            if (key === 'arrived' && t && !goodTemplate(t)) {
              e.target.value = goodTemplate(current().arrived) ? current().arrived : s.arrived;
              return toast('Keep {what} in it, so the text says what came in');
            }
            edit({ [key]: t === s[key] ? '' : t });
            if (!t) e.target.value = s[key];
            show();
          },
        }),
      );
    return h(
      'div',
      { class: 'card grid', id: 'bv-where' },
      h('h2', null, '4. Where people hear it'),
      h(
        'ul',
        { class: 'small' },
        h(
          'li',
          null,
          h('b', null, 'Your voice: '),
          'posts, blogs, signs, comment answers, customer emails, and the "your order is in" text.',
        ),
        h(
          'li',
          null,
          h('b', null, 'Your own words: '),
          'thank-yous, apologies and sympathy. The app only fixes spelling.',
        ),
      ),
      h(
        'label',
        { class: 'checkrow' },
        h('input', {
          type: 'checkbox',
          checked: b.plain !== false,
          'data-bv': 'plain',
          onchange: e => edit({ plain: e.target.checked }),
        }),
        'Keep letters to banks, vendors, landlords and the city plain and businesslike',
      ),
      h('b', { class: 'small' }, 'The text a customer gets when their order is in'),
      preview,
      line('arrived', 'How it opens ({what} and {store} fill in)', goodTemplate(b.arrived) ? b.arrived : s.arrived),
      line('bye', 'How it ends', b.bye || s.bye),
    );
  }

  function guideCard() {
    return h(
      'div',
      { class: 'card grid' },
      h('h2', null, '5. Use it'),
      hint('Your voice guide is one page anyone can follow: a new hire, a sign maker, or your own ChatGPT or Claude.'),
      h(
        'div',
        { class: 'row' },
        h('a', { class: 'btn sm', href: '#/write' }, '✍️ Write something'),
        h(
          'button',
          { class: 'btn ghost sm', type: 'button', onclick: e => A.copy(guide(current(), 'post', store()), e.target) },
          'Copy the voice guide',
        ),
      ),
    );
  }

  // ---------- #/write ----------
  // The page being written stays put if someone looks something up and comes back. It is kept for one person only.
  let page = null;
  const fresh = () => ({
    by: A.me(),
    kind: 'post',
    notes: '',
    context: '',
    text: '',
    ai: '',
    missing: [],
    basic: '',
    tweak: '',
  });
  const TWEAKS = ['Shorter', 'Plainer', 'Warmer', 'Less salesy', 'Funnier'];

  function writeView(v) {
    if (!page || page.by !== A.me()) page = fresh();
    const p = page;
    v.append(
      head(
        'Grow · ' + store(),
        "Write in your store's voice",
        'Say what you mean in any words. You get a draft to fix, and nothing goes out until you send it.',
      ),
    );
    v.append(
      h(
        'p',
        { class: 'small' },
        chosen()
          ? ['Voice: ', h('b', null, styleOf(current().base).t), '. ']
          : 'No voice picked yet, so this uses "Good neighbor". ',
        h('a', { href: '#/brandvoice' }, chosen() ? 'Change it ›' : 'Pick your voice ›'),
      ),
    );
    const result = h('div', { class: 'grid', 'aria-live': 'polite' });
    const answering = h(
      'label',
      { class: 'f' },
      'What they said',
      h(
        'textarea',
        { rows: '3', maxlength: '2000', name: 'context', oninput: e => (p.context = e.target.value) },
        p.context,
      ),
    );
    const about = h('p', { class: 'small muted' });
    const go = h('button', { class: 'btn', type: 'submit' });
    const setKind = () => {
      const k = KINDS[p.kind];
      answering.hidden = p.kind !== 'reply';
      go.textContent = k.heart ? 'Fix my spelling' : 'Write it';
      about.textContent = k.heart
        ? 'Write this one yourself. People can feel the difference when a heartfelt note comes from an AI, so the app only fixes spelling and keeps your words.'
        : isPlain(current(), p.kind)
          ? "This one comes out plain and businesslike, not in your store's voice."
          : '';
    };
    const form = h(
      'form',
      { class: 'card grid' },
      h(
        'label',
        { class: 'f' },
        'What are you writing?',
        h(
          'select',
          {
            name: 'kind',
            onchange: e => {
              p.kind = e.target.value;
              setKind();
            },
          },
          Object.entries(KINDS).map(([id, k]) => h('option', { value: id, selected: p.kind === id }, k.t)),
        ),
      ),
      about,
      answering,
      h(
        'label',
        { class: 'f' },
        'What do you want to say?',
        h(
          'textarea',
          {
            name: 'notes',
            rows: '5',
            maxlength: '4000',
            required: true,
            placeholder: 'Rough is fine: open late Thurs til 8, cocoa on the counter, bring the kids',
            oninput: e => (p.notes = e.target.value),
          },
          p.notes,
        ),
      ),
      h('div', { class: 'row' }, go),
    );
    async function run(tweak) {
      const label = go.textContent;
      go.disabled = true;
      go.textContent = 'Writing…';
      p.tweak = tweak || '';
      try {
        const r = await draft({
          kind: p.kind,
          notes: p.notes.trim(),
          context: p.kind === 'reply' ? p.context : '',
          tweak,
          last: tweak ? p.text : '',
        });
        Object.assign(p, { text: r.text, ai: r.basic ? '' : r.text, missing: r.missing, basic: r.basic || '' });
      } catch (e) {
        toast("Couldn't reach the writing helper. Your words are still here.");
      }
      go.disabled = false;
      go.textContent = label;
      drawResult();
    }
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (p.notes.trim()) run();
    });

    function drawResult() {
      if (!p.text) return result.replaceChildren();
      const heart = KINDS[p.kind].heart;
      const flags = h('div');
      const teach = h('div', { class: 'grid' });
      const out = h('textarea', { rows: '9', name: 'draft', 'aria-label': 'Your draft' }, p.text);
      const look = () => {
        flags.replaceChildren(flagsBox(check(p.text, current(), p.kind)));
        // only words the person changed teach the voice; feeding AI drafts back in would slowly turn it into an AI voice
        const changed = p.ai && p.text.trim() !== p.ai.trim();
        const canTeach = isOwner() && chosen() && changed && !heart && !isPlain(current(), p.kind);
        teach.replaceChildren(
          ...(canTeach
            ? [
                h(
                  'button',
                  {
                    class: 'btn ghost sm',
                    type: 'button',
                    onclick: () => {
                      const have = current().samples || [];
                      if (have.length >= MAX_SAMPLES)
                        return toast('Your voice has ' + MAX_SAMPLES + ' samples. Take one out to add this.');
                      edit({
                        samples: have.concat({
                          id: uid(),
                          t: p.text.trim().slice(0, MAX_SAMPLE),
                          at: new Date().toISOString(),
                        }),
                      });
                      p.ai = p.text;
                      look();
                      toast('Got it. The next draft will sound more like this.');
                    },
                  },
                  '👍 Now it sounds like me. Learn from my changes',
                ),
              ]
            : []),
        );
      };
      out.addEventListener('input', () => {
        p.text = out.value;
        look();
      });
      look();
      const other = h('input', {
        type: 'text',
        maxlength: '200',
        placeholder: 'Or tell it what to change',
        'aria-label': 'What to change',
      });
      result.replaceChildren(
        h(
          'div',
          { class: 'card grid', id: 'bv-draft' },
          h('h2', null, 'Your draft'),
          p.basic ? hint(p.basic) : null,
          out,
          missingBox(p.missing),
          flags,
          h(
            'div',
            { class: 'row' },
            h('button', { class: 'btn sm', type: 'button', onclick: e => A.copy(p.text, e.target) }, 'Copy'),
            p.kind === 'post' && A.viewOn('post')
              ? h('a', { class: 'btn ghost sm', href: '#/post/say=1' }, '📷 Add a photo and post it')
              : null,
            p.basic && !heart ? copyForAi(() => ownAi(p.kind, p.notes, p.context)) : null,
            h(
              'button',
              {
                class: 'linkbtn',
                type: 'button',
                onclick: () => {
                  page = fresh();
                  A.route();
                },
              },
              'Start over',
            ),
          ),
          teach,
          p.basic || heart
            ? null
            : h(
                'div',
                { class: 'grid' },
                h('b', { class: 'small' }, 'Not quite?'),
                h(
                  'div',
                  { class: 'row' },
                  TWEAKS.map(t => h('button', { class: 'chip grey', type: 'button', onclick: () => run(t) }, t)),
                ),
                h(
                  'div',
                  { class: 'row' },
                  other,
                  h(
                    'button',
                    {
                      class: 'btn quiet sm',
                      type: 'button',
                      onclick: () => other.value.trim() && run(other.value.trim()),
                    },
                    'Try again',
                  ),
                ),
                p.tweak && isOwner() && chosen() && !(current().notes || []).includes(p.tweak)
                  ? h(
                      'button',
                      {
                        class: 'linkbtn small',
                        type: 'button',
                        onclick: e => {
                          if (remember(p.tweak)) {
                            e.target.remove();
                            toast('Added to your voice');
                          }
                        },
                      },
                      'Always do this: "' + p.tweak + '"',
                    )
                  : null,
              ),
        ),
      );
    }
    setKind();
    drawResult();
    v.append(form, result);
  }

  A.brandVoice = {
    chosen,
    button,
    flags: (text, kind) => (chosen() ? check(text, current(), kind || 'post') : []),
    // the app's own wording (`before`) stays until the owner has picked a voice
    arrived: (o, before) => (chosen() ? arrivedText(current(), Object.assign({ store: store() }, o)) : before),
    // the draft on #/write, for Make a post (#/post/say=1)
    written: () => (page && page.by === A.me() ? page.text : ''),
    guide: kind => guide(current(), kind || 'post', store()),
  };
  A.register({
    id: 'storeway',
    name: 'How your store talks',
    views: {
      brandvoice: {
        t: "Your store's voice",
        ic: '✍️',
        render: voiceView,
        area: 'settings',
        group: 'This store',
        min: 'manager',
      },
      write: {
        t: 'Write in your voice',
        ic: '✍️',
        render: writeView,
        area: 'grow',
        group: 'Get the word out',
        min: 'lead',
      },
    },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      brandvoice:
        'Pick the voice closest to you, add a few things you wrote, then fix anything that sounds off. Every change saves by itself.',
      write: 'Rough notes in, a draft out. Fix it until it sounds like you, then copy it. Nothing is sent from here.',
    });
})();
