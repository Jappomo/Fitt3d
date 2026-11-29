/* ---------------- garments ---------------- */
function fitEntry(entry, reveal = true) {
  const t0 = performance.now();
  const geo = fitGarmentGeometry(entry.def, entry.fit, S.B);
  const ms = Math.round(performance.now() - t0);
  if (entry.mesh) { entry.mesh.removeFromParent(); entry.mesh.geometry.dispose(); entry.mesh = null; }
  if (!geo) { entry.stats = 'Nothing to cover on this body'; status(`${entry.def.name}: no matching body region`); return; }
  if (!entry.material) entry.material = makeMaterial(entry);
  const mesh = S.B.skinned ? new T.SkinnedMesh(geo, entry.material) : new T.Mesh(geo, entry.material);
  if (S.B.skinned) mesh.bind(S.B.skeleton, new T.Matrix4());
  mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.name = entry.def.name;
  mesh.renderOrder = 1;
  garmentGroup.add(mesh); entry.mesh = mesh;
  captureFit(entry);
  const nv = geo.attributes.position.count;
  entry.stats = `${nv.toLocaleString()} verts · ${ms} ms`;
  status(`Fitted ${entry.def.name} · ${nv.toLocaleString()} verts · ${ms} ms`);
  if (reveal && !reduceMotion) startReveal(entry);
}
function startReveal(entry) {
  const top = (S.isMannequin ? S.params.height / 100 : 1.75) * 1.04, bot = -0.05;
  const plane = new T.Plane(new T.Vector3(0, 1, 0), -top);
  entry.material.clippingPlanes = [plane]; entry.material.needsUpdate = true;
  reveals.push({ entry, plane, t0: performance.now(), dur: 650, top, bot });
}
function tickReveals(now) {
  for (let i = reveals.length - 1; i >= 0; i--) {
    const r = reveals[i], k = Math.min(1, (now - r.t0) / r.dur), e = 1 - Math.pow(1 - k, 3);
    r.plane.constant = -(r.top + (r.bot - r.top) * e);
    if (k >= 1) { if (r.entry.material) { r.entry.material.clippingPlanes = null; r.entry.material.needsUpdate = true; } reveals.splice(i, 1); }
  }
}
function equip(id) {
  if (S.busy || !S.B || S.fitting) return;
  if (S.customLib.has(id)) { equipCustom(id); return; }
  const def = BY_ID[id];
  if (S.equipped.has(id)) { unequip(id); return; }
  for (const [oid, e] of S.equipped) if (slotsClash(e.def.slot, def.slot)) unequip(oid, true);
  const entry = { def, fit: def.fit, fabric: def.fabric, color: def.color, mesh: null, material: null };
  S.equipped.set(id, entry);
  status(`Fitting ${def.name}`, true);
  requestAnimationFrame(() => { if (K) endSculpt(); fitEntry(entry, true); resolveLayers(); renderWearList(); renderGrid(); });
}
function unequip(id, silent) {
  const e = S.equipped.get(id); if (!e) return;
  if (e.mesh) { e.mesh.removeFromParent(); if (e.def.custom) disposeGroup(e.mesh); else e.mesh.geometry.dispose(); e.mesh = null; }
  if (e.proxy) { e.proxy.mesh.removeFromParent(); e.proxy.mesh.geometry.dispose(); e.proxy = null; }
  if (e.material) { e.material.dispose(); e.material = null; }
  S.equipped.delete(id); e.hidden = false;
  if (!silent) { if (K && K.e === e) endSculpt(); resolveLayers(); renderWearList(); renderGrid(); status(`Removed ${e.def.name}`); }
}

