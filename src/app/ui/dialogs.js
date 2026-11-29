/* ---------- dialogs ---------- */
function confirmDialog({ title, body, confirm = 'Confirm', danger = false }) {
  return new Promise(res => {
    const root = $('#modalRoot'), prev = document.activeElement;
    root.innerHTML = `<div class="overlay" id="cfOverlay"><div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="cfT" aria-describedby="cfB">
      <h3 id="cfT"></h3><p id="cfB"></p><div class="row"><button class="btn" type="button" id="cfNo">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" type="button" id="cfYes"></button></div></div></div>`;
    $('#cfT').textContent = title; $('#cfB').textContent = body; $('#cfYes').textContent = confirm;
    const done = v => { root.innerHTML = ''; document.removeEventListener('keydown', key, true); try { prev && prev.focus(); } catch (e) { /* ok */ } res(v); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
    document.addEventListener('keydown', key, true);
    $('#cfNo').onclick = () => done(false); $('#cfYes').onclick = () => done(true);
    $('#cfOverlay').addEventListener('pointerdown', e => { if (e.target.id === 'cfOverlay') done(false); });
    $('#cfYes').focus();
  });
}

function chooseAvatarScale(name, realH, unitF) {
  return new Promise(res => {
    const root = $('#modalRoot'), units = unitF === 0.01 ? 'centimetres' : unitF === 0.001 ? 'millimetres' : 'metres';
    root.innerHTML = `<div class="overlay"><div class="dialog choice" role="alertdialog" aria-modal="true" aria-labelledby="csT" aria-describedby="csB">
      <h3 id="csT">Avatar size</h3><p id="csB"></p>
      <div class="row"><button class="btn" type="button" id="csKeep">Keep original size</button><button class="btn primary" type="button" id="csScale">Scale to 175 cm</button></div></div></div>`;
    $('#csB').textContent = `${name} is ${Math.round(realH * 100).toLocaleString()} cm tall (read as ${units}). Scale it to 175 cm, the height fitting is tuned for, or keep its original size?`;
    const done = v => { root.innerHTML = ''; res(v); };
    $('#csKeep').onclick = () => done('keep'); $('#csScale').onclick = () => done('scale'); $('#csScale').focus();
  });
}
