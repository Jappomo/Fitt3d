/* ================= fit check: read-only colour views of a fitted garment (viewport toolbar) =================
   Computed from the finished fit, never changes it. Clipping: distance to the skin in the current pose.
   Stretch: cage spacing now against the cage as it was generated. Weights: whether the cage sits close to
   the skin and faces the same way there (weights copied from the body are reliable) or not (they are guessed). */
function bodyVT() {
  const B = S.B; if (B._vt) return B._vt;
  const tri = B.tri, n = B.n, st = new Int32Array(n + 1);
  for (let t = 0; t < tri.length; t++) st[tri[t] + 1]++;
  for (let i = 0; i < n; i++) st[i + 1] += st[i];
  const vt = new Int32Array(tri.length), fill = st.slice(0, n);
  for (let t = 0; t < tri.length; t++) vt[fill[tri[t]]++] = (t / 3) | 0;
  return (B._vt = { st, vt });
}
function closestTri(px, py, pz, P, a, b, c, o) {
  const ax = P[a*3], ay = P[a*3+1], az = P[a*3+2];
  const abx = P[b*3]-ax, aby = P[b*3+1]-ay, abz = P[b*3+2]-az, acx = P[c*3]-ax, acy = P[c*3+1]-ay, acz = P[c*3+2]-az;
  const apx = px-ax, apy = py-ay, apz = pz-az, d1 = abx*apx+aby*apy+abz*apz, d2 = acx*apx+acy*apy+acz*apz;
  if (d1 <= 0 && d2 <= 0) { o[0] = 1; o[1] = 0; o[2] = 0; return; }
  const bpx = px-P[b*3], bpy = py-P[b*3+1], bpz = pz-P[b*3+2], d3 = abx*bpx+aby*bpy+abz*bpz, d4 = acx*bpx+acy*bpy+acz*bpz;
  if (d3 >= 0 && d4 <= d3) { o[0] = 0; o[1] = 1; o[2] = 0; return; }
  const vc = d1*d4 - d3*d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); o[0] = 1 - v; o[1] = v; o[2] = 0; return; }
  const cpx = px-P[c*3], cpy = py-P[c*3+1], cpz = pz-P[c*3+2], d5 = abx*cpx+aby*cpy+abz*cpz, d6 = acx*cpx+acy*cpy+acz*cpz;
  if (d6 >= 0 && d5 <= d6) { o[0] = 0; o[1] = 0; o[2] = 1; return; }
  const vb = d5*d2 - d1*d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); o[0] = 1 - w; o[1] = 0; o[2] = w; return; }
  const va = d3*d6 - d5*d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); o[0] = 0; o[1] = 1 - w; o[2] = w; return; }
  const dn = 1 / (va + vb + vc), v = vb * dn, w = vc * dn; o[0] = 1 - v - w; o[1] = v; o[2] = w;
}
// closest point on the body surface with an interpolated normal and a signed distance
function bodySurface(PB, NB) {
  if (rustCoreOn()) return rcBodySurface(PB, NB);   // Rust twin (core/src/body_surface.rs), same results
  const B = S.B, V = bodyVT(), tri = B.tri, nt = tri.length / 3;
  const fine = buildHash(PB, B.n, 0.025), coarse = buildHash(PB, B.n, 0.15);
  const stamp = new Int32Array(nt); let tick = 0;
  const o = new Float64Array(3), res = { t: -1, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, d: 0, dist: 0 };
  function query(x, y, z) {
    let s = fine.nearest(x, y, z); if (s < 0) s = coarse.nearest(x, y, z); if (s < 0) return null;
    tick++; let best = Infinity, b0 = 0, b1 = 0, b2 = 0;
    for (let q = V.st[s]; q < V.st[s+1]; q++) { const t = V.vt[q]; if (stamp[t] === tick) continue; stamp[t] = tick;
      const a = tri[t*3], b = tri[t*3+1], c = tri[t*3+2]; closestTri(x, y, z, PB, a, b, c, o);
      const qx = o[0]*PB[a*3]+o[1]*PB[b*3]+o[2]*PB[c*3], qy = o[0]*PB[a*3+1]+o[1]*PB[b*3+1]+o[2]*PB[c*3+1], qz = o[0]*PB[a*3+2]+o[1]*PB[b*3+2]+o[2]*PB[c*3+2];
      const d = (qx-x)**2 + (qy-y)**2 + (qz-z)**2; if (d < best) { best = d; res.t = t; b0 = o[0]; b1 = o[1]; b2 = o[2]; res.x = qx; res.y = qy; res.z = qz; } }
    const a = tri[res.t*3], b = tri[res.t*3+1], c = tri[res.t*3+2];
    let nx = b0*NB[a*3]+b1*NB[b*3]+b2*NB[c*3], ny = b0*NB[a*3+1]+b1*NB[b*3+1]+b2*NB[c*3+1], nz = b0*NB[a*3+2]+b1*NB[b*3+2]+b2*NB[c*3+2];
    const l = Math.hypot(nx, ny, nz) || 1; res.nx = nx / l; res.ny = ny / l; res.nz = nz / l;
    res.dist = Math.sqrt(best);
    const sg = (x - res.x) * res.nx + (y - res.y) * res.ny + (z - res.z) * res.nz;
    res.d = res.dist < 1e-6 ? 0 : (sg >= 0 ? res.dist : -res.dist);
    return res;
  }
  return { query, PB, fine };
}
// segments of each view, top of the bar first. test(value) picks the segment; colours are flat per segment.
const FC_VIEWS = {
  clip: { name: 'Clipping', short: 'Clip', unit: 'mm', segs: [
    { c: '#ef4444', l: 'Inside', tip: 'Inside the body: more than 1 mm under the skin', test: v => v < -0.001 },
    { c: '#f97316', l: 'Touching', tip: 'Touching: within 1 mm of the skin', test: v => v < 0.001 },
    { c: '#facc15', l: 'Close', tip: 'Close: 1 to 6 mm from the skin', test: v => v < 0.006 },
    { c: '#22c55e', l: 'Clear', tip: 'Clear: 6 mm to 5 cm from the skin', test: v => v < 0.05 },
    { c: '#38bdf8', l: 'Loose', tip: 'Loose: more than 5 cm from the skin', test: () => true }],
    note: 'In the current pose. Change the pose to check others.' },
  stretch: { name: 'Stretch', short: 'Stretch', segs: [
    { c: '#ef4444', l: 'Over', tip: 'Over-stretched: more than 50% longer than the cage was generated', test: v => v > 1.5 },
    { c: '#f97316', l: 'Stretched', tip: 'Stretched: 20 to 50% longer than the cage was generated', test: v => v > 1.2 },
    { c: '#22c55e', l: 'As made', tip: 'As modelled: within 15% shorter to 20% longer', test: v => v >= 0.85 },
    { c: '#38bdf8', l: 'Squashed', tip: 'Squashed: more than 15% shorter than the cage was generated', test: () => true }],
    note: 'Fabric spacing after fitting and sculpting, against the cage as it was generated.' },
  weights: { name: 'Weights', short: 'Weights', segs: [
    { c: '#ef4444', l: 'Guessed', tip: 'Guessed: more than 4.5 cm from the skin or facing away from it. Skin weights here are spread from nearby fabric, not copied from the body.', test: v => v < 0.34 },
    { c: '#facc15', l: 'Blended', tip: 'Blended: 2.5 to 4.5 cm from the skin. Skin weights come from the body but may drift as it moves.', test: v => v < 0.67 },
    { c: '#22c55e', l: 'From body', tip: 'From the body: within 2.5 cm of the skin and facing the same way. Skin weights match the body.', test: () => true }],
    note: 'How reliable the skin weights are, from how close each part of the cage sits to the skin.' }
};
const FC = { mode: 'off' };
const fcMat = new T.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: T.DoubleSide, toneMapped: false });
const fcRGB = hex => { const c = new T.Color(hex); return [c.r, c.g, c.b]; };
function fitCheckClear(e) { if (e && e.fcOverlay) { e.fcOverlay.forEach(o => { o.removeFromParent(); o.geometry.dispose(); }); e.fcOverlay = null; e.fcFor = null; } }
function fitCheckTarget() {
  const sel = S.selected && S.equipped.get(S.selected);
  if (sel && sel.def.custom && sel.proxy && !isAcc(sel)) return sel;
  const all = [...S.equipped.values()].filter(e => e.def.custom && e.proxy && !isAcc(e));
  return all.length === 1 ? all[0] : null;
}
// per cage point values for stretch and weights (bind space, includes sculpting)
function fcCageValues(e, mode) {
  const px = e.proxy, topo = px.topo, pm = topo.m, P = px.mesh.geometry.attributes.position.array, out = new Float32Array(pm);
  if (mode === 'stretch') {
    const P0 = px.P0;
    for (let i = 0; i < pm; i++) { let a = 0, b = 0; for (let q = topo.start[i]; q < topo.start[i+1]; q++) { const j = topo.nbr[q];
      a += Math.hypot(P[i*3]-P[j*3], P[i*3+1]-P[j*3+1], P[i*3+2]-P[j*3+2]); b += Math.hypot(P0[i*3]-P0[j*3], P0[i*3+1]-P0[j*3+1], P0[i*3+2]-P0[j*3+2]); }
      out[i] = b > 1e-6 ? a / b : 1; }
  } else {
    const B = S.B, surf = bodySurface(B.pos, B.nrm), N = proxyNormals(P, topo, px.fs);
    const Q = surf.queryBatch ? surf.queryBatch(P, pm) : null;   // Rust: all points in one call
    for (let i = 0; i < pm; i++) {
      let qd, qnx, qny, qnz;
      if (Q) { if (!Q[i*5]) { out[i] = 0; continue; } qd = Q[i*5+1]; qnx = Q[i*5+2]; qny = Q[i*5+3]; qnz = Q[i*5+4]; }
      else { const q = surf.query(P[i*3], P[i*3+1], P[i*3+2]); if (!q) { out[i] = 0; continue; } qd = q.d; qnx = q.nx; qny = q.ny; qnz = q.nz; }
      const facing = N[i*3]*qnx + N[i*3+1]*qny + N[i*3+2]*qnz, d = Math.abs(qd);
      out[i] = facing < 0.2 || d > 0.045 ? 0 : d > 0.025 ? 0.5 : 1; }
  }
  return out;
}
function fitCheckApply(e) {
  fitCheckClear(e);
  const fcT0 = performance.now();
  const V = FC_VIEWS[FC.mode]; if (!V || !e || !e.mesh || !e.proxy || !e.proxy.binds) return;
  const px = e.proxy, tr = px.topo.tris, ts = targetsOf(e), cols = V.segs.map(s => fcRGB(s.c)), counts = V.segs.map(() => 0);
  let surf = null, mats = null, cv = null;
  if (FC.mode === 'clip') { mats = currentMats(); const pb = posedBody(); surf = bodySurface(pb.PB, pb.NB); }
  else cv = fcCageValues(e, FC.mode);
  const segOf = v => { for (let k = 0; k < V.segs.length; k++) if (V.segs[k].test(v)) return k; return V.segs.length - 1; };
  e.fcOverlay = [];
  ts.forEach((t, k) => {
    const g = t.geometry, n = g.attributes.position.count, col = new Float32Array(n * 3);
    let segW = null;
    if (FC.mode === 'clip') {
      const wd = worldData(t, mats), W = wd.W; segW = new Uint8Array(wd.m);
      const D = surf.clipBatch ? surf.clipBatch(W, wd.m) : null;   // Rust: all points in one call
      for (let i = 0; i < wd.m; i++) { let d = 0.06;
        if (D) d = D[i];
        else { const x = W[i*3], y = W[i*3+1], z = W[i*3+2], v = surf.fine.nearest(x, y, z);
          if (v >= 0 && Math.hypot(x - surf.PB[v*3], y - surf.PB[v*3+1], z - surf.PB[v*3+2]) < 0.06) { const q = surf.query(x, y, z); if (q) d = q.d; } }
        segW[i] = segOf(d); counts[segW[i]]++; }
      for (let j = 0; j < n; j++) { const c = cols[segW[wd.w.map[j]]]; col[j*3] = c[0]; col[j*3+1] = c[1]; col[j*3+2] = c[2]; }
    } else {
      const bd = px.binds[k]; if (!bd) return;
      const m = bd.tri.length; segW = new Uint8Array(m);
      for (let i = 0; i < m; i++) { const t3 = bd.tri[i];
        const v = bd.bary[i*3] * cv[tr[t3*3]] + bd.bary[i*3+1] * cv[tr[t3*3+1]] + bd.bary[i*3+2] * cv[tr[t3*3+2]];
        segW[i] = segOf(v); counts[segW[i]]++; }
      for (let j = 0; j < n; j++) { const c = cols[segW[bd.map[j]]]; col[j*3] = c[0]; col[j*3+1] = c[1]; col[j*3+2] = c[2]; }
    }
    const og = new T.BufferGeometry();
    for (const a of ['position', 'skinIndex', 'skinWeight']) if (g.attributes[a]) og.setAttribute(a, g.attributes[a]);
    if (g.index) og.setIndex(g.index); og.setAttribute('color', new T.BufferAttribute(col, 3));
    og.boundingSphere = g.boundingSphere; og.boundingBox = g.boundingBox;
    const o = t.isSkinnedMesh ? new T.SkinnedMesh(og, fcMat) : new T.Mesh(og, fcMat);
    if (t.isSkinnedMesh) o.bind(t.skeleton, t.bindMatrix);
    o.position.copy(t.position); o.quaternion.copy(t.quaternion); o.scale.copy(t.scale);
    o.frustumCulled = false; o.renderOrder = 4; o.userData.overlay = true; o.name = 'Fit check';
    t.parent.add(o); e.fcOverlay.push(o);
  });
  e.fcFor = FC.mode; e.fcMesh = e.mesh; e.fcCounts = counts;
  console.info(`Fit check ${FC.mode}: ${(performance.now() - fcT0).toFixed(1)} ms (${rustCoreOn() ? 'Rust' : 'JS'})`);
}
function fitCheckSync(force) {
  const tg = FC.mode !== 'off' ? fitCheckTarget() : null;
  for (const e of S.equipped.values()) {
    const want = !!tg && tg === e && !K && !S.fitting;
    if (!want) { if (e.fcOverlay) fitCheckClear(e); continue; }
    if (force || e.fcFor !== FC.mode || e.fcMesh !== e.mesh) { try { fitCheckApply(e); } catch (err) { console.warn('fit check failed', err); } }
  }
  renderFitCheckUI();
}
function setFitCheck(mode) {
  if (mode !== 'off' && !fitCheckTarget()) { toast('Select a fitted garment in Layers to check it.'); return; }
  FC.mode = FC.mode === mode ? 'off' : mode;
  for (const e of S.equipped.values()) e.fcFor = null;
  fitCheckSync();
}
// icon state, flyout chips and the heat bar above the icon
function renderFitCheckUI() {
  const vt = $('#vtFit'), bar = $('#fcBar'); if (!vt || !bar) return;
  const any = [...S.equipped.values()].some(e => e.def.custom && e.proxy && !isAcc(e));
  vt.hidden = !any;
  if (!any && FC.mode !== 'off') { FC.mode = 'off'; for (const e of S.equipped.values()) fitCheckClear(e); }
  vt.querySelectorAll('[data-fcmode]').forEach(b => b.classList.toggle('on', b.dataset.fcmode === FC.mode));
  vt.querySelector('.vt-btn').classList.toggle('on', FC.mode !== 'off');
  const e = FC.mode !== 'off' ? fitCheckTarget() : null, V = FC_VIEWS[FC.mode];
  if (!any || !e || !V || K || S.fitting) { bar.hidden = true; return; }
  const total = (e.fcCounts || []).reduce((a, b) => a + b, 0) || 1, nm = e.def.name.replace(/[<&]/g, '');
  bar.innerHTML = `<div class="fc-bar-head" title="${V.name}: ${nm}">${V.short}</div>` + V.segs.map((s, k) => {
    const pc = e.fcCounts ? Math.round(100 * e.fcCounts[k] / total) : 0;
    return `<div class="fc-seg" style="--c:${s.c}" tabindex="0" aria-label="${s.tip.replace(/\.$/, '')}. ${pc}% of ${nm}."><span>${pc ? pc + '%' : ''}</span>
      <div class="fc-tt"><b>${s.l}</b> · ${pc}% of the garment<br>${s.tip.replace(/\.$/, '')}.${k === 0 ? `<br><i>${V.note}</i>` : ''}</div></div>`; }).join('');
  bar.hidden = false;
}

