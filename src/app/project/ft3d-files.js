/* ---------- .ft3d project files ---------- */
// A .ft3d file is a zip: project.json (scene, avatar, measurements, bone map, garments with fit, sculpt and maps)
// plus bin/N entries for binary data (mesh files, maps, sculpt offsets).
const PROJ = { name: null, handle: null, dirty: false };
function markDirty() { if (S.restoring || H.applying) return; PROJ.dirty = true; showProjName(); }
function showProjName() {
  const wp = $('#winProj'); if (wp) wp.textContent = (PROJ.name || 'Untitled project') + (PROJ.dirty && PROJ.name ? ' •' : '');
  document.title = (PROJ.name ? PROJ.name + ' · ' : '') + 'FITT3D';
  const el = $('#projName'); if (!el) return; el.hidden = !PROJ.name; el.textContent = PROJ.name ? PROJ.name + '.ft3d' : ''; el.classList.toggle('dirty', PROJ.dirty && !!PROJ.name); el.title = PROJ.dirty ? 'Unsaved changes' : 'Saved'; }
function packBins(v, bins) {
  if (v instanceof ArrayBuffer) { bins.push(new Uint8Array(v)); return { __bin: bins.length - 1, t: 'ArrayBuffer' }; }
  if (ArrayBuffer.isView(v)) { bins.push(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength))); return { __bin: bins.length - 1, t: v.constructor.name }; }
  if (Array.isArray(v)) return v.map(x => packBins(x, bins));
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = packBins(v[k], bins); return o; }
  return v;
}
const BIN_TYPES = { Float32Array, Float64Array, Int32Array, Uint32Array, Int16Array, Uint16Array, Int8Array, Uint8Array, Uint8ClampedArray };
function unpackBins(v, files) {
  if (Array.isArray(v)) return v.map(x => unpackBins(x, files));
  if (v && typeof v === 'object') {
    if ('__bin' in v) { const u = files['bin/' + v.__bin]; if (!u) throw new Error('missing bin ' + v.__bin); const buf = u.slice().buffer; return v.t === 'ArrayBuffer' ? buf : new (BIN_TYPES[v.t] || Uint8Array)(buf); }
    const o = {}; for (const k of Object.keys(v)) o[k] = unpackBins(v[k], files); return o;
  }
  return v;
}
async function buildProject() {
  const garments = (S.layerOrder || []).filter(id => S.customLib.has(id)).map(id => {
    const e = S.customLib.get(id), src = e.custom || {};
    return { id, name: e.def.name, tag: e.def.tag, order: e.def.order, thumb: e.def.thumb || null, fileName: e.fileName, buf: e.fileBuf,
      place: src.place || e.saved?.place, pose: src.pose || e.saved?.pose, fit: src.fit || e.saved?.fit, marks: src.marks || e.saved?.marks || null, sculpt: e.sculptDelta || null, liq: e.liq || null, easeAdj: e.easeAmt || null, wrk: e.wrk && e.wrk.lines && e.wrk.lines.length ? e.wrk : null, cloth: e.cloth || null, sculptAmt: e.sculptAmt ?? null, pinW: e.pinW || null, detail: e.detail || null, maps: e.maps || null, blend: e.blend ?? null, blendW: e.blendW || null, kind: e.kind || null, acc: e.acc || null, noRecv: !!e.noRecv, noCast: !!e.noCast, lforce: e.lforce || null, glatt: e.glatt && e.glatt.length ? e.glatt : null, cage: (e.custom && e.custom.cageFile) || e.cageFile || null };
  });
  let avatar;
  if (S.isMannequin) avatar = { kind: 'mannequin', params: { ...S.params } };
  else if (S.isDefault) avatar = { kind: 'default', id: ((await defaultAvatarEntry()) || {}).id || null };
  else { const f = await DB.getMeta('avatarFile'); avatar = { kind: 'imported', name: S.fileName, buf: f && f.buf, scaleMode: f && f.scaleMode }; }
  const secs = S.sections.filter(s => garments.some(g => g.tag === s.id)).map(({ id, name, icon, fixed }) => ({ id, name, icon, fixed }));
  const proj = { format: 'fitt3d-project', version: 1, app: APP_VERSION, saved: new Date().toISOString(), name: PROJ.name,
    avatar, meas: S.meas || {}, zones: S.zones || null, avatarMaps: S.avatarMaps || null, boneMap: S.boneMap || {}, scene: sessionState(), sections: secs, garments };
  const bins = [], json = packBins(proj, bins), files = { 'project.json': new TextEncoder().encode(JSON.stringify(json)) };
  bins.forEach((b, i) => { files['bin/' + i] = b; });
  return fflate.zipSync(files, { level: 6 });
}
function askName(title, value) {
  return new Promise(res => {
    const root = $('#modalRoot');
    root.innerHTML = `<div class="overlay" id="nmOverlay"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="nmT">
      <h3 id="nmT"></h3><input class="name-input" id="nmIn" maxlength="80" spellcheck="false" aria-label="File name">
      <div class="row"><button class="btn" type="button" id="nmNo">Cancel</button><button class="btn primary" type="button" id="nmYes">Save</button></div></div></div>`;
    $('#nmT').textContent = title; const inp = $('#nmIn'); inp.value = value; inp.focus(); inp.select();
    const done = v => { root.innerHTML = ''; document.removeEventListener('keydown', key, true); res(v); };
    const key = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); done(null); } else if (ev.key === 'Enter' && document.activeElement === inp) { ev.preventDefault(); $('#nmYes').click(); } };
    document.addEventListener('keydown', key, true);
    $('#nmNo').onclick = () => done(null);
    $('#nmYes').onclick = () => { const v = inp.value.trim().replace(/\.ft3d$/i, '').replace(/[\\/:*?"<>|]+/g, '_'); if (v) done(v); else inp.focus(); };
    $('#nmOverlay').addEventListener('pointerdown', ev => { if (ev.target.id === 'nmOverlay') done(null); });
  });
}
async function saveProject(as) {
  if (S.busy || S.fitting) { toast(S.fitting ? 'Finish or cancel the fit first.' : 'Please wait a moment.'); return; }
  if (K) endSculpt();
  let data;
  try { status('Packing project', true); data = await buildProject(); }
  catch (e) { console.error(e); status('Save failed'); toast('Could not pack the project.'); return; }
  // Overwrite the same file on disk when the browser allows it (Chrome and Edge, outside embedded frames)
  if (!as && PROJ.handle) {
    try { const w = await PROJ.handle.createWritable(); await w.write(data); await w.close(); PROJ.dirty = false; showProjName(); status('Saved'); toast(`Saved ${PROJ.name}.ft3d`); return; }
    catch (e) { console.warn(e); PROJ.handle = null; }
  }
  const suggested = PROJ.name || (S.isDefault ? 'Untitled' : (S.fileName || 'Untitled').replace(/\.[^.]+$/, ''));
  if (window.showSaveFilePicker && window.self === window.top) {
    try {
      const h = await window.showSaveFilePicker({ suggestedName: suggested + '.ft3d', types: [{ description: 'FITT3D project', accept: { 'application/x-fitt3d': ['.ft3d'] } }] });
      const w = await h.createWritable(); await w.write(data); await w.close();
      PROJ.handle = h; PROJ.name = h.name.replace(/\.ft3d$/i, ''); PROJ.dirty = false; showProjName(); status('Saved'); toast(`Saved ${h.name}`); return;
    } catch (e) { if (e && e.name === 'AbortError') { status('Save cancelled'); return; } console.warn(e); }
  }
  const name = (!as && PROJ.name) ? PROJ.name : await askName('Save project as', suggested);
  if (!name) { status('Save cancelled'); return; }
  try {
    let ok;
    try { ok = await saveBytes(name + '.ft3d', data, 'application/octet-stream'); }
    catch (e) { ok = await saveBytes(name + '.ft3d.zip', fflate.zipSync({ [name + '.ft3d']: data }, { level: 0 }), 'application/zip'); toast('Saved inside a .zip: unzip it to get the .ft3d file.'); }
    if (!ok) { status('Save cancelled'); return; }
    PROJ.name = name; PROJ.dirty = false; showProjName(); status('Saved');
  } catch (e) { console.error(e); status('Save failed'); toast('The file could not be saved here.'); }
}
function openProjectPicker() {
  if (S.busy || S.fitting) { toast(S.fitting ? 'Finish or cancel the fit first.' : 'Please wait a moment.'); return; }
  if (window.showOpenFilePicker && window.self === window.top) {
    window.showOpenFilePicker({ types: [{ description: 'FITT3D project', accept: { 'application/x-fitt3d': ['.ft3d'] } }] })
      .then(async ([h]) => { const f = await h.getFile(); await openProject(f, h); })
      .catch(e => { if (!e || e.name !== 'AbortError') pickFile('.ft3d,.zip', f => openProject(f)); });
    return;
  }
  pickFile('.ft3d,.zip', f => openProject(f));
}
async function openProject(file, handle) {
  let files;
  try {
    files = fflate.unzipSync(new Uint8Array(await file.arrayBuffer()));
    if (!files['project.json']) { const inner = Object.keys(files).find(k => /\.ft3d$/i.test(k)); if (inner) files = fflate.unzipSync(files[inner]); }
    if (!files['project.json']) throw new Error('not a project');
  } catch (e) { toast('That is not a FITT3D project file (.ft3d).'); return; }
  let P;
  try { P = unpackBins(JSON.parse(new TextDecoder().decode(files['project.json'])), files); if (P.format !== 'fitt3d-project') throw new Error('format'); }
  catch (e) { console.error(e); toast('This project file is damaged or from a newer version.'); return; }
  if (S.equipped.size) {
    const ok = await confirmDialog({ title: `Open ${file.name}?`, body: 'This replaces the avatar and the garments you are wearing. Garments in your library stay there.', confirm: 'Open' });
    if (!ok) return;
  }
  S.busy = true; S.restoring = true; status(`Opening ${file.name}`, true);
  try {
    if (K) endSculpt();
    for (const id of [...S.equipped.keys()]) unequip(id, true);
    S.layerOrder = []; S.selected = null;
    // avatar
    S.busy = false;
    let ok = false;
    const A = P.avatar || {};
    if (A.kind === 'imported' && A.buf) ok = await loadCharacter(A.name || 'avatar.fbx', A.buf, false, { scaleMode: A.scaleMode || 'scale' });
    else if (A.kind === 'mannequin') { if (A.params) Object.assign(S.params, A.params); await buildMannequinChar(); ok = true; }
    if (!ok) ok = await loadDefaultAvatar();
    S.busy = true;
    if (P.meas) { S.meas = P.meas; saveMeasures(); }
    if (P.boneMap) { S.boneMap = P.boneMap; saveBoneMap(); S._pr = null; }
    if (P.avatarMaps !== undefined) { S.avatarMaps = P.avatarMaps; await applyAvatarMaps(); saveAvatarMaps(); renderAvTex(); }
    if (typeof autoMeasure === 'function') { autoMeasure(); renderMeasure(); }
    if (P.zones && P.zones.sliced) { S.zones = { sliced: P.zones.sliced || {}, hidden: P.zones.hidden || {}, off: P.zones.off || {} }; saveZones(); zRefresh(); }
    // sections and garments (added to the library, replacing same-id items)
    for (const s of P.sections || []) if (!S.sections.some(x => x.id === s.id)) { const ui = S.sections.findIndex(x => x.id === 'unsorted'); S.sections.splice(ui < 0 ? S.sections.length : ui, 0, { ...s, collapsed: false }); }
    saveSections();
    for (const g of P.garments || []) {
      const old = S.customLib.get(g.id); if (old && old.custom) old.custom = null;
      const tag = S.sections.some(s => s.id === g.tag) ? g.tag : 'unsorted';
      const e = { def: { id: g.id, name: g.name, cat: 'Custom', slot: g.id, custom: true, tag, order: g.order ?? 0, thumb: g.thumb }, custom: null, mesh: null,
        fileBuf: g.buf, fileName: g.fileName, saved: { place: g.place, pose: g.pose, fit: g.fit, marks: g.marks || null }, sculptDelta: g.sculpt || null, liq: g.liq || null, easeAmt: g.easeAdj || 0, wrk: g.wrk || null, cloth: g.cloth || null, sculptAmt: g.sculptAmt ?? undefined, pinW: g.pinW || null, detail: g.detail || null, maps: g.maps || null, blend: g.blend ?? undefined, blendW: g.blendW || null, kind: g.kind || undefined, acc: g.acc || null, noRecv: !!g.noRecv, noCast: !!g.noCast, lforce: g.lforce || null, glatt: g.glatt || null, cageFile: g.cage || null, added: Date.now() };
      S.customLib.set(g.id, e); saveItem(e);
    }
    renderLibrary();
    // scene
    const sc = P.scene || {};
    if (sc.view || sc.ui) applySavedUi(sc);
    for (const id of sc.equipped || []) {
      const e = S.customLib.get(id); if (!e) continue;
      try { await ensureSource(e); await nextFrame(); bindCustomEntry(e); S.equipped.set(id, e); } catch (err) { console.error(err); }
    }
    S.layerOrder = (sc.equipped || []).filter(id => S.equipped.has(id));
    (sc.hidden || []).forEach(id => { const e = S.equipped.get(id); if (e) e.hidden = true; });
    S.selected = sc.selected && S.equipped.has(sc.selected) ? sc.selected : null;
    resolveLayers();
    if (sc.cam) { camera.position.fromArray(sc.cam.p); controls.target.fromArray(sc.cam.t); controls.update(); }
    PROJ.name = (P.name || file.name).replace(/\.ft3d(\.zip)?$/i, '').replace(/\.zip$/i, ''); PROJ.handle = handle || null; PROJ.dirty = false;
    H.stack = []; H.labels = []; H.idx = -1;
    toast(`Opened ${PROJ.name} · ${S.layerOrder.length} garment${S.layerOrder.length === 1 ? '' : 's'}`);
  } catch (e) { console.error(e); toast('Something went wrong while opening the project.'); }
  S.busy = false; S.restoring = false;
  renderWearList(); applyView(); showProjName(); status('Ready');
}

