/* ================= proxy cage: low-res driver for detailed garments ================= */
const proxyGroup = new T.Group(); proxyGroup.name = 'ProxyCages'; scene.add(proxyGroup);
const proxyMat = new T.MeshBasicMaterial({ color: 0x3fae83, wireframe: true, transparent: true, opacity: 0.5 });

function buildTopo(m, tris) {
  const sets = Array.from({ length: m }, () => new Set()), vtc = new Int32Array(m + 1);
  for (let t = 0; t < tris.length; t += 3) for (let e = 0; e < 3; e++) { const p = tris[t+e], q = tris[t+(e+1)%3]; sets[p].add(q); sets[q].add(p); vtc[p+1]++; }
  const start = new Int32Array(m + 1); for (let i = 0; i < m; i++) start[i+1] = start[i] + sets[i].size;
  const nbr = new Int32Array(start[m]); for (let i = 0; i < m; i++) { let o = start[i]; for (const j of sets[i]) nbr[o++] = j; }
  for (let i = 0; i < m; i++) vtc[i+1] += vtc[i];
  const vt = new Int32Array(vtc[m]), fill = vtc.slice(0, m);
  for (let t = 0; t < tris.length; t += 3) for (let e = 0; e < 3; e++) vt[fill[tris[t+e]]++] = t / 3;
  return { m, tris, start, nbr, vtStart: vtc, vt };
}
/* vertex-clustering decimation of the garment, then Taubin smoothing: a clean cage without wrinkles */
/* cage source: the garment's own shape (default) or the patch of avatar skin it covers */
