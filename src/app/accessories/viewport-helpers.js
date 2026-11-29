/* ---------- viewport helpers ---------- */
const accRoot = new T.Group(); accRoot.name = 'AccessoryTools'; scene.add(accRoot);
/* snapping happens while Shift is held; the amounts are set from the gizmo bar */
const SHIFT_SNAP = { rot: 90, scale: 0.5, move: 0 };
try { Object.assign(SHIFT_SNAP, JSON.parse(localStorage.getItem('fitt3d.shiftSnap') || '{}')); } catch (e) { /* ok */ }
let shiftHeld = false;
function applyGizmoSnap() { if (!TC) return; const on = shiftHeld;
  TC.setRotationSnap(on && SHIFT_SNAP.rot ? T.MathUtils.degToRad(SHIFT_SNAP.rot) : null);
  TC.setScaleSnap(on && SHIFT_SNAP.scale ? SHIFT_SNAP.scale : null);
  TC.setTranslationSnap(on && SHIFT_SNAP.move ? SHIFT_SNAP.move : null); }
function setShift(on) { if (shiftHeld === on) return; shiftHeld = on; applyGizmoSnap(); const b = $('#gzBar'); if (b) b.classList.toggle('shift', on); }
window.addEventListener('keydown', ev => { if (ev.key === 'Shift') setShift(true); });
window.addEventListener('keyup', ev => { if (ev.key === 'Shift') setShift(false); });
window.addEventListener('blur', () => setShift(false));
const snapRow = () => `<p class="note">Hold <span class="kbd">Shift</span> to snap: ${SHIFT_SNAP.rot ? SHIFT_SNAP.rot + '°' : 'no rotation'}, scale ${SHIFT_SNAP.scale || 'free'}${SHIFT_SNAP.move ? ', move ' + Math.round(SHIFT_SNAP.move * 100) + ' cm' : ''}.</p>`;
let TC = null, GZ = null;   // GZ: whoever owns the gizmo right now (an accessory mode or the fitting panel)
function gizmo() {
  if (TC || !T.TransformControls) return TC;
  TC = new T.TransformControls(camera, canvas); TC.setSize(0.85); TC.visible = false; TC.enabled = false; applyGizmoSnap();
  TC.addEventListener('dragging-changed', ev => { controls.enabled = !ev.value; const o = GZ || AM; if (!o) return; if (!ev.value && o.onRelease) o.onRelease(); if (ev.value && o.onGrab) o.onGrab(); });
  TC.addEventListener('objectChange', () => { const o = GZ || AM; if (o && o.onChange) o.onChange(); });
  // scale keeps the per-axis and plane handles (non-uniform); uniform scale moves to a ring around the object, like Blender
  ['gizmo', 'picker'].forEach(k => { const g = TC._gizmo && TC._gizmo[k] && TC._gizmo[k].scale; if (g) g.children.filter(c => c.name === 'XYZ').forEach(c => g.remove(c)); });
  const setMode0 = TC.setMode.bind(TC);
  TC.setMode = m => { TC.__scaleMode = m === 'scale'; setMode0(m); };
  scene.add(TC);
  return TC;
}
const scaleRing = new T.Mesh(new T.RingGeometry(0.955, 1, 72), new T.MeshBasicMaterial({ color: 0xffd166, depthTest: false, transparent: true, opacity: 0.95, side: T.DoubleSide, toneMapped: false }));
const scaleDot = new T.Mesh(new T.CircleGeometry(0.035, 16), scaleRing.material);
scaleRing.add(scaleDot); scaleRing.renderOrder = 90; scaleDot.renderOrder = 90; scaleRing.visible = false; scene.add(scaleRing);
const ringPx = () => Math.max(70, (canvas.clientHeight || 800) * 0.16); let ringDrag = null, ringHover = false;
function ringCenterPx() {
  const r = canvas.getBoundingClientRect(), p = TC.object.getWorldPosition(new T.Vector3()).project(camera);
  return { x: (p.x + 1) / 2 * r.width + r.left, y: (1 - p.y) / 2 * r.height + r.top };
}
function updateScaleRing() {
  const on = !!(TC && TC.__scaleMode && TC.object && TC.visible && TC.enabled); scaleRing.visible = on; if (!on) return;
  const p = TC.object.getWorldPosition(new T.Vector3()); scaleRing.position.copy(p); scaleRing.quaternion.copy(camera.quaternion);
  const d = camera.position.distanceTo(p), h = 2 * d * Math.tan(T.MathUtils.degToRad(camera.fov) / 2);
  scaleRing.scale.setScalar(ringPx() * h / (canvas.clientHeight || 1)); scaleDot.visible = !ringDrag;
  scaleRing.material.color.set(ringDrag || ringHover ? 0xfff0b8 : 0xffd166);
}
stage.addEventListener('pointerdown', ev => {
  if (!TC || !TC.__scaleMode || !TC.object || !TC.enabled || ev.button !== 0 || ev.target !== canvas) return;
  const c = ringCenterPx(), d = Math.hypot(ev.clientX - c.x, ev.clientY - c.y);
  if (Math.abs(d - ringPx()) > 12 && d > 12) return;   // the ring, or the centre dot
  ev.preventDefault(); ev.stopPropagation(); controls.enabled = false;
  ringDrag = { c, d0: Math.max(d, 24), s0: TC.object.scale.clone() };
  try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
  const o = GZ || AM; if (o && o.onGrab) o.onGrab();
}, true);
stage.addEventListener('pointermove', ev => {
  if (!TC || !TC.__scaleMode || !TC.object) { if (ringHover) { ringHover = false; canvas.style.cursor = ''; } return; }
  if (!ringDrag) { const c = ringCenterPx(), d = Math.hypot(ev.clientX - c.x, ev.clientY - c.y), h = Math.abs(d - ringPx()) <= 12 || d <= 12;
    if (h !== ringHover) { ringHover = h; canvas.style.cursor = h ? 'nwse-resize' : ''; } return; }
  ev.stopPropagation();
  const s0 = ringDrag.s0; let k = Math.hypot(ev.clientX - ringDrag.c.x, ev.clientY - ringDrag.c.y) / ringDrag.d0;
  const SSNAP = shiftHeld ? SHIFT_SNAP.scale : 0;
  if (SSNAP) { const sx = Math.max(SSNAP, Math.round(s0.x * k / SSNAP) * SSNAP); k = sx / s0.x; }   // snap the actual scale value to 0.1 / 0.5 steps
  k = Math.max(0.05 / Math.min(s0.x, s0.y, s0.z), k); TC.object.scale.copy(s0).multiplyScalar(k); const s = k; TC.object.updateMatrixWorld(true);
  const o = GZ || AM; if (o && o.onChange) o.onChange();
  status(`Scale ${(s0.x * s).toFixed(2)}`);
}, true);
window.addEventListener('pointerup', () => { if (!ringDrag) return; ringDrag = null; controls.enabled = true; const o = GZ || AM; if (o && o.onRelease) o.onRelease(); });
let AM = null;          // current accessory mode: { kind: 'mask' | 'pos' | 'latt', e, ... }
function accBanner(html) { const b = $('#accBanner'); if (!b) return; b.hidden = !html; b.innerHTML = html || ''; }
function staticClone(e) {
  // plain meshes sharing the bound geometry: skinned parts show their bind shape (= the rest pose), parented parts keep their joint transform
  const g = new T.Group();
  if (e.mesh && restIsBind() && poseZero(e.custom && e.custom.pose)) { e.mesh.updateMatrixWorld(true);
    e.mesh.children.forEach(m => { if (!m.isMesh || m === (e.proxy && e.proxy.mesh)) return; const c = new T.Mesh(m.geometry, m.material); c.userData.shared = true;
      if (!m.isSkinnedMesh) { c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); } g.add(c); });
    return g; }
  const { geos } = accPlacedGeos(e);
  geos.forEach((geo, k) => { const mt = e.custom.parts[k].material; g.add(new T.Mesh(geo, Array.isArray(mt) ? mt.map(x => x.clone()) : mt.clone())); });
  return g;
}
function enterAccMode(e, kind) {
  if (AM) exitAccMode(false);
  if (K) endSculpt();
  S.accMode = kind; accPose(e); GZ = null; setFocus(); openSec('garmentSec');
  AM = { kind, e, xform0: accOf(e).xform ? accOf(e).xform.slice() : null, latt0: accOf(e).latt ? { n: accOf(e).latt.n.slice(), d: accOf(e).latt.d.slice() } : null };
  S.selected = e.def.id; renderSculptBox();
}
function exitAccMode(keep) {
  if (!AM) return;
  const m = AM; AM = null; S.accMode = null;
  if (TC) { TC.detach(); TC.visible = false; TC.enabled = false; }
  while (accRoot.children.length) { const c = accRoot.children.pop(); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  if (m.clone) scene.remove(m.clone);
  if (m.cagePrev) { scene.remove(m.cagePrev); m.cagePrev.geometry.dispose(); }
  if (m.e.mesh) m.e.mesh.visible = !m.e.hidden;
  if (m.kind === 'mask') restoreMaskView(m);
  if (!keep) { const A = accOf(m.e); A.xform = m.xform0; A.latt = m.latt0; if (m.kind === 'mask' && m.mask0) A.mask = m.mask0; if (m.dirty) { try { rebindAcc(m.e); } catch (err) { console.error(err); } } }
  else { saveItem(m.e); }
  if (m.isolated) isolateView(m, false);
  accBanner(''); controls.enabled = true; ringA.visible = false; setFocus();
  setPose(S.pose); renderSculptBox(); renderWearList();
}

