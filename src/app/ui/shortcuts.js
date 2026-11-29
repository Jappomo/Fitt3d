/* ---------- keyboard shortcuts ---------- */
const keyCtx = () => K ? 'sculpt' : (F || GL || (AM && AM.kind === 'pos')) ? 'gizmo' : '';
document.addEventListener('keydown', ev => {
  if (ev.defaultPrevented || ev.repeat) return;
  const t = ev.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if ($('#modalRoot').children.length || $('#bindPick') || $('#tour')) return;
  const c = comboOf(ev); if (!c) return;
  const ctx = keyCtx(), hits = ACTIONS.filter(a => SETTINGS.keys[a[0]] === c && (!a[5] || a[5] === ctx));
  const a = hits.find(x => x[5]) || hits[0]; if (!a) return;
  ev.preventDefault(); closeMenuBar(); a[3]();
});
let kbOpen = new Set(UIMEM.get('kbGroups', ['File']));
function showShortcuts() {
  const root = $('#modalRoot'); let draft = { ...SETTINGS.keys }, rec = null;
  const row = ([id, , label, , , ctx]) => `<div class="key-row"><span class="kl">${label}${ctx === 'sculpt' ? '<span class="grp">while sculpting</span>' : ctx === 'gizmo' ? '<span class="grp">while placing</span>' : ''}</span>
      <button type="button" class="key-cap${draft[id] ? '' : ' empty'}${rec === id ? ' rec' : ''}" data-key="${id}" title="Click, then press the keys. Backspace clears.">${rec === id ? 'Press keys…' : draft[id] ? esc(comboLabel(draft[id])) : 'Not set'}</button>
      ${draft[id] ? `<button type="button" class="x-btn" data-clear="${id}" aria-label="Clear ${label}" title="Clear"><svg viewBox="0 0 14 14" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7"/></svg></button>` : '<span class="kx"></span>'}</div>`;
  const draw = () => {
    $('#kbList').innerHTML = KEY_GROUPS.map(g => { const list = ACTIONS.filter(a => a[1] === g), set = list.filter(a => draft[a[0]]).length, open = kbOpen.has(g);
      return `<div class="kb-grp${open ? ' open' : ''}"><button type="button" class="kb-head" data-grp="${g}" aria-expanded="${open}"><span>${g}</span><small>${set} of ${list.length} set</small><svg class="chev" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 8 4 4 4-4"/></svg></button>
        ${open ? `<div class="kb-rows">${list.map(row).join('')}</div>` : ''}</div>`; }).join('');
  };
  root.innerHTML = `<div class="overlay" id="kbOverlay"><div class="window" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" style="height:min(720px,calc(100% - 32px));max-height:none">
    <div class="win-head"><h3>Keyboard shortcuts</h3><button class="icon-btn ghost" type="button" id="kbClose" aria-label="Close">${MIc('<path d="M5 5l10 10M15 5 5 15"/>')}</button></div>
    <div class="win-body kb-body"><p class="note" style="margin-bottom:12px">Click a field and press the keys; Backspace clears it. Sculpt and placement keys only work in that mode, so they can reuse keys. Hold <span class="kbd">Space</span> while sculpting to resize the brush with the mouse; <span class="kbd">Esc</span> always cancels.</p><div class="keys-list" id="kbList"></div></div>
    <div class="key-foot"><button class="btn small" type="button" id="kbImport">Import JSON</button><button class="btn small" type="button" id="kbExport">Export JSON</button>
      <button class="link-btn" type="button" id="kbReset">Restore defaults</button><span class="sp"></span>
      <button class="btn" type="button" id="kbCancel">Cancel</button><button class="btn primary" type="button" id="kbSave">Save settings</button></div></div></div>`;
  draw();
  const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', key, true); };
  const key = ev => {
    if (rec) {
      ev.preventDefault(); ev.stopPropagation();
      if (ev.key === 'Escape') { rec = null; draw(); return; }
      if (ev.key === 'Backspace' || ev.key === 'Delete') { delete draft[rec]; rec = null; draw(); return; }
      const c = comboOf(ev); if (!c) return;
      const ctx = actionById(rec)[5] || '';
      const clash = Object.keys(draft).find(k => draft[k] === c && k !== rec && (actionById(k) || [])[5] === (ctx || undefined));
      if (clash) { delete draft[clash]; toast(`${comboLabel(c)} moved from "${actionById(clash)[2]}".`); }
      draft[rec] = c; rec = null; draw(); return;
    }
    if (ev.key === 'Escape') { ev.stopPropagation(); close(); }
  };
  document.addEventListener('keydown', key, true);
  $('#kbList').addEventListener('click', ev => {
    const g = ev.target.closest('[data-grp]'); if (g) { const n = g.dataset.grp, was = kbOpen.has(n); kbOpen.clear(); if (!was) kbOpen.add(n); UIMEM.set('kbGroups', [...kbOpen]); draw(); const h = $(`[data-grp="${n}"]`); if (h) h.scrollIntoView({ block: 'nearest' }); return; }
    const k = ev.target.closest('[data-key]'); if (k) { rec = rec === k.dataset.key ? null : k.dataset.key; draw(); return; }
    const c = ev.target.closest('[data-clear]'); if (c) { delete draft[c.dataset.clear]; draw(); }
  });
  $('#kbClose').onclick = close; $('#kbCancel').onclick = close;
  $('#kbOverlay').addEventListener('pointerdown', ev => { if (ev.target.id === 'kbOverlay') close(); });
  $('#kbReset').onclick = () => { draft = { ...DEFAULT_KEYS }; rec = null; draw(); toast('Default shortcuts restored. Save settings to keep them.'); };
  $('#kbSave').onclick = () => { SETTINGS.keys = draft; SETTINGS.keysV = 2; saveSettings(); close(); toast('Keyboard shortcuts saved.'); };
  $('#kbExport').onclick = () => {
    const data = new TextEncoder().encode(JSON.stringify({ app: 'FITT3D', type: 'shortcuts', version: 2, keys: draft }, null, 2));
    saveBytes('fitt3d-shortcuts.json', data, 'application/json');
  };
  $('#kbImport').onclick = () => pickFile('.json,application/json', async f => {
    try { const j = JSON.parse(await f.text()), keys = j && (j.keys || j);
      const ok = {}; for (const [id, c] of Object.entries(keys || {})) if (actionById(id) && typeof c === 'string') ok[id] = c;
      draft = ok; draw(); toast(`Imported ${Object.keys(ok).length} shortcut${Object.keys(ok).length === 1 ? '' : 's'}. Save settings to keep them.`);
    } catch (e) { toast('That is not a FITT3D shortcuts file.'); }
  });
}
function pickFile(accept, cb) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => { if (i.files[0]) cb(i.files[0]); }; i.click(); }
async function saveBytes(name, data, type) {
  const dl = await downloadsP;
  if (dl) { try { await dl.save({ filename: name, data }); return true; } catch (e) { if (e && e.code === 'declined') return false; throw e; } }
  browserSave(name, data, type); return true;
}

