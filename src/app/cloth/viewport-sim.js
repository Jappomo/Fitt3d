/* ---------- Run simulation in the viewport (toolbar button, with Cloth dynamics on) ----------
   Every garment with a painted cloth mask is simulated live in the normal view, while poses and clips play:
   - each frame the fitted garment (its cage, or the garment itself without one) is skinned to the current pose;
     unpainted points simply follow it, painted points are simulated on top, at most Max distance x mask away from it;
   - the body is taken in the current pose too, so the fabric collides with the moving body;
   - the result is written back to bind space, so the normal skinning draws it, and the garment follows its cage.
   Same fabric, forces and limits as the Play preview in Cloth dynamics (e.cloth.p). Turning it off, or opening any
   editing mode, puts every garment back to its fitted shape. Nothing is saved: it is a preview. */
let VS = null;
const VS_IC = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4.5c2.2 0 2.2 1.6 4.4 1.6S10.6 4.5 12.8 4.5 15 6.1 16 6.1"/><path d="M4.5 6v6.2c0 1.8 1.2 3.3 3 3.8"/><path d="M15.5 7.4v4.8"/><path d="M10.5 10.5v6l4.5-3z" fill="currentColor" stroke="none"/></svg>';
function vsSync() {
  const el = $('#vtSim'); if (!el) return;
  el.hidden = !SETTINGS.exp.clothSim;
  const b = $('#vtSimBtn'); b.classList.toggle('on', !!VS); b.setAttribute('aria-pressed', String(!!VS));
  b.title = VS ? 'Stop the cloth simulation' : 'Run the cloth simulation in the viewport, with the current pose or clip';
}
/* skinned world positions (and inverse skin) of a welded target from given bind positions */
function vsSkin(t, base, w, mats, out) {
  const geo = t.geometry, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, m = w.m, W = out.W, Ai = out.Ai, A = new T.Matrix4(), ae = A.elements, M3 = new T.Matrix3();
  t.updateMatrixWorld(true);
  for (let i = 0; i < m; i++) {
    const j = w.rep[i], x = base[j*3], y = base[j*3+1], z = base[j*3+2];
    if (mats && si) { ae.fill(0); for (let k = 0; k < 4; k++) { const wt = comp(sw, j, k); if (!wt) continue; const e = mats[comp(si, j, k)]; for (let q = 0; q < 16; q++) ae[q] += wt * e[q]; } }
    else A.copy(t.matrixWorld);
    W[i*3] = ae[0]*x + ae[4]*y + ae[8]*z + ae[12]; W[i*3+1] = ae[1]*x + ae[5]*y + ae[9]*z + ae[13]; W[i*3+2] = ae[2]*x + ae[6]*y + ae[10]*z + ae[14];
    M3.setFromMatrix4(A).invert(); Ai.set(M3.elements, i * 9);
  }
}
function vsStart() {
  if (VS) return;
  if (S.fitting || S.sculpting || S.busy || !S.B) { toast('Finish the current edit first.'); return; }
  const list = [...S.equipped.values()].filter(e => !isAcc(e) && hasClothMask(e) && editTargetsOf(e).length);
  if (!list.length) { toast('No garment has a cloth mask yet. Open Cloth dynamics on a garment and paint where the fabric may move.'); return; }
  const mats = currentMats(), body0 = posedBody();
  const gs = [];
  for (const e of list) {
    const Wt = clothWeights(e), ts = editTargetsOf(e), P = clothOf(e).p;
    const parts = ts.map((t, k) => {
      const w = weldOf(t.geometry), m = w.m, wk = Wt[k], base = t.geometry.attributes.position.array.slice();
      if (!wk || wk.length !== m || !wk.some(x => x > 0.001)) return null;
      const sk = { W: new Float32Array(m * 3), Ai: new Float32Array(m * 9) }; vsSkin(t, base, w, mats, sk);
      const R = sk.W.slice(), st = w.start, nb = w.nbr, im = new Float32Array(m), free = [], E = [], Bd = [], seen = new Set();
      for (let i = 0; i < m; i++) if (wk[i] > 0.001) { im[i] = 1; free.push(i); }
      const isNb = (i, j) => { for (let s = st[i]; s < st[i+1]; s++) if (nb[s] === j) return true; return false; };
      for (let i = 0; i < m; i++) for (let q = st[i]; q < st[i+1]; q++) { const j = nb[q]; if (j > i && (im[i] || im[j])) E.push(i, j);
        for (let r = st[j]; r < st[j+1]; r++) { const c = nb[r]; if (c <= i || !(im[i] || im[c]) || isNb(i, c)) continue; const key = i * m + c; if (seen.has(key)) continue; seen.add(key); Bd.push(i, c); } }
      const len = (C, L) => { for (let q = 0, e2 = 0; q < C.length; q += 2, e2++) { const a = C[q] * 3, b = C[q+1] * 3; L[e2] = Math.hypot(R[a] - R[b], R[a+1] - R[b+1], R[a+2] - R[b+2]); } return L; };
      // the distance every painted point keeps from the skin (its fitted distance, or the thickness if that is less)
      const d0 = new Float32Array(m).fill(NaN), hb = buildHash(body0.PB, S.B.n, 0.025);
      for (const i of free) { const b = hb.nearest(R[i*3], R[i*3+1], R[i*3+2]); if (b >= 0) d0[i] = (R[i*3] - body0.PB[b*3]) * body0.NB[b*3] + (R[i*3+1] - body0.PB[b*3+1]) * body0.NB[b*3+1] + (R[i*3+2] - body0.PB[b*3+2]) * body0.NB[b*3+2]; }
      const Ei = Int32Array.from(E), Bi = Int32Array.from(Bd);
      return { t, k, w, m, wk, base, sk, R, X: R.slice(), Xp: R.slice(), im, free: Int32Array.from(free), E: Ei, EL: len(Ei, new Float32Array(Ei.length / 2)), B: Bi, BL: len(Bi, new Float32Array(Bi.length / 2)), d0, N: new Float32Array(m * 3), out: base.slice() };
    }).filter(Boolean);
    if (parts.length) gs.push({ e, P, parts, cageExtra: e.proxy ? e.proxy.size * 0.15 : 0 });
  }
  if (!gs.length) { toast('No painted cloth area to simulate.'); return; }
  VS = { gs, t: 0, acc: 0, ms: 0 };
  vsSync(); status(`Simulating ${gs.map(g => g.e.def.name).join(', ')} in the viewport. Play a pose or clip to see it move.`);
}
function vsStop(quiet) {
  if (!VS) return;
  for (const g of VS.gs) { for (const s of g.parts) { const pa = s.t.geometry.attributes.position; if (pa.array.length === s.base.length) { pa.array.set(s.base); pa.needsUpdate = true; } }
    if (g.e.proxy) deformFromProxy(g.e); else editTargetsOf(g.e).forEach(t => t.geometry.computeVertexNormals()); }
  VS = null; vsSync(); if (!quiet) status('Simulation stopped. Garments are back to their fitted shape.');
}
/* one frame, from the render loop after the pose or clip has moved the skeleton */
function vsFrame(dt) {
  if (!VS) return;
  if (S.fitting || S.sculpting || S.measuring || S.exporting || S.accMode || S.zEditing || S.busy) { vsStop(true); return; }
  const t0 = performance.now(), mats = currentMats(), body = posedBody(), bh = buildHash(body.PB, S.B.n, 0.025);
  const steps = Math.max(1, Math.min(4, Math.round(Math.min(dt, 1 / 20) * 120))), h = Math.min(dt, 1 / 20) / steps;   // ~120 Hz substeps
  VS.t += dt;
  for (const g of VS.gs) {
    const P = g.P, its = Math.max(1, Math.round(P.iters)), gdir = clNorm(P.gDir), wdir = clNorm(P.wDir), turb = P.turb / 100;
    const gr = 9.81 * P.gravity / 100, ks = 0.05 + 0.95 * (P.stretch / 100) ** 1.5, kb = 0.9 * (P.bend / 100) ** 2;
    const damp = Math.exp(-(0.3 + P.damping / 100 * 8) * h), mass = 0.25 + P.weight / 100 * 2.75, cd = P.drag / 100 * 3 / mass;
    const fr = P.friction / 100, floor = P.thick / 1000 + g.cageExtra, maxD = P.maxDist / 100;
    for (const s of g.parts) {
      vsSkin(s.t, s.base, s.w, mats, s.sk);   // the fitted shape in this frame's pose
      const { X, Xp, im, free, wk, d0, N } = s, R = s.sk.W;
      for (let i = 0; i < s.m; i++) if (!im[i]) { X[i*3] = R[i*3]; X[i*3+1] = R[i*3+1]; X[i*3+2] = R[i*3+2]; Xp[i*3] = X[i*3]; Xp[i*3+1] = X[i*3+1]; Xp[i*3+2] = X[i*3+2]; }
      clNormals({ X, N, p: { wd: { w: s.w } } });
      for (let n = 0; n < steps; n++) {
        for (let f = 0; f < free.length; f++) { const i = free[f], q = i * 3;
          const vx = (X[q] - Xp[q]) * damp, vy = (X[q+1] - Xp[q+1]) * damp, vz = (X[q+2] - Xp[q+2]) * damp;
          Xp[q] = X[q]; Xp[q+1] = X[q+1]; Xp[q+2] = X[q+2];
          let ax = gdir[0] * gr, ay = gdir[1] * gr, az = gdir[2] * gr;
          if (cd > 0) { const gust = turb ? Math.sin(VS.t * 2.1 + X[q] * 3 + X[q+1] * 2) * 0.6 + Math.sin(VS.t * 3.7 - X[q+2] * 4 + X[q+1] * 3) * 0.4 : 0;
            const ws = Math.max(0, P.wind * (1 + turb * gust)), rx = wdir[0] * ws - vx / h, ry = wdir[1] * ws - vy / h, rz = wdir[2] * ws - vz / h;
            const nx = N[q], ny = N[q+1], nz = N[q+2], rn = rx * nx + ry * ny + rz * nz;
            ax += cd * (rn * nx * 0.9 + rx * 0.1); ay += cd * (rn * ny * 0.9 + ry * 0.1); az += cd * (rn * nz * 0.9 + rz * 0.1); }
          X[q] += vx + ax * h * h; X[q+1] += vy + ay * h * h; X[q+2] += vz + az * h * h; }
        for (let it = 0; it < its; it++) { clSolve(X, im, s.E, s.EL, ks); if (kb > 0.001) clSolve(X, im, s.B, s.BL, kb); }
        for (let f = 0; f < free.length; f++) { const i = free[f], q = i * 3;
          const lim = wk[i] * maxD, dx = X[q] - R[q], dy = X[q+1] - R[q+1], dz = X[q+2] - R[q+2], dl = Math.hypot(dx, dy, dz);
          if (dl > lim) { const k2 = lim / dl; X[q] = R[q] + dx * k2; X[q+1] = R[q+1] + dy * k2; X[q+2] = R[q+2] + dz * k2; }
          if (Number.isNaN(d0[i])) continue;
          const b = bh.nearest(X[q], X[q+1], X[q+2]); if (b < 0) continue;
          const bx = body.NB[b*3], by = body.NB[b*3+1], bz = body.NB[b*3+2], d = (X[q] - body.PB[b*3]) * bx + (X[q+1] - body.PB[b*3+1]) * by + (X[q+2] - body.PB[b*3+2]) * bz;
          const fl = Math.min(d0[i], floor); if (d >= fl) continue;
          const push = fl - d; X[q] += bx * push; X[q+1] += by * push; X[q+2] += bz * push;
          if (fr > 0) { const ux = X[q] - Xp[q], uy = X[q+1] - Xp[q+1], uz = X[q+2] - Xp[q+2], un = ux * bx + uy * by + uz * bz;
            Xp[q] += (ux - bx * un) * fr; Xp[q+1] += (uy - by * un) * fr; Xp[q+2] += (uz - bz * un) * fr; } }
      }
      // back to bind space: the fitted bind position plus the simulated offset, through the inverse skin
      const out = s.out, base = s.base, map = s.w.map, A = s.sk.Ai;
      for (let j = 0; j < map.length; j++) { const i = map[j]; if (!im[i]) { out[j*3] = base[j*3]; out[j*3+1] = base[j*3+1]; out[j*3+2] = base[j*3+2]; continue; }
        const o = i * 9, dx = X[i*3] - R[i*3], dy = X[i*3+1] - R[i*3+1], dz = X[i*3+2] - R[i*3+2];
        out[j*3] = base[j*3] + A[o]*dx + A[o+3]*dy + A[o+6]*dz; out[j*3+1] = base[j*3+1] + A[o+1]*dx + A[o+4]*dy + A[o+7]*dz; out[j*3+2] = base[j*3+2] + A[o+2]*dx + A[o+5]*dy + A[o+8]*dz; }
      const pa = s.t.geometry.attributes.position; pa.array.set(out); pa.needsUpdate = true;
    }
    if (g.e.proxy) deformFromProxy(g.e); else editTargetsOf(g.e).forEach(t => t.geometry.computeVertexNormals());
  }
  VS.ms = VS.ms * 0.9 + (performance.now() - t0) * 0.1;
}
$('#vtSimBtn').addEventListener('click', () => { if (VS) vsStop(); else vsStart(); });
vsSync();
