/* ---------- placement ---------- */
function placeMatrix(c) {
  const pl = c.place, s = c.baseScale * pl.scale / 100;
  const base = placeBase(c, pl, s);
  return pl.xf ? new T.Matrix4().fromArray(pl.xf).multiply(base) : base;
}
function placeBase(c, pl, s) {
  return new T.Matrix4().makeTranslation(c.anchor.x + pl.x / 100, c.anchor.y + pl.y / 100, c.anchor.z + pl.z / 100)
    .multiply(new T.Matrix4().makeRotationY(pl.rot * Math.PI / 180))
    .multiply(new T.Matrix4().makeRotationX((pl.tilt || 0) * Math.PI / 180))
    .multiply(new T.Matrix4().makeScale(s, s, s))
    .multiply(new T.Matrix4().makeTranslation(-c.pivot.x, -c.pivot.y, -c.pivot.z));
}
function makeCustomSource(root, name) {
  // garments from the same pipeline share the character's axis convention
  root.updateMatrixWorld(true);
  const gs = new T.Box3().setFromObject(root).getSize(new T.Vector3());
  const rot = (S.importRot && !(gs.y > gs.z * 1.25)) ? S.importRot : (gs.z > gs.y * 1.5 ? -Math.PI / 2 : 0);
  if (rot) root.rotation.x += rot;
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const g = o.geometry.clone();
    ['skinIndex', 'skinWeight'].forEach(a => g.deleteAttribute(a));
    g.morphAttributes = {};
    g.applyMatrix4(o.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const mats = (Array.isArray(o.material) ? o.material : [o.material]).map(m => { const c = matte(m); c.side = T.DoubleSide; return c; });
    parts.push({ geo: g, material: Array.isArray(o.material) ? mats : mats[0] });
  });
  if (!parts.length) return null;
  const box = new T.Box3(); for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
  const size = box.getSize(new T.Vector3()), pivot = box.getCenter(new T.Vector3());
  let base = (!S.isMannequin && S.importScale) ? S.importScale : 1;
  const h = size.y * base;
  if (h > 1000) base *= 0.001; else if (h > 10) base *= 0.01; else if (h < 0.02) base *= 100;
  const sy = size.y * base, H = S.isMannequin ? S.params.height / 100 : 1.75;
  const minY = (box.min.y) * base, maxY = box.max.y * base;
  const keepY = minY > -0.15 && maxY < H * 1.3 && sy < H * 1.2;
  const anchor = new T.Vector3(0, keepY ? pivot.y * base : H * 0.6, 0);
  let verts = 0; for (const p of parts) verts += p.geo.attributes.position.count;
  return { name, parts, pivot, baseScale: base, anchor, verts, axisRot: rot,
    place: { scale: 100, x: 0, y: 0, z: 0, rot: 0, tilt: 0 },
    pose: { armRaise: 0, armFwd: 0, elbow: 0, legSpread: 0, knee: 0, footPitch: 0, footTwist: 0 },
    fit: { ease: 4, conform: 40, proxy: 3, smoothW: 6 } };
}

