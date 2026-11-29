/* ---------- direction arrows: cyan wind, amber gravity, drag the ball at the tip ---------- */
const CL_LEN = 0.22;
function clArrows(on) {
  if (!on) {
    if (CLA) CLA.forEach(a => { scene.remove(a.g); a.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); });
    CLA = null; clDrag = null; return;
  }
  if (!CLA) {
    const mk = (col, key) => {
      const g = new T.Group(), arrow = new T.ArrowHelper(new T.Vector3(0, -1, 0), new T.Vector3(), CL_LEN, col, 0.06, 0.04);
      const h = new T.Mesh(new T.SphereGeometry(0.024, 16, 12), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, depthTest: false }));
      [arrow.line.material, arrow.cone.material].forEach(m => { m.depthTest = false; m.transparent = true; });
      arrow.line.renderOrder = arrow.cone.renderOrder = h.renderOrder = 40; g.add(arrow, h); scene.add(g);
      return { g, arrow, h, key, c: new T.Vector3() };
    };
    CLA = [mk(0x5cc9d5, 'wDir'), mk(0xf2b84b, 'gDir')];
  }
  clArrowsPlace();
}
function clArrowsPlace() {
  if (!CLA || !K || !K.clBox) return;
  const P = clothOf(K.e).p, b = K.clBox;
  for (const a of CLA) {
    const d = new T.Vector3().fromArray(clNorm(P[a.key]));
    a.c.set(a.key === 'wDir' ? b.max.x + 0.3 : b.min.x - 0.3, b.cy, b.cz);
    a.arrow.position.copy(a.c).addScaledVector(d, -CL_LEN / 2); a.arrow.setDirection(d);
    a.h.position.copy(a.c).addScaledVector(d, CL_LEN / 2);
    const on = a.key === 'wDir' ? P.wind > 0 : P.gravity > 0;
    a.arrow.line.material.opacity = a.arrow.cone.material.opacity = on ? 1 : 0.35;
    a.g.updateMatrixWorld(true);
  }
}
const clHead = P => { const d = clNorm(P.wDir); return Math.round(((Math.atan2(d[0], d[2]) * 180 / Math.PI) + 360) % 360); };
window.addEventListener('pointerdown', ev => {
  if (!K || !K.clothMode || !CLA || ev.target !== canvas || ev.button !== 0) return;
  setRay(ev); const hit = ray.intersectObjects(CLA.flatMap(a => [a.h, a.arrow.cone]), false)[0]; if (!hit) return;
  const a = CLA.find(x => x.h === hit.object || x.arrow.cone === hit.object); if (!a) return;
  const n = new T.Vector3(); camera.getWorldDirection(n);
  clDrag = { a, plane: new T.Plane().setFromNormalAndCoplanarPoint(n, a.c) };
  ev.preventDefault(); ev.stopPropagation(); controls.enabled = false;
  try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
}, true);
window.addEventListener('pointermove', ev => {
  if (!clDrag || !K) return; ev.stopPropagation();
  setRay(ev); const P1 = new T.Vector3(); if (!ray.ray.intersectPlane(clDrag.plane, P1)) return;
  const d = P1.sub(clDrag.a.c); if (d.lengthSq() < 1e-6) return; d.normalize();
  const P = clothOf(K.e).p; P[clDrag.a.key] = [d.x, d.y, d.z]; clArrowsPlace();
  if (clDrag.a.key === 'wDir') { const el = $('#br-wHead'), o = $('#bo-wHead'), v = clHead(P); if (el) el.value = v; if (o) o.textContent = `${v}°`; }
}, true);
window.addEventListener('pointerup', () => { if (!clDrag) return; const k = clDrag.a.key; clDrag = null; controls.enabled = true; status(k === 'wDir' ? 'Wind direction set' : 'Gravity direction set'); }, true);

