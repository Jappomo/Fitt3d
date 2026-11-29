/* ---------- item options menu ---------- */
const MI = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
function closeMenu() { const m = $('#itemMenu'); if (m) m.remove(); }
function openItemMenu(id, anchor) {
  closeMenu();
  const m = document.createElement('div'); m.className = 'menu'; m.id = 'itemMenu'; m.setAttribute('role', 'menu');
  m.innerHTML = `<button type="button" role="menuitem" data-act="rename">${MI('<path d="M4 16h3.2L16 7.2 12.8 4 4 12.8V16Z"/><path d="m11.2 5.6 3.2 3.2"/>')}Rename</button>
    <button type="button" role="menuitem" data-act="info">${MI('<circle cx="10" cy="10" r="7"/><path d="M10 9v5M10 6.2v.1"/>')}Garment info and maps</button><hr>
    ${(() => { const acc = S.customLib.get(id) && S.customLib.get(id).kind === 'accessory', CH = '<svg class="sub-chev" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m8 5 5 5-5 5"/></svg>';
      const conv = acc ? `<button type="button" role="menuitem" data-act="toGar">${MI('<path d="M7 3.5 4 5.5v3l2 .5V17h8V9l2-.5v-3l-3-2c-.5 1.2-1.6 2-3 2s-2.5-.8-3-2z"/>')}Garment</button><button type="button" role="menuitem" data-act="toGarCopy">${MI('<rect x="6" y="6" width="10" height="11" rx="1.5"/><path d="M4 13V4.5A1.5 1.5 0 0 1 5.5 3H13"/>')}Copy to garment</button>`
        : `<button type="button" role="menuitem" data-act="toAcc">${MI('<path d="M6 7V5.5a4 4 0 0 1 8 0V7M4 7h12l-1 10H5z"/>')}Accessory</button><button type="button" role="menuitem" data-act="toAccCopy">${MI('<rect x="6" y="6" width="10" height="11" rx="1.5"/><path d="M4 13V4.5A1.5 1.5 0 0 1 5.5 3H13"/>')}Copy to accessory</button>`;
      return `<div class="mi-sub"><button type="button" role="menuitem" aria-haspopup="menu">${MI('<path d="M4 7h10l-3-3M16 13H6l3 3"/>')}Convert to${CH}</button><div class="menu mi-subm" role="menu">${conv}</div></div>
        <button type="button" role="menuitem" data-act="dup">${MI('<rect x="6.5" y="6.5" width="10" height="10" rx="1.5"/><path d="M13.5 6.5V4.5A1.5 1.5 0 0 0 12 3H4.5A1.5 1.5 0 0 0 3 4.5V12a1.5 1.5 0 0 0 1.5 1.5h2"/>')}Duplicate</button><hr>
        <div class="mi-sub"><button type="button" role="menuitem" aria-haspopup="menu">${MI('<path d="M10 3v10M6.5 9.5 10 13l3.5-3.5M3.5 14.5V17h13v-2.5"/>')}Export${CH}</button><div class="menu mi-subm" role="menu">
          <button type="button" role="menuitem" data-act="exOrig">${MI('<path d="M5 3h7l3 3v11H5z"/><path d="M12 3v3h3"/>')}Export original</button>
          <button type="button" role="menuitem" data-act="exMorph">${MI('<path d="M5 3h7l3 3v11H5z"/><path d="M8 12c1.2-2 2.8-2 4 0"/>')}Export morphed</button></div></div><hr>`; })()}
    <button type="button" role="menuitem" data-act="reload">${MI('<path d="M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3.5h-3.5"/>')}Reload from disk</button>`;
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(innerWidth - mw - 8, r.right - mw)) + 'px';
  m.style.top = (r.bottom + mh + 8 > innerHeight ? Math.max(8, r.top - mh - 6) : r.bottom + 6) + 'px';
  m.querySelector('button').focus();
  m.addEventListener('click', ev => { const b = ev.target.closest('[data-act]'); if (!b) return; closeMenu(); itemAction(b.dataset.act, id); });
  m.addEventListener('keydown', ev => { if (ev.key === 'Escape') { closeMenu(); anchor.focus(); } });
}
document.addEventListener('pointerdown', ev => { if (!ev.target.closest('#itemMenu') && !ev.target.closest('[data-opts]')) closeMenu(); });
function itemAction(act, id) {
  const e = S.customLib.get(id); if (!e) return;
  if (act === 'rename') startItemRename(id);
  else if (act === 'info') showGarmentWindow(id, 'info');
  else if (act === 'toAcc') convertItem(id, true, false);
  else if (act === 'toAccCopy') convertItem(id, true, true);
  else if (act === 'toGar') convertItem(id, false, false);
  else if (act === 'toGarCopy') convertItem(id, false, true);
  else if (act === 'dup') duplicateItem(id);
  else if (act === 'exOrig') exportOriginal(e);
  else if (act === 'exMorph') exportMorphed(e);
  else if (act === 'reload') { S._reloadId = id; $('#reloadIn').click(); }
}

