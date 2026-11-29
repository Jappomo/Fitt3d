/* ---------- the solver ---------- */
function clBuild() {
  const e = K.e, Wt = clothWeights(e), o = {};
  return K.parts.map((p, k) => {
    const m = p.wd.m, st = p.wd.w.start, nb = p.wd.w.nbr, w = Wt[k], R = p.wd.W.slice();
    const E = [], B = [], seen = new Set(), im = new Float32Array(m), free = [], d0 = new Float32Array(m).fill(NaN);
    for (let i = 0; i < m; i++) if (w[i] > 0.001) { im[i] = 1; free.push(i); if (lqSkin(R[i*3], R[i*3+1], R[i*3+2], o)) d0[i] = o.d; }
    if (!free.length) return null;
    const isNb = (i, j) => { for (let s = st[i]; s < st[i+1]; s++) if (nb[s] === j) return true; return false; };
    for (let i = 0; i < m; i++) for (let q = st[i]; q < st[i+1]; q++) {
      const j = nb[q]; if (j > i && (im[i] || im[j])) E.push(i, j);
      // bending: points two edges apart that share no edge
      for (let r = st[j]; r < st[j+1]; r++) { const c = nb[r]; if (c <= i || !(im[i] || im[c]) || isNb(i, c)) continue; const key = i * m + c; if (seen.has(key)) continue; seen.add(key); B.push(i, c); }
    }
    const len = (C, L) => { for (let q = 0, e2 = 0; q < C.length; q += 2, e2++) { const a = C[q] * 3, b = C[q+1] * 3; L[e2] = Math.hypot(R[a] - R[b], R[a+1] - R[b+1], R[a+2] - R[b+2]); } return L; };
    const Ei = Int32Array.from(E), Bi = Int32Array.from(B);
    return { p, k, m, w, R, X: R.slice(), Xp: R.slice(), E: Ei, EL: len(Ei, new Float32Array(Ei.length / 2)), B: Bi, BL: len(Bi, new Float32Array(Bi.length / 2)), im, free: Int32Array.from(free), d0, N: new Float32Array(m * 3) };
  }).filter(Boolean);
}
function clSolve(X, im, C, L, k) {
  for (let q = 0, e = 0; q < C.length; q += 2, e++) {
    const a = C[q] * 3, b = C[q+1] * 3, wa = im[C[q]], wb = im[C[q+1]], ws = wa + wb; if (!ws) continue;
    const dx = X[b] - X[a], dy = X[b+1] - X[a+1], dz = X[b+2] - X[a+2], l = Math.hypot(dx, dy, dz); if (l < 1e-9) continue;
    const c = (l - L[e]) / l * k / ws;
    X[a] += dx * c * wa; X[a+1] += dy * c * wa; X[a+2] += dz * c * wa;
    X[b] -= dx * c * wb; X[b+1] -= dy * c * wb; X[b+2] -= dz * c * wb;
  }
}
function clNormals(s) {
  const X = s.X, N = s.N, tr = s.p.wd.w.tris; N.fill(0);
  for (let t = 0; t < tr.length; t += 3) {
    const a = tr[t] * 3, b = tr[t+1] * 3, c = tr[t+2] * 3;
    const ux = X[b] - X[a], uy = X[b+1] - X[a+1], uz = X[b+2] - X[a+2], vx = X[c] - X[a], vy = X[c+1] - X[a+1], vz = X[c+2] - X[a+2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, b, c]) { N[q] += nx; N[q+1] += ny; N[q+2] += nz; }
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i+1], N[i+2]) || 1; N[i] /= l; N[i+1] /= l; N[i+2] /= l; }
}
function clStep() {
  const P = clothOf(K.e).p, sub = 2, dt = 1 / 60 / sub, its = Math.max(1, Math.round(P.iters)), o = {};
  const g = 9.81 * P.gravity / 100, gd = clNorm(P.gDir), wd = clNorm(P.wDir), turb = P.turb / 100;
  const ks = 0.05 + 0.95 * (P.stretch / 100) ** 1.5, kb = 0.9 * (P.bend / 100) ** 2;
  const damp = Math.exp(-(0.3 + P.damping / 100 * 8) * dt), mass = 0.25 + P.weight / 100 * 2.75, cd = P.drag / 100 * 3 / mass;
  const fr = P.friction / 100, floor = P.thick / 1000 + cageExtra(), maxD = P.maxDist / 100;
  CL.t += 1 / 60; const t = CL.t;
  for (const s of CL.parts) {
    const { X, Xp, R, N, im, w, free, d0 } = s;
    clNormals(s);
    for (let n = 0; n < sub; n++) {
      for (let f = 0; f < free.length; f++) {
        const i = free[f], q = i * 3;
        const vx = (X[q] - Xp[q]) * damp, vy = (X[q+1] - Xp[q+1]) * damp, vz = (X[q+2] - Xp[q+2]) * damp;
        Xp[q] = X[q]; Xp[q+1] = X[q+1]; Xp[q+2] = X[q+2];
        let ax = gd[0] * g, ay = gd[1] * g, az = gd[2] * g;
        if (cd > 0) {
          const gust = turb ? Math.sin(t * 2.1 + X[q] * 3 + X[q+1] * 2) * 0.6 + Math.sin(t * 3.7 - X[q+2] * 4 + X[q+1] * 3) * 0.4 : 0;
          const ws = Math.max(0, P.wind * (1 + turb * gust));
          const rx = wd[0] * ws - vx / dt, ry = wd[1] * ws - vy / dt, rz = wd[2] * ws - vz / dt;   // air moving past the fabric
          const nx = N[q], ny = N[q+1], nz = N[q+2], rn = rx * nx + ry * ny + rz * nz;
          ax += cd * (rn * nx * 0.9 + rx * 0.1); ay += cd * (rn * ny * 0.9 + ry * 0.1); az += cd * (rn * nz * 0.9 + rz * 0.1);
        }
        X[q] += vx + ax * dt * dt; X[q+1] += vy + ay * dt * dt; X[q+2] += vz + az * dt * dt;
      }
      for (let it = 0; it < its; it++) { clSolve(X, im, s.E, s.EL, ks); if (kb > 0.001) clSolve(X, im, s.B, s.BL, kb); }
      for (let f = 0; f < free.length; f++) {
        const i = free[f], q = i * 3;
        // tether: at most Max distance x mask away from the fitted shape
        const lim = w[i] * maxD, dx = X[q] - R[q], dy = X[q+1] - R[q+1], dz = X[q+2] - R[q+2], dl = Math.hypot(dx, dy, dz);
        if (dl > lim) { const s2 = lim / dl; X[q] = R[q] + dx * s2; X[q+1] = R[q+1] + dy * s2; X[q+2] = R[q+2] + dz * s2; }
        // body: keep the thickness (or the distance the point already had, if it was closer)
        if (Number.isNaN(d0[i]) || !lqSkin(X[q], X[q+1], X[q+2], o)) continue;
        const fl = Math.min(d0[i], floor); if (o.d >= fl) continue;
        const push = fl - o.d; X[q] += o.nx * push; X[q+1] += o.ny * push; X[q+2] += o.nz * push;
        if (fr > 0) { const ux = X[q] - Xp[q], uy = X[q+1] - Xp[q+1], uz = X[q+2] - Xp[q+2], un = ux * o.nx + uy * o.ny + uz * o.nz;
          Xp[q] += (ux - o.nx * un) * fr; Xp[q+1] += (uy - o.ny * un) * fr; Xp[q+2] += (uz - o.nz * un) * fr; }
      }
    }
  }
  clWrite();
}
/* show the solver state on the cage (and through it on the garment) */
function clWrite(back) {
  for (const s of CL.parts) {
    const W = s.p.wd.W, src = back ? s.R : s.X;
    for (let i = 0; i < s.m; i++) { const q = i * 3, dx = src[q] - W[q], dy = src[q+1] - W[q+1], dz = src[q+2] - W[q+2]; if (dx || dy || dz) addDelta(s.p.wd, i, dx, dy, dz); }
    touch(s.p);
  }
}
function clPlay() {
  if (!K || !K.clothMode || CL) return;
  if (!hasClothMask(K.e)) { toast('Paint where the fabric may move first (white), or use Top to hem.'); return; }
  const parts = clBuild(); if (!parts.length) return;
  CL = { parts, t: 0, raf: 0 }; showBlendPaint(false);
  const tick = () => { if (!K || !K.clothMode || !CL) return; const t0 = performance.now(); try { clStep(); } catch (err) { console.error(err); clStop(); return; } CL.ms = performance.now() - t0; CL.raf = requestAnimationFrame(tick); };
  CL.raf = requestAnimationFrame(tick);
  renderSculptBox(); status(`Simulating ${K.e.def.name}. Press Stop to go back to the fitted shape.`);
}
/* stop the preview and put every point back (quiet: leaving the mode, no mask view, no panel refresh) */
function clStop(quiet) {
  if (!CL) return;
  if (CL.raf) cancelAnimationFrame(CL.raf);
  try { if (K) clWrite(true); } catch (err) { console.error(err); }
  CL = null;
  if (quiet || !K) return;
  showBlendPaint(true); renderSculptBox(); status('Stopped. The garment is back to its fitted shape.');
}
function clRestart() { if (!CL) return; for (const s of CL.parts) { s.X.set(s.R); s.Xp.set(s.R); } CL.t = 0; clWrite(); }

