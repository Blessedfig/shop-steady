// What a person can see: headings, short text, toasts, and every visible control numbered.
module.exports = function look(page, full){
  return page.evaluate(full => {
    const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[hidden]'); };
    const onScreen = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
    document.querySelectorAll('[data-pt]').forEach(e => e.removeAttribute('data-pt'));
    const lines = []; let k = 0;
    const label = el => {
      if (el.labels && el.labels[0]) return el.labels[0].innerText.trim();
      const l = el.closest('label'); if (l) return l.innerText.trim();
      return el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('title') || el.name || '';
    };
    const ctrls = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), textarea, select, [role=button], summary, [onclick], [tabindex="0"]')].filter(vis);
    // Fixw30 (anchor 18): the app can redraw the screen between a look and the next command (a sync landing). A person
    // just taps the same box in its new copy; the driver used to say "No item N" and bots reported typing "lost".
    // Each number keeps what it was (kind, label, which one of that label), so the same control is found again.
    const words = x => (/^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) ? label(x) : (x.innerText || x.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()).slice(0, 80);
    const sigOf = (el, list) => { const w = words(el); return el.tagName + '|' + (el.type || '') + '|' + w + '#' + list.filter(x => x.tagName === el.tagName && x.type === el.type && words(x) === w).indexOf(el); };
    const CTRL = 'a[href], button, input:not([type=hidden]), textarea, select, [role=button], summary, [onclick], [tabindex="0"]';
    window.__ptSig = {}; window.__ptFind = sig => { const all = [...document.querySelectorAll(CTRL)].filter(vis); return all.find(x => sigOf(x, all) === sig) || null; };
    const seen = new Set();
    for (const el of ctrls){
      if (seen.has(el)) continue; seen.add(el);
      if (!full && !onScreen(el)) continue;
      // inside a closed <details> it isn't shown (round 8 bots read those as wordless buttons)
      { const dt = el.closest('details:not([open])'); if (dt && !el.closest('summary')) continue; }
      if (!el.getClientRects().length) continue;
      const tag = el.tagName.toLowerCase(); k++; el.setAttribute('data-pt', k); window.__ptSig[k] = sigOf(el, ctrls);
      let d;
      if (tag === 'input' || tag === 'textarea'){
        const t = el.type || 'text';
        if (t === 'checkbox' || t === 'radio') d = `[${t}${el.checked ? ' ✓' : ''}] ${label(el).slice(0, 90)}`;
        else if (t === 'file') d = `[file picker] ${label(el).slice(0, 80)}`;
        else d = `[${tag === 'textarea' ? 'text box' : t + ' field'}] ${label(el).slice(0, 80)}${el.value ? ' = "' + el.value.slice(0, 120) + '"' : ''}`;
      } else if (tag === 'select'){
        d = `[dropdown] ${label(el).slice(0, 60)} = "${(el.selectedOptions[0] || {}).text || ''}" options: ${[...el.options].slice(0, 12).map(o => o.text.trim()).join(' | ')}`;
      } else {
        const tx = (el.innerText || el.getAttribute('aria-label') || el.title || '').replace(/\s+/g, ' ').trim();
        d = `[${tag === 'a' ? 'link' : 'button'}${el.disabled ? ', greyed out' : ''}] ${tx.slice(0, 90) || '(no words: ' + (el.className || tag) + ')'}`;
      }
      lines.push(`  ${k}. ${d}`);
    }
    // fixw40 (r09, r11): the top bar's Store / View as / Help dropdowns sit under ☰ Menu on a phone, so bots never saw
    // them. Listed last (numbers above stay the same), with where they are; "choose" opens the menu first.
    for (const el of document.querySelectorAll('header select')){
      if (el.hasAttribute('data-pt')) continue;
      const lb = el.closest('label'); if (lb && (lb.hidden || getComputedStyle(lb).display === 'none')) continue;
      if (!el.options.length) continue;
      k++; el.setAttribute('data-pt', k);
      lines.push(`  ${k}. [dropdown${vis(el) ? '' : ', under ☰ Menu'}] ${(el.getAttribute('aria-label') || label(el)).slice(0, 60)} = "${(el.selectedOptions[0] || {}).text || ''}" options: ${[...el.options].slice(0, 12).map(o => o.text.trim()).join(' | ')}`);
    }
    const text = [];
    const main = document.querySelector('#app:not([hidden])') || document.body;
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT);
    let node; const took = new Set();
    while ((node = walker.nextNode())){
      // fixw40: LEGEND too (quiz questions are legends); words inside a closed <details> are not shown, only its summary
      if (!/^(H1|H2|H3|H4|P|LI|SPAN|DIV|SMALL|STRONG|B|EM|TD|TH|SUMMARY|LABEL|LEGEND|FIGCAPTION|BLOCKQUOTE)$/.test(node.tagName)) continue;
      if (!vis(node) || (!full && !onScreen(node))) continue;
      { const dt = node.closest('details:not([open])'); if (dt && !node.closest('summary')) continue; }
      const own = [...node.childNodes].filter(c => c.nodeType === 3).map(c => c.textContent).join(' ').replace(/\s+/g, ' ').trim();
      if (!own || own.length < 2 || took.has(own)) continue; took.add(own);
      const pre = /^H[1-4]$/.test(node.tagName) ? '# ' : '';
      text.push(pre + own.slice(0, 220));
    }
    const toasts = [...document.querySelectorAll('.toast, [role=status], [role=alert]')].filter(vis).map(t => t.innerText.trim()).filter(Boolean);
    const sc = document.scrollingElement;
    return [`Screen: ${document.title}  (scrolled ${Math.round(sc.scrollTop)} of ${Math.max(0, sc.scrollHeight - innerHeight)}px${full ? ', whole page' : ', visible part only'})`,
      toasts.length ? 'Messages popping up: ' + toasts.join(' / ') : '',
      'Words on screen:', ...text.slice(0, full ? 400 : 120).map(t => '  ' + t),
      'Things you can tap or type in:', ...lines].filter(Boolean).join('\n');
  }, !!full);
};
