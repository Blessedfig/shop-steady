// Downtown Stube: locked 3D blockout of the store building and Main Street (Christian, Dec 20 2026).
// Units are feet. x runs along Main Street (+x is to the RIGHT when you face our store from the street),
// y is up, z = 0 is our front wall and +z points out across the sidewalk and street.
// The painted outside sets (app/art/sets/set-street-*.webp) are painted FROM these renders, so the
// building, the sign, the street furniture and the shops across the street never drift.
export const COLORS = {
  brick: 0xa4513a, brickDark: 0x8a3f2c, brickLeft: 0x9a5a44, creamPaint: 0xe9dcc0, trimCream: 0xf3e8cf,
  pine: 0x1b4332, pineMid: 0x2d6a4f, mustard: 0xf2c14e, brandy: 0xa8461a, walnut: 0x7a4a2a,
  glass: 0x9fb7bf, glassLit: 0xf0cf8a, stone: 0xb9b2a6, street: 0x6f6a66, iron: 0x26302b, sky: 0xdfe8ec,
  leaf: 0x4f7a3a, berry: 0xb3262b, barrel: 0x9a6a3a, redAwning: 0x8e2f2a, stripe: 0xe9dcc0, blue: 0x3d5a73,
};

export function build(THREE) {
  const C = COLORS, scene = new THREE.Scene();
  scene.background = new THREE.Color(C.sky);
  const mats = {};
  const mat = c => mats[c] || (mats[c] = new THREE.MeshLambertMaterial({ color: c }));
  const line = new THREE.LineBasicMaterial({ color: 0x2a211c });
  const box = (x0, x1, y0, y1, z0, z1, c, edges = true) => {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    const m = new THREE.Mesh(g, mat(c)); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    scene.add(m);
    if (edges) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), line); e.position.copy(m.position); scene.add(e); }
    return m;
  };
  const cyl = (x, z, y0, y1, r, c, seg = 16) => {
    const g = new THREE.CylinderGeometry(r, r, y1 - y0, seg); const m = new THREE.Mesh(g, mat(c));
    m.position.set(x, (y0 + y1) / 2, z); scene.add(m); return m;
  };
  const sphere = (x, y, z, r, c) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat(c)); m.position.set(x, y, z); scene.add(m); return m; };
  const cone = (x, z, y0, h, r, c) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 16), mat(c)); m.position.set(x, y0 + h / 2, z); scene.add(m); return m; };

  // ---------- ground: sidewalks, curbs, Main Street ----------
  box(-120, 120, -0.2, 0, -60, 140, C.street, false);
  box(-120, 120, 0, 0.5, 0, 12, C.stone);                 // our sidewalk, 12 ft deep
  box(-120, 120, 0, 0.5, 52, 64, C.stone);                // sidewalk across the street
  for (let x = -120; x < 120; x += 6) box(x, x + 0.1, 0.5, 0.52, 0, 12, 0x9d968b, false); // sidewalk joints

  // ---------- OUR BUILDING (x -15..15): two-story red brick ----------
  box(-15, 15, 0, 30, -45, 0, C.brick);
  box(-15.4, 15.4, 29, 31, -45, 0.8, C.brickDark);         // corbelled brick cornice
  // upper floor: three arched windows with cream stone arches and green sills
  for (const x of [-9, 0, 9]) {
    box(x - 1.9, x + 1.9, 17, 23, 0, 0.15, C.glass);
    box(x - 2.2, x + 2.2, 23, 24.2, 0, 0.3, C.trimCream);  // stone arch head (blocked)
    box(x - 2.2, x + 2.2, 16.5, 17, 0, 0.6, C.pine);       // green sill
    box(x - 0.07, x + 0.07, 17, 23, 0.15, 0.2, C.trimCream); box(x - 1.9, x + 1.9, 19.9, 20.1, 0.15, 0.2, C.trimCream);
  }
  // storefront: green wood frame, two big multi-pane windows, centered green door with transom
  box(-14, 14, 0, 11, 0, 0.4, C.pine);
  for (const [a, b] of [[-13, -3.2], [3.2, 13]]) {
    box(a, b, 2.6, 10, 0.4, 0.5, C.glassLit);             // warm shop light through the glass
    for (let x = a + (b - a) / 3; x < b - 0.5; x += (b - a) / 3) box(x - 0.1, x + 0.1, 2.6, 10, 0.5, 0.6, C.pine);
    box(a, b, 7.6, 7.8, 0.5, 0.6, C.pine);                 // transom bar
    box(a, b, 0.5, 2.6, 0.4, 0.7, C.pineMid);              // bulkhead panel
    box(a + 0.6, b - 0.6, 1, 2.2, 0.7, 0.75, C.trimCream); // cream inset panel
  }
  box(-1.9, 1.9, 0.5, 8.3, 0.4, 0.55, C.pineMid);          // the green door
  box(-1.3, 1.3, 4.2, 7.8, 0.55, 0.6, C.glassLit);         // door glass
  box(-1.9, 1.9, 8.6, 10, 0.4, 0.55, C.glassLit);          // door transom
  sphere(1.4, 3.9, 0.7, 0.15, C.mustard);                  // brass knob
  // green scalloped awning across the whole storefront (projects 5 ft, slopes down)
  const aw = new THREE.Mesh(new THREE.BoxGeometry(29, 0.2, 5.4), mat(C.pine));
  aw.position.set(0, 10.6, 2.6); aw.rotation.x = 0.38; scene.add(aw);
  const awE = new THREE.LineSegments(new THREE.EdgesGeometry(aw.geometry), line); awE.position.copy(aw.position); awE.rotation.copy(aw.rotation); scene.add(awE);
  box(-14.5, 14.5, 8.6, 9.6, 5.0, 5.15, C.pine);           // valance
  for (let x = -14.5; x < 14.5; x += 1.45) { const s = new THREE.Mesh(new THREE.CircleGeometry(0.72, 16, Math.PI, Math.PI), mat(C.trimCream)); s.position.set(x + 0.72, 8.62, 5.17); scene.add(s); }
  for (const x of [-14.5, 14.5]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.6, 6), mat(C.iron)); arm.position.set(x, 10.1, 2.6); arm.rotation.x = Math.PI / 2 + 0.38; scene.add(arm); } // thin iron side arms
  // THE SIGN: a flat painted wooden sign board fixed to the brick ABOVE the awning (no bracket, no hanging sign)
  box(-7.5, 7.5, 12.4, 15.4, 0, 0.35, C.walnut);
  box(-7.1, 7.1, 12.75, 15.05, 0.35, 0.4, 0xc79a5c);       // board face (blank in every picture except the fig leaf)
  const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.9, 5), mat(C.pineMid)); leaf.position.set(-5.6, 13.9, 0.42); scene.add(leaf);
  for (const x of [-5, 0, 5]) { box(x - 0.08, x + 0.08, 15.4, 16.4, 0.1, 0.25, C.iron, false); box(x - 0.08, x + 0.08, 16.3, 16.45, 0.1, 1.1, C.iron, false); cone(x, 1.1, 15.7, 0.7, 0.45, C.pine); } // gooseneck lamps
  // street furniture in front of our store (fixed spots)
  box(-12, -6.5, 1.6, 1.8, 1.2, 2.8, C.pineMid); box(-12, -6.5, 1.8, 3.4, 1.0, 1.2, C.pineMid); // bench seat + back, under the LEFT window
  for (const x of [-11.6, -6.9]) box(x - 0.2, x + 0.2, 0.5, 1.6, 1.3, 2.7, C.iron, false);
  cyl(-3.6, 1.6, 0.5, 2.3, 1.0, C.barrel); cone(-3.6, 1.6, 2.3, 3.6, 1.1, C.pine); // whiskey-barrel planter + small spruce, LEFT of the door
  sphere(14.2, 2.0, 1.4, 1.6, C.leaf); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 14; i++) sphere(13 + rnd() * 2.5, 1.2 + rnd() * 2, 2 + rnd(), 0.15, C.berry); // berry bush at the RIGHT corner
  // lamp posts at the curb and the berry tree
  const lamp = (x, z) => { cyl(x, z, 0.5, 1.4, 0.5, C.iron); cyl(x, z, 1.4, 11, 0.18, C.iron); cyl(x, z, 11, 12.6, 0.55, C.glassLit); cone(x, z, 12.6, 0.7, 0.7, C.iron); };
  lamp(-16.5, 11); lamp(26, 11); lamp(-20, 53); lamp(28, 53); lamp(-68, 11); lamp(-68, 53); lamp(76, 11); lamp(76, 53);
  cyl(-30, 10.5, 0.5, 10, 0.45, C.walnut); for (const [dx, dy, dz, r] of [[0, 13.5, 0, 3.6], [-2.5, 12, 1, 2.8], [2.6, 12.3, -0.5, 2.9], [0.5, 15.5, 0.5, 2.6]]) sphere(-30 + dx, dy, 10.5 + dz, r, 0x7d8f6a); // mountain-ash tree at the curb, LEFT (red berries in winter)

  // ---------- NEIGHBORS on our side ----------
  box(-45, -15.2, 0, 26, -45, 0, C.brickLeft);             // left: older red-brown brick, two stories, lower
  box(-44, -16, 0, 11, 0, 0.4, C.walnut); box(-42, -27, 2.6, 9.5, 0.4, 0.5, C.glass); box(-25.5, -22.5, 0.5, 8.3, 0.4, 0.55, C.brandy); box(-21, -17.5, 2.6, 9.5, 0.4, 0.5, C.glass);
  const awL = new THREE.Mesh(new THREE.BoxGeometry(27, 0.2, 4.6), mat(C.redAwning)); awL.position.set(-30, 10.4, 2.2); awL.rotation.x = 0.38; scene.add(awL);
  for (const x of [-38, -30, -22]) box(x - 1.6, x + 1.6, 15, 21, 0, 0.15, C.glass);
  box(15.2, 40, 0, 33, -45, 0, C.creamPaint);               // right: cream-painted brick, taller, green trim
  box(15, 40.2, 31.5, 33.5, -45, 0.8, C.pine);
  box(16, 39, 0, 11, 0, 0.4, C.pine); box(18, 28, 2.6, 9.5, 0.4, 0.5, C.glass); box(29.5, 32.5, 0.5, 8.3, 0.4, 0.55, C.walnut); box(34, 37.5, 2.6, 9.5, 0.4, 0.5, C.glass);
  for (const x of [21, 27.5, 34]) { box(x - 1.6, x + 1.6, 16, 23, 0, 0.15, C.glass); box(x - 1.9, x + 1.9, 15.6, 16, 0, 0.5, C.pine); }
  box(-90, -45.2, 0, 24, -45, 0, C.brickDark); box(40.2, 90, 0, 27, -45, 0, C.brick);

  // ---------- ACROSS MAIN STREET (facades at z = 64, facing us) ----------
  const across = [
    { x0: -75, x1: -40, h: 27, c: C.brick, aw: C.pine },
    { x0: -40, x1: -15, h: 24, c: C.brickLeft, aw: C.redAwning },
    { x0: -15, x1: 15, h: 26, c: C.creamPaint, aw: C.trimCream, note: 'the storefront directly across from ours (tenants come and go)' },
    { x0: 15, x1: 45, h: 29, c: C.brick, aw: C.pine },
    { x0: 45, x1: 80, h: 25, c: C.brickDark, aw: C.blue },
  ];
  for (const b of across) {
    box(b.x0 + 0.2, b.x1 - 0.2, 0, b.h, 64, 100, b.c);
    box(b.x0 + 1, b.x1 - 1, 0, 11, 63.6, 64, C.walnut);
    const mx = (b.x0 + b.x1) / 2; box(b.x0 + 2.5, mx - 2.2, 2.6, 9.5, 63.5, 63.6, C.glass); box(mx - 1.5, mx + 1.5, 0.5, 8.3, 63.45, 63.6, C.pineMid); box(mx + 2.2, b.x1 - 2.5, 2.6, 9.5, 63.5, 63.6, C.glass);
    const a = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0 - 2, 0.2, 4.6), mat(b.aw)); a.position.set((b.x0 + b.x1) / 2, 10.4, 61.8); a.rotation.x = -0.38; scene.add(a);
    const n = Math.floor((b.x1 - b.x0) / 9); for (let i = 0; i < n; i++) { const x = b.x0 + (i + 0.5) * (b.x1 - b.x0) / n; box(x - 1.6, x + 1.6, 15, 21, 63.85, 64, C.glass); }
  }

  // ---------- light ----------
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f73, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(-40, 60, 80); scene.add(sun);
  return scene;
}

// Locked camera angles. `eye` and `look` are in feet; fov is vertical, in degrees.
export const CAMERAS = {
  E:  { title: 'E: our storefront, from the curb', eye: [0, 6, 36], look: [0, 13.5, 0], fov: 50 },
  E2: { title: 'E2: our storefront at an angle, from the street on the left', eye: [-13, 5.5, 22], look: [3, 9, 0], fov: 50 },
  F:  { title: 'F: from our door, looking across Main Street', eye: [0, 5.5, 3], look: [0, 12, 64], fov: 50 },
  G:  { title: 'G: our block, from the sidewalk across the street', eye: [6, 6, 58], look: [0, 12, 0], fov: 50 },
};
