/* ---------- selection ---------- */
function selectGarment(id) {
  if (S.fitting) return;
  if (K && K.e.def.id !== id) endSculpt();
  const before = S.selected;
  S.selected = S.selected === id && !K ? null : id;
  if (before && before !== S.selected) S.prevSelected = before;
  renderLayers(); renderSculptBox(); if (typeof renderLibrary === 'function') renderLibrary();
  if (S.selected) { openSec('garmentSec'); status(`Selected ${S.equipped.get(id).def.name}`); }
  if (typeof scheduleSave === 'function') scheduleSave();
}
const ray = new T.Raycaster(), ndc = new T.Vector2();
function setRay(ev) { const r = canvas.getBoundingClientRect(); ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); }
function pickGarmentAt(ev) {
  if (!S.equipped.size) return null;
  setRay(ev);
  const mats = currentMats(), proxies = [];
  for (const [id, e] of S.equipped) for (const t of targetsOf(e)) {
    const wd = worldData(t, mats), g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(wd.W, 3)); g.setIndex(new T.BufferAttribute(wd.w.tris, 1));
    const pm = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })); pm.userData.id = id; pm.updateMatrixWorld(); proxies.push(pm);
  }
  const hit = ray.intersectObjects(proxies, false)[0];
  proxies.forEach(p => { p.geometry.dispose(); p.material.dispose(); });
  return hit ? hit.object.userData.id : null;
}
let downAt = null;
stage.addEventListener('pointerdown', ev => { if (ev.target === canvas) downAt = { x: ev.clientX, y: ev.clientY, t: performance.now() }; }, true);
stage.addEventListener('pointerup', ev => {
  if (!downAt || ev.target !== canvas || K || S.fitting || S.accMode || S.rigging) { downAt = null; return; }
  const moved = Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y), dt = performance.now() - downAt.t; downAt = null;
  if (moved > 5 || dt > 400) return;
  const id = pickGarmentAt(ev); if (id) selectGarment(id);
}, true);

