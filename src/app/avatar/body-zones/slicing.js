/* ---------- slicing ---------- */
function zStartEdit(row) {
  if (!S.B || S.busy || S.fitting || S.sculpting || S.mLive || S.accMode) return;
  if (zEdit) zCancel(true);
  const r = zRow(row);
  zEdit = { row, off0: S.zones.off[r.cut] || 0, sliced0: !!S.zones.sliced[row] };
  S.zEditing = true; restPose();
  zComputeCuts(); zBuildRings(); renderZones();
  status('Slicing ' + r.label.toLowerCase() + ': drag the arrows or use Offset');
}
function zEndEdit() { zEdit = null; S.zEditing = false; zDrag = null; controls.enabled = true; zBuildRings(); setPose(S.pose); }
function zConfirm() {
  if (!zEdit) return;
  S.zones.sliced[zEdit.row] = true; zEndEdit(); saveZones(); markDirty(); zRefresh(); status('Slice saved');
}
function zCancel(quiet) {
  if (!zEdit) return;
  const r = zRow(zEdit.row); S.zones.off[r.cut] = zEdit.off0; if (!zEdit.sliced0) delete S.zones.sliced[zEdit.row];
  zEndEdit(); zRefresh(); if (!quiet) status('Slice cancelled');
}
function zSetOffset(v, fromDrag) {
  if (!zEdit) return;
  const r = zRow(zEdit.row); v = Math.max(-0.15, Math.min(0.15, Math.round(v * 200) / 200)); S.zones.off[r.cut] = v;
  zClassify(); zApplyIndex(); applyView(); zBuildRings();
  const out = $('#zOffOut'), sl = $('#zOff');
  if (out) out.textContent = (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(1) + ' cm';
  if (sl && fromDrag) sl.value = String(v * 100);
}
function zRestore(row) {
  const r = zRow(row); if (zEdit && zEdit.row === row) zEndEdit();
  delete S.zones.sliced[row]; r.zones.forEach(z => delete S.zones.hidden[z]);
  if (!ZROWS.some(x => x.cut === r.cut && S.zones.sliced[x.k])) delete S.zones.off[r.cut];
  saveZones(); markDirty(); zRefresh();
}
function zRestoreAll() { if (zEdit) zEndEdit(); S.zones = zEmpty(); saveZones(); markDirty(); zRefresh(); }
function zShowAll() { S.zones.hidden = {}; saveZones(); markDirty(); zRefresh(); }
function zToggle(row, side) {
  const r = zRow(row); if (!S.zones.sliced[row]) return;
  const zs = side ? [r.zones[side === 'L' ? 0 : 1]] : r.zones;
  const hide = !zs.every(z => S.zones.hidden[z]);
  zs.forEach(z => { if (hide) S.zones.hidden[z] = true; else delete S.zones.hidden[z]; });
  saveZones(); markDirty(); zApplyIndex(); applyView(); renderZones();
}

