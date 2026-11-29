/* ---------- viewport: cut rings and the offset arrows while slicing ---------- */
const zRoot = new T.Group(); zRoot.name = 'BodyZones'; scene.add(zRoot);
const zMatOn = new T.MeshBasicMaterial({ color: 0x5cc9d5, depthTest: false, transparent: true, opacity: 0.9 });
const zMatEd = new T.MeshBasicMaterial({ color: 0xa193ff, depthTest: false, transparent: true, opacity: 1 });
const zArrowMat = new T.MeshBasicMaterial({ color: 0xa193ff, depthTest: false, transparent: true, opacity: 0.95 });
const zArrows = new T.Group();
{ const shaft = new T.Mesh(new T.CylinderGeometry(0.004, 0.004, 0.16, 10), zArrowMat);
  const up = new T.Mesh(new T.ConeGeometry(0.014, 0.034, 14), zArrowMat); up.position.y = 0.095;
  const dn = new T.Mesh(new T.ConeGeometry(0.014, 0.034, 14), zArrowMat); dn.position.y = -0.095; dn.rotation.x = Math.PI;
  const hit = new T.Mesh(new T.CylinderGeometry(0.024, 0.024, 0.24, 8), new T.MeshBasicMaterial({ visible: false }));
  [shaft, up, dn, hit].forEach(o => { o.renderOrder = 42; o.userData.zArrow = true; zArrows.add(o); }); }
function zRingMesh(cut, mat) {
  const b = cut.base, c = b.c.clone().addScaledVector(b.n, cut.d), P = S.B.pos;
  let pts, h;
  if (cut.loop) {
    pts = cut.loop.map(i => new T.Vector3(P[i*3], P[i*3+1], P[i*3+2]).addScaledVector(new T.Vector3(P[i*3], P[i*3+1], P[i*3+2]).sub(c).projectOnPlane(b.n).normalize(), 0.002));
    h = pts.map(p => { const d = p.clone().sub(c); return [d.length(), 0]; });
  } else {
    const sec = section(c, b.n, b.r, b.labels, b.side || 0); if (sec.pts.length < 8) return null;
    h = hull2(sec.pts); if (h.length < 3) return null;
    pts = h.map(([p, q]) => c.clone().addScaledVector(sec.u, p).addScaledVector(sec.v, q));
  }
  const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true, 'centripetal'), Math.max(48, pts.length * 3), 0.0035, 8, true), mat);
  m.renderOrder = 40; m.userData.c = c; m.userData.extent = Math.max(...h.map(([p, q]) => Math.hypot(p, q)));
  return m;
}
function zCutsOf(row) { const r = zRow(row), c = zCuts[r.cut]; return r.cut === 'arm' || r.cut === 'leg' ? [c[1], c[-1]] : [c]; }
function zBuildRings() {
  for (const o of [...zRoot.children]) { zRoot.remove(o); if (o !== zArrows) o.geometry && o.geometry.dispose(); }
  if (!zEdit || !zCuts) return;
  const shown = new Set();
  for (const r of ZROWS) if (S.zones.sliced[r.k] && r.k !== zEdit.row && zRow(zEdit.row).cut !== r.cut) zCutsOf(r.k).forEach(c => shown.add(c));
  for (const c of shown) { const m = zRingMesh(c, zMatOn); if (m) zRoot.add(m); }
  const ed = zCutsOf(zEdit.row).map(c => zRingMesh(c, zMatEd)).filter(Boolean);
  ed.forEach(m => zRoot.add(m));
  // arrows beside the first edited ring, along its normal
  const cut = zCutsOf(zEdit.row)[0], m0 = ed[0];
  if (m0) {
    const side = new T.Vector3(1, 0, 0); if (Math.abs(cut.base.n.x) > 0.8) side.set(0, 1, 0);
    side.sub(cut.base.n.clone().multiplyScalar(side.dot(cut.base.n))).normalize();
    if (zEdit.row === 'arms' || zEdit.row === 'legs') { const B = S.B, out = m0.userData.c.clone().sub(new T.Vector3(B.cx, m0.userData.c.y, B.cz)).projectOnPlane(cut.base.n);
      if (out.lengthSq() > 1e-6) side.copy(out.normalize()); else side.set(0, 0, 1); }
    zArrows.position.copy(m0.userData.c).addScaledVector(side, m0.userData.extent + 0.05);
    zArrows.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), cut.base.n);
    zRoot.add(zArrows);
  }
}

