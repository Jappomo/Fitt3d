/* ---------- the mode ---------- */
function startCloth() {
  const e = S.equipped.get(S.selected); if (!e || isAcc(e) || !SETTINGS.exp.clothSim) return;
  startSculpt(); if (!K) return;
  K.clothMode = true; K.session.cloth = clClone(e.cloth); clothOf(e); K.clUndo = []; K.clRedo = [];
  const b = new T.Box3(), v = new T.Vector3();
  K.parts.forEach(p => { const W = p.wd.W; for (let i = 0; i < p.wd.m; i++) b.expandByPoint(v.set(W[i*3], W[i*3+1], W[i*3+2])); });
  K.clBox = { min: b.min.clone(), max: b.max.clone(), cy: (b.min.y + b.max.y) / 2, cz: (b.min.z + b.max.z) / 2 };
  brush.tool = 'cloth'; renderSculptBox(); showBlendPaint(true); clArrows(true);
  status(`Cloth dynamics on ${e.def.name}. Paint where the fabric may move, then press Play.`);
}
function clOut(k, v) { return k === 'maxDist' ? `${v} cm` : k === 'thick' ? `${v} mm` : k === 'wind' ? `${v} m/s` : k === 'wHead' ? `${v}°` : k === 'iters' ? `${v}` : `${v}%`; }
function clothPanelHTML(e, nm) {
  const P = clothOf(e).p, pl = !!CL, mk = hasClothMask(e);
  const sl = (k, label, min, max, step, val, off) => pSlider(k, label, CL_TIPS[k], min, max, step, val, clOut(k, val), `data-cl="${k}"`, off);
  const opts = Object.entries(CLOTH_PRESETS).map(([k, [l]]) => `<option value="${k}"${P.preset === k ? ' selected' : ''}>${l}</option>`).join('') + `<option value="custom"${P.preset === 'custom' ? ' selected' : ''} disabled>Custom</option>`;
  return `<div class="mode-bar"><span>Cloth</span><b>${nm}</b><span class="exp-tag">Experimental</span></div>
    ${pHead('Mask', CL_TIPS.mask)}
    ${maskViewHTML('Follows body', 'Moves freely')}
    <div class="sliders">
      ${pSlider('radius', 'Size', 'Size of the brush.', 0.5, 25, 0.5, brush.radius, `${brush.radius.toFixed(1)} cm`, null, pl)}
      ${pSlider('strength', 'Strength', 'How fast the brush paints.', 1, 100, 1, Math.round(brush.strength), `${Math.round(brush.strength)}%`, null, pl)}
    </div>
    <div class="pg-checks">${pCheck('br-mirror', 'Mirror left and right', BR_TIPS.mirror, brush.mirror)}</div>
    <div class="whole-row"><button class="btn small" type="button" data-cw="1"${pl ? ' disabled' : ''}>Fill</button><button class="btn small" type="button" data-cw="0"${pl ? ' disabled' : ''}>Clear</button><button class="btn small" type="button" data-cw="smooth"${pl ? ' disabled' : ''}>Smooth</button><button class="btn small" type="button" data-cw="grad" data-tip="${pq(CL_TIPS.grad)}"${pl ? ' disabled' : ''}>Top to hem</button></div>
    ${pHead('Fabric')}
    <div class="row-l"><span class="lbl">Preset${pTip(CL_TIPS.preset, 'About Preset')}</span><select class="clip-sel" id="clPreset" aria-label="Fabric preset">${opts}</select></div>
    <div class="sliders">
      ${sl('stretch', 'Stretch stiffness', 0, 100, 1, P.stretch)}
      ${sl('bend', 'Bend stiffness', 0, 100, 1, P.bend)}
      ${sl('weight', 'Weight', 0, 100, 1, P.weight)}
      ${sl('damping', 'Damping', 0, 100, 1, P.damping)}
      ${sl('drag', 'Air drag', 0, 100, 1, P.drag)}
      ${sl('maxDist', 'Max distance', 0, 50, 0.5, P.maxDist)}
      ${sl('thick', 'Thickness', 0, 30, 0.5, P.thick)}
      ${sl('friction', 'Friction', 0, 100, 1, P.friction)}
    </div>
    ${pHead('Forces', 'Drag the ball at the tip of the cyan (wind) or amber (gravity) arrow in the viewport to point it. Turn the view to reach every direction.')}
    <div class="sliders">
      ${sl('gravity', 'Gravity', 0, 200, 1, P.gravity)}
      ${sl('wind', 'Wind', 0, 20, 0.5, P.wind)}
      ${sl('wHead', 'Wind heading', 0, 359, 1, clHead(P))}
      ${sl('turb', 'Turbulence', 0, 100, 1, P.turb)}
    </div>
    ${pHead('Preview')}
    <div class="sliders">${sl('iters', 'Quality', 2, 24, 1, P.iters)}</div>
    <div class="pg-btns">
      ${pBtn('clPlay', pl ? 'Stop' : 'Play', pl ? CL_IC.stop : CL_IC.play, CL_TIPS.play, !pl && !mk)}${pBtn('clRestart', 'Restart', P_IC.reset, 'Starts the simulation again from the fitted shape.', !pl)}
      ${pBtn('sUndo', 'Undo', P_IC.undo)}${pBtn('clDirs', 'Reset arrows', CL_IC.dirs, CL_TIPS.dirs)}
    </div>
    <p class="note">${CL_TIPS.export}</p>
    <div class="done-row"><button class="btn" type="button" id="sCancel">Cancel</button><button class="btn primary" type="button" id="sDone">Done</button></div>`;
}
$('#sculptBox').addEventListener('click', ev => {
  if (ev.target.closest('#gCloth') && !ev.target.closest('.tip')) { startCloth(); return; }
  if (!K || !K.clothMode) return;
  const v = ev.target.closest('[data-mview]'); if (v) { MASK_VIEW.mode = v.dataset.mview; if (!CL) showBlendPaint(true); renderSculptBox(); return; }
  const w = ev.target.closest('[data-cw]'); if (w && !w.disabled) { clWhole(w.dataset.cw); return; }
  const t = ev.target.closest('button'); if (!t || t.disabled) return;
  if (t.id === 'clPlay') { if (CL) clStop(); else clPlay(); }
  else if (t.id === 'clRestart') clRestart();
  else if (t.id === 'clDirs') { const P = clothOf(K.e).p, d = CLOTH_DEF(); P.gDir = d.gDir; P.wDir = d.wDir; clArrowsPlace(); renderSculptBox(); status('Gravity points down and the wind toward the back'); }
});
$('#sculptBox').addEventListener('input', ev => {
  const k = ev.target.dataset.cl; if (!k || !K || !K.clothMode) return;
  const P = clothOf(K.e).p, v = +ev.target.value, o = $('#bo-' + k); if (o) o.textContent = clOut(k, v);
  if (k === 'wHead') { const d = clNorm(P.wDir), y = Math.max(-0.99, Math.min(0.99, d[1])), h = Math.sqrt(1 - y * y), a = v * Math.PI / 180; P.wDir = [Math.sin(a) * h, y, Math.cos(a) * h]; }
  else { P[k] = v; if (CLOTH_PRESETS.cotton[1][k] !== undefined && P.preset !== 'custom') { P.preset = 'custom'; const sel = $('#clPreset'); if (sel) sel.value = 'custom'; } }
  if (k === 'wHead' || k === 'wind' || k === 'gravity') clArrowsPlace();
});
$('#sculptBox').addEventListener('change', ev => {
  if (ev.target.id !== 'clPreset' || !K || !K.clothMode) return;
  const P = clothOf(K.e).p, pr = CLOTH_PRESETS[ev.target.value]; if (!pr) return;
  Object.assign(P, pr[1]); P.preset = ev.target.value; renderSculptBox(); status(`Fabric preset: ${pr[0]}`);
});

