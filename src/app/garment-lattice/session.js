/* ---------- edit session ---------- */
async function startGarmentLattice(e) {
  if (!e || !e.mesh || isAcc(e) || S.busy || S.fitting || K || AM) return;
  if (!e.custom) { try { await ensureSource(e); } catch (err) { toast('This garment file could not be read.'); return; } }
  const list = glOf(e);
  GL = { e, k: 0, sel: new Set(), mirror: true, fluid: false, falloff: 35, gmode: 'translate', snap: structuredClone(list), preDirty: false, lastStage: null };
  if (!list.length) { list.push(glNew('post', [3, 3, 3])); glMakeBox(e, 0); }
  S.accMode = 'glatt'; GZ = GL; setFocus(); openSec('garmentSec');
  gizmo(); if (TC) { TC.detach(); TC.setMode('translate'); TC.visible = false; TC.enabled = true; }
  GL.onGrab = glGrab; GL.onChange = glChange; GL.onRelease = glRelease;
  glBuild(); renderSculptBox();
  status('Click a lattice point, Shift + click to add more, then drag the gizmo');
}
function glCur() { return GL && GL.e.glatt[GL.k]; }
function glClearScene() {
  if (!GL) return;
  if (GL.frame) { GL.frame.traverse(o => { if (o.geometry) o.geometry.dispose(); }); scene.remove(GL.frame); GL.frame = null; }
  if (GL.ghost) { GL.ghost.traverse(o => { if (o.geometry) o.geometry.dispose(); }); scene.remove(GL.ghost); GL.ghost = null; }
}
/* rebuild the viewport for the active lattice: pose, preview and control points */
function glBuild() {
  const e = GL.e, L = glCur(); glClearScene(); if (TC) TC.detach();
  const src = e.custom, pre = L.stage === 'pre';
  if (!L.box) glMakeBox(e, GL.k);
  // pre: the body takes the fitting pose and a ghost of the imported shape is edited; post: rest pose and the fitted garment itself
  if (pre) { applyFitPose(src.pose, findPoseBones(true)); e.mesh.visible = false; glBuildGhost(); }
  else { restPose(); e.mesh.visible = !e.hidden; if (GL.preDirty) glBuildGhost(); }
  const frame = new T.Group(); frame.matrixAutoUpdate = false;
  if (pre) frame.matrix.copy(placeMatrix(src)); else { const t = editTargetsOf(e)[0]; t.updateMatrixWorld(true); frame.matrix.copy(t.matrixWorld); }
  scene.add(frame); GL.frame = frame;
  const n = lattN(L), box = glArrBox(L.box), sz = box.getSize(new T.Vector3());
  const r = Math.max(sz.x, sz.y, sz.z) * 0.012, geo = new T.SphereGeometry(r, 12, 8);
  GL.pts = []; GL.rest = [];
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    const idx = (i * n[1] + j) * n[2] + k, p = lattRest(box, n, i, j, k);
    const s = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0x5cc9d5, depthTest: false, transparent: true }));
    s.position.set(p.x + L.d[idx*3], p.y + L.d[idx*3+1], p.z + L.d[idx*3+2]); s.renderOrder = 62; s.userData = { idx, ijk: [i, j, k] };
    frame.add(s); GL.pts.push(s); GL.rest.push(p);
  }
  const lines = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: 0x8f7cf8, transparent: true, opacity: 0.8, depthTest: false }));
  lines.renderOrder = 61; frame.add(lines); GL.lines = lines;
  GL.pivot = new T.Object3D(); frame.add(GL.pivot);
  frame.updateMatrixWorld(true);
  glDrawLines(); glPaintSel(); glAttach();
  GL.lastStage = L.stage;
}
function glBuildGhost() {
  // the imported shape, placed, through the pre lattices: exactly what fitting will receive
  const e = GL.e, src = e.custom, g = new T.Group(); g.matrixAutoUpdate = false; g.matrix.copy(placeMatrix(src));
  GL.ghostParts = src.parts.map(p => {
    const geo = p.geo.clone(); geo.deleteAttribute('uv');
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0xcfd6e2, roughness: 0.85, metalness: 0, transparent: true, opacity: 0.9, side: T.DoubleSide }));
    g.add(m); return { m, src: p.geo.attributes.position.array };
  });
  scene.add(g); GL.ghost = g; g.visible = glCur().stage === 'pre'; glUpdateGhost(true);
}
let glGhostT = 0;
function glUpdateGhost(now) {
  if (!GL || !GL.ghost) return;
  const run = () => { glGhostT = 0; if (!GL || !GL.ghost) return;
    const pre = glList(GL.e, 'pre');
    for (const gp of GL.ghostParts) { const a = gp.m.geometry.attributes.position; a.array.set(gp.src); glDeform(a.array, pre); a.needsUpdate = true; gp.m.geometry.computeVertexNormals(); gp.m.geometry.computeBoundingSphere(); } };
  if (now) run(); else if (!glGhostT) glGhostT = requestAnimationFrame(run);
}
function glDrawLines() {
  const n = lattN(glCur()), P = GL.pts, pos = [], at = (i, j, k) => P[(i * n[1] + j) * n[2] + k].position;
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    const a = at(i, j, k);
    if (i + 1 < n[0]) { const b = at(i + 1, j, k); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    if (j + 1 < n[1]) { const b = at(i, j + 1, k); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    if (k + 1 < n[2]) { const b = at(i, j, k + 1); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); }
  }
  GL.lines.geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); GL.lines.geometry.computeBoundingSphere();
}
/* ---------- selection ---------- */
const glMirrorIdx = idx => { const n = lattN(glCur()), k = idx % n[2], j = Math.floor(idx / n[2]) % n[1], i = Math.floor(idx / (n[1] * n[2])); return ((n[0] - 1 - i) * n[1] + j) * n[2] + k; };
function glMoving() {
  // selected points (Δ), their mirrors (mirrored Δ), and with Fluid move the neighbours weighted by distance
  const S1 = [...GL.sel], S2 = GL.mirror ? [...new Set(S1.map(glMirrorIdx))].filter(i => !GL.sel.has(i)) : [];
  const w = new Map(); S1.forEach(i => w.set(i, [1, 0])); S2.forEach(i => w.set(i, [1, 1]));
  if (GL.fluid && S1.length) {
    const box = glArrBox(glCur().box), R = box.getSize(new T.Vector3()).length() * GL.falloff / 100;
    GL.pts.forEach((p, i) => { if (w.has(i)) return; let best = Infinity, side = 0;
      for (const s of S1) { const d = p.position.distanceTo(GL.pts[s].position); if (d < best) { best = d; side = 0; } }
      for (const s of S2) { const d = p.position.distanceTo(GL.pts[s].position); if (d < best) { best = d; side = 1; } }
      if (best < R) { const t = 1 - best / R; w.set(i, [t * t * (3 - 2 * t), side]); } });
  }
  return w;
}
function glPaintSel() {
  if (!GL || !GL.pts) return;
  const w = glMoving(), hot = new T.Color(0xffd166), base = new T.Color(0x5cc9d5), mir = new T.Color(0xf2a65a);
  GL.pts.forEach((p, i) => { const m = p.material, v = w.get(i);
    if (GL.sel.has(i)) { m.color.copy(hot); m.opacity = 1; p.scale.setScalar(1.35); }
    else if (v && v[0] >= 0.999) { m.color.copy(mir); m.opacity = 1; p.scale.setScalar(1.2); }
    else if (v) { m.color.copy(base).lerp(hot, v[0]); m.opacity = 1; p.scale.setScalar(1 + 0.2 * v[0]); }
    else { m.color.copy(base); m.opacity = GL.sel.size ? 0.7 : 1; p.scale.setScalar(1); } });
}
function glAttach() {
  if (!TC) return;
  if (!GL.sel.size) { TC.detach(); TC.visible = false; return; }
  const c = new T.Vector3(); GL.sel.forEach(i => c.add(GL.pts[i].position)); c.divideScalar(GL.sel.size);
  GL.pivot.position.copy(c); GL.pivot.quaternion.identity(); GL.pivot.scale.set(1, 1, 1); GL.pivot.updateMatrixWorld(true);
  TC.attach(GL.pivot); TC.setMode(GL.gmode); TC.visible = true; TC.enabled = true;
}
function glPick(ev) {
  setRay(ev); const h = ray.intersectObjects(GL.pts, false)[0];
  if (!h) return null; return h.object.userData.idx;
}
/* ---------- gizmo: transform every moving point by the pivot's change ---------- */
function glGrab() {
  GL.p0 = GL.pts.map(p => p.position.clone());
  GL.piv0 = GL.pivot.matrix.clone().invert(); GL.w = glMoving();
  const box = glArrBox(glCur().box), cx = (box.min.x + box.max.x) / 2;
  GL.F = new T.Matrix4().makeTranslation(cx, 0, 0).multiply(new T.Matrix4().makeScale(-1, 1, 1)).multiply(new T.Matrix4().makeTranslation(-cx, 0, 0));
}
function glChange() {
  if (!GL.p0) return;
  GL.pivot.updateMatrix();
  const D = GL.pivot.matrix.clone().multiply(GL.piv0), Dm = GL.F.clone().multiply(D).multiply(GL.F), v = new T.Vector3();
  const L = glCur();
  GL.w.forEach(([wt, side], i) => {
    const p0 = GL.p0[i]; v.copy(p0).applyMatrix4(side ? Dm : D);
    const p = GL.pts[i].position.copy(p0).lerp(v, wt), r = GL.rest[i];
    L.d[i*3] = p.x - r.x; L.d[i*3+1] = p.y - r.y; L.d[i*3+2] = p.z - r.z;
  });
  glDrawLines();
  if (L.stage === 'post') glPostApply(GL.e, false); else { GL.preDirty = true; glUpdateGhost(false); }
}
function glRelease() { GL.p0 = null; glAttach(); renderSculptBox(); }
function glGizmoMode(m) { if (!GL) return; GL.gmode = m; if (TC && GL.sel.size) TC.setMode(m); renderSculptBox(); }

stage.addEventListener('pointerdown', ev => {
  if (!GL || ev.target !== canvas || S.busy || ev.button !== 0) return;
  if (TC && (TC.dragging || TC.axis)) return;
  const idx = glPick(ev);
  if (idx === null) { GL.down = { x: ev.clientX, y: ev.clientY, shift: ev.shiftKey }; return; }
  ev.preventDefault(); ev.stopPropagation();
  if (ev.shiftKey) { if (GL.sel.has(idx)) GL.sel.delete(idx); else GL.sel.add(idx); }
  else { GL.sel.clear(); GL.sel.add(idx); }
  glPaintSel(); glAttach(); renderSculptBox();
}, true);
stage.addEventListener('pointerup', ev => {
  if (!GL || !GL.down) return; const d = GL.down; GL.down = null;
  if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 4 || d.shift || (TC && TC.dragging)) return;
  if (GL.sel.size) { GL.sel.clear(); glPaintSel(); glAttach(); renderSculptBox(); }
});
document.addEventListener('keydown', ev => {
  if (!GL || /^(INPUT|TEXTAREA|SELECT)$/.test((ev.target && ev.target.tagName) || '')) return;
  if (ev.key === 'Escape') { ev.preventDefault(); if (GL.sel.size) { GL.sel.clear(); glPaintSel(); glAttach(); renderSculptBox(); } else glEnd(false); }
  else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'a') { ev.preventDefault(); GL.pts.forEach((p, i) => GL.sel.add(i)); glPaintSel(); glAttach(); renderSculptBox(); }
}, true);

/* ---------- stack edits ---------- */
async function glSetRes(n) {
  const L = glCur(); if (n.join() === lattN(L).join()) return;
  if (lattActive(L) && !(await confirmDialog({ title: 'Change lattice resolution?', body: 'This resets the shape of this lattice.', confirm: 'Reset and change' }))) { renderSculptBox(); return; }
  const was = L.stage; Object.assign(L, glNew(L.stage, n)); glMakeBox(GL.e, GL.k);
  GL.sel.clear(); glAfterStackChange(was); glBuild(); renderSculptBox();
}
async function glSetStage(stage) {
  const L = glCur(); if (L.stage === stage) return;
  if (lattActive(L) && !(await confirmDialog({ title: `Move to ${stage === 'pre' ? 'Pre' : 'Post'} fitting?`, body: 'The lattice works in a different space there, so its shape is reset.', confirm: 'Reset and move' }))) { renderSculptBox(); return; }
  const was = L.stage; Object.assign(L, glNew(stage, lattN(L))); glMakeBox(GL.e, GL.k);
  GL.sel.clear(); glAfterStackChange(was); glBuild(); renderSculptBox();
}
function glAfterStackChange(was) { if (was === 'post' || glCur().stage === 'post') glPostApply(GL.e, false); if (was === 'pre' || glCur().stage === 'pre') { GL.preDirty = true; glUpdateGhost(true); } }
function glReset() { const L = glCur(); L.d.fill(0); glAfterStackChange(L.stage); glBuild(); renderSculptBox(); }
function glAdd() { const list = GL.e.glatt; if (list.length >= GL_MAX) return; list.push(glNew('post', [3, 3, 3])); GL.k = list.length - 1; glMakeBox(GL.e, GL.k); GL.sel.clear(); glBuild(); renderSculptBox(); }
async function glDelete() {
  const list = GL.e.glatt, L = glCur();
  if (lattActive(L) && !(await confirmDialog({ title: `Delete Lattice ${GL.k + 1}?`, body: 'Its deformation is removed from the garment.', confirm: 'Delete', danger: true }))) return;
  list.splice(GL.k, 1); glAfterStackChangeRemoved(L.stage);
  if (!list.length) { list.push(glNew('post', [3, 3, 3])); glMakeBox(GL.e, 0); }
  GL.k = Math.min(GL.k, list.length - 1); GL.sel.clear(); glBuild(); renderSculptBox();
}
function glAfterStackChangeRemoved(stage) { if (stage === 'post') glPostApply(GL.e, false); else { GL.preDirty = true; } }
async function glEnd(keep) {
  if (!GL) return;
  const g = GL, e = g.e;
  if (!keep) { e.glatt = g.snap; if (e.custom) e.custom.glatt = e.glatt; glPostApply(e, false); }
  e.glatt = (e.glatt || []).filter(L => lattActive(L)); if (e.custom) e.custom.glatt = e.glatt;
  const refit = keep && g.preDirty;
  if (TC) { TC.detach(); TC.visible = false; }
  glClearScene(); GL = null; GZ = null; S.accMode = null; setFocus();
  e.mesh.visible = !e.hidden;
  if (refit) {
    S.busy = true; status(`Refitting ${e.def.name}`, true); await nextFrame();
    try { bindCustomEntry(e); } catch (err) { console.error(err); toast('Refitting failed. The lattice was kept; try Adjust fit and pose.'); }
    S.busy = false;
  }
  setPose(S.pose); saveItem(e); relayer(); renderSculptBox(); renderLayers();
  status(keep ? `Lattice applied to ${e.def.name}` : `Discarded lattice changes on ${e.def.name}`);
}

