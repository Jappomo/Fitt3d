/* ---------- avatar textures ---------- */
S.avatarMaps = null;
const avMapIn = document.createElement('input'); avMapIn.type = 'file'; avMapIn.accept = 'image/png,image/jpeg,image/webp'; avMapIn.hidden = true; document.body.appendChild(avMapIn);
let avMapKind = null;
async function applyAvatarMaps() {
  const mp = S.avatarMaps || {}, meshes = S.bodyMeshes || [];
  const flip = !/\.(glb|gltf)$/i.test(S.fileName || 'x.fbx');
  const alb = mp.albedo ? await loadTex(mp.albedo, true, flip) : null, nrm = mp.normal ? await loadTex(mp.normal, false, flip) : null;
  let mat = null;
  if (alb || nrm) {
    mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, map: alb, normalMap: nrm });
    const s = mp.normalScale ?? 1; if (nrm) mat.normalScale.set(s, s);
  }
  for (const m of meshes) {
    if (!m.userData.fileMat) m.userData.fileMat = m.userData.orig || m.material;
    const base = m.userData.fileMat;
    m.userData.orig = mat ? (Array.isArray(base) ? base.map(() => mat) : mat) : base;
  }
  applyView();
}
async function loadAvatarState() {
  S.meas = (S.avatarKey && await DB.getMeta('measure:' + S.avatarKey)) || {};
  S.avatarMaps = (S.avatarKey && await DB.getMeta('avatarMaps:' + S.avatarKey)) || null;
  if (!S.avatarMaps && S.isDefault) S.avatarMaps = await manifestAvatarMaps();
  if (S.avatarMaps) { try { await applyAvatarMaps(); } catch (e) { console.warn(e); } }
  renderAvTex();
  autoMeasure(); renderMeasure();
  await loadZones();
  await loadBoneMap();
  loadManifestAnimations();
}
const saveAvatarMaps = () => { if (S.avatarKey) DB.putMeta('avatarMaps:' + S.avatarKey, S.avatarMaps); };
function avatarHasUV() { return (S.bodyMeshes || []).every(m => m.geometry.attributes.uv); }
let avUrls = [];
let avTexOpen = false;   // opened again after load when it was left open (UIMEM 'textures')
function renderAvTex() {
  const box = $('#avTexPanel'); if (!box) return;
  avUrls.forEach(u => URL.revokeObjectURL(u)); avUrls = [];
  if (!avTexOpen) { box.innerHTML = ''; return; }
  const mp = S.avatarMaps || {};
  const card = (kind, label) => { const m = mp[kind], u = mapURL(m); if (u) avUrls.push(u);
    return `<div class="tex-card"><h4>${label}${m ? `<button class="x-btn" type="button" data-avrm="${kind}" aria-label="Remove ${label}" title="Remove"><svg viewBox="0 0 14 14" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7"/></svg></button>` : ''}</h4>
      <button class="tex-drop${m ? ' has' : ''}" type="button" data-avadd="${kind}" ${u ? `style="background-image:url('${u}')"` : ''} aria-label="${m ? 'Replace' : 'Add'} ${label} map" title="${m ? 'Click or drop to replace' : 'Click or drop an image'}">${m ? '' : `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M10 5v10M5 10h10"/></svg><span>Add map</span>`}</button>
      <span class="nm">${m ? esc(m.name) : 'PNG, JPG or WebP'}</span></div>`; };
  box.innerHTML = `${avatarHasUV() ? '' : '<p class="note" style="color:var(--pink)">This avatar has no UVs, so textures cannot show on it.</p>'}
    <div class="tex-grid">${card('albedo', 'Albedo')}${card('normal', 'Normal')}</div>
    ${mp.normal ? `<div class="sl"><label for="avNrm"><span class="lbl">Normal strength</span><output id="avNrmOut">${(mp.normalScale ?? 1).toFixed(2)}</output></label><input type="range" id="avNrm" min="0" max="3" step="0.05" value="${mp.normalScale ?? 1}"></div>` : ''}`;
  const ns = $('#avNrm');
  if (ns) { ns.addEventListener('input', () => { S.avatarMaps.normalScale = +ns.value; $('#avNrmOut').textContent = (+ns.value).toFixed(2);
      (S.bodyMeshes || []).forEach(m => [].concat(m.userData.orig).forEach(mt => mt && mt.normalScale && mt.normalScale.set(+ns.value, +ns.value))); });
    ns.addEventListener('change', saveAvatarMaps); }
}
function setAvTexOpen(on) { avTexOpen = on; $('#avTexBtn').setAttribute('aria-expanded', String(on)); $('#avTexPanel').hidden = !on; renderAvTex(); }
async function setAvatarMap(kind, f) {
  try {
    S.avatarMaps = S.avatarMaps || {};
    S.avatarMaps[kind] = { name: f.name, type: f.type || 'image/png', buf: await f.arrayBuffer() };
    await applyAvatarMaps(); saveAvatarMaps(); renderAvTex();
  } catch (e) { console.error(e); toast('Could not read that image. Use PNG, JPG or WebP.'); }
}
$('#avTexPanel').addEventListener('click', async ev => {
  const add = ev.target.closest('[data-avadd]'); if (add) { avMapKind = add.dataset.avadd; avMapIn.click(); return; }
  const rm = ev.target.closest('[data-avrm]');
  if (rm) { delete S.avatarMaps[rm.dataset.avrm]; if (!S.avatarMaps.albedo && !S.avatarMaps.normal) S.avatarMaps = null; await applyAvatarMaps(); saveAvatarMaps(); renderAvTex(); }
});
$('#avTexPanel').addEventListener('dragover', ev => { if (ev.target.closest('[data-avadd]')) { ev.preventDefault(); ev.stopPropagation(); } });
$('#avTexPanel').addEventListener('drop', ev => { const t = ev.target.closest('[data-avadd]'); if (!t) return; ev.preventDefault(); ev.stopPropagation();
  const f = ev.dataTransfer.files && ev.dataTransfer.files[0]; if (f && /^image\//.test(f.type)) setAvatarMap(t.dataset.avadd, f); });
avMapIn.addEventListener('change', () => { const f = avMapIn.files[0]; avMapIn.value = ''; if (f && avMapKind) setAvatarMap(avMapKind, f); });
$('#avTexBtn').addEventListener('click', () => { if (S.B) { setAvTexOpen(!avTexOpen); UIMEM.set('textures', avTexOpen); } });

