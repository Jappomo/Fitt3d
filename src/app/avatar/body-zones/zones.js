/* ================= body zones: slice the avatar on its nearest edge loop and hide zones (display only) =================
   A zone row's slice is one cut: Head = neck, Upper torso = chest, Lower torso = waist, Hips and Legs = the top of the legs,
   Arms = the shoulders. Cuts snap to the closest edge loop. Hiding filters the avatar's drawn triangles only:
   fitting, tape, cages and the body analysis keep using the whole avatar. */
const ZROWS = [
  { k: 'head', label: 'Head', cut: 'neck', zones: ['head'] },
  { k: 'upper', label: 'Upper torso', cut: 'chest', zones: ['upper'] },
  { k: 'arms', label: 'Arms', cut: 'arm', zones: ['armL', 'armR'], lr: true },
  { k: 'lower', label: 'Lower torso', cut: 'waist', zones: ['lower'] },
  { k: 'hips', label: 'Hips', cut: 'leg', zones: ['hips'] },
  { k: 'legs', label: 'Legs', cut: 'leg', zones: ['legL', 'legR'], lr: true }
];
const ZIDS = ['head', 'upper', 'armL', 'armR', 'lower', 'hips', 'legL', 'legR'];
const zEmpty = () => ({ sliced: {}, hidden: {}, off: {} });
S.zones = zEmpty();
let zEdit = null, zOpen = false, zCuts = null;
const saveZones = () => { if (S.avatarKey) DB.putMeta('zones:' + S.avatarKey, S.zones); };
const zRow = k => ZROWS.find(r => r.k === k);
const zIsHidden = z => { const r = ZROWS.find(x => x.zones.includes(z)); return !!(r && S.zones.sliced[r.k] && S.zones.hidden[z]); };
const zHiddenCount = () => ZIDS.filter(zIsHidden).length;
const SCISSORS = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="5.5" r="2.5"/><circle cx="5.5" cy="14.5" r="2.5"/><path d="M7.6 6.9 17 14M7.6 13.1 17 6"/></svg>';
const Z_EYE = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z"/><circle cx="10" cy="10" r="2.4"/></svg>';
const Z_EYE_OFF = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10s3-5.5 8-5.5c1.6 0 3 .5 4.2 1.3M18 10s-3 5.5-8 5.5c-1.6 0-3-.5-4.2-1.3"/><path d="M3 17 17 3"/></svg>';

/* the base plane of a cut (offset 0): point c, normal n (the zone side is along +n) and which vertices make its loops */
function zBase(cut, sd) {
  const B = S.B, span = B.neckY - B.crotchY, up = new T.Vector3(0, 1, 0);
  const ring = k => { const m = S.meas && S.meas[k]; return m && m.ring && m.ring.c ? m.ring.c[1] : null; };
  if (cut === 'neck') return { c: new T.Vector3(B.cx, B.neckY, B.cz), n: up, labels: [NECK, HEAD, TORSO], r: 0.2 };
  if (cut === 'chest') return { c: new T.Vector3(B.cx, Math.min(ring('chest') ?? B.crotchY + 0.7 * span, zArmpitY() - 0.015), B.cz), n: up, labels: [TORSO], r: 0.45 };
  if (cut === 'waist') return { c: new T.Vector3(B.cx, ring('waist') ?? B.crotchY + 0.4 * span, B.cz), n: up, labels: [TORSO], r: 0.45 };
  const lm = B.lm, arm = cut === 'arm';
  const a = arm ? lm.shoulder[sd] : lm.hip[sd], b = arm ? lm.hand[sd] : lm.ankle[sd], n = b.clone().sub(a).normalize();
  let s0 = arm ? 0.1 : 0;
  if (!arm && n.y < -0.3) s0 = Math.max(0, (a.y - (zCrotchY() - 0.005)) / -n.y);
  return { c: a.clone().addScaledVector(n, s0), n, labels: arm ? [ARM] : [LEG], side: sd, r: arm ? 0.12 : 0.16 };
}
/* the real crotch: lowest torso or leg point on the centre line, or the inseam tape when there is one */
function zCrotchY() {
  const B = S.B, m = S.meas && S.meas.inseam; if (m && m.ring && m.ring.c) return m.ring.c[1];
  if (B.zCrotch !== undefined) return B.zCrotch;
  let best = Infinity;
  for (let i = 0; i < B.n; i++) { const L = B.label[i]; if (L !== TORSO && L !== LEG) continue;
    const x = B.pos[i*3], y = B.pos[i*3+1]; if (Math.abs(x - B.cx) > 0.015 || y < B.crotchY - 0.25 || y > B.crotchY + 0.05) continue; if (y < best) best = y; }
  return (B.zCrotch = isFinite(best) ? best : B.crotchY - 0.05);
}
/* where the arms leave the torso: the lowest arm point close to the body */
function zArmpitY() {
  const B = S.B; if (B.zArmpit !== undefined) return B.zArmpit;
  let best = Infinity;
  for (let i = 0; i < B.n; i++) { if (B.label[i] !== ARM) continue; const x = Math.abs(B.pos[i*3] - B.cx), y = B.pos[i*3+1];
    if (x < 1.05 * B.shoulderX && y > B.crotchY && y < best) best = y; }
  return (B.zArmpit = isFinite(best) ? best : B.crotchY + 0.7 * (B.neckY - B.crotchY));
}
/* welded-mesh neighbours, built once per avatar */
function zAdj() {
  const B = S.B; if (B.zAdj) return B.zAdj;
  const deg = new Int32Array(B.n + 1), tr = B.tri;
  for (let t = 0; t < tr.length; t += 3) for (let k = 0; k < 3; k++) { deg[tr[t+k] + 1] += 2; }
  for (let i = 0; i < B.n; i++) deg[i + 1] += deg[i];
  const nb = new Int32Array(deg[B.n]), fill = deg.slice(0, B.n);
  for (let t = 0; t < tr.length; t += 3) for (let k = 0; k < 3; k++) { const a = tr[t+k], b = tr[t+(k+1)%3], c = tr[t+(k+2)%3]; nb[fill[a]++] = b; nb[fill[a]++] = c; }
  return (B.zAdj = { start: deg, nb });
}
/* quads rebuilt from the triangles: an edge is a quad diagonal when it is the longest edge of both its triangles.
   Gives each vertex its quad-edge neighbours and its triangles, for walking real edge loops. */
function zQuads() {
  const B = S.B; if (B.zQuad) return B.zQuad;
  const P = B.pos, tr = B.tri, n = B.n, nt = tr.length / 3;
  const L2 = (a, b) => (P[a*3]-P[b*3]) ** 2 + (P[a*3+1]-P[b*3+1]) ** 2 + (P[a*3+2]-P[b*3+2]) ** 2;
  const key = (a, b) => a < b ? a * n + b : b * n + a;
  const longest = new Map(), count = new Map();
  for (let t = 0; t < nt; t++) {
    const a = tr[t*3], b = tr[t*3+1], c = tr[t*3+2], e = [[a, b, L2(a, b)], [b, c, L2(b, c)], [c, a, L2(c, a)]];
    let m = 0; for (let k = 1; k < 3; k++) if (e[k][2] > e[m][2]) m = k;
    for (let k = 0; k < 3; k++) { const kk = key(e[k][0], e[k][1]); count.set(kk, (count.get(kk) || 0) + 1); if (k === m) longest.set(kk, (longest.get(kk) || 0) + 1); }
  }
  const diag = new Set(); for (const [kk, c] of count) if (c === 2 && longest.get(kk) === 2) diag.add(kk);
  const nbs = Array.from({ length: n }, () => []), tris = Array.from({ length: n }, () => []);
  for (let t = 0; t < nt; t++) {
    const v = [tr[t*3], tr[t*3+1], tr[t*3+2]];
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3]; tris[a].push(t); if (!diag.has(key(a, b))) { if (!nbs[a].includes(b)) nbs[a].push(b); if (!nbs[b].includes(a)) nbs[b].push(a); } }
  }
  return (B.zQuad = { nbs, tris, diag, key });
}
/* walk an edge loop from u->v, going straight through each vertex (the edge that shares no quad with the way in) */
function zWalk(u0, v0, maxSteps, okV) {
  const B = S.B, P = B.pos, tr = B.tri, Q = zQuads(), path = [u0];
  let u = u0, v = v0;
  const third = (t, a, b) => { const x = tr[t*3], y = tr[t*3+1], z = tr[t*3+2]; return x !== a && x !== b ? x : y !== a && y !== b ? y : z; };
  for (let step = 0; step < maxSteps; step++) {
    if (v === u0) return path;
    if (!okV(v)) return null;
    path.push(v);
    const side = new Set();
    for (const t of Q.tris[v]) { const vs = [tr[t*3], tr[t*3+1], tr[t*3+2]]; if (!vs.includes(u)) continue;
      const x = third(t, v, u); side.add(x);
      if (Q.diag.has(Q.key(v, x))) for (const t2 of Q.tris[v]) { const w = [tr[t2*3], tr[t2*3+1], tr[t2*3+2]]; if (w.includes(x) && !w.includes(u)) side.add(third(t2, v, x)); } }
    const cand = Q.nbs[v].filter(w => w !== u && !side.has(w));
    let next = -1;
    if (cand.length === 1) next = cand[0];
    else {
      const pool = cand.length ? cand : Q.nbs[v].filter(w => w !== u);
      const dx = P[v*3]-P[u*3], dy = P[v*3+1]-P[u*3+1], dz = P[v*3+2]-P[u*3+2], dl = Math.hypot(dx, dy, dz) || 1;
      let bs = -2; for (const w of pool) { const ex = P[w*3]-P[v*3], ey = P[w*3+1]-P[v*3+1], ez = P[w*3+2]-P[v*3+2], el = Math.hypot(ex, ey, ez) || 1;
        const sc = (dx*ex + dy*ey + dz*ez) / (dl * el); if (sc > bs) { bs = sc; next = w; } }
      if (bs < 0.2) return null;
    }
    if (next < 0 || (next !== u0 && path.includes(next))) return null;
    u = v; v = next;
  }
  return null;
}
/* the real edge loop closest to the cut: loops through vertices near the plane, closed and once around the axis */
function zFindLoop(base, D, okV, bandOk, cc, u, v, wide) {
  const B = S.B, P = B.pos, n = B.n, Q = zQuads(), seeds = [];
  for (let i = 0; i < n; i++) if (Math.abs(D[i]) < wide && bandOk(i) && okV(i)) {
    const x = P[i*3] - cc.x, y = P[i*3+1] - cc.y, z = P[i*3+2] - cc.z;
    if (Math.hypot(x * u.x + y * u.y + z * u.z, x * v.x + y * v.y + z * v.z) <= base.r) seeds.push(i);
  }
  seeds.sort((a, b) => Math.abs(D[a]) - Math.abs(D[b]));
  const used = new Uint8Array(n); let best = null, bestScore = Infinity, tries = 0;
  for (const s of seeds) {
    if (used[s] || tries > 80) continue; tries++;
    const opts = Q.nbs[s].map(w => { const ex = P[w*3]-P[s*3], ey = P[w*3+1]-P[s*3+1], ez = P[w*3+2]-P[s*3+2], el = Math.hypot(ex, ey, ez) || 1;
      return [w, Math.abs((ex * base.n.x + ey * base.n.y + ez * base.n.z) / el)]; }).sort((a, b) => a[1] - b[1]).slice(0, 2);
    for (const [w, tilt] of opts) {
      if (tilt > 0.7) continue;
      const loop = zWalk(s, w, 400, okV); if (!loop || loop.length < 6) continue;
      loop.forEach(i => (used[i] = 1));
      let wind = 0, prev = null;
      for (let k = 0; k <= loop.length; k++) { const i = loop[k % loop.length], x = P[i*3] - cc.x, y = P[i*3+1] - cc.y, z = P[i*3+2] - cc.z;
        const a = Math.atan2(x * v.x + y * v.y + z * v.z, x * u.x + y * u.y + z * u.z);
        if (prev !== null) { let d = a - prev; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; wind += d; } prev = a; }
      if (Math.abs(Math.abs(wind) - TAU) > 1) continue;
      let mean = 0, mx = 0; for (const i of loop) { mean += D[i]; mx = Math.max(mx, Math.abs(D[i])); } mean /= loop.length;
      if (mx > wide + 0.04) continue;
      const sc = Math.abs(mean); if (sc < bestScore) { bestScore = sc; best = loop; }
      break;
    }
    if (best && bestScore < 0.003) break;
  }
  return best;
}
/* the closed edge path that hugs the cut, then everything beyond it by flood fill.
   vs per vertex: 1 zone side, 0 other side, 2 on the loop, 3 not reached (decided by the plane) */
function zLoopCut(cut, kind) {
  const B = S.B, P = B.pos, L = B.label, n = B.n, base = cut.base, c = base.c, nn = base.n, d0 = cut.d, A = zAdj();
  const limb = kind === 'arm' || kind === 'leg', tol = 0.01, wide = limb ? 0.035 : 0.045;
  const D = new Float32Array(n);
  for (let i = 0; i < n; i++) D[i] = (P[i*3] - c.x) * nn.x + (P[i*3+1] - c.y) * nn.y + (P[i*3+2] - c.z) * nn.z - d0;
  const isA = i => L[i] === ARM || L[i] === HAND, isL = i => L[i] === LEG || L[i] === FOOT;
  const okV = limb ? (i => B.side[i] === base.side && !(kind === 'arm' ? isL(i) : isA(i))) : (i => !isA(i) && !isL(i));
  // band around the plane, near the axis
  const cc = c.clone().addScaledVector(nn, d0), u = new T.Vector3(1, 0, 0); if (Math.abs(nn.x) > 0.9) u.set(0, 0, 1);
  u.sub(nn.clone().multiplyScalar(u.dot(nn))).normalize(); const v = new T.Vector3().crossVectors(nn, u);
  const band = []; let mx = 0, my = 0;
  const bandOk = limb ? (kind === 'arm' ? isA : isL) : (i => base.labels.includes(L[i]) || (L[i] === ARM && Math.abs(P[i*3] - B.cx) < 0.85 * B.shoulderX));
  for (let i = 0; i < n; i++) {
    if (Math.abs(D[i]) > wide || !bandOk(i) || (limb && B.side[i] !== base.side)) continue;
    const x = P[i*3] - cc.x, y = P[i*3+1] - cc.y, z = P[i*3+2] - cc.z, pu = x * u.x + y * u.y + z * u.z, pv = x * v.x + y * v.y + z * v.z;
    if (Math.hypot(pu, pv) > base.r) continue;
    band.push(i); mx += pu; my += pv;
  }
  const res = { vs: null, loop: null };
  let loop = zFindLoop(base, D, i => okV(i) || bandOk(i), bandOk, cc, u, v, wide);
  if (!loop) {
  res.why = 'band:' + band.length; if (band.length < 6) return res;
  mx /= band.length; my /= band.length;
  const inBand = new Int32Array(n).fill(-1); band.forEach((i, k) => { inBand[i] = k; });
  const th0 = band.map(i => { const x = P[i*3] - cc.x, y = P[i*3+1] - cc.y, z = P[i*3+2] - cc.z;
    return Math.atan2((x * v.x + y * v.y + z * v.z) - my, (x * u.x + y * u.y + z * u.z) - mx); });
  const len = (a, b) => Math.hypot(P[a*3] - P[b*3], P[a*3+1] - P[b*3+1], P[a*3+2] - P[b*3+2]);
  const cost = (a, b) => { const e = (Math.abs(D[a]) + Math.abs(D[b])) / 0.05; return len(a, b) * (1 + 2 * e * e) + 4 * Math.abs(D[a] - D[b]); };
  // start: the band vertex closest to the plane; the seam runs through it (angle 0)
  let s = 0; band.forEach((i, k) => { if (Math.abs(D[i]) < Math.abs(D[band[s]])) s = k; });
  const th = th0.map(a => { let r = a - th0[s]; while (r < 0) r += TAU; while (r >= TAU) r -= TAU; return r; });
  // Dijkstra over band edges that do not cross the seam
  const dist = new Float64Array(band.length).fill(Infinity), prev = new Int32Array(band.length).fill(-1), done = new Uint8Array(band.length);
  dist[s] = 0;
  for (;;) {
    let k = -1, bd = Infinity; for (let q = 0; q < band.length; q++) if (!done[q] && dist[q] < bd) { bd = dist[q]; k = q; }
    if (k < 0) break; done[k] = 1; const i = band[k];
    for (let e = A.start[i]; e < A.start[i + 1]; e++) {
      const q = inBand[A.nb[e]]; if (q < 0 || done[q] || Math.abs(th[q] - th[k]) > Math.PI) continue;
      const nd = dist[k] + cost(i, band[q]); if (nd < dist[q]) { dist[q] = nd; prev[q] = k; }
    }
  }
  // close the loop through an edge that crosses the seam back to the start
  let t = -1, tb = Infinity; const si = band[s];
  for (let e = A.start[si]; e < A.start[si + 1]; e++) { const q = inBand[A.nb[e]]; if (q < 0 || Math.abs(th[q] - th[s]) <= Math.PI || !isFinite(dist[q])) continue;
    const tot = dist[q] + cost(band[q], si); if (tot < tb) { tb = tot; t = q; } }
  if (t < 0) { res.why = 'noclose:' + band.length + ':' + dist.filter(isFinite).length; return res; }
  loop = []; for (let k = t; k >= 0; k = prev[k]) loop.push(band[k]);
  if (loop.length < 6) { res.why = 'short'; return res; }
  res.why = 'path';
  } else res.why = 'loop';
  // flood the zone side without crossing the loop
  const vs = new Uint8Array(n).fill(3); loop.forEach(i => (vs[i] = 2));
  const seed = i => (limb ? (kind === 'arm' ? isA(i) : isL(i)) && B.side[i] === base.side : okV(i)) && D[i] > wide + 0.02;
  const stack = []; for (let i = 0; i < n; i++) if (vs[i] === 3 && seed(i)) { vs[i] = 1; stack.push(i); }
  if (!stack.length) { res.why = 'noseed'; return res; }
  let leak = 0, cnt = 0;
  while (stack.length) {
    const i = stack.pop(); cnt++; if (D[i] < -(wide + 0.03)) leak++;
    for (let e = A.start[i]; e < A.start[i + 1]; e++) { const j = A.nb[e]; if (vs[j] !== 3 || !okV(j)) continue; vs[j] = 1; stack.push(j); }
  }
  if (leak > Math.max(20, cnt * 0.01)) { res.why = 'leak:' + leak + '/' + cnt; return res; }          // the loop did not close the zone off: use the plane
  for (let i = 0; i < n; i++) if (vs[i] === 3 && okV(i)) vs[i] = 0;
  res.vs = vs; res.loop = loop; res.D = D; return res;
}
/* snap a cut distance to the closest edge loop: vertices of a loop share (almost) the same distance to the plane */
function zSnap(base, raw) {
  const B = S.B, P = B.pos, c = base.c, n = base.n, W = 0.04, bins = 80, h = new Float32Array(bins), sum = new Float32Array(bins);
  for (let i = 0; i < B.n; i++) {
    if (!base.labels.includes(B.label[i])) continue;
    if (base.side && B.side[i] !== base.side) continue;
    const d = (P[i*3] - c.x) * n.x + (P[i*3+1] - c.y) * n.y + (P[i*3+2] - c.z) * n.z, q = Math.floor((d - raw + W) / (2 * W) * bins);
    if (q < 0 || q >= bins) continue;
    const rr = Math.hypot(P[i*3] - c.x - n.x * d, P[i*3+1] - c.y - n.y * d, P[i*3+2] - c.z - n.z * d); if (rr > base.r) continue;
    h[q]++; sum[q] += d;
  }
  let max = 0; for (let q = 0; q < bins; q++) max = Math.max(max, h[q]);
  if (max < 4) return raw;
  let best = null, bd = Infinity;
  for (let q = 0; q < bins; q++) {
    if (h[q] < Math.max(4, max * 0.3) || (q > 0 && h[q - 1] > h[q]) || (q < bins - 1 && h[q + 1] > h[q])) continue;
    const d = sum[q] / h[q]; if (Math.abs(d - raw) < bd) { bd = Math.abs(d - raw); best = d; }
  }
  return best === null ? raw : best;
}
/* every cut, snapped: { neck, chest, waist: {base, d}, arm/leg: {1: {base, d}, -1: {...}} } */
function zComputeCuts() {
  const off = k => (S.zones.off[k] || 0);
  const one = (cut, sd) => { const base = zBase(cut, sd), o = { base, d: off(cut) }; Object.assign(o, zLoopCut(o, cut)); if (!o.vs) o.d = zSnap(base, o.d); return o; };
  zCuts = { neck: one('neck'), chest: one('chest'), waist: one('waist'), arm: { 1: one('arm', 1), [-1]: one('arm', -1) }, leg: { 1: one('leg', 1), [-1]: one('leg', -1) } };
  return zCuts;
}
const zDist = (cut, x, y, z) => { const c = cut.base.c, n = cut.base.n; return (x - c.x) * n.x + (y - c.y) * n.y + (z - c.z) * n.z - cut.d; };
/* is a triangle beyond a cut: by the flood when the loop closed, else by its centroid */
function zIn(cut, a, b, c, x, y, z) {
  const v = cut.vs;
  if (v) { if (v[a] === 1 || v[b] === 1 || v[c] === 1) return true; if (v[a] === 0 || v[b] === 0 || v[c] === 0) return false; }
  return zDist(cut, x, y, z) >= 0;
}
/* zone of one welded triangle, from its centroid */
function zZoneOf(a, b, c) {
  const B = S.B, P = B.pos, L = B.label, C = zCuts;
  const x = (P[a*3] + P[b*3] + P[c*3]) / 3, y = (P[a*3+1] + P[b*3+1] + P[c*3+1]) / 3, z = (P[a*3+2] + P[b*3+2] + P[c*3+2]) / 3;
  const isA = i => L[i] === ARM || L[i] === HAND, isL = i => L[i] === LEG || L[i] === FOOT;
  const sd = (B.side[a] + B.side[b] + B.side[c]) > 0 ? 1 : -1;
  const ca = C.arm[sd], cl = C.leg[sd];
  if (ca.vs ? (ca.vs[a] === 1 || ca.vs[b] === 1 || ca.vs[c] === 1) : (isA(a) + isA(b) + isA(c) >= 2 && zDist(ca, x, y, z) >= 0)) return sd > 0 ? 2 : 3;
  if (cl.vs ? (cl.vs[a] === 1 || cl.vs[b] === 1 || cl.vs[c] === 1) : (isL(a) + isL(b) + isL(c) >= 2 && zDist(cl, x, y, z) >= 0)) return sd > 0 ? 6 : 7;
  if (zIn(C.neck, a, b, c, x, y, z)) return 0;
  if (zIn(C.chest, a, b, c, x, y, z)) return 1;
  if (zIn(C.waist, a, b, c, x, y, z)) return 4;
  return 5;
}
/* per mesh: the zone of each of its triangles (in the original index order) */
function zClassify() {
  const B = S.B; if (!B || !B.weld) return;
  zComputeCuts();
  (S.bodyMeshes || []).forEach((m, mi) => {
    const g = m.geometry, ud = g.userData;
    if (!ud.zInit) { ud.zInit = true; ud.zFull = g.index; ud.zGroups = g.groups.map(x => ({ ...x })); }
    const off = B.entryOff[mi], full = ud.zFull, n = full ? full.count : g.attributes.position.count, zt = new Uint8Array(n / 3);
    for (let t = 0; t < n; t += 3) {
      const i0 = full ? full.getX(t) : t, i1 = full ? full.getX(t + 1) : t + 1, i2 = full ? full.getX(t + 2) : t + 2;
      zt[t / 3] = zZoneOf(B.weld[off + i0], B.weld[off + i1], B.weld[off + i2]);
    }
    ud.zTri = zt;
  });
}
/* draw only the triangles of visible zones (or everything) */
function zApplyIndex(full) {
  const hid = ZIDS.map(zIsHidden), any = !full && hid.some(Boolean);
  for (const m of S.bodyMeshes || []) {
    const g = m.geometry, ud = g.userData; if (!ud.zInit) continue;
    if (!any || !ud.zTri) { if (g.index !== ud.zFull) { g.setIndex(ud.zFull); g.groups = ud.zGroups.map(x => ({ ...x })); } continue; }
    const src = ud.zFull, zt = ud.zTri, out = [], groups = [];
    const ranges = ud.zGroups.length ? ud.zGroups : [{ start: 0, count: src ? src.count : g.attributes.position.count, materialIndex: 0 }];
    for (const gr of ranges) {
      const start = out.length;
      for (let t = gr.start; t < gr.start + gr.count; t += 3) {
        if (hid[zt[t / 3]]) continue;
        out.push(src ? src.getX(t) : t, src ? src.getX(t + 1) : t + 1, src ? src.getX(t + 2) : t + 2);
      }
      groups.push({ start, count: out.length - start, materialIndex: gr.materialIndex });
    }
    g.setIndex(new T.BufferAttribute(new Uint32Array(out), 1));
    g.groups = ud.zGroups.length ? groups : [];
  }
}
function zRefresh() { if (!S.B) return; zClassify(); zApplyIndex(); if (typeof applyView === 'function') applyView(); if (zEdit) zBuildRings(); renderZones(); }

