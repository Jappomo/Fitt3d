/* ---------- panel pieces: nothing changes height when a brush or option is picked, explanations live in the ? tips ---------- */
const pq = t => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const pTip = (text, label) => `<span class="tip" tabindex="0" role="button" data-tip="${pq(text)}" aria-label="${pq(label || 'About this')}">?</span>`;
const pHead = (label, tip) => `<div class="pg-h"><span>${label}</span>${tip ? pTip(tip, 'About ' + label) : ''}</div>`;
const pSlider = (id, label, tip, min, max, step, val, out, attr, off) => `<div class="sl${off ? ' off' : ''}"><label for="br-${id}"><span class="lbl">${label}${pTip(tip, 'About ' + label)}</span><output id="bo-${id}">${out}</output></label><input type="range" id="br-${id}" ${attr || `data-br="${id}"`} min="${min}" max="${max}" step="${step}" value="${val}"${off ? ' disabled' : ''}></div>`;
const pCheck = (id, label, tip, on, off) => `<div class="pg-check${off ? ' off' : ''}"><label class="toggle"><input type="checkbox" id="${id}"${on ? ' checked' : ''}${off ? ' disabled' : ''}><span>${label}</span></label>${pTip(tip, 'About ' + label)}</div>`;
const pBtn = (id, label, icon, tip, dis) => `<button class="btn" type="button" id="${id}"${tip ? ` data-tip="${pq(tip)}"` : ''}${dis ? ' disabled' : ''}>${MIc(icon)}<span>${label}</span></button>`;
const P_IC = {
  undo: '<path d="M7 5 3.5 8.5 7 12"/><path d="M4 8.5h8a4 4 0 0 1 0 8H9"/>',
  fix: '<path d="M10 3v9M6.5 8.5 10 12l3.5-3.5"/><path d="M3.5 16.5c2-1.6 4-1.6 6.5 0s4.500 1.6 6.500 0"/>',
  reset: '<path d="M4 4.500v4h4"/><path d="M4.600 8.500A6 6 0 1 1 4 11.500"/>',
  relax: '<path d="M3 7c2.300-2 4.700 2 7 0s4.700-2 7 0M3 13c2.300-2 4.700 2 7 0s4.700-2 7 0"/>',
  pin: '<path d="M10 17v-5M6.500 12h7l-1-3.500V4.500h1v-1.500h-7v1.500h1V8.500z"/>'
};
const BR_TIPS = {
  brush: 'Drag on the garment to shape it, drag off it to orbit. Right click or Ctrl inverts a brush. Hold Space and drag with the middle mouse to set the size (left and right) and the strength (up and down). Ctrl Z undoes a stroke.',
  on: 'Cage shapes the garment through its cage: smooth, broad changes that the layers also follow. Garment sculpts the garment itself, on top of whatever the cage does: use it for small fixes the cage is too coarse for. Undo steps do not carry over when you switch.',
  radius: 'Size of the brush.',
  strength: 'How much each pass of the brush does.',
  hard: 'Shape of the brush edge. 0% is a soft bell that fades from the centre; higher values keep full strength further out, with a short fade at the rim.',
  ease: () => `Distance from the skin that Set ease moves the surface to. The fitted ease of this garment is ${fittedEase()} mm; right click brushes back to it.`,
  mirror: 'Does the same on the other side of the body. Works best on garments that are centred and symmetric.',
  surf: 'Only the stretch of surface under the brush moves: not the far side of a sleeve, not the other leg, not a part that only happens to be close by. Turn it off to move everything inside the brush.',
  keepOff: 'Inflate, Grab and Flatten cannot push the surface closer to the body than it was, or than the fitted ease. Turn it off to push fabric into the body on purpose.',
  keepDist: 'For Relax. On: points only slide sideways until every cell is back to its original size, and stay at the same distance from the skin. Off: the distance from the skin is evened out as well, which removes bumps.',
  pen: 'With a pen tablet, pressure can drive the brush size or its strength. Has no effect with a mouse.',
  amt: 'Blends all the sculpting on this garment, from the fitted shape (0%) to everything you sculpted (100%). Sculpting again keeps the blend you see as the new 100%.',
  reset: 'Removes all sculpting from this garment.',
  resetDetail: 'Removes the sculpting done directly on the garment. Cage sculpting is kept.',
  pinClear: 'Removes all pins from this garment.'
};
const PEN_OPTS = [['off', 'Off'], ['size', 'Size'], ['strength', 'Strength']];
function sculptPanelHTML(e, nm) {
  const acc = isAcc(e), det = !!K.detail, tool = brush.tool, amt = Math.round(e.sculptAmt ?? 100);
  const tools = TOOLS.filter(([k]) => k !== 'blend').map(([k, l]) => `<button type="button" data-tool="${k}" aria-pressed="${tool === k}"${k === 'pin' && det ? ' disabled' : ''}>${l}</button>`).join('');
  return `<div class="mode-bar"><span>Sculpt</span><b>${nm}</b></div>
    ${e.proxy && !acc ? `<div class="row-l"><span class="lbl">Sculpt on${pTip(BR_TIPS.on, 'About Sculpt on')}</span><div class="mb-seg" role="group" aria-label="Sculpt on"><button type="button" data-son="cage" aria-pressed="${!det}">Cage</button><button type="button" data-son="garment" aria-pressed="${det}">Garment</button></div></div>` : ''}
    ${pHead('Brush', (TOOL_TIPS[tool] || '') + ' ' + BR_TIPS.brush)}
    <div class="tools" role="group" aria-label="Brush">${tools}</div>
    <div class="sliders">
      ${pSlider('radius', 'Size', BR_TIPS.radius, 0.5, 25, 0.5, brush.radius, `${brush.radius.toFixed(1)} cm`)}
      ${pSlider('strength', 'Strength', BR_TIPS.strength, 1, 100, 1, Math.round(brush.strength), `${Math.round(brush.strength)}%`)}
      ${pSlider('hard', 'Falloff', BR_TIPS.hard, 0, 100, 1, brush.hard, `${Math.round(brush.hard)}%`)}
      ${pSlider('ease', 'Target ease', BR_TIPS.ease(), 0, 40, 0.5, brush.ease, `${brush.ease} mm`, null, tool !== 'tighten')}
    </div>
    ${pHead('Options')}
    <div class="pg-checks">
      ${pCheck('br-mirror', 'Mirror left and right', BR_TIPS.mirror, brush.mirror)}
      ${pCheck('br-surf', 'Surface only', BR_TIPS.surf, brush.surf)}
      ${pCheck('br-keepoff', 'Keep off skin', BR_TIPS.keepOff, brush.keepOff, !(tool === 'inflate' || tool === 'grab' || tool === 'flatten'))}
      ${pCheck('br-keepdist', 'Keep distance from skin', BR_TIPS.keepDist, brush.keepDist, tool !== 'relax')}
    </div>
    <div class="row-l"><span class="lbl">Pen pressure${pTip(BR_TIPS.pen, 'About Pen pressure')}</span><div class="mb-seg" role="group" aria-label="Pen pressure">${PEN_OPTS.map(([v, l]) => `<button type="button" data-pen="${v}" aria-pressed="${brush.pen === v}">${l}</button>`).join('')}</div></div>
    ${pHead(det ? 'Garment sculpt' : 'Whole sculpt')}
    <div class="sliders">${pSlider('scAmt', 'Intensity', BR_TIPS.amt, 0, 100, 1, amt, `${amt}%`, 'data-sc="amt"', acc || det || !e.sculptDelta)}</div>
    <div class="pg-btns">
      ${pBtn('sUndo', 'Undo', P_IC.undo)}${pBtn('sFix', 'Fix clipping', P_IC.fix)}
      ${pBtn('sReset', 'Reset', P_IC.reset, det ? BR_TIPS.resetDetail : BR_TIPS.reset, det ? !e.detail : !e.sculptDelta)}${pBtn('sPinClear', 'Clear pins', P_IC.pin, BR_TIPS.pinClear, !hasPins(e))}
    </div>
    <div class="done-row"><button class="btn" type="button" id="sCancel">Cancel</button><button class="btn primary" type="button" id="sDone">Done</button></div>`;
}
$('#sculptBox').addEventListener('click', ev => {
  if (!K || K.blendMode) return; const t = ev.target.closest('button'); if (!t) return;
  if (t.dataset.pen) { brush.pen = t.dataset.pen; renderSculptBox(); }
  else if (t.dataset.son) sculptOn(t.dataset.son === 'garment');
  else if (t.id === 'sPinClear') { lqFlush(); K.e.pinW = null; if (brush.tool === 'pin') showBlendPaint(true); renderSculptBox(); status(`Cleared the pins on ${K.e.def.name}`); }
});
$('#sculptBox').addEventListener('input', ev => {
  if (!K || ev.target.dataset.sc !== 'amt') return; const v = +ev.target.value, o = $('#bo-scAmt'); if (o) o.textContent = `${v}%`; sculptSetAmt(v, false);
});
$('#sculptBox').addEventListener('change', ev => {
  if (!K) return; const t = ev.target;
  if (t.dataset.sc === 'amt') sculptSetAmt(+t.value, true);
  else if (t.id === 'br-surf') brush.surf = t.checked;
  else if (t.id === 'br-keepoff') brush.keepOff = t.checked;
  else if (t.id === 'br-keepdist') brush.keepDist = t.checked;
});
