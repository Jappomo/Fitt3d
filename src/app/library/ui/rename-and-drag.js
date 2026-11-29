/* ---------- rename a garment (library tile, garment window) ---------- */
function renameItem(id, name) {
  const e = S.customLib.get(id); if (!e) return false;
  const v = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!v || v === e.def.name) return false;
  e.def.name = v; saveItem(e); renderLibrary(); renderRail(); renderWearList();
  toast(`Renamed to ${v}`); return true;
}
function startItemRename(id) {
  const e = S.customLib.get(id); if (!e) return;
  const s = S.sections.find(x => x.id === e.def.tag);
  if (s && s.collapsed) { s.collapsed = false; saveSections(); renderLibrary(); }
  const tile = $(`#library [data-item="${id}"]`), el = tile && tile.querySelector('.nm'); if (!el) return;
  tile.draggable = false;
  const inp = document.createElement('input'); inp.type = 'text'; inp.value = e.def.name; inp.className = 'nm-input'; inp.maxLength = 60;
  inp.setAttribute('aria-label', 'Garment name');
  el.replaceWith(inp); inp.focus(); inp.select();
  let fin = false;
  const done = keep => { if (fin) return; fin = true; if (!(keep && renameItem(id, inp.value))) renderLibrary(); };
  inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') done(true); if (ev.key === 'Escape') done(false); ev.stopPropagation(); });
  ['click', 'pointerdown', 'dblclick'].forEach(t => inp.addEventListener(t, ev => ev.stopPropagation()));
  inp.addEventListener('blur', () => done(true));
}
function addSection() {
  const s = { id: 's' + Date.now().toString(36), name: 'New section', icon: null, collapsed: false };
  const ui = S.sections.findIndex(x => x.id === 'unsorted');
  S.sections.splice(ui < 0 ? S.sections.length : ui, 0, s); saveSections(); renderLibrary(); startRename(s.id);
}
function deleteSection(id) {
  const s = S.sections.find(x => x.id === id); if (!s || s.fixed) return;
  let moved = 0;
  for (const e of S.customLib.values()) if (e.def.tag === id) { e.def.tag = 'unsorted'; e.def.order = 1000 + moved++; saveItem(e); }
  S.sections = S.sections.filter(x => x.id !== id); saveSections(); renderLibrary();
  status(moved ? `Deleted ${s.name}. Moved ${moved} garment${moved > 1 ? 's' : ''} to Unsorted.` : `Deleted ${s.name}`);
}
$('#libSearch').addEventListener('input', ev => { S.libSearch = ev.target.value; renderLibrary(); });
$('#libAddSec').addEventListener('click', addSection);
$('#libImport').addEventListener('click', () => $('#garmentIn').click());

// drag: items between/within sections, sections among sections, items onto the figure
let dragK = null;
const clearMarks = () => document.querySelectorAll('.drop-before,.drop-after,.drop-into').forEach(x => x.classList.remove('drop-before', 'drop-after', 'drop-into'));
$('#library').addEventListener('dragstart', ev => {
  const it = ev.target.closest('[data-item]'), sh = ev.target.closest('[data-sechead]');
  if (it) { dragK = { type: 'item', id: it.dataset.item }; ev.dataTransfer.setData('text/plain', 'garment:' + it.dataset.item); ev.dataTransfer.effectAllowed = 'copyMove'; it.classList.add('dragging'); }
  else if (sh) { dragK = { type: 'sec', id: sh.dataset.sechead }; ev.dataTransfer.setData('text/plain', 'section:' + sh.dataset.sechead); ev.dataTransfer.effectAllowed = 'move'; sh.parentElement.classList.add('dragging'); }
});
$('#library').addEventListener('dragend', () => { dragK = null; clearMarks(); document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')); });
function dropTarget(ev) {
  if (!dragK) return null;
  if (dragK.type === 'item') {
    const it = ev.target.closest('[data-item]');
    if (it && it.dataset.item !== dragK.id) { const r = it.getBoundingClientRect(); return { el: it, kind: ev.clientX < r.left + r.width / 2 ? 'before' : 'after', sec: it.closest('[data-sec]').dataset.sec, ref: it.dataset.item }; }
    const sec = ev.target.closest('[data-sec]'); if (sec) return { el: sec, kind: 'into', sec: sec.dataset.sec };
  } else {
    const sec = ev.target.closest('[data-sec]');
    if (sec && sec.dataset.sec !== dragK.id) { const r = sec.getBoundingClientRect(); return { el: sec, kind: ev.clientY < r.top + Math.min(r.height / 2, 24) ? 'before' : 'after', sec: sec.dataset.sec }; }
  }
  return null;
}
$('#library').addEventListener('dragover', ev => {
  const t = dropTarget(ev); clearMarks(); if (!t) return;
  ev.preventDefault(); ev.dataTransfer.dropEffect = 'move'; t.el.classList.add('drop-' + t.kind);
});
$('#library').addEventListener('drop', ev => {
  const t = dropTarget(ev); clearMarks(); if (!t) return; ev.preventDefault();
  if (dragK.type === 'item') {
    const e = S.customLib.get(dragK.id); if (!e) return;
    const list = [...S.customLib.values()].filter(x => x.def.tag === t.sec && x !== e).sort((a, b) => a.def.order - b.def.order);
    let at = list.length;
    if (t.ref) { at = list.findIndex(x => x.def.id === t.ref); if (t.kind === 'after') at++; }
    list.splice(at, 0, e);
    const moved = e.def.tag !== t.sec; e.def.tag = t.sec;
    list.forEach((x, i) => { if (x.def.order !== i || x === e) { x.def.order = i; saveItem(x); } });
    if (moved) status(`Moved ${e.def.name} to ${S.sections.find(s => s.id === t.sec).name}`);
  } else {
    const s = S.sections.find(x => x.id === dragK.id); const rest = S.sections.filter(x => x !== s);
    let at = rest.findIndex(x => x.id === t.sec); if (t.kind === 'after') at++;
    rest.splice(at, 0, s); S.sections = rest; saveSections();
  }
  dragK = null; renderLibrary();
});

