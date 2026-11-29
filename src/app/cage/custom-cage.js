/* ---------- custom cages: a mesh loaded by the user, in the garment's own file space ---------- */
async function loadCageGeo(cf, src) {
  const { root } = await parseBuffer(cf.name, cf.buf.slice(0));
  root.updateMatrixWorld(true);
  let rot = src && src.axisRot;
  if (rot === undefined) { const gs = new T.Box3().setFromObject(root).getSize(new T.Vector3()); rot = (S.importRot && !(gs.y > gs.z * 1.25)) ? S.importRot : (gs.z > gs.y * 1.5 ? -Math.PI / 2 : 0); }
  if (rot) root.rotation.x += rot;
  root.updateMatrixWorld(true);
  const pos = [], idx = [];
  root.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    const a = g.attributes.position, off = pos.length / 3, ix = g.index, n = ix ? ix.count : a.count;
    for (let i = 0; i < a.count; i++) pos.push(a.getX(i), a.getY(i), a.getZ(i));
    for (let t = 0; t < n; t++) idx.push(off + (ix ? ix.getX(t) : t));
  });
  if (idx.length < 12) throw new Error('nomesh');
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
  return geo;
}
/* the cage is rebuilt from the custom mesh at the Cage size density, so the file itself is never changed */
function customCage(src, welds, h, body) {
  const geo = src.cage.clone(); try { glPreApply(src, geo); } catch (e) { /* no pre lattice */ }
  geo.applyMatrix4(placeMatrix(src));
  const W = weldGeo(geo);
  const px = cageFromSurface(new Float64Array(W.pos), new Int32Array(W.tris), h, body);
  const m = px.topo.m, hf = buildHash(px.P, m, h), hc = buildHash(px.P, m, Math.max(0.15, h * 6)), reach = Math.max(0.03, 3 * h);
  const near = (x, y, z) => { let c = hf.nearest(x, y, z); if (c < 0) c = hc.nearest(x, y, z);
    if (c < 0) { let bd = Infinity; for (let q = 0; q < m; q++) { const d = (px.P[q*3]-x)**2 + (px.P[q*3+1]-y)**2 + (px.P[q*3+2]-z)**2; if (d < bd) { bd = d; c = q; } } } return c; };
  let inside = 0, tot = 0;
  px.seeds = welds.map(w => { const sd = new Int32Array(w.m);
    for (let i = 0; i < w.m; i++) { const x = w.pos[i*3], y = w.pos[i*3+1], z = w.pos[i*3+2], c = near(x, y, z); sd[i] = c;
      tot++; if (c >= 0 && Math.hypot(px.P[c*3] - x, px.P[c*3+1] - y, px.P[c*3+2] - z) < reach) inside++; }
    return sd; });
  px.cover = tot ? inside / tot : 0; px.custom = true;
  return px;
}
function makeCage(welds, h, body, fromAvatar, roles, src) {
  if (src && src.fit && src.fit.cageSrc === 'custom' && src.cage) {
    try { const px = customCage(src, welds, h, body); src.cageCover = px.cover; return px; }
    catch (e) { console.warn('custom cage failed, using the garment', e); }
  }
  if (fromAvatar) return avatarCage(welds, h, body);
  if (S.debugOldCage) return buildProxy(welds, h, body);
  try { return buildCage(welds, h, body, roles); } catch (e) { console.warn('remeshed cage failed, using the grid cage', e); return buildProxy(welds, h, body); }
}
function bodyAdj() {
  const B = S.B; if (B._adj) return B._adj;
  const n = B.n, tri = B.tri, deg = new Int32Array(n + 1);
  for (let t = 0; t < tri.length; t++) deg[tri[t] + 1] += 2;
  for (let i = 0; i < n; i++) deg[i + 1] += deg[i];
  const nbr = new Int32Array(deg[n]), fill = deg.slice(0, n);
  for (let t = 0; t < tri.length; t += 3) { const a = tri[t], b = tri[t+1], c = tri[t+2];
    nbr[fill[a]++] = b; nbr[fill[a]++] = c; nbr[fill[b]++] = a; nbr[fill[b]++] = c; nbr[fill[c]++] = a; nbr[fill[c]++] = b; }
  return (B._adj = { start: deg, nbr });
}
function avatarCage(welds, h, body) {
  const B = S.B, n = B.n, PB = body.PB, adj = bodyAdj();
  // 1. skin under the object: nearest body point of every object point
  const dist = new Float64Array(n).fill(Infinity), heap = [];
  const push = (d, i) => { heap.push([d, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let b = c; if (l < heap.length && heap[l][0] < heap[b][0]) b = l; if (r < heap.length && heap[r][0] < heap[b][0]) b = r; if (b === c) break; [heap[b], heap[c]] = [heap[c], heap[b]]; c = b; } } return top; };
  for (const w of welds) { const st = Math.max(1, Math.floor(w.m / 60000));
    for (let i = 0; i < w.m; i += st) { let b = body.fine.nearest(w.pos[i*3], w.pos[i*3+1], w.pos[i*3+2]); if (b < 0) b = body.coarse.nearest(w.pos[i*3], w.pos[i*3+1], w.pos[i*3+2]);
      if (b >= 0 && dist[b] > 0) { dist[b] = 0; push(0, b); } } }
  // 2. grow the patch over the skin, which also closes holes and gaps between straps
  // the avatar mesh can be much coarser than the object: scale the reach with its local edge length
  let el = 0, ec = 0; for (let i = 0; i < n; i++) if (dist[i] === 0) for (let q = adj.start[i]; q < adj.start[i+1]; q++) { const j = adj.nbr[q]; el += Math.hypot(PB[i*3] - PB[j*3], PB[i*3+1] - PB[j*3+1], PB[i*3+2] - PB[j*3+2]); ec++; }
  const margin = Math.max(0.025, h * 1.5, ec ? 1.5 * el / ec : 0);
  while (heap.length) { const [d, i] = pop(); if (d > dist[i] || d > margin) continue;
    for (let q = adj.start[i]; q < adj.start[i+1]; q++) { const j = adj.nbr[q], nd = d + Math.hypot(PB[i*3] - PB[j*3], PB[i*3+1] - PB[j*3+1], PB[i*3+2] - PB[j*3+2]);
      if (nd < dist[j] && nd <= margin) { dist[j] = nd; push(nd, j); } } }
  // 3. that patch of skin (lifted slightly off it) becomes the source of a regular cage
  const remap = new Int32Array(n).fill(-1); let m = 0; const T3 = [];
  for (let t = 0; t < B.tri.length; t += 3) { const a = B.tri[t], b = B.tri[t+1], c = B.tri[t+2]; if ((dist[a] <= margin) + (dist[b] <= margin) + (dist[c] <= margin) >= 2) T3.push(a, b, c); }
  if (T3.length < 24) return buildProxy(welds, h, body);
  for (const v of T3) if (remap[v] < 0) remap[v] = m++;
  const pos = new Float32Array(m * 3), lift = 0.004;
  for (let i = 0; i < n; i++) if (remap[i] >= 0) { const o = remap[i]; for (let c = 0; c < 3; c++) pos[o*3+c] = PB[i*3+c] + body.NB[i*3+c] * lift; }
  let px; try { px = cageFromSurface(pos, new Int32Array(T3.map(v => remap[v])), h, body); } catch (e) { px = buildProxy([{ pos, m, tris: new Uint32Array(T3.map(v => remap[v])) }], h, body); }
  // 4. seeds: nearest cage point for every object point
  const hf = buildHash(px.P, px.topo.m, px.h), hc = buildHash(px.P, px.topo.m, Math.max(0.15, px.h * 6));
  px.seeds = welds.map(w => { const sd = new Int32Array(w.m);
    for (let i = 0; i < w.m; i++) { let c = hf.nearest(w.pos[i*3], w.pos[i*3+1], w.pos[i*3+2]); if (c < 0) c = hc.nearest(w.pos[i*3], w.pos[i*3+1], w.pos[i*3+2]); sd[i] = c; }
    return sd; });
  px.fromAvatar = true;
  return px;
}
