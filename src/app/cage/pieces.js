/* ---------- connected pieces and their roles ---------- */
function cageIslands(G, h, roles, body) {
  const n = G.n, par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const find = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  const tr = G.tris; for (let t = 0; t < tr.length; t += 3) { const a = find(tr[t]), b = find(tr[t+1]), c = find(tr[t+2]); par[b] = a; par[find(c)] = a; }
  const byRoot = new Map(), comp = new Int32Array(n).fill(-1), used = new Uint8Array(n); for (let t = 0; t < tr.length; t++) used[tr[t]] = 1;
  for (let i = 0; i < n; i++) { if (!used[i]) continue; const r = find(i); let o = byRoot.get(r); if (!o) byRoot.set(r, o = { verts: [], area: 0, tris: 0, first: i }); o.verts.push(i); }
  const list = [...byRoot.values()]; list.forEach((o, k) => o.verts.forEach(v => (comp[v] = k)));
  const P = G.P;
  for (let t = 0; t < tr.length; t += 3) { const a = tr[t], b = tr[t+1], c = tr[t+2], o = list[comp[a]];
    const ux = P[b*3]-P[a*3], uy = P[b*3+1]-P[a*3+1], uz = P[b*3+2]-P[a*3+2], vx = P[c*3]-P[a*3], vy = P[c*3+1]-P[a*3+1], vz = P[c*3+2]-P[a*3+2];
    o.area += Math.hypot(uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx) / 2; o.tris++; }
  for (const o of list) { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity], c = [0, 0, 0];
    for (const v of o.verts) for (let a = 0; a < 3; a++) { const x = P[v*3+a]; mn[a] = Math.min(mn[a], x); mx[a] = Math.max(mx[a], x); c[a] += x; }
    o.diag = Math.hypot(mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]); o.c = c.map(x => x / o.verts.length); o.mn = mn; o.mx = mx; }
  // stable keys: rounded centre + vertex count, so overrides survive re-imports of the same file
  list.forEach(o => { o.key = o.c.map(x => Math.round(x * 200)).join('_') + '_' + o.verts.length; });
  list.sort((a, b) => b.area - a.area);
  list.forEach((o, k) => { o.comp = k; o.verts.forEach(v => (comp[v] = k)); });
  const main = list[0];
  // the main shell's surface, for the overlay test
  const mv = main.verts, mp = new Float32Array(mv.length * 3); mv.forEach((v, k) => { mp[k*3] = P[v*3]; mp[k*3+1] = P[v*3+1]; mp[k*3+2] = P[v*3+2]; });
  let el = 0, ec = 0; for (let t = 0; t < tr.length && ec < 4000; t += 3) if (comp[tr[t]] === 0) { el += Math.hypot(P[tr[t]*3]-P[tr[t+1]*3], P[tr[t]*3+1]-P[tr[t+1]*3+1], P[tr[t]*3+2]-P[tr[t+1]*3+2]); ec++; }
  const reach = 1.5 * h + (ec ? el / ec : 0), mh = buildHash(mp, mv.length, reach);
  for (const o of list) {
    let auto;
    if (o === main) auto = 'shell';
    else if (o.diag < 2.2 * h || o.area < (1.1 * h) ** 2) auto = 'rigid';
    else {
      const step = Math.max(1, Math.floor(o.verts.length / 400)); let near = 0, tot = 0;
      for (let k = 0; k < o.verts.length; k += step) { const v = o.verts[k], j = mh.nearest(P[v*3], P[v*3+1], P[v*3+2]); tot++;
        if (j >= 0 && Math.hypot(mp[j*3]-P[v*3], mp[j*3+1]-P[v*3+1], mp[j*3+2]-P[v*3+2]) <= reach) near++; }
      auto = near / tot >= 0.7 ? 'overlay' : 'shell';
    }
    o.auto = auto; o.role = (roles && roles[o.key]) || auto;
    if (o === main && o.role !== 'shell') o.role = 'shell';   // something has to carry the cage
  }
  const inner = cageWalls(G, list, comp, h, body, roles && roles.__walls);
  return { list, comp, inner };
}
/* garments modelled with thickness: an outer and an inner wall joined at the hems. Each face looks straight behind
   itself; if it finds a face of the same piece facing the other way within a short distance, the two are a wall pair
   and the one closer to the body is the inside. Only the outside builds the cage; the inside and the rims follow it. */
function cageWalls(G, list, comp, h, body, wallsMode) {
  const P = G.P, tr = G.tris, nt = tr.length / 3, inner = new Uint8Array(nt);
  const hasBody = body && body.PB;
  const fn = new Float32Array(nt * 3), fc = new Float32Array(nt * 3), fa = new Float32Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = tr[t*3], b = tr[t*3+1], c = tr[t*3+2]; if (list[comp[a]].role !== 'shell') continue;
    const ux = P[b*3]-P[a*3], uy = P[b*3+1]-P[a*3+1], uz = P[b*3+2]-P[a*3+2], vx = P[c*3]-P[a*3], vy = P[c*3+1]-P[a*3+1], vz = P[c*3+2]-P[a*3+2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx, l = Math.hypot(nx, ny, nz) || 1;
    fn[t*3] = nx / l; fn[t*3+1] = ny / l; fn[t*3+2] = nz / l; fa[t] = l / 2;
    fc[t*3] = (P[a*3]+P[b*3]+P[c*3]) / 3; fc[t*3+1] = (P[a*3+1]+P[b*3+1]+P[c*3+1]) / 3; fc[t*3+2] = (P[a*3+2]+P[b*3+2]+P[c*3+2]) / 3;
  }
  // of a wall pair, the one closer to the body: compared along the body's outward direction at the pair's middle
  const closerToBody = (t, q, o) => {
    const mx = (fc[t*3] + fc[q*3]) / 2, my = (fc[t*3+1] + fc[q*3+1]) / 2, mz = (fc[t*3+2] + fc[q*3+2]) / 2;
    let dx = mx - o.c[0], dy = 0, dz = mz - o.c[2];   // no body: away from the piece's vertical axis
    if (hasBody) { let b = body.fine.nearest(mx, my, mz); if (b < 0) b = body.coarse.nearest(mx, my, mz);
      if (b >= 0) { dx = mx - body.PB[b*3]; dy = my - body.PB[b*3+1]; dz = mz - body.PB[b*3+2]; const l = Math.hypot(dx, dy, dz);
        if (l < 0.01) { dx = body.NB[b*3]; dy = body.NB[b*3+1]; dz = body.NB[b*3+2]; } } }
    return (fc[t*3] - fc[q*3]) * dx + (fc[t*3+1] - fc[q*3+1]) * dy + (fc[t*3+2] - fc[q*3+2]) * dz < 0;
  };
  // a modelled cloth thickness is a few millimetres; anything further is the other side of a sleeve or a tube, not a wall
  const reach = Math.min(1.5 * h, 0.012);
  const hit = (t, o) => {   // ray from t's centre straight behind it, against face o (Moller-Trumbore)
    const a = tr[o*3], b = tr[o*3+1], c = tr[o*3+2], dx = -fn[t*3], dy = -fn[t*3+1], dz = -fn[t*3+2];
    const e1x = P[b*3]-P[a*3], e1y = P[b*3+1]-P[a*3+1], e1z = P[b*3+2]-P[a*3+2], e2x = P[c*3]-P[a*3], e2y = P[c*3+1]-P[a*3+1], e2z = P[c*3+2]-P[a*3+2];
    const px = dy*e2z - dz*e2y, py = dz*e2x - dx*e2z, pz = dx*e2y - dy*e2x, det = e1x*px + e1y*py + e1z*pz; if (Math.abs(det) < 1e-14) return Infinity;
    const tx = fc[t*3]-P[a*3], ty = fc[t*3+1]-P[a*3+1], tz = fc[t*3+2]-P[a*3+2], u = (tx*px + ty*py + tz*pz) / det; if (u < -0.02 || u > 1.02) return Infinity;
    const qx = ty*e1z - tz*e1y, qy = tz*e1x - tx*e1z, qz = tx*e1y - ty*e1x, v = (dx*qx + dy*qy + dz*qz) / det; if (v < -0.02 || u + v > 1.02) return Infinity;
    return (e2x*qx + e2y*qy + e2z*qz) / det;
  };
  list.forEach((o, k) => {
    o.walls = false; if (o.role !== 'shell') return;
    const faces = []; for (let t = 0; t < nt; t++) if (comp[tr[t*3]] === k) faces.push(t);
    let el = 0; for (const t of faces) el += Math.sqrt(fa[t] * 2); el /= faces.length || 1;
    const cell = Math.max(reach * 0.5 + el, 0.005), grid = new Map(), key = (i, j, l) => (i * 73856093) ^ (j * 19349663) ^ (l * 83492791);
    for (const t of faces) { const kk = key(Math.floor(fc[t*3] / cell), Math.floor(fc[t*3+1] / cell), Math.floor(fc[t*3+2] / cell)); let a = grid.get(kk); if (!a) grid.set(kk, a = []); a.push(t); }
    const partner = new Map(); let paired = 0;
    for (const t of faces) {
      const x = fc[t*3] - fn[t*3] * reach * 0.5, y = fc[t*3+1] - fn[t*3+1] * reach * 0.5, z = fc[t*3+2] - fn[t*3+2] * reach * 0.5;
      const ci = Math.floor(x / cell), cj = Math.floor(y / cell), ck = Math.floor(z / cell); let best = -1, bs = reach;
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let l = ck - 1; l <= ck + 1; l++) {
        const a = grid.get(key(i, j, l)); if (!a) continue;
        for (const q of a) { if (q === t || fn[q*3]*fn[t*3] + fn[q*3+1]*fn[t*3+1] + fn[q*3+2]*fn[t*3+2] > -0.5) continue;
          const s = hit(t, q); if (s > 0.0003 && s < bs) { bs = s; best = q; } } }
      if (best >= 0) { partner.set(t, best); paired += fa[t]; }
    }
    if (paired < 0.3 * o.area) return;
    o.walls = true;
    // split the piece into walls: paired faces joined across smooth edges. The rims (unpaired faces) are left out,
    // so even rounded hems cannot join the outer wall to the inner one. Each wall then votes once with its pairs.
    const fpar = new Map(); for (const t of partner.keys()) fpar.set(t, t);
    const ff = x => { while (fpar.get(x) !== x) { const g = fpar.get(fpar.get(x)); fpar.set(x, g); x = g; } return x; };
    const em = new Map(), adj = new Map(); faces.forEach(t => adj.set(t, []));
    for (const t of faces) for (let e = 0; e < 3; e++) { const a = tr[t*3+e], b = tr[t*3+(e+1)%3], kk = a < b ? a * G.n + b : b * G.n + a; const q = em.get(kk);
      if (q === undefined) { em.set(kk, t); continue; }
      adj.get(t).push(q); adj.get(q).push(t);
      if (partner.has(t) && partner.has(q) && fn[q*3]*fn[t*3] + fn[q*3+1]*fn[t*3+1] + fn[q*3+2]*fn[t*3+2] > 0.3) fpar.set(ff(t), ff(q)); }
    const vote = new Map(), mixed = new Set();
    for (const [t, q] of partner) { const r = ff(t); vote.set(r, (vote.get(r) || 0) + (closerToBody(t, q, o) ? fa[t] : -fa[t])); if (partner.has(q) && ff(q) === r) mixed.add(r); }
    for (const [t, q] of partner) { const r = ff(t); inner[t] = mixed.has(r) ? (closerToBody(t, q, o) ? 1 : 0) : (vote.get(r) > 0 ? 1 : 0); }
    // rims and other unpaired faces take the side most of their neighbours are on
    const lab = new Map(); for (const t of partner.keys()) lab.set(t, inner[t] ? 1 : -1);
    for (let it = 0; it < 8; it++) for (const t of faces) { if (partner.has(t)) continue; let f = 0; for (const n of adj.get(t)) f += lab.get(n) || 0; if (f) lab.set(t, f > 0 ? 1 : -1); }
    for (const t of faces) if (!partner.has(t)) inner[t] = (lab.get(t) || -1) > 0 ? 1 : 0;
    // never drop both sides of a pair: that would leave a hole in the cage
    for (const [t, q] of partner) if (inner[t] && inner[q]) { if (closerToBody(t, q, o)) inner[q] = 0; else inner[t] = 0; }
    // safety: if this would remove most of the piece, the detection is not trustworthy, keep everything
    let removed = 0; for (const t of faces) if (inner[t]) removed += fa[t];
    if (removed > 0.62 * o.area || (wallsMode && wallsMode[o.key] === 'off')) { for (const t of faces) inner[t] = 0; o.walls = false; o.wallsOff = removed <= 0.62 * o.area; return; }
  });
  return inner;
}
