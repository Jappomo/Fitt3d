/* ---------- session: save as you work, restore on load ---------- */
let saveT = 0;
let sessionDirty = false;
function scheduleSave() {
  if (S.restoring) return;
  if (typeof recordHistory === 'function') recordHistory();
  if (!SETTINGS.autosave.on) return;
  if (SETTINGS.autosave.every) { sessionDirty = true; return; }
  clearTimeout(saveT); saveT = setTimeout(saveSession, 700);
}
setInterval(() => { if (SETTINGS.autosave.on && SETTINGS.autosave.every && sessionDirty && Date.now() - (S.lastAuto || 0) >= SETTINGS.autosave.every * 1000) { sessionDirty = false; S.lastAuto = Date.now(); saveSession(); } }, 5000);
function sessionState() {
  return { v: 7, avatar: S.isDefault ? 'default' : S.isMannequin ? 'mannequin' : 'imported',
    equipped: (S.layerOrder || []).filter(id => S.customLib.has(id)), selected: S.selected,
    hidden: (S.layerOrder || []).filter(id => S.equipped.get(id) && S.equipped.get(id).hidden),
    pose: String(S.pose).startsWith('clip:') ? 'rest' : S.pose,
    cam: { p: camera.position.toArray(), t: controls.target.toArray() }, view: { ...VIEW },
    ui: { left: $('#work').classList.contains('left-collapsed'), closed: [...document.querySelectorAll('.card-sec.closed')].map(x => x.id) } };
}
function saveSession() { if (WIPED || S.restoring || typeof DB === 'undefined') return; DB.putMeta('session', sessionState()); }
try { const hot = window.claude && window.claude.hot; if (hot && typeof hot.snapshot === 'function') hot.snapshot(() => sessionState()); } catch (e) { /* optional */ }
addEventListener('pagehide', () => { if (SETTINGS.autosave.on) saveSession(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && SETTINGS.autosave.on) saveSession(); });
function applySavedUi(s) {
  if (s.view) Object.assign(VIEW, s.view);
  if (s.view && s.view.gTex === undefined) { // session from before the garment/avatar menus
    VIEW.avatarShade = false; VIEW.gWire = !!s.view.wire; VIEW.gWireShaded = !!s.view.wireShaded; VIEW.gShow = true; VIEW.gTex = true; VIEW.aTex = true; }
  delete VIEW.wire; delete VIEW.wireShaded;
  VIEW.wireColor = VIEW.wireColor || '#404040'; VIEW.wireShadedColor = VIEW.wireShadedColor || '#404040'; syncWireCols();
  setOrbit(VIEW.orbit || 'default'); setCam({ fov: VIEW.fov, min: VIEW.min, max: VIEW.max }); setBg(VIEW.bg || '#2a2e35');
  if (s.ui) { $('#work').classList.toggle('left-collapsed', !!s.ui.left);
    document.querySelectorAll('.card-sec').forEach(sec => { const c = (s.ui.closed || []).includes(sec.id); sec.classList.toggle('closed', c); const tg = sec.querySelector('.sec-toggle'); if (tg) tg.setAttribute('aria-expanded', String(!c)); }); }
  renderVTools();
}
function hotData() {
  return new Promise(res => {
    let done = false; const fin = d => { if (!done) { done = true; res(d || null); } };
    try { const hot = window.claude && window.claude.hot;
      if (hot && typeof hot.ready === 'function') hot.ready(d => fin(d)); else fin(hot && hot.data); } catch (e) { fin(null); }
    setTimeout(() => fin(null), 1200);
  });
}
