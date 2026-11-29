/* ---------- patch notes: assets/patch-notes.json (newest first) ---------- */
const PATCH_NOTES_FALLBACK = [{ version: '0.1.7', date: '2026-10-14', notes: ['Export settings overhaul.', 'Export to FBX support (binary 7.4).', 'Export GLB improvement.', 'UI consistency overhaul.', 'Map binding debug and bone view.', 'Scale ring and scale snap.'] }];
async function showPatchNotes() {
  let list = PATCH_NOTES_FALLBACK;
  try { const r = await fetch(assetURL('patch-notes.json'), { cache: 'no-cache' }); if (r.ok) { const j = await r.json(); if (Array.isArray(j) && j.length) list = j; } } catch (e) { /* fallback */ }
  const root = $('#modalRoot');
  root.innerHTML = `<div class="overlay" id="pnOverlay"><div class="window" role="dialog" aria-modal="true" aria-label="Patch notes">
    <div class="win-head"><h3>Patch notes</h3><button class="icon-btn ghost" type="button" id="pnClose" aria-label="Close">${MIc('<path d="M5 5l10 10M15 5 5 15"/>')}</button></div>
    <div class="win-body" style="padding-top:4px">${list.map(v => `<section class="pn-ver"><h4>Version ${esc(v.version)}${v.version === APP_VERSION ? '<span class="cur">Current</span>' : ''}<small>${esc(v.date || '')}</small></h4>
      ${(v.sections || [{ notes: v.notes || [] }]).map(g => `${g.title ? `<h5>${esc(g.title)}</h5>` : ''}<ul>${(g.notes || []).map(n => `<li>${esc(n)}</li>`).join('')}</ul>`).join('')}</section>`).join('')}</div></div></div>`;
  const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', key, true); };
  const key = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } };
  document.addEventListener('keydown', key, true);
  $('#pnClose').onclick = close; $('#pnOverlay').addEventListener('pointerdown', ev => { if (ev.target.id === 'pnOverlay') close(); });
}

