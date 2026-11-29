/* ---------- cross-section loops of a welded body cut by a plane ---------- */
function rigSlice(B, p, nrm, maxR) {
  const P = B.pos, tri = B.tri, n = B.n, d = new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = (P[i*3] - p.x) * nrm.x + (P[i*3+1] - p.y) * nrm.y + (P[i*3+2] - p.z) * nrm.z;
  const id = new Map(), pts = [], par = [], segs = [];
  const find = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  const ep = (a, b) => { const k = a < b ? a * n + b : b * n + a; let v = id.get(k);
    if (v === undefined) { const t = d[a] / (d[a] - d[b]); v = pts.length / 3; pts.push(P[a*3] + (P[b*3] - P[a*3]) * t, P[a*3+1] + (P[b*3+1] - P[a*3+1]) * t, P[a*3+2] + (P[b*3+2] - P[a*3+2]) * t); par.push(v); id.set(k, v); }
    return v; };
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t], b = tri[t+1], c = tri[t+2], sa = d[a] >= 0, sb = d[b] >= 0, sc = d[c] >= 0;
    if (sa === sb && sb === sc) continue;
    const e = []; if (sa !== sb) e.push(ep(a, b)); if (sb !== sc) e.push(ep(b, c)); if (sc !== sa) e.push(ep(c, a));
    if (e.length === 2) { par[find(e[0])] = find(e[1]); segs.push(e[0], e[1]); }
  }
  const L = new Map();
  for (let s = 0; s < segs.length; s += 2) {
    const a = segs[s], b = segs[s+1], r = find(a);
    const ax = pts[a*3], ay = pts[a*3+1], az = pts[a*3+2], bx = pts[b*3], by = pts[b*3+1], bz = pts[b*3+2], len = Math.hypot(bx - ax, by - ay, bz - az);
    let o = L.get(r); if (!o) L.set(r, o = { sx: 0, sy: 0, sz: 0, L: 0, minx: Infinity, maxx: -Infinity, minz: Infinity, maxz: -Infinity });
    o.sx += (ax + bx) / 2 * len; o.sy += (ay + by) / 2 * len; o.sz += (az + bz) / 2 * len; o.L += len;
    o.minx = Math.min(o.minx, ax, bx); o.maxx = Math.max(o.maxx, ax, bx); o.minz = Math.min(o.minz, az, bz); o.maxz = Math.max(o.maxz, az, bz);
  }
  const out = [];
  for (const o of L.values()) { if (o.L <= 0) continue; o.c = rigV(o.sx / o.L, o.sy / o.L, o.sz / o.L); o.w = o.maxx - o.minx; o.dz = o.maxz - o.minz; if (maxR && o.c.distanceTo(p) > maxR) continue; out.push(o); }
  return out;
}
const UP = rigV(0, 1, 0);
function rigCentral(B, y) {
  const ls = rigSlice(B, rigV(0, y, 0), UP), cx = B.cx;
  const span = ls.filter(l => l.minx < cx && l.maxx > cx).sort((a, b) => b.L - a.L)[0];
  return span || ls.sort((a, b) => Math.abs(a.c.x - cx) - Math.abs(b.c.x - cx))[0] || null;
}
function rigFeatures(B) {
  const H = B.maxY - B.minY, cx = B.cx, P = B.pos;
  let crotch = B.minY + 0.47 * H;
  for (let y = B.minY + 0.3 * H; y < B.minY + 0.7 * H; y += 0.004 * H) {
    if (rigSlice(B, rigV(0, y, 0), UP).some(l => l.minx < cx - 0.004 * H && l.maxx > cx + 0.004 * H)) { crotch = y; break; }
  }
  const span = B.maxY - crotch; let neck = crotch + 0.72 * span, best = Infinity;
  for (let v = 0.6; v <= 0.9; v += 0.01) { const y = crotch + v * span, l = rigCentral(B, y); if (l && l.w < best) { best = l.w; neck = y; } }
  const chest = rigCentral(B, crotch + 0.5 * (neck - crotch));
  const tip = {};
  for (const sd of [1, -1]) { let bi = -1, bv = -Infinity; for (let i = 0; i < B.n; i++) { if (P[i*3+1] < B.minY + 0.25 * H) continue; const v = sd * (P[i*3] - cx); if (v > bv) { bv = v; bi = i; } }
    tip[sd] = bi >= 0 ? rigV(P[bi*3], P[bi*3+1], P[bi*3+2]) : rigV(cx + sd * 0.4 * H, B.minY + 0.5 * H, 0); }
  return { H, cx, minY: B.minY, maxY: B.maxY, crotch, neck, chestW: chest ? chest.w : 0.3 * H, chestD: chest ? chest.dz : 0.2 * H, tip };
}
const rigSide = (R, b) => { const dx = b.P.x - R.F.cx; return Math.abs(dx) < 0.012 * R.F.H ? 0 : Math.sign(dx); };

