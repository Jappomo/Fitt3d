/* ---------- joint picker: search + alphabetical / hierarchy list ---------- */
let bindTree = false; try { bindTree = localStorage.getItem('fitt3d.bindTree') === '1'; } catch (e) { /* ok */ }
function boneRows(bones = S.poseBones || S.skeleton.bones) {
  const set = new Set(bones), rows = [];
  if (!bindTree) return bones.map(b => ({ b, d: 0 })).sort((x, y) => shortName(x.b.name).localeCompare(shortName(y.b.name), undefined, { numeric: true, sensitivity: 'base' }));
  const kids = new Map(); const roots = [];
  for (const b of bones) { let p = b.parent; while (p && !set.has(p)) p = p.parent; if (p) { if (!kids.has(p)) kids.set(p, []); kids.get(p).push(b); } else roots.push(b); }
  const walk = (b, d) => { rows.push({ b, d }); (kids.get(b) || []).forEach(c => walk(c, d + 1)); };
  roots.forEach(r => walk(r, 0));
  return rows;
}
function closeBindPick() { const m = $('#bindPick'); if (m) m.remove(); document.removeEventListener('pointerdown', bindPickOut, true); }
function bindPickOut(ev) { if (!ev.target.closest('#bindPick') && !ev.target.closest('.bind-sel')) closeBindPick(); }
function openBindPick(btn) {
  const slot = btn.dataset.slot, sd = btn.dataset.sd ? +btn.dataset.sd : 0, key = sd ? slot + sd : slot;
  openJointPicker(btn, { cur: sd ? (S.boneMap[slot] || {})[sd] : S.boneMap[slot], auto: bindBones.auto[key], onPick: v => applyBind(slot, sd, v) });
}
// searchable joint list with an A to Z / hierarchy toggle (Map binding, Parent to joint)
function openJointPicker(btn, { cur, auto, onPick, bones, onHover, noAuto }) {
  const BL = bones || S.poseBones || S.skeleton.bones, hover = onHover || previewBone;
  closeBindPick();
  const m = document.createElement('div'); m.id = 'bindPick'; m.className = 'bind-pop';
  m.innerHTML = `<div class="bp-top"><label class="bp-search"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m10.5 10.5 3 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
      <input type="search" placeholder="Search joints" aria-label="Search joints" autocomplete="off" spellcheck="false"></label>
    <button type="button" class="bp-tree" aria-pressed="${bindTree}" title="${bindTree ? 'Showing hierarchy. Click for A to Z' : 'Showing A to Z. Click for hierarchy'}" aria-label="Show as hierarchy">
      <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="4" height="3" rx="1"/><rect x="9" y="7" width="5" height="3" rx="1"/><rect x="9" y="12" width="5" height="3" rx="1" transform="translate(0 -1)"/><path d="M4 5v7.5h5M4 8.5h5"/></svg></button></div>
    <div class="bp-list" role="listbox" aria-label="Joints"></div>`;
  document.body.appendChild(m);
  const list = m.querySelector('.bp-list'), inp = m.querySelector('input');
  const draw = () => {
    const q = inp.value.trim().toLowerCase();
    const rows = boneRows(BL).filter(r => !q || r.b.name.toLowerCase().includes(q));
    const hl = n => { const t = shortName(n); if (!q) return esc(t); const i = t.toLowerCase().indexOf(q); return i < 0 ? esc(t) : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length)); };
    list.innerHTML = (q || noAuto ? '' : `<button type="button" role="option" class="bp-opt auto${cur ? '' : ' on'}" data-v="">Auto<span>${auto ? esc(shortName(auto.name)) : 'not found'}</span></button>`) +
      rows.map(r => `<button type="button" role="option" class="bp-opt${r.b.name === cur ? ' on' : ''}${auto && auto === r.b && !cur ? ' is-auto' : ''}" data-v="${esc(r.b.name)}" style="--d:${bindTree && !q ? Math.min(r.d, 14) : 0}" title="${esc(r.b.name)}">${hl(r.b.name)}</button>`).join('') +
      (rows.length ? '' : '<p class="bp-empty">No joint matches.</p>');
    const on = list.querySelector('.on'); if (on && !q) on.scrollIntoView({ block: 'center' });
  };
  draw();
  const r = btn.getBoundingClientRect(), w = Math.max(230, r.width), h = Math.min(340, innerHeight - 24);
  m.style.width = w + 'px'; m.style.maxHeight = h + 'px';
  m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
  const below = innerHeight - r.bottom - 8;
  m.style.top = (below >= Math.min(h, m.offsetHeight) ? r.bottom + 4 : Math.max(8, r.top - Math.min(h, m.offsetHeight) - 4)) + 'px';
  inp.focus();
  inp.addEventListener('input', draw);
  inp.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') { ev.stopPropagation(); closeBindPick(); btn.focus(); }
    else if (ev.key === 'Enter') { const f = list.querySelector('.bp-opt:not(.auto)') || list.querySelector('.bp-opt'); if (f) f.click(); }
    else if (ev.key === 'ArrowDown') { ev.preventDefault(); const f = list.querySelector('.bp-opt'); if (f) f.focus(); }
  });
  list.addEventListener('keydown', ev => {
    const o = ev.target.closest('.bp-opt'); if (!o) return;
    if (ev.key === 'ArrowDown') { ev.preventDefault(); (o.nextElementSibling || o).focus(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); (o.previousElementSibling || inp).focus(); }
    else if (ev.key === 'Escape') { closeBindPick(); btn.focus(); }
  });
  list.addEventListener('pointerover', ev => { const o = ev.target.closest('.bp-opt'); if (o && o.dataset.v) { const b = BL.find(x => x.name === o.dataset.v); hover(b); } });
  list.addEventListener('pointerleave', () => hover(null));
  list.addEventListener('click', ev => { const o = ev.target.closest('.bp-opt'); if (!o) return; closeBindPick(); hover(null); onPick(o.dataset.v); });
  m.querySelector('.bp-tree').addEventListener('click', ev => { bindTree = !bindTree; try { localStorage.setItem('fitt3d.bindTree', bindTree ? '1' : '0'); } catch (e) { /* ok */ }
    const t = ev.currentTarget; t.setAttribute('aria-pressed', String(bindTree)); t.title = bindTree ? 'Showing hierarchy. Click for A to Z' : 'Showing A to Z. Click for hierarchy'; draw(); inp.focus(); });
  setTimeout(() => document.addEventListener('pointerdown', bindPickOut, true), 0);
}
/* hovering a joint in the list shows where it is on the avatar */
const bindPrev = new T.Mesh(new T.SphereGeometry(0.009, 16, 12), new T.MeshBasicMaterial({ color: 0xa596ff, depthTest: false, toneMapped: false }));
bindPrev.renderOrder = 47; bindPrev.visible = false; scene.add(bindPrev);
let bindPrevBone = null;
function previewBone(b) { bindPrevBone = b || null; bindPrev.visible = !!b; if (b) bindPrev.position.copy(b.getWorldPosition(_bp)); }
$('#bindPanel').addEventListener('click', ev => { const b = ev.target.closest('.bind-sel'); if (b) { ev.stopPropagation(); if ($('#bindPick')) closeBindPick(); else openBindPick(b); } });
$('#bindPanel').addEventListener('click', ev => {
  if (ev.target.closest('#bindBonesTog')) { bindShowBones = !bindShowBones; try { localStorage.setItem('fitt3d.bindBones', bindShowBones ? '1' : '0'); } catch (e) { /* ok */ } renderBinding(); updateBindMarkers(); return; }
  if (ev.target.closest('#bindLabelTog')) { bindShowLabels = !bindShowLabels; try { localStorage.setItem('fitt3d.bindLabels', bindShowLabels ? '1' : '0'); } catch (e) { /* ok */ } renderBinding(); updateBindMarkers(); return; }
  if (ev.target.id === 'bindReset') { S.boneMap = {}; saveBoneMap(); refreshBindBones(); setPose(S.pose); buildBindDots(); renderBinding(); updateBindMarkers(); }
});
$('#bindPanel').addEventListener('change', ev => { if (ev.target.id === 'bindPose') setPose(ev.target.value); });
$('#bindPanel').addEventListener('pointerover', ev => { const h = ev.target.closest('[data-hot]'); const key = h ? h.dataset.hot : null; if (key !== (bindHot && bindHot[0])) { bindHot = key ? [key] : null; buildBindDots(); updateBindMarkers(); } });
$('#bindPanel').addEventListener('pointerleave', () => { bindHot = null; buildBindDots(); updateBindMarkers(); });
const saveBoneMap = () => { if (S.avatarKey) DB.putMeta('boneMap:' + S.avatarKey, S.boneMap); };
async function loadBoneMap() {
  S.boneMap = (S.avatarKey && await DB.getMeta('boneMap:' + S.avatarKey)) || {};
  S._pr = null;
  if (bindOpen) { refreshBindBones(); buildBindDots(); renderBinding(); }
}

