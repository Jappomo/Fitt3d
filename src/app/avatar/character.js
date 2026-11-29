/* ---------------- character ---------------- */
function disposeChar() {
  if (!S.charRoot) return;
  if (S.mixer) { S.mixer.stopAllAction(); S.mixer = null; }
  S.charRoot.remove(garmentGroup);
  scene.remove(S.charRoot);
  S.charRoot.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  S.charRoot = null;
}
function setupChar(root, meshes, skeleton, name) {
  disposeChar();
  const cr = new T.Group(); cr.name = 'Character'; cr.add(root); cr.add(garmentGroup);
  scene.add(cr); cr.updateMatrixWorld(true);
  S.charRoot = cr; S.bodyMeshes = meshes; S.skeleton = skeleton;
  // remember every bone's rest transform as loaded (already in the page's normalised scale)
  // every bone in the hierarchy, not only the skin's joints: a mapped joint (an upper arm that only drives twist bones, say) may carry no weights
  const all = new Set(skeleton ? skeleton.bones : []); if (skeleton) root.traverse(o => { if (o.isBone) all.add(o); });
  S.poseBones = [...all];
  S.rest = S.poseBones.map(b => ({ b, p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
  const entries = meshes.map(mesh => {
    const remap = skeleton && mesh.skeleton !== skeleton ? mesh.skeleton.bones.map(b => skeleton.bones.indexOf(b)) : null;
    return { geo: mesh.geometry, matrix: skeleton ? mesh.bindMatrix : mesh.matrixWorld, remap };
  });
  S.B = analyzeBody(entries, skeleton);
  if (UIMEM.get('textures', false)) setTimeout(() => { if (S.B && !avTexOpen) setAvTexOpen(true); }, 0);
  meshes.forEach(m => (m.visible = $('#bodyTog').checked));
  renderCharacterPanel(name);
  if (typeof updateRigBtn === 'function') updateRigBtn();
}
async function buildMannequinChar() {
  const mesh = buildMannequin(S.params, bodyMat);
  mesh.skeleton.__mannequin = true;
  S.isMannequin = true; S.isDefault = false; S.clips = []; S.fileName = null;
  setupChar(mesh, [mesh], mesh.skeleton, 'Mannequin');
}
async function refitAll(reveal = false) {
  if (K) endSculpt();
  const list = [...S.equipped.values()];
  for (const e of list) { await nextFrame(); if (e.def.custom) refitCustom(e); else fitEntry(e, reveal); }
  resolveLayers();
  renderWearList();
}

