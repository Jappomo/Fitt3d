/* ---------- downloads ---------- */
const baseName = e => (e.fileName || e.def.name).replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_');
async function saveZip(files, name) {
  const dl = await downloadsP;
  if (!dl) { try { browserSave(name, fflate.zipSync(files, { level: 6 }), 'application/zip'); toast(`Saved ${name}`); } catch (e) { toast('The file could not be saved here.'); } return; }
  try { await dl.save({ filename: name, data: fflate.zipSync(files, { level: 6 }) }); toast(`Saved ${name}`); }
  catch (err) { if (err && err.code !== 'declined') toast('The file could not be saved here.'); }
}
function exportOriginal(e) { saveZip({ [e.fileName || e.def.name]: new Uint8Array(e.fileBuf.slice(0)) }, baseName(e) + '-original.zip'); }
async function exportMorphed(e) {
  if (!S.equipped.has(e.def.id) || !e.mesh) { toast('Wear the garment first. Export morphed saves its fitted and sculpted shape.'); return; }
  const g = new T.Group(); g.name = e.def.name + ' morphed';
  targetsOf(e).forEach(t => {
    const geo = t.geometry.clone(); ['skinIndex', 'skinWeight'].forEach(a => geo.deleteAttribute(a));
    const mat = t.userData.orig || t.material;
    g.add(new T.Mesh(geo, Array.isArray(mat) ? mat.map(x => x.clone()) : mat.clone()));
  });
  try {
    const glb = await new Promise((res, rej) => new T.GLTFExporter().parse(g, res, rej, { binary: true }));
    await saveZip({ [baseName(e) + '-morphed.glb']: new Uint8Array(glb) }, baseName(e) + '-morphed.zip');
  } catch (err) { console.error(err); toast('Could not export the morphed garment.'); }
}
$('#reloadIn').addEventListener('change', async ev => {
  const f = ev.target.files[0]; ev.target.value = ''; const e = S.customLib.get(S._reloadId); if (!f || !e) return;
  S.busy = true; status(`Reloading ${f.name}`, true);
  try {
    const buf = await f.arrayBuffer(), { root } = await parseBuffer(f.name, buf.slice(0));
    const old = e.custom || { place: e.saved?.place, pose: e.saved?.pose, fit: e.saved?.fit };
    const src = makeCustomSource(root, e.def.name); if (!src) throw new Error('nomesh');
    if (old.place) Object.assign(src.place, old.place); if (old.pose) Object.assign(src.pose, old.pose); if (old.fit) Object.assign(src.fit, old.fit);
    src.fileBuf = buf; src.fileName = f.name;
    e.custom = src; e.fileBuf = buf; e.fileName = f.name; e.saved = { place: src.place, pose: src.pose, fit: src.fit };
    if (e.maps) await applyMaps(e);
    e.def.thumb = makeThumb(src) || e.def.thumb;
    if (S.equipped.has(e.def.id)) { bindCustomEntry(e); setPose(S.pose); resolveLayers(); }
    saveItem(e); renderWearList();
    toast(`Reloaded ${e.def.name} from ${f.name}`);
  } catch (err) { console.error(err); toast('Could not reload from that file.'); }
  finally { S.busy = false; status('Ready'); }
});

