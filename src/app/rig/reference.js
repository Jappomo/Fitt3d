/* ================= Experimental: quick rig for unrigged avatars =================
   The default avatar is the reference. Its joints are carried over to the new body by matching
   cross-sections (crotch, neck, torso, limb loops), you adjust them, then its skin weights are
   copied: the reference is bent into the new joint layout and every vertex takes the weights of
   the closest point on it. The result is baked into a .glb and loaded like any rigged avatar. */
const RIG_HELPER = /twist|share|cc_base|breast|rib|eye|jaw|teeth|tongue|facial/i;
let RIG_REF = null, RG = null;
const rigV = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

async function loadRigRef() {
  if (RIG_REF) return RIG_REF;
  const av = await defaultAvatarEntry(); if (!av) throw new Error('noref');
  if (!S.defaultBuf) S.defaultBuf = await fetchAsset(av.file);
  const { root } = await parseBuffer(av.file.split('/').pop(), S.defaultBuf.slice(0));
  root.rotation.x += uprightRotation(root); root.updateMatrixWorld(true);
  let box = new T.Box3().setFromObject(root); const h = box.getSize(rigV()).y;
  root.scale.multiplyScalar(1.75 / h); root.updateMatrixWorld(true);
  box = new T.Box3().setFromObject(root); const c = box.getCenter(rigV());
  root.position.x -= c.x; root.position.z -= c.z; root.position.y -= box.min.y; root.updateMatrixWorld(true);
  const skinned = []; root.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
  if (!skinned.length) throw new Error('noref');
  rebindSkinned(skinned);
  const skip = /eye|teeth|tooth|tongue|lash|brow|cornea|iris|pupil/i, cands = skinned.filter(m => !skip.test(m.name));
  const main = (cands.length ? cands : skinned).reduce((a, b) => b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a);
  const sk = main.skeleton, meshes = (cands.length ? cands : skinned).filter(m => m.skeleton === sk);
  const B = analyzeBody(meshes.map(m => ({ geo: m.geometry, matrix: m.bindMatrix, remap: null })), sk);
  const set = new Set(sk.bones), nb = sk.bones.length;
  const bones = sk.bones.map((b, i) => {
    let p = b.parent; while (p && !set.has(p)) p = p.parent;
    const pos = rigV(), q = new T.Quaternion(), s = rigV(); b.matrixWorld.decompose(pos, q, s);
    return { i, name: b.name, parent: p ? sk.bones.indexOf(p) : -1, P: pos, Q: q, main: !RIG_HELPER.test(b.name) };
  });
  bones.forEach(b => { b.kids = bones.filter(k => k.parent === b.i).map(k => k.i); });
  // which bones are the arms, legs and spine comes from the joint detection + the default avatar's Map binding,
  // not from bone names, so a reference avatar with any naming works once it is mapped
  const refMap = (typeof DB !== 'undefined' && await DB.getMeta('boneMap:default')) || {};
  const sl = detectPoseBones(sk.bones, B.cx, refMap), ix = b => (b ? sk.bones.indexOf(b) : -1);
  const slot = { pelvis: ix(sl.pelvis), chest: ix(sl.chest) };
  for (const k of ['arm', 'fore', 'hand', 'thigh', 'shin', 'foot']) slot[k] = { 1: ix(sl[k][1]), [-1]: ix(sl[k][-1]) };
  const desc = i => { const out = new Set(); if (i < 0) return out; const walk = j => bones[j].kids.forEach(k => { out.add(k); walk(k); }); out.add(i); walk(i); return out; };
  const armOf = new Int8Array(nb), legOf = new Int8Array(nb), fingers = new Set();
  for (const sd of [1, -1]) { desc(slot.arm[sd]).forEach(i => (armOf[i] = sd)); desc(slot.thigh[sd]).forEach(i => (legOf[i] = sd));
    desc(slot.hand[sd]).forEach(i => { if (i !== slot.hand[sd]) fingers.add(i); }); }
  RIG_REF = { B, bones, nb, F: rigFeatures(B), slot, armOf, legOf, fingers };
  return RIG_REF;
}

