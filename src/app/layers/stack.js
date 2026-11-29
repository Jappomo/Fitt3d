/* ================= layer stack + sculpt ================= */
var K = null;
const RANK = { socks: 1, bottom: 2, top: 3, dress: 3, hat: 4, hands: 4, outer: 5, feet: 6 };
const WELD = new WeakMap();
/* imported garments rank by their wardrobe section (trousers under a top, a coat over both); Unsorted keeps the old place, on the outside */
const TAG_RANK = { bottoms: 2, tops: 3, full: 3, acc: 4, outer: 5, shoes: 6, unsorted: 5 };
const rankOf = e => e.def.custom ? (TAG_RANK[e.def.tag] || 5) : (RANK[e.def.slot] || 3);
function syncLayerOrder() {
  S.layerOrder = S.layerOrder.filter(id => S.equipped.has(id));
  for (const [id, e] of S.equipped) if (!S.layerOrder.includes(id)) {
    const r = rankOf(e); let at = S.layerOrder.length;
    for (let k = 0; k < S.layerOrder.length; k++) if (rankOf(S.equipped.get(S.layerOrder[k])) > r) { at = k; break; }
    S.layerOrder.splice(at, 0, id);
  }
  if (S.selected && !S.equipped.has(S.selected)) { if (K) endSculpt(); S.selected = null; renderSculptBox(); }
}
function editTargetsOf(e) { return e && e.proxy ? [e.proxy.mesh] : targetsOf(e); }
function targetsOf(e) { if (!e || !e.mesh) return []; return e.def.custom ? e.mesh.children.filter(o => o.isMesh && !o.userData.overlay && !o.userData.cage) : [e.mesh]; }
function weldOf(geo) {
  let w = WELD.get(geo);
  if (!w) { w = weldGeo(geo); w.rep = new Int32Array(w.m).fill(-1); for (let j = 0; j < w.map.length; j++) if (w.rep[w.map[j]] < 0) w.rep[w.map[j]] = j; WELD.set(geo, w); }
  return w;
}
/* after every (re)fit: remember the fitted shape, re-apply any sculpting */
function captureFit(e) {
  const ts = editTargetsOf(e);
  e.fitPos = ts.map(t => t.geometry.attributes.position.array.slice());
  const d = e.sculptDelta;
  if (d && d.length === ts.length && d.every((x, k) => x.length === e.fitPos[k].length)) {
    const sa = isAcc(e) ? 1 : (e.sculptAmt ?? 100) / 100;
    ts.forEach((t, k) => { const p = t.geometry.attributes.position.array; for (let i = 0; i < p.length; i++) { p[i] += d[k][i] * sa; e.fitPos[k][i] = p[i]; }
      t.geometry.attributes.position.needsUpdate = true; if (!e.proxy) t.geometry.computeVertexNormals(); });
    deformFromProxy(e);
  } else if (d) { e.sculptDelta = null; toast(`Sculpting on ${e.def.name} was cleared because the garment was rebuilt with a new shape.`); }
  liqReapply(e);
  easeReapply(e);
  if (e.detail && e.proxy && !e.proxy.acc) {   // sculpting done on the garment itself rides on the new cage result
    const tg = targetsOf(e);
    if (e.detail.length !== tg.length || !e.detail.every((x, k) => x && x.length === tg[k].geometry.attributes.position.array.length)) { e.detail = null; toast(`Garment sculpting on ${e.def.name} was cleared because the garment was rebuilt with a new shape.`); }
    else deformFromProxy(e);
  }
  if (typeof glPostApply === 'function') glPostApply(e, true);
  wrkReapply(e);
}
function snapBones() { return S.skeleton ? (S.poseBones || S.skeleton.bones).map(b => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]) : null; }
function restoreBones(s) { if (!s) return; (S.poseBones || S.skeleton.bones).forEach((b, i) => { if (!s[i]) return; b.position.copy(s[i][0]); b.quaternion.copy(s[i][1]); b.scale.copy(s[i][2]); }); S.charRoot.updateMatrixWorld(true); }
function currentMats() {
  if (!S.B || !S.B.skinned) return null;
  S.charRoot.updateMatrixWorld(true);
  const sk = S.B.skeleton; return sk.bones.map((bo, i) => new T.Matrix4().multiplyMatrices(bo.matrixWorld, sk.boneInverses[i]).elements);
}
/* welded world positions of a garment (skinned by mats) + per-vertex inverse 3x3 to map world deltas back to bind space */
function worldData(t, mats) {
  const geo = t.geometry, w = weldOf(geo), m = w.m, pos = geo.attributes.position;
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const bind = new Float32Array(m * 3), W = new Float32Array(m * 3), Ai = new Float32Array(m * 9);
  const A = new T.Matrix4(), ae = A.elements, M3 = new T.Matrix3(), v = new T.Vector3();
  t.updateMatrixWorld(true);
  for (let i = 0; i < m; i++) {
    const j = w.rep[i];
    bind[i*3] = pos.getX(j); bind[i*3+1] = pos.getY(j); bind[i*3+2] = pos.getZ(j);
    if (mats && si) { ae.fill(0); for (let k = 0; k < 4; k++) { const wt = comp(sw, j, k); if (!wt) continue; const e = mats[comp(si, j, k)]; for (let q = 0; q < 16; q++) ae[q] += wt * e[q]; } }
    else A.copy(t.matrixWorld);
    v.set(bind[i*3], bind[i*3+1], bind[i*3+2]).applyMatrix4(A);
    W[i*3] = v.x; W[i*3+1] = v.y; W[i*3+2] = v.z;
    M3.setFromMatrix4(A).invert(); Ai.set(M3.elements, i * 9);
  }
  return { w, m, bind, W, Ai };
}
function addDelta(wd, i, dx, dy, dz) {
  wd.W[i*3] += dx; wd.W[i*3+1] += dy; wd.W[i*3+2] += dz;
  const a = wd.Ai, o = i * 9;
  wd.bind[i*3] += a[o]*dx + a[o+3]*dy + a[o+6]*dz;
  wd.bind[i*3+1] += a[o+1]*dx + a[o+4]*dy + a[o+7]*dz;
  wd.bind[i*3+2] += a[o+2]*dx + a[o+5]*dy + a[o+8]*dz;
}
function writeBind(t, wd) {
  const p = t.geometry.attributes.position, map = wd.w.map;
  for (let j = 0; j < p.count; j++) { const i = map[j]; p.setXYZ(j, wd.bind[i*3], wd.bind[i*3+1], wd.bind[i*3+2]); }
  p.needsUpdate = true;
}
function bodyRest() {
  const body = posedBody();
  return { ...body, fine: buildHash(body.PB, S.B.n, 0.025), coarse: buildHash(body.PB, S.B.n, 0.15) };
}
function weldedNormals(wd, body) {
  const W = wd.W, tr = wd.w.tris, m = wd.m, N = new Float32Array(m * 3);
  for (let t = 0; t < tr.length; t += 3) {
    const a = tr[t], b = tr[t+1], c = tr[t+2];
    const ux = W[b*3]-W[a*3], uy = W[b*3+1]-W[a*3+1], uz = W[b*3+2]-W[a*3+2];
    const vx = W[c*3]-W[a*3], vy = W[c*3+1]-W[a*3+1], vz = W[c*3+2]-W[a*3+2];
    const cx = uy*vz-uz*vy, cy = uz*vx-ux*vz, cz = ux*vy-uy*vx;
    for (const q of [a, b, c]) { N[q*3] += cx; N[q*3+1] += cy; N[q*3+2] += cz; }
  }
  for (let i = 0; i < m; i++) {
    let x = N[i*3], y = N[i*3+1], z = N[i*3+2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    let b = body.fine.nearest(W[i*3], W[i*3+1], W[i*3+2]); if (b < 0) b = body.coarse.nearest(W[i*3], W[i*3+1], W[i*3+2]);
    if (b >= 0) {
      const ox = W[i*3] - body.PB[b*3], oy = W[i*3+1] - body.PB[b*3+1], oz = W[i*3+2] - body.PB[b*3+2];
      const ref = Math.hypot(ox, oy, oz) > 0.01 ? [ox, oy, oz] : [body.NB[b*3], body.NB[b*3+1], body.NB[b*3+2]];
      if (x * ref[0] + y * ref[1] + z * ref[2] < 0) { x = -x; y = -y; z = -z; }
    }
    N[i*3] = x; N[i*3+1] = y; N[i*3+2] = z;
  }
  return N;
}
const catF32 = arrs => { let n = 0; for (const a of arrs) n += a.length; const o = new Float32Array(n); let k = 0; for (const a of arrs) { o.set(a, k); k += a.length; } return o; };

/* push every garment outside the ones below it in the stack */
