/* ---------- layer transition ----------
   Where an outer garment runs past the edge of the one underneath (a shirt hanging below the waistband),
   the push that lifts it over the inner garment is carried on across the surface and faded out over the
   transition distance, instead of dropping straight back to the skin. Painted transition weights (sculpt >
   Transition) let the lift carry further, up to TRANSITION_REACH, wherever they are painted. */
const LAYER_BLEND_DEFAULT = 5, TRANSITION_REACH = 0.35;
function featherPush(wd, D, hit, blend, paint) {
  const m = wd.m, st = wd.w.start, nbr = wd.w.nbr, W = wd.W;
  const reach = Math.max(blend, paint ? TRANSITION_REACH : 0); if (reach <= 0) return;
  // multi-source Dijkstra over the surface from every pushed point
  const dist = new Float64Array(m).fill(Infinity), src = new Int32Array(m).fill(-1);
  const heap = [], push = (d, i) => { heap.push([d, i]); let c = heap.length - 1; while (c > 0) { const pa = (c - 1) >> 1; if (heap[pa][0] <= heap[c][0]) break; [heap[pa], heap[c]] = [heap[c], heap[pa]]; c = pa; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = c * 2 + 1, r = l + 1; let b = c; if (l < heap.length && heap[l][0] < heap[b][0]) b = l; if (r < heap.length && heap[r][0] < heap[b][0]) b = r; if (b === c) break; [heap[b], heap[c]] = [heap[c], heap[b]]; c = b; } } return top; };
  let any = false;
  for (let i = 0; i < m; i++) if (hit[i]) { dist[i] = 0; src[i] = i; push(0, i); any = true; }
  if (!any) return;
  while (heap.length) {
    const [d, i] = pop(); if (d > dist[i] || d > reach) continue;
    for (let q = st[i]; q < st[i+1]; q++) { const j = nbr[q];
      const nd = d + Math.hypot(W[i*3] - W[j*3], W[i*3+1] - W[j*3+1], W[i*3+2] - W[j*3+2]);
      if (nd < dist[j]) { dist[j] = nd; src[j] = src[i]; push(nd, j); } }
  }
  const out = new Float32Array(D);
  for (let i = 0; i < m; i++) {
    if (dist[i] === 0 || src[i] < 0 || dist[i] > reach) continue;
    const t = blend > 0 ? Math.max(0, 1 - dist[i] / blend) : 0, auto = t * t * (3 - 2 * t);
    const pw = paint ? paint[i] * Math.max(0, 1 - dist[i] / TRANSITION_REACH) : 0;
    const w = Math.max(auto, pw); if (w <= 0) continue;
    const j = src[i], cx = D[j*3] * w, cy = D[j*3+1] * w, cz = D[j*3+2] * w;
    if (cx*cx + cy*cy + cz*cz > D[i*3]**2 + D[i*3+1]**2 + D[i*3+2]**2) { out[i*3] = cx; out[i*3+1] = cy; out[i*3+2] = cz; }
  }
  smoothField(out, 3, wd.w, 2);
  D.set(out);
}
// layer forces: how much a garment gives way to the layers above it (Receive from above)
const LF_DEFAULT = () => ({ on: false, balance: 50, levels: 1, inf: {} });
const lfOf = e => e.lforce || (e.lforce = LF_DEFAULT());
function resolveLayers() {
  if (VS) vsStop(true);   // the viewport simulation runs on the shapes from before; it starts again from the new ones
  syncLayerOrder();
  if (K) endSculpt();
  if (!S.B || !S.charRoot) { renderLayers(); return; }
  const order = S.layerOrder.filter(id => targetsOf(S.equipped.get(id)).length);
  const lvl = new Map(order.map((id, i) => [id, i]));
  const snap = snapBones(); restPose();
  const mats = currentMats(), body = bodyRest(), gap = 0.003;
  const accP = [], accN = [], segs = []; let innerH = null, IP = null, IN = null, IO = null, accInfl = 0;
  const addSurface = (e, t, wd, owned) => { segs.push({ e, t, wd, start: accP.reduce((n, a) => n + a.length / 3, 0), n: wd.m, owned, inw: null }); accP.push(wd.W.slice()); accN.push(weldedNormals(wd, body)); };
  // share of a collision the inner layer takes (moves in) when layer `o` sits on it
  const giveOf = (inner, o) => { const f = inner.lforce; if (!f || !f.on) return 0; const dl = lvl.get(o.def.id) - lvl.get(inner.def.id);
    if (dl < 1 || (f.levels > 0 && dl > f.levels)) return 0; const inf = f.inf[o.def.id] ?? 100; return (f.balance / 100) * (inf / 100); };
  for (const id of order) {
    const e = S.equipped.get(id), ts = editTargetsOf(e), gapE = e.proxy ? 0.006 : gap;
    if (!e.fitPos || e.fitPos.length !== ts.length) e.fitPos = ts.map(t => t.geometry.attributes.position.array.slice());
    ts.forEach((t, k) => { const p = t.geometry.attributes.position; if (e.fitPos[k].length === p.array.length) { p.array.set(e.fitPos[k]); p.needsUpdate = true; } });
    deformFromProxy(e);
    let moved = false;
    const segGive = segs.map(sg => giveOf(sg.e, e)), anyGive = segGive.some(v => v > 0);
    for (const t of ts) {
      const wd = worldData(t, mats);
      if (innerH && !e.noRecv) {
        const D = new Float32Array(wd.m * 3), hit = new Uint8Array(wd.m), tgt = new Float32Array(wd.m).fill(gapE);
        // a cage is pushed straight out along its own normal, never slid sideways along the layer underneath: sliding shears the
        // cage cells, their frames turn and thick parts riding far out on them (belts, buckles, pockets) come apart
        const CN = e.proxy && !isAcc(e) && t === e.proxy.mesh ? weldedNormals(wd, body) : null;
        const pushAt = (i, q, s, A) => { if (!CN) { A[i*3] += IN[q*3] * s; A[i*3+1] += IN[q*3+1] * s; A[i*3+2] += IN[q*3+2] * s; return; }
          const c = Math.max(0.35, CN[i*3] * IN[q*3] + CN[i*3+1] * IN[q*3+1] + CN[i*3+2] * IN[q*3+2]), u = Math.min(s / c, s * 3);
          A[i*3] += CN[i*3] * u; A[i*3+1] += CN[i*3+1] * u; A[i*3+2] += CN[i*3+2] * u; };
        if (anyGive) {
          // every point of a giving inner layer looks at this layer as it arrives and takes its share of the overlap
          const W0 = wd.W, oh = buildHash(W0, wd.m, 0.02);
          segs.forEach((sg, si) => { const g = segGive[si]; if (!(g > 0)) return;
            if (!sg.inw) sg.inw = new Float32Array(sg.n);
            for (let j = 0; j < sg.n; j++) { const P0 = sg.start + j, x = IP[P0*3], y = IP[P0*3+1], z = IP[P0*3+2];
              const q = oh.nearest(x, y, z); if (q < 0) continue;
              const ox = W0[q*3] - x, oy = W0[q*3+1] - y, oz = W0[q*3+2] - z; if (ox*ox + oy*oy + oz*oz > 0.0025) continue;
              const d = ox * IN[P0*3] + oy * IN[P0*3+1] + oz * IN[P0*3+2];
              if (d < gapE) { const give = (gapE - d) * g; if (give > sg.inw[j]) sg.inw[j] = give; } } });
        }
        for (let round = 0; round < 3; round++) {
          for (let i = 0; i < wd.m; i++) {
            const x = wd.W[i*3] + D[i*3], y = wd.W[i*3+1] + D[i*3+1], z = wd.W[i*3+2] + D[i*3+2];
            const q = innerH.nearest(x, y, z); if (q < 0) continue;
            const ox = x - IP[q*3], oy = y - IP[q*3+1], oz = z - IP[q*3+2];
            if (ox*ox + oy*oy + oz*oz > 0.0025) continue;
            const d = ox * IN[q*3] + oy * IN[q*3+1] + oz * IN[q*3+2];
            if (round === 0 && anyGive && d < gapE) {
              // the inner layer gives way by its share; this layer stops short by the same amount
              const g = segGive[IO[q]];
              if (g > 0) tgt[i] = gapE - (gapE - d) * g;
            }
            if (d < tgt[i]) { pushAt(i, q, tgt[i] - d, D); hit[i] = 1; }
          }
          if (round < 2) smoothField(D, 3, wd.w, 2);
        }
        const k = ts.indexOf(t), paint = e.blendW && e.blendW[k] && e.blendW[k].length === wd.m ? e.blendW[k] : null;
        const accM = isAcc(e) ? accMaskWelded(e, k, wd) : null;
        if (!accM) featherPush(wd, D, hit, Math.max((e.blend ?? LAYER_BLEND_DEFAULT) / 100, accInfl), paint);
        // the feathered field must still clear the garment underneath
        for (let i = 0; i < wd.m; i++) {
          const x = wd.W[i*3] + D[i*3], y = wd.W[i*3+1] + D[i*3+1], z = wd.W[i*3+2] + D[i*3+2];
          const q = innerH.nearest(x, y, z); if (q < 0) continue;
          const ox = x - IP[q*3], oy = y - IP[q*3+1], oz = z - IP[q*3+2];
          if (ox*ox + oy*oy + oz*oz > 0.0025) continue;
          const d = ox * IN[q*3] + oy * IN[q*3+1] + oz * IN[q*3+2];
          if (d < tgt[i]) pushAt(i, q, tgt[i] - d, D);
        }
        if (accM) for (let i = 0; i < wd.m; i++) { D[i*3] *= accM[i]; D[i*3+1] *= accM[i]; D[i*3+2] *= accM[i]; }   // solid parts are never pushed
        for (let i = 0; i < wd.m; i++) if (D[i*3] || D[i*3+1] || D[i*3+2]) { addDelta(wd, i, D[i*3], D[i*3+1], D[i*3+2]); moved = true; }
        writeBind(t, wd);
      }
      if ((!e.proxy || isAcc(e)) && !e.noCast) addSurface(e, t, wd, true);
    }
    if (moved) { if (e.proxy) deformFromProxy(e); else ts.forEach(t => t.geometry.computeVertexNormals()); }
    if (e.proxy && !isAcc(e) && !e.noCast) for (const t of targetsOf(e)) addSurface(e, t, worldData(t, mats), false);
    if (isAcc(e) && !e.noCast) accInfl = Math.max(accInfl, (accOf(e).influence ?? 4) / 100);
    if (accP.length) { IP = catF32(accP); IN = catF32(accN); innerH = buildHash(IP, IP.length / 3, 0.02);
      IO = new Int32Array(IP.length / 3); segs.forEach((sg, si) => IO.fill(si, sg.start, sg.start + sg.n)); }
  }
  // layers that receive from above give way inward by their share (never into the skin)
  const touched = new Set();
  for (const sg of segs) {
    if (!sg.inw) continue;
    const { e, t, wd } = sg, m = sg.n, Din = new Float32Array(m * 3), off = sg.start;
    for (let i = 0; i < m; i++) { const a = sg.inw[i]; if (!a) continue; Din[i*3] = -IN[(off + i)*3] * a; Din[i*3+1] = -IN[(off + i)*3+1] * a; Din[i*3+2] = -IN[(off + i)*3+2] * a; }
    smoothField(Din, 3, wd.w, 2);
    const accM = isAcc(e) && sg.owned ? accMaskWelded(e, 0, wd) : null, floor = 0.0015;
    for (let i = 0; i < m; i++) {
      let dx = Din[i*3], dy = Din[i*3+1], dz = Din[i*3+2]; if (!dx && !dy && !dz) continue;
      if (accM) { dx *= accM[i]; dy *= accM[i]; dz *= accM[i]; }
      const x = wd.W[i*3] + dx, y = wd.W[i*3+1] + dy, z = wd.W[i*3+2] + dz;
      let b = body.fine.nearest(x, y, z); if (b < 0) b = body.coarse.nearest(x, y, z);
      if (b >= 0) { const nx = body.NB[b*3], ny = body.NB[b*3+1], nz = body.NB[b*3+2], d = (x - body.PB[b*3]) * nx + (y - body.PB[b*3+1]) * ny + (z - body.PB[b*3+2]) * nz;
        if (d < floor) { const c = floor - d; dx += nx * c; dy += ny * c; dz += nz * c; } }
      addDelta(wd, i, dx, dy, dz);
    }
    writeBind(t, wd); touched.add(e);
    if (!sg.owned || !e.proxy) t.geometry.computeVertexNormals();
  }
  for (const e of touched) if (e.proxy && isAcc(e)) deformFromProxy(e);
  restoreBones(snap);
  renderLayers();
}

