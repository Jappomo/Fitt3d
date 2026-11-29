/* ---------- panel ---------- */
const GL_RES = [[2, '2 × 2'], [3, '3 × 3']];
function glPanelHTML(e, nm) {
  const list = e.glatt, L = glCur(), n = lattN(L), cube = n[0] === n[1] && n[1] === n[2] && (n[0] === 2 || n[0] === 3);
  const resSel = cube ? String(n[0]) : 'custom';
  const rows = list.map((x, k) => `<button type="button" class="gl-row" data-glk="${k}" aria-pressed="${k === GL.k}"><b>Lattice ${k + 1}</b><span>${x.stage === 'pre' ? 'Pre fitting' : 'Post fitting'} · ${lattN(x).join('×')}</span>${lattActive(x) ? '<i class="gl-dot" title="Has changes"></i>' : ''}</button>`).join('');
  const num = (ax, v) => `<label class="gl-num"><span>${ax}</span><input type="number" min="2" max="${GL_RES_MAX}" step="1" value="${v}" data-glres="${'xyz'.indexOf(ax.toLowerCase())}"></label>`;
  return `<div class="mode-bar"><span>Lattice</span><b>${nm}</b></div>
    <div class="gl-stack">${rows}${list.length < GL_MAX ? `<button type="button" class="link-btn" data-gl="add">+ Add lattice</button>` : ''}</div>
    <div class="row-l"><span class="lbl">Stage</span><div class="mb-seg" role="group" aria-label="Stage">${[['pre', 'Pre fitting'], ['post', 'Post fitting']].map(([v, l]) => `<button type="button" data-glstage="${v}" aria-pressed="${L.stage === v}">${l}</button>`).join('')}</div></div>
    <div class="row-l"><span class="lbl">Resolution</span><div class="mb-seg" role="group" aria-label="Resolution">${GL_RES.map(([v, l]) => `<button type="button" data-glcube="${v}" aria-pressed="${resSel === String(v)}">${l}</button>`).join('')}<button type="button" data-glcube="custom" aria-pressed="${resSel === 'custom'}">Custom</button></div></div>
    ${resSel === 'custom' || GL.custom ? `<div class="gl-nums">${num('X', n[0])}${num('Y', n[1])}${num('Z', n[2])}<span class="note">2 to ${GL_RES_MAX} points per side</span></div>` : ''}
    <p class="note">${L.stage === 'pre' ? 'Shapes the imported garment before fitting. The fit is recalculated when you click Done.' : 'Shapes the fitted garment, on top of sculpting. Updates live.'}</p>
    <div class="row-l"><span class="lbl">Gizmo</span><div class="mb-seg" role="group" aria-label="Gizmo">${[['translate', 'Move'], ['rotate', 'Rotate'], ['scale', 'Scale']].map(([k, l]) => `<button type="button" data-glgm="${k}" aria-pressed="${GL.gmode === k}">${l}</button>`).join('')}</div></div>
    ${snapRow()}
    <label class="toggle"><input type="checkbox" id="glMirror"${GL.mirror ? ' checked' : ''}> Mirror selection</label>
    <button type="button" class="btn block gl-fluid" id="glFluid" aria-pressed="${GL.fluid}">${MIc('<path d="M3 13c2.5 0 3-6 7-6s4.5 6 7 6"/><circle cx="10" cy="7" r="1.6"/>')}Fluid move</button>
    ${GL.fluid ? `<div class="sl"><label for="glFall"><span class="lbl">Falloff</span><output id="glFallO">${GL.falloff}%</output></label><input type="range" id="glFall" min="5" max="100" step="1" value="${GL.falloff}"></div>` : ''}
    <p class="note">${GL.sel.size ? `${GL.sel.size} point${GL.sel.size > 1 ? 's' : ''} selected. ` : ''}Click a point to select it, <span class="kbd">Shift</span> + click to add or remove, <span class="kbd">Ctrl A</span> selects all, <span class="kbd">Esc</span> clears.</p>
    <div class="done-row"><button class="btn small" type="button" data-gl="reset">Reset lattice</button><button class="btn small" type="button" data-gl="delete">Delete lattice</button></div>
    <div class="done-row"><button class="btn" type="button" data-gl="cancel">Cancel</button><button class="btn primary" type="button" data-gl="done">Done</button></div>`;
}
$('#sculptBox').addEventListener('click', async ev => {
  if (!GL) { const b = ev.target.closest('#gLattice'); if (b) { const e = S.equipped.get(S.selected); if (e) startGarmentLattice(e); } return; }
  const t = ev.target.closest('button'); if (!t || S.busy) return;
  if (t.dataset.glk != null) { const k = +t.dataset.glk; if (k !== GL.k) { GL.k = k; GL.sel.clear(); GL.custom = false; glBuild(); renderSculptBox(); } return; }
  if (t.dataset.glstage) return glSetStage(t.dataset.glstage);
  if (t.dataset.glcube) { const v = t.dataset.glcube; if (v === 'custom') { GL.custom = true; renderSculptBox(); } else { GL.custom = false; glSetRes([+v, +v, +v]); } return; }
  if (t.dataset.glgm) return glGizmoMode(t.dataset.glgm);
  if (t.id === 'glFluid') { GL.fluid = !GL.fluid; glPaintSel(); renderSculptBox(); return; }
  const a = t.dataset.gl;
  if (a === 'add') glAdd(); else if (a === 'reset') glReset(); else if (a === 'delete') glDelete();
  else if (a === 'cancel') glEnd(false); else if (a === 'done') glEnd(true);
});
$('#sculptBox').addEventListener('change', ev => {
  if (!GL) return; const t = ev.target;
  if (t.id === 'glMirror') { GL.mirror = t.checked; glPaintSel(); }
  else if (t.dataset.glres != null) { const n = lattN(glCur()).slice(); n[+t.dataset.glres] = Math.max(2, Math.min(GL_RES_MAX, Math.round(+t.value) || 2)); glSetRes(n); }
});
$('#sculptBox').addEventListener('input', ev => {
  if (!GL || ev.target.id !== 'glFall') return; GL.falloff = +ev.target.value; const o = $('#glFallO'); if (o) o.textContent = GL.falloff + '%'; glPaintSel();
});

