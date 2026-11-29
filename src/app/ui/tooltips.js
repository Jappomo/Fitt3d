/* ---------- tooltips: one look everywhere, with the current shortcut when the control has one ---------- */
const TT_ACTS = [
  ['#exportBtn', 'file.export'], ['#wardToggle', 'view.wardrobe'], ['#wardExpand', 'view.wardrobe'], ['#homeBtn', 'view.home'],
  ['#lyUp', 'layers.out'], ['#lyDown', 'layers.in'], ['#lfToggle', 'layers.forces'],
  ['#measToggle', 'avatar.measure'], ['#bindToggle', 'avatar.binding'], ['#avTexBtn', 'avatar.textures'], ['#mannequinBtn', 'avatar.default'], ['#buildRigBtn', 'avatar.rig'],
  ['#gAdjust', 'garment.fit'], ['#sculptGo', 'garment.sculpt'], ['[data-acc="fit"]', 'garment.fit'], ['[data-acc="sculpt"]', 'garment.sculpt'], ['[data-acc="lattice"]', 'garment.lattice'], ['[data-acc="mask"]', 'garment.mask'],
  ['[data-vis="avatar"]', 'view.avatar'], ['[data-vis="gShow"]', 'view.garments'], ['[data-vis="xray"]', 'view.xray'], ['[data-vis="gWire"]', 'view.gWire'], ['[data-vis="avatarXray"]', 'view.aXray'],
  ['#poses [data-p="rest"]', 'pose.rest'], ['#poses [data-p="apose"]', 'pose.apose'], ['#poses [data-p="tpose"]', 'pose.tpose'], ['#poses [data-p="relax"]', 'pose.relax'],
  ['#poses [data-p="idle"]', 'pose.idle'], ['#poses [data-p="walk"]', 'pose.walk'], ['#poses [data-p="run"]', 'pose.run'],
  ['[data-gm="translate"],[data-fgm="translate"]', 'gizmo.move'], ['[data-gm="rotate"],[data-fgm="rotate"]', 'gizmo.rotate'], ['[data-gm="scale"],[data-fgm="scale"]', 'gizmo.scale'],
  ['[data-tool="inflate"]', 'sculpt.inflate'], ['[data-tool="relax"]', 'sculpt.smooth'], ['[data-tool="grab"]', 'sculpt.grab'], ['[data-tool="flatten"]', 'sculpt.flatten'], ['[data-tool="tighten"]', 'sculpt.tighten'], ['[data-tool="pin"]', 'sculpt.pin'],
  ['label:has(#br-mirror)', 'sculpt.mirror'], ['[data-vis="cage"]', 'sculpt.cage'], ['#sFix', 'sculpt.fix'], ['#sDone', 'sculpt.done'], ['#sUndo', 'edit.undo']
];
const TT_SEL = '[title],[data-tt],' + TT_ACTS.map(a => a[0]).join(',');
const ttAct = el => { for (const [sel, id] of TT_ACTS) if (el.matches(sel)) return id; return null; };
let ttEl = null, ttFor = null, ttT = 0, ttLast = 0, ttMute = null;   // ttMute: the control just clicked, quiet until the pointer leaves it
function ttHide() { clearTimeout(ttT); if (ttEl) { ttEl.remove(); ttEl = null; ttLast = Date.now(); } ttFor = null; }
function ttShow(el) {
  if (!el.isConnected) return;
  const act = ttAct(el), a = act && actionById(act), key = act && SETTINGS.keys[act];
  const text = el.dataset.tt || (a ? a[2] : ''); if (!text && !key) return;
  if (!key && text.trim().toLowerCase() === (el.textContent || '').trim().toLowerCase()) return;   // the button already says it
  if (ttEl) ttEl.remove();
  ttEl = document.createElement('div'); ttEl.className = 'tt'; ttEl.setAttribute('role', 'tooltip');
  ttEl.innerHTML = `<span>${esc(text)}</span>${key ? `<kbd>${esc(comboLabel(key))}</kbd>` : ''}`;
  document.body.appendChild(ttEl);
  const r = el.getBoundingClientRect(), w = ttEl.offsetWidth, h = ttEl.offsetHeight;
  let y = r.bottom + 8; if (y + h > innerHeight - 6) y = r.top - h - 8;
  const x = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2));
  ttEl.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
}
document.addEventListener('pointerover', ev => {
  if (ev.pointerType === 'touch') return;
  const el = ev.target.closest && ev.target.closest(TT_SEL);
  if (!el || el === ttFor || el === ttMute) return;
  if (el.closest('.tip, .mb-item, #bindLabels, .tour')) return;
  if (el.title) { el.dataset.tt = el.title; if (!el.getAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', el.title); el.removeAttribute('title'); }
  ttHide(); ttFor = el;
  ttT = setTimeout(() => ttShow(el), Date.now() - ttLast < 400 ? 60 : 450);
}, true);
document.addEventListener('pointerout', ev => {
  if (ttMute && (!ev.relatedTarget || !ttMute.contains(ev.relatedTarget))) ttMute = null;
  if (ttFor && (!ev.relatedTarget || !ttFor.contains(ev.relatedTarget))) ttHide(); }, true);
document.addEventListener('pointerdown', ev => { ttMute = ev.target.closest && ev.target.closest(TT_SEL); ttHide(); }, true);
['wheel', 'keydown'].forEach(t => document.addEventListener(t, ttHide, true));
addEventListener('blur', ttHide);

