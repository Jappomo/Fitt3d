/* ---------- about ---------- */
function showAbout() {
  const root = $('#modalRoot');
  root.innerHTML = `<div class="overlay" id="abOverlay"><div class="dialog about" role="dialog" aria-modal="true" aria-labelledby="abT">
    <div id="abLogo"></div><h3 id="abT">FITT3D</h3><span class="ver">Version ${APP_VERSION} <span style="color:var(--accent)">Beta</span></span>
    <p class="by">Micromanaged by Giacomo Liberio<br>Coded by Claude</p><button class="btn primary" type="button" id="abClose">Close</button></div></div>`;
  $('#abLogo').appendChild($('#logoBig').content.cloneNode(true));
  const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', key, true); $('#aboutBtn').focus(); };
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', key, true);
  $('#abClose').onclick = close; $('#abOverlay').addEventListener('pointerdown', e => { if (e.target.id === 'abOverlay') close(); });
  $('#abClose').focus();
}
$('#aboutBtn').addEventListener('click', showAbout);

