/* ---------------- UI ---------------- */
const CATS = ['All', 'Tops', 'Bottoms', 'Full body', 'Shoes', 'Accessories', 'Custom'];
function svgIcon(id) { return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${ICONS[id]}"/></svg>`; }
function renderGrid() { if (typeof renderLibrary === 'function') renderLibrary(); }
function renderPoses() {
  const seg = $('#poses'), sel = $('#clipSel');
  $('#vtPose').hidden = !S.skeleton;
  seg.innerHTML = POSE_GROUPS.map(([g, items]) => `<div class="fly-group"><span class="fly-label">${g}</span>${items.map(([k, l]) => `<button class="chip" type="button" data-p="${k}" aria-pressed="${S.pose === k}">${l}</button>`).join('')}</div>`).join('');
  sel.hidden = !S.clips.length;
  sel.innerHTML = `<option value="">Clips from file</option>` + S.clips.map((c, i) => `<option value="clip:${i}"${S.pose === 'clip:' + i ? ' selected' : ''}>${(c.name || 'Clip ' + (i + 1)).replace(/</g, '')}</option>`).join('');
  if (typeof scheduleSave === 'function') scheduleSave();
}
function renderCharacterPanel(name) {
  $('#srcName').textContent = name;
  $('#mannequinBtn').hidden = !!S.isDefault;
  $('#bodyCtl').hidden = !S.isMannequin;
  const B = S.B, rig = B.skinned ? `${B.skeleton.bones.length} bones` : 'static';
  const tris = Math.round(B.tri.length / 3), bones = B.skinned ? B.skeleton.bones.length : 0;
  const TRI = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M8 2.5 14 13H2z"/><circle cx="8" cy="2.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="14" cy="13" r="1.3" fill="currentColor" stroke="none"/><circle cx="2" cy="13" r="1.3" fill="currentColor" stroke="none"/></svg>';
  const BONE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M4.6 6.1 9.9 11.4a1.9 1.9 0 1 0 2.4 2.4 1.9 1.9 0 1 0 1.5-3.1 1.9 1.9 0 1 0-3.1 1.5M11.4 9.9 6.1 4.6a1.9 1.9 0 1 0-2.4-2.4 1.9 1.9 0 1 0-1.5 3.1 1.9 1.9 0 1 0 3.1-1.5"/></svg>';
  $('#rigInfo').innerHTML = `<span class="ri" title="${tris.toLocaleString()} triangles">${TRI}${tris.toLocaleString()}</span><span class="ri" title="${bones ? bones + ' bones' : 'No skeleton'}">${BONE}${bones || '–'}</span>`;
  $('#rigInfo').setAttribute('aria-label', `${tris.toLocaleString()} triangles, ${bones ? bones + ' bones' : 'no skeleton'}`);
  if (S.mLive) endTape();
  S.meas = {}; autoMeasure(); renderMeasure();
}
function renderSliders() {
  $('#sliders').innerHTML = BODY_SLIDERS.map(([k, l, mn, mx, st, un]) => {
    const v = S.params[k];
    return `<div class="sl"><label for="sl-${k}">${l}<output id="o-${k}">${un === '×' ? v.toFixed(2) + '×' : v + ' ' + un}</output></label>
      <input type="range" id="sl-${k}" data-k="${k}" min="${mn}" max="${mx}" step="${st}" value="${v}"></div>`;
  }).join('') + `<button class="link-btn" id="resetBody" type="button">Reset body</button>`;
}
function renderWearList() {
  if (typeof renderLayers === 'function' && S.layerOrder) setTimeout(() => { renderLayers(); renderSculptBox(); if (typeof renderLibrary === 'function') renderLibrary(); if (typeof applyView === 'function') applyView(); }, 0);
  if (typeof scheduleSave === 'function') scheduleSave();
}
function recolor(e) {
  const old = e.material; e.material = makeMaterial(e);
  if (e.mesh) e.mesh.material = e.material;
  if (old) old.dispose();
}

// wardrobe interactions
let dragDepth = 0;
stage.addEventListener('dragenter', ev => { ev.preventDefault(); dragDepth++; const files = [...(ev.dataTransfer.types || [])].includes('Files');
  $('#dropText').textContent = files ? 'Drop a character or garment file' : 'Drop to dress'; $('#drop').hidden = false; });
stage.addEventListener('dragover', ev => { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; });
stage.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $('#drop').hidden = true; });
stage.addEventListener('drop', ev => {
  ev.preventDefault(); dragDepth = 0; $('#drop').hidden = true;
  const f = ev.dataTransfer.files && ev.dataTransfer.files[0];
  if (f) { chooseFile(f); return; }
  const d = ev.dataTransfer.getData('text/plain');
  if (d && d.startsWith('garment:')) { const id = d.slice(8); if (!S.equipped.has(id)) equip(id); }
});
$('#poses').addEventListener('click', ev => {
  const b = ev.target.closest('[data-p]'); if (!b) return;
  if (S.fitting) { toast('Finish or cancel the garment fitting first.'); return; }
  if (S.sculpting) { toast('Click Done sculpting to animate again.'); return; }
  setPose(b.dataset.p);
});
$('#clipSel').addEventListener('change', ev => { if (ev.target.value) setPose(ev.target.value); });
$('#bodyTog').addEventListener('change', ev => S.bodyMeshes.forEach(m => (m.visible = ev.target.checked)));
$('#fileIn').addEventListener('change', ev => { const f = ev.target.files[0]; if (f) importFile(f); ev.target.value = ''; });
$('#exportBtn').addEventListener('click', () => exportDialog());
$('#mannequinBtn').addEventListener('click', () => loadDefaultAvatar());
// body sliders
$('#sliders').addEventListener('input', ev => {
  const k = ev.target.dataset.k; if (!k) return;
  const v = parseFloat(ev.target.value); S.params[k] = v;
  $('#o-' + k).textContent = k === 'limbs' ? v.toFixed(2) + '×' : v + ' cm';
});
$('#sliders').addEventListener('change', ev => { if (ev.target.dataset.k) rebuildBody(); });
$('#sliders').addEventListener('click', ev => { if (ev.target.id === 'resetBody') { S.params = { ...DEF_BODY }; renderSliders(); rebuildBody(); } });
let rebuildQueued = false;
async function rebuildBody() {
  if (S.busy) { rebuildQueued = true; return; }
  S.busy = true; status('Reshaping body', true); await nextFrame();
  const t0 = performance.now();
  buildMannequinChar();
  status(`Body rebuilt in ${Math.round(performance.now() - t0)} ms · refitting`, true);
  await refitAll(false);
  S.busy = false;
  status(`Refitted ${S.equipped.size} piece${S.equipped.size === 1 ? '' : 's'} to the new body`);
  if (rebuildQueued) { rebuildQueued = false; rebuildBody(); }
}
// wear list controls
$('#wearList').addEventListener('click', ev => {
  const rm = ev.target.closest('[data-rm]'); if (rm) { if (F && F.editId === rm.dataset.rm) cancelFitting(true); unequip(rm.dataset.rm); return; }
  const adj = ev.target.closest('[data-adjust]'); if (adj) { const e = S.customLib.get(adj.dataset.adjust); if (e && !S.busy) openFitting(e.custom, e.def.id); return; }
  const fb = ev.target.closest('[data-fit]');
  if (fb) { const e = S.equipped.get(fb.dataset.id); if (!e || e.fit === fb.dataset.fit || S.busy) return; e.fit = fb.dataset.fit; status(`Refitting ${e.def.name}`, true);
    requestAnimationFrame(() => { if (K) endSculpt(); fitEntry(e, false); resolveLayers(); renderWearList(); }); return; }
  const cb = ev.target.closest('[data-col]');
  if (cb) { const e = S.equipped.get(cb.dataset.id); if (!e) return; e.color = cb.dataset.col; recolor(e); renderWearList(); renderGrid(); }
});
$('#wearList').addEventListener('change', ev => {
  const t = ev.target;
  if (t.dataset.fab) { const e = S.equipped.get(t.dataset.fab); if (!e) return; e.fabric = t.value; recolor(e); status(`${e.def.name} now in ${FABRICS[t.value].label.toLowerCase()}`); }
  if (t.dataset.colin) { const e = S.equipped.get(t.dataset.colin); if (!e) return; e.color = t.value; recolor(e); renderWearList(); renderGrid(); }
});

