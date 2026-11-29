/* ---------- brush helpers shared by Sculpt and Liquid cage ---------- */
const penP = () => (brush.pen === 'off' || !K || K.pen == null ? 1 : K.pen);
const bRadius = () => brush.radius / 100 * (brush.pen === 'size' ? 0.3 + 0.7 * penP() : 1);
const cageOn = () => !!VIEW.cage && !(K && K.detail);
function cageSync() { if (K && K.e.proxy && !K.e.proxy.mesh.userData.paintMat) K.e.proxy.mesh.visible = cageOn(); }
/* the meshes the session edits: the cage, the garment itself when it has none, or the garment on top of its cage (Sculpt on: Garment) */
function sessTargets() { return K && K.detail ? targetsOf(K.e) : editTargetsOf(K.e); }
/* brush weight from the squared distance to the brush centre: Falloff 0 is the soft bell, 100 a flat top with a short edge */
function bFall(d2, r2) {
  const h = brush.hard / 100 * 0.9; if (!h) return (1 - d2 / r2) ** 2;
  const t = Math.sqrt(d2 / r2); if (t <= h) return 1; const x = (t - h) / (1 - h); return (1 - x * x) ** 2;
}
/* pins: painted per cage point, 1 = no brush moves it */
function pinWeights(e) {
  const ts = editTargetsOf(e);
  if (!e.pinW || e.pinW.length !== ts.length) e.pinW = ts.map(() => null);
  return ts.map((t, k) => { const m = weldOf(t.geometry).m; if (!e.pinW[k] || e.pinW[k].length !== m) e.pinW[k] = new Float32Array(m); return e.pinW[k]; });
}
const hasPins = e => !!(e.pinW && e.pinW.some(a => a && a.some(x => x > 0)));
const paintWeights = e => (K && K.clothMode ? clothWeights(e) : K && !K.blendMode && brush.tool === 'pin' ? pinWeights(e) : blendWeights(e));
/* what the next dab may move, per point, in p.aw (0 to 1). Pins take their share away. With Surface only a point
   counts when it can be reached from the spot under the cursor across the mesh without leaving the brush, and (facing
   true) faces the same way: not the far side of a sleeve, not the other leg, not a part that only happens to be near. */
function brushAllow(h, centers, R, opt) {
  const R2 = R * R, paint = opt && opt.paint, facing = !(opt && opt.facing === false);
  const pins = !paint && !K.detail && K.e.pinW ? pinWeights(K.e) : null;
  let far = null;   // seed of every mirrored centre: the nearest point of any part
  if (brush.surf && h) far = centers.map(([cx, cy, cz], ci) => { if (!ci) return null; let best = null, bd = R2 * 0.36;
    K.parts.forEach(p => { const W = p.wd.W; for (let i = 0; i < p.wd.m; i++) { const dx = W[i*3]-cx, dy = W[i*3+1]-cy, dz = W[i*3+2]-cz, d2 = dx*dx+dy*dy+dz*dz; if (d2 < bd) { bd = d2; best = [p, i]; } } });
    return best; });
  K.parts.forEach((p, k) => {
    const m = p.wd.m, W = p.wd.W, N = p.N, st = p.wd.w.start, nbr = p.wd.w.nbr, aw = p.aw || (p.aw = new Float32Array(m));
    if (!brush.surf || !h) aw.fill(1);
    else {
      aw.fill(0); const seen = p.seen || (p.seen = new Uint8Array(m));
      centers.forEach(([cx, cy, cz], ci) => {
        let seeds;
        if (!ci) { if (p !== h.part || !h.face) return; seeds = [h.face.a, h.face.b, h.face.c]; }
        else { if (!far[ci] || far[ci][0] !== p) return; seeds = [far[ci][1]]; }
        let nx = 0, ny = 0, nz = 0; for (const s of seeds) { nx += N[s*3]; ny += N[s*3+1]; nz += N[s*3+2]; }
        const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        seen.fill(0); const stack = [];
        for (const s of seeds) { if (s < m && !seen[s]) { seen[s] = 1; aw[s] = 1; stack.push(s); } }
        while (stack.length) { const i = stack.pop();
          for (let q = st[i]; q < st[i+1]; q++) { const j = nbr[q]; if (seen[j]) continue; seen[j] = 1;
            const dx = W[j*3]-cx, dy = W[j*3+1]-cy, dz = W[j*3+2]-cz; if (dx*dx+dy*dy+dz*dz >= R2) continue;
            let a = 1; if (facing) { const t = (N[j*3]*nx + N[j*3+1]*ny + N[j*3+2]*nz + 0.3) / 0.5; if (t <= 0) continue; if (t < 1) a = t * t * (3 - 2 * t); }
            if (a > aw[j]) aw[j] = a; stack.push(j); } }
      });
    }
    const pw = pins && pins[k]; if (pw && pw.length === m) for (let i = 0; i < m; i++) if (pw[i]) aw[i] *= 1 - pw[i];
  });
}
/* Keep off skin: a point a brush pushed closer to the body than it was when the stroke began (or than the fitted ease,
   whichever is closer) goes back out to that distance */
function keepOff(p, k, centers, r2, list) {
  const st = K.stroke; if (!brush.keepOff || !st || !st.W0 || !st.W0[k]) return;
  const W = p.wd.W, W0 = st.W0[k], f0 = st.f0[k] || (st.f0[k] = new Float32Array(p.wd.m).fill(NaN)), floor = fittedEase() / 1000 + cageExtra(), o = {};
  const fix = i => {
    if (Number.isNaN(f0[i])) f0[i] = lqSkin(W0[i*3], W0[i*3+1], W0[i*3+2], o) ? Math.min(floor, o.d) : -1e9;
    if (f0[i] < -1e8 || !lqSkin(W[i*3], W[i*3+1], W[i*3+2], o) || o.d >= f0[i]) return;
    const s = f0[i] - o.d; addDelta(p.wd, i, o.nx * s, o.ny * s, o.nz * s); };
  if (list) { for (let q = 0; q < list.length; q += 3) fix(list[q]); return; }
  for (let i = 0; i < p.wd.m; i++) { if (p.aw && !p.aw[i]) continue;
    for (const [cx, cy, cz] of centers) { const dx = W[i*3]-cx, dy = W[i*3+1]-cy, dz = W[i*3+2]-cz; if (dx*dx+dy*dy+dz*dz < r2) { fix(i); break; } } }
}
