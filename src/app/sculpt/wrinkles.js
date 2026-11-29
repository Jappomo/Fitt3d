/* ---------- Wrinkle lines (experimental, Settings > Experimental > Wrinkle lines) ----------
   Draw lines on the cage; each belongs to one of three sets, and every set has its own Pinch, Width and Integrity.
   - Pinch (mm): positive raises a fold with soft valleys either side, negative cuts a crease; the fabric also gathers a
     little toward the line. Wrinkles taper toward the ends of the line.
   - Width (cm): how wide the fold is.
   - Integrity (%): resistance to flattening. Where a wrinkle would push the garment into the skin, 100% keeps it whole,
     lower values let it flatten against the body.
   The result is computed on the garment surface (finer than the cage) and baked as its own layer, like Sculpt:
   e.wrk = { sets: [{ pinch, width, integ }] x3, lines: [{ set, p: [x, y, z, ...] in cage bind space }] } is what is saved,
   e.wrkD (bind-space offsets per garment target) and e.wrkN (normal changes) are rebuilt from it after every fit and edit,
   and deformFromProxy adds them on top of the cage result, so they follow refits, Ease, layers and the pose. */
const WRK_COL = ['#ff6b57', '#ffc93c', '#4cc3ff'];
const WRK_SETS = () => [{ pinch: 10, width: 2.5, integ: 50 }, { pinch: 6, width: 1.5, integ: 70 }, { pinch: -5, width: 1, integ: 90 }];
const WRK_TIPS = {
  draw: 'Draw on the cage to add a wrinkle line to the active set. Right click a line to remove it. Ctrl Z undoes the last change.',
  pinch: 'How deep the wrinkle is, in mm. Positive raises a fold with soft valleys either side; negative cuts a crease into the fabric.',
  width: 'How wide the fold is, in cm. Very narrow wrinkles need a garment with enough detail to show them.',
  integ: 'Resistance to flattening. Where the wrinkle would push the garment into the skin, 100% keeps it whole, lower values let it flatten against the body.',
  clearSet: 'Removes every line of the active set.',
  clearAll: 'Removes all wrinkle lines from this garment.'
};
const wrkOn = e => !!e && !!e.proxy && !isAcc(e) && !e.proxy.acc;
const wrkClone = W => W ? { sets: W.sets.map(s => ({ ...s })), lines: W.lines.map(l => ({ set: l.set, p: l.p.slice() })) } : null;
function wrkEnsure(e) { if (!e.wrk || !Array.isArray(e.wrk.sets) || e.wrk.sets.length !== 3) e.wrk = { sets: WRK_SETS(), lines: (e.wrk && e.wrk.lines) || [] }; return e.wrk; }
/* cage point conversions around the nearest cage vertex (affine, exact for that vertex's skinning) */
function wrkCageFrame(e, mats) {
  const wd = worldData(e.proxy.mesh, mats), hb = buildHash(wd.bind, wd.m, Math.max(0.01, e.proxy.size * (S.B.unit || 1))), hw = buildHash(wd.W, wd.m, Math.max(0.01, e.proxy.size));
  const L = new Float32Array(wd.m * 9), M3 = new T.Matrix3();
  for (let i = 0; i < wd.m; i++) { M3.fromArray(wd.Ai, i * 9).invert(); L.set(M3.elements, i * 9); }
  return {
    wd,
    toWorld(x, y, z, out) { const c = hb.nearest(x, y, z); if (c < 0) { out[0] = x; out[1] = y; out[2] = z; return; } const o = c * 9, dx = x - wd.bind[c*3], dy = y - wd.bind[c*3+1], dz = z - wd.bind[c*3+2];
      out[0] = wd.W[c*3] + L[o]*dx + L[o+3]*dy + L[o+6]*dz; out[1] = wd.W[c*3+1] + L[o+1]*dx + L[o+4]*dy + L[o+7]*dz; out[2] = wd.W[c*3+2] + L[o+2]*dx + L[o+5]*dy + L[o+8]*dz; },
    toBind(x, y, z, out) { const c = hw.nearest(x, y, z); if (c < 0) { out[0] = x; out[1] = y; out[2] = z; return; } const o = c * 9, A = wd.Ai, dx = x - wd.W[c*3], dy = y - wd.W[c*3+1], dz = z - wd.W[c*3+2];
      out[0] = wd.bind[c*3] + A[o]*dx + A[o+3]*dy + A[o+6]*dz; out[1] = wd.bind[c*3+1] + A[o+1]*dx + A[o+4]*dy + A[o+7]*dz; out[2] = wd.bind[c*3+2] + A[o+2]*dx + A[o+5]*dy + A[o+8]*dz; }
  };
}
/* area-weighted normals of a welded world mesh */
function wrkNormals(W, tris, m) {
  const N = new Float32Array(m * 3);
  for (let t = 0; t < tris.length; t += 3) { const a = tris[t], b = tris[t+1], c = tris[t+2];
    const ux = W[b*3]-W[a*3], uy = W[b*3+1]-W[a*3+1], uz = W[b*3+2]-W[a*3+2], vx = W[c*3]-W[a*3], vy = W[c*3+1]-W[a*3+1], vz = W[c*3+2]-W[a*3+2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx; for (const q of [a, b, c]) { N[q*3] += nx; N[q*3+1] += ny; N[q*3+2] += nz; } }
  for (let i = 0; i < m; i++) { const l = Math.hypot(N[i*3], N[i*3+1], N[i*3+2]) || 1; N[i*3] /= l; N[i*3+1] /= l; N[i*3+2] /= l; }
  return N;
}
/* rebuild e.wrkD / e.wrkN from e.wrk (rest pose, world space, then back to bind space) */
function wrkCompute(e) {
  if (!wrkOn(e)) return;
  const W0 = e.wrk, lines = W0 && W0.lines.filter(l => l.p.length >= 6);
  e.wrkD = null; e.wrkN = null;
  if (!lines || !lines.length) { deformFromProxy(e); return; }
  const snap = snapBones(); restPose();
  deformFromProxy(e);   // the garment without wrinkles
  const mats = currentMats(), body = bodyRest(), cf = wrkCageFrame(e, mats), tmp = [0, 0, 0];
  // lines in world space, as segments with their running length (for the taper)
  const L = lines.map(l => { const set = W0.sets[l.set] || W0.sets[0], n = l.p.length / 3, P = new Float32Array(n * 3), cum = new Float32Array(n);
    for (let i = 0; i < n; i++) { cf.toWorld(l.p[i*3], l.p[i*3+1], l.p[i*3+2], tmp); P.set(tmp, i * 3); if (i) cum[i] = cum[i-1] + Math.hypot(P[i*3]-P[i*3-3], P[i*3+1]-P[i*3-2], P[i*3+2]-P[i*3-1]); }
    const w = Math.max(0.002, set.width / 100), reach = w * 3; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, P[i*3]); x1 = Math.max(x1, P[i*3]); y0 = Math.min(y0, P[i*3+1]); y1 = Math.max(y1, P[i*3+1]); z0 = Math.min(z0, P[i*3+2]); z1 = Math.max(z1, P[i*3+2]); }
    return { P, n, cum, len: cum[n-1], w, reach, pinch: set.pinch / 1000, integ: Math.max(0, Math.min(1, set.integ / 100)), box: [x0 - reach, y0 - reach, z0 - reach, x1 + reach, y1 + reach, z1 + reach] }; });
  const floor = 0.002;
  e.wrkD = []; e.wrkN = [];
  targetsOf(e).forEach((t, k) => {
    const gw = worldData(t, mats), m = gw.m, X = gw.W, N = wrkNormals(X, gw.w.tris, m), D = new Float32Array(m * 3), Ws = new Float32Array(m), Is = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      const x = X[i*3], y = X[i*3+1], z = X[i*3+2], nx = N[i*3], ny = N[i*3+1], nz = N[i*3+2];
      for (const l of L) {
        const b = l.box; if (x < b[0] || y < b[1] || z < b[2] || x > b[3] || y > b[4] || z > b[5]) continue;
        let best = Infinity, cx = 0, cy = 0, cz = 0, s = 0;
        for (let q = 0; q < l.n - 1; q++) { const ax = l.P[q*3], ay = l.P[q*3+1], az = l.P[q*3+2], ex = l.P[q*3+3] - ax, ey = l.P[q*3+4] - ay, ez = l.P[q*3+5] - az;
          const ee = ex*ex + ey*ey + ez*ez || 1e-12, f = Math.max(0, Math.min(1, ((x-ax)*ex + (y-ay)*ey + (z-az)*ez) / ee)), px = ax + ex*f, py = ay + ey*f, pz = az + ez*f, d2 = (x-px)**2 + (y-py)**2 + (z-pz)**2;
          if (d2 < best) { best = d2; cx = px; cy = py; cz = pz; s = l.cum[q] + (l.cum[q+1] - l.cum[q]) * f; } }
        // the line lies on the cage, the garment sits off it: measure across the surface, not through the gap
        const gx = cx - x, gy = cy - y, gz = cz - z, gn = gx*nx + gy*ny + gz*nz; if (Math.abs(gn) > 0.05) continue;   // other side of the garment
        const r = Math.hypot(gx - nx*gn, gy - ny*gn, gz - nz*gn); if (r > l.reach) continue;
        // taper toward both ends (over a quarter of the line, at most three widths)
        const fade = Math.min(l.len * 0.25, l.w * 3) || 1e-6, te = Math.max(0, Math.min(1, Math.min(s, l.len - s) / fade)), tau = te * te * (3 - 2 * te);
        if (!tau) continue;
        const u = r / l.w, g = Math.exp(-u * u), h = l.pinch * tau * (1 - 2 * u * u) * g;   // fold (or crease) with valleys either side
        let tx = cx - x, ty = cy - y, tz = cz - z; const tn = tx*nx + ty*ny + tz*nz; tx -= nx*tn; ty -= ny*tn; tz -= nz*tn;
        const tl = Math.hypot(tx, ty, tz), gather = tl > 1e-6 ? Math.min(r, Math.abs(l.pinch) * 0.6 * tau * u * Math.exp(0.5 - u * u)) / tl : 0;   // the fabric gathers toward the line
        D[i*3] += nx * h + tx * gather; D[i*3+1] += ny * h + ty * gather; D[i*3+2] += nz * h + tz * gather;
        const a = Math.abs(h) + 1e-9; Ws[i] += a; Is[i] += a * l.integ;
      }
    }
    // Integrity: where the wrinkle would take the garment into the skin, let it flatten by (1 - integrity)
    for (let i = 0; i < m; i++) {
      if (!Ws[i]) continue; const x = X[i*3] + D[i*3], y = X[i*3+1] + D[i*3+1], z = X[i*3+2] + D[i*3+2];
      let b = body.fine.nearest(x, y, z); if (b < 0) continue;
      const bx = body.NB[b*3], by = body.NB[b*3+1], bz = body.NB[b*3+2], d = (x - body.PB[b*3]) * bx + (y - body.PB[b*3+1]) * by + (z - body.PB[b*3+2]) * bz;
      if (d >= floor) continue;
      const inward = Math.max(0, -(D[i*3]*bx + D[i*3+1]*by + D[i*3+2]*bz)), c = Math.min(inward, floor - d) * (1 - Is[i] / Ws[i]);
      D[i*3] += bx * c; D[i*3+1] += by * c; D[i*3+2] += bz * c;
    }
    // small separate pieces (buckles, studs, loops) take their average move and stay rigid
    { const par = new Int32Array(m).map((_, i) => i), f = q => { while (par[q] !== q) q = par[q] = par[par[q]]; return q; }, tr = gw.w.tris;
      for (let q = 0; q < tr.length; q += 3) { const a = f(tr[q]), b = f(tr[q+1]), c = f(tr[q+2]); par[b] = a; par[f(c)] = a; }
      const cnt = new Map(); for (let i = 0; i < m; i++) { const r = f(i); cnt.set(r, (cnt.get(r) || 0) + 1); }
      const big = Math.max(...cnt.values()), acc = new Map();
      for (let i = 0; i < m; i++) { const r = f(i); if (cnt.get(r) >= Math.max(40, big * 0.05)) continue; const a = acc.get(r) || [0, 0, 0]; a[0] += D[i*3]; a[1] += D[i*3+1]; a[2] += D[i*3+2]; acc.set(r, a); }
      for (let i = 0; i < m; i++) { const a = acc.get(f(i)); if (!a) continue; const c = cnt.get(f(i)); D[i*3] = a[0] / c; D[i*3+1] = a[1] / c; D[i*3+2] = a[2] / c; } }
    // shading: how the normals change, from the welded surface before and after
    const X2 = X.slice(); for (let q = 0; q < X2.length; q++) X2[q] += D[q];
    const N2 = wrkNormals(X2, gw.w.tris, m);
    // back to bind space, per original vertex
    const pa = t.geometry.attributes.position, out = new Float32Array(pa.array.length), on = new Float32Array(pa.array.length), A = gw.Ai, map = gw.w.map;
    for (let j = 0; j < map.length; j++) { const i = map[j], o = i * 9;
      const x = D[i*3], y = D[i*3+1], z = D[i*3+2], ax = N2[i*3] - N[i*3], ay = N2[i*3+1] - N[i*3+1], az = N2[i*3+2] - N[i*3+2];
      out[j*3] = A[o]*x + A[o+3]*y + A[o+6]*z; out[j*3+1] = A[o+1]*x + A[o+4]*y + A[o+7]*z; out[j*3+2] = A[o+2]*x + A[o+5]*y + A[o+8]*z;
      on[j*3] = A[o]*ax + A[o+3]*ay + A[o+6]*az; on[j*3+1] = A[o+1]*ax + A[o+4]*ay + A[o+7]*az; on[j*3+2] = A[o+2]*ax + A[o+5]*ay + A[o+8]*az; }
    e.wrkD.push(out); e.wrkN.push(on);
  });
  restoreBones(snap);
  deformFromProxy(e);
}
/* after every (re)fit, from captureFit */
function wrkReapply(e) { e.wrkD = null; e.wrkN = null; if (e.wrk && e.wrk.lines && e.wrk.lines.length && wrkOn(e)) wrkCompute(e); }
/* deformFromProxy hook: add the wrinkle layer to one target's positions and normals */
function wrkAdd(e, k, pa, na) {
  const d = e.wrkD && e.wrkD[k]; if (!d || d.length !== pa.array.length) return;
  const a = pa.array; for (let i = 0; i < a.length; i++) a[i] += d[i];
  const dn = e.wrkN && e.wrkN[k]; if (!na || !dn || dn.length !== na.array.length) return;
  const n = na.array; for (let i = 0; i < n.length; i += 3) { const x = n[i] + dn[i], y = n[i+1] + dn[i+1], z = n[i+2] + dn[i+2], l = Math.hypot(x, y, z) || 1; n[i] = x / l; n[i+1] = y / l; n[i+2] = z / l; }
}
/* ---------- the drawing session (inside the sculpt session K) ---------- */
function startWrinkles() {
  const e = S.equipped.get(S.selected); if (!wrkOn(e) || !SETTINGS.exp.wrinkles) return;
  startSculpt(); if (!K) return;
  K.wrinkleMode = true; K.session.wrk = wrkClone(e.wrk); K.session.wrkD = e.wrkD; K.session.wrkN = e.wrkN;
  wrkEnsure(e); K.wrkSet = K.wrkSet || 0; K.wrkUndo = []; K.wrkRedo = [];
  wrkShow(); renderSculptBox();
  status(`Wrinkle lines on ${e.def.name}. Draw on the cage; right click a line to remove it.`);
}
function wrkShow() {
  wrkHide(); if (!K || !K.wrinkleMode) return;
  const e = K.e, g = new T.Group(); g.name = 'wrinkle lines'; g.renderOrder = 25;
  const cf = wrkCageFrame(e, K.mats), tmp = [0, 0, 0];
  for (const l of e.wrk.lines) { const n = l.p.length / 3, P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { cf.toWorld(l.p[i*3], l.p[i*3+1], l.p[i*3+2], tmp); P.set(tmp, i * 3); }
    g.add(wrkLineObj(P, l.set)); }
  K.wrkGroup = g; scene.add(g);
}
function wrkLineObj(P, set) {
  const n = P.length / 3, pts = []; for (let i = 0; i < n; i++) pts.push(new T.Vector3(P[i*3], P[i*3+1], P[i*3+2]));
  if (pts.length === 1) pts.push(pts[0].clone().addScalar(1e-4));
  const geo = new T.TubeGeometry(new T.CatmullRomCurve3(pts, false, 'centripetal'), Math.max(2, n * 2), 0.0022, 6, false);
  const ln = new T.Mesh(geo, new T.MeshBasicMaterial({ color: WRK_COL[set] || WRK_COL[0], depthTest: false, transparent: true, opacity: 0.95 })); ln.renderOrder = 25; ln.frustumCulled = false; return ln;
}
function wrkHide() { if (K && K.wrkGroup) { K.wrkGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); K.wrkGroup.removeFromParent(); K.wrkGroup = null; } }
function wrkPush() { K.wrkUndo.push(wrkClone(K.e.wrk)); if (K.wrkUndo.length > 40) K.wrkUndo.shift(); K.wrkRedo = []; }
function wrkDown(h, erase) {
  const e = K.e;
  if (erase) {   // remove the line nearest to the click (within a few cm)
    const cf = wrkCageFrame(e, K.mats), tmp = [0, 0, 0]; let best = -1, bd = Infinity;
    e.wrk.lines.forEach((l, li) => { for (let i = 0; i < l.p.length; i += 3) { cf.toWorld(l.p[i], l.p[i+1], l.p[i+2], tmp); const d = Math.hypot(tmp[0] - h.point.x, tmp[1] - h.point.y, tmp[2] - h.point.z); if (d < bd) { bd = d; best = li; } } });
    const set = e.wrk.sets[best >= 0 ? e.wrk.lines[best].set : 0];
    if (best >= 0 && bd < Math.max(0.025, set.width / 100 * 1.5)) { wrkPush(); e.wrk.lines.splice(best, 1); wrkShow(); wrkCompute(e); renderSculptBox(); status('Removed a wrinkle line'); }
    return;
  }
  K.wrkDraw = { pts: [h.point.clone()], obj: null };
}
function wrkMove(h) {
  const dr = K.wrkDraw; if (!dr || !h) return;
  const last = dr.pts[dr.pts.length - 1]; if (h.point.distanceTo(last) < 0.006) return;
  dr.pts.push(h.point.clone());
  const P = new Float32Array(dr.pts.length * 3); dr.pts.forEach((p, i) => P.set([p.x, p.y, p.z], i * 3));
  if (dr.obj) { dr.obj.geometry.dispose(); dr.obj.material.dispose(); dr.obj.removeFromParent(); }
  dr.obj = wrkLineObj(P, K.wrkSet); (K.wrkGroup || scene).add(dr.obj);
}
function wrkUp() {
  const dr = K.wrkDraw; K.wrkDraw = null; if (!dr) return;
  if (dr.obj) { dr.obj.geometry.dispose(); dr.obj.material.dispose(); dr.obj.removeFromParent(); }
  let len = 0; for (let i = 1; i < dr.pts.length; i++) len += dr.pts[i].distanceTo(dr.pts[i-1]);
  if (dr.pts.length < 2 || len < 0.015) { status('Draw a longer line (at least 1.5 cm).'); return; }
  const e = K.e, cf = wrkCageFrame(e, K.mats), tmp = [0, 0, 0], p = [];
  for (const q of dr.pts) { cf.toBind(q.x, q.y, q.z, tmp); p.push(+tmp[0].toFixed(5), +tmp[1].toFixed(5), +tmp[2].toFixed(5)); }
  wrkPush(); e.wrk.lines.push({ set: K.wrkSet, p });
  wrkShow(); wrkCompute(e); renderSculptBox();
  status(`Wrinkle line added to set ${K.wrkSet + 1} (${(len * 100).toFixed(0)} cm)`);
}
function wrkUndoStep(redo) {
  const from = redo ? K.wrkRedo : K.wrkUndo, to = redo ? K.wrkUndo : K.wrkRedo;
  if (!from.length) { toast(redo ? 'Nothing to redo.' : 'Nothing to undo.'); return; }
  to.push(wrkClone(K.e.wrk)); K.e.wrk = from.pop(); wrkShow(); wrkCompute(K.e); renderSculptBox(); status(redo ? 'Redid wrinkle change' : 'Undid wrinkle change');
}
function wrinklePanelHTML(e, nm) {
  const W = wrkEnsure(e), a = K.wrkSet || 0, s = W.sets[a], cnt = i => W.lines.filter(l => l.set === i).length;
  return `<div class="mode-bar"><span>Wrinkle lines</span><b>${nm}</b><span class="exp-tag">Experimental</span></div>
    <p class="note">${WRK_TIPS.draw}</p>
    <div class="row-l"><span class="lbl">Set</span><div class="mb-seg" role="group" aria-label="Wrinkle set">${[0, 1, 2].map(i => `<button type="button" data-wset="${i}" aria-pressed="${i === a}"><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${WRK_COL[i]};margin-right:6px"></i>${i + 1}<span style="opacity:.6;margin-left:4px">${cnt(i)}</span></button>`).join('')}</div></div>
    <div class="sliders">
      ${pSlider('wPinch', 'Pinch', WRK_TIPS.pinch, -15, 15, 0.5, s.pinch, `${s.pinch > 0 ? '+' : ''}${s.pinch} mm`, 'data-wk="pinch"')}
      ${pSlider('wWidth', 'Width', WRK_TIPS.width, 0.4, 8, 0.1, s.width, `${s.width.toFixed(1)} cm`, 'data-wk="width"')}
      ${pSlider('wInteg', 'Integrity', WRK_TIPS.integ, 0, 100, 1, s.integ, `${Math.round(s.integ)}%`, 'data-wk="integ"')}
    </div>
    <div class="pg-btns">
      ${pBtn('sUndo', 'Undo', P_IC.undo)}${pBtn('wClearSet', 'Clear set', P_IC.reset, WRK_TIPS.clearSet, !cnt(a))}${pBtn('wClearAll', 'Clear all', P_IC.reset, WRK_TIPS.clearAll, !W.lines.length)}
    </div>
    <div class="done-row"><button class="btn" type="button" id="sCancel">Cancel</button><button class="btn primary" type="button" id="sDone">Done</button></div>`;
}
const WK_FMT = { pinch: v => `${v > 0 ? '+' : ''}${v} mm`, width: v => `${(+v).toFixed(1)} cm`, integ: v => `${Math.round(v)}%` };
let wrkLive = 0;
$('#sculptBox').addEventListener('click', ev => {
  const t = ev.target.closest('button'); if (!t) return;
  if (t.id === 'gWrinkle') { startWrinkles(); return; }
  if (!K || !K.wrinkleMode) return;
  if (t.dataset.wset !== undefined) { K.wrkSet = +t.dataset.wset; renderSculptBox(); return; }
  if (t.id === 'wClearSet' || t.id === 'wClearAll') { const e = K.e; wrkPush(); e.wrk.lines = t.id === 'wClearAll' ? [] : e.wrk.lines.filter(l => l.set !== K.wrkSet); wrkShow(); wrkCompute(e); renderSculptBox(); status(t.id === 'wClearAll' ? 'Removed all wrinkle lines' : `Cleared set ${K.wrkSet + 1}`); }
});
$('#sculptBox').addEventListener('input', ev => {
  const k = ev.target.dataset.wk; if (!k || !K || !K.wrinkleMode) return;
  const v = +ev.target.value, o = $('#bo-' + ev.target.id.slice(3)); if (o) o.textContent = WK_FMT[k](v);
  K.e.wrk.sets[K.wrkSet][k] = v; cancelAnimationFrame(wrkLive); wrkLive = requestAnimationFrame(() => wrkCompute(K.e));
});
$('#sculptBox').addEventListener('change', ev => {
  const k = ev.target.dataset.wk; if (!k || !K || !K.wrinkleMode) return;
  cancelAnimationFrame(wrkLive); wrkCompute(K.e);
});
