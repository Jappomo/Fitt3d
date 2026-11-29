/* ---------- actions (menus and keyboard shortcuts share these) ----------
   [id, group, label, run, default shortcut, context]. Context: '' everywhere, 'sculpt' while sculpting,
   'gizmo' while a placement gizmo is up. A context shortcut wins over a global one with the same keys. */
const clickSel = sel => { const b = typeof sel === 'string' ? $(sel) : sel; if (b && !b.disabled && b.offsetParent !== null) { b.click(); return true; } return false; };
const poseFree = () => !(S.fitting || S.accMode || K || S.rigging);
const selEntry = () => S.selected && S.equipped.get(S.selected);
const garmentBtn = (garSel, accSel) => { const e = selEntry(); if (!e || K || S.fitting) return; renderSculptBox(); clickSel(isAcc(e) ? accSel : garSel); };
const viewToggle = k => { VIEW[k] = !VIEW[k]; applyView(); renderVTools(); scheduleSave(); };
const sculptTool = t => { if (!K || K.blendMode || K.liquidMode || (t === 'pin' && K.detail)) return; lqFlush(); brush.tool = t; renderSculptBox(); showBlendPaint(t === 'pin'); };
const sculptNudge = (k, d) => { if (!K) return; brush[k] = k === 'radius' ? Math.max(0.5, Math.min(25, brush[k] + d)) : Math.max(1, Math.min(100, brush[k] + d)); renderSculptBox(); };
const gizmoMode = m => { if (GL) { glGizmoMode(m); return; } if (F && F.pivot) { F.gmode = m; if (TC) TC.setMode(m); renderFitPanel(); } else if (AM && AM.kind === 'pos' && !AM.snap) setGizmoMode(m); };
const ACTIONS = [
  ['file.save', 'File', 'Save local', () => saveProject(false), 'Ctrl+S'],
  ['file.saveAs', 'File', 'Save local as', () => saveProject(true), 'Ctrl+Shift+S'],
  ['file.open', 'File', 'Open local', () => openProjectPicker(), 'Ctrl+O'],
  ['file.importGarment', 'File', 'Import garment', () => $('#garmentIn').click(), 'Ctrl+I'],
  ['file.importAvatar', 'File', 'Import avatar', () => $('#fileIn').click()],
  ['file.export', 'File', 'Export dressed avatar', () => exportDialog({ content: 'dressed' }), 'Ctrl+E'],
  ['file.exportAvatar', 'File', 'Export avatar only', () => exportDialog({ content: 'avatar' })],
  ['file.exportGarments', 'File', 'Export garments', () => exportDialog({ content: 'garments' })],
  ...SEND_TARGETS.map(t => ['send.' + t.id, 'File', 'Send to ' + t.name, () => sendTo(t.id)]),
  ['send.settings', 'File', 'Send settings', () => sendSettingsDialog()],
  ['edit.undo', 'Edit', 'Undo', () => (K ? sculptUndo() : doUndo()), 'Ctrl+Z'],
  ['edit.redo', 'Edit', 'Redo', () => doRedo(), 'Ctrl+Shift+Z'],
  ['edit.selectLast', 'Edit', 'Select last', () => selectLast()],
  ['edit.deselect', 'Edit', 'Deselect', () => clickSel('#sculptDesel')],
  ['view.home', 'View', 'Reset camera', () => $('#homeBtn').click(), 'F'],
  ['view.wardrobe', 'View', 'Collapse / expand wardrobe', () => $('#wardToggle').click()],
  ['view.avatar', 'View', 'Show / hide avatar', () => viewToggle('avatar'), 'H'],
  ['view.garments', 'View', 'Show / hide garments', () => viewToggle('gShow'), 'Shift+H'],
  ['view.xray', 'View', 'Garment X-ray', () => viewToggle('xray'), 'X'],
  ['view.gWire', 'View', 'Garment wireframe', () => viewToggle('gWire')],
  ['view.aXray', 'View', 'Avatar X-ray', () => viewToggle('avatarXray')],
  ['pose.rest', 'Pose', 'Bind pose', () => poseFree() && setPose('rest'), '1'],
  ['pose.apose', 'Pose', 'A pose', () => poseFree() && setPose('apose'), '2'],
  ['pose.tpose', 'Pose', 'T pose', () => poseFree() && setPose('tpose'), '3'],
  ['pose.relax', 'Pose', 'Idle pose', () => poseFree() && setPose('relax')],
  ['pose.idle', 'Pose', 'Idle animation', () => poseFree() && setPose('idle')],
  ['pose.walk', 'Pose', 'Walk animation', () => poseFree() && setPose('walk')],
  ['pose.run', 'Pose', 'Run animation', () => poseFree() && setPose('run')],
  ['avatar.measure', 'Avatar setup', 'Measurements', () => clickSel('#measToggle')],
  ['avatar.binding', 'Avatar setup', 'Map binding', () => clickSel('#bindToggle')],
  ['avatar.textures', 'Avatar setup', 'Load textures', () => clickSel('#avTexBtn')],
  ['avatar.default', 'Avatar setup', 'Use default avatar', () => clickSel('#mannequinBtn')],
  ['avatar.rig', 'Avatar setup', 'Build rig (experimental)', () => clickSel('#buildRigBtn')],
  ['layers.out', 'Layers', 'Move layer out', () => clickSel('#lyUp'), 'Alt+ArrowUp'],
  ['layers.in', 'Layers', 'Move layer in', () => clickSel('#lyDown'), 'Alt+ArrowDown'],
  ['layers.hide', 'Layers', 'Show / hide selected layer', () => { const e = selEntry(); if (!e) return; e.hidden = !e.hidden; renderLayers(); applyView(); scheduleSave(); }, 'V'],
  ['layers.remove', 'Layers', 'Take off selected', () => { if (S.selected && !K && !S.fitting) unequip(S.selected); }],
  ['layers.forces', 'Layers', 'Layer forces panel', () => { const e = selEntry(); if (!e || K) return; lfOpen = !lfOpen; UIMEM.set('forces', lfOpen); renderSculptBox(); }],
  ['garment.fit', 'Garment options', 'Adjust fit and pose', () => garmentBtn('#gAdjust', '[data-acc="fit"]')],
  ['garment.sculpt', 'Garment options', 'Sculpt', () => garmentBtn('#sculptGo', '[data-acc="sculpt"]'), 'S'],
  ['garment.transition', 'Garment options', 'Layer transition brush', () => { const e = selEntry(); if (e && !isAcc(e) && !K && !S.fitting) startBlendPaint(); }],
  ['garment.lattice', 'Garment options', 'Lattice deform (accessory)', () => garmentBtn('#none', '[data-acc="lattice"]')],
  ['garment.mask', 'Garment options', 'Paint deform mask (accessory)', () => garmentBtn('#none', '[data-acc="mask"]')],
  ['gizmo.move', 'Garment options', 'Gizmo: move', () => gizmoMode('translate'), 'W', 'gizmo'],
  ['gizmo.rotate', 'Garment options', 'Gizmo: rotate', () => gizmoMode('rotate'), 'E', 'gizmo'],
  ['gizmo.scale', 'Garment options', 'Gizmo: scale', () => gizmoMode('scale'), 'R', 'gizmo'],
  ['sculpt.inflate', 'Sculpt', 'Inflate', () => sculptTool('inflate'), '1', 'sculpt'],
  ['sculpt.smooth', 'Sculpt', 'Relax', () => sculptTool('relax'), '2', 'sculpt'],
  ['sculpt.grab', 'Sculpt', 'Grab', () => sculptTool('grab'), '3', 'sculpt'],
  ['sculpt.flatten', 'Sculpt', 'Flatten', () => sculptTool('flatten'), '4', 'sculpt'],
  ['sculpt.construct', 'Sculpt', 'Relax: keep distance from skin on or off', () => { if (!K) return; brush.keepDist = !brush.keepDist; renderSculptBox(); }, '5', 'sculpt'],
  ['sculpt.tighten', 'Sculpt', 'Set ease', () => sculptTool('tighten'), '6', 'sculpt'],
  ['sculpt.pin', 'Sculpt', 'Pin', () => sculptTool('pin'), '7', 'sculpt'],
  ['sculpt.sizeDown', 'Sculpt', 'Brush size smaller', () => sculptNudge('radius', -1), '[', 'sculpt'],
  ['sculpt.sizeUp', 'Sculpt', 'Brush size bigger', () => sculptNudge('radius', 1), ']', 'sculpt'],
  ['sculpt.strDown', 'Sculpt', 'Strength lower', () => sculptNudge('strength', -5), '', 'sculpt'],
  ['sculpt.strUp', 'Sculpt', 'Strength higher', () => sculptNudge('strength', 5), '', 'sculpt'],
  ['sculpt.mirror', 'Sculpt', 'Mirror left and right', () => { if (!K) return; brush.mirror = !brush.mirror; renderSculptBox(); }, 'M', 'sculpt'],
  ['sculpt.cage', 'Sculpt', 'Show cage', () => { VIEW.cage = !VIEW.cage; cageSync(); renderVTools(); scheduleSave(); }, 'C', 'sculpt'],
  ['sculpt.fix', 'Sculpt', 'Fix clipping', () => clickSel('#sFix'), '', 'sculpt'],
  ['sculpt.done', 'Sculpt', 'Done', () => clickSel('#sDone'), 'Enter', 'sculpt'],
  ['info.about', 'Info', 'About FITT3D', () => showAbout()]
];
const KEY_GROUPS = ['File', 'Edit', 'View', 'Pose', 'Avatar setup', 'Layers', 'Garment options', 'Sculpt'];
const DEFAULT_KEYS = Object.fromEntries(ACTIONS.filter(a => a[4]).map(a => [a[0], a[4]]));
if (SETTINGS.keysV !== 2) { SETTINGS.keys = { ...DEFAULT_KEYS, ...SETTINGS.keys }; SETTINGS.keysV = 2; saveSettings(); }
const actionById = id => ACTIONS.find(a => a[0] === id);
const runAction = id => { const a = actionById(id); if (a) a[3](); };
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');
function comboLabel(c) {
  if (!c) return '';
  return c.split('+').map(k => ({ Ctrl: IS_MAC ? '⌃' : 'Ctrl', Meta: IS_MAC ? '⌘' : 'Win', Alt: IS_MAC ? '⌥' : 'Alt', Shift: IS_MAC ? '⇧' : 'Shift', Space: 'Space' })[k] || k).join(IS_MAC ? '' : '+');
}
function comboOf(ev) {
  const k = ev.key; if (['Control', 'Shift', 'Alt', 'Meta'].includes(k)) return null;
  const key = k === ' ' ? 'Space' : k.length === 1 ? k.toUpperCase() : k;
  return [ev.ctrlKey && 'Ctrl', ev.metaKey && 'Meta', ev.altKey && 'Alt', ev.shiftKey && 'Shift', key].filter(Boolean).join('+');
}
const kbFor = id => { const c = SETTINGS.keys[id]; return c ? `<span class="kb">${esc(comboLabel(c))}</span>` : ''; };

