/* ---------- GLB ---------- */
async function writeGLB(X, o) {
  const root = new T.Group(); root.name = 'FITT3D';
  const matCache = new Map(), mt = m => { if (!matCache.has(m)) matCache.set(m, exportMaterial(m, o)); return matCache.get(m); };
  let skeleton = null; const bones = [];
  if (X.rigged) {
    X.bones.forEach(b => { const bo = new T.Bone(); bo.name = b.name; bones.push(bo); });
    X.bones.forEach((b, i) => { const L = b.parent >= 0 ? X.bones[b.parent].pose.clone().invert().multiply(b.pose) : b.pose.clone();
      L.decompose(bones[i].position, bones[i].quaternion, bones[i].scale); (b.parent >= 0 ? bones[b.parent] : root).add(bones[i]); });
    root.updateMatrixWorld(true);
    skeleton = new T.Skeleton(bones, X.bones.map(b => b.bind.clone().invert()));
  }
  for (const m of X.meshes) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new T.BufferAttribute(m.nrm, 3));
    if (m.uv) g.setAttribute('uv', new T.BufferAttribute(m.uv, 2));
    if (m.col) g.setAttribute('color', new T.BufferAttribute(m.col, 4));   // cloth mask (COLOR_0)
    g.setIndex(m.index); m.groups.forEach(gr => g.addGroup(gr.start, gr.count, gr.mi));
    const mats = m.cage ? [new T.MeshBasicMaterial({ name: 'Cage', color: 0x5cc9d5, wireframe: true })] : m.mats.map(mt);
    let mesh;
    if (m.skin && skeleton) {
      g.setAttribute('skinIndex', new T.Uint16BufferAttribute(m.skin.idx, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(m.skin.w, 4));
      mesh = new T.SkinnedMesh(g, mats.length > 1 ? mats : mats[0]); root.add(mesh); mesh.bind(skeleton, new T.Matrix4());
    } else { mesh = new T.Mesh(g, mats.length > 1 ? mats : mats[0]); (m.boneParent >= 0 && bones[m.boneParent] ? bones[m.boneParent] : root).add(mesh); }
    mesh.name = m.name; if (m.clothP) mesh.userData = { fitt3dCloth: m.clothP };   // written as the node's extras
  }
  const anims = X.rigged && o.anims ? (S.clips || []) : [];
  return new Promise((res, rej) => new T.GLTFExporter().parse(root, res, rej, { binary: true, animations: anims }));
}

