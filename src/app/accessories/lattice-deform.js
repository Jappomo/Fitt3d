/* ---------- Lattice deform ---------- */
function startLattice(e) {
  if (!isAcc(e) || !e.mesh) return;
  enterAccMode(e, 'latt');
  const A = accOf(e); if (!A.latt) A.latt = { n: [3, 3, 3], d: new Float32Array(27 * 3) };
  AM.mirror = true; AM.sel = -1;
  gizmo(); buildLattice(); renderSculptBox();
  if (TC) { TC.setMode('translate'); TC.visible = false; TC.enabled = true; }
  status('Click a lattice point, then drag it');
}
function lattFrame() {
  // lattice box in placed space (before the gizmo transform), shown through that transform.
  // A low-poly cage of the undeformed shape is kept for the live preview while dragging.
  const e = AM.e, src = e.custom, M = placeMatrix(src);
  const geos = src.parts.map(p => { const g = p.geo.clone(); g.applyMatrix4(M); return g; });
  const box = lattBox(geos);
  if (!AM.pc) {
    const { PB, NB } = posedBody(), body = { PB, NB, fine: buildHash(PB, S.B.n, 0.025), coarse: buildHash(PB, S.B.n, 0.15) };
    const px = buildProxy(geos.map(g => weldGeo(g)), ACC_CAGE, body);
    AM.pc = { P: px.P.slice(), topo: px.topo };
  }
  geos.forEach(g => g.dispose());
  return box;
}
function showCagePreview(on) {
  if (!AM.pc) return;
  if (!AM.cagePrev) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(AM.pc.P.length), 3)); g.setIndex(new T.BufferAttribute(AM.pc.topo.tris, 1));
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xcfd6e2, roughness: 0.9, metalness: 0, transparent: true, opacity: 0.85, side: T.DoubleSide }));
    m.add(new T.LineSegments(new T.WireframeGeometry(g), new T.LineBasicMaterial({ color: 0x5cc9d5, transparent: true, opacity: 0.35 })));
    AM.cagePrev = m; scene.add(m);
  }
  AM.cagePrev.visible = on; if (AM.clone) AM.clone.visible = !on;
  if (on) updateCagePreview();
}
function updateCagePreview() {
  const m = AM.cagePrev; if (!m) return;
  const A = accOf(AM.e), pos = m.geometry.attributes.position, P = AM.pc.P, n = P.length / 3;
  latticePoints(P, n, AM.box, A.latt, pos.array);
  if (A.xform) { const X = new T.Matrix4().fromArray(A.xform), v = new T.Vector3(); for (let i = 0; i < n; i++) { v.fromArray(pos.array, i * 3).applyMatrix4(X); v.toArray(pos.array, i * 3); } }
  pos.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.computeBoundingSphere();
  const wf = m.children[0]; wf.geometry.dispose(); wf.geometry = new T.WireframeGeometry(m.geometry);
}
function buildLattice() {
  if (AM.clone) scene.remove(AM.clone);
  while (accRoot.children.length) { const c = accRoot.children.pop(); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  const e = AM.e, A = accOf(e), L = A.latt, n = lattN(L), box = lattFrame();
  AM.box = box;
  const cl = staticClone(e); scene.add(cl); AM.clone = cl; e.mesh.visible = false;
  const frame = new T.Group(); if (A.xform) { frame.matrixAutoUpdate = false; frame.matrix.fromArray(A.xform); }
  accRoot.add(frame); AM.frame = frame;
  AM.pts = [];
  const r = Math.max(0.006, box.getSize(new T.Vector3()).length() * 0.012);
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    const idx = (i * n[1] + j) * n[2] + k, p = lattRest(box, n, i, j, k);
    const s = new T.Mesh(new T.SphereGeometry(r, 12, 8), new T.MeshBasicMaterial({ color: idx === AM.sel ? 0xffd166 : 0x5cc9d5, depthTest: false }));
    s.position.set(p.x + L.d[idx*3], p.y + L.d[idx*3+1], p.z + L.d[idx*3+2]); s.renderOrder = 62; s.userData = { idx, ijk: [i, j, k], rest: p };
    frame.add(s); AM.pts.push(s);
  }
  const lines = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: 0x8f7cf8, transparent: true, opacity: 0.8, depthTest: false }));
  lines.renderOrder = 61; frame.add(lines); AM.lines = lines; drawLatticeLines();
  AM.onChange = () => {
    const s = AM.pts[AM.sel]; if (!s) return;
    const [i, j, k] = s.userData.ijk, idx = s.userData.idx, d = L.d;
    d[idx*3] = s.position.x - s.userData.rest.x; d[idx*3+1] = s.position.y - s.userData.rest.y; d[idx*3+2] = s.position.z - s.userData.rest.z;
    if (AM.mirror) { const mi = n[0] - 1 - i; if (mi !== i) { const o = (mi * n[1] + j) * n[2] + k, ms = AM.pts[o];
      d[o*3] = -d[idx*3]; d[o*3+1] = d[idx*3+1]; d[o*3+2] = d[idx*3+2];
      ms.position.set(ms.userData.rest.x + d[o*3], ms.userData.rest.y + d[o*3+1], ms.userData.rest.z + d[o*3+2]); } }
    drawLatticeLines(); AM.dirty = true;
    updateCagePreview();
  };
  AM.onRelease = async () => { if (!AM || AM.kind !== 'latt') return; S.busy = true; status('Updating', true); await nextFrame();
    try { rebindAcc(AM.e); accPose(AM.e); } catch (err) { console.error(err); } S.busy = false;
    if (AM) { AM.e.mesh.visible = false; if (AM.clone) scene.remove(AM.clone); AM.clone = staticClone(AM.e); scene.add(AM.clone); showCagePreview(false); status('Lattice applied'); } };
  AM.onGrab = () => showCagePreview(true);
  if (AM.sel >= 0 && TC) { TC.attach(AM.pts[AM.sel]); TC.visible = true; }
}
function drawLatticeLines() {
  const n = lattN(accOf(AM.e).latt), P = AM.pts, pos = [];
  const at = (i, j, k) => P[(i * n[1] + j) * n[2] + k].position;
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    const a = at(i, j, k);
    if (i + 1 < n[0]) { const b = at(i + 1, j, k); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    if (j + 1 < n[1]) { const b = at(i, j + 1, k); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    if (k + 1 < n[2]) { const b = at(i, j, k + 1); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); }
  }
  AM.lines.geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); AM.lines.geometry.computeBoundingSphere();
}
function lattPick(ev) {
  setRay(ev); ray.params.Points = { threshold: 0.01 };
  const h = ray.intersectObjects(AM.pts, false)[0]; if (!h) return false;
  AM.sel = h.object.userData.idx; AM.pts.forEach(p => p.material.color.set(p.userData.idx === AM.sel ? 0xffd166 : 0x5cc9d5));
  if (TC) { TC.attach(h.object); TC.visible = true; }
  return true;
}
async function setLattRes(v) {
  const A = accOf(AM.e);
  if (lattActive(A.latt) && !(await confirmDialog({ title: 'Change lattice resolution?', body: 'This resets the lattice shape.', confirm: 'Reset and change' }))) return;
  A.latt = { n: [v, v, v], d: new Float32Array(v * v * v * 3) }; AM.sel = -1; if (TC) TC.detach();
  AM.dirty = true; rebindAcc(AM.e); accPose(AM.e); buildLattice(); renderSculptBox();
}
async function resetLattice() { const A = accOf(AM.e), n = lattN(A.latt); A.latt = { n, d: new Float32Array(n[0] * n[1] * n[2] * 3) }; AM.sel = -1; if (TC) TC.detach(); AM.dirty = true; rebindAcc(AM.e); accPose(AM.e); buildLattice(); renderSculptBox(); }

