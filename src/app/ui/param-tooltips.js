/* ---------- parameter tooltips (fit panel) ---------- */
$('#tipAuto').dataset.tip = FIT_TIPS.autoPose; $('#tipAuto').setAttribute('aria-label', 'About Auto-match pose: ' + FIT_TIPS.autoPose);
$('#tipSee').dataset.tip = FIT_TIPS.seeThrough; $('#tipSee').setAttribute('aria-label', 'About See-through garment: ' + FIT_TIPS.seeThrough);
let tipEl = null;
function showTip(t) {
  hideTip(); tipEl = document.createElement('div'); tipEl.className = 'tip-pop'; tipEl.setAttribute('role', 'tooltip'); tipEl.textContent = t.dataset.tip; document.body.appendChild(tipEl);
  const r = t.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  const pr = document.querySelector('.inspector').getBoundingClientRect();
  let x = pr.left - w - 12, y = r.top + r.height / 2 - h / 2;
  if (x < 8) { x = Math.min(innerWidth - w - 8, r.left - w / 2 + r.width / 2); y = r.bottom + 8; }
  if (y + h > innerHeight - 8) y = r.top - h - 8;
  tipEl.style.left = x + 'px'; tipEl.style.top = Math.max(8, y) + 'px';
}
function hideTip() { if (tipEl) { tipEl.remove(); tipEl = null; } }
for (const host of [$('#mPanel'), $('#mHeight'), $('#sculptBox'), $('#bindPanel')]) {
  host.addEventListener('pointerover', ev => { const t = ev.target.closest('[data-tip]'); if (t) showTip(t); });
  host.addEventListener('pointerout', ev => { if (ev.target.closest('[data-tip]')) hideTip(); });
  host.addEventListener('focusin', ev => { const t = ev.target.closest('[data-tip]'); if (t) showTip(t); });
  host.addEventListener('focusout', hideTip);
}
const fitSecEl = $('#fitSec');
fitSecEl.addEventListener('pointerover', ev => { const t = ev.target.closest('.tip[data-tip]'); if (t) showTip(t); });
fitSecEl.addEventListener('pointerout', ev => { if (ev.target.closest('.tip[data-tip]')) hideTip(); });
fitSecEl.addEventListener('focusin', ev => { const t = ev.target.closest('.tip[data-tip]'); if (t) showTip(t); });
fitSecEl.addEventListener('focusout', hideTip);
fitSecEl.addEventListener('click', ev => { const t = ev.target.closest('.tip[data-tip]'); if (t) { ev.preventDefault(); tipEl ? hideTip() : showTip(t); } });
document.querySelector('.inspector .scroll').addEventListener('scroll', hideTip);
