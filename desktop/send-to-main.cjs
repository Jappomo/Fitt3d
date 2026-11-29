// FITT3D desktop: Send to (Electron main process).
// The page (src/app/export/send-to.js) builds the file and calls window.fitt3dNative.send(...); preload.js forwards it
// here over IPC. This file gets the file into the tool:
//   Blender        starts Blender with a short Python import script
//   Maya           sends a MEL import command to Maya's command port (commandPort -n ":7001"; in Maya)
//   Unreal Engine  Python remote execution (UDP 239.0.0.1:6766 discovery, then a TCP command connection)
//   Unity, Godot   writes the file into the project folder; the editor imports it when it gets focus
// Hook-up in the shell (main.js), once:  require('./send-to-main.cjs').register({ getWindow: () => win });
// and paste the few lines of send-to-preload.js into preload.js (sandboxed preloads cannot require local files).
'use strict';
const { ipcMain, dialog, app } = require('electron');
const fs = require('fs'), path = require('path'), net = require('net'), dgram = require('dgram'), crypto = require('crypto');
const { spawn } = require('child_process');

const NAMES = { blender: 'Blender', maya: 'Maya', unreal: 'Unreal Engine', unity: 'Unity', godot: 'Godot' };
const fail = (message, code) => ({ ok: false, message, code: code || 'error' });
const safeName = n => (String(n || 'fitt3d').replace(/[^\w.-]+/g, '_').replace(/^\.+/, '').slice(0, 120) || 'fitt3d');
const defaultTemp = () => path.join(app.getPath('userData'), 'send');

function uniquePath(dir, name, replace) {
  let p = path.join(dir, name);
  if (replace || !fs.existsSync(p)) return p;
  const ext = path.extname(name), base = name.slice(0, name.length - ext.length);
  for (let i = 2; i < 10000; i++) { p = path.join(dir, `${base}_${i}${ext}`); if (!fs.existsSync(p)) return p; }
  return p;
}
// the model file and its <name>.fitt3d.json sidecar
function writeOut(dir, name, data, sidecar, replace) {
  fs.mkdirSync(dir, { recursive: true });
  const file = uniquePath(dir, safeName(name), replace);
  fs.writeFileSync(file, Buffer.from(data));
  if (sidecar) fs.writeFileSync(file.replace(/\.[^.\\/]+$/, '') + '.fitt3d.json', JSON.stringify({ ...sidecar, file: path.basename(file) }, null, 2));
  return file;
}
function tempDir(cfg) { return cfg.tempDir && String(cfg.tempDir).trim() ? String(cfg.tempDir).trim() : defaultTemp(); }

/* ---------- Blender ---------- */
const verNum = v => String(v || '0').split('.').map(n => parseInt(n, 10) || 0).reduce((a, n, i) => a + n / Math.pow(1000, i), 0);
function findBlender(custom) {
  if (custom && fs.existsSync(custom)) return custom;
  if (process.platform === 'win32') {
    let best = null;
    for (const pf of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean)) {
      const root = path.join(pf, 'Blender Foundation'); let dirs = [];
      try { dirs = fs.readdirSync(root); } catch (e) { continue; }
      for (const d of dirs) {
        const exe = path.join(root, d, 'blender.exe');
        if (fs.existsSync(exe)) { const v = verNum((d.match(/\d+(\.\d+)*/) || ['0'])[0]); if (!best || v > best.v) best = { exe, v }; }
      }
    }
    const steam = path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam', 'steamapps', 'common', 'Blender', 'blender.exe');
    if (!best && fs.existsSync(steam)) best = { exe: steam };
    return best ? best.exe : null;
  }
  if (process.platform === 'darwin') { const p = '/Applications/Blender.app/Contents/MacOS/Blender'; return fs.existsSync(p) ? p : null; }
  for (const d of (process.env.PATH || '').split(path.delimiter)) { const p = path.join(d, 'blender'); if (d && fs.existsSync(p)) return p; }
  return null;
}
function blenderScript(file, cfg) {
  const f = JSON.stringify(file);   // a JSON string is a valid Python string literal
  return [
    'import bpy',
    cfg.emptyScene ? 'if not bpy.data.filepath:\n    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)' : '',
    /\.fbx$/i.test(file) ? `bpy.ops.import_scene.fbx(filepath=${f})` : `bpy.ops.import_scene.gltf(filepath=${f})`
  ].filter(Boolean).join('\n');
}
function sendBlender(file, cfg) {
  const exe = findBlender(cfg.program);
  if (!exe) return Promise.resolve(fail('Blender was not found. Choose blender.exe in Send settings.', 'setup'));
  return new Promise(res => {
    let child;
    try { child = spawn(exe, ['--python-expr', blenderScript(file, cfg)], { detached: true, stdio: 'ignore', windowsHide: false }); }
    catch (e) { res(fail('Could not start Blender: ' + e.message, 'setup')); return; }
    child.once('error', e => res(fail('Could not start Blender: ' + e.message, 'setup')));
    child.once('spawn', () => { child.unref(); res({ ok: true, message: `Opening ${path.basename(file)} in Blender`, path: file }); });
  });
}

/* ---------- Maya: command port ---------- */
const melStr = s => '"' + String(s).replace(/\\/g, '/').replace(/"/g, '\\"') + '"';
function mayaCommand(file) {
  return `catchQuiet(\`loadPlugin -quiet "fbxmaya"\`); file -import -type "FBX" -ignoreVersion -mergeNamespacesOnClash false ${melStr(file)};\n`;
}
function sendMaya(file, cfg) {
  const port = parseInt(cfg.port, 10) || 7001;
  return new Promise(res => {
    const sock = net.createConnection({ host: '127.0.0.1', port });
    let done = false, reply = '', sent = false;
    const end = r => { if (done) return; done = true; clearTimeout(t); try { sock.destroy(); } catch (e) { /* ok */ } res(r); };
    // a big import can keep Maya busy past the timeout: once the command went out, that still counts as sent
    const t = setTimeout(() => end(sent ? { ok: true, message: `Sent ${path.basename(file)} to Maya`, path: file } : fail('Maya did not answer on port ' + port + '.', 'setup')), 8000);
    sock.once('connect', () => { sock.write(mayaCommand(file)); sent = true; });
    sock.on('data', d => { reply += d.toString('utf8'); if (/error/i.test(reply)) end(fail('Maya could not import the file: ' + reply.trim().slice(0, 200))); else end({ ok: true, message: `Sent ${path.basename(file)} to Maya`, path: file }); });
    sock.once('error', e => end(fail(e.code === 'ECONNREFUSED'
      ? `Maya is not listening on port ${port}. In Maya's Script Editor (MEL) run: commandPort -n ":${port}";`
      : 'Could not reach Maya: ' + e.message, 'setup')));
  });
}

/* ---------- Unreal Engine: Python remote execution ---------- */
// Protocol of Unreal's PythonScriptPlugin (remote_execution.py): JSON messages {version:1, magic:'ue_py', type, source, dest?, data?}.
// UDP multicast: we 'ping', the editor answers 'pong'; we send 'open_connection' with our TCP endpoint, the editor
// connects, we send 'command' and read 'command_result', then 'close_connection' on UDP.
const UE = { group: '239.0.0.1', port: 6766, version: 1, magic: 'ue_py' };
function unrealRun(code, { timeout = 15000, findTimeout = 3500 } = {}) {
  return new Promise((resolve, reject) => {
    const me = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
    const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    let server = null, remote = null, done = false, pinger = 0, tFind = 0, tAll = 0;
    const msg = (type, dest, data) => Buffer.from(JSON.stringify({ version: UE.version, magic: UE.magic, type, source: me, ...(dest ? { dest } : {}), ...(data ? { data } : {}) }));
    const sendUdp = buf => { for (const iface of ['127.0.0.1', '0.0.0.0']) { try { udp.setMulticastInterface(iface); udp.send(buf, UE.port, UE.group); } catch (e) { /* that interface is not there */ } } };
    const finish = (err, val) => {
      if (done) return; done = true; clearInterval(pinger); clearTimeout(tFind); clearTimeout(tAll);
      if (remote) { try { sendUdp(msg('close_connection', remote)); } catch (e) { /* ok */ } }
      setTimeout(() => { try { udp.close(); } catch (e) { /* ok */ } try { server && server.close(); } catch (e) { /* ok */ } }, 50);
      err ? reject(err) : resolve(val);
    };
    udp.on('error', e => finish(e));
    udp.on('message', buf => {
      let m; try { m = JSON.parse(buf.toString('utf8')); } catch (e) { return; }
      if (!m || m.magic !== UE.magic || m.source === me || m.type !== 'pong' || remote) return;
      if (m.dest && m.dest !== me) return;
      remote = m.source; clearInterval(pinger); clearTimeout(tFind); openCommand();
    });
    function openCommand() {
      server = net.createServer(c => {
        let acc = '';
        c.on('data', d => {
          acc += d.toString('utf8'); let m; try { m = JSON.parse(acc); } catch (e) { return; }
          acc = '';
          if (m.type === 'command_result') { try { c.end(); } catch (e) { /* ok */ } finish(null, m.data || {}); }
        });
        c.on('error', e => finish(e));
        c.write(msg('command', remote, { command: code, unattended: true, exec_mode: 'ExecuteFile' }));
      });
      server.on('error', e => finish(e));
      server.listen(0, '127.0.0.1', () => { const { port } = server.address(); sendUdp(msg('open_connection', remote, { command_ip: '127.0.0.1', command_port: port })); });
    }
    udp.bind(UE.port, '0.0.0.0', () => {
      try { udp.setMulticastLoopback(true); udp.setMulticastTTL(0); } catch (e) { /* ok */ }
      for (const iface of ['127.0.0.1', undefined]) { try { iface ? udp.addMembership(UE.group, iface) : udp.addMembership(UE.group); } catch (e) { /* already a member */ } }
      sendUdp(msg('ping')); pinger = setInterval(() => sendUdp(msg('ping')), 500);
      tFind = setTimeout(() => finish(Object.assign(new Error('No open Unreal Editor answered.'), { code: 'NOUE' })), findTimeout);
      tAll = setTimeout(() => finish(new Error('Unreal Engine did not finish the import in time.')), timeout);
    });
  });
}
function unrealScript(file, cfg) {
  const py = v => JSON.stringify(v), skel = !!cfg.skeletal, fbx = /\.fbx$/i.test(file);
  return [
    'import unreal',
    'task = unreal.AssetImportTask()',
    `task.filename = ${py(file)}`,
    `task.destination_path = ${py(cfg.dest || '/Game/Fitt3d')}`,
    'task.automated = True',
    'task.save = True',
    `task.replace_existing = ${cfg.replace ? 'True' : 'False'}`,
    ...(fbx ? [
      'ui = unreal.FbxImportUI()',
      'ui.import_mesh = True',
      'ui.import_materials = True',
      'ui.import_textures = True',
      'ui.import_animations = False',
      `ui.import_as_skeletal = ${skel ? 'True' : 'False'}`,
      `ui.mesh_type_to_import = unreal.FBXImportType.${skel ? 'FBXIT_SKELETAL_MESH' : 'FBXIT_STATIC_MESH'}`,
      ...(skel ? [] : ['ui.static_mesh_import_data.combine_meshes = True']),
      'task.options = ui'
    ] : []),
    'unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])',
    'paths = list(task.imported_object_paths)',
    "print('FITT3D_IMPORTED ' + ';'.join(paths))",
    ...(cfg.openAfter ? [
      'assets = [a for a in (unreal.load_asset(p) for p in paths) if a]',
      'if assets: unreal.get_editor_subsystem(unreal.AssetEditorSubsystem).open_editor_for_assets(assets)'
    ] : [])
  ].join('\n');
}
async function sendUnreal(file, cfg) {
  if (!/^\/Game(\/|$)/.test(String(cfg.dest || '/Game/Fitt3d'))) return fail('The Unreal import folder must start with /Game.', 'setup');
  try {
    const r = await unrealRun(unrealScript(file, cfg));
    const out = (r.output || []).map(o => o.output).join('\n'), m = out.match(/FITT3D_IMPORTED ([^\n]*)/);
    if (r.success === false) return fail('Unreal Engine could not import the file: ' + String(r.result || out).trim().slice(0, 240));
    const n = m && m[1] ? m[1].split(';').filter(Boolean).length : 0;
    if (!n) return fail('Unreal Engine imported nothing from ' + path.basename(file) + '. ' + out.trim().slice(0, 200));
    return { ok: true, message: `Imported ${path.basename(file)} into ${cfg.dest || '/Game/Fitt3d'} (${n} asset${n === 1 ? '' : 's'})`, path: file };
  } catch (e) {
    if (e.code === 'NOUE') return fail('No open Unreal Editor answered. Turn on Project Settings › Python › Enable Remote Execution (Python Editor Script Plugin) and keep the editor open.', 'setup');
    return fail('Could not reach Unreal Engine: ' + e.message);
  }
}

/* ---------- Unity and Godot: into the project folder ---------- */
function projectFolder(kind, cfg) {
  const proj = String(cfg.project || '').trim(), sub = String(cfg.folder || '').trim().replace(/^[\\/]+/, '');
  if (!proj) return { err: `Choose your ${NAMES[kind]} project in Send settings first.` };
  if (kind === 'unity' && !fs.existsSync(path.join(proj, 'Assets'))) return { err: 'That folder is not a Unity project: it has no Assets folder.' };
  if (kind === 'godot' && !fs.existsSync(path.join(proj, 'project.godot'))) return { err: 'That folder is not a Godot project: it has no project.godot file.' };
  let dir = path.resolve(proj, sub || (kind === 'unity' ? 'Assets' : '.'));
  if (kind === 'unity' && !(dir + path.sep).startsWith(path.resolve(proj, 'Assets') + path.sep)) dir = path.resolve(proj, 'Assets', sub);
  if (!(dir + path.sep).startsWith(path.resolve(proj) + path.sep)) return { err: 'The folder must be inside the project.' };
  return { dir };
}

/* ---------- IPC ---------- */
async function send(p) {
  const cfg = p.cfg || {}, kind = p.target;
  if (!NAMES[kind]) return fail('Unknown tool.');
  if (!p.data || !p.name) return fail('Nothing to send.');
  try {
    if (kind === 'unity' || kind === 'godot') {
      const r = projectFolder(kind, cfg); if (r.err) return fail(r.err, 'setup');
      const file = writeOut(r.dir, p.name, p.data, p.sidecar, cfg.replace !== false);
      return { ok: true, message: `Saved ${path.basename(file)} into your ${NAMES[kind]} project. It imports when you switch to ${NAMES[kind]}.`, path: file };
    }
    const file = writeOut(tempDir(cfg), p.name, p.data, p.sidecar, cfg.replace !== false);
    if (kind === 'blender') return await sendBlender(file, cfg);
    if (kind === 'maya') return await sendMaya(file, cfg);
    return await sendUnreal(file, cfg);
  } catch (e) { return fail(`Could not send to ${NAMES[kind]}: ${e.message}`); }
}
function register({ getWindow } = {}) {
  ipcMain.handle('fitt3d:send', (e, p) => send(p || {}));
  ipcMain.handle('fitt3d:send-info', () => ({ blender: findBlender(''), tempDir: defaultTemp() }));
  ipcMain.handle('fitt3d:pick', async (e, o) => {
    const win = getWindow ? getWindow() : null, kind = o && o.kind;
    const opts = { title: (o && o.title) || 'Choose', defaultPath: (o && o.current) || undefined,
      properties: kind === 'folder' ? ['openDirectory', 'createDirectory'] : ['openFile'],
      filters: kind === 'program' && process.platform === 'win32' ? [{ name: 'Programs', extensions: ['exe'] }] : undefined };
    const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
    return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
  });
}

module.exports = { register, send, findBlender, blenderScript, mayaCommand, unrealScript, unrealRun, projectFolder, writeOut };
