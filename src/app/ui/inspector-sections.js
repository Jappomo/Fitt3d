/* ================= viewport tools, dialogs, garment window, session ================= */
var VIEW = { wireColor: '#404040', wireShadedColor: '#404040', mode: 'lit', avatarShade: false, avatar: true, avatarXray: false, aWire: false, aWireShaded: false, aTex: true, gShow: true, xray: false, gWire: false, gWireShaded: false, gTex: true, ids: false, cage: true, orbit: 'default', bg: '#2a2e35', fov: 30, min: 0.8, max: 9 };

/* ---------- collapsible inspector sections + wardrobe rail ---------- */
function openSec(id) { const el = $('#' + id); if (!el) return; el.classList.remove('closed'); el.querySelector('.sec-toggle').setAttribute('aria-expanded', 'true'); }
document.querySelectorAll('.card-sec > .sec-toggle').forEach(b => b.addEventListener('click', () => {
  const sec = b.parentElement, closed = sec.classList.toggle('closed'); b.setAttribute('aria-expanded', String(!closed)); memSecs(); scheduleSave();
}));
function memSecs() { UIMEM.set('closed', [...document.querySelectorAll('.card-sec.closed')].map(x => x.id)); }
function applyUiMem() {
  const c = UIMEM.get('closed', null), l = UIMEM.get('left', null);
  if (c) document.querySelectorAll('.card-sec').forEach(sec => { const on = c.includes(sec.id); sec.classList.toggle('closed', on); const tg = sec.querySelector('.sec-toggle'); if (tg) tg.setAttribute('aria-expanded', String(!on)); });
  if (l !== null) $('#work').classList.toggle('left-collapsed', !!l);
}
function setLeftCollapsed(on) { UIMEM.set('left', !!on); $('#work').classList.toggle('left-collapsed', on); setTimeout(resize, 220); scheduleSave(); }
$('#wardToggle').addEventListener('click', () => setLeftCollapsed(true));
$('#wardExpand').addEventListener('click', () => setLeftCollapsed(false));
$('#railImport').addEventListener('click', () => $('#garmentIn').click());

