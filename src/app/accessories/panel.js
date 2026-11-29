/* ---------- Garment options panel for accessories ---------- */
const ACC_TIPS = {
  influence: 'How far garments on top of this accessory keep their lift past its edge before settling back. Larger values make a softer bulge around bags, belts and straps.',
  mask: 'Paint which parts bend with the body (cyan) and which stay solid (pink). Solid parts follow one spot on the body together.',
  position: 'Move, rotate or scale the accessory with a gizmo, or snap a point on it face to face onto the avatar or a garment. Garments around it update when you let go.',
  cage: 'Cell size of the low-poly cage that bending, clearance and layers are worked out on. Smaller follows the shape closer, larger is faster and smoother. The accessory itself keeps its full detail.',
  ease: 'Minimum gap between the bendable parts and the skin, in millimetres. Solid parts are never moved.',
  parent: 'Attaches the whole accessory to one joint, like a prop in a hand or a helmet on the head. It moves with that joint as a solid object and never deforms; the deform mask is ignored.',
  lattice: 'Reshape the accessory with a lattice around its bounding box. Drag a lattice point; the whole shape bends smoothly with it.'
};
const tipI = (k, l) => `<span class="tip" tabindex="0" role="button" data-tip="${ACC_TIPS[k].replace(/"/g, '&quot;')}" aria-label="About ${l}">?</span>`;
function accPanelHTML(e) {
  const fr = $('#fitReturn'); if (fr) fr.hidden = !(AM && AM.kind === 'mask' && AM.fromImport);
  const A = accOf(e), nm = e.def.name.replace(/</g, ''), th = e.def.thumb ? `style="background-image:url('${e.def.thumb}')"` : '';
  if (!AM) {
    const bend = A.mask ? A.mask.some(m => m.some(v => v > 0.5)) : false;
    return `<div class="g-head"><i class="g-thumb" ${th}></i><div><b class="g-name">${nm}<button type="button" class="g-ren" data-grename title="Rename" aria-label="Rename"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16h3.2L16 7.2 12.8 4 4 12.8V16Z"/></svg></button></b><span>Accessory · ${A.parent ? 'parented' : bend ? 'partly bendable' : 'solid'}</span></div></div>
      <button class="btn block" type="button" data-acc="fit">${MIc('<circle cx="10" cy="4" r="1.8"/><path d="M4 8.5 10 7l6 1.5M10 7v5.5M10 12.5l-3 5M10 12.5l3 5"/>')}Adjust fit and pose</button>
      <button class="btn block" type="button" data-acc="sculpt">${MIc('<path d="M4 16c3 0 4-1.5 4-3.5a2.5 2.5 0 0 1 5 0c0 2-2 3.5-5 3.5M11 9.5l5.5-6"/>')}Sculpt accessory</button>
      <button class="btn block" type="button" data-acc="lattice">${MIc('<rect x="3" y="3" width="14" height="14" rx="1.5"/><path d="M3 10h14M10 3v14"/><circle cx="10" cy="10" r="1.6"/>')}Lattice deform</button>
      <button class="btn block" type="button" data-acc="mask"${A.parent ? ' disabled title="Not used while parented to a joint"' : ''}>${MIc('<path d="M13.5 3.5 16.5 6.5 8 15H5v-3z"/><path d="M4 17.5h12" stroke-dasharray="2 2"/>')}Paint deform mask</button>
      <div class="sl"><label for="accInfl"><span class="lbl">Extended influence${tipI('influence', 'Extended influence')}</span><output id="accInflOut">${A.influence} cm</output></label>
        <input type="range" id="accInfl" min="0" max="20" step="0.5" value="${A.influence}"></div>
      ${S.skeleton ? `<label class="toggle"><input type="checkbox" id="accParent"${A.parent ? ' checked' : ''}> Parent to joint${tipI('parent', 'Parent to joint')}</label>
      ${A.parent ? `<div class="row-l"><span>Joint</span><button type="button" class="bind-sel${A.joint ? ' set' : ''}" id="accJoint" style="max-width:180px" title="${A.joint ? 'Set by you' : 'Auto'}"><i aria-hidden="true"></i><span>${esc((A.joint || A.autoJoint || 'nearest').replace(/^.*[:|]/, ''))}</span><svg viewBox="0 0 12 12" aria-hidden="true"><path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>` : ''}` : ''}
      ${layerForcesHTML(e)}`;
  }
  if (AM.kind === 'mask') return `<div class="mode-bar"><span>Mask</span><b>${nm}</b></div>
      <p class="note">${AM.fromImport ? 'Paint the parts that bend with the body, like straps and belts. Unpainted parts stay solid.' : ACC_TIPS.mask} Right click erases, <span class="kbd">Shift</span> smooths, <span class="kbd">Shift</span> + right click clamps.</p>
      ${maskViewHTML('Solid', 'Bends')}
      ${isoBtnHTML(AM.isolated)}
      <div class="sl"><label for="abSize">Brush size<output>${MB.radius} cm</output></label><input type="range" id="abSize" min="0.5" max="15" step="0.5" value="${MB.radius}"></div>
      <div class="sl"><label for="mbStr">Strength<output id="mbStrOut">${MB.strength}%</output></label><input type="range" id="mbStr" min="5" max="100" step="1" value="${MB.strength}"></div>
      <div class="row-l"><span>Whole mask</span></div>
      <div class="whole-row"><button class="btn small" type="button" data-ab="fill">Fill</button><button class="btn small" type="button" data-ab="clear">Clear</button><button class="btn small" type="button" data-ab="smooth">Smooth</button></div>
      <div class="done-row">${AM.fromImport ? '<button class="btn" type="button" data-ab="skip">Skip · all solid</button><button class="btn primary" type="button" data-ab="accept">Accept mask</button>'
        : '<button class="btn" type="button" data-ab="cancel">Cancel</button><button class="btn primary" type="button" data-ab="accept">Done</button>'}</div>`;
  if (AM.kind === 'pos') {
    const sn = AM.snap;
    if (sn) return `<div class="mode-bar"><span>Snap</span><b>${nm}</b></div>
      <ol class="snap-steps"><li class="${sn.step === 'A' ? 'on' : 'done'}">Click a point on the accessory</li><li class="${sn.step === 'B' ? 'on' : sn.step === 'ready' ? 'done' : ''}">Click where it attaches on the avatar or a garment</li><li class="${sn.step === 'ready' ? 'on' : ''}">Rotate the plane, then Snap to</li></ol>
      <div class="sl"><label for="snTwist">Plane rotation<output id="snTwistOut">${sn.twist}°</output></label><input type="range" id="snTwist" min="-180" max="180" step="1" value="${sn.twist}"${sn.step === 'ready' ? '' : ' disabled'}></div>
      <div class="sl"><label for="snGap">Gap<output id="snGapOut">${sn.gap} mm</output></label><input type="range" id="snGap" min="-20" max="40" step="0.5" value="${sn.gap}"${sn.step === 'ready' ? '' : ' disabled'}></div>
      <button class="btn block primary" type="button" data-acc="snapTo"${sn.step === 'ready' ? '' : ' disabled'}>Snap to</button>
      <button class="link-btn" type="button" data-acc="snapRedo" style="justify-self:start">Pick points again</button>
      <div class="done-row"><button class="btn" type="button" data-acc="snapCancel">Cancel</button><button class="btn primary" type="button" data-acc="snapOk">Confirm</button></div>`;
    return `<div class="mode-bar"><span>Position</span><b>${nm}</b></div>
      <div class="tools" role="group" aria-label="Gizmo">${[['translate', 'Move', 'W'], ['rotate', 'Rotate', 'E'], ['scale', 'Scale', 'R']].map(([k, l, key]) => `<button type="button" data-gm="${k}" aria-pressed="${AM.gmode === k}" title="${l}">${l}</button>`).join('')}</div>
      ${snapRow()}
      <button class="btn block" type="button" data-acc="snap">${MIc('<circle cx="5" cy="14" r="2"/><circle cx="15" cy="6" r="2"/><path d="M6.5 12.5 13.5 7.5" stroke-dasharray="2 2"/>')}Snap two points</button>
      <button class="link-btn" type="button" data-acc="resetPos" style="justify-self:start">Reset position</button>
      <p class="note">${ACC_TIPS.position}</p>
      <div class="done-row"><button class="btn" type="button" data-acc="cancel">Cancel</button><button class="btn primary" type="button" data-acc="done">Done</button></div>`;
  }
  const n = lattN(accOf(e).latt)[0];
  return `<div class="mode-bar"><span>Lattice</span><b>${nm}</b></div>
    <div class="row-l"><span>Resolution</span><div class="mb-seg">${[2, 3, 4].map(v => `<button type="button" data-lres="${v}" aria-pressed="${n === v}">${v}×${v}×${v}</button>`).join('')}</div></div>
    <label class="toggle"><input type="checkbox" id="lattMirror"${AM.mirror ? ' checked' : ''}> Mirror left and right</label>
    <p class="note">${ACC_TIPS.lattice}</p>
    <button class="link-btn" type="button" data-acc="lattReset" style="justify-self:start">Reset lattice</button>
    <div class="done-row"><button class="btn" type="button" data-acc="cancel">Cancel</button><button class="btn primary" type="button" data-acc="done">Done</button></div>`;
}
$('#sculptBox').addEventListener('click', ev => {
  const cs = ev.target.closest('[data-acsrc]'); if (!cs) return;
  const e = S.equipped.get(S.selected); if (!e || S.busy) return;
  e.custom.fit.cageSrc = cs.dataset.acsrc; S.busy = true; status('Rebinding', true);
  requestAnimationFrame(() => { try { rebindAcc(e); } catch (err) { console.error(err); } S.busy = false; saveItem(e); renderSculptBox(); status('Cage rebuilt'); });
});
$('#sculptBox').addEventListener('click', ev => {
  const jb = ev.target.closest('#accJoint'); if (!jb) return;
  const e = S.equipped.get(S.selected); if (!e) return; ev.stopPropagation();
  if ($('#bindPick')) { closeBindPick(); return; }
  const A = accOf(e), auto = A.autoJoint ? S.skeleton.bones.find(x => x.name === A.autoJoint) : null;
  openJointPicker(jb, { cur: A.joint || null, auto, onPick: v => { A.joint = v || null; S.busy = true; status('Rebinding', true);
    requestAnimationFrame(() => { try { rebindAcc(e); } catch (err) { console.error(err); } S.busy = false; saveItem(e); renderSculptBox(); status(`Parented to ${e.mesh && e.mesh.parent ? e.mesh.parent.name : 'joint'}`); }); } });
});
$('#sculptBox').addEventListener('click', async ev => {
  const b = ev.target.closest('[data-acc],[data-gm],[data-lres]'); if (!b) return;
  const e = S.equipped.get(S.selected); if (!e) return;
  if (b.dataset.gm) { setGizmoMode(b.dataset.gm); return; }
  if (b.dataset.lres) { setLattRes(+b.dataset.lres); return; }
  const a = b.dataset.acc;
  if (a === 'fit') { if (e.custom && !S.busy) openFitting(e.custom, e.def.id); }
  else if (a === 'position') startPosition(e);
  else if (a === 'sculpt') startSculpt();
  else if (a === 'lattice') startLattice(e);
  else if (a === 'mask') startMaskPaint(e, false);
  else if (a === 'toGarment') { if (await confirmDialog({ title: `Convert ${e.def.name} to a garment?`, body: 'It will be fitted and wrapped like clothing again. The deform mask, position and lattice are removed.', confirm: 'Convert' })) convertItem(e.def.id, false, false); }
  else if (a === 'toAcc') { if (await confirmDialog({ title: `Convert ${e.def.name} to an accessory?`, body: 'It keeps its modelled shape and follows the body as a solid object. You can then paint the parts that should bend, like straps.', confirm: 'Convert' })) convertItem(e.def.id, true, false); }
  else if (a === 'done') exitAccMode(true);
  else if (a === 'cancel') exitAccMode(false);
  else if (a === 'snap') startSnap();
  else if (a === 'snapTo') doSnap();
  else if (a === 'snapRedo') { AM.snap = { step: 'A', twist: AM.snap.twist, gap: AM.snap.gap }; drawSnap(); renderSculptBox(); }
  else if (a === 'snapOk') endSnap(true);
  else if (a === 'snapCancel') endSnap(false);
  else if (a === 'resetPos') { accOf(e).xform = null; AM.dirty = true; rebindAcc(e); accPose(e); buildPosPreview(); }
  else if (a === 'lattReset') resetLattice();
});
$('#sculptBox').addEventListener('input', ev => {
  const t = ev.target;
  if (t.id === 'accInfl') $('#accInflOut').textContent = `${t.value} cm`;
  else if (t.id === 'accCage') $('#accCageOut').textContent = `${t.value} cm`;
  else if (t.id === 'accEase') $('#accEaseOut').textContent = `${t.value} mm`;
  else if (t.id === 'mbStr') { MB.strength = +t.value; $('#mbStrOut').textContent = `${t.value}%`; }
  else if (t.id === 'snTwist' && AM && AM.snap) { AM.snap.twist = +t.value; $('#snTwistOut').textContent = `${t.value}°`; drawSnap(); }
  else if (t.id === 'snGap' && AM && AM.snap) { AM.snap.gap = +t.value; $('#snGapOut').textContent = `${t.value} mm`; }
});
$('#sculptBox').addEventListener('change', ev => {
  const t = ev.target, e = S.equipped.get(S.selected); if (!e) return;
  if (t.id === 'accInfl') { accOf(e).influence = +t.value; saveItem(e); relayer(); }
  else if (t.id === 'accCage' || t.id === 'accEase' || t.id === 'accParent') {
    const A = accOf(e);
    if (t.id === 'accCage') e.custom.fit.proxy = +t.value; else if (t.id === 'accEase') e.custom.fit.ease = +t.value; else if (t.id === 'accParent') A.parent = t.checked; else A.joint = t.value || null;
    S.busy = true; status('Rebinding', true);
    requestAnimationFrame(() => { try { rebindAcc(e); } catch (err) { console.error(err); } S.busy = false; saveItem(e); renderSculptBox(); status(A.parent ? `Parented to ${e.mesh && e.mesh.parent ? e.mesh.parent.name : 'joint'}` : 'Accessory updated'); });
  }
  else if (t.id === 'lattMirror' && AM) AM.mirror = t.checked;
});
