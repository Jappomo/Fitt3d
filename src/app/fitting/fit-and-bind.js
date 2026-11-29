/* ---------- fit a custom garment through its cage ---------- */
function topRows(Wd, nb, boneOf, rows, outI, outW, o) {
  // rows: [[rowIndex, weight], ...]
  const acc = new Float32Array(nb);
  for (const [r, w] of rows) for (let q = 0; q < nb; q++) acc[q] += Wd[r*nb+q] * w;
  const idx = [...acc.keys()].sort((a, b) => acc[b] - acc[a]).slice(0, 4);
  let s = 0; for (const q of idx) s += acc[q]; s = s || 1;
  for (let k = 0; k < 4; k++) { outI[o*4+k] = idx[k] !== undefined ? boneOf[idx[k]] : 0; outW[o*4+k] = idx[k] !== undefined ? acc[idx[k]] / s : 0; }
}
function unposeInto(src, m, sI, sW, mats, dst) {
  const A = new T.Matrix4(), ae = A.elements, v = new T.Vector3();
  for (let i = 0; i < m; i++) {
    ae.fill(0);
    for (let k = 0; k < 4; k++) { const w = sW[i*4+k]; if (!w) continue; const e = mats[sI[i*4+k]]; for (let q = 0; q < 16; q++) ae[q] += w * e[q]; }
    A.invert(); v.set(src[i*3], src[i*3+1], src[i*3+2]).applyMatrix4(A);
    dst[i*3] = v.x; dst[i*3+1] = v.y; dst[i*3+2] = v.z;
  }
}
function fitAndBind(src) {
  const t0 = performance.now();
  const B = S.B, { PB, NB, mats } = posedBody();
  const body = { PB, NB, fine: buildHash(PB, B.n, 0.025), coarse: buildHash(PB, B.n, 0.15) };
  const ease = src.fit.ease / 1000, conform = src.fit.conform / 100, h = (src.fit.proxy || 3) / 100;
  const M = placeMatrix(src), NM = new T.Matrix3().getNormalMatrix(M);
  const rplan = retargetPlan(src);
  const parts = src.parts.map(part => { const geo = part.geo.clone(); glPreApply(src, geo); geo.applyMatrix4(M); if (rplan) retargetGeo(rplan, geo); return { part, geo, W: weldGeo(geo) }; });
  // 1. cage
  const px = makeCage(parts.map(p => p.W), h, body, src.fit.cageSrc === 'avatar', src.fit.roles, src);
  const rigid = px.rigid || parts.map(() => []);
  const P = px.P, topo = px.topo, pm = topo.m;
  let N = proxyNormals(P, topo, px.fs);
  const pHash = buildHash(P, pm, px.h);
  // 2. bind detail to the cage (posed space), keeping authored normals in cage frames
  const f = new Float32Array(12), nv = new T.Vector3();
  parts.forEach((p, k) => {
    p.bd = bindToProxy(p.W.pos, p.W.m, px.seeds[k], P, N, topo, pHash); rigidifyBinding(p.bd, p.W.pos, rigid[k], P, N, topo);
    const na = p.geo.attributes.normal;
    if (na) {
      p.nf = new Float32Array(na.count * 3);
      for (let j = 0; j < na.count; j++) { const i = p.W.map[j];
        frameAt(P, N, topo.tris, p.bd.tri[i], p.bd.bary[i*3], p.bd.bary[i*3+1], p.bd.bary[i*3+2], f);
        nv.fromBufferAttribute(na, j).normalize();
        p.nf[j*3] = nv.x*f[3]+nv.y*f[4]+nv.z*f[5]; p.nf[j*3+1] = nv.x*f[6]+nv.y*f[7]+nv.z*f[8]; p.nf[j*3+2] = nv.x*f[9]+nv.y*f[10]+nv.z*f[11]; }
    }
  });
  // the cage as generated, before shrink-wrap: its edge lengths are the rest spacing Smooth and Construct restore
  const P0 = P.slice();
  // 3. shrink-wrap the cage (smooth, low-res, so it cannot crumple)
  const D = new Float32Array(pm * 3), cageEase = ease + px.h * 0.15;
  for (let it = 0; it < 10; it++) {
    for (let i = 0; i < pm; i++) {
      const x = P[i*3] + D[i*3], y = P[i*3+1] + D[i*3+1], z = P[i*3+2] + D[i*3+2];
      const b = body.fine.nearest(x, y, z); if (b < 0) continue;
      const nx = NB[b*3], ny = NB[b*3+1], nz = NB[b*3+2];
      const d = (x - PB[b*3]) * nx + (y - PB[b*3+1]) * ny + (z - PB[b*3+2]) * nz;
      let dl = 0; if (d < cageEase) dl = cageEase - d; else if (conform) dl = -Math.min(0.02, (d - cageEase) * conform * 0.5);
      D[i*3] += nx * dl; D[i*3+1] += ny * dl; D[i*3+2] += nz * dl;
    }
    smoothField(D, 3, topo, 2);
  }
  for (let i = 0; i < pm; i++) {
    const x = P[i*3] + D[i*3], y = P[i*3+1] + D[i*3+1], z = P[i*3+2] + D[i*3+2];
    const b = body.fine.nearest(x, y, z); if (b < 0) continue;
    const d = (x - PB[b*3]) * NB[b*3] + (y - PB[b*3+1]) * NB[b*3+1] + (z - PB[b*3+2]) * NB[b*3+2];
    if (d < cageEase * 0.9) { const s = cageEase * 0.9 - d; D[i*3] += NB[b*3]*s; D[i*3+1] += NB[b*3+1]*s; D[i*3+2] += NB[b*3+2]*s; }
  }
  for (let i = 0; i < pm * 3; i++) P[i] += D[i];
  N = proxyNormals(P, topo, px.fs);
  // 4. drive the detail from the cage, then a light, smoothed clearance pass
  for (const p of parts) {
    const m = p.W.m, Wp = new Float32Array(m * 3); evalBinding(P, N, topo, p.bd, Wp); p.Wp = Wp;
    const D2 = new Float32Array(m * 3);
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < m; i++) {
        const x = Wp[i*3] + D2[i*3], y = Wp[i*3+1] + D2[i*3+1], z = Wp[i*3+2] + D2[i*3+2];
        const b = body.fine.nearest(x, y, z); if (b < 0) continue;
        const d = (x - PB[b*3]) * NB[b*3] + (y - PB[b*3+1]) * NB[b*3+1] + (z - PB[b*3+2]) * NB[b*3+2];
        const need = Math.min(ease, 0.002);
        if (d < need) { const s = need - d; D2[i*3] += NB[b*3]*s; D2[i*3+1] += NB[b*3+1]*s; D2[i*3+2] += NB[b*3+2]*s; }
      }
      if (round < 2) smoothField(D2, 3, p.W, 3);
    }
    // rigid pieces take one clearance push for the whole piece
    for (const g of rigid[parts.indexOf(p)]) { let x = 0, y = 0, z = 0; for (const i of g) { x += D2[i*3]; y += D2[i*3+1]; z += D2[i*3+2]; } x /= g.length; y /= g.length; z /= g.length; for (const i of g) { D2[i*3] = x; D2[i*3+1] = y; D2[i*3+2] = z; } }
    for (let i = 0; i < m * 3; i++) Wp[i] += D2[i];
  }
  // 5. weights: body -> cage (smoothed on the cage) -> detail (barycentric)
  let PBind = P, pI = null, pW = null;
  if (B.skinned) {
    const used = new Map(), near = new Int32Array(pm);
    for (let i = 0; i < pm; i++) { let b = body.fine.nearest(P[i*3], P[i*3+1], P[i*3+2]); if (b < 0) b = body.coarse.nearest(P[i*3], P[i*3+1], P[i*3+2]); near[i] = Math.max(0, b);
      for (let k = 0; k < 4; k++) { const bi = B.skinIdx[near[i]*4+k]; if (!used.has(bi)) used.set(bi, used.size); } }
    const nb = used.size, boneOf = [...used.keys()], Wd = new Float32Array(pm * nb);
    for (let i = 0; i < pm; i++) for (let k = 0; k < 4; k++) Wd[i*nb + used.get(B.skinIdx[near[i]*4+k])] += B.skinW[near[i]*4+k];
    smoothField(Wd, nb, topo, Math.max(2, src.fit.smoothW));
    pI = new Uint16Array(pm * 4); pW = new Float32Array(pm * 4);
    for (let i = 0; i < pm; i++) topRows(Wd, nb, boneOf, [[i, 1]], pI, pW, i);
    PBind = new Float32Array(pm * 3); unposeInto(P, pm, pI, pW, mats, PBind);
    for (const p of parts) {
      const m = p.W.m, dI = new Uint16Array(m * 4), dW = new Float32Array(m * 4), tr = topo.tris;
      for (let i = 0; i < m; i++) { const t = p.bd.tri[i];
        topRows(Wd, nb, boneOf, [[tr[t*3], p.bd.bary[i*3]], [tr[t*3+1], p.bd.bary[i*3+1]], [tr[t*3+2], p.bd.bary[i*3+2]]], dI, dW, i); }
      p.dI = dI; p.dW = dW; p.WBind = new Float32Array(m * 3); unposeInto(p.Wp, m, dI, dW, mats, p.WBind);
    }
  } else parts.forEach(p => { p.WBind = p.Wp; });
  // 6. re-bind in bind space so sculpting the cage later reproduces this exact result
  const NBind = proxyNormals(PBind, topo, px.fs), hashB = buildHash(PBind, pm, px.h * B.unit);
  const group = new T.Group(); group.name = src.name;
  const binds = [];
  let total = 0;
  const partSeeds = px.seeds;
  parts.forEach((p, k) => {
    // cage frames rotate between posed and bind space, so re-express authored normals too
    const bdB = bindToProxy(p.WBind, p.W.m, partSeeds[k], PBind, NBind, topo, hashB); rigidifyBinding(bdB, p.WBind, rigid[k], PBind, NBind, topo);
    bdB.map = p.W.map; bdB.nf = p.nf || null;
    binds.push(bdB);
    const geo = p.part.geo.clone();
    ['skinIndex', 'skinWeight'].forEach(a => geo.deleteAttribute(a));
    const nOut = geo.attributes.position.count, pos = new Float32Array(nOut * 3), nrm = geo.attributes.normal ? new Float32Array(nOut * 3) : null;
    evalBinding(PBind, NBind, topo, bdB, new Float32Array(p.W.m * 3), p.W.map, pos, bdB.nf, nrm);
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    if (nrm) geo.setAttribute('normal', new T.BufferAttribute(nrm, 3)); else geo.computeVertexNormals();
    if (B.skinned) {
      const sI = new Uint16Array(nOut * 4), sW = new Float32Array(nOut * 4);
      for (let j = 0; j < nOut; j++) { const i = p.W.map[j]; for (let q = 0; q < 4; q++) { sI[j*4+q] = p.dI[i*4+q]; sW[j*4+q] = p.dW[i*4+q]; } }
      geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(sI, 4)); geo.setAttribute('skinWeight', new T.Float32BufferAttribute(sW, 4));
    }
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const mats2 = Array.isArray(p.part.material) ? p.part.material.map(x => x.clone()) : p.part.material.clone();
    const mesh = B.skinned ? new T.SkinnedMesh(geo, mats2) : new T.Mesh(geo, mats2);
    if (B.skinned) mesh.bind(B.skeleton, new T.Matrix4());
    mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh); total += nOut;
  });
  // cage mesh (bind space, skinned like the garment, hidden until you sculpt)
  const cg = new T.BufferGeometry();
  cg.setAttribute('position', new T.BufferAttribute(PBind, 3)); cg.setIndex(new T.BufferAttribute(topo.tris, 1));
  if (B.skinned) { cg.setAttribute('skinIndex', new T.Uint16BufferAttribute(pI, 4)); cg.setAttribute('skinWeight', new T.Float32BufferAttribute(pW, 4)); }
  const cage = B.skinned ? new T.SkinnedMesh(cg, proxyMat) : new T.Mesh(cg, proxyMat);
  if (B.skinned) cage.bind(B.skeleton, new T.Matrix4());
  cage.frustumCulled = false; cage.visible = false; cage.renderOrder = 6; cage.name = src.name + ' cage';
  void NM;
  return { group, verts: total, ms: Math.round(performance.now() - t0), retargeted: !!rplan,
    proxy: { mesh: cage, topo, fs: px.fs, N: new Float32Array(pm * 3), binds, size: px.h, P0 } };
}

