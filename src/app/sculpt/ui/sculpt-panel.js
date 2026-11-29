/* ---------- sculpt panel ---------- */
function renderSculptBox() {
  const box = $('#sculptBox'); if (!box) return;
  fitCheckSync();
  const e = S.selected && S.equipped.get(S.selected);
  $('#sculptDesel').hidden = !e || !!K || !!S.accMode;
  const fr = $('#fitReturn'); if (fr) fr.hidden = true;
  if (GL) { box.innerHTML = glPanelHTML(GL.e, GL.e.def.name.replace(/</g, '')); return; }
  if (e && isAcc(e) && !K) { box.innerHTML = accPanelHTML(e); return; }
  if (!e) { box.innerHTML = `<div class="empty-sel"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3 3.5 5.5 5 9l2-1v9h6V8l2 1 1.5-3.5L13 3c-.5 1.2-1.6 2-3 2s-2.5-.8-3-2z"/></svg>Nothing selected</div>`; return; }
  const nm = e.def.name.replace(/</g, ''), th = e.def.thumb ? `style="background-image:url('${e.def.thumb}')"` : '';
  const sec = e.def.tag && S.sections ? (S.sections.find(x => x.id === e.def.tag) || {}).name : '';
  if (!K) {
    box.innerHTML = `<div class="g-head"><i class="g-thumb" ${th}></i><div><b class="g-name">${nm}<button type="button" class="g-ren" data-grename title="Rename" aria-label="Rename"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16h3.2L16 7.2 12.8 4 4 12.8V16Z"/></svg></button></b><span>${sec || 'Garment'}${e.sculptDelta ? ' · sculpted' : ''}</span></div></div>
      ${e.def.custom ? `<button class="btn block" type="button" id="gAdjust"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="10" cy="4" r="1.8"/><path d="M4 8.5 10 7l6 1.5M10 7v5.5M10 12.5l-3 5M10 12.5l3 5"/></svg>Adjust fit and pose</button>` : ''}
      <button class="btn block" type="button" id="sculptGo"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 16c3 0 4-1.5 4-3.5a2.5 2.5 0 0 1 5 0c0 2-2 3.5-5 3.5M11 9.5l5.5-6"/></svg>Sculpt garment</button>
      ${e.def.custom ? `<button class="btn block" type="button" id="gLattice">${MIc('<rect x="3" y="3" width="14" height="14" rx="1.5"/><path d="M3 10h14M10 3v14"/><circle cx="10" cy="10" r="1.6"/>')}Lattice deform${(e.glatt || []).length ? `<span class="tg-val">${e.glatt.length} active</span>` : ''}</button>` : ''}
      ${SETTINGS.exp.liquidCage ? `<button class="btn block" type="button" id="gLiquid">${MIc('<path d="M10 2.8c2.6 3.3 4.6 5.9 4.6 8.6a4.6 4.6 0 0 1-9.2 0c0-2.7 2-5.3 4.6-8.6z"/><path d="M7.8 12.2a2.3 2.3 0 0 0 2 2"/>')}Liquid cage<span class="exp-tag" style="margin-left:auto">Experimental</span></button>` : ''}
      ${SETTINGS.exp.wrinkles && wrkOn(e) ? `<button class="btn block" type="button" id="gWrinkle">${MIc('<path d="M3 7c2-2 3 2 5 0s3 2 5 0 3 2 4 0"/><path d="M3 12c2-2 3 2 5 0s3 2 5 0 3 2 4 0"/>')}Wrinkle lines${e.wrk && e.wrk.lines && e.wrk.lines.length ? `<span class="tg-val">${e.wrk.lines.length}</span>` : ''}<span class="exp-tag" style="margin-left:${e.wrk && e.wrk.lines && e.wrk.lines.length ? '8px' : 'auto'}">Experimental</span></button>` : ''}
      ${easeHTML(e)}
      ${layerTransHTML(e)}
      ${layerForcesHTML(e)}
      ${SETTINGS.exp.clothSim ? `<button class="btn block" type="button" id="gCloth">${MIc(CL_IC.cloth)}Cloth dynamics<span class="exp-tag" style="margin-left:auto">Experimental</span></button>` : ''}`;
    return;
  }
  if (K.wrinkleMode) { box.innerHTML = wrinklePanelHTML(e, nm); return; }
  if (K.blendMode) { box.innerHTML = blendPanelHTML(e, nm); return; }
  if (K.liquidMode) { box.innerHTML = liquidPanelHTML(e, nm); return; }
  if (K.clothMode) { box.innerHTML = clothPanelHTML(e, nm); return; }
  box.innerHTML = sculptPanelHTML(e, nm);
}
$('#sculptBox').addEventListener('click', ev => {
  const r = ev.target.closest('[data-grename]'); if (!r || !S.selected) return; ev.stopPropagation();
  const e = S.equipped.get(S.selected), b = r.closest('.g-name'); if (!e || !b) return;
  const inp = document.createElement('input'); inp.className = 'g-name-in'; inp.value = e.def.name; inp.setAttribute('aria-label', 'Name');
  b.replaceWith(inp); inp.focus(); inp.select();
  let fin = false; const done = keep => { if (fin) return; fin = true; if (keep) renameItem(e.def.id, inp.value); renderSculptBox(); renderLayers(); };
  inp.addEventListener('keydown', k => { if (k.key === 'Enter') done(true); if (k.key === 'Escape') done(false); k.stopPropagation(); });
  inp.addEventListener('blur', () => done(true));
});
$('#sculptDesel').addEventListener('click', () => { S.selected = null; renderSculptBox(); renderLayers(); if (typeof renderLibrary === 'function') renderLibrary(); if (typeof scheduleSave === 'function') scheduleSave(); });
$('#sculptBox').addEventListener('click', ev => {
  const t = ev.target.closest('button'); if (!t) return;
  if (t.id === 'sculptGo') startSculpt();
  else if (t.id === 'gLiquid') startLiquid();
  else if (t.id === 'gAdjust') { const e = S.equipped.get(S.selected); if (e && e.custom && !S.busy) openFitting(e.custom, e.def.id); }
  else if (t.id === 'gBlendClear') { const e = S.equipped.get(S.selected); if (e) { e.blendW = null; saveItem(e); relayer(); renderSculptBox(); } }
  else if (t.dataset.tool) { brush.tool = t.dataset.tool; renderSculptBox(); showBlendPaint(brush.tool === 'blend' || brush.tool === 'pin'); }
  else if (t.id === 'sUndo') sculptUndo();
  else if (t.id === 'sFix') sculptFixClipping();
  else if (t.id === 'sReset') sculptReset();
  else if (t.id === 'sCancel') sculptCancel();
  else if (t.id === 'sDone') { const n = K && K.e.def.name, lq = K && K.liquidMode, cm = K && K.clothMode; endSculpt(); status(lq ? `Liquid cage applied to ${n}` : cm ? `Cloth settings saved on ${n}` : `Finished sculpting ${n}`); }
});
let relayT = 0;
function relayer() { clearTimeout(relayT); relayT = setTimeout(() => { if (S.busy || K) return; S.busy = true; status('Updating layers', true);
  requestAnimationFrame(() => { try { resolveLayers(); } catch (err) { console.error(err); } S.busy = false; status('Layers updated'); }); }, 60); }
$('#sculptBox').addEventListener('change', ev => {
  if (ev.target.id === 'gBlend') { const e = S.equipped.get(S.selected); if (!e) return; e.blend = +ev.target.value; saveItem(e); relayer(); const tv = $('#ltToggle .tg-val'); if (tv) tv.textContent = e.blend ? e.blend + ' cm' : 'off'; }
});
$('#sculptBox').addEventListener('input', ev => {
  const k = ev.target.dataset.br; if (!k) return;
  brush[k] = parseFloat(ev.target.value); $('#bo-' + k).textContent = k === 'radius' ? `${brush[k].toFixed(1)} cm` : k === 'lqReach' ? `${brush[k]} cm` : k === 'ease' ? `${brush[k]} mm` : `${Math.round(brush[k])}%`;
});
$('#sculptBox').addEventListener('change', ev => {
  if (ev.target.id === 'br-mirror') brush.mirror = ev.target.checked;
  if (ev.target.id === 'gBlend') { const o = $('#gBlendOut'); if (o) o.textContent = `${ev.target.value} cm`; return; }
});
renderSculptBox(); renderLayers();

