/* ================= Export: GLB and FBX =================
   One neutral export model (bones, meshes, materials) is collected from the scene, then written by either writer:
   - GLB through three's GLTFExporter, built from clean objects (welded vertices, unit-scale joints)
   - FBX through a small binary FBX 7.4 writer (geometry, materials, embedded textures, skeleton, skin, bind pose)
   Vertices are welded so faces stay connected, and UVs are converted to each format's convention
   (glTF: origin top-left, FBX / OBJ: origin bottom-left). */
const EXPORT_DEF = { fmt: 'glb', content: 'dressed', scope: 'all', rig: 'rigged', pose: 'rest', maps: true, cage: false, anims: true, flipUV: false, cutZones: false, clothMask: true, clothCh: 'rgb', units: 'cm', upAxis: 'y' };
S.exportOpts = { ...EXPORT_DEF };
const EXPORT_POSES = [['rest', 'Bind'], ['apose', 'A pose'], ['tpose', 'T pose']];
const extOfName = n => (String(n || '').split('.').pop() || '').toLowerCase();

/* ---------- which garments ---------- */
function exportGarments(o) {
  if (o.content === 'avatar') return [];
  let ids = (S.layerOrder || []).filter(id => S.equipped.has(id));
  if (o.scope === 'visible') ids = ids.filter(id => !S.equipped.get(id).hidden);
  if (o.scope === 'selected') ids = S.selected && S.equipped.has(S.selected) ? [S.selected] : [];
  return ids.map(id => S.equipped.get(id)).filter(e => e && e.mesh);
}
function avatarMeshes() {
  const root = S.charRoot && S.charRoot.children[0], out = [];
  if (root) root.traverse(o => { if (o.isMesh && !o.isLine && !o.isPoints && !o.userData.overlay && !o.userData.wire) out.push(o); });
  return out;
}
function exportSources(o) {
  const src = [];
  if (o.content !== 'garments') for (const m of avatarMeshes()) src.push({ obj: m, name: m.name || 'Body', fmt: extOfName(S.fileName) || 'fbx', group: 'Avatar' });
  for (const e of exportGarments(o)) {
    const fmt = extOfName(e.fileName || (e.custom && e.custom.fileName)) || 'glb';
    const cl = o.clothMask && SETTINGS.exp.clothSim && hasClothMask(e) && !isAcc(e);
    targetsOf(e).forEach((m, k) => src.push({ obj: m, name: (e.def.name || 'Garment') + (targetsOf(e).length > 1 ? '_' + (m.name || k + 1) : ''), fmt, group: e.def.name,
      cloth: cl ? clothVertexMask(e, k) : null, clothP: cl ? clothExportProps(e, o.clothCh || 'rgb') : null }));
    if (o.cage && e.proxy && e.proxy.mesh) src.push({ obj: e.proxy.mesh, name: (e.def.name || 'Garment') + '_cage', fmt: 'glb', cage: true, group: e.def.name });
  }
  return src;
}
/* quick numbers for the dialog, without building anything */
function exportStats(o) {
  zForExport(o); const src = exportSources(o); let tris = 0, verts = 0; const mats = new Set(), tex = new Set();
  for (const s of src) { const g = s.obj.geometry; if (!g) continue; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; verts += g.attributes.position.count;
    [].concat(s.obj.userData.orig || s.obj.material).forEach(m => { if (!m) return; mats.add(m); if (o.maps) ['map', 'normalMap'].forEach(k => { if (m[k] && m[k].image) tex.add(m[k].image); }); }); }
  const bones = o.rig === 'rigged' && S.skeleton ? S.skeleton.bones.length : 0;
  let bytes = tris * 12 + verts * 0.6 * (o.fmt === 'fbx' ? 60 : 32 + (bones ? 24 : 0)) + bones * 400;
  for (const im of tex) bytes += (im.width || 1024) * (im.height || 1024) * 0.6;
  zApplyIndex();
  return { meshes: src.length, tris: Math.round(tris), bones, mats: mats.size, tex: tex.size, bytes };
}

