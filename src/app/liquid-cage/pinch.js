/* ---------- the pinch ---------- */
function lqSkin(x, y, z, o) {
  const b = nearBody(x, y, z); if (b < 0) return false;
  const B = K.body; o.nx = B.NB[b*3]; o.ny = B.NB[b*3+1]; o.nz = B.NB[b*3+2];
  o.d = (x - B.PB[b*3]) * o.nx + (y - B.PB[b*3+1]) * o.ny + (z - B.PB[b*3+2]) * o.nz; return true;
}
/* active region of one part: handle weight, mobility (1 in the pinch, fading to 0 at Reach), stroke-start edge lengths and skin heights */
function lqBuild(p, centers, r, R) {
  const W = p.wd.W, m = p.wd.m, st = p.wd.w.start, nbr = p.wd.w.nbr, idx = [], hf = [], hm = [], mob = [], r2 = r * r;
  for (let i = 0; i < m; i++) {
    if (st[i+1] === st[i]) continue;
    let f = 0, mir = 1, mo = 0;
    for (const [cx, cy, cz, sg] of centers) {
      const dx = W[i*3]-cx, dy = W[i*3+1]-cy, dz = W[i*3+2]-cz, d2 = dx*dx+dy*dy+dz*dz; if (d2 >= R * R) continue;
      let a = 1; if (d2 > r2) { const t = 1 - (Math.sqrt(d2) - r) / Math.max(1e-6, R - r); a = t * t * (3 - 2 * t); }
      if (a > mo) mo = a;
      if (d2 < r2) { const g = bFall(d2, r2); if (g > f) { f = g; mir = sg; } }
    }
    if (p.aw) { mo *= p.aw[i]; f *= p.aw[i]; }
    if (mo > 0) { idx.push(i); hf.push(f); hm.push(mir); mob.push(mo); }
  }
  const n = idx.length; if (!n) return null;
  const loc = new Int32Array(m).fill(-1); for (let k = 0; k < n; k++) loc[idx[k]] = k;
  const X = new Float32Array(n * 3), d0 = new Float32Array(n), off = new Int32Array(n + 1), o = {};
  for (let k = 0; k < n; k++) { const i = idx[k]; X[k*3] = W[i*3]; X[k*3+1] = W[i*3+1]; X[k*3+2] = W[i*3+2];
    d0[k] = lqSkin(X[k*3], X[k*3+1], X[k*3+2], o) ? o.d : NaN; off[k+1] = off[k] + st[i+1] - st[i]; }
  const Lr = new Float32Array(off[n]);
  for (let k = 0; k < n; k++) { const i = idx[k]; for (let q = st[i], c = off[k]; q < st[i+1]; q++, c++) { const j = nbr[q];
    Lr[c] = Math.hypot(W[i*3] - W[j*3], W[i*3+1] - W[j*3+1], W[i*3+2] - W[j*3+2]); } }
  return { idx, hf, hm, mob, loc, n, X, X0: X.slice(), d0, off, Lr, mv: new Float32Array(n * 3), N: new Float32Array(n * 3) };
}
/* skin normal of every active point, cached for one drag step (zero where the body is out of range) */
function lqNormals(L) {
  const { n, X, N } = L, o = {};
  for (let k = 0; k < n; k++) { if (lqSkin(X[k*3], X[k*3+1], X[k*3+2], o)) { N[k*3] = o.nx; N[k*3+1] = o.ny; N[k*3+2] = o.nz; } else N[k*3] = N[k*3+1] = N[k*3+2] = 0; }
}
/* dragging: one Jacobi pass that hands every point a share (carry) of the travel of its neighbours since the pinch
   started, so the pull spreads evenly ahead of and behind the pinch and dies out toward Reach. Outside the pinch the
   points only slide on the skin (cached normals), inside it they are free to lift. */
function lqCarry(L, p, carry) {
  const st = p.wd.w.start, nbr = p.wd.w.nbr, { idx, loc, n, X, X0, mv, mob, hf, N } = L;
  for (let k = 0; k < n; k++) {
    const i = idx[k]; let ax = 0, ay = 0, az = 0;
    for (let q = st[i]; q < st[i+1]; q++) { const lj = loc[nbr[q]]; if (lj < 0) continue; ax += X[lj*3] - X0[lj*3]; ay += X[lj*3+1] - X0[lj*3+1]; az += X[lj*3+2] - X0[lj*3+2]; }
    const c = carry / (st[i+1] - st[i]);
    let dx = ax * c - (X[k*3] - X0[k*3]), dy = ay * c - (X[k*3+1] - X0[k*3+1]), dz = az * c - (X[k*3+2] - X0[k*3+2]);
    const nx = N[k*3], ny = N[k*3+1], nz = N[k*3+2], dn = (dx * nx + dy * ny + dz * nz) * (1 - hf[k]); dx -= nx * dn; dy -= ny * dn; dz -= nz * dn;
    const g = 0.9 * mob[k]; mv[k*3] = dx * g; mv[k*3+1] = dy * g; mv[k*3+2] = dz * g;
  }
  for (let q = 0; q < n * 3; q++) X[q] += mv[q];
}
/* settling: one Jacobi pass pulling every active point toward the stroke-start length of its edges, sliding on the skin */
function lqRelax(L, p, gain) {
  const W = p.wd.W, st = p.wd.w.start, nbr = p.wd.w.nbr, { idx, loc, n, X, off, Lr, mv, mob } = L, o = {};
  for (let k = 0; k < n; k++) {
    const i = idx[k], xi = X[k*3], yi = X[k*3+1], zi = X[k*3+2]; let tx = 0, ty = 0, tz = 0, c = 0;
    for (let q = st[i], e = off[k]; q < st[i+1]; q++, e++) {
      const j = nbr[q], lj = loc[j]; let xj, yj, zj;
      if (lj >= 0) { xj = X[lj*3]; yj = X[lj*3+1]; zj = X[lj*3+2]; } else { xj = W[j*3]; yj = W[j*3+1]; zj = W[j*3+2]; }
      const dx = xi - xj, dy = yi - yj, dz = zi - zj, len = Math.hypot(dx, dy, dz); if (len < 1e-7 || !Lr[e]) continue;
      const s = Lr[e] / len; tx += xj + dx * s; ty += yj + dy * s; tz += zj + dz * s; c++;
    }
    if (!c) { mv[k*3] = mv[k*3+1] = mv[k*3+2] = 0; continue; }
    let dx = tx / c - xi, dy = ty / c - yi, dz = tz / c - zi;
    if (lqSkin(xi, yi, zi, o)) { const dn = dx * o.nx + dy * o.ny + dz * o.nz; dx -= o.nx * dn; dy -= o.ny * dn; dz -= o.nz * dn; }
    const g = gain * mob[k]; mv[k*3] = dx * g; mv[k*3+1] = dy * g; mv[k*3+2] = dz * g;
  }
  for (let q = 0; q < n * 3; q++) X[q] += mv[q];
}
function lqWrite(L, p) {
  const W = p.wd.W, { idx, n, X } = L;
  for (let k = 0; k < n; k++) { const i = idx[k], dx = X[k*3] - W[i*3], dy = X[k*3+1] - W[i*3+1], dz = X[k*3+2] - W[i*3+2];
    if (dx || dy || dz) addDelta(p.wd, i, dx, dy, dz); }
}
/* while dragging: D is the total mouse travel since the pinch started */
function lqDrag(L, p, D, stretch) {
  const { n, X, X0, hf, hm, d0 } = L, carry = 1 - 0.12 * stretch / 100, o = {};
  lqNormals(L);
  for (let it = 0; it < 16; it++) {
    lqCarry(L, p, carry);
    for (let k = 0; k < n; k++) { const f = hf[k]; if (!f) continue;
      X[k*3] += (X0[k*3] + D.x * hm[k] - X[k*3]) * f; X[k*3+1] += (X0[k*3+1] + D.y - X[k*3+1]) * f; X[k*3+2] += (X0[k*3+2] + D.z - X[k*3+2]) * f; }
  }
  // the pinch can lift, but nothing sinks below the height it had over the skin
  for (let k = 0; k < n; k++) { if (Number.isNaN(d0[k]) || !lqSkin(X[k*3], X[k*3+1], X[k*3+2], o)) continue;
    const s = o.d < d0[k] ? d0[k] - o.d : (d0[k] - o.d) * (1 - hf[k]) * 0.6;   // outside the pinch it clings to the skin, so pushed fabric slides instead of buckling
    X[k*3] += o.nx * s; X[k*3+1] += o.ny * s; X[k*3+2] += o.nz * s; }
  lqWrite(L, p);
}
/* after release: slide toward even tension (less with more Grip), then go back to the skin by the fraction a */
function lqSettle(L, p, a, grip) {
  const { n, X, X0, d0 } = L, relax = (1 - grip / 100) ** 1.5 * 0.6, o = {};
  if (relax > 0.001) for (let it = 0; it < 3; it++) lqRelax(L, p, relax);
  for (let k = 0; k < n; k++) {
    if (!Number.isNaN(d0[k]) && lqSkin(X[k*3], X[k*3+1], X[k*3+2], o)) { const s = (d0[k] - o.d) * a; X[k*3] += o.nx * s; X[k*3+1] += o.ny * s; X[k*3+2] += o.nz * s; }
    else for (let c = 0; c < 3; c++) X[k*3+c] += (X0[k*3+c] - X[k*3+c]) * a;   // too far from the body to find the skin: go home
  }
  lqWrite(L, p);
}
function beginLiquid(h) {
  const r = bRadius(), R = r + brush.lqReach / 100, P = h.point;
  const n = new T.Vector3(); camera.getWorldDirection(n);
  K.stroke.plane = new T.Plane().setFromNormalAndCoplanarPoint(n, P); K.stroke.p0 = P.clone();
  const centers = [[P.x, P.y, P.z, 1]]; if (brush.mirror && Math.abs(P.x) > r * 0.5) centers.push([-P.x, P.y, P.z, -1]);
  brushAllow(h, centers, R, { facing: false });   // fabric wraps around a limb, so only reach across the mesh counts here
  K.stroke.liq = K.parts.map(p => lqBuild(p, centers, r, R));
}
function moveLiquid(ev) {
  setRay(ev); const P1 = new T.Vector3();
  if (!ray.ray.intersectPlane(K.stroke.plane, P1)) return;
  const D = P1.sub(K.stroke.p0);
  K.parts.forEach((p, k) => { const L = K.stroke.liq[k]; if (!L) return; lqDrag(L, p, D, brush.lqStretch); touch(p); });
}
const LQ_FRAMES = 14;
function lqStep() {
  const s = K.stroke, last = ++s.frame >= LQ_FRAMES;
  K.parts.forEach((p, k) => { const L = s.liq[k]; if (!L) return; lqSettle(L, p, last ? 1 : 0.4, brush.lqGrip); if (last) lqSettle(L, p, 1, 100); touch(p); });
  return last;
}
function lqFinish() { const s = K.stroke; s.raf = 0; commitDiff(s.before); K.stroke = null; liqAfterEdit(); renderSculptBox(); }
function releaseLiquid() {
  const s = K.stroke; s.settling = true; s.frame = 0; ring.visible = false;
  const tick = () => { if (!K || K.stroke !== s) return; if (lqStep()) lqFinish(); else s.raf = requestAnimationFrame(tick); };
  s.raf = requestAnimationFrame(tick);
}
/* finish a settle that is still animating (before undo, cancel or leaving the mode) */
function lqFlush() {
  if (!K || !K.stroke || !K.stroke.liq) return;
  const s = K.stroke; if (s.raf) cancelAnimationFrame(s.raf);
  if (!s.settling) { s.settling = true; s.frame = 0; }
  while (!lqStep()) { /* run the rest now */ }
  lqFinish();
}
function startLiquid() {
  const e = S.equipped.get(S.selected); if (!e || isAcc(e) || !SETTINGS.exp.liquidCage) return;
  startSculpt(); if (!K) return;
  K.liquidMode = true; K.session.liq = liqClone(e.liq); brush.tool = 'liquid'; renderSculptBox();
  status(`Liquid cage on ${e.def.name}. Pinch the fabric, drag it and let go.`);
}
function liquidPanelHTML(e, nm) {
  const L = e.liq, relax = brush.tool === 'construct', amt = L ? Math.round(L.amt) : 100, sm = L ? Math.round(L.sm) : brush.lqSmooth;
  return `<div class="mode-bar"><span>Liquid cage</span><b>${nm}</b><span class="exp-tag">Experimental</span></div>
    <div class="row-l"><span class="lbl">Brush${pTip(LQ_TIPS.pinch + ' ' + LQ_TIPS.relax + ' Ctrl Z undoes the last step.', 'About the brushes')}</span><div class="mb-seg" role="group" aria-label="Brush"><button type="button" data-lqtool="liquid" aria-pressed="${!relax}" data-tip="${pq(LQ_TIPS.pinch)}">Pinch</button><button type="button" data-lqtool="construct" aria-pressed="${relax}" data-tip="${pq(LQ_TIPS.relax)}">Relax</button></div></div>
    <div class="sliders">
      ${pSlider('radius', 'Size', LQ_TIPS.radius, 0.5, 25, 0.5, brush.radius, `${brush.radius.toFixed(1)} cm`)}
      ${pSlider('lqReach', 'Reach', LQ_TIPS.lqReach, 2, 40, 1, brush.lqReach, `${brush.lqReach} cm`, null, relax)}
      ${pSlider('lqStretch', 'Stretch', LQ_TIPS.lqStretch, 0, 100, 1, brush.lqStretch, `${Math.round(brush.lqStretch)}%`, null, relax)}
      ${pSlider('lqGrip', 'Grip', LQ_TIPS.lqGrip, 0, 100, 1, brush.lqGrip, `${Math.round(brush.lqGrip)}%`, null, relax)}
      ${pSlider('strength', 'Strength', LQ_TIPS.strength, 1, 100, 1, Math.round(brush.strength), `${Math.round(brush.strength)}%`, null, !relax)}
    </div>
    ${pHead('Options')}
    <div class="pg-checks">
      ${pCheck('br-mirror', 'Mirror left and right', BR_TIPS.mirror, brush.mirror)}
      ${pCheck('br-surf', 'Surface only', BR_TIPS.surf, brush.surf)}
    </div>
    ${pHead('Whole effect')}
    <div class="sliders">
      ${pSlider('lqAmt', 'Intensity', LQ_TIPS.amt, 0, 100, 1, amt, `${amt}%`, 'data-lq="amt"', !L)}
      ${pSlider('lqSm', 'Skin smoothing', LQ_TIPS.sm, 0, 100, 1, sm, `${sm}%`, 'data-lq="sm"')}
    </div>
    <div class="pg-btns">
      ${pBtn('sUndo', 'Undo', P_IC.undo)}${pBtn('sFix', 'Fix clipping', P_IC.fix)}
      ${pBtn('lqRelaxAll', 'Relax all', P_IC.relax, LQ_TIPS.relaxAll)}${pBtn('lqReset', 'Reset', P_IC.reset, LQ_TIPS.reset, !L)}
    </div>
    <div class="done-row"><button class="btn" type="button" id="sCancel">Cancel</button><button class="btn primary" type="button" id="sDone">Done</button></div>`;
}
$('#sculptBox').addEventListener('click', ev => {
  if (!K || !K.liquidMode) return; const t = ev.target.closest('button'); if (!t) return;
  if (t.dataset.lqtool) { lqFlush(); brush.tool = t.dataset.lqtool; renderSculptBox(); }
  else if (t.id === 'lqRelaxAll') liqRelaxAll();
  else if (t.id === 'lqReset') liqReset();
});
$('#sculptBox').addEventListener('input', ev => {
  const k = ev.target.dataset.lq; if (!k || !K || !K.liquidMode) return; const v = +ev.target.value, o = $('#bo-' + ev.target.id.slice(3)); if (o) o.textContent = `${v}%`;
  if (k === 'amt') liqSetAmt(v, false);
});
$('#sculptBox').addEventListener('change', ev => {
  const k = ev.target.dataset.lq; if (!k || !K || !K.liquidMode) return; const v = +ev.target.value;
  if (k === 'amt') liqSetAmt(v, true);
  else { lqFlush(); brush.lqSmooth = v; if (K.e.liq) { K.e.liq.sm = v; liqResmooth(); status(v ? `Skin smoothing ${v}%` : 'Skin smoothing off'); } }
});
