/* ---------------- import / export ---------------- */
async function equipCustom(id) {
  const entry = S.customLib.get(id);
  if (S.equipped.has(id)) { unequip(id); return; }
  if (!entry.custom) {
    S.busy = true; status(`Loading ${entry.def.name}`, true);
    try { await ensureSource(entry); } catch (e) { console.error(e); S.busy = false; status('Could not load that garment'); toast('This garment file could not be read.'); return; }
    S.busy = false;
    if (!entry.saved || !entry.saved.fit) { openFitting(entry.custom, id); return; }
  }
  status(`Binding ${entry.def.name}`, true);
  requestAnimationFrame(() => { try { const r = bindCustomEntry(entry); setPose(S.pose); S.equipped.set(id, entry); S.selected = id; resolveLayers(); status(`Bound ${entry.def.name} · ${r.verts.toLocaleString()} verts · ${r.ms} ms`); } catch (e) { console.error(e); status('Binding failed'); } renderWearList(); renderGrid(); });
}
async function importFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!['glb', 'gltf', 'fbx', 'obj'].includes(ext)) { toast('Use a .glb, .gltf, .fbx or .obj character file.'); return; }
  const ok = await loadCharacter(file.name, await file.arrayBuffer(), false);
  if (ok && SETTINGS.exp.autoRig && !S.skeleton && !S.isMannequin) askBuildRig(file.name);
  return ok;
}
function parseBuffer(name, buf) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (ext === 'glb' || ext === 'gltf') return new Promise((res, rej) => new T.GLTFLoader().parse(ext === 'gltf' ? new TextDecoder().decode(buf) : buf, '', g => res({ root: g.scene, clips: g.animations || [] }), rej));
  if (ext === 'fbx') { const r = new T.FBXLoader().parse(buf, ''); return Promise.resolve({ root: r, clips: r.animations || [] }); }
  if (ext === 'obj') return Promise.resolve({ root: new T.OBJLoader().parse(new TextDecoder().decode(buf)), clips: [] });
  return Promise.reject(new Error('ext'));
}
/* Z-up files (Unreal, Character Creator, 3ds Max) are stood upright */
function uprightRotation(root) {
  root.updateMatrixWorld(true);
  const s = new T.Box3().setFromObject(root).getSize(new T.Vector3());
  return s.z > s.y * 1.5 ? -Math.PI / 2 : 0;
}
/* Bake whatever pose the file loaded in and re-bind there, so bind space = the page's upright, metre-scaled world */
function rebindSkinned(skinned) {
  const skels = new Set();
  const mats = new Map();
  for (const mesh of skinned) {
    const sk = mesh.skeleton;
    if (!mats.has(sk)) mats.set(sk, sk.bones.map((b, i) => new T.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).elements));
    const M = mats.get(sk), g = mesh.geometry, pa = g.attributes.position, na = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const bm = mesh.bindMatrix, inv = new T.Matrix4().copy(mesh.matrixWorld).invert();
    const A = new T.Matrix4(), ae = A.elements, F = new T.Matrix4(), N3 = new T.Matrix3(), v = new T.Vector3();
    const pos = new Float32Array(pa.count * 3), nrm = na ? new Float32Array(pa.count * 3) : null;
    for (let i = 0; i < pa.count; i++) {
      ae.fill(0); let tw = 0;
      for (let k = 0; k < 4; k++) { const w = comp(sw, i, k); if (!w) continue; tw += w; const e = M[comp(si, i, k)]; for (let q = 0; q < 16; q++) ae[q] += w * e[q]; }
      if (!tw) A.identity();
      F.multiplyMatrices(inv, A).multiply(bm);
      v.fromBufferAttribute(pa, i).applyMatrix4(F); pos[i*3] = v.x; pos[i*3+1] = v.y; pos[i*3+2] = v.z;
      if (nrm) { N3.getNormalMatrix(F); v.fromBufferAttribute(na, i).applyMatrix3(N3).normalize(); nrm[i*3] = v.x; nrm[i*3+1] = v.y; nrm[i*3+2] = v.z; }
    }
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    if (nrm) g.setAttribute('normal', new T.BufferAttribute(nrm, 3));
    g.morphAttributes = {}; mesh.morphTargetInfluences = undefined;
    g.computeBoundingBox(); g.computeBoundingSphere();
    skels.add(sk);
  }
  for (const sk of skels) sk.calculateInverses();
  for (const mesh of skinned) mesh.bind(mesh.skeleton, mesh.matrixWorld.clone());
}
/* smooth shading across UV seams and flat-normal exports */
function smoothNormals(geo) {
  const pa = geo.attributes.position, n = pa.count, idx = geo.index;
  const key = new Map(), id = new Int32Array(n); let m = 0;
  for (let i = 0; i < n; i++) { const k = Math.round(pa.getX(i) * 1e4) + ',' + Math.round(pa.getY(i) * 1e4) + ',' + Math.round(pa.getZ(i) * 1e4); let v = key.get(k); if (v === undefined) { v = m++; key.set(k, v); } id[i] = v; }
  const acc = new Float32Array(m * 3), tc = idx ? idx.count : n;
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let t = 0; t < tc; t += 3) {
    const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
    a.fromBufferAttribute(pa, i0); b.fromBufferAttribute(pa, i1); c.fromBufferAttribute(pa, i2);
    c.sub(b); b.sub(a); c.cross(b);
    for (const i of [i0, i1, i2]) { acc[id[i]*3] -= c.x; acc[id[i]*3+1] -= c.y; acc[id[i]*3+2] -= c.z; }
  }
  const out = new Float32Array(n * 3), old = geo.attributes.normal;
  for (let i = 0; i < n; i++) {
    let x = acc[id[i]*3], y = acc[id[i]*3+1], z = acc[id[i]*3+2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    if (old && x * old.getX(i) + y * old.getY(i) + z * old.getZ(i) < 0) { x = -x; y = -y; z = -z; }
    out[i*3] = x; out[i*3+1] = y; out[i*3+2] = z;
  }
  geo.setAttribute('normal', new T.BufferAttribute(out, 3));
}
async function loadCharacter(name, buf, isDefault, opts = {}) {
  if (S.busy) return;
  if (S.fitting) cancelFitting(true);
  if (K) endSculpt();
  S.busy = true; status(`Loading ${name}`, true);
  try {
    const { root, clips } = await parseBuffer(name, buf);
    await nextFrame();
    const rot = uprightRotation(root);
    root.rotation.x += rot; S.importRot = rot;
    root.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(root), size = box.getSize(new T.Vector3());
    if (!isFinite(size.y) || size.y <= 0) throw new Error('empty');
    // units: files over 10 units tall are centimetres, over 1000 millimetres
    const h = size.y, unitF = h >= 1000 ? 0.001 : h >= 10 ? 0.01 : 1, realH = h * unitF;
    let mode = opts.scaleMode || (isDefault ? 'scale' : null);
    if (!mode) mode = Math.abs(realH - 1.75) <= 0.03 ? 'scale' : await chooseAvatarScale(name, realH, unitF);
    const sc = mode === 'scale' ? 1.75 / h : unitF;
    root.scale.multiplyScalar(sc); S.importScale = sc; S.charH = h * sc; S.scaleMode = mode;
    root.updateMatrixWorld(true);
    const b2 = new T.Box3().setFromObject(root), c2 = b2.getCenter(new T.Vector3());
    root.position.x -= c2.x; root.position.z -= c2.z; root.position.y -= b2.min.y;
    root.updateMatrixWorld(true);
    const skinned = [], plain = [], skip = /eye|teeth|tooth|tongue|lash|brow|cornea|iris|pupil/i;
    root.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      if (o.isSkinnedMesh) { o.frustumCulled = false; skinned.push(o); } else plain.push(o);
      // untextured sculpt exports (ZBrush polypaint, grey defaults) get the neutral mannequin finish
      if (isDefault || [].concat(o.material).every(m => m && !m.map)) { o.material = Array.isArray(o.material) ? o.material.map(() => bodyMat) : bodyMat; o.userData.smooth = true; }
      else o.material = Array.isArray(o.material) ? o.material.map(matte) : matte(o.material);
    });
    if (skinned.length) rebindSkinned(skinned);
    root.traverse(o => { if (o.isMesh && o.userData.smooth) smoothNormals(o.geometry); });
    let meshes, skeleton = null;
    if (skinned.length) {
      const cands = skinned.filter(m => !skip.test(m.name));
      const main = (cands.length ? cands : skinned).reduce((a, b) => b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a);
      skeleton = main.skeleton;
      const boneSet = new Set(skeleton.bones);
      meshes = (cands.length ? cands : skinned).filter(m => m.skeleton === skeleton || m.skeleton.bones.every(b => boneSet.has(b)));
    } else {
      meshes = plain.filter(m => !skip.test(m.name)); if (!meshes.length) meshes = plain;
    }
    if (!meshes.length) throw new Error('nomesh');
    if (!isDefault && typeof DB !== 'undefined') DB.putMeta('avatarFile', { name, buf, scaleMode: mode, key: opts.key || null });
    S.avatarKey = isDefault ? 'default' : (opts.key || name);
    S.isMannequin = false; S.isDefault = !!isDefault; S.clips = clips.filter(c => c.duration > 0.05); S.fileName = name;
    setupChar(root, meshes, skeleton, isDefault ? 'Default avatar' : name);
    S.mixer = S.clips.length ? new T.AnimationMixer(root) : null; S.action = null;
    S.pose = 'rest';
    renderPoses();
    frameCamera(S.charH);
    if (typeof loadAvatarState === 'function') await loadAvatarState();
    await refitAll(true);
    const rig = skeleton ? `${skeleton.bones.length} bones` : 'no rig';
    status(`${isDefault ? 'Default avatar' : 'Loaded ' + name} · ${S.B.n.toLocaleString()} verts · ${rig}`);
    return true;
  } catch (err) {
    console.error(err);
    status('Import failed');
    toast(err && err.message === 'nomesh' ? 'That file has no meshes to dress.' : 'Could not read that file. Try a binary .glb or .fbx export.');
    return false;
  } finally { S.busy = false; }
}
const downloadsP = (window.claude && typeof window.claude.use === 'function') ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null);
// Plain browser download: used whenever the Claude downloads capability is not there (shared links, self-hosted copies)
function browserSave(filename, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type: type || 'application/octet-stream' }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.rel = 'noopener'; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
