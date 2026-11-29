// pointer handling (capture phase so orbit only starts when the stroke misses the garment)
let spaceDown = false, bAdj = null;
const hud = () => $('#brushHud');
function showHud(ev) { const h = hud(); h.hidden = false; h.style.left = ev.clientX + 'px'; h.style.top = ev.clientY + 'px'; h.textContent = `Size ${brush.radius.toFixed(1)} cm · Strength ${Math.round(brush.strength)}%`; }
stage.addEventListener('pointerdown', ev => {
  if (!K || ev.target !== canvas) return;
  if (K.stroke && K.stroke.settling) { ev.preventDefault(); ev.stopPropagation(); return; }
  K.pen = ev.pointerType === 'pen' ? Math.max(0.05, ev.pressure || 0) : 1; if (K.partsDirty) liqRebuildParts();
  if (spaceDown && (ev.button === 1 || ev.button === 0)) {
    ev.preventDefault(); ev.stopPropagation(); controls.enabled = false;
    bAdj = { x: ev.clientX, y: ev.clientY, r: brush.radius, s: brush.strength }; showHud(ev);
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
    return;
  }
  if (ev.button !== 0 && ev.button !== 2) return;
  if (K.clothMode && CL) return;   // the cloth preview is playing: the mouse orbits
  if (ev.button === 2 && (brush.tool === 'grab' || brush.tool === 'liquid')) return;
  const nav = (typeof VIEW !== 'undefined' && VIEW.orbit) || 'default';
  if (nav === 'maya' && ev.altKey) return; // Alt+LMB orbits in Maya mode
  const h = sculptHit(ev); if (!h) return;
  if (K.wrinkleMode) { controls.enabled = false; ev.preventDefault(); try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ } wrkDown(h, ev.button === 2); return; }
  controls.enabled = false; ev.preventDefault();
  try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
  if (K.clothMode) {   // cloth mask paint: its own undo, the shape is never touched
    const inv = ev.button === 2 || ev.ctrlKey || (nav !== 'maya' && ev.altKey);
    clPushUndo(); K.stroke = { cloth: true, last: h.point.clone(), invert: inv, mode: ev.shiftKey ? (ev.button === 2 ? 'clamp' : 'smooth') : null };
    dab(h, inv); return;
  }
  const before = snapshotBind(); K.undo.push(before); if (K.undo.length > 30) K.undo.shift(); K.redo = [];
  if (K.liquidMode) liqBake(); else sculptBake();
  if (nav === 'maya' && ev.altKey) return;
  const inv = ev.button === 2 || ev.ctrlKey || (nav !== 'maya' && ev.altKey);
  K.stroke = { before, last: h.point.clone(), invert: inv, mode: (K.blendMode || brush.tool === 'pin') && ev.shiftKey ? (ev.button === 2 ? 'clamp' : 'smooth') : null, W0: K.parts.map(p => p.wd.W.slice()), f0: [] };
  if (brush.tool === 'grab') beginGrab(h); else if (brush.tool === 'liquid') beginLiquid(h); else dab(h, inv);
}, true);
stage.addEventListener('pointermove', ev => {
  if (!K) return;
  if (ev.pointerType === 'pen') K.pen = Math.max(0.05, ev.pressure || 0);
  if (bAdj) {
    brush.radius = Math.max(0.5, Math.min(25, bAdj.r + (ev.clientX - bAdj.x) * 0.05));
    brush.strength = Math.max(1, Math.min(100, bAdj.s - (ev.clientY - bAdj.y) * 0.35));
    showHud(ev); ring.scale.setScalar(brush.radius / 100);
    const r = $('#br-radius'), st = $('#br-strength');
    if (r) { r.value = brush.radius; $('#bo-radius').textContent = `${brush.radius.toFixed(1)} cm`; }
    if (st) { st.value = Math.round(brush.strength); $('#bo-strength').textContent = `${Math.round(brush.strength)}%`; }
    return;
  }
  if (K.wrinkleMode) { const h = ev.target === canvas ? sculptHit(ev) : null; showRing(h); if (h) ring.scale.setScalar(Math.max(0.004, K.e.wrk.sets[K.wrkSet || 0].width / 200)); if (K.wrkDraw) wrkMove(h); return; }
  if (K.stroke && brush.tool === 'grab') { moveGrab(ev); return; }
  if (K.stroke && K.stroke.liq) { if (!K.stroke.settling) moveLiquid(ev); return; }
  const h = ev.target === canvas ? sculptHit(ev) : null; showRing(h);
  if (K.stroke && h && h.point.distanceTo(K.stroke.last) > brush.radius / 100 * 0.12) { dab(h, K.stroke.invert); K.stroke.last.copy(h.point); }
}, true);
window.addEventListener('pointerup', () => { if (bAdj) { bAdj = null; if (!spaceDown) hud().hidden = true; } if (K && K.wrkDraw) wrkUp(); if (K && K.stroke) endStroke(); controls.enabled = true; });
window.addEventListener('keyup', ev => { if (ev.code === 'Space') { spaceDown = false; if (!bAdj) hud().hidden = true; } });
window.addEventListener('blur', () => { spaceDown = false; });
window.addEventListener('keydown', ev => {
  if (!K || /INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) return;
  if (ev.code === 'Space') { ev.preventDefault(); spaceDown = true; return; }
  if (ev.key === 'Escape') sculptCancel();   // other sculpt keys are programmable shortcuts (Settings > Keyboard shortcuts)
});

