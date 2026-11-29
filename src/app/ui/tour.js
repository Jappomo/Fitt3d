/* ================= First-run tutorial ================= */
const TOUR_KEY = 'fitt3d.tourDone';
const TOUR = [
  { t: 'Welcome to FITT3D', b: 'A quick tour of the main areas. It takes about a minute. You can restart it any time from Info.' },
  { sel: '.panel.wardrobe', t: 'Wardrobe', b: 'Your garment and accessory library, grouped by type. Click an item to put it on or take it off. The three dots on an item let you rename, re-categorise or delete it.' },
  { sel: '.mb-btn[data-menu="file"]', t: 'Import', b: 'File > Import brings in a garment or an avatar (.glb, .gltf, .fbx or .obj). A garment opens in Adjust fit and pose, where you place it on the body and build its cage. Choose Import as accessory there for belts, bags and other solid pieces.' },
  { sel: '#stage', t: 'Viewport', b: 'Drag to orbit, right drag to pan, scroll to zoom. Click a garment on the avatar to select it.', place: 'inside' },
  { sel: '#vtools', t: 'View tools', b: 'Hover an icon for its options: avatar and garment visibility, wireframe and X-ray, shading, and the pose or animation.' },
  { sel: '#avatarSec', t: 'Avatar', b: 'Measurements with a tape tool, Map binding for custom skeletons, and textures for the avatar. Import your own avatar from the top bar.' },
  { sel: '#layersSec', t: 'Layers', b: 'The stacking order from skin outward. Select a layer and use Move to push it out or in. The forces icon sets how it receives and casts push from other garments.' },
  { sel: '#garmentSec', t: 'Garment options', b: 'Options for the selected garment: Adjust fit and pose, Sculpt, Layer transition and Layer forces. Accessories add the deform mask, lattice and Parent to joint.' },
  { sel: '#exportBtn', t: 'Export', b: 'Export the dressed avatar, the avatar alone or just the garments, as GLB or FBX, rigged or static, in the pose you choose. Also under File > Export. The arrow next to it sends the file straight to Blender, Maya, Unreal Engine, Unity or Godot.' },
  { sel: '#menubar', t: 'Menu', b: 'Save and open projects as .ft3d, undo and redo, autosave and viewport settings, keyboard shortcuts, and patch notes. That is it, have fun fitting.' }
];
let tourI = -1;
function tourDone() { try { return localStorage.getItem(TOUR_KEY) === '1'; } catch (e) { return true; } }
function maybeStartTour() { if (!tourDone()) startTour(); }
function startTour() {
  endTour(false); closeMenuBar();
  const root = document.createElement('div'); root.id = 'tour'; root.className = 'tour';
  root.innerHTML = `<div class="tour-hole" id="tourHole"></div>
    <div class="tour-card" id="tourCard" role="dialog" aria-modal="true" aria-labelledby="tourT" aria-describedby="tourB">
      <div class="tour-step" id="tourStep"></div><h3 id="tourT"></h3><p id="tourB"></p>
      <div class="tour-row"><button class="link-btn" type="button" id="tourSkip">Skip tour</button>
        <span class="tour-nav"><button class="btn small" type="button" id="tourBack">Back</button><button class="btn small primary" type="button" id="tourNext">Next</button></span></div>
    </div>`;
  document.body.appendChild(root);
  $('#tourSkip').onclick = () => endTour(true);
  $('#tourBack').onclick = () => tourGo(tourI - 1);
  $('#tourNext').onclick = () => tourI >= TOUR.length - 1 ? endTour(true) : tourGo(tourI + 1);
  document.addEventListener('keydown', tourKey, true); window.addEventListener('resize', tourPlace);
  tourGo(0);
  requestAnimationFrame(() => root.classList.add('on'));
}
function tourKey(ev) {
  if (!$('#tour')) return;
  if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); endTour(true); }
  else if (ev.key === 'ArrowRight' || ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); $('#tourNext').click(); }
  else if (ev.key === 'ArrowLeft') { ev.preventDefault(); ev.stopPropagation(); if (tourI > 0) tourGo(tourI - 1); }
}
function tourGo(i) {
  tourI = Math.max(0, Math.min(TOUR.length - 1, i)); const s = TOUR[tourI];
  if (s.sel === '#garmentSec' || s.sel === '#layersSec' || s.sel === '#avatarSec') { const el = $(s.sel); if (el) el.scrollIntoView({ block: 'nearest' }); }
  $('#tourStep').textContent = `${tourI + 1} of ${TOUR.length}`;
  $('#tourT').textContent = s.t; $('#tourB').textContent = s.b;
  $('#tourBack').hidden = tourI === 0;
  $('#tourNext').textContent = tourI === 0 ? 'Start' : tourI === TOUR.length - 1 ? 'Finish' : 'Next';
  tourPlace(); $('#tourNext').focus();
}
function tourPlace() {
  const root = $('#tour'); if (!root || tourI < 0) return;
  const s = TOUR[tourI], hole = $('#tourHole'), card = $('#tourCard'), W = innerWidth, H = innerHeight, pad = 6, gap = 16;
  const el = s.sel && $(s.sel), r = el && el.getBoundingClientRect(), ok = r && r.width > 4 && r.height > 4;
  root.classList.toggle('center', !ok);
  if (!ok) { hole.style.cssText = `left:${W / 2}px;top:${H / 2}px;width:0;height:0`; card.style.left = (W - card.offsetWidth) / 2 + 'px'; card.style.top = (H - card.offsetHeight) / 2 + 'px'; return; }
  const x = Math.max(4, r.left - pad), y = Math.max(4, r.top - pad), w = Math.min(W - 8, r.right + pad) - x, h = Math.min(H - 8, r.bottom + pad) - y;
  hole.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
  const cw = card.offsetWidth, ch = card.offsetHeight, clampX = v => Math.max(12, Math.min(W - cw - 12, v)), clampY = v => Math.max(12, Math.min(H - ch - 12, v));
  let cx, cy;
  if (s.place === 'inside') { cx = x + (w - cw) / 2; cy = y + h - ch - 24; }
  else if (x + w + gap + cw < W - 12) { cx = x + w + gap; cy = y + h / 2 - ch / 2; }
  else if (x - gap - cw > 12) { cx = x - gap - cw; cy = y + h / 2 - ch / 2; }
  else if (y + h + gap + ch < H - 12) { cx = x + w / 2 - cw / 2; cy = y + h + gap; }
  else { cx = x + w / 2 - cw / 2; cy = y - gap - ch; }
  card.style.left = clampX(cx) + 'px'; card.style.top = clampY(cy) + 'px';
}
function endTour(markDone) {
  const root = $('#tour'); if (markDone) { try { localStorage.setItem(TOUR_KEY, '1'); } catch (e) { /* ok */ } }
  document.removeEventListener('keydown', tourKey, true); window.removeEventListener('resize', tourPlace);
  if (!root) return; tourI = -1; root.classList.remove('on'); setTimeout(() => root.remove(), 250);
}

