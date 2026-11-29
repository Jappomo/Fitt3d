/* ---------- Transition weight paint (on the cage when there is one) ---------- */
const proxyPaintMat = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0, toneMapped: false, envMapIntensity: 0.35, side: T.DoubleSide });
function blendWeights(e) {
  const ts = editTargetsOf(e);
  if (!e.blendW || e.blendW.length !== ts.length) e.blendW = ts.map(() => null);
  return ts.map((t, k) => { const m = weldOf(t.geometry).m; if (!e.blendW[k] || e.blendW[k].length !== m) e.blendW[k] = new Float32Array(m); return e.blendW[k]; });
}
function showBlendPaint(on) {
  if (!K) return;
  const e = K.e, ts = editTargetsOf(e), Wt = on ? paintWeights(e) : null;
  ts.forEach((t, k) => {
    const g = t.geometry;
    if (!on) { if (t.userData.paintMat) { t.material = t.userData.paintMat; delete t.userData.paintMat; g.deleteAttribute('color'); } if (e.proxy && t === e.proxy.mesh) t.visible = cageOn(); return; }
    const map = weldOf(g).map, n = g.attributes.position.count;
    let col = g.attributes.color; if (!col || col.count !== n || col.itemSize !== 3) { col = new T.BufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('color', col); }
    const w = Wt[k], rgb = [0, 0, 0];
    for (let j = 0; j < n; j++) { maskRGB(w[map[j]], rgb); col.setXYZ(j, rgb[0] ** 2.2, rgb[1] ** 2.2, rgb[2] ** 2.2); }
    col.needsUpdate = true;
    if (!t.userData.paintMat) { t.userData.paintMat = t.material; t.material = proxyPaintMat; }
    t.visible = true;
  });
  if (e.proxy) targetsOf(e).forEach(m => { m.visible = !on; });
}
// smooth: toward the neighbour average; clamp: toward 0 or 1
function filterBlend(p, w, sel, mode, amt) {
  const st = p.wd.w.start, nb = p.wd.w.nbr;
  const out = sel.map(([i, f]) => { const v = w[i]; let t;
    if (mode === 'clamp') t = v >= 0.5 ? 1 : 0;
    else { let a = 0, c = 0; for (let q = st[i]; q < st[i+1]; q++) { a += w[nb[q]]; c++; } t = c ? a / c : v; }
    return v + (t - v) * Math.min(1, f * amt); });
  sel.forEach(([i], n) => { w[i] = Math.min(1, Math.max(0, out[n])); });
}
function smoothBlendAll() {
  const Wt = blendWeights(K.e);
  K.parts.forEach((p, k) => { const sel = []; for (let i = 0; i < p.wd.m; i++) sel.push([i, 1]); for (let it = 0; it < 3; it++) filterBlend(p, Wt[k], sel, 'smooth', 0.6); });
  K.painted = true; showBlendPaint(true);
}
function paintBlend(centers, r2, s, invert, mode) {
  const Wt = paintWeights(K.e);
  K.parts.forEach((p, k) => {
    const W = p.wd.W, w = Wt[k]; let hit = false; const sel = [];
    for (let i = 0; i < p.wd.m; i++) {
      let f = 0; for (const [cx, cy, cz] of centers) { const dx = W[i*3]-cx, dy = W[i*3+1]-cy, dz = W[i*3+2]-cz, d2 = dx*dx+dy*dy+dz*dz; if (d2 < r2) f = Math.max(f, bFall(d2, r2)); }
      if (f && p.aw) f *= p.aw[i];
      if (!f) continue;
      if (mode) { sel.push([i, f]); hit = true; continue; }
      w[i] = Math.min(1, Math.max(0, w[i] + (invert ? -1 : 1) * s * f * 0.35)); hit = true;
    }
    if (mode && sel.length) filterBlend(p, w, sel, mode, s * 0.6);
    if (hit) K.painted = true;
  });
  showBlendPaint(true);
}
// re-run the layer stack with the new weights, then continue in sculpt mode with the same brush
function reapplyTransition() {
  if (!K) return;
  const e = K.e, tool = brush.tool, keep = { blendMode: K.blendMode, blend0: K.blend0 }, iso = K.isolated; K.painted = false;
  S.busy = true; status('Updating the transition', true);
  requestAnimationFrame(() => {
    try { showBlendPaint(false); endSculpt(); resolveLayers(); } catch (err) { console.error(err); }
    S.busy = false;
    try { S.selected = e.def.id; startSculpt(); if (K) { Object.assign(K, keep); if (iso) isolateView(K, true); } brush.tool = tool; renderSculptBox(); if (brush.tool === 'blend') showBlendPaint(true); } catch (err) { console.error(err); }
    status('Transition updated');
  });
}
