/* ---------- Layer forces panel (Garment options) ---------- */
let lfOpen = UIMEM.get('forces', false);
function layerForcesHTML(e) {
  const f = lfOf(e), order = S.layerOrder, me = order.indexOf(e.def.id), above = order.slice(me + 1);
  const shown = f.levels > 0 ? above.slice(0, f.levels) : above, n = order.length;
  const sum = f.on ? `${f.balance}% · ${f.levels > 0 ? f.levels + ' level' + (f.levels > 1 ? 's' : '') : 'all'}` : 'off';
  const head = `<button class="btn block lf-toggle" type="button" id="lfToggle" aria-expanded="${lfOpen}"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 6c2.3-1.6 4.7 1.6 7 0s4.7-1.6 7 0M3 10c2.3-1.6 4.7 1.6 7 0s4.7-1.6 7 0M3 14c2.3-1.6 4.7 1.6 7 0s4.7-1.6 7 0"/></svg>Layer forces<span class="tg-val">${sum}</span><svg class="chev" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 8 4 4 4-4"/></svg></button>`;
  if (!lfOpen) return head;
  return head + `<div class="lf-panel">
    <div class="row-l"><span>Receive from Garments</span><button type="button" class="switch" role="switch" id="lfOn" aria-checked="${f.on}" aria-label="Receive from Garments"></button></div>
    <div class="sl${f.on ? '' : ' off'}"><label for="lfBal"><span class="lbl">Balance</span><output id="lfBalOut">${f.balance}%</output></label><input type="range" id="lfBal" min="0" max="100" step="1" value="${f.balance}"${f.on ? '' : ' disabled'}>
      <div class="lf-ends"><span>Self</span><span>Layers above</span></div></div>
    <div class="row-l${f.on ? '' : ' off'}"><span>Levels above</span><div class="mb-seg" role="group" aria-label="Levels above">${[[1, '1'], [2, '2'], [3, '3'], [0, 'All']].map(([v, l]) => `<button type="button" data-lflv="${v}" aria-pressed="${f.levels === v}"${f.on ? '' : ' disabled'}>${l}</button>`).join('')}</div></div>
    ${shown.length ? shown.map(id => { const o = S.equipped.get(id), v = f.inf[id] ?? 100, ln = order.indexOf(id) + 1;
      return `<div class="sl${f.on ? '' : ' off'}"><label for="lfi-${id}"><span class="lbl">Layer ${ln}<small class="lf-nm">${esc(o.def.name)}</small></span><output id="lfo-${id}">${v}%</output></label><input type="range" id="lfi-${id}" data-lfi="${id}" min="0" max="100" step="1" value="${v}"${f.on ? '' : ' disabled'}></div>`; }).join('')
      : '<p class="note">No layers above this one yet.</p>'}
  </div>`;
}
$('#sculptBox').addEventListener('click', ev => {
  const e = S.equipped.get(S.selected); if (!e) return;
  if (ev.target.closest('#lfToggle')) { lfOpen = !lfOpen; UIMEM.set('forces', lfOpen); renderSculptBox(); return; }
  if (ev.target.closest('#lfOn')) { lfOf(e).on = !lfOf(e).on; saveItem(e); renderSculptBox(); renderLayers(); relayer(); return; }
  const lv = ev.target.closest('[data-lflv]'); if (lv) { lfOf(e).levels = +lv.dataset.lflv; saveItem(e); renderSculptBox(); relayer(); }
});
$('#sculptBox').addEventListener('input', ev => {
  const e = S.equipped.get(S.selected); if (!e) return; const t = ev.target;
  if (t.id === 'lfBal') $('#lfBalOut').textContent = `${t.value}%`;
  else if (t.dataset.lfi) $(`#lfo-${t.dataset.lfi}`).textContent = `${t.value}%`;
});
$('#sculptBox').addEventListener('change', ev => {
  const e = S.equipped.get(S.selected); if (!e) return; const t = ev.target;
  if (t.id === 'lfBal') { lfOf(e).balance = +t.value; saveItem(e); relayer(); renderSculptBox(); }
  else if (t.dataset.lfi) { lfOf(e).inf[t.dataset.lfi] = +t.value; saveItem(e); relayer(); }
});
