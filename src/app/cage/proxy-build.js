function buildProxy(welds, h, body) {
  for (let attempt = 0; attempt < 4; attempt++, h *= 0.6) {
    const key = new Map(), acc = [], cnt = [];
    const seeds = welds.map(w => {
      const map = new Int32Array(w.m);
      for (let i = 0; i < w.m; i++) {
        const x = w.pos[i*3], y = w.pos[i*3+1], z = w.pos[i*3+2];
        const k = ((Math.floor(x / h) + 1000) * 2001 + (Math.floor(y / h) + 1000)) * 2001 + (Math.floor(z / h) + 1000);
        let id = key.get(k); if (id === undefined) { id = cnt.length; key.set(k, id); acc.push(0, 0, 0); cnt.push(0); }
        acc[id*3] += x; acc[id*3+1] += y; acc[id*3+2] += z; cnt[id]++; map[i] = id;
      }
      return map;
    });
    const nc = cnt.length, seen = new Set(), T3 = [];
    welds.forEach((w, k) => { const map = seeds[k];
      for (let t = 0; t < w.tris.length; t += 3) {
        const a = map[w.tris[t]], b = map[w.tris[t+1]], c = map[w.tris[t+2]];
        if (a === b || b === c || a === c) continue;
        const s = [a, b, c].sort((p, q) => p - q), kk = (s[0] * nc + s[1]) * nc + s[2];
        if (seen.has(kk)) continue; seen.add(kk); T3.push(a, b, c);
      } });
    if (T3.length < 24) continue;
    // compact to used clusters
    const remap = new Int32Array(nc).fill(-1); let m = 0;
    for (const v of T3) if (remap[v] < 0) remap[v] = m++;
    const P = new Float32Array(m * 3);
    for (let c = 0; c < nc; c++) if (remap[c] >= 0) { const o = remap[c]; P[o*3] = acc[c*3] / cnt[c]; P[o*3+1] = acc[c*3+1] / cnt[c]; P[o*3+2] = acc[c*3+2] / cnt[c]; }
    const tris = new Uint32Array(T3.map(v => remap[v]));
    const topo = buildTopo(m, tris);
    // Taubin smoothing (shrink-free)
    const tmp = new Float32Array(m * 3);
    for (let it = 0; it < 10; it++) {
      const lam = it % 2 ? -0.53 : 0.5; tmp.set(P);
      for (let i = 0; i < m; i++) { const s0 = topo.start[i], s1 = topo.start[i+1]; if (s1 === s0) continue;
        let ax = 0, ay = 0, az = 0; for (let q = s0; q < s1; q++) { const j = topo.nbr[q]; ax += tmp[j*3]; ay += tmp[j*3+1]; az += tmp[j*3+2]; }
        const c = s1 - s0; P[i*3] += (ax / c - tmp[i*3]) * lam; P[i*3+1] += (ay / c - tmp[i*3+1]) * lam; P[i*3+2] += (az / c - tmp[i*3+2]) * lam; }
    }
    // face orientation: outward from the body, frozen so normals stay stable through sculpting and unposing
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
    return { P, topo, fs, seeds: seeds.map(s => s.map(c => remap[c])), h };
  }
  throw new Error('proxy');
}
function proxyNormals(P, topo, fs, out) {
  const tr = topo.tris, N = out || new Float32Array(topo.m * 3); N.fill(0);
  for (let t = 0; t < tr.length; t += 3) {
    const a = tr[t], b = tr[t+1], c = tr[t+2], s = fs[t/3];
    const ux = P[b*3]-P[a*3], uy = P[b*3+1]-P[a*3+1], uz = P[b*3+2]-P[a*3+2], vx = P[c*3]-P[a*3], vy = P[c*3+1]-P[a*3+1], vz = P[c*3+2]-P[a*3+2];
    const nx = (uy*vz-uz*vy)*s, ny = (uz*vx-ux*vz)*s, nz = (ux*vy-uy*vx)*s;
    N[a*3] += nx; N[a*3+1] += ny; N[a*3+2] += nz; N[b*3] += nx; N[b*3+1] += ny; N[b*3+2] += nz; N[c*3] += nx; N[c*3+1] += ny; N[c*3+2] += nz;
  }
  for (let i = 0; i < topo.m; i++) { const l = Math.hypot(N[i*3], N[i*3+1], N[i*3+2]) || 1; N[i*3] /= l; N[i*3+1] /= l; N[i*3+2] /= l; }
  proxyTangents(P, topo, N);
  return N;
}
/* a smooth tangent per cage point, carried by the point's first edge: frames no longer jump between triangles.
   The angle to that edge is fixed the first time (a world-up based field), so the field turns with the surface. */
function proxyTangents(P, topo, N) {
  const m = topo.m, Tn = N.tan && N.tan.length === m * 3 ? N.tan : (N.tan = new Float32Array(m * 3));
  const first = !topo.tanAng; if (first) topo.tanAng = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    const nx = N[i*3], ny = N[i*3+1], nz = N[i*3+2];
    let ex = 1, ey = 0, ez = 0;
    if (topo.start[i+1] > topo.start[i]) { const j = topo.nbr[topo.start[i]]; ex = P[j*3]-P[i*3]; ey = P[j*3+1]-P[i*3+1]; ez = P[j*3+2]-P[i*3+2]; }
    let d = ex*nx + ey*ny + ez*nz; ex -= nx*d; ey -= ny*d; ez -= nz*d; let l = Math.hypot(ex, ey, ez);
    if (l < 1e-9) { ex = 1 - nx*nx; ey = -nx*ny; ez = -nx*nz; l = Math.hypot(ex, ey, ez) || 1; }
    ex /= l; ey /= l; ez /= l;
    const bx = ny*ez - nz*ey, by = nz*ex - nx*ez, bz = nx*ey - ny*ex;
    if (first) {
      let rx = 0, ry = 1, rz = 0.3; d = rx*nx + ry*ny + rz*nz; rx -= nx*d; ry -= ny*d; rz -= nz*d;
      topo.tanAng[i] = Math.atan2(rx*bx + ry*by + rz*bz, rx*ex + ry*ey + rz*ez);
    }
    const c = Math.cos(topo.tanAng[i]), s = Math.sin(topo.tanAng[i]);
    Tn[i*3] = ex*c + bx*s; Tn[i*3+1] = ey*c + by*s; Tn[i*3+2] = ez*c + bz*s;
  }
}
