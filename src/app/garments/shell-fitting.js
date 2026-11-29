/* ---------------- shell fitting ---------------- */
function copySkin(B, src, dI, dW, o) { for (let k = 0; k < 4; k++) { dI[o*4+k] = B.skinIdx[src*4+k]; dW[o*4+k] = B.skinW[src*4+k]; } }
function blendSkin(B, a, b, f, dI, dW, o) {
  const m = new Map();
  for (let k = 0; k < 4; k++) {
    const ia = B.skinIdx[a*4+k], wa = B.skinW[a*4+k] * (1 - f); if (wa > 0) m.set(ia, (m.get(ia) || 0) + wa);
    const ib = B.skinIdx[b*4+k], wb = B.skinW[b*4+k] * f; if (wb > 0) m.set(ib, (m.get(ib) || 0) + wb);
  }
  const top = [...m.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4);
  const s = top.reduce((acc, e) => acc + e[1], 0) || 1;
  for (let k = 0; k < 4; k++) { dI[o*4+k] = top[k] ? top[k][0] : 0; dW[o*4+k] = top[k] ? top[k][1] / s : 0; }
}
function buildShell(def, fc, B) {
  const u = B.unit, n = B.n;
  const extra = new Float32Array(n), inc = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const e = region(def, i, B); if (e >= 0) { inc[i] = 1; extra[i] = e; } }
  let tris = [];
  for (let t = 0; t < B.tri.length; t += 3) { const a = B.tri[t], b = B.tri[t+1], c = B.tri[t+2]; if (inc[a] && inc[b] && inc[c]) tris.push(a, b, c); }
  if (!tris.length) return null;
  // drop small islands
  const par = new Map(); const find = x => { let r = x; while (par.get(r) !== r) r = par.get(r); let c = x; while (par.get(c) !== r) { const nx = par.get(c); par.set(c, r); c = nx; } return r; };
  for (const v of tris) if (!par.has(v)) par.set(v, v);
  for (let t = 0; t < tris.length; t += 3) { const a = find(tris[t]), b = find(tris[t+1]), c = find(tris[t+2]); par.set(b, a); par.set(find(c), a); }
  const cnt = new Map(); for (let t = 0; t < tris.length; t += 3) { const r = find(tris[t]); cnt.set(r, (cnt.get(r) || 0) + 1); }
  const biggest = Math.max(...cnt.values());
  tris = tris.filter((v, k) => { const r = find(tris[k - (k % 3)]); return cnt.get(r) >= Math.max(24, biggest * 0.06); });
  // remap
  const loc = new Int32Array(n).fill(-1), src = [];
  for (const v of tris) if (loc[v] < 0) { loc[v] = src.length; src.push(v); }
  const m = src.length, idx = new Uint32Array(tris.map(v => loc[v]));
  const P = new Float32Array(m * 3), off = new Float32Array(m);
  const base = (def.off * fc.mul + fc.add) * u;
  for (let i = 0; i < m; i++) {
    const s = src[i]; off[i] = base + extra[s] * u;
    for (let k = 0; k < 3; k++) P[i*3+k] = B.pos[s*3+k] + B.nrm[s*3+k] * off[i];
  }
  // adjacency
  const edge = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = idx[t+e], b = idx[t+(e+1)%3], key = a < b ? a * m + b : b * m + a;
    edge.set(key, (edge.get(key) || 0) + 1);
  }
  const deg = new Int32Array(m + 1), bnd = new Uint8Array(m), bn1 = new Int32Array(m).fill(-1), bn2 = new Int32Array(m).fill(-1);
  for (const [key, c] of edge) { const a = Math.floor(key / m), b = key % m; deg[a+1]++; deg[b+1]++;
    if (c === 1) { bnd[a] = bnd[b] = 1; if (bn1[a] < 0) bn1[a] = b; else bn2[a] = b; if (bn1[b] < 0) bn1[b] = a; else bn2[b] = a; } }
  for (let i = 0; i < m; i++) deg[i+1] += deg[i];
  const nbr = new Int32Array(deg[m]), fillp = deg.slice(0, m);
  for (const key of edge.keys()) { const a = Math.floor(key / m), b = key % m; nbr[fillp[a]++] = b; nbr[fillp[b]++] = a; }
  const Q = new Float32Array(m * 3);
  const smooth = (iters, onlyBnd) => {
    for (let it = 0; it < iters; it++) {
      Q.set(P);
      for (let i = 0; i < m; i++) {
        let tx, ty, tz;
        if (bnd[i]) { if (bn1[i] < 0 || bn2[i] < 0) continue; const a = bn1[i], b = bn2[i];
          tx = (Q[a*3]+Q[b*3])/2; ty = (Q[a*3+1]+Q[b*3+1])/2; tz = (Q[a*3+2]+Q[b*3+2])/2; }
        else { if (onlyBnd) continue; const s0 = deg[i], s1 = deg[i+1]; if (s1 === s0) continue; tx = ty = tz = 0;
          for (let q = s0; q < s1; q++) { const j = nbr[q]; tx += Q[j*3]; ty += Q[j*3+1]; tz += Q[j*3+2]; }
          const c = s1 - s0; tx /= c; ty /= c; tz /= c; }
        P[i*3] += (tx - P[i*3]) * 0.5; P[i*3+1] += (ty - P[i*3+1]) * 0.5; P[i*3+2] += (tz - P[i*3+2]) * 0.5;
      }
    }
  };
  const collide = (minFrac) => {
    for (let i = 0; i < m; i++) {
      const x = P[i*3], y = P[i*3+1], z = P[i*3+2];
      const b = B.hash.nearest(x, y, z); if (b < 0) continue;
      const nx = B.nrm[b*3], ny = B.nrm[b*3+1], nz = B.nrm[b*3+2];
      const d = (x - B.pos[b*3]) * nx + (y - B.pos[b*3+1]) * ny + (z - B.pos[b*3+2]) * nz;
      const o = off[i] * minFrac;
      let push = 0;
      if (d < o) push = o - d; else if (fc.pull && d > off[i]) push = -(d - off[i]) * fc.pull;
      if (push) { P[i*3] += nx * push; P[i*3+1] += ny * push; P[i*3+2] += nz * push; }
    }
  };
  for (let r = 0; r < 3; r++) { smooth(fc.smooth, false); smooth(4, true); collide(1); }
  // soles: flatten
  if (def.sole) {
    const floor = B.minY - off[0] * 0.8;
    for (let i = 0; i < m; i++) if (B.nrm[src[i]*3+1] < -0.45) P[i*3+1] = Math.min(P[i*3+1], floor);
  }
  // hem lip + wrinkles
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(P, 3)); geo.setIndex(new T.BufferAttribute(idx, 1)); geo.computeVertexNormals();
  const N = geo.attributes.normal.array;
  const amp = fc.amp * u;
  for (let i = 0; i < m; i++) {
    const s = src[i];
    const px = P[i*3] / u, py = P[i*3+1] / u, pz = P[i*3+2] / u;
    let w = vnoise(px * 26, py * 7, pz * 26) * 0.65 + vnoise(px * 60, py * 18, pz * 60) * 0.35;
    const L = B.label[s];
    if ((L === ARM && Math.abs(B.t[s] - 0.5) < 0.12) || (L === LEG && Math.abs(B.t[s] - 0.5) < 0.1)) w += 0.25 * Math.abs(Math.sin(B.t[s] * 70));
    let d = amp * Math.max(0, w - 0.3);
    if (bnd[i]) d += 0.0015 * u;
    if (def.sole) d *= 0.2;
    P[i*3] += N[i*3] * d; P[i*3+1] += N[i*3+1] * d; P[i*3+2] += N[i*3+2] * d;
  }
  const accent = new Float32Array(m);
  for (let i = 0; i < m; i++) accent[i] = accentOf(def, src[i], B);
  let sI = null, sW = null;
  if (B.skinned) { sI = new Uint16Array(m * 4); sW = new Float32Array(m * 4); for (let i = 0; i < m; i++) copySkin(B, src[i], sI, sW, i); }
  return { pos: P, idx, accent, skinI: sI, skinW: sW };
}

function buildSkirt(sk, def, fc, B) {
  const u = B.unit, S = 72, R = 30;
  const yTop = B.crotchY + sk.top * (B.neckY - B.crotchY);
  const yBot = B.crotchY - sk.len * (B.crotchY - B.ankleY);
  const cand = [];
  for (let i = 0; i < B.n; i++) if (B.label[i] === TORSO || B.label[i] === LEG) cand.push(i);
  cand.sort((a, b) => B.pos[a*3+1] - B.pos[b*3+1]);
  const ys = cand.map(i => B.pos[i*3+1]);
  const lower = y => { let lo = 0, hi = ys.length; while (lo < hi) { const md = (lo + hi) >> 1; if (ys[md] < y) lo = md + 1; else hi = md; } return lo; };
  const slice = (y, band) => { const out = []; for (let k = lower(y - band); k < ys.length && ys[k] <= y + band; k++) out.push(cand[k]); return out; };
  let top = slice(yTop, 0.012 * u); if (!top.length) top = slice(yTop, 0.04 * u);
  let cx = 0, cz = 0; for (const i of top) { cx += B.pos[i*3]; cz += B.pos[i*3+2]; } cx /= top.length || 1; cz /= top.length || 1;
  const off = (def.off * fc.mul + fc.add) * u;
  const rad = new Float32Array((R + 1) * S), hull = new Float32Array((R + 1) * S), sup = new Int32Array((R + 1) * S);
  let prevSlice = top;
  for (let r = 0; r <= R; r++) {
    const y = yTop + (yBot - yTop) * r / R;
    let sl = slice(y, 0.012 * u); if (!sl.length) sl = prevSlice; prevSlice = sl;
    for (let s = 0; s < S; s++) {
      const th = s / S * TAU, dx = Math.sin(th), dz = Math.cos(th);
      let best = -Infinity, bi = sl[0];
      for (const i of sl) { const d = (B.pos[i*3] - cx) * dx + (B.pos[i*3+2] - cz) * dz; if (d > best) { best = d; bi = i; } }
      hull[r*S+s] = best; sup[r*S+s] = bi;
      const dy = (yTop - yBot) / R;
      rad[r*S+s] = Math.max(best + off, r ? rad[(r-1)*S+s] + sk.flare * dy * (fc.add > 0.01 ? 1.3 : 1) : 0);
    }
    const tmp = new Float32Array(S);
    for (let p = 0; p < 3; p++) { for (let s = 0; s < S; s++) tmp[s] = (rad[r*S+(s+S-1)%S] + 2 * rad[r*S+s] + rad[r*S+(s+1)%S]) / 4;
      for (let s = 0; s < S; s++) rad[r*S+s] = Math.max(tmp[s], hull[r*S+s] + off * 0.9); }
  }
  const m = (R + 1) * S, P = new Float32Array(m * 3);
  for (let r = 0; r <= R; r++) {
    const y = yTop + (yBot - yTop) * r / R, f = r / R;
    for (let s = 0; s < S; s++) {
      const th = s / S * TAU;
      let rr = rad[r*S+s] + u * 0.012 * f * f * Math.sin(th * 9 + 1.4 * Math.sin(th * 3));
      rr = Math.max(rr, hull[r*S+s] + off * 0.8);
      const o = (r * S + s) * 3; P[o] = cx + Math.sin(th) * rr; P[o+1] = y; P[o+2] = cz + Math.cos(th) * rr;
    }
  }
  const idx = [];
  for (let r = 0; r < R; r++) for (let s = 0; s < S; s++) {
    const a = r*S+s, b = r*S+(s+1)%S, c = (r+1)*S+(s+1)%S, d = (r+1)*S+s;
    idx.push(a, d, c, a, c, b);
  }
  // orientation check
  const i0 = idx[0], i1 = idx[1], i2 = idx[2];
  const ux = P[i1*3]-P[i0*3], uy = P[i1*3+1]-P[i0*3+1], uz = P[i1*3+2]-P[i0*3+2];
  const vx = P[i2*3]-P[i0*3], vy = P[i2*3+1]-P[i0*3+1], vz = P[i2*3+2]-P[i0*3+2];
  const nx = uy*vz-uz*vy, nz = ux*vy-uy*vx;
  if (nx * (P[i0*3] - cx) + nz * (P[i0*3+2] - cz) < 0) for (let t = 0; t < idx.length; t += 3) { const q = idx[t+1]; idx[t+1] = idx[t+2]; idx[t+2] = q; }
  let sI = null, sW = null;
  if (B.skinned) {
    sI = new Uint16Array(m * 4); sW = new Float32Array(m * 4);
    for (let r = 0; r <= R; r++) for (let s = 0; s < S; s++) blendSkin(B, sup[s], sup[r*S+s], 0.55 * r / R, sI, sW, r*S+s);
  }
  return { pos: P, idx: new Uint32Array(idx), accent: new Float32Array(m), skinI: sI, skinW: sW };
}
function mergeShells(a, b) {
  if (!a) return b; if (!b) return a;
  const na = a.pos.length / 3, cat = (x, y, C) => { const o = new C(x.length + y.length); o.set(x); o.set(y, x.length); return o; };
  const idxB = b.idx.map(v => v + na);
  return { pos: cat(a.pos, b.pos, Float32Array), idx: cat(a.idx, idxB, Uint32Array), accent: cat(a.accent, b.accent, Float32Array),
    skinI: a.skinI ? cat(a.skinI, b.skinI, Uint16Array) : null, skinW: a.skinW ? cat(a.skinW, b.skinW, Float32Array) : null };
}
function fitGarmentGeometry(def, fitName, B) {
  const fc = FIT[fitName];
  let sh = null;
  const hasShell = def.hem !== undefined || def.waist !== undefined || def.legFrom !== undefined || def.cap !== undefined || def.hands;
  if (hasShell) sh = buildShell(def, fc, B);
  if (def.skirt) sh = mergeShells(sh, buildSkirt(def.skirt, def, fc, B));
  if (!sh) return null;
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(sh.pos, 3));
  geo.setIndex(new T.BufferAttribute(sh.idx, 1));
  geo.computeVertexNormals();
  const m = sh.pos.length / 3, rest = new Float32Array(m * 3);
  for (let i = 0; i < m * 3; i++) rest[i] = sh.pos[i] / B.unit;
  geo.setAttribute('rest', new T.BufferAttribute(rest, 3));
  geo.setAttribute('restNormal', new T.BufferAttribute(geo.attributes.normal.array.slice(), 3));
  geo.setAttribute('accent', new T.BufferAttribute(sh.accent, 1));
  geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(m * 2), 2));
  if (sh.skinI) { geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(sh.skinI, 4)); geo.setAttribute('skinWeight', new T.Float32BufferAttribute(sh.skinW, 4)); }
  return geo;
}

