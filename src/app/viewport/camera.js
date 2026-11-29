/* ---------- camera: gizmo, home, settings, orbit modes ---------- */
const gz = { pts: [] };
function drawGizmo() {
  const c = $('#gizmo'), g = c.getContext('2d'), W = c.width, C = W / 2, R = W * 0.33;
  g.clearRect(0, 0, W, W);
  const q = camera.quaternion.clone().invert(), pts = [];
  for (const [n, v, col] of [['X', [1, 0, 0], '#ff5c7a'], ['Y', [0, 1, 0], '#56d49a'], ['Z', [0, 0, 1], '#5c9dff']])
    for (const s of [1, -1]) { const p = new T.Vector3(...v).multiplyScalar(s).applyQuaternion(q); pts.push({ n, s, col, v, x: C + p.x * R, y: C - p.y * R, z: p.z }); }
  pts.sort((a, b) => a.z - b.z);
  for (const p of pts) {
    if (p.s > 0) { g.strokeStyle = p.col; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(C, C); g.lineTo(p.x, p.y); g.stroke(); }
    g.beginPath(); g.arc(p.x, p.y, p.s > 0 ? 17 : 12, 0, Math.PI * 2);
    g.fillStyle = p.s > 0 ? p.col : 'rgba(40,44,51,.9)'; g.fill();
    if (p.s < 0) { g.strokeStyle = p.col; g.lineWidth = 3; g.stroke(); }
    if (p.s > 0) { g.fillStyle = '#16181c'; g.font = '600 18px Outfit, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.n, p.x, p.y + 1); }
  }
  gz.pts = pts;
}
$('#gizmo').addEventListener('click', ev => {
  const c = $('#gizmo'), r = c.getBoundingClientRect(), x = (ev.clientX - r.left) * c.width / r.width, y = (ev.clientY - r.top) * c.height / r.height;
  let best = null, bd = 30 * 30;
  for (const p of gz.pts) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = p; } }
  if (!best) return;
  const dist = camera.position.distanceTo(controls.target), dir = new T.Vector3(...best.v).multiplyScalar(best.s);
  if (best.n === 'Y') dir.z += 0.0015;
  camera.position.copy(controls.target).addScaledVector(dir.normalize(), dist); controls.update(); scheduleSave();
});
function charHeight() { return S.isMannequin ? S.params.height / 100 : (S.charH || 1.75); }
$('#homeBtn').addEventListener('click', () => { frameCamera(charHeight()); scheduleSave(); });
const ORBIT_HINT = {
  default: 'Left drag orbits, right drag pans, wheel zooms.',
  maya: 'Alt + left orbits, Alt + middle pans, Alt + right or wheel zooms.',
  blender: 'Middle drag orbits, Shift + middle pans, wheel zooms.'
};
function setOrbit(mode) {
  VIEW.orbit = mode;
  const M = T.MOUSE;
  controls.mouseButtons = mode === 'maya' ? { LEFT: M.ROTATE, MIDDLE: M.PAN, RIGHT: M.DOLLY }
    : mode === 'blender' ? { LEFT: -1, MIDDLE: M.ROTATE, RIGHT: -1 } : { LEFT: M.ROTATE, MIDDLE: M.DOLLY, RIGHT: M.PAN };
  document.querySelectorAll('[data-orbit]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.orbit === mode)));
  $('#orbitHint').textContent = ORBIT_HINT[mode];
}
stage.addEventListener('pointerdown', ev => { if (ev.target === canvas && VIEW.orbit === 'maya' && !ev.altKey) controls.enabled = false; }, true);
stage.addEventListener('contextmenu', ev => { if (ev.target === canvas) ev.preventDefault(); });
function setCam({ fov, min, max }) {
  if (fov) { VIEW.fov = fov; camera.fov = fov; camera.updateProjectionMatrix(); }
  if (min) { VIEW.min = min; controls.minDistance = min; }
  if (max) { VIEW.max = max; controls.maxDistance = max; }
  $('#camFov').value = VIEW.fov; $('#camFovOut').textContent = VIEW.fov + '°';
  $('#camMin').value = VIEW.min; $('#camMinOut').textContent = VIEW.min.toFixed(1) + ' m';
  $('#camMax').value = VIEW.max; $('#camMaxOut').textContent = VIEW.max.toFixed(1) + ' m';
}
function syncWireCols() { $('#wireCol').value = VIEW.wireColor || '#404040'; $('#wireShCol').value = VIEW.wireShadedColor || '#404040'; }
$('#wireCol').addEventListener('input', ev => { VIEW.wireColor = ev.target.value; applyView(); scheduleSave(); });
$('#wireShCol').addEventListener('input', ev => { VIEW.wireShadedColor = ev.target.value; applyView(); scheduleSave(); });
$('#wireColReset').addEventListener('click', () => { VIEW.wireColor = VIEW.wireShadedColor = '#404040'; syncWireCols(); applyView(); scheduleSave(); });
function setBg(c) { VIEW.bg = c; stage.style.background = c; $('#bgPick').value = c; }
$('#camMenuBtn').addEventListener('click', ev => { const m = $('#camMenu'), open = m.hidden; m.hidden = !open; ev.currentTarget.setAttribute('aria-expanded', String(open)); });
document.addEventListener('pointerdown', ev => { if (!ev.target.closest('#camMenu') && !ev.target.closest('#camMenuBtn')) { $('#camMenu').hidden = true; $('#camMenuBtn').setAttribute('aria-expanded', 'false'); } });
$('#orbitSeg').addEventListener('click', ev => { const b = ev.target.closest('[data-orbit]'); if (b) { setOrbit(b.dataset.orbit); scheduleSave(); } });
$('#camFov').addEventListener('input', ev => { setCam({ fov: +ev.target.value }); scheduleSave(); });
$('#camMin').addEventListener('input', ev => { const v = Math.min(+ev.target.value, VIEW.max - 0.5); setCam({ min: v }); scheduleSave(); });
$('#camMax').addEventListener('input', ev => { const v = Math.max(+ev.target.value, VIEW.min + 0.5); setCam({ max: v }); scheduleSave(); });
$('#bgRow').addEventListener('click', ev => { const b = ev.target.closest('[data-bg]'); if (b) { setBg(b.dataset.bg); scheduleSave(); } });
$('#bgPick').addEventListener('input', ev => { setBg(ev.target.value); scheduleSave(); });
controls.addEventListener('end', () => scheduleSave());

