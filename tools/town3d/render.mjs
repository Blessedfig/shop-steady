// Render the locked town cameras to app/art/sets/town/*.png.
// Needs three.js once: `npm i --no-save --prefix tools/town3d three@0.170.0` (Playwright + Chromium are preinstalled).
// Usage: node tools/town3d/render.mjs [E E2 F G PLAN]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const out = path.join(here, '../../app/art/sets/town');
fs.mkdirSync(out, { recursive: true });
const threeFile = [path.join(here, 'node_modules/three/build/three.module.js'), '/tmp/town/node_modules/three/build/three.module.js'].find(f => fs.existsSync(f));
if (!threeFile) { console.error('three.js missing: npm i --no-save --prefix tools/town3d three@0.170.0'); process.exit(1); }
const want = process.argv.slice(2).length ? process.argv.slice(2) : ['E', 'E2', 'F', 'G', 'PLAN'];
const html = `<!doctype html><html><body style="margin:0"><canvas id=c width=1536 height=1024></canvas>
<script type=importmap>{"imports":{"three":"http://town.local/three.js"}}</script>
<script type=module>
import * as THREE from 'three'; import { build, CAMERAS } from 'http://town.local/scene.js';
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
r.setSize(1536, 1024, false);
const scene = build(THREE);
window.shot = name => {
  let cam;
  if (name === 'PLAN') { cam = new THREE.OrthographicCamera(-67.5, 67.5, 45, -45, 1, 400); cam.position.set(0, 200, 27); cam.up.set(0, 0, 1); cam.lookAt(0, 0, 27); }
  else { const c = CAMERAS[name]; cam = new THREE.PerspectiveCamera(c.fov, 1.5, 0.5, 600); cam.position.set(...c.eye); cam.lookAt(...c.look); }
  r.render(scene, cam); return r.domElement.toDataURL('image/png');
};
window.ready = true;
</script></body></html>`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.route('http://town.local/**', route => {
  const u = new URL(route.request().url()).pathname;
  const body = u === '/three.js' ? fs.readFileSync(threeFile) : u === '/scene.js' ? fs.readFileSync(path.join(here, 'scene.js')) : html;
  route.fulfill({ body, contentType: u.endsWith('.js') ? 'text/javascript' : 'text/html' });
});
page.on('console', m => console.log('page:', m.text()));
page.on('pageerror', e => console.log('error:', e.message));
await page.goto('http://town.local/index.html');
try { await page.waitForFunction(() => window.ready, null, { timeout: 20000 }); } catch (e) { console.log(await page.content()); throw e; }
for (const n of want) {
  const data = await page.evaluate(n => window.shot(n), n);
  fs.writeFileSync(path.join(out, `cam-${n}.png`), Buffer.from(data.split(',')[1], 'base64'));
  console.log('wrote', `cam-${n}.png`);
}
await browser.close();
