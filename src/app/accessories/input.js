/* ---------- viewport input for the accessory modes ---------- */
let accStroke = null;
stage.addEventListener('pointerdown', ev => {
  if (!AM || ev.target !== canvas || S.busy) return;
  if (AM.kind === 'mask') {
    if (ev.button !== 0 && ev.button !== 2) return;
    const h = maskHit(ev); if (!h) return;
    ev.preventDefault(); ev.stopPropagation(); controls.enabled = false;
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
    accStroke = { erase: ev.button === 2 || ev.ctrlKey, mode: ev.shiftKey ? (ev.button === 2 ? 'clamp' : 'smooth') : null, last: h.point.clone() }; paintMask(h.point, accStroke.erase, accStroke.mode);
    return;
  }
  if (TC && TC.dragging) return;
  if (ev.button !== 0) return;
  AM.down = { x: ev.clientX, y: ev.clientY };
}, true);
stage.addEventListener('pointermove', ev => {
  if (!AM) return;
  if (AM.kind === 'mask') {
    const h = ev.target === canvas ? maskHit(ev) : null;
    if (h) { const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(ray.ray.direction) > 0) n.negate();
      ringA.position.copy(h.point).addScaledVector(n, 0.002); ringA.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), n); ringA.scale.setScalar(MB.radius / 100); ringA.visible = true; }
    else ringA.visible = false;
    if (accStroke && h && h.point.distanceTo(accStroke.last) > MB.radius / 100 * 0.15) { paintMask(h.point, accStroke.erase, accStroke.mode); accStroke.last.copy(h.point); }
  }
});
stage.addEventListener('pointerup', ev => {
  if (!AM) return;
  if (accStroke) { accStroke = null; controls.enabled = true; return; }
  if (!AM.down || ev.target !== canvas) { AM.down = null; return; }
  const moved = Math.hypot(ev.clientX - AM.down.x, ev.clientY - AM.down.y); AM.down = null; if (moved > 5) return;
  if (AM.kind === 'pos' && AM.snap && !AM.snap.snapped) snapClick(ev);
  else if (AM.kind === 'latt') lattPick(ev);
}, true);
canvas.addEventListener('contextmenu', ev => { if (AM && AM.kind === 'mask') ev.preventDefault(); });
function abAction(a) {
  if (!AM) return; const A = accOf(AM.e);
  if (a === 'fill' || a === 'clear') { A.mask.forEach(m => m.fill(a === 'fill' ? 1 : 0)); AM.dirty = true; maskColors(AM.e); }
  else if (a === 'smooth') smoothMaskAll();
  else if (a === 'accept') finishMask(true);
  else if (a === 'skip') finishMask(false);
  else if (a === 'cancel') exitAccMode(false);
  else if (a === 'fit') backToFitting();
}
$('#sculptBox').addEventListener('click', ev => {
  if (!AM) return;
  const v = ev.target.closest('[data-mview]'); if (v) { MASK_VIEW.mode = v.dataset.mview; maskColors(AM.e); renderSculptBox(); return; }
  const b = ev.target.closest('[data-ab]'); if (b) abAction(b.dataset.ab);
});
$('#sculptBox').addEventListener('input', ev => { if (!AM) return; if (ev.target.id === 'abSize') { MB.radius = +ev.target.value; ev.target.previousElementSibling.querySelector('output').textContent = `${MB.radius} cm`; } });
$('#sculptBox').addEventListener('click', ev => { if (AM && ev.target.closest('[data-iso]')) { isolateView(AM, !AM.isolated); renderSculptBox(); } });
$('#fitReturn').addEventListener('click', () => backToFitting());
$('#accBanner').addEventListener('input', ev => { if (ev.target.id === 'abSize') MB.radius = +ev.target.value; });
$('#accBanner').addEventListener('click', ev => {
  const b = ev.target.closest('[data-ab]'); if (!b || !AM) return;
  const a = b.dataset.ab, A = accOf(AM.e);
  if (a === 'fill' || a === 'clear') { A.mask.forEach(m => m.fill(a === 'fill' ? 1 : 0)); AM.dirty = true; maskColors(AM.e); }
  else if (a === 'accept') finishMask(true);
  else if (a === 'skip') finishMask(false);
  else if (a === 'cancel') exitAccMode(false);
});
document.addEventListener('keydown', ev => {
  if (!AM || /^(INPUT|TEXTAREA|SELECT)$/.test((ev.target || {}).tagName || '')) return;
  if (ev.key === 'Escape') { if (AM.snap) endSnap(false); else if (AM.kind !== 'mask' || !AM.fromImport) exitAccMode(false); }
});

