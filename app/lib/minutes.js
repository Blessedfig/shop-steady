// Turns the words of a meeting into a short record: what was decided, who does what by when, what is still open.
// Plain rules, no AI, so it works offline and in a store that runs without AI. A person always checks the result.
// Used by app/meetings.js and tests/meetings-test.js. sort(words, people, today) -> {decided, todos, open, points}.
(function (root) {
  const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const plus = (day, n) => {
    const d = new Date(day + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return iso(d);
  };

  // "by Friday", "tomorrow", "Jan 6", "1/6" -> a date on or after today; '' when no day was said.
  function dueDate(line, today) {
    const s = line.toLowerCase();
    if (/\btomorrow\b/.test(s)) return plus(today, 1);
    if (/\b(today|tonight|by close)\b/.test(s)) return today;
    const now = new Date(today + 'T12:00:00');
    const on = (m, d) => {
      const x = new Date(now.getFullYear(), m, d, 12);
      if (x.getMonth() !== m || x.getDate() !== d) return '';
      if (iso(x) < today) x.setFullYear(x.getFullYear() + 1);
      return iso(x);
    };
    let m = s.match(
      /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:uary|ruary|ch|il|e|y|ust|t|tember|ober|ember)?\.? (\d{1,2})(?:st|nd|rd|th)?\b/,
    );
    if (m) return on(MONTHS.indexOf(m[1]), +m[2]);
    m = s.match(/\b(?:by|on|before|due) (\d{1,2})\/(\d{1,2})\b/);
    if (m) return on(+m[1] - 1, +m[2]);
    m = s.match(/\b(next )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
    if (m) return plus(today, (DAYS.indexOf(m[2]) - now.getDay() + 7) % 7 || 7);
    if (/\b(end of the week|this week)\b/.test(s)) return plus(today, (5 - now.getDay() + 7) % 7);
    return '';
  }

  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const DECIDED =
    /\b(we(?:'ve| have)? (?:all )?(?:decided|agreed)|(?:it's|that's|it is) (?:decided|settled)|decision:|decided:|let's go with|we're going with|we are going with|agreed:)/i;
  const OPEN = /\?$|\b(not sure|need to find out|don't know yet|still open|open question|figure out)\b/i;
  const TASK = /^(?:to[- ]?do|action(?: item)?|task)\s*[:,-]\s*/i;
  const WILL = "(?:will|'ll|is going to|are going to|needs? to|has to|have to|should|can you|could you|please|to)";

  function whoDoes(line, people) {
    for (const name of people) {
      const names = [...new Set([name, name.split(/\s+/)[0]])].map(esc).join('|');
      const does = new RegExp('(?:^|[\\s,.])(?:' + names + ")(?:,\\s*|\\s+|(?='))" + WILL + '\\b', 'i');
      if (does.test(line)) return name;
    }
    return '';
  }

  function sort(words, people, today) {
    people = (people || []).filter(Boolean);
    const out = { decided: [], todos: [], open: [], points: [] };
    const lines = String(words || '')
      .replace(/[\u2018\u2019]/g, "'")
      .split(/\n+|(?<=[.!?])\s+/)
      .map(x => x.trim().replace(/^[-*•]\s*/, ''))
      .filter(x => /[a-z0-9]{2}/i.test(x));
    for (const raw of lines) {
      const line = raw.charAt(0).toUpperCase() + raw.slice(1);
      const who = whoDoes(line, people);
      const task = TASK.test(line);
      const asked = who && /\b(can|could) you\b/i.test(line);
      if (task || (who && (asked || !/\?$/.test(line)))) {
        out.todos.push({
          t: line.replace(TASK, '').replace(/^./, c => c.toUpperCase()),
          who,
          due: dueDate(line, today),
        });
      } else if (DECIDED.test(line)) out.decided.push(line);
      else if (OPEN.test(line)) out.open.push(line);
      else if (/\b(I'll|I will|I'm going to)\b/i.test(line))
        out.todos.push({ t: line, who: '', due: dueDate(line, today) });
      else out.points.push(line);
    }
    return out;
  }

  const api = { sort, dueDate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SSMinutes = api;
})(typeof window !== 'undefined' ? window : globalThis);
