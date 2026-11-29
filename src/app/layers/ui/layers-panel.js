/* ---------- layers UI ---------- */
function layerLabel(e) { return e.def.custom ? 'custom' : e.def.slot === 'feet' ? 'shoes' : e.def.slot; }
function renderLayers() {
  queueMicrotask(() => fitCheckSync());
  syncLayerOrder();
  const ids = [...S.layerOrder].reverse(), n = ids.length;
  $('#layerCount').textContent = n ? n : '';
  if (!n) { $('#layerList').innerHTML = `<li class="empty">Nothing worn yet.</li>`; return; }
  $('#layerList').innerHTML = ids.map((id, k) => {
    const e = S.equipped.get(id), nm = e.def.name.replace(/</g, ''), q = e.def.name.replace(/"/g, '');
    const th = e.def.thumb ? `style="background-image:url('${e.def.thumb}')"` : e.color ? `style="background:${e.color}"` : '';
    return `<li class="ly-row${S.selected === id ? ' sel' : ''}${e.hidden ? ' off' : ''}" draggable="true" data-ly="${id}">
      <svg class="grip" viewBox="0 0 10 16" aria-hidden="true"><circle cx="3" cy="3" r="1.3"/><circle cx="7" cy="3" r="1.3"/><circle cx="3" cy="8" r="1.3"/><circle cx="7" cy="8" r="1.3"/><circle cx="3" cy="13" r="1.3"/><circle cx="7" cy="13" r="1.3"/></svg>
      <button class="x-btn ly-force${e.noRecv || e.noCast ? ' part' : ''}${e.lforce && e.lforce.on ? ' above' : ''}" type="button" data-force="${id}" aria-haspopup="true" title="Layer influence: ${e.noRecv ? 'no receive' : 'receive'} · ${e.noCast ? 'no cast' : 'cast'}" aria-label="Layer influence for ${q}"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 6c2.3-1.6 4.7 1.6 7 0s4.7-1.6 7 0"/><path d="M3 10c2.3-1.6 4.7 1.6 7 0s4.7-1.6 7 0"/><path d="M3 14c2.3-1.6 4.7 1.6 7 0s4.7-1.6 7 0"/></svg></button>
      <i class="sw" ${th}></i><button class="ly-name" type="button" data-sel="${id}" title="${q}" aria-label="${q}, layer ${n - k}"><b>Layer ${n - k}</b>${isAcc(e) ? '<small>accessory</small>' : ''}</button>
      <button class="x-btn ly-eye" type="button" data-eye="${id}" aria-pressed="${!e.hidden}" aria-label="${e.hidden ? 'Show' : 'Hide'} ${q}" title="${e.hidden ? 'Show' : 'Hide'} (stays worn and layered)">${e.hidden ? '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l14 14M8.3 4.7A8.6 8.6 0 0 1 10 4.5c5 0 8 5.5 8 5.5a14 14 0 0 1-2.4 3M5.2 6.2A13.5 13.5 0 0 0 2 10s3 5.5 8 5.5a8 8 0 0 0 3.2-.7M8.4 8.4a2.4 2.4 0 0 0 3.2 3.2"/></svg>' : '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z"/><circle cx="10" cy="10" r="2.4"/></svg>'}</button>
      <button class="x-btn" type="button" data-off="${id}" aria-label="Take off ${q}" title="Take off"><svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.6"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg></button></li>`;
  }).join('');
  updateLayerTools();
}
function updateLayerTools() {
  const up = $('#lyUp'), dn = $('#lyDown'); if (!up) return;
  const i = S.selected ? S.layerOrder.indexOf(S.selected) : -1, n = S.layerOrder.length;
  up.disabled = i < 0 || i >= n - 1; dn.disabled = i <= 0;
  $('#lyTools').title = i < 0 ? 'Select a layer to move it' : '';
}
function restack(id, newIdx) {
  if (S.busy) return;
  const cur = S.layerOrder.indexOf(id); if (cur < 0) return;
  newIdx = Math.max(0, Math.min(S.layerOrder.length - 1, newIdx)); if (newIdx === cur) return;
  S.layerOrder.splice(cur, 1); S.layerOrder.splice(newIdx, 0, id);
  renderLayers(); S.busy = true; status('Restacking layers', true);
  requestAnimationFrame(() => {
    const t0 = performance.now();
    try { resolveLayers(); } catch (e) { console.error(e); }
    S.busy = false;
    const e = S.equipped.get(id), below = S.layerOrder[newIdx - 1], above = S.layerOrder[newIdx + 1];
    status(`${e.def.name} now ${below ? 'over ' + S.equipped.get(below).def.name : 'under ' + S.equipped.get(above).def.name} · ${Math.round(performance.now() - t0)} ms`);
  });
}
$('#layerList').addEventListener('click', ev => {
  const fb = ev.target.closest('[data-force]'); if (fb) { ev.stopPropagation(); openForce(fb); return; }
  const rc = ev.target.closest('[data-recv],[data-cast]');
  if (rc) { const id = rc.dataset.recv || rc.dataset.cast, e = S.equipped.get(id); if (!e || S.busy) return;
    if (rc.dataset.recv) e.noRecv = !e.noRecv; else e.noCast = !e.noCast;
    saveItem(e); renderLayers(); S.busy = true; status('Updating layers', true);
    requestAnimationFrame(() => { try { resolveLayers(); } catch (err) { console.error(err); } S.busy = false; status('Layers updated'); scheduleSave(); }); return; }
  const eye = ev.target.closest('[data-eye]');
  if (eye) { const e = S.equipped.get(eye.dataset.eye); if (e) { e.hidden = !e.hidden; renderLayers(); applyView(); scheduleSave(); } return; }
  const off = ev.target.closest('[data-off]');
  if (off) { if (!S.busy && !S.fitting) { if (K && K.e.def.id === off.dataset.off) endSculpt(); unequip(off.dataset.off); } return; }
  const mv = ev.target.closest('[data-mv]');
  if (mv) { const id = mv.dataset.id, i = S.layerOrder.indexOf(id); restack(id, i + (mv.dataset.mv === 'up' ? 1 : -1)); return; }
  const s = ev.target.closest('[data-sel]'); if (s) selectGarment(s.dataset.sel);
});
$('#lyUp').addEventListener('click', () => { const i = S.layerOrder.indexOf(S.selected); if (i >= 0) restack(S.selected, i + 1); });
$('#lyDown').addEventListener('click', () => { const i = S.layerOrder.indexOf(S.selected); if (i >= 0) restack(S.selected, i - 1); });
let dragLy = null;
$('#layerList').addEventListener('dragstart', ev => { const li = ev.target.closest('[data-ly]'); if (!li) return; dragLy = li.dataset.ly; ev.dataTransfer.setData('text/plain', 'layer:' + dragLy); ev.dataTransfer.effectAllowed = 'move'; li.classList.add('dragging'); });
$('#layerList').addEventListener('dragend', () => { dragLy = null; document.querySelectorAll('.ly-row').forEach(r => r.classList.remove('dragging', 'drop-above', 'drop-below')); });
$('#layerList').addEventListener('dragover', ev => {
  if (!dragLy) return; ev.preventDefault();
  const li = ev.target.closest('[data-ly]'); document.querySelectorAll('.ly-row').forEach(r => r.classList.remove('drop-above', 'drop-below'));
  if (!li || li.dataset.ly === dragLy) return;
  const r = li.getBoundingClientRect(); li.classList.add(ev.clientY < r.top + r.height / 2 ? 'drop-above' : 'drop-below');
});
$('#layerList').addEventListener('drop', ev => {
  if (!dragLy) return; ev.preventDefault();
  const li = ev.target.closest('[data-ly]'); if (!li || li.dataset.ly === dragLy) return;
  const r = li.getBoundingClientRect(), aboveHalf = ev.clientY < r.top + r.height / 2;
  const order = S.layerOrder.filter(x => x !== dragLy); let idx = order.indexOf(li.dataset.ly);
  if (aboveHalf) idx += 1; // list is shown outermost first
  const id = dragLy; dragLy = null; if (S.busy) return;
  S.layerOrder = [...order.slice(0, idx), id, ...order.slice(idx)];
  renderLayers(); S.busy = true; status('Restacking layers', true);
  requestAnimationFrame(() => { try { resolveLayers(); } catch (e) { console.error(e); } S.busy = false; status(`Restacked ${S.equipped.get(id).def.name}`); });
});

