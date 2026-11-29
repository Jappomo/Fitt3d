/* ---------- custom cage: load, replace, remove ---------- */
const CAGE_IC = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M4 6 10 3l6 3v8l-6 3-6-3z"/><path d="M4 6l6 3 6-3M10 9v8"/></svg>';
const UPLOAD_IC = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13V3.5M6.5 7 10 3.5 13.5 7M4 13.5v2.5h12v-2.5"/></svg>';
const TRASH_IC = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10"/></svg>';
const cageCoverText = c => c === undefined ? 'checking fit…' : c >= 0.97 ? 'covers the whole garment' : `covers ${Math.round(c * 100)}% of the garment`;
function customCageHTML(s) {
  if (!s.cage) return `<button class="cage-slot" type="button" data-cage="load"><span class="cage-th">${UPLOAD_IC}</span><span class="cage-tx"><b>Drop a cage mesh here</b><small>or click to browse · FBX, GLB, OBJ</small></span></button>`;
  const cov = s.cageCover;
  return `<div class="cage-file"><span class="cage-th">${CAGE_IC}</span><span class="cage-tx"><b title="${esc(s.cageFile ? s.cageFile.name : 'Cage')}">${esc(s.cageFile ? s.cageFile.name : 'Cage')}</b><small id="cageCover" class="${cov !== undefined && cov < 0.97 ? 'warn' : ''}">${cageCoverText(cov)}</small></span>
    <button class="icon-btn ghost" type="button" data-cage="load" title="Replace cage" aria-label="Replace cage">${UPLOAD_IC}</button><button class="icon-btn ghost" type="button" data-cage="remove" title="Remove cage" aria-label="Remove cage">${TRASH_IC}</button></div>
    <p class="note cage-note">The cage is rebuilt from this mesh at the Cage size density. The file itself is never changed.</p>`;
}
const cageIn = document.createElement('input'); cageIn.type = 'file'; cageIn.accept = '.fbx,.glb,.gltf,.obj'; cageIn.hidden = true; document.body.appendChild(cageIn);
async function loadCustomCage(file) {
  if (!F || !file) return;
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!['glb', 'gltf', 'fbx', 'obj'].includes(ext)) { toast('Load a cage as FBX, GLB or OBJ.'); return; }
  try {
    status(`Loading cage ${file.name}`, true);
    const cf = { name: file.name, buf: await file.arrayBuffer() }, geo = await loadCageGeo(cf, F.src);
    F.src.cage = geo; F.src.cageFile = cf; F.src.cageCover = undefined; F.src.fit.cageSrc = 'custom';
    renderFitPanel(); scheduleCagePreview(); status(`Custom cage: ${file.name}`);
  } catch (e) { console.warn(e); status('Cage not loaded'); toast('That file has no mesh FITT3D can use as a cage.'); }
}
function removeCustomCage(src) { src.cage = null; src.cageFile = null; src.cageCover = undefined; if (src.fit.cageSrc === 'custom') src.fit.cageSrc = 'garment'; }
cageIn.addEventListener('change', () => { const f = cageIn.files[0]; cageIn.value = ''; if (f) loadCustomCage(f); });
$('#fitSec').addEventListener('click', ev => {
  const b = ev.target.closest('[data-cage]'); if (!b || !F) return;
  if (b.dataset.cage === 'load') cageIn.click();
  else { removeCustomCage(F.src); renderFitPanel(); scheduleCagePreview(); status('Custom cage removed'); }
});
$('#fitSec').addEventListener('dragover', ev => { if (!ev.target.closest('.cage-slot, .cage-file')) return; ev.preventDefault(); ev.stopPropagation(); ev.target.closest('.cage-slot, .cage-file').classList.add('over'); });
$('#fitSec').addEventListener('dragleave', ev => { const t = ev.target.closest('.cage-slot, .cage-file'); if (t) t.classList.remove('over'); });
$('#fitSec').addEventListener('drop', ev => { const t = ev.target.closest('.cage-slot, .cage-file'); if (!t) return; ev.preventDefault(); ev.stopPropagation(); t.classList.remove('over'); const f = ev.dataTransfer.files[0]; if (f) loadCustomCage(f); });
