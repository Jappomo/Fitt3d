/* ---------- fitting session ---------- */
function openFitting(src, editId) {
  if (F) cancelFitting(true);
  if (K) endSculpt();
  const ghost = new T.Group(); ghost.name = 'Ghost';
  for (const p of src.parts) {
    const mats = (Array.isArray(p.material) ? p.material : [p.material]).map(m => { const c = m.clone(); c.transparent = true; c.opacity = 0.55; c.depthWrite = false; return c; });
    ghost.add(new T.Mesh(p.geo, Array.isArray(p.material) ? mats : mats[0]));
  }
  ghost.matrixAutoUpdate = false;
  scene.add(ghost);
  F = { src, ghost, editId: editId || null, bones: findPoseBones(), seeThrough: true, accessory: false };
  const ed = editId ? S.customLib.get(editId) : null; F.accessory = !!(ed && ed.kind === 'accessory'); F.wasAcc = F.accessory;
  if (editId) { const e = S.equipped.get(editId); if (e && e.mesh) e.mesh.visible = false; }
  S.fitting = true; fitCheckSync();
  updateGhost(); applyFitPose(src.pose);
  S.bodyMeshes.forEach(m => (m.visible = true)); $('#bodyTog').checked = true;
  renderFitPanel(); fitGizmoAttach(); setSeeThrough(true); setFocus();
  $('#fitSec').hidden = false; $('#sculptBox').hidden = true; openSec('garmentSec');
  $('#garmentSec').scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
  if (typeof applyView === 'function') applyView();
  status(`Place ${src.name} on the body, then match the pose`);
}
function setFitAccessory(on) {
  if (!F) return; F.accessory = on; renderFitPanel();
}
function setFocus() { document.body.classList.toggle('fit-focus', !!(S.fitting || S.accMode)); }
function updateGhost() { if (cagePrev) scheduleCagePreview(); if (!F) return; if (F.ghostWarped) F.ghost.matrix.identity(); else F.ghost.matrix.copy(placeMatrix(F.src)); F.ghost.matrixWorldNeedsUpdate = true; if (SETTINGS.exp.retarget) ghostRetargetSchedule(); }
function setSeeThrough(on) {
  F.seeThrough = on; const tint = new T.Color($('#seeCol') ? $('#seeCol').value : '#9fd8ff');
  F.ghost.traverse(o => { if (!o.isMesh) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
    if (!m.userData.col0 && m.color) m.userData.col0 = m.color.clone();
    if (m.color) m.color.copy(on ? tint : m.userData.col0);
    m.opacity = on ? 0.55 : 1; m.transparent = on; m.depthWrite = !on; m.needsUpdate = true; }); });
}
function closeFitting() {
  if (!F) return;
  clearCagePreview(); highlightPart(-1); if (F.snap) { snapPlane(false); drawSnap({}); } fitGizmoDetach();
  scene.remove(F.ghost); clearTimeout(ghostT);
  F.ghost.children.forEach((o, k) => { const pt = F.src.parts[k]; if (o.isMesh && pt && o.geometry !== pt.geo) o.geometry.dispose(); });
  F.ghost.traverse(o => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); });
  F = null; S.fitting = false; setFocus(); renderGzBar();
  $('#fitSec').hidden = true; $('#sculptBox').hidden = false;
  if (typeof renderSculptBox === 'function') renderSculptBox();
  restPose();
  setPose(S.pose);
}
function cancelFitting(silent) {
  if (!F) return;
  if (F.editId) { const e = S.equipped.get(F.editId); if (e && e.mesh) e.mesh.visible = true; }
  closeFitting();
  if (!silent) status('Fitting cancelled');
}
function autoMatch() {
  if (!F || !F.bones) return;
  const src = F.src, b = F.bones, M = placeMatrix(src);
  const pts = []; const v = new T.Vector3();
  for (const p of src.parts) { const a = p.geo.attributes.position; const step = Math.max(1, Math.floor(a.count / 20000));
    for (let i = 0; i < a.count; i += step) pts.push(v.fromBufferAttribute(a, i).applyMatrix4(M).clone()); }
  const saved = { ...src.pose };
  src.pose = { armRaise: 0, armFwd: 0, elbow: 0, legSpread: 0, knee: 0 };
  applyFitPose(src.pose);
  const wp = o => o.getWorldPosition(new T.Vector3());
  const fs = S.B.face || 1; let found = [];
  const raise = [], fwd = [], spread = [];
  for (const sd of [1, -1]) {
    if (b.arm[sd] && b.fore[sd]) {
      const Sh = wp(b.arm[sd]), E = wp(b.fore[sd]);
      const hipY = b.thigh[sd] ? wp(b.thigh[sd]).y : Sh.y - 0.5;
      const armLen = b.hand[sd] ? wp(b.hand[sd]).distanceTo(Sh) : 0.55;
      // sample only the outer part of the sleeve so a wide garment body is not mistaken for sleeve
      let sl = [];
      for (const k of [0.4, 0.25, 0.1]) { sl = pts.filter(q => q.x * sd > Math.abs(Sh.x) + k * armLen && q.y > hipY + 0.05 && q.y < Sh.y + 0.35); if (sl.length > 30) break; }
      if (sl.length > 30) {
        const C = sl.reduce((a, q) => a.add(q), new T.Vector3()).divideScalar(sl.length);
        const d = C.sub(Sh).normalize(), a = E.clone().sub(Sh).normalize();
        const el = w => Math.atan2(w.y, Math.abs(w.x)), fw = w => Math.atan2(w.z * fs, Math.hypot(w.x, w.y));
        raise.push((el(d) - el(a)) * 180 / Math.PI); fwd.push((fw(d) - fw(a)) * 180 / Math.PI);
      }
    }
    if (b.thigh[sd] && b.shin[sd]) {
      const Hp = wp(b.thigh[sd]), K = wp(b.shin[sd]);
      const lg = pts.filter(q => q.x * sd > 0.02 && q.y < Hp.y - 0.12);
      if (lg.length > 30) {
        const C = lg.reduce((a, q) => a.add(q), new T.Vector3()).divideScalar(lg.length);
        const d = C.sub(Hp).normalize(), a = K.clone().sub(Hp).normalize();
        const sp = w => Math.atan2(Math.abs(w.x), -w.y);
        spread.push((sp(d) - sp(a)) * 180 / Math.PI);
      }
    }
  }
  const avg = arr => arr.reduce((a, x) => a + x, 0) / arr.length, cl = (x, a, b2) => Math.round(Math.max(a, Math.min(b2, x)));
  src.pose = { ...saved };
  if (raise.length) { src.pose.armRaise = cl(avg(raise), -30, 90); src.pose.armFwd = cl(avg(fwd), -30, 80); found.push('arms'); }
  if (spread.length) { src.pose.legSpread = cl(avg(spread), -10, 45); found.push('legs'); }
  applyFitPose(src.pose); renderFitPanel();
  status(found.length ? `Matched ${found.join(' and ')} to the garment` : 'No sleeves or legs found to match. Pose it by hand.');
}

