/* ================= Shipped assets: public/assets/manifest.json =================
   Everything FITT3D ships with (default avatar, its maps, animation clips, demo garments)
   is listed in the manifest, so adding content means dropping files in public/assets
   and adding a line there. No code change needed. */
const ASSET_BASE = 'assets/';
let manifestP = null;
function loadManifest() {
  if (!manifestP) manifestP = fetch(ASSET_BASE + 'manifest.json', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error('manifest ' + r.status); return r.json(); })
    .catch(e => { console.warn('asset manifest unavailable', e); return { avatars: [], animations: [], garments: [] }; });
  return manifestP;
}
const assetURL = p => ASSET_BASE + String(p).replace(/^\/+/, '');
// Hosts that only serve web file types (like the Claude-hosted copy) get binary files as
// "<file>.txt": zlib-compressed base64. Real files are always tried first.
async function fetchAsset(p) {
  try { const r = await fetch(assetURL(p)); if (r.ok) return await r.arrayBuffer(); } catch (e) { /* try the packed copy */ }
  const r = await fetch(assetURL(p) + '.txt'); if (!r.ok) throw new Error(`${p}: ${r.status}`);
  const bin = atob((await r.text()).trim()), z = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) z[i] = bin.charCodeAt(i);
  return fflate.unzlibSync(z).buffer;
}
const extOf = p => (String(p).split('.').pop() || '').toLowerCase();
const imgType = p => ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' })[extOf(p)] || 'image/png';

async function defaultAvatarEntry() {
  const m = await loadManifest();
  return (m.avatars || []).find(a => a.id === m.defaultAvatar) || (m.avatars || [])[0] || null;
}

/* default avatar maps: used when you have not loaded your own textures for it */
async function manifestAvatarMaps() {
  const a = await defaultAvatarEntry(); if (!a || !a.maps) return null;
  const out = {};
  for (const kind of ['albedo', 'normal']) {
    const p = a.maps[kind]; if (!p) continue;
    try { out[kind] = { name: p.split('/').pop(), type: imgType(p), buf: await fetchAsset(p) }; } catch (e) { console.warn(e); }
  }
  if (a.maps.normalScale != null) out.normalScale = a.maps.normalScale;
  return out.albedo || out.normal ? out : null;
}

/* animation clips: added to the Pose menu for any avatar whose bone names match */
async function loadManifestAnimations() {
  const m = await loadManifest(); const list = (m.animations || []).filter(a => !a.slot);
  if (!list.length || !S.skeleton || !S.charRoot) return;
  const names = new Set(S.skeleton.bones.map(b => T.PropertyBinding.sanitizeNodeName(b.name)));
  const root = S.charRoot.children[0];
  let added = 0;
  for (const a of list) {
    try {
      const buf = await fetchAsset(a.file);
      const { clips } = await parseModel({ name: a.file, arrayBuffer: async () => buf });
      for (const c of clips) {
        // rotations only: root translation in another unit system would throw the avatar across the scene
        const tracks = c.tracks.filter(t => t.name.endsWith('.quaternion') && names.has(t.name.slice(0, t.name.lastIndexOf('.'))));
        if (tracks.length < Math.max(4, c.tracks.filter(t => t.name.endsWith('.quaternion')).length * 0.5)) continue;
        const clip = new T.AnimationClip(a.name || c.name || a.file, c.duration, tracks);
        if (S.clips.some(x => x.name === clip.name)) continue;
        S.clips.push(clip); added++;
        if (clips.length > 1 && !a.all) break;
      }
    } catch (e) { console.warn('animation', a.file, e); }
  }
  if (added) { if (!S.mixer) S.mixer = new T.AnimationMixer(root); renderPoses(); }
}

/* demo garments: listed under Demos in the wardrobe; clicking one opens it in Adjust fit like an import */
async function renderDemos() {
  const m = await loadManifest(), list = m.garments || [], box = $('#demoList'); if (!box) return;
  box.hidden = !list.length; if (!list.length) return;
  box.innerHTML = `<div class="demo-head">Demos</div><div class="demo-grid">${list.map((g, i) => `
    <button class="demo-item" type="button" data-demo="${i}" title="Fit ${esc(g.name)}">
      <span class="pic">${g.thumb ? `<img src="${esc(assetURL(g.thumb))}" alt="" draggable="false">` : `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${ICONS.tee}"/></svg>`}</span>
      <span class="nm">${esc(g.name)}</span></button>`).join('')}</div>`;
}
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-demo]'); if (!b) return;
  const m = await loadManifest(), g = (m.garments || [])[+b.dataset.demo]; if (!g) return;
  if (!S.B) { toast('Load an avatar first.'); return; }
  b.disabled = true;
  try {
    const buf = await fetchAsset(g.file), name = (g.name || 'Demo') + '.' + extOf(g.file);
    await importGarment(new File([buf], name));
  } catch (e) { console.error(e); toast(`Could not load ${g.name}.`); }
  finally { b.disabled = false; }
});

/* built-in animation slots (Animation > Idle ...): retargeted clips stored as world-space rotation offsets
   from the default avatar's bind pose, rebuilt as a normal clip for any skeleton with the same joint names */
const SLOT = {};
const slotReady = (async () => {
  const m = await loadManifest();
  for (const a of (m.animations || []).filter(a => a.slot)) {
    try { const r = await fetch(assetURL(a.file)); if (r.ok) SLOT[a.slot] = await r.json(); } catch (e) { console.warn('animation', a.file, e); }
  }
  if (SLOT[S.pose] && S.skeleton && !S.action) setPose(S.pose);
})();
function slotClip(slot) {
  const d = SLOT[slot]; if (!d || !S.skeleton || !S.charRoot) return null;
  if (S._slotFor !== S.skeleton) { S._slotFor = S.skeleton; S._slotClips = {}; }
  if (slot in S._slotClips) return S._slotClips[slot];
  const bones = S.skeleton.bones, byName = new Map(bones.map(b => [b.name, b])), have = d.bones.filter(n => byName.has(n)).length;
  if (have < d.bones.length * 0.7) return (S._slotClips[slot] = null);
  restPose(); S.charRoot.updateMatrixWorld(true);
  const set = new Set(bones), depth = b => { let k = 0, p = b.parent; while (p) { k++; p = p.parent; } return k; };
  const order = bones.slice().sort((a, b) => depth(a) - depth(b));
  const Wr = new Map(bones.map(b => [b, b.getWorldQuaternion(new T.Quaternion())]));
  const Lr = new Map(bones.map(b => [b, b.quaternion.clone()]));
  const Ps = new Map(bones.map(b => [b, b.parent ? b.parent.getWorldQuaternion(new T.Quaternion()) : new T.Quaternion()]));
  const col = new Map(d.bones.map((n, k) => [n, k]));
  // absolute pose of the default avatar: rigs that share its joint frames (itself, or one built by Build rig) follow it whatever their bind pose
  const RQ = d.rest ? d.rest.map(q => new T.Quaternion().fromArray(q)) : [];
  // arms take the absolute pose (so a T-pose rig still drops its arms); everything else moves relative to its own rest
  const ABS = new RegExp(d.absolute || '^$');
  const raw = atob(d.q), u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
  const Q = new Int16Array(u8.buffer), nb = d.bones.length, N = d.frames, times = new Float32Array(N);
  for (let f = 0; f < N; f++) times[f] = f / d.fps;
  const vals = new Map(bones.map(b => [b, new Float32Array(N * 4)]));
  const W = new Map(), dq = new T.Quaternion(), tmp = new T.Quaternion();
  for (let f = 0; f < N; f++) {
    for (const b of order) {
      const pw = set.has(b.parent) ? W.get(b.parent) : Ps.get(b), k = col.get(b.name);
      let w;
      if (k !== undefined && byName.get(b.name) === b) { const o = (f * nb + k) * 4; dq.set(Q[o] / 32767, Q[o+1] / 32767, Q[o+2] / 32767, Q[o+3] / 32767).normalize(); w = dq.clone().multiply((ABS.test(b.name) && RQ[k]) || Wr.get(b)); }
      else w = pw.clone().multiply(Lr.get(b));
      W.set(b, w);
      tmp.copy(pw).invert().multiply(w).normalize();
      const v = vals.get(b); v[f*4] = tmp.x; v[f*4+1] = tmp.y; v[f*4+2] = tmp.z; v[f*4+3] = tmp.w;
    }
  }
  const tracks = bones.map(b => new T.QuaternionKeyframeTrack(b.uuid + '.quaternion', times, vals.get(b)));
  const hip = byName.get(d.hipRef);
  if (hip && d.hip) {
    const P0 = hip.getWorldPosition(new T.Vector3()), hh = Math.max(0.1, P0.y - (S.B ? S.B.minY : 0)), inv = new T.Matrix4().copy(hip.parent.matrixWorld).invert();
    const pv = new Float32Array(N * 3), v = new T.Vector3();
    for (let f = 0; f < N; f++) { v.set(P0.x + d.hip[f*3] * hh, P0.y + d.hip[f*3+1] * hh, P0.z + d.hip[f*3+2] * hh).applyMatrix4(inv); pv[f*3] = v.x; pv[f*3+1] = v.y; pv[f*3+2] = v.z; }
    tracks.push(new T.VectorKeyframeTrack(hip.uuid + '.position', times, pv));
  }
  return (S._slotClips[slot] = new T.AnimationClip(d.name || slot, d.duration, tracks));
}

