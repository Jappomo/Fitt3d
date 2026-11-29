/* ---------- snap two points while fitting ---------- */
function fitSnapHTML() {
  const sn = F.snap, pm = F.planeMode || 'rotate';
  return `<div class="snap-box"><ol class="snap-steps"><li class="${sn.step === 'A' ? 'on' : 'done'}">Click a point on the ${F.accessory ? 'accessory' : 'garment'}</li><li class="${sn.step === 'B' ? 'on' : sn.step === 'ready' ? 'done' : ''}">Click where it attaches on the avatar or a garment</li><li class="${sn.step === 'ready' ? 'on' : ''}">Turn or move the plane with its gizmo, then Snap to</li></ol>
    ${sn.step === 'ready' ? `<div class="row-l"><span class="lbl">Plane</span><div class="mb-seg" role="group" aria-label="Plane gizmo"><button type="button" data-pm="rotate" aria-pressed="${pm === 'rotate'}">Rotate</button><button type="button" data-pm="translate" aria-pressed="${pm === 'translate'}">Move</button><button type="button" class="seg-ic" id="fsPlaneReset" title="Reset plane" aria-label="Reset plane"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.6 11.2a5.6 5.6 0 1 0 1.7-5.1"/><path d="M4.3 3.7v3.1h3.1"/></svg></button></div></div>
    <p class="note">The object lands face down on the plane; the yellow line is its up direction.</p>` : ''}
    <button class="btn block primary" type="button" id="fsTo"${sn.step === 'ready' ? '' : ' disabled'}>Snap to</button>
    <button class="link-btn" type="button" id="fsRedo" style="justify-self:start">Pick points again</button>
    <div class="done-row"><button class="btn" type="button" id="fsCancel">Cancel</button><button class="btn primary" type="button" id="fsOk">Confirm</button></div></div>`;
}
// the target plane: a disc you rotate and move freely with the gizmo
function snapPlane(on) {
  if (!on) { if (F && F.disc) { if (TC && TC.object === F.disc) TC.detach(); scene.remove(F.disc); F.disc = null; } return; }
  const sn = F.snap;
  if (!F.disc) {
    const d = new T.Group(), r = 0.05;
    d.add(new T.Mesh(new T.CircleGeometry(r, 40), new T.MeshBasicMaterial({ color: 0x5cc9d5, transparent: true, opacity: 0.25, side: T.DoubleSide, depthWrite: false })));
    d.add(new T.LineLoop(new T.BufferGeometry().setFromPoints([...Array(48)].map((_, i) => new T.Vector3(Math.cos(i / 48 * Math.PI * 2) * r, Math.sin(i / 48 * Math.PI * 2) * r, 0))), new T.LineBasicMaterial({ color: 0x5cc9d5 })));
    d.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, r, 0)]), new T.LineBasicMaterial({ color: 0xffd166 })));
    d.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 0, r * 0.8)]), new T.LineBasicMaterial({ color: 0x5cc9d5 })));
    d.renderOrder = 61; scene.add(d); F.disc = d;
  }
  F.disc.position.copy(sn.B0); F.disc.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), sn.nB0); F.disc.updateMatrixWorld(true);
  planeToSnap();
  const tc = gizmo(); if (tc) { tc.setMode(F.planeMode || 'rotate'); tc.attach(F.disc); tc.visible = true; tc.enabled = true; }
  GZ = { onChange: planeToSnap, onRelease: null, onGrab: null };
}
function planeToSnap() {
  const sn = F && F.snap, d = F && F.disc; if (!sn || !d) return;
  d.updateMatrixWorld(true);
  const n = new T.Vector3(0, 0, 1).applyQuaternion(d.quaternion).normalize();
  const q0 = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), n), qt = q0.invert().multiply(d.quaternion);
  sn.B = d.position.clone(); sn.nB = n; sn.twist = 2 * Math.atan2(qt.z, qt.w) * 180 / Math.PI; sn.gap = 0;
}
function fitSnapStart() {
  if (!F) return;
  F.snap = { step: 'A', twist: 0, gap: 0 }; F.snapXf0 = F.src.place.xf ? F.src.place.xf.slice() : null;
  if (TC) { TC.detach(); TC.visible = false; }
  renderFitPanel(); status(`Click a point on the ${F.accessory ? 'accessory' : 'garment'}`);
}
function fitSnapEnd(keep) {
  if (!F || !F.snap) return;
  if (!keep) { F.src.place.xf = F.snapXf0; updateGhost(); }
  F.snap = null; snapPlane(false); GZ = null; drawSnap({}); renderFitPanel(); fitGizmoAttach(); status(keep ? 'Snapped' : 'Snap cancelled');
}
function fitSnapClick(ev) {
  const sn = F.snap; setRay(ev); F.ghost.updateMatrixWorld(true);
  const faceN = h => { const n = h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize(); if (n.dot(ray.ray.direction) > 0) n.negate(); return n; };
  if (sn.step === 'A') { const h = ray.intersectObjects(F.ghost.children, false)[0]; if (!h) return;
    sn.A = h.point.clone(); sn.nA = faceN(h); sn.step = 'B'; status('Now click where it attaches on the avatar or a garment'); }
  else { const targets = [...S.bodyMeshes]; for (const [id, g] of S.equipped) if (id !== F.editId && g.mesh && g.mesh.visible && !g.hidden) targets.push(...targetsOf(g));
    const h = ray.intersectObjects(targets, false)[0]; if (!h) return;
    sn.B0 = h.point.clone(); sn.nB0 = faceN(h); sn.step = 'ready'; status('Turn the plane with its gizmo if needed, then Snap to'); }
  drawSnap({ A: sn.A, nA: sn.nA }); renderFitPanel(); if (sn.step === 'ready') snapPlane(true);
}
function fitSnapDo() {
  const sn = F && F.snap; if (!sn || sn.step !== 'ready') return;
  const M = snapMatrix(sn), X = F.src.place.xf ? new T.Matrix4().fromArray(F.src.place.xf) : new T.Matrix4();
  F.src.place.xf = M.multiply(X).toArray(); updateGhost();
  sn.A = sn.B.clone(); sn.nA = sn.nB.clone().negate();   // the picked point now sits on the target
  drawSnap({ A: sn.A, nA: sn.nA }); status('Snapped. Confirm to keep it');
}
let fsDown = null;
stage.addEventListener('pointerdown', ev => { if (F && F.snap && ev.target === canvas && ev.button === 0 && !(TC && TC.axis)) fsDown = { x: ev.clientX, y: ev.clientY }; }, true);
stage.addEventListener('pointerup', ev => {
  if (!F || !F.snap || !fsDown || ev.target !== canvas || (TC && TC.dragging)) { fsDown = null; return; }
  const moved = Math.hypot(ev.clientX - fsDown.x, ev.clientY - fsDown.y); fsDown = null; if (moved > 5) return;
  fitSnapClick(ev);
}, true);
$('#fitSec').addEventListener('click', ev => {
  const t = ev.target.closest('button'); if (!t || !F) return;
  if (t.id === 'fitSnapBtn') fitSnapStart();
  else if (t.id === 'fsTo') fitSnapDo();
  else if (t.id === 'fsRedo') { snapPlane(false); F.snap = { step: 'A', twist: 0, gap: 0 }; drawSnap({}); renderFitPanel(); }
  else if (t.dataset.pm) { F.planeMode = t.dataset.pm; if (TC) TC.setMode(F.planeMode); renderFitPanel(); }
  else if (t.id === 'fsPlaneReset' && F.snap) snapPlane(true);
  else if (t.id === 'fsCancel') fitSnapEnd(false);
  else if (t.id === 'fsOk') fitSnapEnd(true);
});
