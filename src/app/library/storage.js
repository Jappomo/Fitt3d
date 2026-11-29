/* ---------- per-browser storage (IndexedDB) ---------- */
const DB = (() => {
  let dbp = null;
  const open = () => WIPED ? Promise.reject(new Error('wiped')) : dbp || (dbp = new Promise((res, rej) => {
    try { const r = indexedDB.open('drape-studio', 1);
      r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('items')) d.createObjectStore('items', { keyPath: 'id' }); if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta'); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); }
  }));
  const tx = async (store, mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction(store, mode), req = fn(t.objectStore(store)); t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
  return {
    close: async () => { if (!dbp) return; const p = dbp; dbp = null; try { (await p).close(); } catch (e) { /* ok */ } },
    putItem: it => tx('items', 'readwrite', s => s.put(it)).catch(e => console.warn('save failed', e)),
    delItem: id => tx('items', 'readwrite', s => s.delete(id)).catch(() => {}),
    allItems: () => tx('items', 'readonly', s => s.getAll()).catch(() => []),
    putMeta: (k, v) => tx('meta', 'readwrite', s => s.put(v, k)).catch(() => {}),
    getMeta: k => tx('meta', 'readonly', s => s.get(k)).catch(() => null)
  };
})();
function saveItem(entry) {
  if (!entry.fileBuf) return;
  const src = entry.custom || {};
  const rec = { id: entry.def.id, name: entry.def.name, tag: entry.def.tag, order: entry.def.order, fileName: entry.fileName, buf: entry.fileBuf,
    thumb: entry.def.thumb || null, place: src.place || entry.saved?.place, pose: src.pose || entry.saved?.pose, fit: src.fit || entry.saved?.fit, marks: src.marks || entry.saved?.marks || null,
    sculpt: entry.sculptDelta || null, liq: entry.liq || null, easeAdj: entry.easeAmt || null, wrk: entry.wrk && entry.wrk.lines && entry.wrk.lines.length ? entry.wrk : null, cloth: entry.cloth || null, sculptAmt: entry.sculptAmt ?? null, pinW: entry.pinW || null, detail: entry.detail || null, maps: entry.maps || null, blend: entry.blend ?? null, blendW: entry.blendW || null, kind: entry.kind || null, acc: entry.acc || null, noRecv: !!entry.noRecv, noCast: !!entry.noCast, lforce: entry.lforce || null, glatt: entry.glatt && entry.glatt.length ? entry.glatt : null, cage: src.cageFile || entry.cageFile || null, added: entry.added || Date.now() };
  entry.added = rec.added;
  DB.putItem(rec);
}
const saveSections = () => DB.putMeta('sections', S.sections.map(({ id, name, icon, fixed, collapsed }) => ({ id, name, icon, fixed, collapsed })));
async function restoreLibrary() {
  const secs = await DB.getMeta('sections');
  const uiv = await DB.getMeta('uiVersion');
  if (Array.isArray(secs) && secs.length) { S.sections = secs; if ((uiv || 0) < 7) S.sections.forEach(s => (s.collapsed = true)); if (!S.sections.some(s => s.id === 'unsorted')) S.sections.push({ id: 'unsorted', name: 'Unsorted', fixed: true, collapsed: false }); }
  const items = await DB.allItems();
  for (const r of items || []) {
    if (!r || !r.buf || S.customLib.has(r.id)) continue;
    const tag = S.sections.some(s => s.id === r.tag) ? r.tag : 'unsorted';
    S.customLib.set(r.id, { def: { id: r.id, name: r.name, cat: 'Custom', slot: r.id, custom: true, tag, order: r.order ?? 0, thumb: r.thumb }, custom: null, mesh: null,
      fileBuf: r.buf, fileName: r.fileName, saved: { place: r.place, pose: r.pose, fit: r.fit, marks: r.marks || null }, cageFile: r.cage || null, sculptDelta: r.sculpt || null, liq: r.liq || null, easeAmt: r.easeAdj || 0, wrk: r.wrk || null, cloth: r.cloth || null, sculptAmt: r.sculptAmt ?? undefined, pinW: r.pinW || null, detail: r.detail || null, maps: r.maps || null, blend: r.blend ?? undefined, blendW: r.blendW || null, kind: r.kind || undefined, acc: r.acc || null, noRecv: !!r.noRecv, noCast: !!r.noCast, lforce: r.lforce || null, glatt: r.glatt || null, added: r.added });
  }
  DB.putMeta('uiVersion', 7); saveSections();
  renderLibrary();
  if (items && items.length) status(`Library restored · ${items.length} garment${items.length > 1 ? 's' : ''}`);
}
async function ensureSource(entry) {
  if (entry.custom) return entry.custom;
  const { root } = await parseBuffer(entry.fileName, entry.fileBuf);
  const src = makeCustomSource(root, entry.def.name);
  if (!src) throw new Error('nomesh');
  const sv = entry.saved || {};
  if (sv.place) Object.assign(src.place, sv.place); if (sv.pose) Object.assign(src.pose, sv.pose); if (sv.fit) Object.assign(src.fit, sv.fit);
  if (sv.marks) src.marks = sv.marks;
  src.fileBuf = entry.fileBuf; src.fileName = entry.fileName;
  if (entry.cageFile && entry.cageFile.buf) { try { src.cage = await loadCageGeo(entry.cageFile, src); src.cageFile = entry.cageFile; } catch (e) { console.warn('custom cage unreadable', e); } }
  entry.custom = src;
  if (entry.maps && (entry.maps.albedo || entry.maps.normal)) { try { await applyMaps(entry); } catch (e) { console.warn(e); } }
  return src;
}
function libraryAdd(entry) {
  const tag = guessTag(entry.def.name);
  const inTag = [...S.customLib.values()].filter(e => e.def.tag === tag && e !== entry);
  entry.def.tag = tag; entry.def.order = inTag.length ? Math.max(...inTag.map(e => e.def.order)) + 1 : 0;
  try { entry.def.thumb = makeThumb(entry.custom); } catch (e) { console.warn(e); }
  const sec = S.sections.find(s => s.id === tag); if (sec) sec.collapsed = false;
  saveItem(entry); renderLibrary();
}
async function confirmDelete(id) {
  const e = S.customLib.get(id); if (!e) return;
  const ok = await confirmDialog({ title: `Delete ${e.def.name}?`, body: 'This removes the garment, its fit, sculpting and maps from your library. The original file on your computer is not touched.', confirm: 'Delete', danger: true });
  if (ok) deleteItem(id);
}
function deleteItem(id) {
  const e = S.customLib.get(id); if (!e) return;
  if (F && F.editId === id) cancelFitting(true);
  if (S.equipped.has(id)) unequip(id, true);
  S.customLib.delete(id); DB.delItem(id);
  resolveLayers(); renderWearList(); renderLibrary();
  status(`Deleted ${e.def.name} from the library`);
}

