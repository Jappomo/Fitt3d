/* ---------- build the skinned avatar (for preview and for the final .glb) ---------- */
function rigBuildModel(R, der, sw) {
  const g = new T.Group(); g.name = 'RiggedAvatar';
  const bones = R.bones.map(b => { const o = new T.Bone(); o.name = b.name; return o; });
  const Mw = R.bones.map(b => new T.Matrix4().compose(der.P[b.i], der.Q[b.i], rigV(1, 1, 1)));
  R.bones.forEach(b => {
    const L = b.parent >= 0 ? new T.Matrix4().copy(Mw[b.parent]).invert().multiply(Mw[b.i]) : Mw[b.i].clone();
    L.decompose(bones[b.i].position, bones[b.i].quaternion, bones[b.i].scale);
    (b.parent >= 0 ? bones[b.parent] : g).add(bones[b.i]);
  });
  g.updateMatrixWorld(true);
  const skel = new T.Skeleton(bones), B = S.B, fine = B.hash, coarse = buildHash(B.pos, B.n, 0.15);
  const src = []; S.charRoot.children[0].traverse(o => { if (o.isMesh) src.push(o); });
  S.charRoot.updateMatrixWorld(true);
  for (const m of src) {
    const geo = m.geometry.clone(); geo.morphAttributes = {}; geo.applyMatrix4(m.matrixWorld);
    const pa = geo.attributes.position, n = pa.count, si = new Uint16Array(n * 4), wv = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      let j = fine.nearest(pa.getX(i), pa.getY(i), pa.getZ(i)); if (j < 0) j = coarse.nearest(pa.getX(i), pa.getY(i), pa.getZ(i)); if (j < 0) j = 0;
      for (let k = 0; k < 4; k++) { si[i*4+k] = sw.idx[j*4+k]; wv[i*4+k] = sw.wt[j*4+k]; }
    }
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new T.Float32BufferAttribute(wv, 4));
    const sm = new T.SkinnedMesh(geo, m.material); sm.name = m.name || 'Body'; sm.frustumCulled = false;
    g.add(sm); sm.bind(skel, new T.Matrix4());
  }
  return { group: g, bones, skel };
}

