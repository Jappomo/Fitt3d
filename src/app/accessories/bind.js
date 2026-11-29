/* ---------- bind (through a low-poly cage, like garments) ----------
   Bending, skin weights, clearance and layer pushes are all worked out on the cage (a few thousand points).
   The full mesh follows the cage; its solid areas are copied exactly and never touched. */
const ACC_CAGE = 0.025;
function restIsBind() {
  if (!S.B || !S.B.skinned) return true;
  S.charRoot.updateMatrixWorld(true); const sk = S.B.skeleton, M = new T.Matrix4();
  return sk.bones.every((b, i) => M.multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).elements.every((v, q) => Math.abs(v - (q % 5 === 0 ? 1 : 0)) < 1e-5));
}
// like unposeInto, but points riding on a single bone reuse that bone's inverse (most of a solid accessory)
function unposeFast(src, m, sI, sW, mats, dst) {
  const inv = new Map(), A = new T.Matrix4(), ae = A.elements, v = new T.Vector3();
  for (let i = 0; i < m; i++) {
    let M;
    if (sW[i*4] >= 0.9999) { const b = sI[i*4]; M = inv.get(b); if (!M) { M = new T.Matrix4().fromArray(mats[b]).invert(); inv.set(b, M); } }
    else { ae.fill(0); for (let k = 0; k < 4; k++) { const w = sW[i*4+k]; if (!w) continue; const e = mats[sI[i*4+k]]; for (let q = 0; q < 16; q++) ae[q] += w * e[q]; } A.invert(); M = A; }
    v.set(src[i*3], src[i*3+1], src[i*3+2]).applyMatrix4(M); dst[i*3] = v.x; dst[i*3+1] = v.y; dst[i*3+2] = v.z;
  }
}
function matsIdentity(mats) {
  if (!mats) return true;
  for (const e of mats) for (let q = 0; q < 16; q++) if (Math.abs(e[q] - (q % 5 === 0 ? 1 : 0)) > 1e-5) return false;
  return true;
}
function bindAccessory(entry) {
  const t0 = performance.now(), B = S.B, A = accOf(entry), src = entry.custom;
  const snap = snapBones(); accPose(entry);
  const { PB, NB, mats } = posedBody();
  const body = { PB, NB, fine: buildHash(PB, B.n, 0.025), coarse: buildHash(PB, B.n, 0.15) };
  const near = (x, y, z) => { let b = body.fine.nearest(x, y, z); if (b < 0) b = body.coarse.nearest(x, y, z); return b; };
  const { geos, welds } = accPlacedCached(entry);
  if (!A.mask || A.mask.length !== geos.length || A.mask.some((m, k) => !m || m.length !== geos[k].attributes.position.count)) A.mask = geos.map(g => new Float32Array(g.attributes.position.count));
  // detail mask on welded points
  const parented = !!(A.parent && B.skinned);
  const mws = welds.map((w, k) => { const mw = new Float32Array(w.m), mk = A.mask[k]; if (!parented) for (let j = 0; j < w.map.length; j++) mw[w.map[j]] = Math.max(mw[w.map[j]], mk[j]); return mw; });
  // 1. cage
  const px = makeCage(welds, (src.fit.proxy ?? 3) / 100, body, src.fit.cageSrc === 'avatar', src.fit.roles, src), P = px.P, topo = px.topo, pm = topo.m;
  const cm = new Float32Array(pm), cn = new Float32Array(pm);
  welds.forEach((w, k) => { const sd = px.seeds[k]; for (let i = 0; i < w.m; i++) { const c = sd[i]; if (c >= 0) { cm[c] += mws[k][i]; cn[c]++; } } });
  for (let c = 0; c < pm; c++) cm[c] = cn[c] ? cm[c] / cn[c] : 0;
  // 2. anchor: body point closest to the solid part of the cage
  let bestD = Infinity, anchor = -1; const anyRigid = cm.some(v => v < 0.5);
  for (let c = 0; c < pm; c++) { if (anyRigid && cm[c] >= 0.5) continue;
    const b = near(P[c*3], P[c*3+1], P[c*3+2]); if (b < 0) continue;
    const d = Math.hypot(P[c*3] - PB[b*3], P[c*3+1] - PB[b*3+1], P[c*3+2] - PB[b*3+2]); if (d < bestD) { bestD = d; anchor = b; } }
  // 3. bendable cage points clear the skin (smoothed)
  const ease = (src.fit.ease ?? 4) / 1000, D = new Float32Array(pm * 3);
  for (let round = 0; round < 4; round++) {
    for (let c = 0; c < pm; c++) { if (cm[c] <= 0) continue;
      const x = P[c*3] + D[c*3], y = P[c*3+1] + D[c*3+1], z = P[c*3+2] + D[c*3+2], b = near(x, y, z); if (b < 0) continue;
      const d = (x - PB[b*3]) * NB[b*3] + (y - PB[b*3+1]) * NB[b*3+1] + (z - PB[b*3+2]) * NB[b*3+2];
      if (d < ease) { const s = (ease - d) * cm[c]; D[c*3] += NB[b*3] * s; D[c*3+1] += NB[b*3+1] * s; D[c*3+2] += NB[b*3+2] * s; } }
    smoothField(D, 3, topo, 3);
    for (let c = 0; c < pm; c++) if (cm[c] <= 0) D[c*3] = D[c*3+1] = D[c*3+2] = 0;
  }
  const Pc = new Float32Array(pm * 3); for (let q = 0; q < pm * 3; q++) Pc[q] = P[q] + D[q];
  // 4. cage weights: solid = one bone at the anchor (exactly rigid), bendable = nearest skin (smoothed), blended by the mask
  let anchorBone = 0, pI = null, pW = null, Wd = null, nb = 0, boneOf = [];
  if (B.skinned) {
    if (anchor >= 0) { let bw = -1; for (let q = 0; q < 4; q++) if (B.skinW[anchor*4+q] > bw) { bw = B.skinW[anchor*4+q]; anchorBone = B.skinIdx[anchor*4+q]; } }
    A.autoJoint = S.skeleton.bones[anchorBone] ? S.skeleton.bones[anchorBone].name : null;
    if (parented && A.joint) { const bi = S.skeleton.bones.findIndex(b => b.name === A.joint); if (bi >= 0) anchorBone = bi; }
    const used = new Map(), use = bi => { if (!used.has(bi)) { used.set(bi, used.size); boneOf.push(bi); } return used.get(bi); };
    use(anchorBone);
    const nearC = new Int32Array(pm).fill(-1);
    for (let c = 0; c < pm; c++) if (cm[c] > 0) { const b = near(Pc[c*3], Pc[c*3+1], Pc[c*3+2]); nearC[c] = b; if (b >= 0) for (let q = 0; q < 4; q++) use(B.skinIdx[b*4+q]); }
    nb = used.size; Wd = new Float32Array(pm * nb);
    for (let c = 0; c < pm; c++) { const t = cm[c]; Wd[c*nb] = 1 - t;
      if (t > 0 && nearC[c] >= 0) for (let q = 0; q < 4; q++) Wd[c*nb + used.get(B.skinIdx[nearC[c]*4+q])] += B.skinW[nearC[c]*4+q] * t; }
    const Ws = Wd.slice(); smoothField(Ws, nb, topo, 3);
    for (let c = 0; c < pm; c++) if (cm[c] > 0) { const t = Math.min(1, cm[c] * 1.5); for (let q = 0; q < nb; q++) Wd[c*nb+q] = Wd[c*nb+q] * (1 - t) + Ws[c*nb+q] * t; }
    pI = new Uint16Array(pm * 4); pW = new Float32Array(pm * 4);
    for (let c = 0; c < pm; c++) topRows(Wd, nb, boneOf, [[c, 1]], pI, pW, c);
  }
  const ident = !B.skinned || matsIdentity(mats);
  let PBind = Pc; if (B.skinned && !ident && !parented) { PBind = new Float32Array(pm * 3); unposeFast(Pc, pm, pI, pW, mats, PBind); }
  const NBind = proxyNormals(PBind, topo, px.fs), hashB = buildHash(PBind, pm, px.h * B.unit);
  // 5. detail: exact copy where solid; painted points follow the cage by an interpolated offset
  const N0 = proxyNormals(P, topo, px.fs), hash0 = buildHash(P, pm, px.h);
  const group = new T.Group(); group.name = src.name; const rest = [], detMask = [], subs = []; let total = 0;
  const acc = new Float32Array(Math.max(1, nb)), top = new Int32Array(4);
  geos.forEach((g, k) => {
    const w = welds[k], m = w.m, mw = mws[k], nv = g.attributes.position.count;
    // only bendable points need a cage binding
    let nS = 0; for (let i = 0; i < m; i++) if (mw[i] > 0) nS++;
    const sIdx = new Int32Array(nS), sPos = new Float32Array(nS * 3), sSeed = new Int32Array(nS);
    for (let i = 0, q = 0; i < m; i++) if (mw[i] > 0) { sIdx[q] = i; sPos[q*3] = w.pos[i*3]; sPos[q*3+1] = w.pos[i*3+1]; sPos[q*3+2] = w.pos[i*3+2]; sSeed[q] = px.seeds[k][i]; q++; }
    const bd = nS ? bindToProxy(sPos, nS, sSeed, P, N0, topo, hash0) : { tri: new Int32Array(0), bary: new Float32Array(0) };
    const Wp = w.pos.slice();
    for (let q = 0; q < nS; q++) { const i = sIdx[q], t = bd.tri[q], a = topo.tris[t*3], b = topo.tris[t*3+1], c = topo.tris[t*3+2], ba = bd.bary[q*3], bb = bd.bary[q*3+1], bc = bd.bary[q*3+2], s = mw[i];
      for (let r = 0; r < 3; r++) Wp[i*3+r] += s * (ba * D[a*3+r] + bb * D[b*3+r] + bc * D[c*3+r]); }
    let dI = null, dW = null;
    if (B.skinned) {
      dI = new Uint16Array(m * 4); dW = new Float32Array(m * 4);
      for (let i = 0; i < m; i++) { dI[i*4] = anchorBone; dW[i*4] = 1; }
      for (let q = 0; q < nS; q++) {
        const i = sIdx[q], s = mw[i], t = bd.tri[q];
        acc.fill(0);
        for (let r = 0; r < 3; r++) { const row = topo.tris[t*3+r], wt = bd.bary[q*3+r]; for (let z = 0; z < nb; z++) acc[z] += Wd[row*nb+z] * wt; }
        for (let z = 0; z < nb; z++) acc[z] *= s; acc[0] += 1 - s;
        top.fill(-1); for (let z = 0; z < nb; z++) { const v = acc[z]; if (v <= 0) continue; for (let r = 0; r < 4; r++) { if (top[r] < 0 || v > acc[top[r]]) { for (let u = 3; u > r; u--) top[u] = top[u-1]; top[r] = z; break; } } }
        let sum = 0; for (let r = 0; r < 4; r++) if (top[r] >= 0) sum += acc[top[r]]; sum = sum || 1;
        for (let r = 0; r < 4; r++) { dI[i*4+r] = top[r] >= 0 ? boneOf[top[r]] : 0; dW[i*4+r] = top[r] >= 0 ? acc[top[r]] / sum : 0; }
      }
    }
    let WB = Wp; if (B.skinned && !ident && !parented) { WB = new Float32Array(m * 3); unposeFast(Wp, m, dI, dW, mats, WB); }
    subs.push({ idx: sIdx, tri: bd.tri, bary: bd.bary, map: w.map, m, disp: new Float32Array(m * 3) });
    const geo = g; ['skinIndex', 'skinWeight', 'color'].forEach(a => geo.deleteAttribute(a));
    const pos = new Float32Array(nv * 3); for (let j = 0; j < nv; j++) { const i = w.map[j]; pos[j*3] = WB[i*3]; pos[j*3+1] = WB[i*3+1]; pos[j*3+2] = WB[i*3+2]; }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    rest.push(pos.slice()); detMask.push(A.mask[k]);
    let mesh; const mt = src.parts[k].material, mats2 = Array.isArray(mt) ? mt.map(x => x.clone()) : mt.clone();
    if (B.skinned) {
      const sI = new Uint16Array(nv * 4), sW = new Float32Array(nv * 4);
      for (let j = 0; j < nv; j++) { const i = w.map[j]; for (let q = 0; q < 4; q++) { sI[j*4+q] = dI[i*4+q]; sW[j*4+q] = dW[i*4+q]; } }
      geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(sI, 4)); geo.setAttribute('skinWeight', new T.Float32BufferAttribute(sW, 4));
      mesh = new T.SkinnedMesh(geo, mats2); mesh.bind(B.skeleton, new T.Matrix4());
    } else mesh = new T.Mesh(geo, mats2);
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.userData.accPart = k;
    group.add(mesh); total += nv;
  });
  // cage mesh, skinned like the accessory (hidden; the layer stack pushes it)
  const cg = new T.BufferGeometry();
  cg.setAttribute('position', new T.BufferAttribute(PBind, 3)); cg.setIndex(new T.BufferAttribute(topo.tris, 1));
  if (B.skinned) { cg.setAttribute('skinIndex', new T.Uint16BufferAttribute(pI, 4)); cg.setAttribute('skinWeight', new T.Float32BufferAttribute(pW, 4)); }
  const cage = B.skinned ? new T.SkinnedMesh(cg, proxyMat) : new T.Mesh(cg, proxyMat);
  if (B.skinned) cage.bind(B.skeleton, new T.Matrix4());
  cage.frustumCulled = false; cage.visible = false; cage.renderOrder = 6; cage.name = src.name + ' cage';
  let parentBone = null, cageOut = cage, cageBind = PBind;
  if (parented) {
    // parented: plain meshes in the joint's space, carried by the joint (no skinning, no deformation at all)
    parentBone = S.skeleton.bones[anchorBone]; S.charRoot.updateMatrixWorld(true);
    const inv = parentBone.matrixWorld.clone().invert();
    group.children.slice().forEach((sm, k) => { const g = sm.geometry; ['skinIndex', 'skinWeight'].forEach(a => g.deleteAttribute(a)); g.applyMatrix4(inv);
      const pm2 = new T.Mesh(g, sm.material); pm2.frustumCulled = false; pm2.castShadow = pm2.receiveShadow = true; pm2.userData = sm.userData;
      group.remove(sm); group.add(pm2); rest[k] = g.attributes.position.array.slice(); });
    const cgl = new T.BufferGeometry(); cgl.setAttribute('position', new T.BufferAttribute(Pc.slice(), 3)); cgl.setIndex(new T.BufferAttribute(topo.tris, 1)); cgl.applyMatrix4(inv);
    cageOut = new T.Mesh(cgl, proxyMat); cageOut.userData.cage = true; cageOut.visible = false; cageOut.frustumCulled = false; cageOut.name = src.name + ' cage';
    cageBind = cgl.attributes.position.array.slice();
  }
  restoreBones(snap);
  return { group, verts: total, ms: Math.round(performance.now() - t0), parentBone,
    proxy: { mesh: cageOut, topo, fs: px.fs, N: new Float32Array(pm * 3), binds: [], size: px.h, P0: P.slice(), acc: { cm: parented ? new Float32Array(pm) : cm, rest, detMask, subs, cageBind: cageBind.slice() } } };
}
function installAccessory(entry, r) {
  if (entry.mesh) { entry.mesh.removeFromParent(); disposeGroup(entry.mesh); }
  if (entry.proxy) { entry.proxy.mesh.removeFromParent(); entry.proxy.mesh.geometry.dispose(); entry.proxy = null; }
  (r.parentBone || garmentGroup).add(r.group); entry.mesh = r.group;
  if (r.parentBone) r.group.add(r.proxy.mesh); else proxyGroup.add(r.proxy.mesh); entry.proxy = r.proxy;
  captureFit(entry);
  const m = accOf(entry).mask, bend = m ? m.reduce((n, a) => n + a.reduce((c, v) => c + (v > 0.5 ? 1 : 0), 0), 0) : 0;
  entry.stats = `${r.verts.toLocaleString()} verts · accessory · cage ${r.proxy.topo.m.toLocaleString()} · ${r.parentBone ? 'parented to ' + r.parentBone.name : bend ? bend.toLocaleString() + ' bendable' : 'all solid'} · ${r.ms} ms`;
}
// the mask on the welded points of a bound mesh (used by the layer stack: solid parts are never pushed)
function accMaskWelded(e, k, wd) {
  const cm = e.proxy && e.proxy.acc && e.proxy.acc.cm; const out = new Float32Array(wd.m);
  if (!cm) return out;
  const map = wd.w.map; for (let j = 0; j < map.length && j < cm.length; j++) out[map[j]] = Math.max(out[map[j]], cm[j]);
  return out;
}
function rebindAcc(e) {
  if (!e || !e.custom) return;
  const r = bindAccessory(e); installAccessory(e, r);
  resolveLayers(); setPose(S.pose); if (typeof applyView === 'function') applyView();
}

