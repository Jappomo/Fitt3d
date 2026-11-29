/* ---------- isotropic remeshing (Botsch & Kobbelt) with a locked, resampled border ---------- */
function remeshSurface(P0, T0, h, iters = 6) {
  const n0 = P0.length / 3, lo = 0.8 * h, hi = 4 / 3 * h;
  let X = Array.from(P0), dead = [];
  const F = [], vf = Array.from({ length: n0 }, () => []);
  for (let t = 0; t < T0.length; t += 3) { const f = F.length; F.push([T0[t], T0[t+1], T0[t+2]]); vf[T0[t]].push(f); vf[T0[t+1]].push(f); vf[T0[t+2]].push(f); }
  for (let i = 0; i < n0; i++) dead.push(0);
  // original surface for projection
  const oVt = Array.from({ length: n0 }, () => []); for (let t = 0; t < T0.length; t += 3) { oVt[T0[t]].push(t / 3); oVt[T0[t+1]].push(t / 3); oVt[T0[t+2]].push(t / 3); }
  const P0f = new Float32Array(P0), oh = buildHash(P0f, n0, Math.max(h, 0.01)), ohc = buildHash(P0f, n0, Math.max(h * 6, 0.12));
  const ec0 = new Map(), ekey = (a, b) => a < b ? a * 67108864 + b : b * 67108864 + a;
  for (let t = 0; t < T0.length; t += 3) for (let e = 0; e < 3; e++) { const k = ekey(T0[t+e], T0[t+(e+1)%3]); ec0.set(k, (ec0.get(k) || 0) + 1); }
  const bNbr = new Map(); let nonMan = new Set();
  for (const [k, c] of ec0) { const a = Math.floor(k / 67108864), b = k % 67108864;
    if (c === 1) { if (!bNbr.has(a)) bNbr.set(a, []); if (!bNbr.has(b)) bNbr.set(b, []); bNbr.get(a).push(b); bNbr.get(b).push(a); }
    else if (c > 2) { nonMan.add(a); nonMan.add(b); } }
  const bVerts = [...bNbr.keys()], bPos = new Float32Array(bVerts.length * 3); bVerts.forEach((v, k) => { bPos[k*3] = P0[v*3]; bPos[k*3+1] = P0[v*3+1]; bPos[k*3+2] = P0[v*3+2]; });
  const bh = bVerts.length ? buildHash(bPos, bVerts.length, Math.max(h, 0.01)) : null, bhc = bVerts.length ? buildHash(bPos, bVerts.length, Math.max(h * 6, 0.12)) : null;
  // corners of the border (sharp turns) and non-manifold points never move
  const locked = new Uint8Array(n0 * 4);
  for (const [v, nb] of bNbr) {
    if (nb.length !== 2) { locked[v] = 1; continue; }
    const a = nb[0], b = nb[1];
    const ux = P0[v*3]-P0[a*3], uy = P0[v*3+1]-P0[a*3+1], uz = P0[v*3+2]-P0[a*3+2], wx = P0[b*3]-P0[v*3], wy = P0[b*3+1]-P0[v*3+1], wz = P0[b*3+2]-P0[v*3+2];
    const c = (ux*wx + uy*wy + uz*wz) / ((Math.hypot(ux, uy, uz) * Math.hypot(wx, wy, wz)) || 1); if (c < 0.5) locked[v] = 1;
  }
  for (const v of nonMan) locked[v] = 1;
  const cp = [0, 0, 0];
  const projSurf = (x, y, z) => {
    let v = oh.nearest(x, y, z); if (v < 0) v = ohc.nearest(x, y, z); if (v < 0) { cp[0] = x; cp[1] = y; cp[2] = z; return cp; }
    let bd = Infinity; const cand = new Set(oVt[v]);
    for (const t of oVt[v]) for (let e = 0; e < 3; e++) for (const t2 of oVt[T0[t*3+e]]) cand.add(t2);
    for (const t of cand) { const a = T0[t*3], b = T0[t*3+1], c = T0[t*3+2], br = closestBary(x, y, z, P0, a, b, c);
      const qx = br[0]*P0[a*3]+br[1]*P0[b*3]+br[2]*P0[c*3], qy = br[0]*P0[a*3+1]+br[1]*P0[b*3+1]+br[2]*P0[c*3+1], qz = br[0]*P0[a*3+2]+br[1]*P0[b*3+2]+br[2]*P0[c*3+2];
      const d = (qx-x)**2 + (qy-y)**2 + (qz-z)**2; if (d < bd) { bd = d; cp[0] = qx; cp[1] = qy; cp[2] = qz; } }
    return cp;
  };
  const projBorder = (x, y, z) => {
    let k = bh.nearest(x, y, z); if (k < 0) k = bhc.nearest(x, y, z); if (k < 0) { cp[0] = x; cp[1] = y; cp[2] = z; return cp; }
    const v0 = bVerts[k], segs = new Set(); let bd = Infinity;
    const ring = [v0]; for (const a of bNbr.get(v0)) { ring.push(a); for (const b of bNbr.get(a)) ring.push(b); }
    for (const a of ring) for (const b of bNbr.get(a)) segs.add(a < b ? a + ':' + b : b + ':' + a);
    for (const s of segs) { const [a, b] = s.split(':').map(Number);
      const ax = P0[a*3], ay = P0[a*3+1], az = P0[a*3+2], dx = P0[b*3]-ax, dy = P0[b*3+1]-ay, dz = P0[b*3+2]-az, l2 = dx*dx + dy*dy + dz*dz || 1;
      const t = Math.max(0, Math.min(1, ((x-ax)*dx + (y-ay)*dy + (z-az)*dz) / l2)), qx = ax + dx*t, qy = ay + dy*t, qz = az + dz*t, d = (qx-x)**2 + (qy-y)**2 + (qz-z)**2;
      if (d < bd) { bd = d; cp[0] = qx; cp[1] = qy; cp[2] = qz; } }
    return cp;
  };
  // ---- topology helpers
  const len = (a, b) => Math.hypot(X[a*3]-X[b*3], X[a*3+1]-X[b*3+1], X[a*3+2]-X[b*3+2]);
  const nbrs = v => { const s = new Set(); for (const f of vf[v]) for (const u of F[f]) if (u !== v) s.add(u); return s; };
  const eFaces = (a, b) => vf[a].filter(f => F[f].includes(b));
  const isB = v => { const cnt = new Map(); for (const f of vf[v]) for (const u of F[f]) if (u !== v) cnt.set(u, (cnt.get(u) || 0) + 1); for (const c of cnt.values()) if (c === 1) return true; return false; };
  const bNbrsNow = v => { const cnt = new Map(); for (const f of vf[v]) for (const u of F[f]) if (u !== v) cnt.set(u, (cnt.get(u) || 0) + 1); const o = []; for (const [u, c] of cnt) if (c === 1) o.push(u); return o; };
  const fNormal = (a, b, c, pa) => { const A = pa || [X[a*3], X[a*3+1], X[a*3+2]];
    const ux = X[b*3]-A[0], uy = X[b*3+1]-A[1], uz = X[b*3+2]-A[2], vx = X[c*3]-A[0], vy = X[c*3+1]-A[1], vz = X[c*3+2]-A[2];
    return [uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx]; };
  const unlink = (f, v) => { const l = vf[v], i = l.indexOf(f); if (i >= 0) l.splice(i, 1); };
  const edges = () => { const s = new Map(); F.forEach(f => { if (!f) return; for (let e = 0; e < 3; e++) { const a = f[e], b = f[(e+1)%3]; s.set(ekey(a, b), [Math.min(a, b), Math.max(a, b)]); } }); return [...s.values()]; };
  const isLocked = v => v < n0 && locked[v];
  const bflag = []; // border flag per vertex, kept through splits
  for (let i = 0; i < n0; i++) bflag.push(bNbr.has(i) ? 1 : 0);
  // ---- split
  const split = () => {
    const E = edges().filter(([a, b]) => len(a, b) > hi).sort((p, q) => len(q[0], q[1]) - len(p[0], p[1]));
    for (const [a, b] of E) {
      const ef = eFaces(a, b); if (!ef.length || len(a, b) <= hi) continue;
      const m = X.length / 3; X.push((X[a*3]+X[b*3]) / 2, (X[a*3+1]+X[b*3+1]) / 2, (X[a*3+2]+X[b*3+2]) / 2); vf.push([]); dead.push(0); bflag.push(ef.length === 1 ? 1 : 0);
      for (const f of ef) { const fa = F[f], ia = fa.indexOf(a), ib = fa.indexOf(b);
        const g = fa.slice(); g[ia] = m; const nf = F.length; F.push(g); for (const u of g) vf[u].push(nf);
        unlink(f, b); fa[ib] = m; vf[m].push(f); }
    }
  };
  // ---- collapse
  const collapse = () => {
    let did = 0;
    const E = edges().filter(([a, b]) => len(a, b) < lo).sort((p, q) => len(p[0], p[1]) - len(q[0], q[1]));
    for (const [a0, b0] of E) {
      if (dead[a0] || dead[b0]) continue; const ef = eFaces(a0, b0); if (!ef.length || len(a0, b0) >= lo) continue;
      const ba = isB(a0), bb = isB(b0), la = isLocked(a0), lb = isLocked(b0); if (la && lb) continue;
      if (ba && bb && ef.length !== 1) continue;
      let k = a0, r = b0;
      if (lb || (bb && !ba)) { k = b0; r = a0; }
      const kb = k === a0 ? ba : bb, rb = k === a0 ? bb : ba, kl = isLocked(k);
      const np = (kl || (kb && !rb)) ? [X[k*3], X[k*3+1], X[k*3+2]] : [(X[k*3]+X[r*3]) / 2, (X[k*3+1]+X[r*3+1]) / 2, (X[k*3+2]+X[r*3+2]) / 2];
      const Nk = nbrs(k), Nr = nbrs(r); let common = 0; for (const u of Nr) if (Nk.has(u)) common++;
      if (common !== ef.length) continue;
      let ok = true;
      for (const u of Nr) if (u !== k && Math.hypot(np[0]-X[u*3], np[1]-X[u*3+1], np[2]-X[u*3+2]) > hi) { ok = false; break; }
      if (ok) for (const u of Nk) if (u !== r && Math.hypot(np[0]-X[u*3], np[1]-X[u*3+1], np[2]-X[u*3+2]) > hi) { ok = false; break; }
      if (!ok) continue;
      // no folded triangles
      for (const v of [k, r]) { for (const f of vf[v]) { const fa = F[f]; if (fa.includes(k) && fa.includes(r)) continue;
        const i = fa.indexOf(v), n1 = fNormal(fa[0], fa[1], fa[2]); const sv = [X[v*3], X[v*3+1], X[v*3+2]]; X[v*3] = np[0]; X[v*3+1] = np[1]; X[v*3+2] = np[2];
        const n2 = fNormal(fa[0], fa[1], fa[2]); X[v*3] = sv[0]; X[v*3+1] = sv[1]; X[v*3+2] = sv[2]; void i;
        const l1 = Math.hypot(...n1), l2 = Math.hypot(...n2); if (l2 < 1e-12 || (n1[0]*n2[0] + n1[1]*n2[1] + n1[2]*n2[2]) / ((l1 * l2) || 1) < 0.3) { ok = false; break; } }
        if (!ok) break; }
      if (!ok) continue;
      for (const f of ef) { for (const u of F[f]) unlink(f, u); F[f] = null; }
      for (const f of vf[r].slice()) { const fa = F[f]; fa[fa.indexOf(r)] = k; vf[k].push(f); }
      vf[r] = []; dead[r] = 1; X[k*3] = np[0]; X[k*3+1] = np[1]; X[k*3+2] = np[2];
      if (rb) bflag[k] = 1;
      did++;
    }
    return did;
  };
  // ---- flip toward valence 6 (4 on the border)
  const flip = () => {
    for (const [a, b] of edges()) {
      const ef = eFaces(a, b); if (ef.length !== 2) continue;
      let f1 = ef[0], f2 = ef[1], A = F[f1];
      let ia = A.indexOf(a);
      if (A[(ia + 1) % 3] !== b) { const t = f1; f1 = f2; f2 = t; A = F[f1]; ia = A.indexOf(a); if (A[(ia + 1) % 3] !== b) continue; }
      const c = A[(ia + 2) % 3], Bf = F[f2], d = Bf.find(u => u !== a && u !== b); if (c === d || d === undefined) continue;
      const Nc = nbrs(c); if (Nc.has(d)) continue;
      const tv = v => isB(v) ? 4 : 6, va = nbrs(a).size, vb = nbrs(b).size, vc = Nc.size, vd = nbrs(d).size;
      const before = (va - tv(a)) ** 2 + (vb - tv(b)) ** 2 + (vc - tv(c)) ** 2 + (vd - tv(d)) ** 2;
      const after = (va - 1 - tv(a)) ** 2 + (vb - 1 - tv(b)) ** 2 + (vc + 1 - tv(c)) ** 2 + (vd + 1 - tv(d)) ** 2;
      if (after >= before) continue;
      const n1 = fNormal(a, b, c), n2 = fNormal(b, a, d), l1 = Math.hypot(...n1), l2 = Math.hypot(...n2);
      if (!l1 || !l2 || (n1[0]*n2[0] + n1[1]*n2[1] + n1[2]*n2[2]) / (l1 * l2) < 0.85) continue;   // only on flat-ish spots
      const m1 = fNormal(a, d, c), m2 = fNormal(d, b, c), avg = [n1[0]/l1 + n2[0]/l2, n1[1]/l1 + n2[1]/l2, n1[2]/l1 + n2[2]/l2];
      if (m1[0]*avg[0] + m1[1]*avg[1] + m1[2]*avg[2] <= 0 || m2[0]*avg[0] + m2[1]*avg[1] + m2[2]*avg[2] <= 0) continue;
      F[f1] = [a, d, c]; F[f2] = [d, b, c]; unlink(f1, b); vf[d].push(f1); unlink(f2, a); vf[c].push(f2);
    }
  };
  // ---- tangential relaxation + projection
  const relax = () => {
    const nv = X.length / 3, Y = X.slice();
    for (let v = 0; v < nv; v++) {
      if (dead[v] || !vf[v].length || isLocked(v)) continue;
      let px, py, pz;
      if (bflag[v] && isB(v)) {
        const bn = bNbrsNow(v); if (bn.length !== 2) continue;
        const qx = (X[bn[0]*3] + X[bn[1]*3]) / 2, qy = (X[bn[0]*3+1] + X[bn[1]*3+1]) / 2, qz = (X[bn[0]*3+2] + X[bn[1]*3+2]) / 2;
        const r = bh ? projBorder(X[v*3] + (qx - X[v*3]) * 0.5, X[v*3+1] + (qy - X[v*3+1]) * 0.5, X[v*3+2] + (qz - X[v*3+2]) * 0.5) : [qx, qy, qz];
        Y[v*3] = r[0]; Y[v*3+1] = r[1]; Y[v*3+2] = r[2]; continue;
      }
      let sx = 0, sy = 0, sz = 0, c = 0, nx = 0, ny = 0, nz = 0;
      for (const u of nbrs(v)) { sx += X[u*3]; sy += X[u*3+1]; sz += X[u*3+2]; c++; }
      for (const f of vf[v]) { const n = fNormal(...F[f]); nx += n[0]; ny += n[1]; nz += n[2]; }
      if (!c) continue; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      let dx = sx / c - X[v*3], dy = sy / c - X[v*3+1], dz = sz / c - X[v*3+2]; const dn = dx*nx + dy*ny + dz*nz; dx -= nx*dn; dy -= ny*dn; dz -= nz*dn;
      px = X[v*3] + dx; py = X[v*3+1] + dy; pz = X[v*3+2] + dz;
      const r = projSurf(px, py, pz); Y[v*3] = r[0]; Y[v*3+1] = r[1]; Y[v*3+2] = r[2];
    }
    X = Y;
  };
  // dense input: collapse hard first
  for (let k = 0; k < 8; k++) if (!collapse()) break;
  for (let it = 0; it < iters; it++) { split(); collapse(); flip(); relax(); }
  // compact
  const nv = X.length / 3, remap = new Int32Array(nv).fill(-1); let m = 0; const T3 = [];
  for (const f of F) if (f) for (const u of f) if (remap[u] < 0) remap[u] = m++;
  for (const f of F) if (f) T3.push(remap[f[0]], remap[f[1]], remap[f[2]]);
  const P = new Float32Array(m * 3), border = new Uint8Array(m);
  for (let v = 0; v < nv; v++) if (remap[v] >= 0) { const o = remap[v]; P[o*3] = X[v*3]; P[o*3+1] = X[v*3+1]; P[o*3+2] = X[v*3+2]; border[o] = (isB(v) || isLocked(v)) ? 1 : 0; }
  return { P, tris: new Uint32Array(T3), border, m };
}

/* face orientation: outward from the body, frozen so normals stay stable through sculpting and unposing */
function cageFaceSigns(P, tris, body) {
  const fs = new Int8Array(tris.length / 3);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t+1], c = tris[t+2];
    const ux = P[b*3]-P[a*3], uy = P[b*3+1]-P[a*3+1], uz = P[b*3+2]-P[a*3+2], vx = P[c*3]-P[a*3], vy = P[c*3+1]-P[a*3+1], vz = P[c*3+2]-P[a*3+2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const cx = (P[a*3]+P[b*3]+P[c*3]) / 3, cy = (P[a*3+1]+P[b*3+1]+P[c*3+1]) / 3, cz = (P[a*3+2]+P[b*3+2]+P[c*3+2]) / 3;
    let bi = body.fine.nearest(cx, cy, cz); if (bi < 0) bi = body.coarse.nearest(cx, cy, cz);
    let ox = 0, oy = 1, oz = 0;
    if (bi >= 0) { ox = cx - body.PB[bi*3]; oy = cy - body.PB[bi*3+1]; oz = cz - body.PB[bi*3+2]; if (Math.hypot(ox, oy, oz) < 0.004) { ox = body.NB[bi*3]; oy = body.NB[bi*3+1]; oz = body.NB[bi*3+2]; } }
    fs[t/3] = nx*ox + ny*oy + nz*oz >= 0 ? 1 : -1;
  }
  return fs;
}
/* smooth the cage interior (shrink-free Taubin); the border stays on the garment's border */
function cageSmooth(P, topo, fixed, rounds = 8) {
  const tmp = new Float32Array(P.length);
  for (let it = 0; it < rounds; it++) {
    const lam = it % 2 ? -0.53 : 0.5; tmp.set(P);
    for (let i = 0; i < topo.m; i++) { if (fixed[i]) continue; const s0 = topo.start[i], s1 = topo.start[i+1]; if (s1 === s0) continue;
      let ax = 0, ay = 0, az = 0; for (let q = s0; q < s1; q++) { const j = topo.nbr[q]; ax += tmp[j*3]; ay += tmp[j*3+1]; az += tmp[j*3+2]; }
      const c = s1 - s0; P[i*3] += (ax / c - tmp[i*3]) * lam; P[i*3+1] += (ay / c - tmp[i*3+1]) * lam; P[i*3+2] += (az / c - tmp[i*3+2]) * lam; }
  }
}
/* remesh a surface into a finished cage (no seeds) */
function cageFromSurface(P0, T0, h, body) {
  const r = remeshSurface(P0 instanceof Float64Array ? P0 : new Float64Array(P0), T0, h);
  if (r.tris.length < 24) throw new Error('cage');
  const topo = buildTopo(r.m, r.tris);
  cageSmooth(r.P, topo, r.border);
  return { P: r.P, topo, fs: cageFaceSigns(r.P, r.tris, body), h, border: r.border };
}
/* tiny leftover fragments (rims of a thick garment, stray triangles) would become tiny cages: drop them */
function cageDropCrumbs(T3, m, G, keep, h) {
  const par = new Int32Array(m); for (let i = 0; i < m; i++) par[i] = i;
  const find = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  for (let t = 0; t < T3.length; t += 3) { par[find(T3[t+1])] = find(T3[t]); par[find(T3[t+2])] = find(T3[t]); }
  const inv = new Int32Array(m); for (let v = 0; v < G.n; v++) if (keep[v] >= 0) inv[keep[v]] = v;
  const area = new Map(); let tot = 0;
  for (let t = 0; t < T3.length; t += 3) { const a = inv[T3[t]], b = inv[T3[t+1]], c = inv[T3[t+2]], P = G.P;
    const ux = P[b*3]-P[a*3], uy = P[b*3+1]-P[a*3+1], uz = P[b*3+2]-P[a*3+2], vx = P[c*3]-P[a*3], vy = P[c*3+1]-P[a*3+1], vz = P[c*3+2]-P[a*3+2];
    const ar = Math.hypot(uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx) / 2, r = find(T3[t]); area.set(r, (area.get(r) || 0) + ar); tot += ar; }
  if (area.size < 2) return;
  const min = Math.min((2 * h) ** 2, tot * 0.02), out = [];
  for (let t = 0; t < T3.length; t += 3) if (area.get(find(T3[t])) >= min) out.push(T3[t], T3[t+1], T3[t+2]);
  if (out.length) { T3.length = out.length; for (let i = 0; i < out.length; i++) T3[i] = out[i]; }
}
/* garments and objects: sorted pieces, remeshed shells, every vertex seeded to its nearest cage point */
function buildCage(welds, h, body, roles) {
  const G = cageWeldAll(welds, h), I = cageIslands(G, h, roles, body);
  const shellOf = new Uint8Array(I.list.length); I.list.forEach((o, k) => { shellOf[k] = o.role === 'shell' ? 1 : 0; });
  const keep = new Int32Array(G.n).fill(-1); let m = 0; const T3 = [];
  for (let t = 0; t < G.tris.length; t += 3) { const a = G.tris[t]; if (!shellOf[I.comp[a]] || I.inner[t / 3]) continue; for (let e = 0; e < 3; e++) { const v = G.tris[t+e]; if (keep[v] < 0) keep[v] = m++; T3.push(keep[v]); } }
  cageDropCrumbs(T3, m, G, keep, h);
  const SP = new Float64Array(m * 3); for (let v = 0; v < G.n; v++) if (keep[v] >= 0) { const o = keep[v]; SP[o*3] = G.P[v*3]; SP[o*3+1] = G.P[v*3+1]; SP[o*3+2] = G.P[v*3+2]; }
  const px = cageFromSurface(SP, new Int32Array(T3), h, body);
  const hf = buildHash(px.P, px.topo.m, h), hc = buildHash(px.P, px.topo.m, Math.max(0.15, h * 6));
  const near = (x, y, z) => { let c = hf.nearest(x, y, z); if (c < 0) c = hc.nearest(x, y, z);
    if (c < 0) { let bd = Infinity; for (let q = 0; q < px.topo.m; q++) { const d = (px.P[q*3]-x)**2 + (px.P[q*3+1]-y)**2 + (px.P[q*3+2]-z)**2; if (d < bd) { bd = d; c = q; } } } return c; };
  px.seeds = welds.map(w => { const sd = new Int32Array(w.m); for (let i = 0; i < w.m; i++) sd[i] = near(w.pos[i*3], w.pos[i*3+1], w.pos[i*3+2]); return sd; });
  // rigid pieces: per part, the welded vertices of each rigid piece move together
  px.rigid = welds.map((w, k) => { const g = new Map(); for (let i = 0; i < w.m; i++) { const c = I.comp[G.gid[k][i]]; if (c < 0 || I.list[c].role !== 'rigid') continue; if (!g.has(c)) g.set(c, []); g.get(c).push(i); } return [...g.values()]; });
  px.islands = I.list.map(o => ({ key: o.key, role: o.role, auto: o.auto, verts: o.verts.length, diag: o.diag, c: o.c,
    pts: (() => { const st = Math.max(1, Math.floor(o.verts.length / 3000)), a = []; for (let k = 0; k < o.verts.length; k += st) { const v = o.verts[k]; a.push(G.P[v*3], G.P[v*3+1], G.P[v*3+2]); } return new Float32Array(a); })() }));
  return px;
}
/* rigid pieces bind to one point of the cage: every vertex shares its frame, so the piece moves as a solid */
function rigidifyBinding(bd, Wp, groups, P, N, topo) {
  if (!groups || !groups.length) return;
  const f = new Float32Array(12);
  for (const g of groups) {
    let cx = 0, cy = 0, cz = 0; for (const i of g) { cx += Wp[i*3]; cy += Wp[i*3+1]; cz += Wp[i*3+2]; } cx /= g.length; cy /= g.length; cz /= g.length;
    let v0 = g[0], bd0 = Infinity; for (const i of g) { const d = (Wp[i*3]-cx)**2 + (Wp[i*3+1]-cy)**2 + (Wp[i*3+2]-cz)**2; if (d < bd0) { bd0 = d; v0 = i; } }
    const t = bd.tri[v0], u = bd.bary[v0*3], v = bd.bary[v0*3+1], w = bd.bary[v0*3+2];
    frameAt(P, N, topo.tris, t, u, v, w, f);
    for (const i of g) {
      bd.tri[i] = t; bd.bary[i*3] = u; bd.bary[i*3+1] = v; bd.bary[i*3+2] = w;
      const dx = Wp[i*3] - f[0], dy = Wp[i*3+1] - f[1], dz = Wp[i*3+2] - f[2];
      bd.off[i*3] = dx*f[3] + dy*f[4] + dz*f[5]; bd.off[i*3+1] = dx*f[6] + dy*f[7] + dz*f[8]; bd.off[i*3+2] = dx*f[9] + dy*f[10] + dz*f[11];
    }
  }
}

/* the detected pieces only (no cage), for the parts list in Adjust fit and pose */
function cageParts(welds, h, roles, body) {
  const G = cageWeldAll(welds, h), I = cageIslands(G, h, roles, body);
  return I.list.map(o => ({ key: o.key, role: o.role, auto: o.auto, verts: o.verts.length, diag: o.diag, walls: o.walls, wallsOff: !!o.wallsOff,
    pts: (() => { const st = Math.max(1, Math.floor(o.verts.length / 3000)), a = []; for (let k = 0; k < o.verts.length; k += st) { const v = o.verts[k]; a.push(G.P[v*3], G.P[v*3+1], G.P[v*3+2]); } return new Float32Array(a); })() }));
}

