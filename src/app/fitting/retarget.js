/* ================= landmark retarget (experimental, Settings > Experimental) =================
   A garment remembers the landmarks of the avatar it was first fitted on: 14 segments from the mapped joints
   (torso, head, upper arm, forearm, hand, thigh, shin, foot per side), each with body cross-sections (rings).
   On another avatar, with the setting on, the placed garment is reshaped segment by segment before fitting:
   direction and length from the joints, width and depth from the rings. The fitting core itself is unchanged. */
function bodyRegions() {
  // 0 torso, 1 head and neck, 2 arm +X, 3 arm -X, 4 leg +X, 5 leg -X
  const B = S.B; if (B._reg) return B._reg;
  const n = B.n, R = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const L = B.label[i], sd = B.side[i] > 0 ? 0 : 1;
    R[i] = (L === ARM || L === HAND) ? 2 + sd : (L === LEG || L === FOOT) ? 4 + sd : (L === HEAD || L === NECK) ? 1 : 0; }
  return (B._reg = R);
}
const SEG_REG = { torso: 1 << 0, head: 1 << 1, 'uarm+': 1 << 2, 'farm+': 1 << 2, 'hand+': 1 << 2, 'uarm-': 1 << 3, 'farm-': 1 << 3, 'hand-': 1 << 3,
  'thigh+': 1 << 4, 'shin+': 1 << 4, 'foot+': 1 << 4, 'thigh-': 1 << 5, 'shin-': 1 << 5, 'foot-': 1 << 5 };
const SEG_RINGS = { torso: [0, 0.2, 0.4, 0.6, 0.8, 1], head: [0.25, 0.7], uarm: [0.15, 0.5, 0.85], farm: [0.2, 0.8], hand: [0.5], thigh: [0.1, 0.5, 0.9], shin: [0.2, 0.8], foot: [0.5] };
const SEG_IDS = Object.keys(SEG_REG);
function segFrame(u, fwd) {
  let wx = fwd[0], wy = fwd[1], wz = fwd[2]; let d = wx*u[0] + wy*u[1] + wz*u[2];
  wx -= u[0]*d; wy -= u[1]*d; wz -= u[2]*d; let l = Math.hypot(wx, wy, wz);
  if (l < 0.35) { wx = 0; wy = 1; wz = 0; d = u[1]; wx -= u[0]*d; wy -= u[1]*d; wz -= u[2]*d; l = Math.hypot(wx, wy, wz) || 1; }
  wx /= l; wy /= l; wz /= l;
  return { v: [wy*u[2] - wz*u[1], wz*u[0] - wx*u[2], wx*u[1] - wy*u[0]], w: [wx, wy, wz] };
}
// the avatar's landmark segments in its CURRENT pose (mapped joints; body landmarks for unrigged avatars)
function poseMarks() {
  const B = S.B; if (!B) return null;
  const H = B.H || 1.75, fwd = [0, 0, B.face || 1], J = {};
  const wp = o => { const v = o.getWorldPosition(new T.Vector3()); return [v.x, v.y, v.z]; };
  let b = null;
  if (S.skeleton) { try { b = detectPoseBones(S.poseBones || S.skeleton.bones, B.cx, S.boneMap); } catch (e) { b = null; } }
  const sideOf = p => (p[0] - B.cx) >= 0 ? '+' : '-';
  if (b && b.neck && b.arm[1] && b.arm[-1] && b.thigh[1] && b.thigh[-1]) {
    for (const sd of [1, -1]) for (const k of ['arm', 'fore', 'hand', 'thigh', 'shin', 'foot']) if (b[k][sd]) J[k + sd] = wp(b[k][sd]);
    J.neck = wp(b.neck); J.head = b.head ? wp(b.head) : [J.neck[0], J.neck[1] + 0.05 * H, J.neck[2]];
  } else {
    const lm = B.lm; if (!lm) return null;
    const P = v => [v.x, v.y, v.z];
    for (const sd of [1, -1]) {
      J['arm' + sd] = P(lm.shoulder[sd]); J['hand' + sd] = P(lm.hand[sd]); J['fore' + sd] = J['arm' + sd].map((c, i) => (c + J['hand' + sd][i]) / 2);
      J['thigh' + sd] = P(lm.hip[sd]); J['foot' + sd] = P(lm.ankle[sd]); J['shin' + sd] = J['thigh' + sd].map((c, i) => (c + J['foot' + sd][i]) / 2);
    }
    J.neck = [B.cx, B.neckY, B.cz || 0]; J.head = [B.cx, B.headBaseY, B.headCZ || B.cz || 0];
  }
  const segs = {};
  const add = (id, a, bb) => { if (!a || !bb) return; const d = [bb[0]-a[0], bb[1]-a[1], bb[2]-a[2]], len = Math.hypot(...d); if (len < 1e-4) return;
    const u = d.map(c => c / len), fr = segFrame(u, fwd); segs[id] = { id, a, b: bb, len, u, v: fr.v, w: fr.w, rings: [] }; };
  const hipC = J['thigh1'] && J['thigh-1'] ? J['thigh1'].map((c, i) => (c + J['thigh-1'][i]) / 2) : null;
  add('torso', hipC, J.neck);
  if (J.head) { const d = [J.head[0]-J.neck[0], J.head[1]-J.neck[1], J.head[2]-J.neck[2]], l = Math.hypot(...d) || 1; add('head', J.neck, [J.head[0] + d[0]/l*0.11*H, J.head[1] + d[1]/l*0.11*H, J.head[2] + d[2]/l*0.11*H]); }
  for (const sd of [1, -1]) {
    const a = J['arm' + sd], f = J['fore' + sd], hd = J['hand' + sd];
    if (a) { const s = sideOf(a); add('uarm' + s, a, f); add('farm' + s, f, hd);
      if (f && hd) { const d = [hd[0]-f[0], hd[1]-f[1], hd[2]-f[2]], l = Math.hypot(...d) || 1; add('hand' + s, hd, [hd[0]+d[0]/l*0.1*H, hd[1]+d[1]/l*0.1*H, hd[2]+d[2]/l*0.1*H]); } }
    const t = J['thigh' + sd], sh = J['shin' + sd], ft = J['foot' + sd];
    if (t) { const s = sideOf(t); add('thigh' + s, t, sh); add('shin' + s, sh, ft);
      if (ft) add('foot' + s, ft, [ft[0] + fwd[0]*0.13*H, ft[1] - 0.035*H, ft[2] + fwd[2]*0.13*H]); }
  }
  // rings: robust cross-section of the body regions belonging to each segment
  const { PB } = posedBody(), R = bodyRegions(), n = B.n, slab = 0.012 * H / 1.75;
  for (const id in segs) {
    const sg = segs[id], key = id.replace(/[+-]$/, ''), ts = SEG_RINGS[key], mask = SEG_REG[id];
    const vs = ts.map(() => []), ws = ts.map(() => []);
    for (let i = 0; i < n; i++) {
      if (!((mask >> R[i]) & 1)) continue;
      const rx = PB[i*3]-sg.a[0], ry = PB[i*3+1]-sg.a[1], rz = PB[i*3+2]-sg.a[2], ax = rx*sg.u[0] + ry*sg.u[1] + rz*sg.u[2];
      for (let k = 0; k < ts.length; k++) if (Math.abs(ax - ts[k] * sg.len) < slab) { vs[k].push(rx*sg.v[0] + ry*sg.v[1] + rz*sg.v[2]); ws[k].push(rx*sg.w[0] + ry*sg.w[1] + rz*sg.w[2]); }
    }
    const pct = (a, f) => a[Math.min(a.length - 1, Math.max(0, Math.floor(f * (a.length - 1))))];
    for (let k = 0; k < ts.length; k++) {
      const a = vs[k].sort((x, y) => x - y), c = ws[k].sort((x, y) => x - y);
      if (a.length < 8) { sg.rings.push({ t: ts[k], ok: false }); continue; }
      const v0 = pct(a, 0.03), v1 = pct(a, 0.97), w0 = pct(c, 0.03), w1 = pct(c, 0.97);
      sg.rings.push({ t: ts[k], ok: true, cv: (v0 + v1) / 2, cw: (w0 + w1) / 2, ev: Math.max(0.008, (v1 - v0) / 2), ew: Math.max(0.008, (w1 - w0) / 2) });
    }
    const good = sg.rings.filter(r => r.ok);
    if (!good.length) { const e = key === 'torso' ? 0.12 : key === 'head' ? 0.08 : 0.045; sg.rings = ts.map(t => ({ t, ok: true, cv: 0, cw: 0, ev: e, ew: e })); }
    else sg.rings = sg.rings.map(r => r.ok ? r : { ...good.reduce((p, q) => Math.abs(q.t - r.t) < Math.abs(p.t - r.t) ? q : p), t: r.t });
  }
  return { v: 1, H, cx: B.cx, fwd, segs };
}
const marksJSON = m => m && JSON.parse(JSON.stringify(m, (k, v) => typeof v === 'number' ? Math.round(v * 1e5) / 1e5 : v));
function ringAt(sg, t) {
  const R = sg.rings; if (t <= R[0].t) return R[0]; if (t >= R[R.length - 1].t) return R[R.length - 1];
  for (let k = 1; k < R.length; k++) if (t <= R[k].t) { const a = R[k-1], b = R[k], f = (t - a.t) / ((b.t - a.t) || 1);
    return { cv: a.cv + (b.cv - a.cv) * f, cw: a.cw + (b.cw - a.cw) * f, ev: a.ev + (b.ev - a.ev) * f, ew: a.ew + (b.ew - a.ew) * f }; }
  return R[R.length - 1];
}
function marksDiff(A, Bm) {
  if (!A || !Bm) return Infinity; let d = 0;
  for (const id in A.segs) { const a = A.segs[id], b = Bm.segs[id]; if (!b) return Infinity;
    d = Math.max(d, Math.hypot(a.a[0]-b.a[0], a.a[1]-b.a[1], a.a[2]-b.a[2]), Math.hypot(a.b[0]-b.b[0], a.b[1]-b.b[1], a.b[2]-b.b[2]));
    for (let k = 0; k < a.rings.length && k < b.rings.length; k++) d = Math.max(d, Math.abs(a.rings[k].ev - b.rings[k].ev), Math.abs(a.rings[k].ew - b.rings[k].ew)); }
  return d;
}
// per-point segment weights: distance to each segment axis in units of the local body radius, smoothed over the mesh
function segWeights(P, m, A, adj, iters) {
  const ids = SEG_IDS.filter(id => A.segs[id]), ns = ids.length, Wt = new Float32Array(m * ns), sc = new Float32Array(ns);
  for (let i = 0; i < m; i++) {
    const x = P[i*3], y = P[i*3+1], z = P[i*3+2]; let mn = Infinity;
    for (let s = 0; s < ns; s++) { const g = A.segs[ids[s]];
      const rx = x - g.a[0], ry = y - g.a[1], rz = z - g.a[2];
      const t = (rx*g.u[0] + ry*g.u[1] + rz*g.u[2]) / g.len, tc = Math.max(0, Math.min(1, t));
      const qx = rx - g.u[0]*tc*g.len, qy = ry - g.u[1]*tc*g.len, qz = rz - g.u[2]*tc*g.len;
      const rg = ringAt(g, tc), rad = Math.max(0.025, (rg.ev + rg.ew) / 2);
      const ov = qx*g.v[0] + qy*g.v[1] + qz*g.v[2] - rg.cv, ow = qx*g.w[0] + qy*g.w[1] + qz*g.w[2] - rg.cw;
      const ext = (t < 0 ? -t : t > 1 ? t - 1 : 0) * g.len;
      const d = Math.hypot(ov / Math.max(0.02, rg.ev), ow / Math.max(0.02, rg.ew)) + ext / rad;
      sc[s] = d; if (d < mn) mn = d;
    }
    let sum = 0;
    for (let s = 0; s < ns; s++) { const w = Math.exp(-2.2 * (sc[s] - mn)); Wt[i*ns+s] = w < 0.02 ? 0 : w; sum += Wt[i*ns+s]; }
    for (let s = 0; s < ns; s++) Wt[i*ns+s] /= sum || 1;
  }
  if (adj && iters) smoothField(Wt, ns, adj, iters);
  return { ids, ns, Wt };
}
function warpPoints(P, m, A, Bm, sw, out, rowOf) {
  const hr = (Bm.H || 1.75) / (A.H || 1.75), segs = sw.ids.map(id => [A.segs[id], Bm.segs[id]]);
  for (let i = 0; i < m; i++) {
    const x = P[i*3], y = P[i*3+1], z = P[i*3+2], row = rowOf ? rowOf[i] : i; let ox = 0, oy = 0, oz = 0, tw = 0;
    for (let s = 0; s < sw.ns; s++) {
      const w = sw.Wt[row*sw.ns+s]; if (!w) continue;
      const [a, b] = segs[s]; if (!b) continue;
      const rx = x - a.a[0], ry = y - a.a[1], rz = z - a.a[2];
      const ax = rx*a.u[0] + ry*a.u[1] + rz*a.u[2], t = ax / a.len;
      const v = rx*a.v[0] + ry*a.v[1] + rz*a.v[2], ww = rx*a.w[0] + ry*a.w[1] + rz*a.w[2];
      const tc = Math.max(0, Math.min(1, t)), ra = ringAt(a, tc), rb = ringAt(b, tc);
      const fv = Math.max(0.6, Math.min(1.7, rb.ev / ra.ev)), fw = Math.max(0.6, Math.min(1.7, rb.ew / ra.ew));
      const v2 = rb.cv + (v - ra.cv) * fv, w2 = rb.cw + (ww - ra.cw) * fw;
      const ax2 = t < 0 ? ax * hr : t > 1 ? b.len + (ax - a.len) * hr : t * b.len;
      ox += w * (b.a[0] + b.u[0]*ax2 + b.v[0]*v2 + b.w[0]*w2);
      oy += w * (b.a[1] + b.u[1]*ax2 + b.v[1]*v2 + b.w[1]*w2);
      oz += w * (b.a[2] + b.u[2]*ax2 + b.v[2]*v2 + b.w[2]*w2); tw += w;
    }
    if (tw > 1e-6) { out[i*3] = ox / tw; out[i*3+1] = oy / tw; out[i*3+2] = oz / tw; } else { out[i*3] = x; out[i*3+1] = y; out[i*3+2] = z; }
  }
  return out;
}
/* the retarget a garment needs right now: from the landmarks of the avatar it was first fitted on to the current
   ones, in the current (fitting) pose. Records the landmarks the first time. null = nothing to do. */
function retargetPlan(src) {
  let cur = null; try { cur = poseMarks(); } catch (e) { console.warn('landmarks unavailable', e); return null; }
  if (!cur) return null;
  if (!src.marks) { src.marks = marksJSON(cur); src.marksNew = true; return null; }
  if (!SETTINGS.exp.retarget || src.marks.v !== 1) return null;
  if (marksDiff(src.marks, cur) < 0.002) return null;
  return { A: src.marks, B: cur };
}
// reshape a placed garment geometry (positions and authored normals) with a plan
function retargetGeo(plan, geo) {
  if (!plan) return geo;
  const Wl = weldGeo(geo), sw = segWeights(Wl.pos, Wl.m, plan.A, Wl, 12);
  const out = new Float32Array(Wl.m * 3); warpPoints(Wl.pos, Wl.m, plan.A, plan.B, sw, out);
  const na = geo.attributes.normal, pa = geo.attributes.position, n = Wl.map.length;
  if (na) { const Q = new Float32Array(n * 3), Q2 = new Float32Array(n * 3), e = 0.004;
    for (let j = 0; j < n; j++) { const i = Wl.map[j]; for (let d = 0; d < 3; d++) Q[j*3+d] = Wl.pos[i*3+d] + e * na.array[j*3+d]; }
    warpPoints(Q, n, plan.A, plan.B, sw, Q2, Wl.map);
    for (let j = 0; j < n; j++) { const i = Wl.map[j]; const x = Q2[j*3] - out[i*3], y = Q2[j*3+1] - out[i*3+1], z = Q2[j*3+2] - out[i*3+2], l = Math.hypot(x, y, z) || 1; na.array[j*3] = x / l; na.array[j*3+1] = y / l; na.array[j*3+2] = z / l; }
    na.needsUpdate = true; }
  for (let j = 0; j < n; j++) { const i = Wl.map[j]; pa.array[j*3] = out[i*3]; pa.array[j*3+1] = out[i*3+1]; pa.array[j*3+2] = out[i*3+2]; }
  pa.needsUpdate = true;
  return geo;
}
// the fitting ghost shows the reshaped garment while the plan is active
let ghostT = 0;
function ghostRetargetSchedule() { clearTimeout(ghostT); ghostT = setTimeout(ghostRetargetNow, 160); }
function ghostRetargetNow() {
  if (!F || !F.ghost) return;
  const plan = SETTINGS.exp.retarget && F.src.marks ? retargetPlan(F.src) : null;
  if (!plan && !F.ghostWarped) return;
  const M = placeMatrix(F.src);
  F.ghost.children.forEach((mesh, k) => { const part = F.src.parts[k]; if (!part) return;
    if (mesh.geometry !== part.geo) mesh.geometry.dispose();
    if (!plan) { mesh.geometry = part.geo; return; }
    const geo = part.geo.clone(); geo.applyMatrix4(M); retargetGeo(plan, geo); mesh.geometry = geo; });
  F.ghostWarped = !!plan;
  if (plan) F.ghost.matrix.identity(); else F.ghost.matrix.copy(placeMatrix(F.src));
  F.ghost.matrixWorldNeedsUpdate = true;
}

