/* ================= Map binding: check and correct which bones drive each joint ================= */
const bindRoot = new T.Group(); bindRoot.name = 'BindMarkers'; bindRoot.visible = false; scene.add(bindRoot);
const bindDotMat = new T.MeshBasicMaterial({ color: 0x5cc9d5, depthTest: false, transparent: true, opacity: 0.95 });
const bindHotMat = new T.MeshBasicMaterial({ color: 0xffffff, depthTest: false });
const bindDimMat = new T.MeshBasicMaterial({ color: 0x5cc9d5, depthTest: false, transparent: true, opacity: 0.3 });
const bindLineMat = new T.LineBasicMaterial({ color: 0x8f7cf8, depthTest: false, transparent: true, opacity: 0.85 });
const bindDotGeo = new T.SphereGeometry(0.014, 14, 10);
const bindLines = new T.LineSegments(new T.BufferGeometry(), bindLineMat); bindLines.renderOrder = 45; bindRoot.add(bindLines);
let bindBones = null, bindHot = null, bindOpen = false;
/* debug view: the avatar's own bones as octahedra (Blender style) and labels on the mapped joints */
let bindShowBones = false, bindShowLabels = false;
try { bindShowBones = localStorage.getItem('fitt3d.bindBones') === '1'; bindShowLabels = localStorage.getItem('fitt3d.bindLabels') === '1'; } catch (e) { /* ok */ }
const boneOctMat = new T.LineBasicMaterial({ color: 0xe8edf3, depthTest: false, transparent: true, opacity: 0.9, toneMapped: false });
const boneFillMat = new T.MeshBasicMaterial({ color: 0x8f7cf8, depthTest: false, transparent: true, opacity: 0.28, side: T.DoubleSide, toneMapped: false, depthWrite: false });
const boneOcts = new T.LineSegments(new T.BufferGeometry(), boneOctMat); boneOcts.renderOrder = 44; boneOcts.frustumCulled = false; scene.add(boneOcts); boneOcts.visible = false;
const boneFill = new T.Mesh(new T.BufferGeometry(), boneFillMat); boneFill.renderOrder = 43; boneFill.frustumCulled = false; scene.add(boneFill); boneFill.visible = false;
let boneSegs = null;
function boneSegments() {
  if (boneSegs && boneSegs.sk === S.skeleton) return boneSegs;
  const bones = S.poseBones || S.skeleton.bones, set = new Set(bones), segs = [];
  for (const b of bones) {
    const kids = b.children.filter(c => set.has(c));
    // tail: the child furthest along (spine, limbs); leaves get a short stub along their parent's direction
    segs.push({ b, kids });
  }
  return (boneSegs = { sk: S.skeleton, segs });
}
const _h = new T.Vector3(), _t = new T.Vector3(), _a = new T.Vector3(), _u = new T.Vector3(), _w = new T.Vector3();
function updateBoneOcts() {
  const on = bindOpen && bindShowBones && !!S.skeleton; boneOcts.visible = boneFill.visible = on; if (!on) return;
  const pts = [], tri = [];
  // one octahedron per parent -> child link, like Maya: a joint with several children (pelvis, chest, hands) shows a bone to each
  const oct = (h, t) => {
    const len = h.distanceTo(t); if (len < 1e-4) return;
    _a.copy(t).sub(h).normalize(); const r = Math.min(len * 0.1, 0.02), m = h.clone().addScaledVector(_a, Math.min(len * 0.15, 0.03));
    _u.set(Math.abs(_a.y) < 0.9 ? 0 : 1, Math.abs(_a.y) < 0.9 ? 1 : 0, 0).cross(_a).normalize(); _w.copy(_a).cross(_u).normalize();
    const ring = [0, 1, 2, 3].map(k => m.clone().addScaledVector(_u, r * [1, 0, -1, 0][k]).addScaledVector(_w, r * [0, 1, 0, -1][k]));
    for (let k = 0; k < 4; k++) { const p = ring[k], q = ring[(k + 1) % 4]; pts.push(p.x, p.y, p.z, q.x, q.y, q.z, h.x, h.y, h.z, p.x, p.y, p.z, p.x, p.y, p.z, t.x, t.y, t.z);
      tri.push(h.x, h.y, h.z, p.x, p.y, p.z, q.x, q.y, q.z, t.x, t.y, t.z, q.x, q.y, q.z, p.x, p.y, p.z); }
  };
  const h = new T.Vector3(), t = new T.Vector3();
  for (const { b, kids } of boneSegments().segs) {
    b.getWorldPosition(h);
    if (kids.length) { for (const k of kids) oct(h, k.getWorldPosition(t)); continue; }
    if (!b.parent || !b.parent.isBone) continue;   // leaf: a short stub along the parent's direction
    b.parent.getWorldPosition(_t); t.copy(h).sub(_t).multiplyScalar(0.5).add(h); oct(h, t);
  }
  boneOcts.geometry.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); boneOcts.geometry.computeBoundingSphere();
  boneFill.geometry.setAttribute('position', new T.Float32BufferAttribute(tri, 3));
}
function updateBindLabels() {
  let box = $('#bindLabels');
  const on = bindOpen && !!bindBones && (bindShowLabels || !!bindPrevBone || !!bindHot);
  if (!on) { if (box) box.hidden = true; return; }
  if (!box) { box = document.createElement('div'); box.id = 'bindLabels'; box.className = 'bind-labels'; $('#stage').appendChild(box); }
  box.hidden = false;
  const r = canvas.getBoundingClientRect(), sr = $('#stage').getBoundingClientRect(), html = [];
  for (const [slot, label, paired] of BIND_SLOTS) for (const sd of paired ? [1, -1] : [0]) {
    const b = slotBone(sd ? slot + sd : slot); if (!b) continue;
    b.getWorldPosition(_h).project(camera); if (_h.z > 1) continue;
    const x = (_h.x + 1) / 2 * r.width + r.left - sr.left, y = (1 - _h.y) / 2 * r.height + r.top - sr.top;
    const key = sd ? slot + sd : slot; if (!bindShowLabels && !(bindHot && bindHot.includes(key))) continue;
    const cls = bindPrevBone ? ' class="dim"' : bindHot ? (bindHot.includes(key) ? ' class="hot"' : ' class="dim"') : '';
    html.push(`<span${cls} style="transform:translate(${Math.round(x + 10)}px,${Math.round(y - 9)}px)">${label}${sd ? (sd > 0 ? ' L' : ' R') : ''}<small>${esc(shortName(b.name))}</small></span>`);
  }
  if (bindPrevBone) { bindPrevBone.getWorldPosition(_h).project(camera);
    if (_h.z <= 1) { const x = (_h.x + 1) / 2 * r.width + r.left - sr.left, y = (1 - _h.y) / 2 * r.height + r.top - sr.top;
      html.push(`<span class="prev" style="transform:translate(${Math.round(x)}px,${Math.round(y - 16)}px) translate(-50%,-100%)"><small>${esc(shortName(bindPrevBone.name))}</small></span>`); } }
  box.innerHTML = html.join('');
}
const BIND_CHAINS = [['pelvis', 'chest', 'neck', 'head'], ['chest', 'arm1', 'fore1', 'hand1'], ['chest', 'arm-1', 'fore-1', 'hand-1'], ['pelvis', 'thigh1', 'shin1', 'foot1'], ['pelvis', 'thigh-1', 'shin-1', 'foot-1']];
const slotBone = key => { if (!bindBones) return null; const m = key.match(/^([a-z]+)(-?1)?$/); return m[2] ? bindBones[m[1]][+m[2]] : bindBones[m[1]]; };
function refreshBindBones() { bindBones = findPoseBones(true); S._pr = null; if (F) F.bones = findPoseBones(true); }
function buildBindDots() {
  for (const c of [...bindRoot.children]) if (c !== bindLines) bindRoot.remove(c);
  if (!bindBones) return;
  for (const [slot, , paired] of BIND_SLOTS) for (const key of paired ? [slot + '1', slot + '-1'] : [slot]) {
    if (!slotBone(key)) continue;
    const hot = bindHot && bindHot.includes(key);
    const d = new T.Mesh(bindDotGeo, hot ? bindHotMat : bindHot ? bindDimMat : bindDotMat); d.renderOrder = 46; d.userData.key = key;
    if (hot) d.scale.setScalar(1.25);
    bindRoot.add(d);
  }
}
const _bp = new T.Vector3();
/* hover feedback: a thin screen-sized ring around the joint (cyan for the mapped joint, violet for a bone you are about to pick) */
const mkHalo = c => { const m = new T.Mesh(new T.RingGeometry(0.82, 1, 48), new T.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.95, side: T.DoubleSide, toneMapped: false }));
  m.renderOrder = 48; m.visible = false; m.frustumCulled = false; scene.add(m); return m; };
const hotHalo = mkHalo(0x5cc9d5), prevHalo = mkHalo(0xa596ff);
function placeHalo(m, b, px) {
  m.visible = !!b; if (!b) return;
  b.getWorldPosition(m.position); m.quaternion.copy(camera.quaternion);
  const d = camera.position.distanceTo(m.position), h = 2 * d * Math.tan(T.MathUtils.degToRad(camera.fov) / 2);
  m.scale.setScalar(px * h / (canvas.clientHeight || 1));
}
function updateBindMarkers() {
  updateBoneOcts(); updateBindLabels();
  const live = bindOpen && !!bindBones;
  placeHalo(hotHalo, live && bindHot ? slotBone(bindHot[0]) : null, 13);
  placeHalo(prevHalo, live ? bindPrevBone : null, 15);
  bindLineMat.opacity = bindHot ? 0.35 : 0.85;
  if (!live) return;
  if (bindPrevBone) bindPrev.position.copy(bindPrevBone.getWorldPosition(_bp));
  for (const d of bindRoot.children) { if (!d.userData.key) continue; const b = slotBone(d.userData.key); if (b) d.position.copy(b.getWorldPosition(_bp)); }
  const pts = [];
  for (const ch of BIND_CHAINS) for (let i = 0; i < ch.length - 1; i++) {
    const a = slotBone(ch[i]), b = slotBone(ch[i + 1]); if (!a || !b) continue;
    a.getWorldPosition(_bp); pts.push(_bp.x, _bp.y, _bp.z); b.getWorldPosition(_bp); pts.push(_bp.x, _bp.y, _bp.z);
  }
  bindLines.geometry.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); bindLines.geometry.computeBoundingSphere();
}
const shortName = n => n.replace(/^.*[:|]/, '');
function renderBinding() {
  const box = $('#bindPanel'); if (!box) return;
  if (!S.skeleton) { box.innerHTML = '<p class="note">This avatar has no skeleton, so there are no joints to map.</p>'; return; }
  const sel = (slot, sd, label) => {
    const key = sd ? slot + sd : slot, cur = sd ? (S.boneMap[slot] || {})[sd] : S.boneMap[slot], auto = bindBones.auto[key], ok = !!slotBone(key);
    const shown = cur ? shortName(cur) : auto ? shortName(auto.name) : 'Not found';
    return `<button type="button" class="bind-sel${ok ? '' : ' miss'}${cur ? ' set' : ''}" data-hot="${key}" data-slot="${slot}" data-sd="${sd || ''}"
      aria-haspopup="listbox" aria-label="${label}: ${esc(shown)}" title="${cur ? 'Set by you' : 'Auto'}: ${esc(shown)}"><i aria-hidden="true"></i><span>${esc(shown)}</span>
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  };
  const missing = BIND_SLOTS.reduce((n, [slot, , p]) => n + (p ? [1, -1].filter(sd => !slotBone(slot + sd)).length : (slotBone(slot) ? 0 : 1)), 0);
  const total = BIND_SLOTS.reduce((n, [, , p]) => n + (p ? 2 : 1), 0);
  const help = 'Each joint below drives poses, animations and the fit poser. Hover a row to find it on the avatar, and pick another bone where a marker sits in the wrong place. Debug lets you test a pose and show the original bones and names.';
  box.innerHTML = `<div class="bind-status${missing ? ' miss' : ''}"><i aria-hidden="true"></i><span>${missing ? `${missing} of ${total} joints not found` : `All ${total} joints found`}</span><span class="tip" tabindex="0" role="button" data-tip="${help}" aria-label="About Map binding: ${help}">?</span></div>
    <div class="bind-debug"><span class="fly-label">Debug</span>
      <select class="clip-sel" id="bindPose" aria-label="Debug pose">${[['rest', 'Bind'], ['apose', 'A pose'], ['tpose', 'T pose'], ['walk', 'Walk'], ['idle', 'Idle']].map(([k, l]) => `<option value="${k}"${S.pose === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <button type="button" class="icon-tog" id="bindBonesTog" aria-pressed="${bindShowBones}" title="Show the avatar's original bones" aria-label="Show bones"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M10 2.5 13 6 10 17.5 7 6z"/><path d="M7 6h6"/></svg></button>
      <button type="button" class="icon-tog" id="bindLabelTog" aria-pressed="${bindShowLabels}" title="Show the mapped joint names" aria-label="Show joint labels"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 4.5h8l5 5.5-5 5.5h-8z"/><circle cx="7" cy="10" r="1"/></svg></button></div>
    <div class="bind-grid"><span></span><span class="bh">Left</span><span class="bh">Right</span>
    ${BIND_SLOTS.map(([slot, label, paired]) => paired
      ? `<span class="bl">${label}</span>${sel(slot, 1, label + ' left')}${sel(slot, -1, label + ' right')}`
      : `<span class="bl">${label}</span><div class="bind-span">${sel(slot, 0, label)}</div>`).join('')}</div>
    <button class="link-btn" type="button" id="bindReset"${Object.keys(S.boneMap).length ? '' : ' hidden'}>Reset all to auto</button>`;
}
function setBindOpen(on) {
  if (!on) closeBindPick();
  bindOpen = on; $('#bindToggle').setAttribute('aria-expanded', String(on)); $('#bindPanel').hidden = !on;
  bindRoot.visible = on;
  if (on) { refreshBindBones(); setPose(S.pose); buildBindDots(); renderBinding(); updateBindMarkers(); }
}
$('#bindToggle').addEventListener('click', () => { if (!S.B) return; setBindOpen(!bindOpen); });
function applyBind(slot, sd, v) {
  if (sd) { S.boneMap[slot] = S.boneMap[slot] || {}; if (v) S.boneMap[slot][sd] = v; else delete S.boneMap[slot][sd]; if (!Object.keys(S.boneMap[slot]).length) delete S.boneMap[slot]; }
  else { if (v) S.boneMap[slot] = v; else delete S.boneMap[slot]; }
  saveBoneMap(); refreshBindBones(); setPose(S.pose); buildBindDots(); renderBinding(); updateBindMarkers();
}
