/* ---------- layer influence popover (Receive / Cast) ---------- */
function closeForce() { const m = $('#forcePop'); if (m) m.remove(); document.removeEventListener('pointerdown', forceOut, true); }
function forceOut(ev) { if (!ev.target.closest('#forcePop') && !ev.target.closest('[data-force]')) closeForce(); }
function openForce(btn) {
  const id = btn.dataset.force, e = S.equipped.get(id); if (!e) return;
  if ($('#forcePop') && $('#forcePop').dataset.id === id) { closeForce(); return; }
  closeForce();
  const m = document.createElement('div'); m.id = 'forcePop'; m.className = 'force-pop'; m.dataset.id = id;
  const row = (k, label, on) => `<div class="fp-row"><span><b>${label}</b></span><button type="button" class="switch" role="switch" data-fk="${k}" aria-checked="${on}" aria-label="${label}"></button></div>`;
  m.innerHTML = `<div class="fp-head">Layer influence</div>${row('recv', 'Receive', !e.noRecv)}${row('cast', 'Cast', !e.noCast)}${row('above', 'Receive from Garments', !!(e.lforce && e.lforce.on))}`;
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', ev => { const t = ev.target.closest('[data-fk]'); if (!t || S.busy) return;
    const fk = t.dataset.fk;
    if (fk === 'recv') e.noRecv = !e.noRecv; else if (fk === 'cast') e.noCast = !e.noCast; else lfOf(e).on = !lfOf(e).on;
    t.setAttribute('aria-checked', String(fk === 'recv' ? !e.noRecv : fk === 'cast' ? !e.noCast : lfOf(e).on)); renderSculptBox();
    saveItem(e); S.busy = true; status('Updating layers', true);
    requestAnimationFrame(() => { try { resolveLayers(); } catch (err) { console.error(err); } S.busy = false; status('Layers updated'); scheduleSave(); if ($('#forcePop')) { const keep = $('#forcePop'); renderLayers(); document.body.appendChild(keep); } }); });
  setTimeout(() => document.addEventListener('pointerdown', forceOut, true), 0);
}
