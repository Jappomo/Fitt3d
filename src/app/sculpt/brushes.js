/* ---------- sculpt ---------- */
const brush = { tool: 'inflate', radius: 4, strength: 35, mirror: true, ease: null, hard: 0, surf: true, keepOff: true, keepDist: true, pen: 'off', lqReach: 12, lqStretch: 40, lqGrip: 75, lqSmooth: 0 };
const TOOLS = [['inflate', 'Inflate'], ['grab', 'Grab'], ['flatten', 'Flatten'], ['relax', 'Relax'], ['tighten', 'Set ease'], ['pin', 'Pin'], ['blend', 'Transition']];
const TOOL_TIPS = {
  inflate: 'Inflate: pushes the surface out along its normal. Right click pulls it in.',
  smooth: 'Relaxes the cage: evens out the spacing so the cells stay square, like a quad mesh, and smooths bumps. Points slide along the surface and stay wrapped to the body.',
  grab: 'Grab: drags the area under the brush with the mouse.',
  flatten: 'Flatten: presses the area onto the average plane under the brush.',
  blend: 'Paints where this garment keeps the lift it gets from the garment underneath past that garment\'s edge, so the step into the skin becomes a gradual slope. Brighter means more lift. Right click erases. The layers update when you release the brush.',
  construct: 'Restores the spacing the cage had when it was generated: points slide along the surface until each cell is back to its original size, then reproject so the distance from the skin stays the same. Use it to undo stretching and shearing.',
  tighten: 'Set ease: left click moves the surface to the Target ease distance from the skin, tighter or looser. Right click restores the fitted Ease from skin.',
  relax: 'Relax: evens out the cage. Points slide along the surface until every cell is back to the size it had when the cage was made, which undoes stretching and shearing. With Keep distance from skin off it also smooths bumps.',
  pin: 'Pin: paint the areas no brush may move, for example a waistband or a collar. Right click erases, Shift smooths. Pins are painted on the cage and also hold in Liquid cage.'
};
const ring = new T.Mesh(new T.RingGeometry(0.93, 1, 56), new T.MeshBasicMaterial({ color: 0x3fae83, transparent: true, opacity: 0.95, depthTest: false, side: T.DoubleSide }));
ring.renderOrder = 20; ring.visible = false; scene.add(ring);
function makePart(t) {
  const wd = worldData(t, K.mats), g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(wd.W, 3)); g.setIndex(new T.BufferAttribute(wd.w.tris, 1)); g.computeBoundingSphere();
  const proxy = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })); proxy.updateMatrixWorld();
  // fitted (unsculpted) layout per welded point, in bind space: the Construct brush slides back toward it
  const e = K.e, k = editTargetsOf(e).indexOf(t), fp = e.fitPos && e.fitPos[k], sd = e.sculptDelta && e.sculptDelta[k];
  const base = new Float32Array(wd.m * 3);
  const lq = fp && e.liq && e.liq.d[k] && e.liq.d[k].length === fp.length ? e.liq : null, la = lq ? lq.amt / 100 : 0, ld = lq && lq.d[k], ls = lq && lq.s && lq.s[k], sa = (e.sculptAmt ?? 100) / 100;
  for (let i = 0; i < wd.m; i++) { const j = wd.w.rep[i]; for (let c = 0; c < 3; c++) base[i*3+c] = fp ? fp[j*3+c] - (sd ? sd[j*3+c] * sa : 0) - (ld ? (ld[j*3+c] + (ls ? ls[j*3+c] : 0)) * la : 0) : wd.bind[i*3+c]; }
  return { t, wd, proxy, base, N: weldedNormals(wd, K.body) };
}
function fittedEase() { const e = K && K.e; return (e && e.custom && e.custom.fit ? e.custom.fit.ease : 4); }
function cageExtra() { const e = K && K.e; return e && e.proxy && !K.detail ? e.proxy.size * 0.15 : 0; }
function nearBody(x, y, z) { let b = K.body.fine.nearest(x, y, z); if (b < 0) b = K.body.coarse.nearest(x, y, z); return b; }
function startSculpt() {
  const e = S.equipped.get(S.selected); if (!e || !e.mesh || S.busy || S.fitting) return;
  S.sculpting = true; restPose();
  if (!e.fitPos) e.fitPos = editTargetsOf(e).map(t => t.geometry.attributes.position.array.slice());
  K = { e, mats: currentMats(), body: bodyRest(), undo: [], stroke: null };
  K.session = { pos: editTargetsOf(e).map(t => t.geometry.attributes.position.array.slice()), fitPos: e.fitPos.map(a => a.slice()), sculptDelta: e.sculptDelta ? e.sculptDelta.map(a => a.slice()) : null,
    sculptAmt: e.sculptAmt, detail: e.detail ? e.detail.map(a => a.slice()) : null, pinW: e.pinW ? e.pinW.map(a => a && a.slice()) : null };
  K.parts = sessTargets().map(makePart);
  openSec('garmentSec');
  if (['deflate', 'blend', 'liquid', 'cloth', 'smooth', 'construct'].includes(brush.tool) || (brush.tool === 'pin' && isAcc(e))) brush.tool = 'inflate';
  if (brush.ease == null || brush.easeFor !== e.def.id) { brush.ease = fittedEase() + 4; brush.easeFor = e.def.id; }
  if (e.proxy) e.proxy.mesh.visible = cageOn();
  $('#bodyTog').checked = true; S.bodyMeshes.forEach(m => (m.visible = true));
  renderSculptBox(); renderPoses();
  status(`Sculpting ${e.def.name}. Drag on it to shape, drag off it to orbit.`);
}
function sculptCancel() {
  if (!K) return;
  lqFlush(); if (K.clothMode) clStop(true);
  const e = K.e, ss = K.session;
  editTargetsOf(e).forEach((t, k) => { const p = t.geometry.attributes.position; if (ss.pos[k] && ss.pos[k].length === p.array.length) { p.array.set(ss.pos[k]); p.needsUpdate = true; if (!e.proxy) t.geometry.computeVertexNormals(); } });
  e.fitPos = ss.fitPos; e.sculptDelta = ss.sculptDelta; if (K.liquidMode) e.liq = ss.liq; if (K.clothMode) e.cloth = ss.cloth;
  e.sculptAmt = ss.sculptAmt; e.detail = ss.detail; e.pinW = ss.pinW;
  if (K.wrinkleMode) { e.wrk = ss.wrk; e.wrkD = ss.wrkD; e.wrkN = ss.wrkN; }
  const bm = K.blendMode, b0 = K.blend0, cm = K.clothMode;
  deformFromProxy(e);
  endSculpt();
  if (bm) { e.blendW = b0; saveItem(e); relayer(); status(`Discarded transition painting on ${e.def.name}`); return; }
  status(cm ? `Discarded the cloth changes on ${e.def.name}` : `Discarded sculpting on ${e.def.name}`);
}
function endSculpt() {
  if (!K) return;
  lqFlush(); if (K.clothMode) { clStop(true); clArrows(false); }
  if (K.wrinkleMode) { K.wrkDraw = null; wrkHide(); }
  const e = K.e;
  showBlendPaint(false);
  if (K.isolated) isolateView(K, false);
  K.parts.forEach(p => { p.proxy.geometry.dispose(); p.proxy.material.dispose(); });
  if (K.e.proxy) K.e.proxy.mesh.visible = false;
  K = null; S.sculpting = false; ring.visible = false; controls.enabled = true; $('#brushHud').hidden = true;
  setPose(S.pose); renderSculptBox();
  if (typeof saveItem === 'function' && e.fileBuf) saveItem(e);
}
function sculptHit(ev) { setRay(ev); const h = ray.intersectObjects(K.parts.map(p => p.proxy), false)[0]; if (!h) return null; h.part = K.parts.find(p => p.proxy === h.object); return h; }
function showRing(h) {
  if (!h) { ring.visible = false; return; }
  const n = h.face.normal.clone(); if (n.dot(ray.ray.direction) > 0) n.negate();
  ring.position.copy(h.point).addScaledVector(n, 0.002); ring.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), n);
  ring.scale.setScalar(brush.radius / 100); ring.visible = true;
}
function snapshotBind() { const s = K.parts.map(p => p.wd.bind.slice()); if (K.liquidMode) s.liq = liqClone(K.e.liq); return s; }
function commitDiff(before) {
  // fold this change into the fitted base and the persistent sculpt layer
  const e = K.e, ts = editTargetsOf(e);
  if (K.detail) {   // Sculpt on: Garment. The change goes to the garment's own layer, on top of the cage result
    const dt = detailEnsure(e);
    K.parts.forEach((p, k) => { const map = p.wd.w.map, now = p.wd.bind, was = before[k], dd = dt[k];
      for (let j = 0; j < map.length; j++) { const i = map[j]; for (let c = 0; c < 3; c++) { const d = now[i*3+c] - was[i*3+c]; if (d) dd[j*3+c] += d; } }
      p.t.geometry.computeVertexNormals(); p.N = weldedNormals(p.wd, K.body); p.proxy.geometry.computeBoundingSphere(); });
    return;
  }
  const lq = K.liquidMode ? liqEnsure(e) : null;   // Liquid cage edits go to their own layer
  if (!lq && (!e.sculptDelta || e.sculptDelta.length !== ts.length)) e.sculptDelta = ts.map(t => new Float32Array(t.geometry.attributes.position.array.length));
  K.parts.forEach((p, k) => {
    const map = p.wd.w.map, now = p.wd.bind, was = before[k], fp = e.fitPos[k], sd = lq ? lq.d[k] : e.sculptDelta[k];
    for (let j = 0; j < map.length; j++) { const i = map[j];
      for (let c = 0; c < 3; c++) { const d = now[i*3+c] - was[i*3+c]; if (d) { fp[j*3+c] += d; sd[j*3+c] += d; } } }
    if (!e.proxy) p.t.geometry.computeVertexNormals(); p.N = weldedNormals(p.wd, K.body); p.proxy.geometry.computeBoundingSphere();
  });
}
function touch(p) { writeBind(p.t, p.wd); p.proxy.geometry.attributes.position.needsUpdate = true; if (K && K.e.proxy && !K.detail) deformFromProxy(K.e); }
function dab(h, invert) {
  const r = bRadius(), r2 = r * r, s = brush.strength / 100 * (brush.pen === 'strength' ? penP() : 1), P = h.point;
  const centers = [[P.x, P.y, P.z, 1]];
  if (brush.mirror && Math.abs(P.x) > r * 0.5) centers.push([-P.x, P.y, P.z, 1]);
  const painting = brush.tool === 'blend' || brush.tool === 'pin' || brush.tool === 'cloth';
  brushAllow(h, centers, r, { paint: painting });
  const sign = invert ? -1 : 1, B = K.body, M3 = new T.Matrix3();
  const tightTarget = (invert ? fittedEase() : brush.ease) / 1000 + cageExtra();
  // average normal / plane under the brush (for flatten)
  if (painting) { paintBlend(centers, r2, s, invert, K.stroke && K.stroke.mode); return; }
  if (brush.tool === 'relax' || brush.tool === 'smooth' || brush.tool === 'construct') { const md = brush.tool === 'relax' ? (brush.keepDist ? 'construct' : 'smooth') : brush.tool; for (const p of K.parts) if (relaxDab(p, centers, r2, s, md)) touch(p); return; }
  for (const p of K.parts) {
    const W = p.wd.W, N = p.N, m = p.wd.m; let hit = false;
    const src = null;
    for (const [cx, cy, cz] of centers) {
      let fx = 0, fy = 0, fz = 0, px = 0, py = 0, pz = 0, fw = 0;
      if (brush.tool === 'flatten') {
        for (let i = 0; i < m; i++) { const dx = W[i*3]-cx, dy = W[i*3+1]-cy, dz = W[i*3+2]-cz, d2 = dx*dx+dy*dy+dz*dz; if (d2 >= r2) continue;
          const f = (1 - d2 / r2) * p.aw[i]; fx += N[i*3]*f; fy += N[i*3+1]*f; fz += N[i*3+2]*f; px += W[i*3]*f; py += W[i*3+1]*f; pz += W[i*3+2]*f; fw += f; }
        if (!fw) continue; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l; px /= fw; py /= fw; pz /= fw;
      }
      for (let i = 0; i < m; i++) {
        const dx = W[i*3]-cx, dy = W[i*3+1]-cy, dz = W[i*3+2]-cz, d2 = dx*dx+dy*dy+dz*dz; if (d2 >= r2) continue;
        const f = bFall(d2, r2) * p.aw[i]; if (!f) continue; hit = true;
        if (brush.tool === 'inflate') {
          const a = sign * s * f * r * 0.06; addDelta(p.wd, i, N[i*3]*a, N[i*3+1]*a, N[i*3+2]*a);
        } else if (brush.tool === 'tighten') {
          const b = nearBody(W[i*3], W[i*3+1], W[i*3+2]); if (b < 0) continue;
          const nx = B.NB[b*3], ny = B.NB[b*3+1], nz = B.NB[b*3+2];
          const d = (W[i*3] - B.PB[b*3]) * nx + (W[i*3+1] - B.PB[b*3+1]) * ny + (W[i*3+2] - B.PB[b*3+2]) * nz;
          const k = (tightTarget - d) * Math.min(1, s * f * 0.9);
          addDelta(p.wd, i, nx * k, ny * k, nz * k);
        } else if (brush.tool === 'construct') {
          // bind-space pull toward the fitted layout, taken to world space
          M3.fromArray(p.wd.Ai, i * 9).invert(); const e = M3.elements;
          const bx = p.base[i*3] - p.wd.bind[i*3], by = p.base[i*3+1] - p.wd.bind[i*3+1], bz = p.base[i*3+2] - p.wd.bind[i*3+2];
          let tx = e[0]*bx + e[3]*by + e[6]*bz, ty = e[1]*bx + e[4]*by + e[7]*bz, tz = e[2]*bx + e[5]*by + e[8]*bz;
          const b0 = nearBody(W[i*3], W[i*3+1], W[i*3+2]); if (b0 < 0) continue;
          let nx = B.NB[b0*3], ny = B.NB[b0*3+1], nz = B.NB[b0*3+2];
          const d0 = (W[i*3] - B.PB[b0*3]) * nx + (W[i*3+1] - B.PB[b0*3+1]) * ny + (W[i*3+2] - B.PB[b0*3+2]) * nz;
          const tn = tx * nx + ty * ny + tz * nz; tx -= nx * tn; ty -= ny * tn; tz -= nz * tn; // slide along the surface only
          const k = Math.min(1, s * f * 0.8);
          let x = W[i*3] + tx * k, y = W[i*3+1] + ty * k, z = W[i*3+2] + tz * k;
          const b1 = nearBody(x, y, z);
          if (b1 >= 0) { nx = B.NB[b1*3]; ny = B.NB[b1*3+1]; nz = B.NB[b1*3+2];
            const d1 = (x - B.PB[b1*3]) * nx + (y - B.PB[b1*3+1]) * ny + (z - B.PB[b1*3+2]) * nz, c = d0 - d1; // stay shrink-wrapped
            x += nx * c; y += ny * c; z += nz * c; }
          addDelta(p.wd, i, x - W[i*3], y - W[i*3+1], z - W[i*3+2]);
        } else if (brush.tool === 'smooth') {
          const s0 = p.wd.w.start[i], s1 = p.wd.w.start[i+1]; if (s1 === s0) continue;
          let ax = 0, ay = 0, az = 0; for (let q = s0; q < s1; q++) { const j = p.wd.w.nbr[q]; ax += src[j*3]; ay += src[j*3+1]; az += src[j*3+2]; }
          const c = s1 - s0, k = Math.min(1, s * f * 1.4);
          addDelta(p.wd, i, (ax/c - src[i*3]) * k, (ay/c - src[i*3+1]) * k, (az/c - src[i*3+2]) * k);
        } else if (brush.tool === 'flatten') {
          const d = (W[i*3]-px)*fx + (W[i*3+1]-py)*fy + (W[i*3+2]-pz)*fz, k = -d * Math.min(1, s * f * 0.8);
          addDelta(p.wd, i, fx*k, fy*k, fz*k);
        }
      }
    }
    if (hit) { if (brush.tool === 'inflate' || brush.tool === 'flatten') keepOff(p, K.parts.indexOf(p), centers, r2 * 1.3); touch(p); }
  }
}
/* ---------- Smooth / Construct: relax toward the cage's rest spacing ----------
   Every cage edge keeps the length it had when the cage was generated (before shrink-wrap). Diagonals get
   their own rest length, so a cell made of two triangles relaxes like one square quad instead of collapsing
   toward its short diagonal. Points only slide along the body surface; afterwards they are reprojected to
   their distance from the skin (Construct keeps it, Smooth also evens it out to remove bumps). */
