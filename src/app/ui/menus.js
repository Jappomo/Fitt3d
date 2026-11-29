/* ---------- menus ---------- */
let mbOpen = null;
function menuHTML(which) {
  const item = (act, icon, label, extra = '') => `<button type="button" class="mb-item" role="menuitem" data-act="${act}" ${extra}>${icon}${label}${act.includes('.') ? kbFor(act) : ''}</button>`;
  const soon = (icon, label, tag) => `<button type="button" class="mb-item" role="menuitem" disabled aria-disabled="true">${icon}${label}<span class="mb-tag">${tag}</span></button>`;
  const sub = (icon, label, inner) => `<div class="mb-sub"><button type="button" class="mb-item has-sub" role="menuitem" aria-haspopup="menu">${icon}${label}<svg class="sub-chev" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m8 5 5 5-5 5"/></svg></button><div class="mb-menu mb-subm" role="menu">${inner}</div></div>`;
  if (which === 'file') return item('file.save', MICONS.save, 'Save local') + item('file.saveAs', MICONS.saveAs, 'Save local as…') + '<hr>' +
    item('file.open', MICONS.open, 'Open local…') + '<hr>' +
    sub(MICONS.importI, 'Import', item('file.importGarment', MICONS.tee, 'Garment…') + item('file.importAvatar', MICONS.person, 'Avatar…')) +
    sub(MICONS.export, 'Export', item('file.export', MICONS.person, 'Dressed avatar…') + item('file.exportAvatar', MICONS.person, 'Avatar only…') + item('file.exportGarments', MICONS.tee, 'Garments…')) +
    sub(MICONS.send, 'Send to', SEND_TARGETS.map(t => item('send.' + t.id, '', t.name)).join('') + '<hr>' + item('send.settings', '', 'Send settings…')) + '<hr>' +
    (DISCORD_URL ? item('discord', MICONS.discord, 'Join Discord') : soon(MICONS.discord, 'Join Discord', 'Soon'));
  if (which === 'edit') {
    const u = undoLabel(), r = redoLabel();
    return item('edit.undo', MICONS.undo, u ? `Undo <small style="color:var(--faint);margin-left:4px">${esc(u)}</small>` : 'Undo', u ? '' : 'disabled') +
      item('edit.redo', MICONS.redo, r ? `Redo <small style="color:var(--faint);margin-left:4px">${esc(r)}</small>` : 'Redo', r ? '' : 'disabled') + '<hr>' +
      item('edit.selectLast', MICONS.sel, 'Select last', S.prevSelected && S.equipped.has(S.prevSelected) ? '' : 'disabled') +
      item('edit.deselect', MICONS.desel, 'Deselect', S.selected ? '' : 'disabled');
  }
  if (which === 'settings') {
    const A = SETTINGS.autosave, R = SETTINGS.render;
    const seg = (key, opts, cur, dis) => `<div class="mb-seg" role="group">${opts.map(([v, l]) => `<button type="button" data-set="${key}" data-v="${v}" aria-pressed="${cur === v}"${dis ? ' disabled' : ''}>${l}</button>`).join('')}</div>`;
    return `<div class="mb-head">Autosave</div>
      <div class="mb-row"><span>Autosave in this browser</span><button type="button" class="switch" role="switch" data-set="autosave.on" aria-checked="${A.on}" aria-label="Autosave"></button></div>
      <div class="mb-row"><span>Interval</span>${seg('autosave.every', [[0, 'On change'], [60, '1 min'], [300, '5 min'], [600, '10 min']], A.every, !A.on)}</div>
      <hr><div class="mb-head">Viewport render</div>
      <div class="mb-row"><span>Antialiasing</span><button type="button" class="switch" role="switch" data-set="render.aa" aria-checked="${R.aa}" aria-label="Antialiasing"></button></div>
      ${R.aa !== renderer.getContextAttributes().antialias ? '<div class="mb-note">Applies after reload <button type="button" class="link-btn" data-act="reload">Reload now</button></div>' : ''}
      <div class="mb-row"><span>Frame cap</span>${seg('render.cap', [[0, 'Off'], [30, '30'], [60, '60']], R.cap)}</div>
      <hr><div class="mb-head">Experimental</div>
      <div class="mb-row"><span>Build rig for unrigged avatars</span><button type="button" class="switch" role="switch" data-set="exp.autoRig" aria-checked="${SETTINGS.exp.autoRig}" aria-label="Build rig for unrigged avatars"></button></div>
      <div class="mb-row"><span>Liquid cage for garments</span><button type="button" class="switch" role="switch" data-set="exp.liquidCage" aria-checked="${SETTINGS.exp.liquidCage}" aria-label="Liquid cage for garments"></button></div>
      <div class="mb-row"><span>Retarget garments to each avatar</span><button type="button" class="switch" role="switch" data-set="exp.retarget" aria-checked="${SETTINGS.exp.retarget}" aria-label="Retarget garments to each avatar" title="A garment remembers the avatar it was first fitted on. On another avatar it is reshaped to that avatar's proportions (arm and leg length and direction, body width and depth) before fitting."></button></div>
      <div class="mb-row"><span>Cloth dynamics for garments</span><button type="button" class="switch" role="switch" data-set="exp.clothSim" aria-checked="${SETTINGS.exp.clothSim}" aria-label="Cloth dynamics for garments"></button></div>
      <div class="mb-row"><span>Auto place garments</span><button type="button" class="switch" role="switch" data-set="exp.autoPlace" aria-checked="${SETTINGS.exp.autoPlace}" aria-label="Auto place garments" title="Adds an Auto place button to Adjust fit and runs it when you import a garment: the garment is put on the body from the avatar's joints (shoulders, hips, waist) and the pose is matched to it."></button></div>
      <div class="mb-row"><span>Wrinkle lines</span><button type="button" class="switch" role="switch" data-set="exp.wrinkles" aria-checked="${SETTINGS.exp.wrinkles}" aria-label="Wrinkle lines" title="Adds Wrinkle lines to Garment options: draw lines on the cage and the garment folds or creases along them, in up to three sets with their own Pinch, Width and Integrity."></button></div>
      <div class="mb-row"><span>Use Rust core</span><button type="button" class="switch" role="switch" data-set="exp.rustCore" aria-checked="${SETTINGS.exp.rustCore}" aria-label="Use Rust core" title="Runs the parts of the fitting maths already ported to Rust (WebAssembly) instead of JavaScript. Same results, faster. Ported so far: Fit check (Clipping, Weights), binding a garment to its cage, and moving it with the cage."></button></div>
      <hr>${item('keys', MICONS.keys, 'Keyboard shortcuts…')}
      <hr>${item('wipe', MICONS.trash, 'Delete browser data…', 'data-danger')}`;
  }
  return item('notes', MICONS.notes, 'Patch notes') + item('tour', MICONS.tour, 'Restart tutorial') +
    soon(MICONS.mail, 'Feedback…', 'Coming soon') + soon(MICONS.heart, 'Donate', 'Not in beta') + '<hr>' +
    item('info.about', MICONS.info, 'About FITT3D');
}
function openMenu(which) {
  closeMenuBar();
  const btn = $(`.mb-btn[data-menu="${which}"]`); if (!btn) return;
  const m = document.createElement('div'); m.className = 'mb-menu'; m.id = 'mbMenu'; m.setAttribute('role', 'menu'); m.dataset.which = which;
  m.innerHTML = menuHTML(which);
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  btn.setAttribute('aria-expanded', 'true'); mbOpen = which;
  if (which === 'info') { btn.classList.remove('dot'); try { localStorage.setItem('fitt3d.seenNotes', APP_VERSION); } catch (e) { /* ok */ } }
}
function closeMenuBar() { const m = $('#mbMenu'); if (m) m.remove(); document.querySelectorAll('.mb-btn').forEach(b => b.setAttribute('aria-expanded', 'false')); mbOpen = null; }
function refreshMenu() { if (!mbOpen) return; const m = $('#mbMenu'); if (m) m.innerHTML = menuHTML(mbOpen); }
$('#menubar').addEventListener('click', ev => { const b = ev.target.closest('.mb-btn'); if (!b) return; if (mbOpen === b.dataset.menu) closeMenuBar(); else openMenu(b.dataset.menu); });
$('#menubar').addEventListener('pointerover', ev => { const b = ev.target.closest('.mb-btn'); if (b && mbOpen && mbOpen !== b.dataset.menu) openMenu(b.dataset.menu); });
document.addEventListener('pointerdown', ev => { if (mbOpen && !ev.target.closest('#mbMenu') && !ev.target.closest('.mb-btn')) closeMenuBar(); }, true);
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && mbOpen) { closeMenuBar(); } });
document.addEventListener('click', ev => {
  const m = ev.target.closest('#mbMenu'); if (!m) return;
  const set = ev.target.closest('[data-set]');
  if (set) {
    const [grp, key] = set.dataset.set.split('.');
    if (set.classList.contains('switch')) SETTINGS[grp][key] = !SETTINGS[grp][key]; else SETTINGS[grp][key] = +set.dataset.v;
    saveSettings();
    if (grp === 'autosave' && SETTINGS.autosave.on) { S.lastAuto = Date.now(); saveSession(); }
    if (grp === 'exp') { updateRigBtn(); renderSculptBox(); if (key === 'rustCore') { if (SETTINGS.exp.rustCore) rustCoreLoad(); fitCheckSync(true); } if (key === 'autoPlace' && F) renderFitPanel(); if (key === 'wrinkles' && !K) renderSculptBox(); if (key === 'clothSim') { if (!SETTINGS.exp.clothSim) vsStop(true); vsSync(); } if (key === 'retarget' && !F && [...S.equipped.values()].some(e => e.def.custom)) setTimeout(() => refitAll(false), 50); }
    refreshMenu(); return;
  }
  const it = ev.target.closest('[data-act]'); if (!it || it.disabled) return;
  const act = it.dataset.act; closeMenuBar();
  if (act === 'discord') window.open(DISCORD_URL, '_blank', 'noopener');
  else if (act === 'keys') showShortcuts();
  else if (act === 'notes') showPatchNotes();
  else if (act === 'tour') startTour();
  else if (act === 'wipe') wipeBrowserData();
  else if (act === 'reload') { saveSession(); location.reload(); }
  else runAction(act);
});
try { if (localStorage.getItem('fitt3d.seenNotes') !== APP_VERSION) $('.mb-btn[data-menu="info"]').classList.add('dot'); } catch (e) { /* ok */ }

