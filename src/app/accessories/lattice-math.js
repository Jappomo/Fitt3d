/* ---------- lattice (free-form deformation, Bernstein) ---------- */
function binom(n, k) { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; }
function bern(n, i, t) { return binom(n, i) * Math.pow(t, i) * Math.pow(1 - t, n - i); }
function lattBox(parts) {
  const box = new T.Box3(); for (const g of parts) { g.computeBoundingBox(); box.union(g.boundingBox); }
  const pad = box.getSize(new T.Vector3()).multiplyScalar(0.03).addScalar(0.005); box.min.sub(pad); box.max.add(pad);
  return box;
}
const lattN = L => L && L.n ? L.n : [3, 3, 3];
function lattRest(box, n, i, j, k) {
  return new T.Vector3(box.min.x + (box.max.x - box.min.x) * i / (n[0] - 1), box.min.y + (box.max.y - box.min.y) * j / (n[1] - 1), box.min.z + (box.max.z - box.min.z) * k / (n[2] - 1));
}
function lattActive(L) { return !!(L && L.d && L.d.some(v => Math.abs(v) > 1e-7)); }
function latticePoints(src, n3, box, L, out) {
  const n = lattN(L), d = L.d, sz = box.getSize(new T.Vector3());
  const bu = new Float32Array(n[0]), bv = new Float32Array(n[1]), bw = new Float32Array(n[2]);
  for (let v = 0; v < n3; v++) {
    const x = src[v*3], y = src[v*3+1], z = src[v*3+2];
    const u = Math.min(1, Math.max(0, (x - box.min.x) / (sz.x || 1))), s = Math.min(1, Math.max(0, (y - box.min.y) / (sz.y || 1))), t = Math.min(1, Math.max(0, (z - box.min.z) / (sz.z || 1)));
    for (let i = 0; i < n[0]; i++) bu[i] = bern(n[0] - 1, i, u);
    for (let j = 0; j < n[1]; j++) bv[j] = bern(n[1] - 1, j, s);
    for (let k = 0; k < n[2]; k++) bw[k] = bern(n[2] - 1, k, t);
    let dx = 0, dy = 0, dz = 0;
    for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
      const w = bu[i] * bv[j] * bw[k]; if (w < 1e-6) continue; const o = ((i * n[1] + j) * n[2] + k) * 3; dx += d[o] * w; dy += d[o+1] * w; dz += d[o+2] * w; }
    out[v*3] = x + dx; out[v*3+1] = y + dy; out[v*3+2] = z + dz;
  }
}
function applyLattice(geo, box, L) {
  const n = lattN(L), d = L.d, a = geo.attributes.position, sz = box.getSize(new T.Vector3());
  const bu = new Float32Array(n[0]), bv = new Float32Array(n[1]), bw = new Float32Array(n[2]);
  for (let v = 0; v < a.count; v++) {
    const x = a.getX(v), y = a.getY(v), z = a.getZ(v);
    const u = Math.min(1, Math.max(0, (x - box.min.x) / (sz.x || 1))), s = Math.min(1, Math.max(0, (y - box.min.y) / (sz.y || 1))), t = Math.min(1, Math.max(0, (z - box.min.z) / (sz.z || 1)));
    for (let i = 0; i < n[0]; i++) bu[i] = bern(n[0] - 1, i, u);
    for (let j = 0; j < n[1]; j++) bv[j] = bern(n[1] - 1, j, s);
    for (let k = 0; k < n[2]; k++) bw[k] = bern(n[2] - 1, k, t);
    let dx = 0, dy = 0, dz = 0;
    for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
      const w = bu[i] * bv[j] * bw[k]; if (w < 1e-6) continue; const o = ((i * n[1] + j) * n[2] + k) * 3;
      dx += d[o] * w; dy += d[o+1] * w; dz += d[o+2] * w;
    }
    a.setXYZ(v, x + dx, y + dy, z + dz);
  }
  a.needsUpdate = true; geo.computeVertexNormals();
}

