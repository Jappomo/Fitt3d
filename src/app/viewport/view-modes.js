/* ---------- view modes ---------- */
const overrideCache = new Map();
function idColor(id) { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return new T.Color().setHSL((h % 360) / 360, 0.6, 0.62).convertSRGBToLinear(); }
function baseFlags(m) { if (!m.userData.base) m.userData.base = { wireframe: m.wireframe, transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite }; return m.userData.base; }
function renderables() {
  const out = [];
  (S.bodyMeshes || []).forEach(m => out.push({ m, kind: 'avatar', id: 'avatar' }));
  for (const [id, e] of S.equipped) targetsOf(e).forEach(m => out.push({ m, kind: 'garment', id }));
  return out;
}
const wireOverlays = [];
const wireMat = new T.MeshBasicMaterial({ color: lin('#404040'), wireframe: true, transparent: true, opacity: 0.6, depthWrite: false });
function clearWireOverlays() { for (const o of wireOverlays) { if (o.parent) o.parent.remove(o); } wireOverlays.length = 0; }
function addWireOverlay(m) {
  const o = m.isSkinnedMesh ? new T.SkinnedMesh(m.geometry, wireMat) : new T.Mesh(m.geometry, wireMat);
  if (m.isSkinnedMesh) o.bind(m.skeleton, m.bindMatrix);
  o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale);
  o.frustumCulled = false; o.renderOrder = 3; o.userData.overlay = true;
  m.parent.add(o); wireOverlays.push(o);
}
function noTexMat(orig) {
  // same material without its image maps, cached per material
  if (!orig.userData.noTex) { const c = orig.clone(); c.map = null; if ('normalMap' in c) c.normalMap = null; c.userData = {}; orig.userData.noTex = c; }
  return orig.userData.noTex;
}
function hasTex(kind) {
  const list = kind === 'avatar' ? (S.bodyMeshes || []) : [...S.equipped.values()].flatMap(e => targetsOf(e));
  return list.some(m => [].concat(m.userData.orig || m.material).some(mt => mt && (mt.map || mt.normalMap)));
}
function applyView() {
  clearWireOverlays();
  wireMat.color.copy(lin(VIEW.wireShadedColor || '#404040'));
  const bodyOn = VIEW.avatar || S.sculpting || S.fitting || S.measuring;
  for (const { m, kind, id } of renderables()) {
    if (!m.userData.orig) m.userData.orig = m.material;
    const g = kind === 'garment';
    const o = g ? { show: VIEW.gShow && !(S.equipped.get(id) || {}).hidden, xr: VIEW.xray, wire: VIEW.gWire, ws: VIEW.gWireShaded, tex: VIEW.gTex, ids: VIEW.ids }
                : { show: bodyOn, xr: VIEW.avatarXray, wire: VIEW.aWire, ws: VIEW.aWireShaded, tex: VIEW.aTex, ids: false };
    const mode = g || VIEW.avatarShade ? VIEW.mode : 'lit';
    const off = o.ws && !o.wire;
    const orig = m.userData.orig, many = Array.isArray(orig);
    if (o.wire) {
      const key = 'wire|' + (o.ids ? id : kind) + '|' + o.xr + '|' + VIEW.wireColor;
      let mat = overrideCache.get(key);
      if (!mat) { mat = new T.MeshBasicMaterial({ color: o.ids ? idColor(id) : lin(VIEW.wireColor || '#404040'), wireframe: true, transparent: o.xr, opacity: o.xr ? 0.35 : 1, depthWrite: !o.xr }); overrideCache.set(key, mat); }
      m.material = many ? orig.map(() => mat) : mat;
    } else if (o.ids || mode !== 'lit') {
      const key = (o.ids ? 'id:' + id : kind) + '|' + mode + '|' + o.xr + '|' + off;
      let mat = overrideCache.get(key);
      if (!mat) {
        mat = new T.MeshStandardMaterial({ color: o.ids ? idColor(id) : lin(g ? '#9aa0ab' : '#b9bcc4'), roughness: 0.62, metalness: 0,
          flatShading: mode === 'hard', side: g ? T.DoubleSide : T.FrontSide, transparent: o.xr, opacity: o.xr ? 0.32 : 1, depthWrite: !o.xr, envMapIntensity: 0.35,
          polygonOffset: off, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
        overrideCache.set(key, mat);
      }
      m.material = many ? orig.map(() => mat) : mat;
    } else {
      const pick = mt => (o.tex ? mt : noTexMat(mt));
      m.material = many ? orig.map(pick) : pick(orig);
      [].concat(m.material).forEach(mt => { const b = baseFlags(mt);
        mt.wireframe = b.wireframe;
        mt.transparent = o.xr ? true : b.transparent; mt.opacity = o.xr ? 0.32 : b.opacity; mt.depthWrite = o.xr ? false : b.depthWrite;
        mt.polygonOffset = off; mt.polygonOffsetFactor = 1; mt.polygonOffsetUnits = 1; mt.needsUpdate = true; });
    }
    m.visible = o.show;
    if (off && o.show && m.parent) addWireOverlay(m);
  }
  $('#bodyTog').checked = VIEW.avatar;
  renderVTools();
}
function renderVTools() {
  document.querySelectorAll('[data-shade]').forEach(b => b.setAttribute('aria-pressed', String(VIEW.mode === b.dataset.shade)));
  document.querySelectorAll('[data-vis]').forEach(b => b.setAttribute('aria-pressed', String(!!VIEW[b.dataset.vis])));
  document.querySelectorAll('[data-texkind]').forEach(b => { const ok = hasTex(b.dataset.texkind); b.setAttribute('aria-disabled', String(!ok)); if (!ok) b.setAttribute('aria-pressed', 'false'); b.title = ok ? 'Show image maps' : 'No textures loaded'; });
  document.querySelector('#vtShade .vt-btn').classList.toggle('on', VIEW.mode !== 'lit');
  document.querySelector('#vtGarment .vt-btn').classList.toggle('on', !VIEW.gShow || VIEW.xray || VIEW.gWire || VIEW.gWireShaded || !VIEW.gTex || VIEW.ids);
  document.querySelector('#vtAvatar .vt-btn').classList.toggle('on', !VIEW.avatar || VIEW.avatarXray || VIEW.aWire || VIEW.aWireShaded || !VIEW.aTex);
}
$('#vtools').addEventListener('click', ev => {
  const fcb = ev.target.closest('[data-fcmode]'); if (fcb) { setFitCheck(fcb.dataset.fcmode); return; }
  if (ev.target.closest('#vtFit > .vt-btn')) { setFitCheck(FC.mode === 'off' ? 'clip' : FC.mode); return; }
  const sh = ev.target.closest('[data-shade]'); if (sh) { VIEW.mode = sh.dataset.shade; applyView(); scheduleSave(); return; }
  const vs = ev.target.closest('[data-vis]');
  if (vs) { if (vs.getAttribute('aria-disabled') === 'true') { toast(vs.dataset.texkind === 'avatar' ? 'This avatar has no textures. Add them with Load textures in the Avatar panel.' : 'No worn garment has textures. Add maps from a garment\'s info window.'); return; }
    const k = vs.dataset.vis; VIEW[k] = !VIEW[k];
    const pair = { gWire: 'gWireShaded', gWireShaded: 'gWire', aWire: 'aWireShaded', aWireShaded: 'aWire' };
    if (pair[k] && VIEW[k]) VIEW[pair[k]] = false;
    applyView(); if (k === 'cage') cageSync(); scheduleSave(); return; }
  const vb = ev.target.closest('.vt-btn');
  if (vb) { const vt = vb.parentElement; if (vt.querySelector('.vt-fly')) { if (vtOpen === vt && ev.pointerType !== 'mouse') closeVt(); else openVt(vt); } }
});
/* toolbar flyouts: open on hover, close on leaving, on another icon, or on a viewport click */
let vtOpen = null, vtTimer = 0;
function openVt(vt) {
  clearTimeout(vtTimer);
  if (vtOpen && vtOpen !== vt) vtOpen.classList.remove('open');
  vtOpen = vt.querySelector('.vt-fly') ? vt : null;
  if (vtOpen) vtOpen.classList.add('open');
}
function closeVt() { clearTimeout(vtTimer); if (vtOpen) vtOpen.classList.remove('open'); vtOpen = null; }
document.querySelectorAll('#vtools .vt').forEach(vt => {
  vt.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse') openVt(vt); else if (vtOpen && vtOpen !== vt) closeVt(); });
  vt.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse' && vtOpen === vt) { clearTimeout(vtTimer); vtTimer = setTimeout(closeVt, 450); } });
  vt.addEventListener('focusin', () => { if (vt.querySelector(':focus-visible')) openVt(vt); });
  vt.addEventListener('focusout', ev => { if (!vt.contains(ev.relatedTarget) && vtOpen === vt) closeVt(); });
  vt.addEventListener('keydown', ev => { if (ev.key === 'Escape' && vtOpen === vt) { closeVt(); vt.querySelector('.vt-btn').focus(); } });
});
document.addEventListener('pointermove', ev => {
  if (!vtOpen || ev.pointerType !== 'mouse') return;
  const r1 = vtOpen.querySelector('.vt-btn').getBoundingClientRect(), r2 = vtOpen.querySelector('.vt-fly').getBoundingClientRect();
  const l = Math.min(r1.left, r2.left), t = Math.min(r1.top, r2.top), rr = Math.max(r1.right, r2.right), b = Math.max(r1.bottom, r2.bottom);
  const dx = Math.max(l - ev.clientX, 0, ev.clientX - rr), dy = Math.max(t - ev.clientY, 0, ev.clientY - b);
  if (Math.hypot(dx, dy) > 60) closeVt();
});
document.addEventListener('pointerdown', ev => { if (vtOpen && !ev.target.closest('#vtools')) closeVt(); }, true);
$('#bodyTog').addEventListener('change', ev => { VIEW.avatar = ev.target.checked; applyView(); });

