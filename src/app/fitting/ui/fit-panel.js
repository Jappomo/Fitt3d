/* ---------- fitting panel UI ---------- */
function sliderHTML(group, [k, label, mn, mx, un, st], val, off) {
  const shown = un === '%' || un === '°' || un === '' ? `${val}${un}` : `${val} ${un}`;
  return `<div class="sl${off ? ' off' : ''}"${off ? ' title="Not used for accessories"' : ''}><label for="f-${group}-${k}"><span class="lbl">${label}${tipIcon(group + '.' + k, label)}</span><output id="fo-${group}-${k}">${shown}</output></label>
    <input type="range" id="f-${group}-${k}" data-g="${group}" data-k="${k}" data-u="${un}" min="${mn}" max="${mx}" step="${st || 1}" value="${val}"${off ? ' disabled' : ''}></div>`;
}
function renderFitPanel() {
  if (!F) return;
  const s = F.src, rig = !!F.bones;
  $('#fitName').textContent = s.name;
  $('#fitMeta').textContent = `${s.verts.toLocaleString()} v · ${s.parts.length} part${s.parts.length > 1 ? 's' : ''}`;
  $('#fitPlace').innerHTML = ''; $('#fitPlace').hidden = true;
  $('#fitSnapBox').innerHTML = F.snap ? fitSnapHTML() : `<button class="btn block" type="button" id="fitSnapBtn"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="5" cy="14" r="2"/><circle cx="15" cy="6" r="2"/><path d="M6.5 12.5 13.5 7.5" stroke-dasharray="2 2"/></svg>Snap two points</button>`;
  $('#fitPose').innerHTML = rig ? POSE_SLIDERS.map(d => sliderHTML('pose', [d[0], d[1], d[2], d[3], d[4], 1], s.pose[d[0]] ?? 0)).join('')
    : '<p class="note">This character has no skeleton, so it cannot be posed. The garment will be fitted as a static mesh.</p>';
  $('#autoPose').hidden = !rig;
  $('#autoPlaceRow').hidden = !SETTINGS.exp.autoPlace || !!F.accessory;
  if (s.fit.proxy === undefined) s.fit.proxy = 3;
  const cs = s.fit.cageSrc === 'avatar' || s.fit.cageSrc === 'custom' ? s.fit.cageSrc : 'garment';
  $('#fitFit').innerHTML = `<div class="row-l cage-src"><span class="lbl">Cage from${tipIcon('fit.cageSrc', 'Cage from')}</span><div class="mb-seg" role="group" aria-label="Cage source"><button type="button" data-csrc="garment" aria-pressed="${cs === 'garment'}">${F.accessory ? 'Object' : 'Garment'}</button><button type="button" data-csrc="avatar" aria-pressed="${cs === 'avatar'}">Avatar</button><button type="button" data-csrc="custom" aria-pressed="${cs === 'custom'}">Custom</button></div></div>` + (cs === 'custom' ? customCageHTML(s) : '') + FIT_SLIDERS.map(d => F.accessory && d[0] === 'proxy' ? ['proxy', d[1], 0.2, 8, 'cm', 0.1] : d).map(d => sliderHTML('fit', d, s.fit[d[0]], F.accessory && (d[0] === 'conform' || d[0] === 'smoothW'))).join('')
    + (cs !== 'garment' ? '' : `<div id="fitParts">${partsHTML()}</div>`);
  $('#fitAccBtn').setAttribute('aria-pressed', String(!!F.accessory)); $('#fitAccTxt').textContent = F.accessory ? 'Accessory · on' : 'Import as accessory';
  $('#seeThrough').checked = F.seeThrough !== false;
  $('#bindBtn').textContent = F.accessory && (!F.editId || !F.wasAcc) ? 'Next: paint mask' : 'Done';
  renderGzBar();
}
$('#fitSec').addEventListener('input', ev => {
  const t = ev.target; if (!F || !t.dataset.g) return;
  const g = t.dataset.g, k = t.dataset.k, v = parseFloat(t.value), un = t.dataset.u;
  F.src[g][k] = v;
  $(`#fo-${g}-${k}`).textContent = un === '%' || un === '°' || un === '' ? `${v}${un}` : `${v} ${un}`;
  if (g === 'place') updateGhost();
  if (g === 'pose') { applyFitPose(F.src.pose); if (SETTINGS.exp.retarget) ghostRetargetSchedule(); }
  if (g === 'fit' && k === 'proxy') scheduleCagePreview();
  else if (cagePrev && g !== 'place') clearCagePreview(); // keep the preview until another setting is touched
});
/* the garment's welded parts in placed (fitting) space */
function placedWelds() {
  if (!F.pw) F.pw = F.src.parts.map(p => weldGeo(p.geo)); // welded once in file space, reused for every preview
  const M = placeMatrix(F.src), v = new T.Vector3();
  return F.pw.map(w => { const pos = new Float32Array(w.pos.length);
    for (let i = 0; i < w.m; i++) { v.fromArray(w.pos, i * 3).applyMatrix4(M); pos[i*3] = v.x; pos[i*3+1] = v.y; pos[i*3+2] = v.z; }
    return { pos, m: w.m, tris: w.tris }; });
}
/* posed avatar for the fitting pose, cached */
function fitBody() {
  if (!S.B) return null; const key = JSON.stringify(F.src.pose);
  if (!F.prevBody || F.prevBody.key !== key) { const pb = posedBody(); F.prevBody = { key, PB: pb.PB, NB: pb.NB, fine: buildHash(pb.PB, S.B.n, 0.025), coarse: buildHash(pb.PB, S.B.n, 0.15) }; }
  return F.prevBody;
}
