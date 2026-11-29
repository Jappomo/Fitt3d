/* ================= Rig mode UI ================= */
const rigViz = new T.Group(); rigViz.name = 'RigJoints'; rigViz.renderOrder = 70; scene.add(rigViz);
const rigDotGeo = new T.SphereGeometry(1, 14, 10);
const rigMat = new T.MeshBasicMaterial({ color: 0x5cc9d5, depthTest: false, transparent: true, opacity: 0.95 });
const rigMatSel = new T.MeshBasicMaterial({ color: 0xa193ff, depthTest: false, transparent: true, opacity: 1 });
const rigLineMat = new T.LineBasicMaterial({ color: 0x5cc9d5, depthTest: false, transparent: true, opacity: 0.55 });
const RIG_POSES = [['rest', 'Rest'], ['arms', 'Arms up'], ['step', 'Step'], ['squat', 'Squat']];
const mirrorName = n => /_l$/i.test(n) ? n.replace(/_l$/i, m => m[1] === 'L' ? '_R' : '_r') : /_r$/i.test(n) ? n.replace(/_r$/i, m => m[1] === 'R' ? '_L' : '_l') : null;

function updateRigBtn() {
  const b = $('#buildRigBtn'); if (!b) return;
  b.hidden = !(SETTINGS.exp && SETTINGS.exp.autoRig && S.B && !S.skeleton && !S.isMannequin);
}
async function askBuildRig(name) {
  const root = $('#modalRoot');
  const go = await new Promise(res => {
    root.innerHTML = `<div class="overlay"><div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="rgT" aria-describedby="rgB">
      <h3 id="rgT">No rig found <span class="exp-tag">Experimental</span></h3><p id="rgB"></p>
      <div class="row"><button class="btn" type="button" id="rgNo">Keep static</button><button class="btn primary" type="button" id="rgYes">Build rig</button></div></div></div>`;
    $('#rgB').textContent = `${name} has no skeleton, so it can't be posed and garments won't follow it. Build one from the default avatar? You can adjust the joints before it's applied.`;
    const done = v => { root.innerHTML = ''; res(v); };
    $('#rgNo').onclick = () => done(false); $('#rgYes').onclick = () => done(true); $('#rgYes').focus();
  });
  if (go) enterRigMode();
}
async function enterRigMode() {
  if (RG || S.busy || S.fitting || S.accMode || K || !S.B || S.skeleton) return;
  S.busy = true; status('Placing joints', true); await nextFrame();
  let R;
  try { R = await loadRigRef(); } catch (e) { console.error(e); S.busy = false; status('Rig reference unavailable'); toast('Could not load the default avatar to copy the rig from.'); return; }
  const P = rigInitialJoints(R, S.B);
  S.busy = false;
  RG = { R, P, P0: P.map(v => v.clone()), sel: -1, mirror: true, kids: true, smooth: 3, pose: 'rest', sw: null, prev: null, name: S.fileName || 'Avatar' };
  RG.main = R.bones.filter(b => b.main);
  // lightweight joint list for the searchable picker
  const obj = new Map(); RG.main.forEach(b => obj.set(b.i, { name: b.name, parent: null, i: b.i }));
  RG.main.forEach(b => { let p = b.parent; while (p >= 0 && !R.bones[p].main) p = R.bones[p].parent; obj.get(b.i).parent = p >= 0 ? obj.get(p) : null; });
  RG.list = [...obj.values()];
  S.rigging = true; garmentGroup.visible = false;
  document.body.classList.add('rig-focus'); closeMenuBar();
  gizmo(); RG.pivot = new T.Object3D(); scene.add(RG.pivot);
  GZ = { onChange: rigMoveJoint, onRelease: () => rigDraw(), onGrab: () => { RG.grab = RG.pivot.position.clone(); rigPose('rest'); } };
  rigBuildViz(); rigSelect(R.slot.pelvis >= 0 ? R.slot.pelvis : RG.main[0].i);
  renderRigPanel();
  status('Adjust the joints, then Build rig');
}
function exitRigMode() {
  if (!RG) return;
  rigPose('rest');
  if (TC) { TC.detach(); TC.visible = false; TC.enabled = false; }
  GZ = null; scene.remove(RG.pivot);
  while (rigViz.children.length) { const o = rigViz.children.pop(); if (o.geometry && o.geometry !== rigDotGeo) o.geometry.dispose(); }
  RG = null; S.rigging = false; garmentGroup.visible = true;
  document.body.classList.remove('rig-focus'); $('#rigSec').hidden = true; closeBindPick();
}
function rigBuildViz() {
  while (rigViz.children.length) { const o = rigViz.children.pop(); if (o.geometry && o.geometry !== rigDotGeo) o.geometry.dispose(); }
  const H = RG.R.F.H;
  RG.dots = new Map();
  for (const b of RG.main) { const m = new T.Mesh(rigDotGeo, rigMat); m.renderOrder = 72; m.scale.setScalar((RG.R.fingers.has(b.i) ? 0.0045 : 0.009) * 1.75); m.userData.bi = b.i; rigViz.add(m); RG.dots.set(b.i, m); }
  const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.BufferAttribute(new Float32Array(RG.list.filter(o => o.parent).length * 6), 3));
  RG.lines = new T.LineSegments(lg, rigLineMat); RG.lines.renderOrder = 71; rigViz.add(RG.lines);
  rigDraw();
}
function rigDraw() {
  if (!RG) return;
  for (const [i, m] of RG.dots) { m.position.copy(RG.P[i]); m.material = i === RG.sel ? rigMatSel : rigMat; }
  const a = RG.lines.geometry.attributes.position; let k = 0;
  for (const o of RG.list) if (o.parent) { const p = RG.P[o.i], q = RG.P[o.parent.i]; a.setXYZ(k++, p.x, p.y, p.z); a.setXYZ(k++, q.x, q.y, q.z); }
  a.needsUpdate = true; RG.lines.geometry.computeBoundingSphere();
  if (RG.sel >= 0 && !(TC && TC.dragging)) RG.pivot.position.copy(RG.P[RG.sel]);
}
function rigSelect(i) {
  RG.sel = i; RG.pivot.position.copy(RG.P[i]); RG.pivot.updateMatrixWorld(true);
  TC.attach(RG.pivot); TC.setMode('translate'); TC.setSpace('world'); TC.visible = true; TC.enabled = true;
  rigDraw(); const btn = $('#rigJoint span'); if (btn) btn.textContent = shortName(RG.R.bones[i].name);
}
function rigDescendants(i) { const out = []; const walk = j => RG.R.bones[j].kids.forEach(k => { if (RG.R.bones[k].main) out.push(k); walk(k); }); walk(i); return out; }
function rigMoveJoint() {
  if (!RG || RG.sel < 0) return;
  const d = RG.pivot.position.clone().sub(RG.P[RG.sel]); if (d.lengthSq() < 1e-12) return;
  const move = (i, v) => { RG.P[i].add(v); if (RG.kids) rigDescendants(i).forEach(k => RG.P[k].add(v)); };
  move(RG.sel, d);
  if (RG.mirror) { const mn = mirrorName(RG.R.bones[RG.sel].name), m = mn && RG.main.find(b => b.name === mn); if (m) move(m.i, rigV(-d.x, d.y, d.z)); }
  RG.sw = null; rigDraw();
}
function rigPose(p) {
  if (!RG) return;
  RG.pose = p;
  if (RG.prev) { scene.remove(RG.prev.group); RG.prev.group.traverse(o => { if (o.isSkinnedMesh) o.geometry.dispose(); }); RG.prev = null; }
  S.bodyMeshes.forEach(m => { m.visible = p === 'rest' && $('#bodyTog').checked; });
  if (p !== 'rest') {
    const der = rigDerive(RG.R, RG.P); if (!RG.sw) RG.sw = rigWeights(RG.R, S.B, der, RG.smooth);
    RG.prev = rigBuildModel(RG.R, der, RG.sw); scene.add(RG.prev.group);
    // joints by role (from the mapping), never by name: L = +x side, R = -x side
    const sl = RG.R.slot, get = (k, sd) => { const i = sd ? sl[k][sd] : sl[k]; return i >= 0 ? RG.prev.bones[i] : null; }, fs = S.B.face || 1;
    const X = (k, sd, deg) => rotWorld(get(k, sd), 1, 0, 0, -fs * deg), Z = (k, sd, deg) => rotWorld(get(k, sd), 0, 0, 1, deg);
    if (p === 'arms') { Z('arm', 1, 60); Z('arm', -1, -60); Z('fore', 1, 25); Z('fore', -1, -25); }
    else if (p === 'step') { X('thigh', 1, 40); X('shin', 1, -55); X('thigh', -1, -18); X('arm', 1, -25); X('arm', -1, 25); X('fore', 1, 20); X('fore', -1, 20); }
    else if (p === 'squat') { X('thigh', 1, 85); X('thigh', -1, 85); X('shin', 1, -110); X('shin', -1, -110); X('foot', 1, 25); X('foot', -1, 25); X('chest', 0, 25); X('arm', 1, 60); X('arm', -1, 60); }
    RG.prev.group.updateMatrixWorld(true);
  }
  rigViz.visible = p === 'rest'; if (TC) TC.visible = TC.enabled = p === 'rest' && RG.sel >= 0;
  document.querySelectorAll('[data-rpose]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rpose === p)));
}
function renderRigPanel() {
  const sec = $('#rigSec'), box = $('#rigBox'); if (!sec || !RG) return; sec.hidden = false;
  box.innerHTML = `<div class="mode-bar"><span>Rig</span><b>${esc(RG.name)}</b><span class="exp-tag">Experimental</span></div>
    <p class="note">Joints are placed from the default avatar. Click a joint on the body or pick it from the list, then move it with the gizmo.</p>
    <div class="row-l"><span>Joint</span><button type="button" class="bind-sel set" id="rigJoint" style="max-width:190px"><i aria-hidden="true"></i><span>${esc(shortName(RG.R.bones[RG.sel].name))}</span><svg viewBox="0 0 12 12" aria-hidden="true"><path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
    <label class="toggle"><input type="checkbox" id="rigMirror"${RG.mirror ? ' checked' : ''}> Mirror left and right</label>
    <label class="toggle"><input type="checkbox" id="rigKids"${RG.kids ? ' checked' : ''}> Move child joints too</label>
    <button class="link-btn" type="button" id="rigReset" style="justify-self:start">Reset joints</button>
    <div class="row-l"><span>Test pose</span><div class="mb-seg" role="group" aria-label="Test pose">${RIG_POSES.map(([k, l]) => `<button type="button" data-rpose="${k}" aria-pressed="${RG.pose === k}">${l}</button>`).join('')}</div></div>
    <div class="sl"><label for="rigSmooth"><span class="lbl">Smooth weights<span class="tip" tabindex="0" role="button" data-tip="How much the copied skin weights are blended across the surface. Higher gives softer bends at the joints, lower keeps them tighter." aria-label="About Smooth weights">?</span></span><output id="rigSmoothOut">${RG.smooth}</output></label>
      <input type="range" id="rigSmooth" min="0" max="10" step="1" value="${RG.smooth}"></div>
    <div class="done-row"><button class="btn" type="button" id="rigCancel">Cancel</button><button class="btn primary" type="button" id="rigBuild">Build rig</button></div>`;
}
$('#rigBox').addEventListener('click', ev => {
  if (!RG) return;
  const t = ev.target.closest('button'); if (!t) return;
  if (t.id === 'rigJoint') openJointPicker(t, { cur: RG.R.bones[RG.sel].name, bones: RG.list, noAuto: true, onHover: o => rigHover(o), onPick: v => { const b = RG.main.find(x => x.name === v); if (b) { rigPose('rest'); rigSelect(b.i); } } });
  else if (t.dataset.rpose) rigPose(t.dataset.rpose);
  else if (t.id === 'rigReset') { RG.P = RG.P0.map(v => v.clone()); RG.sw = null; rigPose('rest'); rigSelect(RG.sel); }
  else if (t.id === 'rigCancel') { exitRigMode(); status('Rig not built'); updateRigBtn(); }
  else if (t.id === 'rigBuild') rigCommit();
});
$('#rigBox').addEventListener('change', ev => {
  if (!RG) return;
  if (ev.target.id === 'rigMirror') RG.mirror = ev.target.checked;
  else if (ev.target.id === 'rigKids') RG.kids = ev.target.checked;
  else if (ev.target.id === 'rigSmooth') { RG.smooth = +ev.target.value; RG.sw = null; if (RG.pose !== 'rest') rigPose(RG.pose); }
});
$('#rigBox').addEventListener('input', ev => { if (RG && ev.target.id === 'rigSmooth') $('#rigSmoothOut').textContent = ev.target.value; });
function rigHover(o) { if (!RG) return; for (const [i, m] of RG.dots) m.scale.setScalar(m.userData.s0 || (m.userData.s0 = m.scale.x)); if (o) { const m = RG.dots.get(o.i); if (m) m.scale.setScalar(m.userData.s0 * 1.8); } }
// click a joint in the viewport
stage.addEventListener('pointerdown', ev => {
  if (!RG || ev.target !== canvas || ev.button !== 0 || RG.pose !== 'rest') return;
  if (TC && TC.axis) return;
  const r = canvas.getBoundingClientRect(), v = rigV(); let best = -1, bd = 14 * 14;
  for (const [i, m] of RG.dots) { v.copy(m.position).project(camera); if (v.z > 1) continue; const x = (v.x + 1) / 2 * r.width + r.left, y = (1 - v.y) / 2 * r.height + r.top, d = (x - ev.clientX) ** 2 + (y - ev.clientY) ** 2; if (d < bd) { bd = d; best = i; } }
  if (best >= 0) { ev.preventDefault(); ev.stopPropagation(); rigSelect(best); }
}, true);
document.addEventListener('keydown', ev => { if (RG && ev.key === 'Escape' && !$('#modalRoot').children.length && !$('#bindPick')) { exitRigMode(); status('Rig not built'); updateRigBtn(); } });

async function rigCommit() {
  if (!RG || S.busy) return;
  S.busy = true; status('Building the rig', true); await nextFrame(); await nextFrame();
  let buf, name;
  try {
    const der = rigDerive(RG.R, RG.P), sw = rigWeights(RG.R, S.B, der, RG.smooth), model = rigBuildModel(RG.R, der, sw);
    buf = await new Promise((res, rej) => new T.GLTFExporter().parse(model.group, res, rej, { binary: true }));
    name = RG.name.replace(/\.[^.]+$/, '') + '.glb';
  } catch (e) { console.error(e); S.busy = false; status('Rig build failed'); toast('Could not build the rig.'); return; }
  const key = S.avatarKey;
  exitRigMode(); S.busy = false;
  const ok = await loadCharacter(name, buf, false, { scaleMode: 'keep', key });
  if (ok) toast('Rig built. Try a pose to check it.');
}
$('#buildRigBtn').addEventListener('click', () => enterRigMode());

