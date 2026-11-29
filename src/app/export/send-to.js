/* ================= Send to: Blender, Maya, Unreal Engine, Unity, Godot =================
   Builds the same file as Export with each tool's own settings (Send settings), writes a small
   <name>.fitt3d.json sidecar next to it, and hands both to the desktop app, which gets them into the tool:
   Blender is started with an import script, Maya gets an import command on its command port,
   Unreal Engine imports through its Python remote execution, Unity and Godot get the file in their project folder.
   The desktop side lives in desktop/send-to-main.cjs and reaches this page as window.fitt3dNative.
   Without it (browser, or a desktop build without the bridge) Send to saves the file instead. */
const SEND_TARGETS = [
  { id: 'blender', name: 'Blender', mono: 'Bl', fmt: 'glb', units: 'm', upAxis: 'z', extra: { program: '', emptyScene: true } },
  { id: 'maya', name: 'Maya', mono: 'Ma', fmt: 'fbx', units: 'cm', upAxis: 'y', fbxOnly: true, extra: { port: 7001 } },
  { id: 'unreal', name: 'Unreal Engine', mono: 'UE', fmt: 'fbx', units: 'cm', upAxis: 'z', extra: { dest: '/Game/Fitt3d', openAfter: true } },
  { id: 'unity', name: 'Unity', mono: 'Un', fmt: 'fbx', units: 'm', upAxis: 'y', extra: { project: '', folder: 'Assets/Fitt3d' } },
  { id: 'godot', name: 'Godot', mono: 'Gd', fmt: 'glb', units: 'm', upAxis: 'y', extra: { project: '', folder: 'fitt3d' } }
];
const SEND_EXPORT_KEYS = ['fmt', 'content', 'scope', 'rig', 'pose', 'units', 'upAxis', 'maps', 'anims', 'cage', 'cutZones', 'clothMask', 'clothCh', 'flipUV'];
const NATIVE = (window.fitt3dNative && typeof window.fitt3dNative.send === 'function') ? window.fitt3dNative : null;
const sendTarget = id => SEND_TARGETS.find(t => t.id === id);
function sendDefaults(t) {
  return { ...EXPORT_DEF, fmt: t.fmt, units: t.units, upAxis: t.upAxis, anims: false, tempDir: '', replace: true, ...t.extra };
}
/* per-tool settings and the last tool used, kept per browser like the other settings */
const SEND = (() => {
  let s = null; try { s = JSON.parse(localStorage.getItem('fitt3d.send') || 'null'); } catch (e) { /* private mode */ }
  const d = { v: 1, last: '', t: {} };
  if (s && typeof s === 'object') { d.last = sendTarget(s.last) ? s.last : ''; if (s.t && typeof s.t === 'object') d.t = s.t; }
  return d;
})();
function saveSend() { if (WIPED) return; try { localStorage.setItem('fitt3d.send', JSON.stringify(SEND)); } catch (e) { /* ok */ } }
function sendCfg(id) {
  const t = sendTarget(id), c = { ...sendDefaults(t), ...(SEND.t[id] || {}) };
  if (t.fbxOnly) c.fmt = 'fbx';
  return c;
}
function sendExportOpts(c) {
  const o = {}; SEND_EXPORT_KEYS.forEach(k => { o[k] = c[k]; });
  if (!S.skeleton) o.rig = 'static';
  if (o.scope === 'selected' && !(S.selected && S.equipped.has(S.selected))) o.scope = 'all';
  if (o.fmt !== 'glb' || o.rig !== 'rigged') o.anims = false;
  return o;
}
function sendNeedsSetup(t, c) {
  if ((t.id === 'unity' || t.id === 'godot') && !String(c.project || '').trim()) return `Choose your ${t.name} project in Send settings first.`;
  if (t.id === 'unreal' && !/^\/Game(\/|$)/.test(String(c.dest || ''))) return 'The Unreal import folder must start with /Game.';
  return '';
}
function sendSidecar(t, o, name, X) {
  const root = X.rigged ? X.bones.find(b => b.parent < 0) : null;
  return {
    fitt3d: APP_VERSION, sidecar: 1, target: t.id, file: name, format: o.fmt,
    units: o.fmt === 'glb' ? 'm' : o.units, upAxis: o.fmt === 'glb' ? 'y' : o.upAxis,
    content: o.content, garments: o.scope, pose: o.pose, avatar: S.fileName || null,
    skeleton: X.rigged ? { rigged: true, bones: X.bones.length, root: root ? root.name : null } : { rigged: false },
    meshes: X.meshes.map(m => ({ name: m.name, cage: !!m.cage, cloth: m.clothP || null })),
    created: new Date().toISOString()
  };
}
async function sendTo(id) {
  const t = sendTarget(id); if (!t || !S.charRoot || S.busy) return;
  const c = sendCfg(id), o = sendExportOpts(c);
  if (!exportStats(o).meshes) { toast(`Nothing to send with the ${t.name} settings. Check Send settings.`); return; }
  if (NATIVE) { const need = sendNeedsSetup(t, c); if (need) { toast(need); sendSettingsDialog(id); return; } }
  const dl = NATIVE ? null : await downloadsP;
  S.busy = true; status(`Sending to ${t.name}`, true); await nextFrame();
  try {
    const { name, data, X } = await buildExportFile(o);
    if (NATIVE) {
      const r = await NATIVE.send({ target: id, name, data, sidecar: sendSidecar(t, o, name, X),
        cfg: { ...t.extra, ...Object.fromEntries(Object.keys(t.extra).map(k => [k, c[k]])), tempDir: c.tempDir, replace: c.replace, fmt: o.fmt, skeletal: X.rigged } });
      if (r && r.ok) { SEND.last = id; saveSend(); status(`Sent ${name} to ${t.name}`); toast(r.message || `Sent ${name} to ${t.name}`); }
      else { status('Send failed'); toast((r && r.message) || `Could not send to ${t.name}.`); if (r && r.code === 'setup') setTimeout(() => sendSettingsDialog(id), 0); }
    } else {
      if (dl) { await dl.save({ filename: name.replace(/\.\w+$/, '') + '.zip', data: fflate.zipSync({ [name]: data }, { level: 6 }) }); }
      else browserSave(name, data, o.fmt === 'glb' ? 'model/gltf-binary' : 'application/octet-stream');
      SEND.last = id; saveSend();
      status(`Saved ${name} for ${t.name}`); toast(`Saved ${name} with the ${t.name} settings. Sending straight to ${t.name} needs the FITT3D desktop app.`);
    }
  } catch (err) {
    const code = err && err.code;
    status(code === 'declined' ? 'Save cancelled' : 'Send failed');
    if (code !== 'declined') { console.error(err); toast(`Could not send to ${t.name}. ` + (err && err.message ? err.message : '')); }
  } finally { S.busy = false; S.exporting = false; zApplyIndex(); if (typeof applyView === 'function') applyView(); }
}

/* ---------- Export arrow: quick Send to menu ---------- */
const sendIc = t => `<span class="snd-ic snd-${t.id}" aria-hidden="true">${t.mono}</span>`;
const SEND_GEAR = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="2.5"/><path d="M10 2.5v2M10 15.5v2M17.5 10h-2M4.5 10h-2M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4M15.3 15.3l-1.4-1.4M6.1 6.1 4.7 4.7"/></svg>';
function closeSendMenu() { const m = $('#sendMenu'); if (m) m.remove(); const a = $('#exportArrow'); if (a) a.setAttribute('aria-expanded', 'false'); $('#exportSplit') && $('#exportSplit').classList.remove('open'); }
function openSendMenu() {
  if (typeof closeMenuBar === 'function') closeMenuBar();
  closeSendMenu();
  const a = $('#exportArrow'); if (!a) return;
  const m = document.createElement('div'); m.className = 'mb-menu snd-menu'; m.id = 'sendMenu'; m.setAttribute('role', 'menu');
  m.innerHTML = `<button type="button" class="mb-item" role="menuitem" data-snd="export">${MICONS.export}Export file…${kbFor('file.export')}</button><hr>
    <div class="mb-head">Send to</div>
    ${SEND_TARGETS.map(t => `<button type="button" class="mb-item" role="menuitem" data-snd="${t.id}">${sendIc(t)}${t.name}${SEND.last === t.id ? '<span class="snd-last">Last</span>' : ''}${kbFor('send.' + t.id)}</button>`).join('')}
    <hr><button type="button" class="mb-item" role="menuitem" data-snd="settings">${SEND_GEAR}Send settings…</button>`;
  document.body.appendChild(m);
  const r = $('#exportSplit').getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  a.setAttribute('aria-expanded', 'true'); $('#exportSplit').classList.add('open');
  const first = m.querySelector('[data-snd]'); if (first) first.focus({ preventScroll: true });
}
$('#exportArrow').addEventListener('click', () => { if ($('#sendMenu')) closeSendMenu(); else openSendMenu(); });
document.addEventListener('pointerdown', ev => { if ($('#sendMenu') && !ev.target.closest('#sendMenu') && !ev.target.closest('#exportArrow')) closeSendMenu(); }, true);
document.addEventListener('keydown', ev => {
  const m = $('#sendMenu'); if (!m) return;
  if (ev.key === 'Escape') { ev.stopPropagation(); closeSendMenu(); $('#exportArrow').focus(); return; }
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault(); const it = [...m.querySelectorAll('[data-snd]')], i = it.indexOf(document.activeElement);
    it[(i + (ev.key === 'ArrowDown' ? 1 : -1) + it.length) % it.length].focus();
  }
}, true);
document.addEventListener('click', ev => {
  const b = ev.target.closest('#sendMenu [data-snd]'); if (!b) return;
  const v = b.dataset.snd; closeSendMenu();
  if (v === 'export') exportDialog(); else if (v === 'settings') sendSettingsDialog(); else sendTo(v);
});

/* ---------- Send settings window: the Export window, one tab per tool ---------- */
function sendSettingsDialog(tab) {
  const root = $('#modalRoot'), prev = document.activeElement;
  const W = Object.fromEntries(SEND_TARGETS.map(t => [t.id, sendCfg(t.id)]));
  let cur = sendTarget(tab) ? tab : (SEND.last || SEND_TARGETS[0].id), info = null;
  const seg = (k, opts, dis) => `<div class="mb-seg ex-seg" role="group">${opts.map(([v, l, d]) => `<button type="button" data-sx="${k}" data-v="${v}" aria-pressed="${W[cur][k] === v}"${dis || d ? ' disabled' : ''}>${l}</button>`).join('')}</div>`;
  const tog = (k, l, tip, dis) => `<label class="ex-tog${dis ? ' off' : ''}"><input type="checkbox" data-sxc="${k}"${W[cur][k] ? ' checked' : ''}${dis ? ' disabled' : ''}><span>${l}</span>${tip ? `<span class="tip" tabindex="0" role="button" data-tip="${esc(tip)}" aria-label="About ${l}">?</span>` : ''}</label>`;
  const dd = (k, opts, dis) => `<select class="clip-sel ex-dd" data-sxs="${k}"${dis ? ' disabled' : ''}>${opts.map(([v, l, d]) => `<option value="${v}"${W[cur][k] === v ? ' selected' : ''}${d ? ' disabled' : ''}>${l}</option>`).join('')}</select>`;
  const txt = (k, label, ph, browse) => `<span class="ex-l">${label}</span><div class="snd-path"><input class="snd-inp" type="text" data-sxt="${k}" value="${esc(W[cur][k] ?? '')}" placeholder="${esc(ph || '')}" aria-label="${label}" spellcheck="false">${browse && NATIVE ? `<button class="btn small" type="button" data-sxb="${k}" data-kind="${browse}">Browse…</button>` : ''}</div>`;
  const draw = () => {
    const t = sendTarget(cur), c = W[cur], noRig = !S.skeleton, sel = S.selected && S.equipped.has(S.selected), glb = c.fmt === 'glb';
    const o = sendExportOpts(c);
    $('#sxTabs').innerHTML = SEND_TARGETS.map(x => `<button type="button" role="tab" data-sxtab="${x.id}" aria-selected="${x.id === cur}">${x.name}</button>`).join('');
    const where = {
      blender: txt('program', 'Blender', info && info.blender ? 'Found: ' + info.blender : 'Path to blender.exe', 'program') + '',
      maya: `<span class="ex-l">Command port</span><input class="snd-inp snd-num" type="number" min="1" max="65535" data-sxt="port" value="${esc(c.port)}" aria-label="Command port">`,
      unreal: txt('dest', 'Import into', '/Game/Fitt3d'),
      unity: txt('project', 'Unity project', 'Choose the project folder', 'folder') + txt('folder', 'Into folder', 'Assets/Fitt3d'),
      godot: txt('project', 'Godot project', 'Choose the project folder', 'folder') + txt('folder', 'Into folder', 'fitt3d')
    }[cur];
    const temp = ['blender', 'maya', 'unreal'].includes(cur) ? txt('tempDir', 'Temp folder', info && info.tempDir ? info.tempDir : 'FITT3D send folder', 'folder') : '';
    const extraTogs = {
      blender: tog('emptyScene', 'Start in an empty scene', 'Removes the default cube, camera and light from the new Blender scene before the import.'),
      unreal: tog('openAfter', 'Open the asset after import')
    }[cur] || '';
    const hint = {
      maya: `In Maya, open the port once per session: in the Script Editor (MEL) run <code>commandPort -n ":${esc(c.port)}";</code>`,
      unreal: 'Needs the Python Editor Script Plugin and Project Settings › Python › Enable Remote Execution in the open project.',
      blender: 'Starts Blender and imports the file into a new scene.',
      unity: 'Unity imports the file when you switch back to it.',
      godot: 'Godot imports the file when you switch back to it.'
    }[cur];
    $('#sxBody').innerHTML = `
      ${NATIVE ? '' : '<p class="note snd-warn">Sending straight to a tool needs the FITT3D desktop app. Here Send to saves the file with these settings instead.</p>'}
      <div class="ex-grid">
        <span class="ex-l">Format</span>${seg('fmt', [['glb', 'GLB', t.fbxOnly], ['fbx', 'FBX']])}
        <span class="ex-l">Content</span>${dd('content', [['dressed', 'Full Model'], ['avatar', 'Avatar Only'], ['garments', 'Garment Only']])}
        <span class="ex-l">Garments</span>${dd('scope', [['all', 'All'], ['visible', 'Visible'], ['selected', 'Selected Layer', !sel]], c.content === 'avatar')}
        <span class="ex-l">Skeleton</span>${dd('rig', [['rigged', 'Rigged', noRig], ['static', 'Static']])}
        <span class="ex-l">${o.rig === 'rigged' ? 'Default pose' : 'Baked pose'}</span>${dd('pose', EXPORT_POSES, noRig)}
        <span class="ex-l">Units</span>${seg('units', [['m', 'm'], ['cm', 'cm']], glb)}
        <span class="ex-l">Up axis</span>${seg('upAxis', [['y', 'Y up'], ['z', 'Z up']], glb)}
      </div>
      ${glb ? '<p class="note snd-note">GLB is always in metres with Y up. The tool converts it on import.</p>' : ''}
      <div class="ex-togs">
        ${tog('maps', 'Embed maps')}
        ${tog('anims', 'Include animation clips', 'Clips loaded from the avatar file. Rigged GLB only.', o.rig !== 'rigged' || c.fmt !== 'glb' || !(S.clips || []).length)}
        ${tog('cage', 'Include cages', "Adds each garment's low-poly cage as an extra mesh.")}
        ${tog('cutZones', 'Remove hidden zones', 'Leaves out the avatar zones hidden under Body zones. Off: the whole avatar is sent.', c.content === 'garments' || !zHiddenCount())}
        ${SETTINGS.exp.clothSim ? tog('clothMask', 'Cloth mask', "Writes each garment's cloth mask into its vertex colours and the cloth settings as properties of the mesh.") : ''}
        ${tog('flipUV', 'Flip UVs vertically', "UVs are converted to each format's convention automatically. Tick this only if textures still come out upside down.")}
      </div>
      <div class="snd-sec">Where it goes</div>
      <div class="ex-grid">${where}${temp}</div>
      <div class="ex-togs snd-togs2">${extraTogs}${tog('replace', 'Replace if it exists', 'Off: a new copy is added with a number at the end of its name.')}</div>
      ${hint ? `<p class="note snd-note">${hint}</p>` : ''}`;
  };
  root.innerHTML = `<div class="overlay" id="sxOverlay"><div class="window export-win snd-win" role="dialog" aria-modal="true" aria-label="Send settings">
    <div class="win-head"><h3>Send settings</h3><button class="icon-btn ghost" type="button" id="sxX" aria-label="Close">${MIc('<path d="M5 5l10 10M15 5 5 15"/>')}</button></div>
    <div class="win-tabs" role="tablist" id="sxTabs"></div>
    <div class="win-body" id="sxBody"></div>
    <div class="row ex-btns"><button class="link-btn snd-reset" type="button" id="sxReset">Reset to defaults</button><button class="btn" type="button" id="sxNo">Cancel</button><button class="btn primary" type="button" id="sxYes">Save</button></div></div></div>`;
  draw();
  if (NATIVE && typeof NATIVE.info === 'function') NATIVE.info().then(r => { info = r || null; if ($('#sxBody')) draw(); }).catch(() => {});
  const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', key, true); try { prev && prev.focus(); } catch (e) { /* ok */ } };
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', key, true);
  $('#sxTabs').addEventListener('click', ev => { const b = ev.target.closest('[data-sxtab]'); if (!b) return; cur = b.dataset.sxtab; draw(); });
  $('#sxBody').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-sx]'); if (b && !b.disabled) { W[cur][b.dataset.sx] = b.dataset.v; draw(); return; }
    const br = ev.target.closest('[data-sxb]');
    if (br && NATIVE && typeof NATIVE.pick === 'function') {
      const k = br.dataset.sxb, p = await NATIVE.pick({ kind: br.dataset.kind, current: W[cur][k] || '', title: k === 'program' ? 'Choose blender.exe' : 'Choose a folder' }).catch(() => null);
      if (p) { W[cur][k] = p; draw(); }
    }
  });
  $('#sxBody').addEventListener('change', ev => {
    const c = ev.target.closest('[data-sxc]'); if (c) { W[cur][c.dataset.sxc] = c.checked; draw(); return; }
    const d = ev.target.closest('[data-sxs]'); if (d) { W[cur][d.dataset.sxs] = d.value; draw(); }
  });
  $('#sxBody').addEventListener('input', ev => {
    const i = ev.target.closest('[data-sxt]'); if (!i) return;
    W[cur][i.dataset.sxt] = i.type === 'number' ? (parseInt(i.value, 10) || 0) : i.value;
  });
  $('#sxReset').onclick = () => { W[cur] = sendDefaults(sendTarget(cur)); if (sendTarget(cur).fbxOnly) W[cur].fmt = 'fbx'; draw(); };
  $('#sxNo').onclick = close; $('#sxX').onclick = close;
  $('#sxOverlay').addEventListener('pointerdown', e => { if (e.target.id === 'sxOverlay') close(); });
  $('#sxYes').onclick = () => {
    SEND_TARGETS.forEach(t => {
      const c = W[t.id], keep = {};
      [...SEND_EXPORT_KEYS, 'tempDir', 'replace', ...Object.keys(t.extra)].forEach(k => { keep[k] = typeof c[k] === 'string' ? c[k].trim() : c[k]; });
      if (t.id === 'maya') keep.port = Math.min(65535, Math.max(1, parseInt(keep.port, 10) || 7001));
      SEND.t[t.id] = keep;
    });
    saveSend(); close(); toast('Send settings saved');
  };
  $('#sxYes').focus();
}
