/* ================= Cage builder: sort the parts, remesh the fabric =================
   1. All parts are welded into one surface and split into connected pieces.
   2. Each piece gets a role: shell (the fabric, gets a cage), overlay (pockets, collars, inner walls that sit on
      the shell: no cage of its own, follows the shell), rigid (buttons, rivets, pulls: rides the shell as a
      solid object). Roles can be overridden per piece.
   3. The shells are remeshed to an even edge length (split / collapse / flip / relax), with their open borders
      (hems, cuffs, necklines) resampled and kept exactly on the garment's border. */
const ROLE_LABEL = { shell: 'Shell', overlay: 'Overlay', rigid: 'Rigid' };

function cageWeldAll(welds, h) {
  const q = 1e-4, key = new Map(), gid = welds.map(w => new Int32Array(w.m)), P = [];
  welds.forEach((w, k) => { for (let i = 0; i < w.m; i++) {
    const x = w.pos[i*3], y = w.pos[i*3+1], z = w.pos[i*3+2], s = Math.round(x / q) + ',' + Math.round(y / q) + ',' + Math.round(z / q);
    let id = key.get(s); if (id === undefined) { id = P.length / 3; key.set(s, id); P.push(x, y, z); } gid[k][i] = id; } });
  const n = P.length / 3, seen = new Set(), T3 = [];
  welds.forEach((w, k) => { const g = gid[k];
    for (let t = 0; t < w.tris.length; t += 3) { const a = g[w.tris[t]], b = g[w.tris[t+1]], c = g[w.tris[t+2]]; if (a === b || b === c || a === c) continue;
      const s = [a, b, c].sort((x, y) => x - y), kk = (s[0] * n + s[1]) * n + s[2]; if (seen.has(kk)) continue; seen.add(kk); T3.push(a, b, c); } });
  const G = { n, P: new Float64Array(P), tris: new Int32Array(T3), gid };
  return h ? cageStitch(G, Math.min(0.25 * h, 0.004)) : G;
}
/* pieces cut along a seam whose border points almost touch are joined, so the cage stays in one piece there */
function cageStitch(G, tol) {
  const { n, P, tris } = G, ec = new Map();
  for (let t = 0; t < tris.length; t += 3) for (let e = 0; e < 3; e++) { const a = tris[t+e], b = tris[t+(e+1)%3], k = a < b ? a * n + b : b * n + a; ec.set(k, (ec.get(k) || 0) + 1); }
  const bset = new Set(); for (const [k, c] of ec) if (c === 1) { bset.add(Math.floor(k / n)); bset.add(k % n); }
  const B = [...bset]; if (!B.length) return G;
  const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const find = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  for (let t = 0; t < tris.length; t += 3) { par[find(tris[t+1])] = find(tris[t]); par[find(tris[t+2])] = find(tris[t]); }
  const comp = new Int32Array(n); for (let i = 0; i < n; i++) comp[i] = find(i);
  const bp = new Float32Array(B.length * 3); B.forEach((v, k) => { bp[k*3] = P[v*3]; bp[k*3+1] = P[v*3+1]; bp[k*3+2] = P[v*3+2]; });
  const hs = buildHash(bp, B.length, Math.max(tol, 1e-4)), to = new Int32Array(n); for (let i = 0; i < n; i++) to[i] = i;
  let joined = 0;
  B.forEach((v, k) => { const j = hs.nearest(P[v*3], P[v*3+1], P[v*3+2], q => comp[B[q]] !== comp[v]); if (j < 0) return; const u = B[j];
    if (Math.hypot(P[u*3]-P[v*3], P[u*3+1]-P[v*3+1], P[u*3+2]-P[v*3+2]) <= tol) { const a = Math.min(to[u], to[v]); to[u] = to[v] = a; joined++; } });
  if (!joined) return G;
  const T3 = [], seen = new Set();
  for (let t = 0; t < tris.length; t += 3) { const a = to[tris[t]], b = to[tris[t+1]], c = to[tris[t+2]]; if (a === b || b === c || a === c) continue;
    const s = [a, b, c].sort((x, y) => x - y), kk = (s[0] * n + s[1]) * n + s[2]; if (seen.has(kk)) continue; seen.add(kk); T3.push(a, b, c); }
  return { n, P, tris: new Int32Array(T3), gid: G.gid.map(g => g.map(i => to[i])) };
}

