/* ---------- placement gizmo while fitting ---------- */
function fitGizmoAttach() {
  if (!F || F.snap) return; const tc = gizmo(); if (!tc) return;
  if (!F.pivot) { F.pivot = new T.Group(); scene.add(F.pivot); }
  F.ghost.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(F.ghost), c = box.getCenter(new T.Vector3());
  F.pivot.position.copy(c); F.pivot.quaternion.identity(); F.pivot.scale.set(1, 1, 1);
  if (GZ_SPACE === 'local') { const q = new T.Quaternion(); placeMatrix(F.src).decompose(new T.Vector3(), q, new T.Vector3()); F.pivot.quaternion.copy(q); }
  F.pivot.updateMatrixWorld(true);
  F.gStart = F.pivot.matrixWorld.clone(); F.xf0 = F.src.place.xf ? F.src.place.xf.slice() : null;
  GZ = { onChange: fitGizmoChange, onRelease: () => fitGizmoAttach(), onGrab: null };
  tc.setMode(F.gmode || 'translate'); tc.setSpace(GZ_SPACE); tc.attach(F.pivot); tc.visible = true; tc.enabled = true;
}
function fitGizmoChange() {
  if (!F || !F.pivot) return;
  F.pivot.updateMatrixWorld(true);
  const delta = F.pivot.matrixWorld.clone().multiply(F.gStart.clone().invert()), X0 = F.xf0 ? new T.Matrix4().fromArray(F.xf0) : new T.Matrix4();
  F.src.place.xf = delta.multiply(X0).toArray(); updateGhost();
}
const GZ_IC = {
  translate: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.5v15M2.5 10h15M7.5 5 10 2.5 12.5 5M7.5 15l2.5 2.5 2.5-2.5M5 7.5 2.5 10 5 12.5M15 7.5l2.5 2.5-2.5 2.5"/></svg>',
  rotate: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 10a6 6 0 1 1-2-4.5"/><path d="M16.5 3.5V7H13"/></svg>',
  scale: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="9" width="8" height="8" rx="1.5"/><path d="M10 3h7v7M17 3l-7 7"/></svg>',
  snap: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="5" cy="14" r="2"/><circle cx="15" cy="6" r="2"/><path d="M6.5 12.5 13.5 7.5" stroke-dasharray="2 2"/></svg>',
  world: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="10" cy="10" r="7"/><path d="M3 10h14M10 3c2.2 2 3.2 4.4 3.2 7s-1 5-3.2 7c-2.2-2-3.2-4.4-3.2-7s1-5 3.2-7z"/></svg>',
  local: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M4 6.5 10 3l6 3.5v7L10 17l-6-3.5z"/><path d="M4 6.5 10 10l6-3.5M10 10v7"/></svg>',
  reset: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.6 11.2a5.6 5.6 0 1 0 1.7-5.1"/><path d="M4.3 3.7v3.1h3.1"/></svg>',
  cog: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M17.5,8.7 L17.5,11.3 L15.7,11.3 L14.9,13.1 L16.2,14.4 L14.4,16.2 L13.1,14.9 L11.3,15.7 L11.3,17.5 L8.7,17.5 L8.7,15.7 L6.9,14.9 L5.6,16.2 L3.8,14.4 L5.1,13.1 L4.3,11.3 L2.5,11.3 L2.5,8.7 L4.3,8.7 L5.1,6.9 L3.8,5.6 L5.6,3.8 L6.9,5.1 L8.7,4.3 L8.7,2.5 L11.3,2.5 L11.3,4.3 L13.1,5.1 L14.4,3.8 L16.2,5.6 L14.9,6.9 L15.7,8.7 Z"/><circle cx="10" cy="10" r="2.4"/></svg>',
  up: '<svg class="up" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 5-5 5 5"/></svg>'
};
let gzPopOpen = false;
let GZ_SPACE = 'world'; try { if (localStorage.getItem('fitt3d.gzSpace') === 'local') GZ_SPACE = 'local'; } catch (e) { /* ok */ }
function renderGzBar() {
  const bar = $('#gzBar'); if (!bar) return;
  const on = !!(F && !F.snap); bar.hidden = !on; if (!on) { gzPopOpen = false; $('#gzPop').hidden = true; return; }
  const m = F.gmode || 'translate';
  bar.innerHTML = [['translate', 'Move', 'W'], ['rotate', 'Rotate', 'E'], ['scale', 'Scale', 'R']].map(([k, l, key]) => `<button class="gz-b ic" type="button" data-fgm="${k}" aria-pressed="${m === k}" title="${l} (${key})" aria-label="${l}">${GZ_IC[k]}</button>`).join('')
    + `<span class="sep"></span><button class="gz-b" type="button" data-gza="space" aria-pressed="${GZ_SPACE === 'local'}" title="Gizmo space: ${GZ_SPACE === 'local' ? 'Local (follows the garment)' : 'World'}. Click to switch.">${GZ_SPACE === 'local' ? GZ_IC.local : GZ_IC.world}${GZ_SPACE === 'local' ? 'Local' : 'World'}</button><button class="gz-b" type="button" data-gza="reset" title="Reset position">${GZ_IC.reset}Reset</button>`
    + `<span class="sep"></span><button class="gz-b cog" type="button" data-gza="cog" aria-pressed="${gzPopOpen}" aria-expanded="${gzPopOpen}" title="Snap settings (hold Shift to snap)" aria-label="Snap settings">${GZ_IC.cog}${GZ_IC.up}</button>`;
  bar.classList.toggle('shift', shiftHeld);
  renderGzPop();
}
function renderGzPop() {
  const pop = $('#gzPop'); pop.hidden = !gzPopOpen || !F || !!F.snap; if (pop.hidden) return;
  const row = (k, l, opts) => `<div class="row-l"><span>${l}</span><div class="mb-seg" role="group" aria-label="${l} snap">${opts.map(([v, t]) => `<button type="button" data-ss="${k}" data-v="${v}" aria-pressed="${SHIFT_SNAP[k] === v}">${t}</button>`).join('')}</div></div>`;
  pop.innerHTML = `<span class="gz-h">Snap while holding Shift</span>${row('rot', 'Rotate', [[15, '15°'], [45, '45°'], [90, '90°']])}${row('scale', 'Scale', [[0.1, '0.1'], [0.5, '0.5'], [1, '1']])}${row('move', 'Move', [[0, 'Off'], [0.01, '1 cm'], [0.05, '5 cm']])}`;
  const bar = $('#gzBar'), cog = bar.querySelector('.cog');
  if (cog) { const br = bar.getBoundingClientRect(), cr = cog.getBoundingClientRect(); pop.style.setProperty('--gz-off', `${Math.round(cr.left + cr.width / 2 - (br.left + br.width / 2))}px`); }
}
$('#gzBar').addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b || !F) return;
  if (b.dataset.fgm) { F.gmode = b.dataset.fgm; if (TC) TC.setMode(F.gmode); renderGzBar(); return; }
  const a = b.dataset.gza;
  if (a === 'space') { GZ_SPACE = GZ_SPACE === 'local' ? 'world' : 'local'; try { localStorage.setItem('fitt3d.gzSpace', GZ_SPACE); } catch (e) { /* ok */ } fitGizmoAttach(); renderGzBar(); status(GZ_SPACE === 'local' ? 'Gizmo in local space' : 'Gizmo in world space'); }
  else if (a === 'reset') { const p = F.src.place; p.xf = null; p.scale = 100; p.x = p.y = p.z = p.rot = p.tilt = 0; updateGhost(); fitGizmoAttach(); status('Position reset'); }
  else if (a === 'cog') { gzPopOpen = !gzPopOpen; renderGzBar(); }
});
$('#gzPop').addEventListener('click', ev => {
  const b = ev.target.closest('[data-ss]'); if (!b) return;
  SHIFT_SNAP[b.dataset.ss] = +b.dataset.v; try { localStorage.setItem('fitt3d.shiftSnap', JSON.stringify(SHIFT_SNAP)); } catch (e) { /* ok */ }
  applyGizmoSnap(); renderGzPop();
});
document.addEventListener('pointerdown', ev => { if (gzPopOpen && !ev.target.closest('#gzPop, #gzBar')) { gzPopOpen = false; renderGzBar(); } });
function fitGizmoDetach() { if (TC) { TC.setSpace('world'); TC.detach(); TC.visible = false; TC.enabled = false; } if (F && F.pivot) { scene.remove(F.pivot); F.pivot = null; } if (GZ && GZ.onChange === fitGizmoChange) GZ = null; }
$('#fitSec').addEventListener('click', ev => {
  const cb = ev.target.closest('[data-csrc]'); if (cb && F) { F.src.fit.cageSrc = cb.dataset.csrc; renderFitPanel(); scheduleCagePreview(); if (cb.dataset.csrc === 'custom' && !F.src.cage) cageIn.click(); return; }
  const m = ev.target.closest('[data-fgm]'); if (m && F) { F.gmode = m.dataset.fgm; if (TC) TC.setMode(F.gmode); renderFitPanel(); return; }
  if (ev.target.closest('#resetPos') && F) { const p = F.src.place; p.xf = null; p.scale = 100; p.x = p.y = p.z = p.rot = p.tilt = 0; updateGhost(); fitGizmoAttach(); status('Position reset'); }
});
$('#garmentIn').addEventListener('change', ev => { const f = ev.target.files[0]; if (f) importGarment(f); ev.target.value = ''; });
