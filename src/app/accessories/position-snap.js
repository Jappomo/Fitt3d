/* ---------- Adjust position: gizmo + two-point snap ---------- */
function startPosition(e) {
  if (!isAcc(e) || !e.mesh) return;
  enterAccMode(e, 'pos');
  AM.gmode = 'translate'; AM.snap = null;
  gizmo(); if (TC) { TC.setMode('translate'); TC.visible = true; TC.enabled = true; }
  buildPosPreview(); renderSculptBox();
  status('Drag the gizmo; garments update when you let go');
}
function buildPosPreview() {
  if (AM.clone) scene.remove(AM.clone);
  const e = AM.e, cl = staticClone(e), box = new T.Box3().setFromObject(cl), c = box.getCenter(new T.Vector3());
  const pivot = new T.Group(); pivot.position.copy(c); cl.position.copy(c).negate(); pivot.add(cl);
  scene.add(pivot); AM.clone = pivot; AM.cloneMeshes = cl.children; e.mesh.visible = false;
  AM.start = pivot.matrixWorld.clone(); pivot.updateMatrixWorld(true); AM.start = pivot.matrixWorld.clone();
  if (TC && AM.kind === 'pos' && !AM.snap) TC.attach(pivot);
  AM.onRelease = () => { if (AM && AM.kind === 'pos') bakePivot(); };
  AM.onChange = null; AM.onGrab = null;
}
async function bakePivot() {
  const p = AM.clone; p.updateMatrixWorld(true);
  const delta = p.matrixWorld.clone().multiply(AM.start.clone().invert());
  const isId = delta.elements.every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-6); if (isId) return;
  applyXform(delta);
}
async function applyXform(delta) {
  const A = accOf(AM.e), X = A.xform ? new T.Matrix4().fromArray(A.xform) : new T.Matrix4();
  A.xform = delta.clone().multiply(X).toArray(); AM.dirty = true;
  S.busy = true; status('Updating', true); await nextFrame();
  try { rebindAcc(AM.e); accPose(AM.e); } catch (err) { console.error(err); }
  S.busy = false;
  if (AM) { buildPosPreview(); status('Position updated'); }
}
function setGizmoMode(m) { AM.gmode = m; if (TC) TC.setMode(m); renderSculptBox(); }
// two-point snap
const snapMatA = new T.MeshBasicMaterial({ color: 0xff5c93, depthTest: false }), snapMatB = new T.MeshBasicMaterial({ color: 0x5cc9d5, depthTest: false });
function startSnap() {
  if (!AM || AM.kind !== 'pos') return;
  if (TC) { TC.detach(); TC.visible = false; }
  AM.snap = { step: 'A', twist: 0, gap: 0 };
  renderSculptBox(); status('Click a point on the accessory');
}
function snapClick(ev) {
  const sn = AM.snap; setRay(ev);
  if (sn.step === 'A') {
    const h = ray.intersectObjects(AM.cloneMeshes, false)[0]; if (!h) return false;
    sn.A = h.point.clone(); sn.nA = h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize();
    if (sn.nA.dot(ray.ray.direction) > 0) sn.nA.negate();
    sn.step = 'B'; drawSnap(); renderSculptBox(); status('Now click where it attaches on the avatar or a garment'); return true;
  }
  const targets = [...S.bodyMeshes]; for (const [id, g] of S.equipped) if (g !== AM.e && g.mesh && !g.hidden) targets.push(...targetsOf(g));
  const h = ray.intersectObjects(targets, false)[0]; if (!h) return false;
  sn.B = h.point.clone(); let n = h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize(); if (n.dot(ray.ray.direction) > 0) n.negate();
  sn.nB = n; sn.step = 'ready'; drawSnap(); renderSculptBox(); status('Rotate the plane if needed, then Snap to');
  return true;
}
function drawSnap(snOverride) {
  while (accRoot.children.length) { const c = accRoot.children.pop(); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  const sn = snOverride || (AM && AM.snap); if (!sn) return;
  const dot = (p, mat) => { const m = new T.Mesh(new T.SphereGeometry(0.008, 14, 10), mat); m.position.copy(p); m.renderOrder = 61; accRoot.add(m); };
  const arrow = (p, n, col) => { const g = new T.BufferGeometry().setFromPoints([p, p.clone().addScaledVector(n, 0.06)]); const l = new T.Line(g, new T.LineBasicMaterial({ color: col, depthTest: false })); l.renderOrder = 61; accRoot.add(l); };
  if (sn.A) { dot(sn.A, snapMatA); arrow(sn.A, sn.nA, 0xff5c93); }
  if (sn.B) {
    dot(sn.B, snapMatB); arrow(sn.B, sn.nB, 0x5cc9d5);
    const disc = new T.Group(); disc.position.copy(sn.B).addScaledVector(sn.nB, 0.001);
    disc.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), sn.nB).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), sn.twist * Math.PI / 180));
    const plane = new T.Mesh(new T.CircleGeometry(0.05, 40), new T.MeshBasicMaterial({ color: 0x5cc9d5, transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false }));
    const rim = new T.LineLoop(new T.BufferGeometry().setFromPoints([...Array(48)].map((_, i) => new T.Vector3(Math.cos(i / 48 * Math.PI * 2) * 0.05, Math.sin(i / 48 * Math.PI * 2) * 0.05, 0))), new T.LineBasicMaterial({ color: 0x5cc9d5 }));
    const up = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(0, 0, 0), new T.Vector3(0, 0.05, 0)]), new T.LineBasicMaterial({ color: 0xffd166 }));
    disc.add(plane, rim, up); accRoot.add(disc);
  }
}
function snapMatrix(snOverride) {
  const sn = snOverride || AM.snap, q1 = new T.Quaternion().setFromUnitVectors(sn.nA, sn.nB.clone().negate());
  // keep the accessory's own "up" as close to the plane's marker direction as possible, then apply the twist
  const q2 = new T.Quaternion().setFromAxisAngle(sn.nB, sn.twist * Math.PI / 180), R = new T.Matrix4().makeRotationFromQuaternion(q2.multiply(q1));
  const Bp = sn.B.clone().addScaledVector(sn.nB, sn.gap / 1000);
  return new T.Matrix4().makeTranslation(Bp.x, Bp.y, Bp.z).multiply(R).multiply(new T.Matrix4().makeTranslation(-sn.A.x, -sn.A.y, -sn.A.z));
}
async function doSnap() {
  if (!AM || !AM.snap || AM.snap.step !== 'ready') return;
  const M = snapMatrix(); AM.snapUndo = accOf(AM.e).xform ? accOf(AM.e).xform.slice() : null;
  const sn = AM.snap;
  await applyXform(M);
  if (AM && AM.snap) { AM.snap.A = sn.B.clone().addScaledVector(sn.nB, sn.gap / 1000); AM.snap.nA = sn.nB.clone().negate(); AM.snap.snapped = true; drawSnap(); renderSculptBox(); }
}
function endSnap(confirm) {
  if (!AM || !AM.snap) return;
  if (!confirm && AM.snap.snapped) { accOf(AM.e).xform = AM.snapUndo; rebindAcc(AM.e); accPose(AM.e); }
  AM.snap = null; drawSnap(); buildPosPreview(); if (TC) { TC.visible = true; TC.enabled = true; TC.attach(AM.clone); }
  renderSculptBox(); status(confirm ? 'Snapped' : 'Snap cancelled');
}

