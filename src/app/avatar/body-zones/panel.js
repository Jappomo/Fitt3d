/* ---------- panel ---------- */
function setZonesOpen(on) {
  zOpen = on; UIMEM.set('zones', !!on);
  $('#zoneToggle').setAttribute('aria-expanded', String(on)); $('#zonePanel').hidden = !on || !!S.mLive;
  if (!on && zEdit) zCancel(true);
  renderZones();
}
$('#zoneToggle').addEventListener('click', () => { if (S.B) setZonesOpen(!zOpen); });
function renderZones() {
  const chip = $('#zoneChip'), n = zHiddenCount();
  if (chip) { chip.hidden = !n; chip.textContent = n + ' hidden'; }
  const box = $('#zonePanel'); if (!box) return;
  $('#zoneToggle').hidden = !!S.mLive; box.hidden = !zOpen || !!S.mLive;
  if (box.hidden) return;
  const Z = S.zones, any = Object.keys(Z.sliced).length;
  const row = r => {
    const sl = !!Z.sliced[r.k], ed = zEdit && zEdit.row === r.k, allHid = sl && r.zones.every(z => Z.hidden[z]);
    const lr = r.lr ? `<span class="z-lr">${['L', 'R'].map((s, i) => { const h = sl && Z.hidden[r.zones[i]];
      return `<button type="button" class="${sl ? (h ? 'hid' : 'on') : ''}" data-zlr="${r.k}" data-side="${s}" aria-pressed="${sl && !h}" aria-label="${h ? 'Show' : 'Hide'} ${r.label.toLowerCase().replace(/s$/, '')} ${s === 'L' ? 'left' : 'right'}"${sl ? '' : ' disabled'}>${s}</button>`; }).join('')}</span>` : '<span class="z-lr"></span>';
    const off = Z.off[r.cut] || 0;
    return `<div class="zr${sl ? '' : ' na'}${ed ? ' ed' : ''}">
      <button class="z-ib z-eye${allHid ? ' hid' : ''}" type="button" data-zeye="${r.k}" aria-label="${allHid ? 'Show' : 'Hide'} ${r.label.toLowerCase()}" title="${sl ? (allHid ? 'Show' : 'Hide') : 'Slice the zone first'}"${sl ? '' : ' disabled'}>${allHid ? Z_EYE_OFF : Z_EYE}</button>
      <span class="z-nm">${r.label}</span>
      <button class="z-ib z-sl${ed ? ' ed' : sl ? ' on' : ''}" type="button" data-zslice="${r.k}" aria-pressed="${!!ed}" aria-label="Slice ${r.label.toLowerCase()}" title="${sl ? 'Edit the slice' : 'Slice'}">${SCISSORS}</button>
      ${lr}
      <button class="z-ib z-rs" type="button" data-zrestore="${r.k}" aria-label="Restore ${r.label.toLowerCase()}" title="Restore"${sl || ed ? '' : ' disabled'}>${RESET_ICON}</button>
    </div>${ed ? `<div class="z-edit">
      <div class="z-off"><label for="zOff">Offset</label><input type="range" id="zOff" min="-15" max="15" step="0.5" value="${off * 100}"><output id="zOffOut">${(off > 0 ? '+' : off < 0 ? '−' : '') + Math.abs(off * 100).toFixed(1)} cm</output></div>
      <div class="z-btns"><button class="btn primary small" type="button" data-zact="confirm">Confirm slice</button><button class="btn small" type="button" data-zact="cancel">Cancel</button></div>
    </div>` : ''}`;
  };
  box.innerHTML = `<div class="z-top"><button class="btn small" type="button" data-zact="showall"${Object.keys(Z.hidden).length ? '' : ' disabled'}>${Z_EYE}Show all</button><button class="btn small z-rall" type="button" data-zact="restoreall"${any || zEdit ? '' : ' disabled'}>${RESET_ICON}Restore all</button></div>
    <div class="z-list">${ZROWS.map(row).join('')}</div>`;
}
$('#zonePanel').addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.zslice) { if (zEdit && zEdit.row === b.dataset.zslice) zCancel(); else zStartEdit(b.dataset.zslice); return; }
  if (b.dataset.zeye) return zToggle(b.dataset.zeye);
  if (b.dataset.zlr) return zToggle(b.dataset.zlr, b.dataset.side);
  if (b.dataset.zrestore) return zRestore(b.dataset.zrestore);
  const a = b.dataset.zact;
  if (a === 'confirm') zConfirm(); else if (a === 'cancel') zCancel(); else if (a === 'showall') zShowAll(); else if (a === 'restoreall') zRestoreAll();
});
$('#zonePanel').addEventListener('input', ev => { if (ev.target.id === 'zOff') zSetOffset(+ev.target.value / 100); });

/* dragging the arrows moves the cut along its normal */
let zDrag = null;
stage.addEventListener('pointerdown', ev => {
  if (!zEdit || ev.target !== canvas || ev.button !== 0 || !zArrows.parent) return;
  setRay(ev);
  if (!ray.intersectObjects(zArrows.children, false)[0]) return;
  ev.preventDefault(); ev.stopPropagation(); controls.enabled = false;
  try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
  const cut = zCutsOf(zEdit.row)[0], d = cut.base.n.clone(), O = zArrows.position.clone();
  zDrag = { d, O, t0: axisParam(O, d), off0: S.zones.off[zRow(zEdit.row).cut] || 0 };
}, true);
stage.addEventListener('pointermove', ev => {
  if (!zDrag || !zEdit) return;
  setRay(ev); zSetOffset(zDrag.off0 + axisParam(zDrag.O, zDrag.d) - zDrag.t0, true);
}, true);
window.addEventListener('pointerup', () => { if (zDrag) { zDrag = null; controls.enabled = true; } });
window.addEventListener('keydown', ev => { if (zEdit && ev.key === 'Escape' && !/INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) zCancel(); });

/* load and reset with the avatar */
async function loadZones() {
  if (zEdit) zEndEdit();
  const v = S.avatarKey && await DB.getMeta('zones:' + S.avatarKey);
  S.zones = v && v.sliced ? { sliced: v.sliced || {}, hidden: v.hidden || {}, off: v.off || {} } : zEmpty();
  zRefresh();
  if (UIMEM.get('zones', false) && !zOpen) setZonesOpen(true);
}
/* export: the whole avatar unless "Remove hidden zones" is on */
function zForExport(o) { zApplyIndex(!(o && o.cutZones && o.content !== 'garments')); }
window.__zReady = true;

