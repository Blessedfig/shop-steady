// Run: node tools/bundle-pos.js [node_modules folder]
// Bundles every Shopify POS button (shopify-app/extensions/*/src/*.jsx) the way Shopify's CLI does (esbuild, Preact JSX),
// to catch a broken import or a typo before deploy. Needs esbuild, preact, @preact/signals and @shopify/ui-extensions
// installed in the given folder (CI: npm install --prefix /tmp/posb esbuild preact @preact/signals @shopify/ui-extensions@2026.10).
// It also checks that every <s-...> tag used is a real POS component in that version of @shopify/ui-extensions.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), NM = path.resolve(process.argv[2] || 'node_modules');
const esbuild = require(path.join(NM, 'esbuild'));
const COMP = path.join(NM, '@shopify/ui-extensions/build/ts/surfaces/point-of-sale/components');
const tags = new Set(fs.readdirSync(COMP).filter(f => f.endsWith('.d.ts')).map(f => (/tagName = ['"](s-[a-z-]+)['"]/.exec(fs.readFileSync(path.join(COMP, f), 'utf8')) || [])[1]).filter(Boolean));
(async () => {
  let bad = 0;
  const ext = path.join(ROOT, 'shopify-app', 'extensions');
  for (const e of fs.readdirSync(ext)) {
    const src = path.join(ext, e, 'src'); if (!fs.existsSync(src)) continue;
    for (const f of fs.readdirSync(src).filter(f => /\.jsx$/.test(f))) {
      const file = path.join(src, f), code = fs.readFileSync(file, 'utf8');
      const unknown = [...new Set((code.match(/<s-[a-z-]+/g) || []).map(t => t.slice(1)))].filter(t => !tags.has(t));
      if (unknown.length) { bad++; console.log('FAIL ' + e + '/' + f + ': not a POS component: ' + unknown.join(', ')); continue; }
      try {
        const r = await esbuild.build({ entryPoints: [file], bundle: true, write: false, format: 'esm', jsx: 'automatic', jsxImportSource: 'preact', nodePaths: [NM], logLevel: 'silent' });
        console.log('PASS ' + e + '/' + f + ' bundles (' + Math.round(r.outputFiles[0].contents.length / 1024) + ' KB)');
      } catch (err) { bad++; console.log('FAIL ' + e + '/' + f + ': ' + (err.errors || []).map(x => x.text).join('; ')); }
    }
  }
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
