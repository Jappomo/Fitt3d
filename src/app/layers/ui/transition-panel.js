/* ---------- Layer transition group + transition paint mode ---------- */
let ltOpen = UIMEM.get('transition', false);
const ISO_IC = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="3.2"/><path d="M10 2.5v2.5M10 15v2.5M2.5 10H5M15 10h2.5"/></svg>';
function isoBtnHTML(on) { return `<button class="btn block iso-btn" type="button" data-iso aria-pressed="${!!on}">${ISO_IC}Isolate object</button>`; }
function maskViewHTML(lo, hi) {
  return `<div class="row-l"><span>View</span><div class="mb-seg" role="group" aria-label="Paint colours"><button type="button" data-mview="bw" aria-pressed="${MASK_VIEW.mode === 'bw'}">Black · white</button><button type="button" data-mview="heat" aria-pressed="${MASK_VIEW.mode === 'heat'}">Heat map</button></div></div>
      <div class="mask-legend ${MASK_VIEW.mode}"></div><div class="mask-leg-l"><span>${lo}</span><span>${hi}</span></div>`;
}
function layerTransHTML(e) {
  const v = e.blend ?? LAYER_BLEND_DEFAULT, painted = e.blendW && e.blendW.some(a => a && a.some(x => x > 0));
  const head = `<button class="btn block lf-toggle" type="button" id="ltToggle" aria-expanded="${ltOpen}"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 15h4c3 0 3-6 6-6h4"/><path d="M3 5h14" stroke-dasharray="2 2.5"/></svg>Layer transition<span class="tg-val">${v ? v + ' cm' : 'off'}${painted ? ' · painted' : ''}</span><svg class="chev" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 8 4 4 4-4"/></svg></button>`;
  if (!ltOpen) return head;
  return head + `<div class="lf-panel">
    <div class="sl"><label for="gBlend"><span class="lbl">Distance<span class="tip" tabindex="0" role="button" data-tip="Where this garment hangs past the edge of a garment underneath it (a shirt over the waistband of trousers), the lift is carried on and faded out over this distance instead of dropping straight to the skin. 0 turns it off." aria-label="About Layer transition">?</span></span><output id="gBlendOut">${v} cm</output></label>
      <input type="range" id="gBlend" min="0" max="20" step="0.5" value="${v}"></div>
    <button class="btn block lt-paint" type="button" id="gBlendPaint"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 3.5 16.5 6.5 8 15H5v-3z"/><path d="M4 17.5h12" stroke-dasharray="2 2"/></svg>Paint transition<span class="tip" tabindex="0" role="button" data-tip="${TOOL_TIPS.blend.replace(/"/g, '&quot;')}" aria-label="About the Layer transition brush" style="margin-left:auto">?</span></button>
    ${painted ? '<p class="note">Painted transition weights are active. <button class="link-btn" type="button" id="gBlendClear">Clear painted weights</button></p>' : ''}
  </div>`;
}
function blendPanelHTML(e, nm) {
  return `<div class="mode-bar"><span>Transition</span><b>${nm}</b></div>
    <p class="note">Paint where this garment keeps the lift from the garment underneath past its edge. Right click erases, <span class="kbd">Shift</span> smooths, <span class="kbd">Shift</span> + right click clamps. Layers update when you release the brush.</p>
    ${maskViewHTML('No lift', 'Full lift')}
    ${isoBtnHTML(K.isolated)}
    <div class="sliders">
      <div class="sl"><label for="br-radius">Brush size<output id="bo-radius">${brush.radius.toFixed(1)} cm</output></label><input type="range" id="br-radius" data-br="radius" min="0.5" max="25" step="0.5" value="${brush.radius}"></div>
      <div class="sl"><label for="br-strength">Strength<output id="bo-strength">${Math.round(brush.strength)}%</output></label><input type="range" id="br-strength" data-br="strength" min="1" max="100" step="1" value="${Math.round(brush.strength)}"></div>
    </div>
    <label class="toggle"><input type="checkbox" id="br-mirror"${brush.mirror ? ' checked' : ''}> Mirror left and right</label>
    <div class="row-l"><span>Whole garment</span></div>
    <div class="whole-row"><button class="btn small" type="button" data-tb="1">Fill</button><button class="btn small" type="button" data-tb="0">Clear</button><button class="btn small" type="button" data-tb="smooth">Smooth</button></div>
    <div class="done-row"><button class="btn" type="button" id="sCancel">Cancel</button><button class="btn primary" type="button" id="sDone">Done</button></div>`;
}
function startBlendPaint() {
  const e = S.equipped.get(S.selected); if (!e || isAcc(e)) return;
  startSculpt(); if (!K) return;
  K.blendMode = true; K.blend0 = e.blendW ? e.blendW.map(a => a && a.slice()) : null;
  brush.tool = 'blend'; renderSculptBox(); showBlendPaint(true);
  status(`Painting the layer transition on ${e.def.name} · right click erases`);
}
$('#sculptBox').addEventListener('click', ev => {
  if (ev.target.closest('#ltToggle')) { ltOpen = !ltOpen; UIMEM.set('transition', ltOpen); renderSculptBox(); return; }
  if (ev.target.closest('#gBlendPaint') && !ev.target.closest('.tip')) { startBlendPaint(); return; }
  if (!K || !K.blendMode) return;
  const v = ev.target.closest('[data-mview]'); if (v) { MASK_VIEW.mode = v.dataset.mview; showBlendPaint(true); renderSculptBox(); return; }
  if (ev.target.closest('[data-iso]')) { isolateView(K, !K.isolated); renderSculptBox(); return; }
  const f = ev.target.closest('[data-tb]'); if (f && f.dataset.tb === 'smooth') { smoothBlendAll(); saveItem(K.e); reapplyTransition(); return; }
  if (f) { blendWeights(K.e).forEach(w => w.fill(+f.dataset.tb)); saveItem(K.e); showBlendPaint(true); reapplyTransition(); }
});

