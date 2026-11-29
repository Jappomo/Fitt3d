/* ---------- core fit + bind ---------- */
function weldGeo(geo) {
  const a = geo.attributes.position, n = a.count, map = new Int32Array(n), key = new Map(), pos = [];
  for (let i = 0; i < n; i++) {
    const k = Math.round(a.getX(i) * 1e5) + ',' + Math.round(a.getY(i) * 1e5) + ',' + Math.round(a.getZ(i) * 1e5);
    let id = key.get(k); if (id === undefined) { id = pos.length / 3; key.set(k, id); pos.push(a.getX(i), a.getY(i), a.getZ(i)); } map[i] = id;
  }
  const m = pos.length / 3, tris = [];
  const ix = geo.index; const tc = ix ? ix.count : n;
  for (let t = 0; t < tc; t += 3) { const A = map[ix ? ix.getX(t) : t], B2 = map[ix ? ix.getX(t+1) : t+1], C = map[ix ? ix.getX(t+2) : t+2]; if (A !== B2 && B2 !== C && A !== C) tris.push(A, B2, C); }
  const sets = Array.from({ length: m }, () => new Set());
  for (let t = 0; t < tris.length; t += 3) for (let e = 0; e < 3; e++) { const p = tris[t+e], q = tris[t+(e+1)%3]; sets[p].add(q); sets[q].add(p); }
  const start = new Int32Array(m + 1); for (let i = 0; i < m; i++) start[i+1] = start[i] + sets[i].size;
  const nbr = new Int32Array(start[m]); for (let i = 0; i < m; i++) { let o = start[i]; for (const j of sets[i]) nbr[o++] = j; }
  return { map, pos: new Float32Array(pos), m, start, nbr, tris: new Uint32Array(tris) };
}
function smoothField(F32, dim, W, iters) {
  const tmp = new Float32Array(F32.length);
  for (let it = 0; it < iters; it++) {
    tmp.set(F32);
    for (let i = 0; i < W.m; i++) { const s0 = W.start[i], s1 = W.start[i+1]; if (s1 === s0) continue;
      for (let d = 0; d < dim; d++) { let acc = 0; for (let q = s0; q < s1; q++) acc += tmp[W.nbr[q]*dim+d]; F32[i*dim+d] = tmp[i*dim+d] * 0.5 + acc / (s1 - s0) * 0.5; } }
  }
}
function posedBody() {
  const B = S.B, n = B.n, PB = new Float32Array(n * 3), NB = new Float32Array(n * 3);
  if (!B.skinned) { PB.set(B.pos); NB.set(B.nrm); return { PB, NB, mats: null }; }
  S.charRoot.updateMatrixWorld(true);
  const sk = B.skeleton, mats = sk.bones.map((bo, i) => new T.Matrix4().multiplyMatrices(bo.matrixWorld, sk.boneInverses[i]).elements);
  for (let v = 0; v < n; v++) {
    const x = B.pos[v*3], y = B.pos[v*3+1], z = B.pos[v*3+2], nx = B.nrm[v*3], ny = B.nrm[v*3+1], nz = B.nrm[v*3+2];
    let px = 0, py = 0, pz = 0, qx = 0, qy = 0, qz = 0;
    for (let k = 0; k < 4; k++) { const w = B.skinW[v*4+k]; if (!w) continue; const e = mats[B.skinIdx[v*4+k]];
      px += w * (e[0]*x + e[4]*y + e[8]*z + e[12]); py += w * (e[1]*x + e[5]*y + e[9]*z + e[13]); pz += w * (e[2]*x + e[6]*y + e[10]*z + e[14]);
      qx += w * (e[0]*nx + e[4]*ny + e[8]*nz); qy += w * (e[1]*nx + e[5]*ny + e[9]*nz); qz += w * (e[2]*nx + e[6]*ny + e[10]*nz); }
    const l = Math.hypot(qx, qy, qz) || 1;
    PB[v*3] = px; PB[v*3+1] = py; PB[v*3+2] = pz; NB[v*3] = qx / l; NB[v*3+1] = qy / l; NB[v*3+2] = qz / l;
  }
  return { PB, NB, mats };
}
function disposeGroup(g) { g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); } }); }
function bindCustomEntry(entry) {
  if (entry.kind === 'accessory') { const r = bindAccessory(entry); installAccessory(entry, r); return r; }
  const src = entry.custom;
  const hadF = !!F;
  if (!hadF) { F = { src, bones: findPoseBones() }; }
  applyFitPose(src.pose);
  src.glatt = entry.glatt || null;
  const r = fitAndBind(src);
  if (!hadF) { F = null; restPose(); }
  if (entry.mesh) { entry.mesh.removeFromParent(); disposeGroup(entry.mesh); }
  if (entry.proxy) { entry.proxy.mesh.removeFromParent(); entry.proxy.mesh.geometry.dispose(); }
  garmentGroup.add(r.group); entry.mesh = r.group;
  proxyGroup.add(r.proxy.mesh); entry.proxy = r.proxy;
  captureFit(entry);
  entry.stats = `${r.verts.toLocaleString()} verts · cage ${r.proxy.topo.m.toLocaleString()} · ${r.ms} ms · ${S.B.skinned ? 'bound to ' + S.B.skeleton.bones.length + ' bones' : 'static'}${r.retargeted ? ' · retargeted' : ''}`;
  if (src.marksNew) { src.marksNew = false; if (S.customLib.has(entry.def.id)) saveItem(entry); }
  return r;
}
async function commitFitting() {
  if (!F || S.busy) return;
  S.busy = true; status('Fitting and binding', true); await nextFrame();
  try {
    let id = F.editId, entry;
    let isNew = false;
    if (!id) {
      id = newId(); isNew = true;
      const def = { id, name: F.src.name, cat: 'Custom', slot: id, custom: true, tag: 'unsorted', order: 0 };
      entry = { def, custom: F.src, mesh: null, fileBuf: F.src.fileBuf, fileName: F.src.fileName };
      if (F.accessory) { entry.kind = 'accessory'; entry.acc = ACC_DEFAULT(); if (S.sections.some(s => s.id === 'acc')) def.tag = 'acc'; }
      S.customLib.set(id, entry);
    } else entry = S.customLib.get(id);
    const wantMask = !!F.accessory && (isNew || !F.wasAcc);
    if (!isNew && F.accessory !== F.wasAcc) { entry.kind = F.accessory ? 'accessory' : undefined; entry.acc = F.accessory ? (entry.acc || ACC_DEFAULT()) : null; if (F.accessory) { entry.sculptDelta = null; entry.liq = null; entry.cloth = null; entry.detail = null; entry.pinW = null; entry.sculptAmt = 100; } }
    const r = bindCustomEntry(entry);
    if (isNew) { const tag = entry.def.tag; libraryAdd(entry); if (wantMask && tag === 'acc') { entry.def.tag = 'acc'; saveItem(entry); renderLibrary(); } } else saveItem(entry);
    S.equipped.set(id, entry); S.selected = id;
    closeFitting();
    resolveLayers();
    renderGrid(); renderWearList();
    if (wantMask) { S.busy = false; startMaskPaint(entry, true); }
    status(`Bound ${entry.def.name} · ${r.verts.toLocaleString()} verts · ${r.ms} ms. Try Walk or Wave.`);
  } catch (err) { console.error(err); status('Fitting failed'); toast('Could not fit that garment. Check its placement and try again.'); }
  finally { S.busy = false; }
}
function refitCustom(entry) {
  try { bindCustomEntry(entry); setPose(S.pose); } catch (e) { console.error(e); entry.stats = 'Refit failed'; }
}
async function importGarment(file) {
  if (S.busy || !S.B) return;
  S.busy = true; status(`Loading ${file.name}`, true);
  try {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!['glb', 'gltf', 'fbx', 'obj'].includes(ext)) throw new Error('ext');
    const buf = await file.arrayBuffer();
    const { root } = await parseBuffer(file.name, buf.slice(0));
    const src = makeCustomSource(root, file.name.replace(/\.[^.]+$/, ''));
    if (!src) throw new Error('nomesh');
    src.fileBuf = buf; src.fileName = file.name;
    S.busy = false;
    openFitting(src, null);
    if (SETTINGS.exp.autoPlace) autoPlace(true);
    if (src.verts > 250000) toast(`${src.verts.toLocaleString()} vertices. Fitting may take a few seconds.`);
  } catch (err) {
    console.error(err); S.busy = false; status('Garment import failed');
    toast(err.message === 'ext' ? 'Use a .glb, .gltf, .fbx or .obj garment file.' : err.message === 'nomesh' ? 'That file has no meshes.' : 'Could not read that garment file.');
  }
}

