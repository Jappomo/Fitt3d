/* ---------- maps ---------- */
function mapURL(m) { return m ? URL.createObjectURL(new Blob([m.buf], { type: m.type })) : null; }
function loadTex(m, srgb, flip) {
  return new Promise((res, rej) => { const img = new Image(), url = mapURL(m);
    img.onload = () => { const t = new T.Texture(img); t.flipY = flip; t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = srgb ? T.sRGBEncoding : T.LinearEncoding; t.anisotropy = 8; t.needsUpdate = true; URL.revokeObjectURL(url); res(t); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('image')); }; img.src = url; });
}
async function applyMaps(e) {
  const src = e.custom; if (!src) return;
  const flip = !/\.(glb|gltf)$/i.test(e.fileName || '');
  const mp = e.maps || {};
  const alb = mp.albedo ? await loadTex(mp.albedo, true, flip) : null, nrm = mp.normal ? await loadTex(mp.normal, false, flip) : null;
  const s = mp.normalScale ?? 1;
  const fix = base => {
    // Matte by default: every textured garment gets a fully rough, non-metallic standard material
    const n = new T.MeshStandardMaterial({ color: base.color ? base.color.clone() : 0xffffff, map: base.map || null,
      normalMap: base.normalMap || null, roughness: 1, metalness: 0, transparent: !!base.transparent, opacity: base.opacity ?? 1,
      alphaTest: base.alphaTest || 0, alphaMap: base.alphaMap || null });
    n.name = base.name; if (base.normalScale) n.normalScale.copy(base.normalScale);
    n.side = T.DoubleSide;
    if (alb) { n.map = alb; if (n.color) n.color.set(0xffffff); }
    n.normalMap = nrm; if (nrm && n.normalScale) n.normalScale.set(s, s);
    n.needsUpdate = true; return n;
  };
  src.parts.forEach(p => { if (!p.origMat) p.origMat = p.material; p.material = Array.isArray(p.origMat) ? p.origMat.map(fix) : fix(p.origMat); });
  if (e.mesh) targetsOf(e).forEach((mesh, k) => { const pm = src.parts[k] && src.parts[k].material; if (!pm) return;
    const nm = Array.isArray(pm) ? pm.map(x => x.clone()) : pm.clone(); mesh.material = nm; mesh.userData.orig = nm; });
  applyView();
}
let mapTarget = null;
$('#mapIn').addEventListener('change', async ev => {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f || !mapTarget) return;
  const { id, kind } = mapTarget, e = S.customLib.get(id); if (!e) return;
  try {
    await ensureSource(e);
    e.maps = e.maps || {}; e.maps[kind] = { name: f.name, type: f.type || 'image/png', buf: await f.arrayBuffer() };
    await applyMaps(e);
    e.def.thumb = makeThumb(e.custom) || e.def.thumb;
    saveItem(e); renderWearList(); showGarmentWindow(id, 'maps');
  } catch (err) { console.error(err); toast('Could not read that image. Use PNG, JPG or WebP.'); }
});

