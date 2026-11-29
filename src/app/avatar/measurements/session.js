/* ---------- session ---------- */
const tapeRoot = new T.Group(); tapeRoot.name = 'Tapes'; scene.add(tapeRoot);
const tapeBandMat = new T.MeshBasicMaterial({ color: 0x8f7cf8, transparent: true, opacity: 0.38, side: T.DoubleSide, depthWrite: false });
const tapeBandOn = new T.MeshBasicMaterial({ color: 0xa193ff, transparent: true, opacity: 0.6, side: T.DoubleSide, depthWrite: false });
const tapeRimMat = new T.MeshBasicMaterial({ color: 0xb4a8ff, transparent: true, opacity: 0.9 });
const tapeLoopMat = new T.MeshBasicMaterial({ color: 0x5cc9d5, depthTest: false, transparent: true, opacity: 0.95 });
const tapeLoopDim = new T.MeshBasicMaterial({ color: 0x5cc9d5, depthTest: false, transparent: true, opacity: 0.45 });
const tapeGizmo = new T.Group();
for (const [ax, col] of [['x', 0xff5c7a], ['y', 0x56d49a], ['z', 0x5c9dff]]) {
  const mat = new T.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.95 });
  const g = new T.Group();
  const shaft = new T.Mesh(new T.CylinderGeometry(0.004, 0.004, 0.13, 10), mat); shaft.position.y = 0.065;
  const cone = new T.Mesh(new T.ConeGeometry(0.014, 0.035, 14), mat); cone.position.y = 0.145;
  const hit = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.17, 8), new T.MeshBasicMaterial({ visible: false })); hit.position.y = 0.085;
  [shaft, cone, hit].forEach(m => { m.userData.axis = ax; m.renderOrder = 41; g.add(m); });
  if (ax === 'x') g.rotation.z = -Math.PI / 2; if (ax === 'z') g.rotation.x = Math.PI / 2;
  tapeGizmo.add(g);
}
function clearTapes() { for (const c of [...tapeRoot.children]) { tapeRoot.remove(c); if (c !== tapeGizmo) c.traverse(o => o.geometry && o.geometry.dispose()); } }
function buildTapes() {
  const L = S.mLive; clearTapes(); if (!L) return;
  L.list.forEach((t, i) => {
    const on = i === L.active, g = new T.Group(); g.userData.tape = t.k;
    g.position.copy(t.c); g.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), t.n);
    const loopMat = on ? tapeLoopMat : tapeLoopDim;
    if (t.k === 'inseam') {
      const disc = new T.Mesh(new T.CircleGeometry(0.07, 48), on ? tapeBandOn : tapeBandMat); disc.rotation.x = -Math.PI / 2; disc.userData.tape = t.k; g.add(disc);
      const len = Math.max(0.01, t.c.y - S.B.minY);
      const line = new T.Mesh(new T.CylinderGeometry(0.0025, 0.0025, len, 8), loopMat); line.position.y = -len / 2; line.renderOrder = 39; g.add(line);
    } else if (t.conformed && t.hull) {
      const inv = g.quaternion.clone().invert();
      const pts = t.hull.map(p => p.clone().sub(t.c).applyQuaternion(inv));
      const tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true, 'centripetal'), Math.max(48, pts.length * 3), 0.0035, 8, true), loopMat); tube.renderOrder = 39; g.add(tube);
      const band = new T.BufferGeometry(), pos = [], idx = [], n = pts.length, hh = 0.02;
      pts.forEach(p => pos.push(p.x, -hh, p.z, p.x, hh, p.z));
      for (let q = 0; q < n; q++) { const a = q * 2, b = ((q + 1) % n) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      band.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); band.setIndex(idx);
      const bm = new T.Mesh(band, on ? tapeBandOn : tapeBandMat); bm.userData.tape = t.k; g.add(bm);
    } else {
      const hh = MIRROR[t.k] ? 0.035 : 0.05;
      const band = new T.Mesh(new T.CylinderGeometry(t.r, t.r, hh, 64, 1, true), on ? tapeBandOn : tapeBandMat); band.userData.tape = t.k; g.add(band);
      const loop = new T.Mesh(new T.TorusGeometry(t.r, 0.0035, 8, 80), loopMat); loop.rotation.x = Math.PI / 2; loop.renderOrder = 39; g.add(loop);
      for (const s of [-1, 1]) { const rim = new T.Mesh(new T.TorusGeometry(t.r, 0.0016, 6, 80), tapeRimMat); rim.rotation.x = Math.PI / 2; rim.position.y = s * hh / 2; g.add(rim); }
    }
    tapeRoot.add(g);
  });
  tapeGizmo.position.copy(L.list[L.active].c); tapeRoot.add(tapeGizmo);
}
function startTapes(focus) {
  if (!S.B || S.busy || S.fitting || S.sculpting || S.mLive) return;
  if (typeof zEdit !== 'undefined' && zEdit) zCancel(true);
  S.measuring = true; restPose();
  const keys = ['chest', 'waist', 'hips', 'inseam', 'armL', 'armR', 'legL', 'legR'];
  const list = keys.map(k => {
    const sv = S.meas[k] && S.meas[k].ring;
    if (sv && sv.c) return { k, c: new T.Vector3().fromArray(sv.c), n: new T.Vector3().fromArray(sv.n), r: sv.r, conformed: false, v: null };
    if (sv && sv.x !== undefined) return { k, c: new T.Vector3(sv.x, sv.y, sv.z), n: new T.Vector3(0, 1, 0), r: sv.r, conformed: false, v: null };
    return Object.assign(defaultTape(k), { conformed: false, v: null });
  });
  S.mLive = { list, active: Math.max(0, keys.indexOf(focus)), sym: true };
  buildTapes(); applyView(); renderMeasure(); openSec('avatarSec');
}
function endTapes() {
  S.mLive = null; S.measuring = false; clearTapes(); tDrag = null; controls.enabled = true;
  setPose(S.pose); applyView(); renderMeasure();
}
function conformAll(report) {
  const L = S.mLive; if (!L) return false;
  const bad = [];
  for (const t of L.list) if (!conformOne(t)) bad.push(TAPES[t.k].label);
  buildTapes(); renderSession();
  if (bad.length && report) toast(`Could not wrap ${bad.join(', ')}. Move ${bad.length > 1 ? 'those rings' : 'that ring'} onto the body or make ${bad.length > 1 ? 'them' : 'it'} larger.`);
  return !bad.length;
}
function conformSelected() {
  const L = S.mLive; if (!L) return;
  const t = L.list[L.active], set = [t];
  if (L.sym && MIRROR[t.k]) { const m = tapeByKey(MIRROR[t.k]); if (m) set.push(m); }
  const bad = set.filter(x => !conformOne(x)).map(x => TAPES[x.k].label);
  buildTapes(); renderSession();
  if (bad.length) toast(`Could not wrap ${bad.join(' and ')}. Move the ring onto the body or make it larger.`);
}
function finishTapes() {
  const L = S.mLive; if (!L) return;
  for (const t of L.list) if (!t.conformed) conformOne(t);
  let saved = 0;
  for (const t of L.list) if (t.conformed) { S.meas[t.k] = { v: Math.round(t.v * 10) / 10, ring: { c: t.c.toArray(), n: t.n.toArray(), r: t.r } }; saved++; }
  saveMeasures(); endTapes(); zRefresh();
  toast(`Saved ${saved} measurement${saved === 1 ? '' : 's'}`);
}
// picking rings and dragging the gizmo
let tDrag = null;
function axisParam(O, d) {
  const ro = ray.ray.origin, rd = ray.ray.direction, w0 = O.clone().sub(ro);
  const b = d.dot(rd), dd = d.dot(w0), e = rd.dot(w0), den = 1 - b * b;
  return Math.abs(den) < 1e-6 ? 0 : (b * e - dd) / den;
}
stage.addEventListener('pointerdown', ev => {
  if (!S.mLive || ev.target !== canvas || ev.button !== 0) return;
  setRay(ev);
  const gh = ray.intersectObjects(tapeGizmo.children.flatMap(g => g.children), false)[0];
  if (gh) {
    ev.preventDefault(); controls.enabled = false;
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
    const ax = gh.object.userData.axis, d = new T.Vector3(ax === 'x' ? 1 : 0, ax === 'y' ? 1 : 0, ax === 'z' ? 1 : 0);
    const t = S.mLive.list[S.mLive.active];
    tDrag = { d, O: t.c.clone(), t0: axisParam(t.c.clone(), d), start: t.c.clone() };
    return;
  }
  const rh = ray.intersectObjects(tapeRoot.children.filter(c => c !== tapeGizmo), true).find(h => h.object.userData.tape);
  if (rh) { ev.preventDefault(); selectTape(rh.object.userData.tape); }
}, true);
stage.addEventListener('pointermove', ev => {
  if (!tDrag || !S.mLive) return;
  setRay(ev);
  const t = S.mLive.list[S.mLive.active], p = tDrag.start.clone().addScaledVector(tDrag.d, axisParam(tDrag.O, tDrag.d) - tDrag.t0);
  t.c.copy(p); unconform(t);
  if (S.mLive.sym) mirrorFrom(t);
  buildTapes();
}, true);
window.addEventListener('pointerup', () => { if (tDrag) { tDrag = null; controls.enabled = true; if (S.mLive) renderSession(); } });
window.addEventListener('keydown', ev => { if (S.mLive && ev.key === 'Escape' && !/INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) endTapes(); });
function endTape() { endTapes(); } // kept for older callers

