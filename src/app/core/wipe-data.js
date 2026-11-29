/* ================= Settings > Delete browser data ================= */
async function wipeBrowserData() {
  const ok = await confirmDialog({ title: 'Delete browser data?', danger: true, confirm: 'Delete',
    body: 'This removes everything FITT3D keeps in this browser: your wardrobe library, the autosaved session, measurements, settings and keyboard shortcuts. Projects you saved as .ft3d files are not affected. The page then needs a refresh.' });
  if (!ok) return;
  WIPED = true; clearTimeout(typeof saveT !== 'undefined' ? saveT : 0);
  try { Object.keys(localStorage).filter(k => k.startsWith('fitt3d.')).forEach(k => localStorage.removeItem(k)); } catch (e) { /* ok */ }
  try { Object.keys(sessionStorage).filter(k => k.startsWith('fitt3d.')).forEach(k => sessionStorage.removeItem(k)); } catch (e) { /* ok */ }
  try { await DB.close(); } catch (e) { /* ok */ }
  await new Promise(res => { try { const r = indexedDB.deleteDatabase('drape-studio'); r.onsuccess = r.onerror = r.onblocked = () => res(); } catch (e) { res(); } setTimeout(res, 2500); });
  try { if (window.caches) { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } } catch (e) { /* ok */ }
  const root = $('#modalRoot');
  root.innerHTML = `<div class="overlay"><div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="wpT" aria-describedby="wpB">
    <h3 id="wpT">Browser data deleted</h3><p id="wpB">Refresh the page to start FITT3D clean.</p>
    <div class="row"><button class="btn primary" type="button" id="wpGo">Refresh now</button></div></div></div>`;
  $('#wpGo').onclick = () => location.reload(); $('#wpGo').focus();
}

