// Run: node tests/site-pages-test.js   (no browser needed)
// The public pages stay one site: same header and footer everywhere, a title and description each, the shared
// stylesheet, no dead links inside the site, and none of the labels we stopped using.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGES = ['index', 'features', 'comics', 'know-how', 'why-downtown', 'ripple', 'get-app', 'security', 'privacy', 'terms', 'accessibility', '404'];
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
// The 404 page is shown at any depth, so its links start with /shop-steady/. Read them the same way as the others.
const plain = s => s.replace(/"\/shop-steady\//g, '"./').replace(/ aria-current="page"/g, '').replace(/"\.\//g, '"').replace(/href=""/g, 'href="./"').replace(/\s+/g, ' ');
const part = (s, tag) => (s.match(new RegExp('<' + tag + '[\\s\\S]*?</' + tag.split(' ')[0] + '>')) || [''])[0];

const home = plain(read('index.html')), head0 = part(home, 'header class="top"'), foot0 = part(home, 'footer');
ok(/Features/.test(head0) && /Try the demo/.test(head0) && /Privacy/.test(foot0), 'home has the header and footer');
for (const p of PAGES) {
  const raw = read(p + '.html'), s = plain(raw), bad = [];
  if (part(s, 'header class="top"') !== head0) bad.push('header differs from the home page');
  if (part(s, 'footer') !== foot0) bad.push('footer differs from the home page');
  if (!/<title>[^<]{8,70}<\/title>/.test(raw)) bad.push('title missing or too long');
  if (!/<meta name="description" content="[^"]{20,220}"/.test(raw)) bad.push('description missing or too long');
  if (!/href="(\/shop-steady\/)?site\.css"/.test(raw)) bad.push('no site.css');
  if ((raw.match(/<h1/g) || []).length !== 1) bad.push('needs exactly one h1');
  if (/In testing</.test(raw)) bad.push('old "In testing" label');
  for (const [, link] of raw.matchAll(/(?:href|src|poster)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|data:)/.test(link)) continue;
    const [file, hash] = link.replace(/^\/shop-steady\//, './').replace(/\?[^#]*/, '').split('#');
    let f = file === '' ? p + '.html' : file.replace(/^\.\//, '') || 'index.html';
    if (f.endsWith('/')) f += 'index.html';
    if (!fs.existsSync(path.join(ROOT, f))) bad.push('dead link ' + link);
    else if (hash && !hash.startsWith('/') && !read(f).includes('id="' + hash + '"')) bad.push('no such part ' + link);
  }
  ok(!bad.length, p + (bad.length ? ': ' + [...new Set(bad)].join('; ') : ': header, footer, title, links'));
}
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
