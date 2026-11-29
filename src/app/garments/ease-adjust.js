/* ---------- Ease (Garment options): loosen the whole garment or shrink it closer to the body ----------
   A layer on top of the fit, like Sculpt and Liquid cage: every cage point (or every point of a garment without a cage)
   moves along the skin normal by e.easeAmt cm. Shrinking stops short of the skin (EASE_FLOOR, plus the cage's own offset)
   and the field is smoothed, so a point that hits the floor never tears away from its neighbours.
   e.easeAmt is what is saved; e.easeD (per target, bind space, same layout as the position array) is what is applied now,
   kept so it can be taken off exactly. The fitted shape (fitPos) holds it, so layers, sculpting and export all see it. */
const EASE_MIN = -3, EASE_MAX = 6, EASE_FLOOR = 0.002;
const EASE_TIP = 'Loosens the whole garment (right) or shrinks it closer to the body (left), in cm, on top of the fit. Shrinking stops before the skin. Layers on top update when you let go. 0 turns it off.';
const easeOn = e => !!e && !isAcc(e) && editTargetsOf(e).length > 0;
/* take the current Ease off the garment and its fitted shape */
function easeRemove(e) {
  const D = e.easeD; if (!D) return;
  editTargetsOf(e).forEach((t, k) => { const pa = t.geometry.attributes.position, p = pa.array, fp = e.fitPos && e.fitPos[k], d = D[k];
    if (!d || d.length !== p.length) return;
    for (let i = 0; i < p.length; i++) if (d[i]) { p[i] -= d[i]; if (fp && fp.length === p.length) fp[i] -= d[i]; }
    pa.needsUpdate = true; });
  e.easeD = null;
}
/* put e.easeAmt on the garment, starting from its fitted shape (without Ease) */
function easeApply(e) {
  const amt = Math.max(EASE_MIN, Math.min(EASE_MAX, +e.easeAmt || 0)) / 100; e.easeAmt = amt * 100;
  const ts = editTargetsOf(e); if (!ts.length) return;
  if (!e.fitPos || e.fitPos.length !== ts.length) e.fitPos = ts.map(t => t.geometry.attributes.position.array.slice());
  // start from the fitted shape (drops any push from the layers underneath until they are resolved again)
  ts.forEach((t, k) => { const pa = t.geometry.attributes.position; if (e.fitPos[k].length === pa.array.length) { pa.array.set(e.fitPos[k]); pa.needsUpdate = true; } });
  if (!amt) { e.easeD = null; easeRefresh(e); return; }
  const snap = snapBones(); restPose();
  const mats = currentMats(), body = bodyRest(), cage = !!e.proxy, floor = EASE_FLOOR + (cage ? e.proxy.size * 0.15 : 0);
  const WD = ts.map(t => worldData(t, mats)), FF = WD.map(wd => {
    const m = wd.m, F = new Float32Array(m * 3);
    for (let i = 0; i < m; i++) {
      const x = wd.W[i*3], y = wd.W[i*3+1], z = wd.W[i*3+2];
      let b = body.fine.nearest(x, y, z); if (b < 0) b = body.coarse.nearest(x, y, z); if (b < 0) continue;
      const nx = body.NB[b*3], ny = body.NB[b*3+1], nz = body.NB[b*3+2], d = (x - body.PB[b*3]) * nx + (y - body.PB[b*3+1]) * ny + (z - body.PB[b*3+2]) * nz;
      const s = amt < 0 ? Math.max(amt, Math.min(0, floor - d)) : amt;   // shrink only down to the floor; already closer stays put
      F[i*3] = nx * s; F[i*3+1] = ny * s; F[i*3+2] = nz * s;
    }
    smoothField(F, 3, wd.w, 3);
    return F;
  });
  // world delta -> bind space per original vertex, written on top of the fitted shape (and taken off again before a rewrite)
  e.easeD = ts.map(t => new Float32Array(t.geometry.attributes.position.array.length));
  const write = () => ts.forEach((t, k) => {
    const wd = WD[k], F = FF[k], pa = t.geometry.attributes.position, p = pa.array, fp = e.fitPos[k], out = e.easeD[k], A = wd.Ai, map = wd.w.map;
    for (let q = 0; q < p.length; q++) { p[q] -= out[q]; fp[q] -= out[q]; }
    for (let j = 0; j < map.length; j++) { const i = map[j], o = i * 9, x = F[i*3], y = F[i*3+1], z = F[i*3+2];
      out[j*3] = A[o]*x + A[o+3]*y + A[o+6]*z; out[j*3+1] = A[o+1]*x + A[o+4]*y + A[o+7]*z; out[j*3+2] = A[o+2]*x + A[o+5]*y + A[o+8]*z; }
    for (let q = 0; q < p.length; q++) { p[q] += out[q]; fp[q] += out[q]; }
    pa.needsUpdate = true; });
  write();
  // a cage carries the garment: parts of it can sit inside the cage, so check the garment itself and hold the cage back
  // wherever the garment would now go into the skin (only where it was clear of the skin in the fit)
  if (cage && ts.length === 1) {
    const wd = WD[0], F = FF[0], ch = buildHash(wd.W, wd.m, Math.max(0.02, e.proxy.size)), base = new Map();
    const gapOf = (x, y, z, o) => { let b = body.fine.nearest(x, y, z); if (b < 0) b = body.coarse.nearest(x, y, z); if (b < 0) return null;
      o.nx = body.NB[b*3]; o.ny = body.NB[b*3+1]; o.nz = body.NB[b*3+2]; return (x - body.PB[b*3]) * o.nx + (y - body.PB[b*3+1]) * o.ny + (z - body.PB[b*3+2]) * o.nz; };
    // the garment's own clearance in the fit, before any Ease
    const fitW = (() => { const sv = e.easeD[0].slice(), pa = ts[0].geometry.attributes.position, p = pa.array;
      for (let q = 0; q < p.length; q++) p[q] -= sv[q]; deformFromProxy(e); const g = targetsOf(e).map(t => worldData(t, mats).W);
      for (let q = 0; q < p.length; q++) p[q] += sv[q]; pa.needsUpdate = true; return g; })();
    const o = {};
    for (let round = 0; round < 4; round++) {
      deformFromProxy(e);
      const G = new Float32Array(wd.m * 3); let any = false;
      targetsOf(e).forEach((t, k) => { const W = worldData(t, mats).W, W0 = fitW[k];
        for (let i = 0; i < W.length / 3; i++) {
          const d = gapOf(W[i*3], W[i*3+1], W[i*3+2], o); if (d === null || d >= EASE_FLOOR) continue;
          let d0 = base.get(k * 1e7 + i); if (d0 === undefined) { const oo = {}; d0 = W0 && W0.length === W.length ? gapOf(W0[i*3], W0[i*3+1], W0[i*3+2], oo) : null; base.set(k * 1e7 + i, d0); }
          const want = d0 === null ? EASE_FLOOR : Math.min(EASE_FLOOR, d0); if (d >= want - 1e-4) continue;   // it was already this close in the fit
          const c = ch.nearest(W[i*3], W[i*3+1], W[i*3+2]); if (c < 0) continue;
          const need = (want - d) * 1.15, cur = Math.hypot(G[c*3], G[c*3+1], G[c*3+2]);
          if (need > cur) { G[c*3] = o.nx * need; G[c*3+1] = o.ny * need; G[c*3+2] = o.nz * need; any = true; } } });
      if (!any) break;
      // spread to the neighbouring cage points and smooth, so the hold-back is a gentle bulge, not a spike
      const st = wd.w.start, nbr = wd.w.nbr, H = G.slice();
      for (let i = 0; i < wd.m; i++) { let bv = G[i*3]**2 + G[i*3+1]**2 + G[i*3+2]**2, bi = i;
        for (let q = st[i]; q < st[i+1]; q++) { const j = nbr[q], v = G[j*3]**2 + G[j*3+1]**2 + G[j*3+2]**2; if (v > bv) { bv = v; bi = j; } }
        H[i*3] = G[bi*3]; H[i*3+1] = G[bi*3+1]; H[i*3+2] = G[bi*3+2]; }
      smoothField(H, 3, wd.w, 2);
      for (let q = 0; q < F.length; q++) F[q] += H[q];
      write();
    }
  }
  restoreBones(snap);
  easeRefresh(e);
}
function easeRefresh(e) {
  if (e.proxy) { if (typeof liqRefresh === 'function') liqRefresh(e); else deformFromProxy(e); }
  else editTargetsOf(e).forEach(t => { t.geometry.computeVertexNormals(); t.geometry.computeBoundingSphere(); });
}
/* after every (re)fit, from captureFit: the new fit has no Ease yet */
function easeReapply(e) { e.easeD = null; if (e.easeAmt && easeOn(e)) easeApply(e); }
/* the slider */
function easeSet(e, v, done) {
  if (!easeOn(e) || S.busy || K) return;
  easeRemove(e); e.easeAmt = Math.round(v * 10) / 10; easeApply(e);
  if (done) { if (typeof saveItem === 'function') saveItem(e); relayer(); if (typeof scheduleSave === 'function') scheduleSave(); }
}
const easeFmt = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + ' cm';
function easeHTML(e) {
  if (!easeOn(e)) return '';
  const v = Math.round((e.easeAmt || 0) * 10) / 10;
  return `<div class="sliders g-ease"><div class="sl"><label for="gEase"><span class="lbl">Ease<span class="tip" tabindex="0" role="button" data-tip="${EASE_TIP}" aria-label="About Ease">?</span></span><output id="gEaseOut">${v ? easeFmt(v) : 'fitted'}</output></label>
    <input type="range" id="gEase" min="${EASE_MIN}" max="${EASE_MAX}" step="0.1" value="${v}" aria-label="Ease"></div></div>`;
}
let easeLive = 0;
$('#sculptBox').addEventListener('input', ev => {
  if (ev.target.id !== 'gEase') return; const e = S.selected && S.equipped.get(S.selected); if (!e) return;
  const v = +ev.target.value, o = $('#gEaseOut'); if (o) o.textContent = v ? easeFmt(v) : 'fitted';
  cancelAnimationFrame(easeLive); easeLive = requestAnimationFrame(() => easeSet(e, v, false));
});
$('#sculptBox').addEventListener('change', ev => {
  if (ev.target.id !== 'gEase') return; const e = S.selected && S.equipped.get(S.selected); if (!e) return;
  cancelAnimationFrame(easeLive); easeSet(e, +ev.target.value, true);
  status(e.easeAmt ? `Ease on ${e.def.name}: ${easeFmt(e.easeAmt)}` : `Ease on ${e.def.name} back to the fit`);
});
$('#sculptBox').addEventListener('dblclick', ev => {   // double click the slider: back to the fit
  if (ev.target.id !== 'gEase') return; const e = S.selected && S.equipped.get(S.selected); if (!e) return;
  ev.target.value = 0; const o = $('#gEaseOut'); if (o) o.textContent = 'fitted'; easeSet(e, 0, true);
});
