/* ---------- garment window ---------- */
const fmtBytes = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
async function garmentInfo(e) {
  const src = await ensureSource(e);
  let verts = 0, tris = 0; const mats = new Set(); let uv = true;
  const box = new T.Box3(), M = placeMatrix(src);
  for (const p of src.parts) {
    const g = p.geo; verts += g.attributes.position.count; tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    [].concat(p.origMat || p.material).forEach(m => mats.add(m.name || m.type.replace('Material', '')));
    if (!g.attributes.uv) uv = false;
    if (!g.boundingBox) g.computeBoundingBox(); box.union(g.boundingBox.clone().applyMatrix4(M));
  }
  const sz = box.getSize(new T.Vector3()).multiplyScalar(100);
  let bones = '–';
  if (e.mesh && S.B && S.B.skinned) { const set = new Set(); targetsOf(e).forEach(t => { const si = t.geometry.attributes.skinIndex, sw = t.geometry.attributes.skinWeight; if (!si) return; for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) if (comp(sw, i, k) > 0.01) set.add(comp(si, i, k)); }); bones = String(set.size); }
  const sec = (S.sections.find(s => s.id === e.def.tag) || {}).name || 'Unsorted';
  const li = S.layerOrder.indexOf(e.def.id);
  const mapsTxt = [e.maps?.albedo && 'Albedo', e.maps?.normal && 'Normal'].filter(Boolean).join(', ') || 'None';
  return {
    uv,
    file: [
      ['File name', e.fileName || '–'], ['Format', ((e.fileName || '').split('.').pop() || '').toUpperCase() || '–'], ['File size', e.fileBuf ? fmtBytes(e.fileBuf.byteLength) : '–'],
      ['Vertices', verts.toLocaleString()], ['Triangles', Math.round(tris).toLocaleString()], ['Parts', String(src.parts.length)],
      ['Materials', [...mats].join(', ') || '–'], ['UVs', uv ? 'Yes' : 'Missing on some parts'],
      ['Size (W × H × D)', `${sz.x.toFixed(0)} × ${sz.y.toFixed(0)} × ${sz.z.toFixed(0)} cm`]
    ],
    garment: [
      ['Section', sec], ['Layer', li >= 0 ? `${li + 1} of ${S.layerOrder.length}` : '–'],
      ['Ease', `${src.fit.ease} mm`], ['Conform', `${src.fit.conform}%`], ['Cage from', src.fit.cageSrc === 'custom' && src.cage ? 'Custom' : src.fit.cageSrc === 'avatar' ? 'Avatar' : 'Garment'],
      ...(src.cage ? [['Custom cage', { html: `<span class="ci-cage">${esc(src.cageFile ? src.cageFile.name : 'Cage')}<button class="link-btn" type="button" data-cagerm>Remove</button></span>` }]] : []),
      ['Cage size', `${src.fit.proxy || 3} cm`],
      ['Cage points', e.proxy ? e.proxy.topo.m.toLocaleString() : '–'], ['Bones used', bones], ['Sculpted', e.sculptDelta ? 'Yes' : 'No'],
      ['Maps', mapsTxt], ['Fit time', e.stats ? (e.stats.match(/(\d+) ms/) || [, '–'])[1] + ' ms' : '–']
    ]
  };
}
let winUrls = [];
let infoSub = 'file';
async function showGarmentWindow(id, tab = 'info') {
  const e = S.customLib.get(id); if (!e) return;
  let info;
  try { info = await garmentInfo(e); } catch (err) { console.error(err); toast('Could not read this garment file.'); return; }
  winUrls.forEach(u => URL.revokeObjectURL(u)); winUrls = [];
  const root = $('#modalRoot'), th = e.def.thumb ? `style="background-image:url('${e.def.thumb}')"` : '';
  const mp = e.maps || {}, uvOk = info.uv;
  const card = (kind, label, hint) => { const m = mp[kind], u = mapURL(m); if (u) winUrls.push(u);
    return `<div class="map-card"><h4>${label}${m ? `<button class="link-btn" type="button" data-maprm="${kind}">Remove</button>` : ''}</h4>
      <div class="map-prev${m ? ' has' : ''}" ${u ? `style="background-image:url('${u}')"` : ''}>${m ? '' : hint}</div>
      <button class="btn small block" type="button" data-mapadd="${kind}">${m ? 'Replace image' : 'Choose image'}</button>
      ${kind === 'normal' && m ? `<div class="sl"><label for="nrmScale">Normal strength<output id="nrmOut">${(mp.normalScale ?? 1).toFixed(2)}</output></label><input type="range" id="nrmScale" min="0" max="3" step="0.05" value="${mp.normalScale ?? 1}"></div>` : ''}
      ${m ? `<p class="note">${esc(m.name)}</p>` : ''}</div>`; };
  root.innerHTML = `<div class="overlay" id="gwOverlay"><div class="window gw" role="dialog" aria-modal="true" aria-label="Garment info">
    <div class="win-head"><i class="g-thumb" ${th}></i><div class="win-name"><input id="gwTitle" type="text" maxlength="60" spellcheck="false" aria-label="Garment name" title="Click to rename">${MI('<path d="M4 16h3.2L16 7.2 12.8 4 4 12.8V16Z"/><path d="m11.2 5.6 3.2 3.2"/>')}</div><button class="icon-btn ghost" type="button" id="gwClose" aria-label="Close">${MI('<path d="M5 5l10 10M15 5 5 15"/>')}</button></div>
    <div class="win-tabs" role="tablist"><button type="button" role="tab" data-tab="info" aria-selected="${tab === 'info'}">Mesh info</button><button type="button" role="tab" data-tab="maps" aria-selected="${tab === 'maps'}">Maps</button></div>
    <div class="win-body">
      <div id="gwInfo"${tab === 'info' ? '' : ' hidden'}>
        <div class="seg info-seg" role="tablist" aria-label="Info group"><button type="button" role="tab" data-sub="file" aria-selected="${infoSub === 'file'}">File information</button><button type="button" role="tab" data-sub="garment" aria-selected="${infoSub === 'garment'}">Garment information</button></div>
        ${['file', 'garment'].map(k => `<dl class="m-col info-list" data-subp="${k}"${infoSub === k ? '' : ' hidden'}>${info[k].map(([a, v]) => `<div class="m-r"><dt class="m-l">${a}</dt><dd>${v && v.html ? v.html : esc(v)}</dd></div>`).join('')}</dl>`).join('')}
        <p class="note info-foot" data-subn="file"${infoSub === 'file' ? '' : ' hidden'}>Read from the imported file, before any fitting.</p>
        <p class="note info-foot" data-subn="garment"${infoSub === 'garment' ? '' : ' hidden'}>How FITT3D fits, layers and binds this garment on the current avatar.</p>
      </div>
      <div id="gwMaps"${tab === 'maps' ? '' : ' hidden'}>
        ${uvOk ? '' : '<p class="note" style="margin-bottom:12px;color:var(--pink)">Some parts of this garment have no UVs, so maps will not show on them.</p>'}
        <div class="maps">${card('albedo', 'Albedo', 'Base colour map (PNG, JPG or WebP)')}${card('normal', 'Normal map', 'Tangent-space normal map')}</div>
        <p class="note" style="margin-top:12px">Maps are applied through the garment's own UVs, stored with it in your library and kept on export.</p>
      </div>
    </div></div></div>`;
  const ti = $('#gwTitle'); ti.value = e.def.name;
  const commitName = () => { const v = ti.value.trim(); if (!v) { ti.value = e.def.name; return; } if (renameItem(id, v)) ti.value = e.def.name; };
  ti.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ti.blur(); } else if (ev.key === 'Escape') { ev.stopPropagation(); ti.value = e.def.name; ti.blur(); } });
  ti.addEventListener('blur', commitName);
  $('#gwInfo').addEventListener('click', ev => { const b = ev.target.closest('[data-sub]'); if (!b) return; infoSub = b.dataset.sub;
    $('#gwInfo').querySelectorAll('[data-sub]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
    $('#gwInfo').querySelectorAll('[data-subp],[data-subn]').forEach(x => (x.hidden = (x.dataset.subp || x.dataset.subn) !== infoSub)); });
  const close = () => { if (document.activeElement === ti) commitName(); root.innerHTML = ''; winUrls.forEach(u => URL.revokeObjectURL(u)); winUrls = []; document.removeEventListener('keydown', key, true); };
  const key = ev => { if (ev.key === 'Escape' && ev.target !== ti) { ev.stopPropagation(); close(); } };
  document.addEventListener('keydown', key, true);
  $('#gwClose').onclick = close;
  $('#gwOverlay').addEventListener('pointerdown', ev => { if (ev.target.id === 'gwOverlay') close(); });
  root.querySelector('.win-tabs').addEventListener('click', ev => { const b = ev.target.closest('[data-tab]'); if (!b) return;
    root.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-selected', String(x === b))); $('#gwInfo').hidden = b.dataset.tab !== 'info'; $('#gwMaps').hidden = b.dataset.tab !== 'maps'; });
  $('#gwInfo').addEventListener('click', async ev => {
    if (!ev.target.closest('[data-cagerm]') || !e.custom) return;
    const ok = await confirmDialog({ title: 'Remove the custom cage?', body: 'The garment goes back to a cage built from its own shape and is refitted if you are wearing it.', confirm: 'Remove', danger: true });
    if (!ok) return;
    removeCustomCage(e.custom); e.cageFile = null; saveItem(e);
    if (S.equipped.has(id)) { refitCustom(e); resolveLayers(); }
    status('Custom cage removed'); showGarmentWindow(id, 'info');
  });
  $('#gwMaps').addEventListener('click', async ev => {
    const add = ev.target.closest('[data-mapadd]'); if (add) { mapTarget = { id, kind: add.dataset.mapadd }; $('#mapIn').click(); return; }
    const rm = ev.target.closest('[data-maprm]');
    if (rm) { delete e.maps[rm.dataset.maprm]; await applyMaps(e); e.def.thumb = makeThumb(e.custom) || e.def.thumb; saveItem(e); renderWearList(); showGarmentWindow(id, 'maps'); }
  });
  const ns = $('#nrmScale');
  if (ns) { ns.addEventListener('input', () => { e.maps.normalScale = +ns.value; $('#nrmOut').textContent = (+ns.value).toFixed(2);
      targetsOf(e).forEach(t => [].concat(t.userData.orig || t.material).forEach(m => m.normalScale && m.normalScale.set(+ns.value, +ns.value)));
      (e.custom?.parts || []).forEach(p => [].concat(p.material).forEach(m => m.normalScale && m.normalScale.set(+ns.value, +ns.value))); });
    ns.addEventListener('change', () => saveItem(e)); }
  if (tab === 'rename') { ti.focus(); ti.select(); } else $('#gwClose').focus();
}

