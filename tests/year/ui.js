// Plain hands for the year script: open a screen, fill boxes by the words next to them, press buttons by their words,
// the way a person reads the page. Runs inside the page, so a whole form takes a tenth of a second.
const inPage = () => {
  const vis = e => e.getClientRects().length > 0 && !e.closest('[hidden]'), clean = s => String(s || '').replace(/\s+/g, ' ').trim();
  const label = e => clean((e.labels && e.labels[0] && e.labels[0].innerText) || (e.closest('label') || {}).innerText || e.getAttribute('aria-label') || e.placeholder || e.name);
  const nap = ms => new Promise(r => setTimeout(r, ms));
  window.__ui = {
    nap, vis,
    async go(hash){ if (location.hash === hash) SSApp.route(); else location.hash = hash; await nap(60); },
    box(words, n = 0){ const L = [...document.querySelectorAll('main input:not([type=hidden]), main textarea, main select')].filter(vis).filter(e => words instanceof RegExp ? words.test(label(e)) : label(e).startsWith(words)); return L[n] || null; },
    fill(words, v, n){ const e = this.box(words, n); if (!e) throw new Error('no box "' + words + '"');
      if (e.type === 'checkbox' || e.type === 'radio'){ if (e.checked !== !!v) e.click(); return; }
      if (e.tagName === 'SELECT'){ const o = [...e.options].find(o => o.text.trim().startsWith(v) || o.value === v); if (!o) throw new Error('no choice "' + v + '" in "' + words + '": ' + [...e.options].map(x => x.text).join('|').slice(0, 150)); e.value = o.value; }
      else e.value = v; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); },
    btn(words, root){ const f = e => { const t = clean(e.innerText) || clean(e.getAttribute('aria-label')); return words instanceof RegExp ? words.test(t) : t === words || t.startsWith(words); };
      const L = [...(root || document.querySelector('main')).querySelectorAll('button, a.btn, summary, [role=button]')].filter(e => vis(e) && !e.disabled); return L.find(e => clean(e.innerText) === words) || L.find(f) || null; },
    async press(words, root, soft){ const b = this.btn(words, root); if (!b){ if (soft) return false; throw new Error('no button "' + words + '" on ' + location.hash + '; has: ' + [...document.querySelectorAll('main button')].filter(vis).map(x => clean(x.innerText)).join(' | ').slice(0, 400)); } b.click(); await nap(40); return true; },
    text(){ return clean(document.querySelector('main').innerText); },
    toast(){ return [...document.querySelectorAll('.toast, #toast')].map(x => clean(x.innerText)).filter(Boolean).join(' / '); },
    async send(){ for (let i = 0; i < 4 && SSApp.sync.waiting(); i++) await SSApp.sync.push(); return SSApp.sync.waiting(); }
  };
};
// do(page, async (u, arg) => {...}, arg): one errand on one device. Returns what it returns; failures carry the screen's words.
async function errand(page, fn, arg){ await page.evaluate(`window.__ui || (${inPage})()`);
  return page.evaluate(`(async arg => { const u = window.__ui; return (${fn})(u, arg); })(${JSON.stringify(arg === undefined ? null : arg)})`); }
module.exports = {errand};
