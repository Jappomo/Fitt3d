/* ---------- Liquid cage (experimental): pinch, drag and let the fabric settle back on the skin ----------
   A local, quasi-static stretch solve on the cage (or on the garment when it has no cage). The points under the
   brush follow the mouse, the fabric inside Reach is dragged along through its edges and nothing may sink below
   the height it had over the skin. On release every point returns to that height where it now is, so the
   fabric stays redistributed; Grip sets how much of the slide is kept, the rest relaxes back to even tension.
   The result is its own layer on the garment, e.liq = { d, s, amt, sm }: d is the pinched shape and s the Skin smoothing
   lift (both per vertex, in bind space, at full strength), amt the Intensity and sm the Skin smoothing, in percent.
   The fitted shape (fitPos) always holds (d + s) * amt / 100 on top of the fit and the sculpting. */
const LQ_TIPS = {
  radius: 'Size of the brush. For Pinch, the fabric under the ring is held by the mouse.',
  lqReach: 'How far past the pinch the fabric is dragged along. Everything outside stays where it is.',
  lqStretch: 'How easily the fabric gives. Low drags the surrounding fabric along firmly, like a thick knit; high lets the pinch stretch away from it, like thin nylon.',
  lqGrip: 'How much the fabric keeps its new place after you let go. 100% stays exactly where it lands; lower values let it slide part of the way back.',
  strength: 'For Relax: how fast it brings stretched or squashed cells back to the size they had when the cage was made.',
  pinch: 'Pinch: grab the fabric and drag it. Slide it along the body or lift it off; when you let go it settles back onto the skin where you left it, like pulling up a pair of tights. Turn the view to choose the direction: from the side you lift the fabric, face on you slide it.',
  relax: 'Relax: brush over fabric that got too stretched or bunched up. The cage cells slide back toward their original size and stay at the same distance from the skin.',
  amt: 'Blends the whole Liquid cage effect on this garment, from the fitted shape (0%) to everything you pinched (100%). Pinching again keeps the blend you see as the new 100%.',
  sm: 'How much the settled fabric ignores the small shapes of the body underneath. 0% hugs every muscle; higher values bridge the hollows between them, so it sits like a looser, thicker fabric. It never goes tighter than the pinch left it.',
  relaxAll: 'Runs the Relax brush over the whole garment once: stretched and squashed cells slide back toward their original size.',
  reset: 'Removes the Liquid cage effect from this garment. Sculpting and lattices are kept.'
};
/* ---------- the layer ---------- */
const liqClone = L => L ? { d: L.d.map(a => a.slice()), s: L.s ? L.s.map(a => a.slice()) : null, amt: L.amt, sm: L.sm } : null;
function liqEnsure(e) {
  const ts = editTargetsOf(e);
  if (!e.liq || !Array.isArray(e.liq.d) || e.liq.d.length !== ts.length) e.liq = { d: ts.map(t => new Float32Array(t.geometry.attributes.position.array.length)), s: null, amt: 100, sm: brush.lqSmooth };
  return e.liq;
}
/* add f times the layer to the garment and to its fitted shape */
function liqAdd(e, f) {
  const L = e.liq; if (!L || !f) return;
  editTargetsOf(e).forEach((t, k) => { const pa = t.geometry.attributes.position, p = pa.array, fp = e.fitPos[k], d = L.d[k], s = L.s && L.s[k];
    if (!d || d.length !== p.length || fp.length !== p.length) return;
    for (let i = 0; i < p.length; i++) { const v = (d[i] + (s ? s[i] : 0)) * f; if (v) { p[i] += v; fp[i] += v; } }
    pa.needsUpdate = true; if (!e.proxy) t.geometry.computeVertexNormals(); });
}
function liqRefresh(e) { if (e.lattOff || (e.glatt || []).some(x => x.stage === 'post')) glPostApply(e, false); else deformFromProxy(e); }
/* after every (re)fit, from captureFit: put the layer back on the new fit, or drop it when the shape was rebuilt */
function liqReapply(e) {
  const L = e.liq; if (!L) return;
  const ts = editTargetsOf(e), ok = a => Array.isArray(a) && a.length === ts.length && a.every((x, k) => x && x.length === e.fitPos[k].length);
  if (!ok(L.d)) { e.liq = null; toast(`Liquid cage on ${e.def.name} was cleared because the garment was rebuilt with a new shape.`); return; }
  if (L.s && !ok(L.s)) L.s = null;
  L.amt = Math.max(0, Math.min(100, +L.amt || 0)); L.sm = Math.max(0, Math.min(100, +L.sm || 0));
  liqAdd(e, L.amt / 100); deformFromProxy(e);
}
function liqRebuildParts() { if (!K) return; K.parts.forEach(p => { p.proxy.geometry.dispose(); p.proxy.material.dispose(); }); K.parts = sessTargets().map(makePart); K.partsDirty = false; }
/* before any edit: what you see becomes the new 100%, so the edit lands at full strength */
function liqBake() {
  const L = K && K.e.liq; if (!L || L.amt >= 100) return;
  const a = L.amt / 100; L.d.forEach(x => { for (let i = 0; i < x.length; i++) x[i] *= a; }); if (L.s) L.s.forEach(x => { for (let i = 0; i < x.length; i++) x[i] *= a; });
  L.amt = 100; const el = $('#br-lqAmt'), o = $('#bo-lqAmt'); if (el) el.value = 100; if (o) o.textContent = '100%';
}
/* Intensity: live while the slider moves, the brush data is rebuilt when it is released */
function liqSetAmt(v, done) {
  if (!K || !K.e.liq) return; lqFlush();
  const e = K.e, L = e.liq; v = Math.max(0, Math.min(100, v));
  if (v !== L.amt) { liqAdd(e, (v - L.amt) / 100); L.amt = v; liqRefresh(e); K.partsDirty = true; }
  if (done && K.partsDirty) liqRebuildParts();
}
/* Skin smoothing core: R are the pinched positions without smoothing, N the skin normals, amt 0 to 1.
   Blurring the curvature of the surface gives the curvature the fabric would have if the small shapes under it
   (up to about 8 cm at 100%) were not there. Every masked point is then lifted along its normal until the surface
   has that curvature, and never goes below where the pinch left it: hollows are bridged, high spots stay put. */
function lqLift(R, N, mask, w, amt) {
  const m = mask.length, st = w.start, nbr = w.nbr, lift = new Float32Array(m); if (!(amt > 0)) return lift;
  let hs = 0, hc = 0;
  for (let i = 0; i < m; i++) { if (!mask[i]) continue; for (let q = st[i]; q < st[i+1]; q++) { const j = nbr[q]; hs += Math.hypot(R[i*3] - R[j*3], R[i*3+1] - R[j*3+1], R[i*3+2] - R[j*3+2]); hc++; } }
  if (!hc) return lift;
  const h = Math.max(1e-4, hs / hc), passes = Math.max(1, Math.min(150, Math.round(2 * (amt * 0.08 / h) ** 2))), iters = Math.min(400, passes * 3 + 20);
  // curvature of the surface along the normal at every point, then blurred over the mesh
  let cv = new Float32Array(m), c2 = new Float32Array(m); const tmp = new Float32Array(m);
  for (let i = 0; i < m; i++) { const c = st[i+1] - st[i]; if (!c) continue; let ax = 0, ay = 0, az = 0;
    for (let q = st[i]; q < st[i+1]; q++) { const j = nbr[q] * 3; ax += R[j]; ay += R[j+1]; az += R[j+2]; }
    cv[i] = (ax / c - R[i*3]) * N[i*3] + (ay / c - R[i*3+1]) * N[i*3+1] + (az / c - R[i*3+2]) * N[i*3+2]; }
  for (let it = 0; it < passes; it++) {
    for (let i = 0; i < m; i++) { if (!mask[i]) { c2[i] = cv[i]; continue; } let a = 0, c = 0;
      for (let q = st[i]; q < st[i+1]; q++) { const j = nbr[q]; if (mask[j]) { a += cv[j]; c++; } }
      c2[i] = c ? cv[i] + (a / c - cv[i]) * 0.5 : cv[i]; }
    const t = cv; cv = c2; c2 = t;
  }
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < m; i++) { if (!mask[i]) continue; const c = st[i+1] - st[i]; if (!c) continue;
      const li = lift[i]; let ax = 0, ay = 0, az = 0;
      for (let q = st[i]; q < st[i+1]; q++) { const j = nbr[q], lj = lift[j]; ax += R[j*3] + N[j*3] * lj; ay += R[j*3+1] + N[j*3+1] * lj; az += R[j*3+2] + N[j*3+2] * lj; }
      const dn = (ax / c - R[i*3] - N[i*3] * li) * N[i*3] + (ay / c - R[i*3+1] - N[i*3+1] * li) * N[i*3+1] + (az / c - R[i*3+2] - N[i*3+2] * li) * N[i*3+2];
      tmp[i] = Math.max(0, li + (dn - cv[i]) * 0.5); }
    lift.set(tmp);
  }
  return lift;
}
/* rebuild the smoothing lift from the pinched shape (after every edit and when the slider is released) */
function liqResmooth() {
  if (!K || !K.e.liq) return;
  if (K.partsDirty) liqRebuildParts();
  const e = K.e, L = e.liq, a = L.amt / 100, passes = L.sm / 100, ts = editTargetsOf(e), M3 = new T.Matrix3(), o = {};
  if (!passes && !L.s) return;
  const next = K.parts.map((p, k) => {
    const wd = p.wd, m = wd.m, w = wd.w, d = L.d[k], sOld = L.s && L.s[k], sNew = new Float32Array(d.length);
    if (passes) {
      // where the layer moved anything, grown by two rings so the lift fades into the untouched fabric
      let mask = new Uint8Array(m), any = false;
      for (let i = 0; i < m; i++) { const j = w.rep[i] * 3; if (Math.abs(d[j]) + Math.abs(d[j+1]) + Math.abs(d[j+2]) > 1e-4) { mask[i] = 1; any = true; } }
      if (any) {
        for (let g = 0; g < 2; g++) { const nx = mask.slice(); for (let i = 0; i < m; i++) if (mask[i]) for (let q = w.start[i]; q < w.start[i+1]; q++) nx[w.nbr[q]] = 1; mask = nx; }
        // pinched positions without smoothing, in world space: what is shown, minus the old lift, at full strength
        const R = wd.W.slice(), N = new Float32Array(m * 3);
        for (let i = 0; i < m; i++) { const j = w.rep[i] * 3;
          const bx = d[j] * (1 - a) - (sOld ? sOld[j] * a : 0), by = d[j+1] * (1 - a) - (sOld ? sOld[j+1] * a : 0), bz = d[j+2] * (1 - a) - (sOld ? sOld[j+2] * a : 0);
          if (bx || by || bz) { const el = M3.fromArray(wd.Ai, i * 9).invert().elements; R[i*3] += el[0]*bx + el[3]*by + el[6]*bz; R[i*3+1] += el[1]*bx + el[4]*by + el[7]*bz; R[i*3+2] += el[2]*bx + el[5]*by + el[8]*bz; }
          if (mask[i]) { if (lqSkin(R[i*3], R[i*3+1], R[i*3+2], o)) { N[i*3] = o.nx; N[i*3+1] = o.ny; N[i*3+2] = o.nz; } else mask[i] = 0; } }
        const lift = lqLift(R, N, mask, w, passes), sw = new Float32Array(m * 3), A = wd.Ai;
        for (let i = 0; i < m; i++) { const l = lift[i]; if (!l) continue; const x = N[i*3] * l, y = N[i*3+1] * l, z = N[i*3+2] * l, q = i * 9;
          sw[i*3] = A[q]*x + A[q+3]*y + A[q+6]*z; sw[i*3+1] = A[q+1]*x + A[q+4]*y + A[q+7]*z; sw[i*3+2] = A[q+2]*x + A[q+5]*y + A[q+8]*z; }
        for (let j = 0; j < w.map.length; j++) { const i = w.map[j] * 3; sNew[j*3] = sw[i]; sNew[j*3+1] = sw[i+1]; sNew[j*3+2] = sw[i+2]; }
      }
    }
    const pa = ts[k].geometry.attributes.position, pp = pa.array, fp = e.fitPos[k];
    for (let q = 0; q < pp.length; q++) { const v = (sNew[q] - (sOld ? sOld[q] : 0)) * a; if (v) { pp[q] += v; fp[q] += v; } }
    pa.needsUpdate = true; if (!e.proxy) ts[k].geometry.computeVertexNormals();
    return sNew;
  });
  L.s = passes ? next : null;
  liqRefresh(e); liqRebuildParts();
}
function liqAfterEdit() { const L = K && K.e.liq; if (L && (L.sm > 0 || L.s)) liqResmooth(); }
function liqRelaxAll() {
  if (!K || !K.liquidMode || S.busy) return; lqFlush(); if (K.partsDirty) liqRebuildParts();
  const before = snapshotBind(); K.undo.push(before); if (K.undo.length > 30) K.undo.shift(); K.redo = []; liqBake();
  brushAllow(null, [], 0);   // everything but the pins
  for (const p of K.parts) { for (let round = 0; round < 3; round++) relaxDab(p, [[0, 0, 0]], 1e6, 0.7, 'construct'); touch(p); }
  commitDiff(before); liqAfterEdit(); renderSculptBox(); status(`Relaxed the cage of ${K.e.def.name}`);
}
function liqReset() {
  if (!K || !K.liquidMode) return; lqFlush();
  const e = K.e; if (!e.liq) { toast('No Liquid cage effect to reset.'); return; }
  if (K.partsDirty) liqRebuildParts();
  const before = snapshotBind(); K.undo.push(before); if (K.undo.length > 30) K.undo.shift(); K.redo = [];
  liqAdd(e, -e.liq.amt / 100); e.liq = null; liqRefresh(e); liqRebuildParts();
  renderSculptBox(); status(`Removed Liquid cage from ${e.def.name}. Undo brings it back.`);
}
