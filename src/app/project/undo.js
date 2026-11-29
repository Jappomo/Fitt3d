/* ---------- undo / redo ---------- */
// Scene history: which garments are worn, their layer order and visibility. Sculpt mode uses its own stroke history.
const H = { stack: [], idx: -1, applying: false, labels: [] };
const sceneSnap = () => JSON.stringify({ o: (S.layerOrder || []).filter(id => S.equipped.has(id)), h: (S.layerOrder || []).filter(id => S.equipped.get(id) && S.equipped.get(id).hidden) });
function describeChange(a, b) {
  if (!a) return '';
  const A = JSON.parse(a), B = JSON.parse(b), nm = id => (S.customLib.get(id) || { def: { name: 'garment' } }).def.name;
  const on = B.o.find(id => !A.o.includes(id)), off = A.o.find(id => !B.o.includes(id));
  if (on) return `wear ${nm(on)}`; if (off) return `take off ${nm(off)}`;
  if (A.h.join() !== B.h.join()) return 'visibility'; return 'layer order';
}
function recordHistory() {
  if (H.applying || S.restoring || S.fitting) return;
  const s = sceneSnap(); if (H.stack[H.idx] === s) return;
  const label = describeChange(H.stack[H.idx], s);
  H.stack = H.stack.slice(0, H.idx + 1); H.labels = H.labels.slice(0, H.idx + 1);
  H.stack.push(s); H.labels.push(label); H.idx = H.stack.length - 1;
  if (H.stack.length > 60) { H.stack.shift(); H.labels.shift(); H.idx--; }
  markDirty();
}
const undoLabel = () => K ? (K.undo.length ? 'sculpt stroke' : '') : (H.idx > 0 ? H.labels[H.idx] || 'change' : '');
const redoLabel = () => K ? (K.redo && K.redo.length ? 'sculpt stroke' : '') : (H.idx < H.stack.length - 1 ? H.labels[H.idx + 1] || 'change' : '');
async function applySnap(json) {
  const T0 = JSON.parse(json);
  H.applying = true; S.busy = true; status('Updating scene', true);
  try {
    for (const id of [...S.equipped.keys()]) if (!T0.o.includes(id)) unequip(id, true);
    for (const id of T0.o) {
      if (S.equipped.has(id)) continue;
      const e = S.customLib.get(id); if (!e) continue;
      await ensureSource(e); await nextFrame(); bindCustomEntry(e); S.equipped.set(id, e);
    }
    S.layerOrder = T0.o.filter(id => S.equipped.has(id));
    for (const [id, e] of S.equipped) e.hidden = T0.h.includes(id);
    if (S.selected && !S.equipped.has(S.selected)) S.selected = null;
    resolveLayers(); renderWearList(); applyView();
  } catch (e) { console.error(e); toast('Could not restore that step.'); }
  S.busy = false; H.applying = false; status('Ready');
}
async function doUndo() {
  if (S.busy) return;
  if (K) { sculptUndo(); return; }
  if (S.fitting) { toast('Finish or cancel the fit first.'); return; }
  if (H.idx <= 0) { toast('Nothing to undo.'); return; }
  const lbl = H.labels[H.idx]; H.idx--; await applySnap(H.stack[H.idx]); toast(`Undid ${lbl || 'last change'}.`);
}
async function doRedo() {
  if (S.busy) return;
  if (K) { sculptRedo(); return; }
  if (S.fitting) { toast('Finish or cancel the fit first.'); return; }
  if (H.idx >= H.stack.length - 1) { toast('Nothing to redo.'); return; }
  H.idx++; await applySnap(H.stack[H.idx]); toast(`Redid ${H.labels[H.idx] || 'change'}.`);
}
function selectLast() {
  const id = S.prevSelected;
  if (!id || !S.equipped.has(id)) { toast('No previous selection.'); return; }
  if (S.selected === id) return;
  selectGarment(id);
}

