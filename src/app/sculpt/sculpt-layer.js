/* ---------- the sculpt layer: Intensity ---------- */
/* before any edit: what you see becomes the new 100% */
function sculptBake() {
  const e = K && K.e; if (!e || K.liquidMode || K.detail || !e.sculptDelta || (e.sculptAmt ?? 100) >= 100) return;
  const a = e.sculptAmt / 100; e.sculptDelta.forEach(x => { for (let i = 0; i < x.length; i++) x[i] *= a; });
  e.sculptAmt = 100; const el = $('#br-scAmt'), o = $('#bo-scAmt'); if (el) el.value = 100; if (o) o.textContent = '100%';
}
function sculptSetAmt(v, done) {
  if (!K || K.liquidMode || K.detail || isAcc(K.e)) return;
  const e = K.e, sd = e.sculptDelta, old = e.sculptAmt ?? 100; v = Math.max(0, Math.min(100, v));
  if (sd && v !== old) {
    const f = (v - old) / 100;
    editTargetsOf(e).forEach((t, k) => { const pa = t.geometry.attributes.position, p = pa.array, fp = e.fitPos[k], d = sd[k]; if (!d || d.length !== p.length) return;
      for (let i = 0; i < p.length; i++) { const x = d[i] * f; if (x) { p[i] += x; fp[i] += x; } }
      pa.needsUpdate = true; if (!e.proxy) t.geometry.computeVertexNormals(); });
    e.sculptAmt = v; liqRefresh(e); K.partsDirty = true;
  }
  if (done && K.partsDirty) liqRebuildParts();
}
/* ---------- Sculpt on: Cage or Garment (small fixes on the garment itself, kept on top of whatever the cage does) ---------- */
function detailEnsure(e) {
  const ts = targetsOf(e);
  if (!e.detail || e.detail.length !== ts.length || !e.detail.every((d, k) => d && d.length === ts[k].geometry.attributes.position.array.length)) e.detail = ts.map(t => new Float32Array(t.geometry.attributes.position.array.length));
  return e.detail;
}
function sculptOn(detail) {
  if (!K || K.liquidMode || K.blendMode || !K.e.proxy || isAcc(K.e) || !!K.detail === detail || S.busy) return;
  lqFlush(); if (K.stroke) return;
  if (brush.tool === 'pin') { showBlendPaint(false); brush.tool = 'inflate'; }
  K.detail = detail; K.undo = []; K.redo = [];
  liqRebuildParts(); cageSync(); renderSculptBox();
  status(detail ? `Sculpting ${K.e.def.name} on the garment itself, on top of its cage` : `Sculpting the cage of ${K.e.def.name}`);
}
function detailReset() {
  const e = K.e; if (!e.detail) { toast('No garment sculpting to reset.'); return; }
  e.detail = null; deformFromProxy(e); K.undo = []; K.redo = []; liqRebuildParts(); renderSculptBox(); status(`Reset garment sculpting on ${e.def.name}`);
}
