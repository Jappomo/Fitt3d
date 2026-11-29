/* ---------- Deform mask painting ---------- */
const ringA = new T.Mesh(new T.RingGeometry(0.93, 1, 56), new T.MeshBasicMaterial({ color: 0x5cc9d5, transparent: true, opacity: 0.95, depthTest: false, side: T.DoubleSide }));
ringA.renderOrder = 60; ringA.visible = false; scene.add(ringA);
const maskMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, toneMapped: false, envMapIntensity: 0.35 });
const MB = { radius: 3, strength: 60 };
const MASK_VIEW = { mode: 'bw' };
const HEAT = [[0.18, 0.42, 1], [0.18, 0.82, 0.48], [1, 0.85, 0.29], [1, 0.29, 0.24]];
function maskRGB(v, out) {
  if (MASK_VIEW.mode === 'heat') { const x = Math.min(0.9999, Math.max(0, v)) * 3, i = Math.floor(x), t = x - i, a = HEAT[i], b = HEAT[i + 1];
    out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t; }
  else { const g = 0.04 + 0.92 * v; out[0] = out[1] = out[2] = g; }
  return out;
}
function maskColors(e, only) {
  const A = accOf(e);
  (e.mesh ? e.mesh.children : []).forEach((mesh, k) => {
    const g = mesh.geometry, n = g.attributes.position.count, mk = A.mask[k];
    let col = g.attributes.color; if (!col || col.count !== n) { col = new T.BufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('color', col); only = null; }
    const c = col.array, rgb = [0, 0, 0], set = j => { maskRGB(mk[j], rgb); c[j*3] = rgb[0] ** 2.2; c[j*3+1] = rgb[1] ** 2.2; c[j*3+2] = rgb[2] ** 2.2; };   // sRGB -> linear
    if (only && only[k]) { const L = only[k]; if (!L.length) return; let lo = Infinity, hi = -1; for (const j of L) { set(j); if (j < lo) lo = j; if (j > hi) hi = j; }
      col.updateRange.offset = lo * 3; col.updateRange.count = (hi - lo + 1) * 3; }
    else { for (let j = 0; j < n; j++) set(j); col.updateRange.count = -1; }
    col.needsUpdate = true;
  });
}
// bucket grid over the welded points, and welded -> original vertex lists, so a dab only touches what is under the brush
function maskIndex(wd) {
  const cell = 0.02, W = wd.W, m = wd.m, grid = new Map(), key = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  for (let i = 0; i < m; i++) { const k = key(Math.floor(W[i*3] / cell), Math.floor(W[i*3+1] / cell), Math.floor(W[i*3+2] / cell)); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i); }
  const map = wd.w.map, cnt = new Int32Array(m + 1); for (let j = 0; j < map.length; j++) cnt[map[j] + 1]++;
  for (let i = 0; i < m; i++) cnt[i + 1] += cnt[i];
  const verts = new Int32Array(map.length), fill = cnt.slice(0, m); for (let j = 0; j < map.length; j++) verts[fill[map[j]]++] = j;
  return { cell, grid, key, start: cnt, verts };
}
function startMaskPaint(e, fromImport) {
  if (!isAcc(e) || !e.mesh) return;
  enterAccMode(e, 'mask');
  const A = accOf(e);
  AM.mask0 = A.mask ? A.mask.map(a => a.slice()) : null; AM.fromImport = !!fromImport;
  AM.mats = e.mesh.children.map(m => m.material);
  e.mesh.children.forEach(m => { m.material = maskMat; });
  const mats = currentMats();
  AM.wd = e.mesh.children.map(m => worldData(m, mats)); AM.idx = [];
  maskColors(e);
  renderSculptBox();
  status('Paint the deform mask · right click erases');
}
function isolateView(m, on) {
  m.isolated = on;
  S.bodyMeshes.forEach(b => { if (on) { b.userData.isoVis = b.visible; b.visible = false; } else if (b.userData.isoVis !== undefined) { b.visible = b.userData.isoVis; delete b.userData.isoVis; } });
  for (const [id, g] of S.equipped) if (g !== m.e && g.mesh) { if (on) { g.mesh.userData.isoVis = g.mesh.visible; g.mesh.visible = false; } else if (g.mesh.userData.isoVis !== undefined) { g.mesh.visible = g.mesh.userData.isoVis; delete g.mesh.userData.isoVis; } }
}
function backToFitting() {
  if (!AM) return; const e = AM.e;
  exitAccMode(true);
  S.selected = e.def.id; openFitting(e.custom, e.def.id);
}
function restoreMaskView(m) { if (m.e.mesh && m.mats) m.e.mesh.children.forEach((mesh, k) => { mesh.material = m.mats[k]; mesh.geometry.deleteAttribute('color'); }); }
function maskHit(ev) {
  setRay(ev); const h = ray.intersectObjects(AM.e.mesh.children, false)[0]; return h || null;
}
function paintMask(point, erase, mode) {
  const A = accOf(AM.e), r = MB.radius / 100, r2 = r * r, s = MB.strength / 100, only = [];
  AM.e.mesh.children.forEach((mesh, k) => {
    const wd = AM.wd[k], W = wd.W, mk = A.mask[k], X = AM.idx[k] || (AM.idx[k] = maskIndex(wd)), c = X.cell, L = [];
    const x0 = Math.floor((point.x - r) / c), x1 = Math.floor((point.x + r) / c), y0 = Math.floor((point.y - r) / c), y1 = Math.floor((point.y + r) / c), z0 = Math.floor((point.z - r) / c), z1 = Math.floor((point.z + r) / c);
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) for (let gz = z0; gz <= z1; gz++) {
      const a = X.grid.get(X.key(gx, gy, gz)); if (!a) continue;
      for (const i of a) { const dx = W[i*3] - point.x, dy = W[i*3+1] - point.y, dz = W[i*3+2] - point.z, d2 = dx*dx + dy*dy + dz*dz; if (d2 >= r2) continue;
        if (mode) { (L.sel || (L.sel = [])).push([i, (1 - d2 / r2) ** 2]); continue; }
        const add = (1 - d2 / r2) ** 2 * s * 0.5;
        for (let q = X.start[i]; q < X.start[i+1]; q++) { const j = X.verts[q]; mk[j] = Math.min(1, Math.max(0, mk[j] + (erase ? -add : add))); L.push(j); } }
    }
    only[k] = mode ? (L.sel ? maskFilter(k, L.sel, mode, s * 0.6) : []) : L;
  });
  AM.dirty = true; maskColors(AM.e, only);
}
/* Shift+drag smooths the mask, Shift+right drag clamps it toward fully solid / fully bendable */
function maskFilter(k, sel, mode, amt) {
  const A = accOf(AM.e), wd = AM.wd[k], mk = A.mask[k], X = AM.idx[k] || (AM.idx[k] = maskIndex(wd)), st = wd.w.start, nb = wd.w.nbr, L = [];
  const val = i => { let v = 0, c = 0; for (let q = X.start[i]; q < X.start[i+1]; q++) { v += mk[X.verts[q]]; c++; } return c ? v / c : 0; };
  const out = sel.map(([i, f]) => {
    const v = val(i); let t;
    if (mode === 'clamp') t = v >= 0.5 ? 1 : 0;
    else { let s = 0, c = 0; for (let q = st[i]; q < st[i+1]; q++) { s += val(nb[q]); c++; } t = c ? s / c : v; }
    return v + (t - v) * Math.min(1, f * amt);
  });
  sel.forEach(([i], n) => { for (let q = X.start[i]; q < X.start[i+1]; q++) { const j = X.verts[q]; mk[j] = Math.min(1, Math.max(0, out[n])); L.push(j); } });
  return L;
}
function smoothMaskAll() {
  const only = [];
  AM.e.mesh.children.forEach((mesh, k) => { const m = AM.wd[k].m, sel = []; for (let i = 0; i < m; i++) sel.push([i, 1]); for (let it = 0; it < 3; it++) maskFilter(k, sel, 'smooth', 0.6); only[k] = null; });
  AM.dirty = true; maskColors(AM.e);
}
async function finishMask(accept) {
  if (!AM || AM.kind !== 'mask') return;
  const e = AM.e, A = accOf(e);
  if (!accept) A.mask = A.mask.map(a => new Float32Array(a.length));
  restoreMaskView(AM); AM.mats = null;
  S.busy = true; status('Binding the accessory', true); await nextFrame();
  try { rebindAcc(e); } catch (err) { console.error(err); }
  S.busy = false; AM.dirty = false; exitAccMode(true); status(accept ? 'Deform mask applied' : 'Accessory set to all solid');
}

