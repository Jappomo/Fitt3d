/* ---------- collect the export model ---------- */
const _m4 = new T.Matrix4(), _v3 = new T.Vector3(), _q = new T.Quaternion(), _s3 = new T.Vector3();
function cleanMatrix(m) { m.decompose(_v3, _q, _s3); return new T.Matrix4().compose(_v3.clone(), _q.clone(), new T.Vector3(1, 1, 1)); }
function boneAncestor(o, set) { let p = o.parent; while (p && !set.has(p)) p = p.parent; return p || null; }
function collectExport(o) {
  const rigged = o.rig === 'rigged' && !!S.skeleton;
  const sk = S.skeleton, set = new Set(sk ? sk.bones : []);
  const src = exportSources(o);
  // pass 1: bind pose. Joints (scale stripped) and bind-space geometry
  const prevPose = S.pose; if (S.action) { S.action.stop(); S.action = null; }
  S.exporting = true; restPose(); S.charRoot.updateMatrixWorld(true);
  const bones = [];
  if (rigged) sk.bones.forEach((b, i) => { const p = boneAncestor(b, set); bones.push({ name: b.name, parent: p ? sk.bones.indexOf(p) : -1, bind: cleanMatrix(new T.Matrix4().copy(sk.boneInverses[i]).invert()) }); });
  const meshes = [];
  for (const s of src) {
    const ob = s.obj, g = ob.geometry; if (!g || !g.attributes.position) continue;
    const skinned = ob.isSkinnedMesh && rigged && g.attributes.skinIndex;
    const boneParent = rigged && !ob.isSkinnedMesh ? boneAncestor(ob, set) : null;
    meshes.push({ s, ob, skinned, boneParent: boneParent ? sk.bones.indexOf(boneParent) : -1,
      bindWorld: ob.isSkinnedMesh ? ob.bindMatrix.clone() : ob.matrixWorld.clone() });
  }
  // pass 2: the pose the file opens in
  if (sk) applyGenericPose(o.pose, 0); S.charRoot.updateMatrixWorld(true); if (sk) sk.update();
  if (rigged) sk.bones.forEach((b, i) => { bones[i].pose = cleanMatrix(b.matrixWorld); });
  const out = [];
  for (const m of meshes) {
    const ob = m.ob, g = ob.geometry, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv, n = pa.count;
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = ua ? new Float32Array(n * 2) : null;
    let skin = null;
    if (m.skinned) {
      // bind space (the shape the skin is defined on), joints remapped to the export skeleton
      const M = m.bindWorld, N3 = new T.Matrix3().getNormalMatrix(M), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, map = ob.skeleton.bones.map(b => sk.bones.indexOf(b));
      skin = { idx: new Uint16Array(n * 4), w: new Float32Array(n * 4) };
      for (let i = 0; i < n; i++) {
        _v3.fromBufferAttribute(pa, i).applyMatrix4(M); pos[i*3] = _v3.x; pos[i*3+1] = _v3.y; pos[i*3+2] = _v3.z;
        if (na) { _v3.fromBufferAttribute(na, i).applyMatrix3(N3).normalize(); nrm[i*3] = _v3.x; nrm[i*3+1] = _v3.y; nrm[i*3+2] = _v3.z; }
        let tw = 0; for (let k = 0; k < 4; k++) { const w = comp(sw, i, k), b = map[comp(si, i, k)]; skin.idx[i*4+k] = Math.max(0, b); skin.w[i*4+k] = b >= 0 ? w : 0; tw += skin.w[i*4+k]; }
        if (tw > 0) for (let k = 0; k < 4; k++) skin.w[i*4+k] /= tw;
      }
    } else if (m.boneParent >= 0) {
      // carried by a joint: bind-space shape expressed in the joint's (clean) frame
      const Bi = bones[m.boneParent].bind.clone().invert().multiply(m.bindWorld), N3 = new T.Matrix3().getNormalMatrix(Bi);
      for (let i = 0; i < n; i++) { _v3.fromBufferAttribute(pa, i).applyMatrix4(Bi); pos[i*3] = _v3.x; pos[i*3+1] = _v3.y; pos[i*3+2] = _v3.z;
        if (na) { _v3.fromBufferAttribute(na, i).applyMatrix3(N3).normalize(); nrm[i*3] = _v3.x; nrm[i*3+1] = _v3.y; nrm[i*3+2] = _v3.z; } }
    } else if (ob.isSkinnedMesh) {
      // static export: skinning baked into the chosen pose
      ob.skeleton.update();
      const P = new T.Vector3(), Nn = new T.Vector3(), mat = new T.Matrix4(), me = mat.elements, bm = ob.skeleton.boneMatrices, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
      const B = ob.bindMatrix, Bn = new T.Matrix3().getNormalMatrix(B), N3 = new T.Matrix3();
      for (let i = 0; i < n; i++) {
        me.fill(0); for (let k = 0; k < 4; k++) { const w = comp(sw, i, k); if (!w) continue; const b = comp(si, i, k) * 16; for (let q = 0; q < 16; q++) me[q] += w * bm[b + q]; }
        P.fromBufferAttribute(pa, i).applyMatrix4(B).applyMatrix4(mat); pos[i*3] = P.x; pos[i*3+1] = P.y; pos[i*3+2] = P.z;
        if (na) { N3.getNormalMatrix(mat); Nn.fromBufferAttribute(na, i).applyMatrix3(Bn).applyMatrix3(N3).normalize(); nrm[i*3] = Nn.x; nrm[i*3+1] = Nn.y; nrm[i*3+2] = Nn.z; }
      }
    } else {
      const M = ob.matrixWorld, N3 = new T.Matrix3().getNormalMatrix(M);
      for (let i = 0; i < n; i++) { _v3.fromBufferAttribute(pa, i).applyMatrix4(M); pos[i*3] = _v3.x; pos[i*3+1] = _v3.y; pos[i*3+2] = _v3.z;
        if (na) { _v3.fromBufferAttribute(na, i).applyMatrix3(N3).normalize(); nrm[i*3] = _v3.x; nrm[i*3+1] = _v3.y; nrm[i*3+2] = _v3.z; } }
    }
    if (!na) computeFlatNormals(pos, g.index ? g.index.array : null, n, nrm);
    // UVs in the target format's convention
    if (uv) {
      const srcTop = m.s.fmt === 'glb' || m.s.fmt === 'gltf', wantTop = o.fmt === 'glb', flip = (srcTop !== wantTop) !== !!o.flipUV;
      for (let i = 0; i < n; i++) { uv[i*2] = ua.getX(i); uv[i*2+1] = flip ? 1 - ua.getY(i) : ua.getY(i); }
    }
    const index = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);
    const mats = [].concat(ob.userData.orig || ob.material);
    const groups = g.groups && g.groups.length && mats.length > 1 ? g.groups.map(gr => ({ start: gr.start, count: gr.count, mi: gr.materialIndex || 0 })) : [{ start: 0, count: index.length, mi: 0 }];
    const col = m.s.cloth && m.s.cloth.length === n ? clothRGBA(m.s.cloth, (o.clothCh || 'rgb')) : null;
    out.push({ name: m.s.name, cage: !!m.s.cage, pos, nrm, uv, col, clothP: col ? m.s.clothP : null, skin, index, groups, mats, boneParent: m.boneParent });
  }
  S.exporting = false; setPose(prevPose);
  return { bones, meshes: out.map(weldExportMesh), rigged };
}
function computeFlatNormals(pos, idx, n, out) {
  const tc = idx ? idx.length : n;
  for (let t = 0; t < tc; t += 3) { const a = idx ? idx[t] : t, b = idx ? idx[t+1] : t + 1, c = idx ? idx[t+2] : t + 2;
    const ux = pos[b*3]-pos[a*3], uy = pos[b*3+1]-pos[a*3+1], uz = pos[b*3+2]-pos[a*3+2], vx = pos[c*3]-pos[a*3], vy = pos[c*3+1]-pos[a*3+1], vz = pos[c*3+2]-pos[a*3+2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx; for (const v of [a, b, c]) { out[v*3] += nx; out[v*3+1] += ny; out[v*3+2] += nz; } }
  for (let i = 0; i < n; i++) { const l = Math.hypot(out[i*3], out[i*3+1], out[i*3+2]) || 1; out[i*3] /= l; out[i*3+1] /= l; out[i*3+2] /= l; }
}
/* weld: corners with the same position, normal and UV become one vertex, so faces stay connected.
   Also keeps a position-only welding (control points) for FBX. */
function weldExportMesh(m) {
  const n = m.pos.length / 3, key = new Map(), remap = new Int32Array(n), pkey = new Map(), cp = new Int32Array(n);
  const P = [], N = [], U = [], C = [], SI = [], SW = []; const CP = [], CSI = [], CSW = [];
  const r = (x, s) => Math.round(x * s);
  for (let i = 0; i < n; i++) {
    const pk = r(m.pos[i*3], 1e5) + ',' + r(m.pos[i*3+1], 1e5) + ',' + r(m.pos[i*3+2], 1e5);
    let c = pkey.get(pk); if (c === undefined) { c = CP.length / 3; pkey.set(pk, c); CP.push(m.pos[i*3], m.pos[i*3+1], m.pos[i*3+2]); if (m.skin) for (let k = 0; k < 4; k++) { CSI.push(m.skin.idx[i*4+k]); CSW.push(m.skin.w[i*4+k]); } }
    cp[i] = c;
    const k = pk + '|' + r(m.nrm[i*3], 1e3) + ',' + r(m.nrm[i*3+1], 1e3) + ',' + r(m.nrm[i*3+2], 1e3) + (m.uv ? '|' + r(m.uv[i*2], 1e5) + ',' + r(m.uv[i*2+1], 1e5) : '') + (m.col ? '|' + r(m.col[i*4], 1e3) + ',' + r(m.col[i*4+1], 1e3) + ',' + r(m.col[i*4+2], 1e3) + ',' + r(m.col[i*4+3], 1e3) : '');
    let v = key.get(k);
    if (v === undefined) { v = P.length / 3; key.set(k, v); P.push(m.pos[i*3], m.pos[i*3+1], m.pos[i*3+2]); N.push(m.nrm[i*3], m.nrm[i*3+1], m.nrm[i*3+2]);
      if (m.uv) U.push(m.uv[i*2], m.uv[i*2+1]); if (m.col) C.push(m.col[i*4], m.col[i*4+1], m.col[i*4+2], m.col[i*4+3]); if (m.skin) for (let q = 0; q < 4; q++) { SI.push(m.skin.idx[i*4+q]); SW.push(m.skin.w[i*4+q]); } }
    remap[i] = v;
  }
  // drop triangles that collapsed to a line or a point
  const idx = [], corner = [], groups = [];
  for (const g of m.groups) { const s0 = idx.length;
    for (let t = g.start; t + 2 < g.start + g.count; t += 3) { const a = m.index[t], b = m.index[t+1], c = m.index[t+2];
      if (cp[a] === cp[b] || cp[b] === cp[c] || cp[a] === cp[c]) continue; idx.push(remap[a], remap[b], remap[c]); corner.push(a, b, c); }
    groups.push({ start: s0, count: idx.length - s0, mi: g.mi }); }
  return { ...m, pos: new Float32Array(P), nrm: new Float32Array(N), uv: m.uv ? new Float32Array(U) : null, col: m.col ? new Float32Array(C) : null,
    cornerCol: m.col ? corner.map(i => [m.col[i*4], m.col[i*4+1], m.col[i*4+2], m.col[i*4+3]]) : null,
    skin: m.skin ? { idx: new Uint16Array(SI), w: new Float32Array(SW) } : null, index: idx, groups,
    // FBX view: control points + per-corner data
    cp: new Float32Array(CP), cpSkin: m.skin ? { idx: new Uint16Array(CSI), w: new Float32Array(CSW) } : null,
    cornerCp: corner.map(i => cp[i]), cornerN: corner.map(i => [m.nrm[i*3], m.nrm[i*3+1], m.nrm[i*3+2]]), cornerUV: m.uv ? corner.map(i => [m.uv[i*2], m.uv[i*2+1]]) : null };
}

/* ---------- materials ---------- */
function exportMaterial(mat, o) {
  const out = new T.MeshStandardMaterial({ name: mat.name || 'Material', color: mat.color ? mat.color.clone() : new T.Color(1, 1, 1), roughness: 1, metalness: 0,
    transparent: !!mat.transparent, opacity: mat.opacity ?? 1, alphaTest: mat.alphaTest || 0, side: mat.side });
  if (o.maps) for (const k of ['map', 'normalMap']) if (mat[k] && mat[k].image) { const tx = mat[k].clone(); tx.flipY = false; tx.needsUpdate = true; out[k] = tx; if (k === 'map') out.map.encoding = T.sRGBEncoding; }
  return out;
}
async function imageBytes(img) {
  const c = document.createElement('canvas'); c.width = img.width || img.videoWidth || 1; c.height = img.height || img.videoHeight || 1;
  c.getContext('2d').drawImage(img, 0, 0);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

