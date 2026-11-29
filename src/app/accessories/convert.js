/* ---------- convert ---------- */
async function convertItem(id, toAcc, copy) {
  const e0 = S.customLib.get(id); if (!e0 || S.busy) return;
  let e = e0;
  if (copy) {
    const nid = newId();
    e = { def: { ...e0.def, id: nid, slot: nid, name: `${e0.def.name} (${toAcc ? 'accessory' : 'garment'})` }, custom: null, mesh: null,
      fileBuf: e0.fileBuf, fileName: e0.fileName, saved: e0.custom ? { place: { ...e0.custom.place }, pose: { ...e0.custom.pose }, fit: { ...e0.custom.fit } } : e0.saved,
      maps: e0.maps || null, added: Date.now() };
    if (toAcc && S.sections.some(s => s.id === 'acc')) e.def.tag = 'acc';
    S.customLib.set(nid, e);
  }
  e.kind = toAcc ? 'accessory' : undefined;
  if (toAcc) e.acc = e.acc || ACC_DEFAULT(); else { e.acc = null; }
  if (toAcc) { e.sculptDelta = null; e.liq = null; e.cloth = null; e.detail = null; e.pinW = null; e.sculptAmt = 100; }
  if (copy) { await ensureSource(e); libraryAdd(e); toast(`Added ${e.def.name} to your library.`); return; }
  saveItem(e); renderLibrary();
  if (S.equipped.has(id)) {
    S.busy = true; status('Rebinding', true); await nextFrame();
    try { await ensureSource(e); bindCustomEntry(e); resolveLayers(); setPose(S.pose); } catch (err) { console.error(err); }
    S.busy = false; renderWearList(); status('Ready');
    if (toAcc) { S.selected = id; renderSculptBox(); startMaskPaint(e, true); }
  }
  toast(toAcc ? `${e.def.name} is now an accessory.` : `${e.def.name} is now a garment.`);
}

/* a full copy of a library item: same kind, fit, sculpting, mask and layer settings */
async function duplicateItem(id) {
  const e0 = S.customLib.get(id); if (!e0 || S.busy) return;
  const nid = newId(), clone = v => v == null ? v : structuredClone(v), arr = clone;
  const src = e0.custom || null;
  const e = { def: { ...e0.def, id: nid, slot: nid, name: `${e0.def.name} copy`, order: (e0.def.order || 0) + 0.5 }, custom: null, mesh: null,
    fileBuf: e0.fileBuf, fileName: e0.fileName, saved: src ? { place: clone(src.place), pose: clone(src.pose), fit: clone(src.fit) } : clone(e0.saved),
    maps: e0.maps || null, kind: e0.kind, acc: clone(e0.acc),
    sculptDelta: arr(e0.sculptDelta), liq: clone(e0.liq), cloth: clClone(e0.cloth), sculptAmt: e0.sculptAmt, pinW: arr(e0.pinW), detail: arr(e0.detail), blend: e0.blend, blendW: arr(e0.blendW), noRecv: e0.noRecv, noCast: e0.noCast, lforce: clone(e0.lforce), glatt: e0.glatt ? structuredClone(e0.glatt) : null, cageFile: (e0.custom && e0.custom.cageFile) || e0.cageFile || null, added: Date.now() };
  S.customLib.set(nid, e);
  await ensureSource(e); libraryAdd(e); toast(`Duplicated as ${e.def.name}`);
}
