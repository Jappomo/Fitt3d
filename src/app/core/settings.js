/* ---------- app version + user settings (per browser, localStorage) ---------- */
const APP_VERSION = '0.1.9';
const SETTINGS_DEFAULT = { autosave: { on: true, every: 0 }, render: { aa: true, cap: 0 }, exp: { autoRig: false, liquidCage: false, clothSim: false, retarget: false, rustCore: false, autoPlace: false, wrinkles: false }, keys: {} };
const SETTINGS = (() => {
  let s = null; try { s = JSON.parse(localStorage.getItem('fitt3d.settings') || 'null'); } catch (e) { /* private mode */ }
  const d = JSON.parse(JSON.stringify(SETTINGS_DEFAULT));
  if (s && typeof s === 'object') { Object.assign(d.autosave, s.autosave || {}); Object.assign(d.render, s.render || {}); Object.assign(d.exp, s.exp || {}); d.keys = (s.keys && typeof s.keys === 'object') ? s.keys : {}; d.keysV = s.keysV || 0; }
  return d;
})();
/* remembered open / closed state of every collapsible panel, kept per browser and independent of the autosaved session */
const UIMEM = (() => { let m = {}; try { m = JSON.parse(localStorage.getItem('fitt3d.ui') || '{}') || {}; } catch (e) { /* ok */ }
  return { get: (k, d) => (k in m ? m[k] : d), set: (k, v) => { m[k] = v; if (typeof WIPED !== 'undefined' && WIPED) return; try { localStorage.setItem('fitt3d.ui', JSON.stringify(m)); } catch (e) { /* ok */ } } }; })();
let WIPED = false;   // set by Settings > Delete browser data: nothing is written again until the page reloads
let GL = null;      // garment lattice edit session (glatt.js)
function saveSettings() { if (WIPED) return; try { localStorage.setItem('fitt3d.settings', JSON.stringify(SETTINGS)); } catch (e) { /* ok */ } }

