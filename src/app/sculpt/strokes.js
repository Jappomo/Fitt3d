function restLengths(p) {
  if (p.L0) return p.L0;
  const w = p.wd.w, nbr = w.nbr, st = w.start, m = p.wd.m, L0 = new Float32Array(nbr.length);
  const P0 = K.e.proxy && K.e.proxy.P0 && p.t === K.e.proxy.mesh ? K.e.proxy.P0 : null, R = P0 || p.base;
  for (let i = 0; i < m; i++) {
    const a = P0 ? w.rep[i] : i;
    for (let q = st[i]; q < st[i+1]; q++) { const b = P0 ? w.rep[nbr[q]] : nbr[q];
      L0[q] = Math.hypot(R[a*3] - R[b*3], R[a*3+1] - R[b*3+1], R[a*3+2] - R[b*3+2]); }
  }
  return (p.L0 = L0);
}
function relaxDab(p, centers, r2, s, mode) {
  const W = p.wd.W, m = p.wd.m, st = p.wd.w.start, nbr = p.wd.w.nbr, L0 = restLengths(p), B = K.body;
  const sel = [], fall = [];
  for (let i = 0; i < m; i++) {
    let f = 0;
    for (const [cx, cy, cz] of centers) { const dx = W[i*3]-cx, dy = W[i*3+1]-cy, dz = W[i*3+2]-cz, d2 = dx*dx+dy*dy+dz*dz; if (d2 < r2) f = Math.max(f, bFall(d2, r2)); }
    if (f > 0 && p.aw) f *= p.aw[i];
    if (f > 0 && st[i+1] > st[i]) { sel.push(i); fall.push(f); }
  }
  if (!sel.length) return false;
  // body frame + current distance from the skin for every point we touch (and their neighbours, for Smooth)
  const hInfo = new Map();
  const frame = i => { let h = hInfo.get(i); if (h) return h;
    const b = nearBody(W[i*3], W[i*3+1], W[i*3+2]); if (b < 0) { hInfo.set(i, null); return null; }
    const nx = B.NB[b*3], ny = B.NB[b*3+1], nz = B.NB[b*3+2];
    h = { nx, ny, nz, d: (W[i*3] - B.PB[b*3]) * nx + (W[i*3+1] - B.PB[b*3+1]) * ny + (W[i*3+2] - B.PB[b*3+2]) * nz }; hInfo.set(i, h); return h; };
  const floor = (fittedEase() / 1000 + cageExtra()) * 0.9;
  const target = new Float32Array(sel.length);
  sel.forEach((i, k) => {
    const h = frame(i); if (!h) { target[k] = NaN; return; }
    if (mode === 'construct') { target[k] = h.d; return; }
    let sd = 0, c = 0; for (let q = st[i]; q < st[i+1]; q++) { const hj = frame(nbr[q]); if (hj) { sd += hj.d; c++; } }
    const kk = Math.min(1, s * fall[k] * 1.2), avg = c ? sd / c : h.d;
    target[k] = Math.max(Math.min(h.d, floor), h.d + (avg - h.d) * kk);
  });
  // tangential relaxation toward rest edge lengths (Jacobi, a few passes)
  const gain = mode === 'construct' ? 0.9 : 1.1, iters = mode === 'construct' ? 4 : 3, mv = new Float32Array(sel.length * 3);
  for (let it = 0; it < iters; it++) {
    sel.forEach((i, k) => {
      const h = hInfo.get(i); if (!h) { mv[k*3] = mv[k*3+1] = mv[k*3+2] = 0; return; }
      const xi = W[i*3], yi = W[i*3+1], zi = W[i*3+2]; let tx = 0, ty = 0, tz = 0, c = 0;
      for (let q = st[i]; q < st[i+1]; q++) {
        const j = nbr[q], dx = xi - W[j*3], dy = yi - W[j*3+1], dz = zi - W[j*3+2], len = Math.hypot(dx, dy, dz);
        if (len < 1e-7 || !L0[q]) continue;
        const r = L0[q] / len; tx += W[j*3] + dx * r; ty += W[j*3+1] + dy * r; tz += W[j*3+2] + dz * r; c++;
      }
      if (!c) { mv[k*3] = mv[k*3+1] = mv[k*3+2] = 0; return; }
      let dx = tx / c - xi, dy = ty / c - yi, dz = tz / c - zi;
      const dn = dx * h.nx + dy * h.ny + dz * h.nz; dx -= h.nx * dn; dy -= h.ny * dn; dz -= h.nz * dn;   // slide on the surface only
      const kk = Math.min(1, s * fall[k] * gain);
      mv[k*3] = dx * kk; mv[k*3+1] = dy * kk; mv[k*3+2] = dz * kk;
    });
    sel.forEach((i, k) => { if (mv[k*3] || mv[k*3+1] || mv[k*3+2]) addDelta(p.wd, i, mv[k*3], mv[k*3+1], mv[k*3+2]); });
  }
  // reproject: back to the wanted distance from the skin
  sel.forEach((i, k) => {
    if (Number.isNaN(target[k])) return;
    const x = W[i*3], y = W[i*3+1], z = W[i*3+2], b = nearBody(x, y, z); if (b < 0) return;
    const nx = B.NB[b*3], ny = B.NB[b*3+1], nz = B.NB[b*3+2];
    const d = (x - B.PB[b*3]) * nx + (y - B.PB[b*3+1]) * ny + (z - B.PB[b*3+2]) * nz, c = target[k] - d;
    if (Math.abs(c) > 1e-6) addDelta(p.wd, i, nx * c, ny * c, nz * c);
  });
  return true;
}
function beginGrab(h) {
  const r = bRadius(), r2 = r * r, P = h.point;
  const n = new T.Vector3(); camera.getWorldDirection(n);
  K.stroke.plane = new T.Plane().setFromNormalAndCoplanarPoint(n, P);
  brushAllow(h, brush.mirror && Math.abs(P.x) > r * 0.5 ? [[P.x, P.y, P.z], [-P.x, P.y, P.z]] : [[P.x, P.y, P.z]], r);
  K.stroke.grab = K.parts.map(p => {
    const sel = [], W = p.wd.W;
    const centers = [[P.x, 1]]; if (brush.mirror && Math.abs(P.x) > r * 0.5) centers.push([-P.x, -1]);
    for (const [cx, mir] of centers) for (let i = 0; i < p.wd.m; i++) {
      const dx = W[i*3]-cx, dy = W[i*3+1]-P.y, dz = W[i*3+2]-P.z, d2 = dx*dx+dy*dy+dz*dz;
      if (d2 < r2) { const f = bFall(d2, r2) * p.aw[i]; if (f) sel.push(i, f, mir); }
    }
    return sel;
  });
}
function moveGrab(ev) {
  setRay(ev); const P1 = new T.Vector3();
  if (!ray.ray.intersectPlane(K.stroke.plane, P1)) return;
  const d = P1.clone().sub(K.stroke.last); K.stroke.last.copy(P1);
  const s = Math.max(0.2, brush.strength / 100);
  K.parts.forEach((p, k) => { const sel = K.stroke.grab[k]; if (!sel.length) return;
    for (let q = 0; q < sel.length; q += 3) { const i = sel[q], f = sel[q+1] * s, mir = sel[q+2]; addDelta(p.wd, i, d.x * f * mir, d.y * f, d.z * f); }
    keepOff(p, k, null, 0, sel); touch(p); });
}
function endStroke() {
  if (!K || !K.stroke) return;
  if (K.stroke.liq) { if (!K.stroke.settling) releaseLiquid(); return; }
  if (K.stroke.cloth) { K.stroke = null; renderSculptBox(); return; }
  commitDiff(K.stroke.before); K.stroke = null;
  if (K.liquidMode) liqAfterEdit();
  if (!K.blendMode) renderSculptBox();
  if (brush.tool === 'blend' && K.painted) { saveItem(K.e); reapplyTransition(); }
}
function sculptUndo() {
  if (K && K.wrinkleMode) { wrkUndoStep(false); return; }
  if (K && K.clothMode) { clUndoStep(false); return; }
  lqFlush(); sculptBake();
  if (!K || !K.undo.length) { toast('Nothing to undo.'); return; }
  const snap = K.undo.pop(), before = snapshotBind();
  (K.redo = K.redo || []).push(before);
  K.parts.forEach((p, k) => { p.wd.bind.set(snap[k]); writeBind(p.t, p.wd); });
  if (!K.detail) deformFromProxy(K.e);
  commitDiff(before);
  if (K.liquidMode) K.e.liq = liqClone(snap.liq);
  const e = K.e; K.parts.forEach(p => { p.proxy.geometry.dispose(); p.proxy.material.dispose(); }); K.parts = sessTargets().map(makePart);
  status('Undid last stroke'); renderSculptBox();
}
function sculptRedo() {
  if (K && K.wrinkleMode) { wrkUndoStep(true); return; }
  if (K && K.clothMode) { clUndoStep(true); return; }
  lqFlush(); sculptBake();
  if (!K || !K.redo || !K.redo.length) { toast('Nothing to redo.'); return; }
  const snap = K.redo.pop(), before = snapshotBind();
  K.undo.push(before);
  K.parts.forEach((p, k) => { p.wd.bind.set(snap[k]); writeBind(p.t, p.wd); });
  if (!K.detail) deformFromProxy(K.e);
  commitDiff(before);
  if (K.liquidMode) K.e.liq = liqClone(snap.liq);
  const e = K.e; K.parts.forEach(p => { p.proxy.geometry.dispose(); p.proxy.material.dispose(); }); K.parts = sessTargets().map(makePart);
  status('Redid stroke'); renderSculptBox();
}
function sculptFixClipping() {
  if (!K) return;
  lqFlush();
  const before = snapshotBind(); K.undo.push(before); K.redo = [];
  if (K.liquidMode) liqBake(); else sculptBake();
  const B = K.body, ease = K.e.proxy && !K.detail ? 0.006 : 0.004;
  for (const p of K.parts) {
    const W = p.wd.W, D = new Float32Array(p.wd.m * 3);
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < p.wd.m; i++) {
        const x = W[i*3] + D[i*3], y = W[i*3+1] + D[i*3+1], z = W[i*3+2] + D[i*3+2];
        const b = B.fine.nearest(x, y, z); if (b < 0) continue;
        const d = (x - B.PB[b*3]) * B.NB[b*3] + (y - B.PB[b*3+1]) * B.NB[b*3+1] + (z - B.PB[b*3+2]) * B.NB[b*3+2];
        if (d < ease) { const s = ease - d; D[i*3] += B.NB[b*3]*s; D[i*3+1] += B.NB[b*3+1]*s; D[i*3+2] += B.NB[b*3+2]*s; }
      }
      if (round < 2) smoothField(D, 3, p.wd.w, 1);
    }
    for (let i = 0; i < p.wd.m; i++) if (D[i*3] || D[i*3+1] || D[i*3+2]) addDelta(p.wd, i, D[i*3], D[i*3+1], D[i*3+2]);
    touch(p);
  }
  commitDiff(before); if (K.liquidMode) liqAfterEdit(); renderSculptBox(); status('Pushed the garment clear of the skin');
}
function sculptReset() {
  if (!K) return;
  lqFlush(); if (K.detail) { detailReset(); return; }
  const e = K.e; if (!e.sculptDelta) { toast('No sculpting to reset.'); return; }
  const sa = isAcc(e) ? 1 : (e.sculptAmt ?? 100) / 100;
  editTargetsOf(e).forEach((t, k) => { const p = t.geometry.attributes.position.array, d = e.sculptDelta[k];
    for (let i = 0; i < p.length; i++) { p[i] -= d[i] * sa; e.fitPos[k][i] -= d[i] * sa; }
    t.geometry.attributes.position.needsUpdate = true; if (!e.proxy) t.geometry.computeVertexNormals(); });
  deformFromProxy(e);
  e.sculptDelta = null; e.sculptAmt = 100; K.undo = [];
  K.parts.forEach(p => { p.proxy.geometry.dispose(); p.proxy.material.dispose(); }); K.parts = sessTargets().map(makePart);
  renderSculptBox(); status(`Reset sculpting on ${e.def.name}`);
}
