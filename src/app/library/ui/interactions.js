/* ---------- interactions ---------- */
$('#library').addEventListener('click', ev => {
  if (ev.target.closest('[data-libimport]')) { $('#garmentIn').click(); return; }
  const del = ev.target.closest('[data-del]');
  if (del) { ev.stopPropagation(); confirmDelete(del.dataset.del); return; }
  const op = ev.target.closest('[data-opts]');
  if (op) { ev.stopPropagation(); openItemMenu(op.dataset.opts, op); return; }
  const sd = ev.target.closest('[data-secdel]');
  if (sd) { const s = S.sections.find(x => x.id === sd.dataset.secdel);
    confirmDialog({ title: `Delete section ${s.name}?`, body: 'Garments in it move to Unsorted.', confirm: 'Delete section', danger: true }).then(ok => ok && deleteSection(s.id)); return; }
  const tg = ev.target.closest('[data-toggle]');
  if (tg) { const s = S.sections.find(x => x.id === tg.dataset.toggle); s.collapsed = !s.collapsed; saveSections(); renderLibrary(); return; }
  const hd = ev.target.closest('.lib-head');
  if (hd && !ev.target.closest('[data-rename]')) { const s = S.sections.find(x => x.id === hd.dataset.sechead); s.collapsed = !s.collapsed; saveSections(); renderLibrary(); return; }
  const it = ev.target.closest('[data-item]'); if (it) { equip(it.dataset.item); }
});
$('#library').addEventListener('keydown', ev => {
  const it = ev.target.closest('[data-item]');
  if (it && ev.target === it && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); equip(it.dataset.item); }
  if (it && ev.target === it && (ev.key === 'Delete' || ev.key === 'Backspace')) { ev.preventDefault(); confirmDelete(it.dataset.item); }
});
$('#library').addEventListener('dblclick', ev => { const n = ev.target.closest('[data-rename]'); if (n) startRename(n.dataset.rename); });
function startRename(id) {
  const el = $(`[data-rename="${id}"]`); if (!el) return;
  const s = S.sections.find(x => x.id === id);
  const inp = document.createElement('input'); inp.type = 'text'; inp.value = s.name; inp.className = 'sec-input'; inp.id = 'rename-' + id; inp.setAttribute('aria-label', 'Section name');
  el.replaceWith(inp); inp.focus(); inp.select();
  const done = keep => { const v = inp.value.trim(); if (keep && v) { s.name = v.slice(0, 40); saveSections(); } renderLibrary(); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); e.stopPropagation(); });
  inp.addEventListener('blur', () => done(true));
}
