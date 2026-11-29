/* ---------- skin weights from the reference ---------- */
function rigClosestTri(p, a, b, c, out) {
  const ab = b.clone().sub(a), ac = c.clone().sub(a), ap = p.clone().sub(a);
  const d1 = ab.dot(ap), d2 = ac.dot(ap); if (d1 <= 0 && d2 <= 0) return out.set(1, 0, 0);
  const bp = p.clone().sub(b), d3 = ab.dot(bp), d4 = ac.dot(bp); if (d3 >= 0 && d4 <= d3) return out.set(0, 1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return out.set(1 - v, v, 0); }
  const cp = p.clone().sub(c), d5 = ab.dot(cp), d6 = ac.dot(cp); if (d6 >= 0 && d5 <= d6) return out.set(0, 0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return out.set(1 - w, 0, w); }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return out.set(0, 1 - w, w); }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; return out.set(1 - v - w, v, w);
}
function rigWeights(R, B, der, smooth) {
  const RB = R.B, nr = RB.n, nb = R.nb, Pr = RB.pos;
  // bend the reference into the new joint layout
  const D = R.bones.map(b => new T.Matrix4().compose(der.P[b.i], der.Q[b.i], rigV(1, 1, 1)).multiply(new T.Matrix4().compose(b.P, b.Q, rigV(1, 1, 1)).invert()).elements);
  const Pd = new Float32Array(nr * 3);
  for (let i = 0; i < nr; i++) {
    const x = Pr[i*3], y = Pr[i*3+1], z = Pr[i*3+2]; let ox = 0, oy = 0, oz = 0, tw = 0;
    for (let k = 0; k < 4; k++) { const w = RB.skinW[i*4+k]; if (!w) continue; const e = D[RB.skinIdx[i*4+k]]; tw += w;
      ox += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); oy += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); oz += w * (e[2] * x + e[6] * y + e[10] * z + e[14]); }
    if (tw) { Pd[i*3] = ox / tw; Pd[i*3+1] = oy / tw; Pd[i*3+2] = oz / tw; } else { Pd[i*3] = x; Pd[i*3+1] = y; Pd[i*3+2] = z; }
  }
  // vertex -> triangles
  const tri = RB.tri, vc = new Int32Array(nr + 1);
  for (let t = 0; t < tri.length; t++) vc[tri[t] + 1]++;
  for (let i = 0; i < nr; i++) vc[i + 1] += vc[i];
  const vt = new Int32Array(tri.length), fill = vc.slice(0, nr); for (let t = 0; t < tri.length; t++) vt[fill[tri[t]]++] = (t / 3) | 0;
  const hf = buildHash(Pd, nr, 0.03), hc = buildHash(Pd, nr, 0.2);
  const n = B.n, W = new Float32Array(n * nb), p = rigV(), a = rigV(), b = rigV(), c = rigV(), bc = rigV(), cand = new Set();
  for (let i = 0; i < n; i++) {
    p.set(B.pos[i*3], B.pos[i*3+1], B.pos[i*3+2]);
    let v = hf.nearest(p.x, p.y, p.z); if (v < 0) v = hc.nearest(p.x, p.y, p.z);
    if (v < 0) { let bd = Infinity; for (let j = 0; j < nr; j++) { const d = (Pd[j*3] - p.x) ** 2 + (Pd[j*3+1] - p.y) ** 2 + (Pd[j*3+2] - p.z) ** 2; if (d < bd) { bd = d; v = j; } } }
    cand.clear(); for (let q = vc[v]; q < vc[v+1]; q++) { const t = vt[q]; cand.add(t); for (let s = 0; s < 3; s++) { const u = tri[t*3+s]; for (let r = vc[u]; r < vc[u+1]; r++) cand.add(vt[r]); } }
    let bt = -1, bd = Infinity; const bb = rigV();
    for (const t of cand) {
      const i0 = tri[t*3], i1 = tri[t*3+1], i2 = tri[t*3+2];
      a.set(Pd[i0*3], Pd[i0*3+1], Pd[i0*3+2]); b.set(Pd[i1*3], Pd[i1*3+1], Pd[i1*3+2]); c.set(Pd[i2*3], Pd[i2*3+1], Pd[i2*3+2]);
      rigClosestTri(p, a, b, c, bc);
      const qx = a.x * bc.x + b.x * bc.y + c.x * bc.z, qy = a.y * bc.x + b.y * bc.y + c.y * bc.z, qz = a.z * bc.x + b.z * bc.y + c.z * bc.z, d = (qx - p.x) ** 2 + (qy - p.y) ** 2 + (qz - p.z) ** 2;
      if (d < bd) { bd = d; bt = t; bb.copy(bc); }
    }
    const vs = bt >= 0 ? [tri[bt*3], tri[bt*3+1], tri[bt*3+2]] : [v, v, v], ws = bt >= 0 ? [bb.x, bb.y, bb.z] : [1, 0, 0];
    for (let s = 0; s < 3; s++) for (let k = 0; k < 4; k++) { const w = RB.skinW[vs[s]*4+k] * ws[s]; if (w) W[i*nb + RB.skinIdx[vs[s]*4+k]] += w; }
  }
  // smooth over the target surface: soft falloff on low-poly meshes
  if (smooth > 0) {
    const adj = bodyAdj(), tmp = new Float32Array(W.length);
    for (let it = 0; it < smooth; it++) {
      tmp.set(W);
      for (let i = 0; i < n; i++) { const s0 = adj.start[i], s1 = adj.start[i+1]; if (s1 === s0) continue; const inv = 0.5 / (s1 - s0);
        for (let j = 0; j < nb; j++) { let acc = 0; for (let q = s0; q < s1; q++) acc += tmp[adj.nbr[q]*nb + j]; W[i*nb + j] = tmp[i*nb + j] * 0.5 + acc * inv; } }
    }
  }
  const idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const top = [[0, -1], [0, -1], [0, -1], [0, -1]];
    for (let j = 0; j < nb; j++) { const w = W[i*nb + j]; if (w > top[3][0]) { top[3] = [w, j]; top.sort((x, y) => y[0] - x[0]); } }
    const s = top.reduce((x, y) => x + y[0], 0) || 1;
    for (let k = 0; k < 4; k++) { idx[i*4+k] = Math.max(0, top[k][1]); wt[i*4+k] = top[k][0] / s; }
  }
  return { idx, wt };
}

