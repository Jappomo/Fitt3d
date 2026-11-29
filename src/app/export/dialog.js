/* ---------- dialog ---------- */
function exportDialog(preset) {
  if (!S.charRoot || S.busy) return;
  const o = { ...EXPORT_DEF, ...(S.exportOpts || {}), ...(preset || {}) };
  if (!S.skeleton) o.rig = 'static';
  const root = $('#modalRoot'), prev = document.activeElement;
  const seg = (k, opts, dis) => `<div class="mb-seg ex-seg" role="group">${opts.map(([v, l, d]) => `<button type="button" data-ex="${k}" data-v="${v}" aria-pressed="${o[k] === v}"${dis || d ? ' disabled' : ''}>${l}</button>`).join('')}</div>`;
  const tog = (k, l, tip, dis) => `<label class="ex-tog${dis ? ' off' : ''}"><input type="checkbox" data-exc="${k}"${o[k] ? ' checked' : ''}${dis ? ' disabled' : ''}><span>${l}</span>${tip ? `<span class="tip" tabindex="0" role="button" data-tip="${tip}" aria-label="About ${l}">?</span>` : ''}</label>`;
  const dd = (k, opts, dis) => `<select class="clip-sel ex-dd" data-exs="${k}"${dis ? ' disabled' : ''}>${opts.map(([v, l, d]) => `<option value="${v}"${o[k] === v ? ' selected' : ''}${d ? ' disabled' : ''}>${l}</option>`).join('')}</select>`;
  const draw = () => {
    const st = exportStats(o), noRig = !S.skeleton, sel = S.selected && S.equipped.has(S.selected);
    $('#exBody').innerHTML = `
      <div class="ex-grid">
        <span class="ex-l">Format</span>${seg('fmt', [['glb', 'GLB'], ['fbx', 'FBX']])}
        <span class="ex-l">Content</span>${dd('content', [['dressed', 'Full Model'], ['avatar', 'Avatar Only'], ['garments', 'Garment Only']])}
        <span class="ex-l">Garments</span>${dd('scope', [['all', 'All'], ['visible', 'Visible'], ['selected', 'Selected Layer', !sel]], o.content === 'avatar')}
        <span class="ex-l">Skeleton</span>${dd('rig', [['rigged', 'Rigged', noRig], ['static', 'Static']])}
        <span class="ex-l">${o.rig === 'rigged' ? 'Default pose' : 'Baked pose'}</span>${dd('pose', EXPORT_POSES, noRig)}
      </div>
      <div class="ex-togs">
        ${tog('maps', 'Embed maps')}
        ${tog('anims', 'Include animation clips', 'Clips loaded from the avatar file. Rigged GLB only.', o.rig !== 'rigged' || o.fmt !== 'glb' || !(S.clips || []).length)}
        ${tog('cage', 'Include cages', "Adds each garment's low-poly cage as an extra mesh.")}
        ${tog('cutZones', 'Remove hidden zones', 'Leaves out the avatar zones hidden under Body zones. Off: the whole avatar is exported.', o.content === 'garments' || !zHiddenCount())}
        ${SETTINGS.exp.clothSim ? tog('clothMask', 'Cloth mask', 'Writes each garment\'s cloth mask into its vertex colours (white moves freely, black follows the skin) and the cloth settings as properties of the mesh. Only garments with a painted mask.', !exportGarments(o).some(e => hasClothMask(e) && !isAcc(e))) : ''}
        ${tog('flipUV', 'Flip UVs vertically', "UVs are converted to each format's convention automatically (GLB top-left, FBX bottom-left). Tick this only if textures still come out upside down.")}
      </div>
      ${SETTINGS.exp.clothSim && o.clothMask && exportGarments(o).some(e => hasClothMask(e) && !isAcc(e)) ? `<div class="ex-grid"><span class="ex-l">Mask channel</span>${dd('clothCh', [['rgb', 'Grey (R, G and B)'], ['r', 'Red only'], ['g', 'Green only'], ['b', 'Blue only'], ['a', 'Alpha only']])}</div>` : ''}
      ${st.meshes ? '' : '<p class="note ex-warn">Nothing to export with these settings.</p>'}`;
    $('#exYes').disabled = !st.meshes;
  };
  root.innerHTML = `<div class="overlay" id="exOverlay"><div class="window export-win" role="dialog" aria-modal="true" aria-label="Export">
    <div class="win-head"><h3>Export</h3><button class="icon-btn ghost" type="button" id="exX" aria-label="Close">${MIc('<path d="M5 5l10 10M15 5 5 15"/>')}</button></div>
    <div class="win-body" id="exBody"></div>
    <div class="row ex-btns"><button class="btn" type="button" id="exNo">Cancel</button><button class="btn primary" type="button" id="exYes">Export</button></div></div></div>`;
  draw();
  const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', key, true); try { prev && prev.focus(); } catch (e) { /* ok */ } };
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', key, true);
  $('#exBody').addEventListener('click', ev => { const b = ev.target.closest('[data-ex]'); if (!b || b.disabled) return; o[b.dataset.ex] = b.dataset.v; draw(); });
  $('#exBody').addEventListener('change', ev => { const c = ev.target.closest('[data-exc]'); if (c) { o[c.dataset.exc] = c.checked; draw(); return; } const d = ev.target.closest('[data-exs]'); if (d) { o[d.dataset.exs] = d.value; draw(); } });
  $('#exNo').onclick = close; $('#exX').onclick = close;
  $('#exOverlay').addEventListener('pointerdown', e => { if (e.target.id === 'exOverlay') close(); });
  $('#exYes').onclick = () => { S.exportOpts = { ...o }; close(); runExport(o); };
  $('#exYes').focus();
}
function exportBaseName(o) {
  const av = S.fileName ? S.fileName.replace(/\.[^.]+$/, '') : 'avatar';
  if (o.content === 'garments') { const g = exportGarments(o); return g.length === 1 ? g[0].def.name.replace(/[^\w.-]+/g, '_') : av + '-garments'; }
  return av + (o.content === 'avatar' ? '' : '-dressed');
}
/* the export file in memory, for Export and for Send to. The caller resets zones and the view afterwards (zApplyIndex, applyView). */
async function buildExportFile(o) {
  zForExport(o); const X = collectExport(o);
  const data = o.fmt === 'fbx' ? await writeFBX(X, o) : new Uint8Array(await writeGLB(X, o));
  return { name: exportBaseName(o) + '.' + o.fmt, data, X };
}
async function runExport(o) {
  if (S.busy) return;
  const dl = await downloadsP;
  S.busy = true; status(`Packing .${o.fmt}`, true); await nextFrame();
  try {
    const { name, data, X } = await buildExportFile(o);
    if (dl) { const zip = fflate.zipSync({ [name]: data }, { level: 6 }); status('Ready to save'); await dl.save({ filename: name.replace(/\.\w+$/, '') + '.zip', data: zip }); }
    else browserSave(name, data, o.fmt === 'glb' ? 'model/gltf-binary' : 'application/octet-stream');
    status(`Exported ${name} · ${X.meshes.length} mesh${X.meshes.length === 1 ? '' : 'es'}${X.rigged ? ' · ' + X.bones.length + ' bones' : ''}`); toast(`Saved ${name}`);
  } catch (err) {
    const code = err && err.code;
    status(code === 'declined' ? 'Save cancelled' : 'Export failed');
    if (code !== 'declined') { console.error(err); toast('The export failed. ' + (err && err.message ? err.message : '')); }
  } finally { S.busy = false; S.exporting = false; zApplyIndex(); if (typeof applyView === 'function') applyView(); }
}

