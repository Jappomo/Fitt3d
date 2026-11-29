/* ---------- render ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function secIcon(s) { const d = s.icon && ICONS[s.icon] ? ICONS[s.icon] : FOLDER_ICON; return `<svg class="sec-ic" viewBox="0 0 48 48" aria-hidden="true"><path d="${d}"/></svg>`; }
function renderLibrary() {
  const lib = $('#library'); if (!lib) return;
  const q = S.libSearch.trim().toLowerCase();
  const all = [...S.customLib.values()];
  $('#wCount').textContent = all.length ? String(all.length) : '';
  if (!all.length) {
    lib.innerHTML = `<div class="lib-empty"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 9l-9 6 4 7 5-3v21h14V19l5 3 4-7-9-6c-1 3-4 5-7 5s-6-2-7-5z"/></svg>
      <p>Your library is empty. Import a garment (.fbx, .glb, .obj) or drop one on the figure. Fitted garments are filed here by type and kept in this browser.</p>
      <button class="btn small primary" type="button" data-libimport="1">Import garment</button></div>`;
    return;
  }
  const secHTML = S.sections.map(s => {
    const items = all.filter(e => e.def.tag === s.id && (!q || e.def.name.toLowerCase().includes(q))).sort((a, b) => a.def.order - b.def.order);
    if (q && !items.length) return '';
    const open = !s.collapsed || !!q;
    const tiles = items.map(e => {
      const on = S.equipped.has(e.def.id), sel = S.selected === e.def.id;
      const pic = e.def.thumb ? `<img src="${e.def.thumb}" alt="" draggable="false">` : `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${ICONS.tee}"/></svg>`;
      return `<div class="lib-item${on ? ' on' : ''}${sel ? ' sel' : ''}" draggable="true" data-item="${e.def.id}" role="button" tabindex="0" aria-pressed="${on}" title="${esc(e.def.name)}">
        <div class="pic">${pic}</div><span class="nm">${esc(e.def.name)}</span>
        <span class="acts"><button class="mini" type="button" data-opts="${e.def.id}" aria-label="Options for ${esc(e.def.name)}" title="Options"><svg viewBox="0 0 14 14" fill="currentColor"><circle cx="3" cy="7" r="1.3"/><circle cx="7" cy="7" r="1.3"/><circle cx="11" cy="7" r="1.3"/></svg></button>
        <button class="mini del" type="button" data-del="${e.def.id}" aria-label="Delete ${esc(e.def.name)}" title="Delete"><svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2.5 4h9M5.5 4V2.7h3V4M3.8 4l.6 7.5h5.2l.6-7.5M6 6.2v3.5M8 6.2v3.5"/></svg></button></span></div>`;
    }).join('');
    const live = items.some(e => S.equipped.has(e.def.id) || S.selected === e.def.id);
    return `<section class="lib-sec" data-sec="${s.id}">
      <header class="lib-head" draggable="true" data-sechead="${s.id}">
        <button class="chev" type="button" data-toggle="${s.id}" aria-expanded="${open}" aria-label="${open ? 'Collapse' : 'Expand'} ${esc(s.name)}"><svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3.5 2 7 5 3.5 8"/></svg></button>
        ${secIcon(s)}<span class="sec-name" data-rename="${s.id}" title="Double-click to rename">${esc(s.name)}</span><span class="sec-count">${live ? '<i class="live" title="Worn or selected"></i>' : ''}${items.length}</span>
        ${s.fixed ? '' : `<button class="sec-del" type="button" data-secdel="${s.id}" aria-label="Delete section ${esc(s.name)}" title="Delete section"><svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.6"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg></button>`}
      </header>
      ${open ? `<div class="lib-grid" data-drop="${s.id}">${tiles || '<div class="lib-drop">Drop garments here</div>'}</div>` : ''}
    </section>`;
  }).join('');
  lib.innerHTML = secHTML;
  renderRail();
}
/* collapsed wardrobe: one icon per section, sections in use highlighted */
function renderRail() {
  const rail = $('#railSecs'); if (!rail) return;
  const all = [...S.customLib.values()];
  rail.innerHTML = S.sections.map(s => {
    const items = all.filter(e => e.def.tag === s.id), n = items.length;
    const used = items.some(e => S.equipped.has(e.def.id) || S.selected === e.def.id);
    const worn = items.filter(e => S.equipped.has(e.def.id)).length;
    const tip = `${s.name} · ${n} garment${n === 1 ? '' : 's'}${worn ? `, ${worn} worn` : ''}`;
    return `<button class="rail-sec${n ? ' has' : ''}${used ? ' used' : ''}" type="button" data-railsec="${s.id}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${secIcon(s).replace('class="sec-ic" ', '')}${n ? `<span class="n">${n}</span>` : ''}</button>`;
  }).join('');
}
$('#railSecs').addEventListener('click', ev => {
  const b = ev.target.closest('[data-railsec]'); if (!b) return;
  const s = S.sections.find(x => x.id === b.dataset.railsec); if (!s) return;
  s.collapsed = false; saveSections(); hideRailTip();
  setLeftCollapsed(false); renderLibrary();
  requestAnimationFrame(() => { const el = $(`[data-sec="${s.id}"]`); if (el) el.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' }); });
});
let railTip = null;
function hideRailTip() { if (railTip) { railTip.remove(); railTip = null; } }
$('#railSecs').addEventListener('pointerover', ev => {
  const b = ev.target.closest('[data-railsec]'); if (!b) return;
  hideRailTip(); railTip = document.createElement('div'); railTip.className = 'rail-tip'; railTip.textContent = b.dataset.tip; document.body.appendChild(railTip);
  const r = b.getBoundingClientRect(); railTip.style.left = (r.right + 10) + 'px'; railTip.style.top = (r.top + r.height / 2 - railTip.offsetHeight / 2) + 'px';
});
$('#railSecs').addEventListener('pointerout', ev => { if (!ev.relatedTarget || !ev.relatedTarget.closest || !ev.relatedTarget.closest('[data-railsec]')) hideRailTip(); });
$('#railSecs').addEventListener('scroll', hideRailTip);

