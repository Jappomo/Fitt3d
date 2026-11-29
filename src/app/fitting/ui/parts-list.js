/* ---------- parts list: what the cage is built from ---------- */
let partsOpen = UIMEM.get('parts', false);
const partsHiMat = new T.PointsMaterial({ color: 0xa193ff, size: 4, sizeAttenuation: false, depthTest: false, transparent: true, opacity: 0.95 });
let partsHi = null;
function fitParts() {
  const key = JSON.stringify([F.src.place, F.src.fit.proxy, F.src.fit.roles || {}]);
  if (!F.parts || F.partsKey !== key) { try { F.parts = cageParts(placedWelds(), (F.src.fit.proxy || 3) / 100, F.src.fit.roles, fitBody()); } catch (e) { console.error(e); F.parts = []; } F.partsKey = key; }
  return F.parts;
}
function partsHTML() {
  const list = fitParts(), cnt = { shell: 0, overlay: 0, rigid: 0 }; list.forEach(p => cnt[p.role]++);
  const sum = Object.entries(cnt).filter(([, n]) => n).map(([r, n]) => `${n} ${ROLE_LABEL[r].toLowerCase()}`).join(' · ');
  const head = `<button class="btn block lf-toggle" type="button" id="partsToggle" aria-expanded="${partsOpen}"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="9" height="9" rx="1.5"/><circle cx="14.5" cy="14.5" r="2.5"/><path d="M12 7.5h3.5V11"/></svg>Parts${tipIcon('fit.parts', 'Parts')}<span class="tg-val">${sum || 'none'}</span><svg class="chev" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 8 4 4 4-4"/></svg></button>`;
  if (!partsOpen) return head;
  const roles = F.src.fit.roles || {};
  return head + `<div class="lf-panel parts-list">${list.map((p, i) => `<div class="part-row" data-pi="${i}"><span class="pr-n">Part ${i + 1}<small>${p.verts.toLocaleString()} v</small>${p.walls || p.wallsOff ? `<label class="pr-walls" title="This part has an inner wall. On: only the outside builds the cage. Off: both walls do."><input type="checkbox" data-pwalls="${esc(p.key)}"${p.walls ? ' checked' : ''}> Outer side only</label>` : ''}</span>
    <select data-prole="${esc(p.key)}" aria-label="Role of part ${i + 1}"><option value=""${roles[p.key] ? '' : ' selected'}>Auto · ${ROLE_LABEL[p.auto]}</option>${['shell', 'overlay', 'rigid'].map(r => `<option value="${r}"${roles[p.key] === r ? ' selected' : ''}${i === 0 && r !== 'shell' ? ' disabled' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select></div>`).join('')}
    <p class="note">Hover a part to see it. The largest part is always a shell.</p></div>`;
}
function highlightPart(i) {
  if (partsHi) { scene.remove(partsHi); partsHi.geometry.dispose(); partsHi = null; }
  const p = i >= 0 && F && F.parts && F.parts[i]; if (!p) return;
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p.pts, 3));
  partsHi = new T.Points(g, partsHiMat); partsHi.renderOrder = 80; scene.add(partsHi);
}
/* live cage preview while the Cage size slider moves */
const cagePrevMat = new T.MeshBasicMaterial({ color: 0x5cc9d5, wireframe: true, transparent: true, opacity: 0.75, depthTest: false });
let cagePrev = null, cagePrevRaf = 0, cagePrevHide = 0;
function clearCagePreview() { if (cagePrev) { scene.remove(cagePrev); cagePrev.geometry.dispose(); cagePrev = null; } }
function scheduleCagePreview() {
  cancelAnimationFrame(cagePrevRaf); clearTimeout(cagePrevHide);
  cagePrevRaf = requestAnimationFrame(() => {
    if (!F) return;
    try {
      const welds = placedWelds();
      const none = { nearest: () => -1 }, fromAv = F.src.fit.cageSrc === 'avatar';
      let body = { fine: none, coarse: none };
      if (S.B) { const key = JSON.stringify(F.src.pose); if (!F.prevBody || F.prevBody.key !== key) { const pb = posedBody(); F.prevBody = { key, PB: pb.PB, NB: pb.NB, fine: buildHash(pb.PB, S.B.n, 0.025), coarse: buildHash(pb.PB, S.B.n, 0.15) }; } body = F.prevBody; }
      const px = makeCage(welds, (F.src.fit.proxy || 3) / 100, body, fromAv, F.src.fit.roles, F.src);
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(px.P, 3)); geo.setIndex(new T.BufferAttribute(px.topo.tris, 1));
      clearCagePreview(); cagePrev = new T.Mesh(geo, cagePrevMat); cagePrev.renderOrder = 7; scene.add(cagePrev);
      const out = $('#fo-fit-proxy'); if (out) out.textContent = `${F.src.fit.proxy} cm · ${px.topo.m.toLocaleString()} pts`;
      const cv = $('#cageCover'); if (cv && px.custom) cv.textContent = cageCoverText(px.cover);
    } catch (e) { clearCagePreview(); }
  });
}
$('#seeThrough').addEventListener('change', ev => F && setSeeThrough(ev.target.checked));
$('#fitSec').addEventListener('click', ev => { if (!F || !ev.target.closest('#partsToggle') || ev.target.closest('.tip')) return; partsOpen = !partsOpen; UIMEM.set('parts', partsOpen); $('#fitParts').innerHTML = partsHTML(); });
$('#fitSec').addEventListener('change', ev => { const s = ev.target.closest('[data-prole]'); if (!s || !F) return;
  const r = F.src.fit.roles = { ...(F.src.fit.roles || {}) }; if (s.value) r[s.dataset.prole] = s.value; else delete r[s.dataset.prole];
  highlightPart(-1); $('#fitParts').innerHTML = partsHTML(); scheduleCagePreview(); });
$('#fitSec').addEventListener('change', ev => { const c = ev.target.closest('[data-pwalls]'); if (!c || !F) return;
  const r = F.src.fit.roles = { ...(F.src.fit.roles || {}) }, w = r.__walls = { ...(r.__walls || {}) };
  if (c.checked) delete w[c.dataset.pwalls]; else w[c.dataset.pwalls] = 'off';
  $('#fitParts').innerHTML = partsHTML(); scheduleCagePreview(); });
$('#fitSec').addEventListener('pointerover', ev => { const r = ev.target.closest('.part-row'); if (r && F) highlightPart(+r.dataset.pi); });
$('#fitSec').addEventListener('pointerout', ev => { const r = ev.target.closest('.part-row'); if (r && !r.contains(ev.relatedTarget)) highlightPart(-1); });
$('#fitAccBtn').addEventListener('click', ev => { if (ev.target.closest('.tip')) return; if (F) setFitAccessory(!F.accessory); });
$('#seeCol').addEventListener('input', () => { if (F && F.seeThrough) setSeeThrough(true); });
$('#tipAcc').dataset.tip = 'For solid or partly solid objects: bags, helmets, belts, jewellery. They keep their modelled shape instead of being wrapped, so Conform and Weight smoothing are not used. After Next you paint the parts that should bend with the body, like straps.';
$('#autoPose').addEventListener('click', autoMatch);
$('#bindBtn').addEventListener('click', commitFitting);
$('#cancelFit').addEventListener('click', () => cancelFitting(false));
$('#resetPlace').addEventListener('click', () => { if (!F) return; F.src.place = { scale: 100, x: 0, y: 0, z: 0, rot: 0, tilt: 0 }; F.src.pose = { armRaise: 0, armFwd: 0, elbow: 0, legSpread: 0, knee: 0, footPitch: 0, footTwist: 0 }; updateGhost(); applyFitPose(F.src.pose); renderFitPanel(); fitGizmoAttach(); });
