function closestBary(px, py, pz, P, a, b, c) {
  const ax = P[a*3], ay = P[a*3+1], az = P[a*3+2];
  const abx = P[b*3]-ax, aby = P[b*3+1]-ay, abz = P[b*3+2]-az, acx = P[c*3]-ax, acy = P[c*3+1]-ay, acz = P[c*3+2]-az;
  const apx = px-ax, apy = py-ay, apz = pz-az;
  const d1 = abx*apx+aby*apy+abz*apz, d2 = acx*apx+acy*apy+acz*apz;
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bpx = px-P[b*3], bpy = py-P[b*3+1], bpz = pz-P[b*3+2];
  const d3 = abx*bpx+aby*bpy+abz*bpz, d4 = acx*bpx+acy*bpy+acz*bpz;
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1*d4 - d3*d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0]; }
  const cpx = px-P[c*3], cpy = py-P[c*3+1], cpz = pz-P[c*3+2];
  const d5 = abx*cpx+aby*cpy+abz*cpz, d6 = acx*cpx+acy*cpy+acz*cpz;
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5*d2 - d1*d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; }
  const va = d3*d6 - d5*d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [0, 1 - w, w]; }
  const dn = 1 / (va + vb + vc), v = vb * dn, w = vc * dn; return [1 - v - w, v, w];
}
/* local frame on the cage: point Q, interpolated normal N, tangent T along the first edge, B = N x T */
function frameAt(P, N, tris, t, u, v, w, f) {
  const a = tris[t*3], b = tris[t*3+1], c = tris[t*3+2];
  f[0] = u*P[a*3]+v*P[b*3]+w*P[c*3]; f[1] = u*P[a*3+1]+v*P[b*3+1]+w*P[c*3+1]; f[2] = u*P[a*3+2]+v*P[b*3+2]+w*P[c*3+2];
  let nx = u*N[a*3]+v*N[b*3]+w*N[c*3], ny = u*N[a*3+1]+v*N[b*3+1]+w*N[c*3+1], nz = u*N[a*3+2]+v*N[b*3+2]+w*N[c*3+2];
  let l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const Tg = N.tan;
  let ex = Tg ? u*Tg[a*3]+v*Tg[b*3]+w*Tg[c*3] : P[b*3]-P[a*3], ey = Tg ? u*Tg[a*3+1]+v*Tg[b*3+1]+w*Tg[c*3+1] : P[b*3+1]-P[a*3+1], ez = Tg ? u*Tg[a*3+2]+v*Tg[b*3+2]+w*Tg[c*3+2] : P[b*3+2]-P[a*3+2];
  if (Tg && Math.hypot(ex, ey, ez) < 1e-6) { ex = P[b*3]-P[a*3]; ey = P[b*3+1]-P[a*3+1]; ez = P[b*3+2]-P[a*3+2]; }
  const d = ex*nx + ey*ny + ez*nz; ex -= nx*d; ey -= ny*d; ez -= nz*d; l = Math.hypot(ex, ey, ez) || 1; ex /= l; ey /= l; ez /= l;
  f[3] = ex; f[4] = ey; f[5] = ez; f[6] = ny*ez - nz*ey; f[7] = nz*ex - nx*ez; f[8] = nx*ey - ny*ex; f[9] = nx; f[10] = ny; f[11] = nz;
}
function bindToProxy(Wp, m, seeds, P, N, topo, hash) {
  if (rustCoreOn()) { const r = rcBindToProxy(Wp, m, seeds, P, N, topo, hash); if (r) return r; }   // Rust twin (core/src/binding.rs)
  const tri = new Int32Array(m), bary = new Float32Array(m * 3), off = new Float32Array(m * 3), f = new Float32Array(12);
  const cand = new Set();
  for (let i = 0; i < m; i++) {
    const x = Wp[i*3], y = Wp[i*3+1], z = Wp[i*3+2];
    let s = seeds ? seeds[i] : -1; if (s < 0) s = hash.nearest(x, y, z);
    if (s < 0) { let bd = Infinity; for (let q = 0; q < topo.m; q++) { const d = (P[q*3]-x)**2 + (P[q*3+1]-y)**2 + (P[q*3+2]-z)**2; if (d < bd) { bd = d; s = q; } } }
    cand.clear();
    for (let q = topo.vtStart[s]; q < topo.vtStart[s+1]; q++) cand.add(topo.vt[q]);
    for (let q = topo.start[s]; q < topo.start[s+1]; q++) { const j = topo.nbr[q]; for (let r = topo.vtStart[j]; r < topo.vtStart[j+1]; r++) cand.add(topo.vt[r]); }
    let best = -1, bd = Infinity, bb = null;
    for (const t of cand) {
      const br = closestBary(x, y, z, P, topo.tris[t*3], topo.tris[t*3+1], topo.tris[t*3+2]);
      const a = topo.tris[t*3], b = topo.tris[t*3+1], c = topo.tris[t*3+2];
      const qx = br[0]*P[a*3]+br[1]*P[b*3]+br[2]*P[c*3], qy = br[0]*P[a*3+1]+br[1]*P[b*3+1]+br[2]*P[c*3+1], qz = br[0]*P[a*3+2]+br[1]*P[b*3+2]+br[2]*P[c*3+2];
      const d = (qx-x)**2 + (qy-y)**2 + (qz-z)**2; if (d < bd) { bd = d; best = t; bb = br; }
    }
    tri[i] = best; bary[i*3] = bb[0]; bary[i*3+1] = bb[1]; bary[i*3+2] = bb[2];
    frameAt(P, N, topo.tris, best, bb[0], bb[1], bb[2], f);
    const dx = x - f[0], dy = y - f[1], dz = z - f[2];
    off[i*3] = dx*f[3] + dy*f[4] + dz*f[5]; off[i*3+1] = dx*f[6] + dy*f[7] + dz*f[8]; off[i*3+2] = dx*f[9] + dy*f[10] + dz*f[11];
  }
  return { m, tri, bary, off };
}
/* evaluate a binding: welded positions (outW) and optionally per-original positions + normals */
function evalBinding(P, N, topo, bd, outW, map, outPos, nf, outNrm) {
  if (rustCoreOn() && rcEvalBinding(P, N, topo, bd, outW, map, outPos, nf, outNrm)) return;   // Rust twin (core/src/binding.rs)
  const f = new Float32Array(12), F9 = nf ? new Float32Array(bd.m * 9) : null;
  for (let i = 0; i < bd.m; i++) {
    frameAt(P, N, topo.tris, bd.tri[i], bd.bary[i*3], bd.bary[i*3+1], bd.bary[i*3+2], f);
    const o0 = bd.off[i*3], o1 = bd.off[i*3+1], o2 = bd.off[i*3+2];
    outW[i*3] = f[0] + o0*f[3] + o1*f[6] + o2*f[9]; outW[i*3+1] = f[1] + o0*f[4] + o1*f[7] + o2*f[10]; outW[i*3+2] = f[2] + o0*f[5] + o1*f[8] + o2*f[11];
    if (F9) for (let q = 0; q < 9; q++) F9[i*9+q] = f[3+q];
  }
  if (outPos) for (let j = 0; j < map.length; j++) { const i = map[j]; outPos[j*3] = outW[i*3]; outPos[j*3+1] = outW[i*3+1]; outPos[j*3+2] = outW[i*3+2];
    if (nf && outNrm) { const e = i * 9, a = nf[j*3], b = nf[j*3+1], c = nf[j*3+2];
      let nx = a*F9[e] + b*F9[e+3] + c*F9[e+6], ny = a*F9[e+1] + b*F9[e+4] + c*F9[e+7], nz = a*F9[e+2] + b*F9[e+5] + c*F9[e+8];
      const l = Math.hypot(nx, ny, nz) || 1; outNrm[j*3] = nx / l; outNrm[j*3+1] = ny / l; outNrm[j*3+2] = nz / l; } }
}
function deformFromProxy(e) {
  const px = e && e.proxy; if (!px) return;
  if (px.acc) {   // accessories: solid parts stay exactly as modelled; painted points take the cage's movement, interpolated
    const Pc = px.mesh.geometry.attributes.position.array, C0 = px.acc.cageBind, tr = px.topo.tris;
    const SD = e.sculptDelta && e.sculptDelta[0] && e.sculptDelta[0].length === Pc.length ? e.sculptDelta[0] : null;
    if (SD || (typeof K !== 'undefined' && K && K.e === e)) { accSculptApply(e, px, Pc, C0, SD, !!(K && K.e === e)); return; }
    targetsOf(e).forEach((t, k) => {
      const sb = px.acc.subs[k], R = px.acc.rest[k], mk = px.acc.detMask[k]; if (!sb || !R) return;
      const pa = t.geometry.attributes.position, a = pa.array, disp = sb.disp; disp.fill(0);
      for (let q = 0; q < sb.idx.length; q++) { const i = sb.idx[q], tt = sb.tri[q], v0 = tr[tt*3], v1 = tr[tt*3+1], v2 = tr[tt*3+2], b0 = sb.bary[q*3], b1 = sb.bary[q*3+1], b2 = sb.bary[q*3+2];
        for (let r = 0; r < 3; r++) disp[i*3+r] = b0 * (Pc[v0*3+r] - C0[v0*3+r]) + b1 * (Pc[v1*3+r] - C0[v1*3+r]) + b2 * (Pc[v2*3+r] - C0[v2*3+r]); }
      a.set(R);
      for (let j = 0; j < sb.map.length; j++) { const s = mk[j]; if (!(s > 0)) continue; const i = sb.map[j]; a[j*3] += disp[i*3] * s; a[j*3+1] += disp[i*3+1] * s; a[j*3+2] += disp[i*3+2] * s; }
      pa.needsUpdate = true; t.geometry.computeBoundingSphere();
    });
    return;
  }
  const P = px.mesh.geometry.attributes.position.array; proxyNormals(P, px.topo, px.fs, px.N);
  targetsOf(e).forEach((t, k) => {
    const bd = px.binds[k]; if (!bd) return;
    const pa = t.geometry.attributes.position, na = t.geometry.attributes.normal;
    evalBinding(P, px.N, px.topo, bd, bd.tmpW || (bd.tmpW = new Float32Array(bd.m * 3)), bd.map, pa.array, bd.nf, na ? na.array : null);
    const dt = e.detail && e.detail[k]; if (dt && dt.length === pa.array.length) { const a = pa.array; for (let i = 0; i < a.length; i++) a[i] += dt[i]; }
    if (e.wrkD) wrkAdd(e, k, pa, na);
    pa.needsUpdate = true; if (na) na.needsUpdate = true;
    t.geometry.computeBoundingSphere();
  });
}

// accessory with sculpting: the sculpt offset of the cage carries every point; layer pushes on top only move painted points
function accSubsAll(px, t, k) {
  const A = px.acc; A.subsAll = A.subsAll || [];
  if (A.subsAll[k]) return A.subsAll[k];
  const w = weldGeo(t.geometry), m = w.m, R = A.rest[k], pos = new Float32Array(m * 3), seen = new Uint8Array(m);
  for (let j = 0; j < w.map.length; j++) { const i = w.map[j]; if (seen[i]) continue; seen[i] = 1; pos[i*3] = R[j*3]; pos[i*3+1] = R[j*3+1]; pos[i*3+2] = R[j*3+2]; }
  const C0 = A.cageBind, N0 = proxyNormals(C0, px.topo, px.fs), h = buildHash(C0, px.topo.m, px.size);
  const bd = bindToProxy(pos, m, null, C0, N0, px.topo, h);
  return (A.subsAll[k] = { tri: bd.tri, bary: bd.bary, map: w.map, m, disp: new Float32Array(m * 3) });
}
function accSculptApply(e, px, Pc, C0, SD, live) {
  const tr = px.topo.tris;
  targetsOf(e).forEach((t, k) => {
    const R = px.acc.rest[k], mk = px.acc.detMask[k]; if (!R) return;
    const sa = accSubsAll(px, t, k), a = t.geometry.attributes.position.array, d = sa.disp;
    for (let i = 0; i < sa.m; i++) { const tt = sa.tri[i], v0 = tr[tt*3], v1 = tr[tt*3+1], v2 = tr[tt*3+2], b0 = sa.bary[i*3], b1 = sa.bary[i*3+1], b2 = sa.bary[i*3+2];
      for (let r = 0; r < 3; r++) {
        // while sculpting, the whole cage offset is sculpt (moves every point); otherwise split sculpt / layer push
        const s0 = live ? Pc[v0*3+r] - C0[v0*3+r] : SD[v0*3+r], s1 = live ? Pc[v1*3+r] - C0[v1*3+r] : SD[v1*3+r], s2 = live ? Pc[v2*3+r] - C0[v2*3+r] : SD[v2*3+r];
        const sc = b0 * s0 + b1 * s1 + b2 * s2;
        const ly = b0 * (Pc[v0*3+r] - C0[v0*3+r] - s0) + b1 * (Pc[v1*3+r] - C0[v1*3+r] - s1) + b2 * (Pc[v2*3+r] - C0[v2*3+r] - s2);
        d[i*3+r] = sc; sa.disp2 = sa.disp2 || new Float32Array(sa.m * 3); sa.disp2[i*3+r] = ly; } }
    for (let j = 0; j < sa.map.length; j++) { const i = sa.map[j], s = mk[j] || 0;
      a[j*3] = R[j*3] + d[i*3] + sa.disp2[i*3] * s; a[j*3+1] = R[j*3+1] + d[i*3+1] + sa.disp2[i*3+1] * s; a[j*3+2] = R[j*3+2] + d[i*3+2] + sa.disp2[i*3+2] * s; }
    t.geometry.attributes.position.needsUpdate = true; t.geometry.computeVertexNormals(); t.geometry.computeBoundingSphere();
  });
}
