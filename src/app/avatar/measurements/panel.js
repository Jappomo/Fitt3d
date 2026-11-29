/* ---------- panel ---------- */
const ROWS = [
  ['height', 'Height', 'Floor to the top of the head, from the avatar\'s bounding box.'],
  ['chest', 'Chest', TAPES.chest.info], ['waist', 'Waist', TAPES.waist.info], ['hips', 'Hips', TAPES.hips.info],
  ['arm', 'Arm', 'Around the middle of the upper arm. The value is the average of left and right.'],
  ['leg', 'Leg', 'Around the middle of the thigh. The value is the average of left and right.'],
  ['inseam', 'Inseam', TAPES.inseam.info]
];
const rowKeys = k => k === 'arm' ? ['armL', 'armR'] : k === 'leg' ? ['legL', 'legR'] : [k];
const TAPE_ICON = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="10" r="5.5"/><circle cx="8" cy="10" r="1.6"/><path d="M13.5 10h4.5v3.5M15 10v2M17 10v1.5"/></svg>';
const RESET_ICON = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.6 11.2a5.6 5.6 0 1 0 1.7-5.1"/><path d="M4.3 3.7v3.1h3.1"/></svg>';
let measOpen = false; try { measOpen = localStorage.getItem('fitt3d.measOpen') === '1'; } catch (e) { /* ok */ }
function setMeasOpen(on) { measOpen = on; try { localStorage.setItem('fitt3d.measOpen', on ? '1' : '0'); } catch (e) { /* ok */ }
  $('#measToggle').setAttribute('aria-expanded', String(on)); $('#measPanel').hidden = !(on || S.mLive); }
$('#measToggle').addEventListener('click', () => { if (S.B) setMeasOpen(!measOpen); });
$('#measToggle').setAttribute('aria-expanded', String(measOpen));
function renderMeasure() {
  const panel = $('#mPanel'); if (!panel || !S.B) return;
  const live = !!S.mLive;
  $('#mTabs').hidden = true;
  $('#mHeight').hidden = live; $('#avTexBtn').hidden = live; $('#bindToggle').hidden = live; $('#measToggle').hidden = live;
  $('#measPanel').hidden = !(live || measOpen);
  $('#measHVal').innerHTML = `${fmtCm(mval('height'))}<small>cm</small>`; if (live && !$('#bindPanel').hidden) setBindOpen(false); if (live && avTexOpen) setAvTexOpen(false);
  $('#mHeight').innerHTML = `<span>Height</span><b class="tip-host" tabindex="0" data-tip="${ROWS[0][2]}">${fmtCm(mval('height'))}</b><small>cm</small>`;
  if (window.__zReady) renderZones();
  if (live) { renderSession(); return; }
  panel.innerHTML = `<div class="m-col">${ROWS.slice(1).map(([k, label, info]) => {
    const taped = rowKeys(k).some(x => S.meas[x]);
    const lr = (k === 'arm' || k === 'leg') ? `<em>L ${fmtCm(mval(k + 'L'))}<i>·</i>R ${fmtCm(mval(k + 'R'))}</em>` : '';
    return `<div class="m-r${taped ? ' taped' : ''}"><span class="m-l">${label}</span>${lr}
      <b class="m-num tip-host" tabindex="0" data-tip="${info.replace(/"/g, '&quot;')}${taped ? ' Measured with the tape.' : ' Estimated from the body shape.'}">${fmtCm(mval(k))}<small>cm</small></b>
      <span class="m-x">${taped ? `<i class="m-tag" title="Measured with the tape" aria-label="Taped">${TAPE_ICON}</i><button class="reset-btn mini" type="button" data-reset="${k}" aria-label="Reset ${label.toLowerCase()} to the estimate" title="Reset to estimate">${RESET_ICON}</button>` : ''}</span></div>`;
  }).join('')}</div>
  <button class="btn block" type="button" data-m="start">${TAPE_ICON}Measure with tape</button>`;
}
function renderSession() {
  const L = S.mLive, panel = $('#mPanel'), act = L.list[L.active];
  const row = t => `<button class="tape-row${t === act ? ' on' : ''}" type="button" data-tape="${t.k}"><span>${TAPES[t.k].label}</span><b>${t.conformed ? fmtCm(t.v) + ' cm' : '–'}</b><i class="${t.conformed ? 'ok' : ''}" aria-label="${t.conformed ? 'Conformed' : 'Not conformed'}"></i></button>`;
  panel.innerHTML = `<div class="mode-bar"><span>Tape</span><b>Place every ring, then conform</b></div>
    <div class="tape-list">${L.list.map(row).join('')}</div>
    <p class="note">Click a ring in the list or on the avatar to select it, then drag the arrows to move it. ${act.k === 'inseam' ? 'The inseam marker goes between the legs, near the crotch.' : 'Arm and leg rings sit across the middle of the limb.'}</p>
    ${act.k === 'inseam' ? '' : `<div class="sl"><label for="tapeR"><span class="lbl">Ring size · ${TAPES[act.k].label}</span><output id="tapeROut">${Math.round(act.r * 100)} cm</output></label><input type="range" id="tapeR" min="0.03" max="0.45" step="0.005" value="${act.r}"></div>`}
    <label class="toggle"><input type="checkbox" id="tapeSym"${L.sym ? ' checked' : ''}> Mirror left and right</label>
    <button class="btn block" type="button" data-m="conformSel">Conform selected</button>
    <button class="btn block" type="button" data-m="conform">Conform all</button>
    <div class="done-row wide"><button class="btn primary" type="button" data-m="done">Done</button><button class="btn cancel-btn" type="button" data-m="cancel">Cancel</button></div>`;
}
$('#mTabs').addEventListener('click', ev => { const b = ev.target.closest('[data-mtab]'); if (!b || S.mLive) return; S.mTab = b.dataset.mtab; renderMeasure(); });
$('#mTabs').addEventListener('keydown', ev => {
  if (S.mLive || !['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
  const i = TABS.findIndex(x => x[0] === S.mTab), n = (i + (ev.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
  S.mTab = TABS[n][0]; renderMeasure(); $('#mt-' + S.mTab).focus();
});
$('#mPanel').addEventListener('click', ev => {
  const tr = ev.target.closest('[data-tape]'); if (tr && S.mLive) { selectTape(tr.dataset.tape); return; }
  const rs = ev.target.closest('[data-reset]'); if (rs) { rowKeys(rs.dataset.reset).forEach(k => delete S.meas[k]); saveMeasures(); renderMeasure(); return; }
  const b = ev.target.closest('[data-m]'); if (!b) return;
  const a = b.dataset.m;
  if (a === 'start') startTapes('chest');
  else if (a === 'conform') conformAll(true);
  else if (a === 'conformSel') conformSelected();
  else if (a === 'done') finishTapes();
  else if (a === 'cancel') endTapes();
});
$('#mPanel').addEventListener('input', ev => {
  if (ev.target.id !== 'tapeR' || !S.mLive) return;
  const t = S.mLive.list[S.mLive.active]; t.r = +ev.target.value; $('#tapeROut').textContent = Math.round(t.r * 100) + ' cm'; unconform(t);
  const m = S.mLive.sym && MIRROR[t.k] && tapeByKey(MIRROR[t.k]); if (m) { m.r = t.r; unconform(m); }
  buildTapes(); updateRow(t); if (m) updateRow(m); // no re-render, so the slider keeps its drag
});
$('#mPanel').addEventListener('change', ev => { if (ev.target.id === 'tapeSym' && S.mLive) { S.mLive.sym = ev.target.checked; if (S.mLive.sym) mirrorFrom(S.mLive.list[S.mLive.active]); buildTapes(); refreshRows(); } });
function updateRow(t) {
  const el = document.querySelector(`#mPanel [data-tape="${t.k}"]`); if (!el) return;
  el.querySelector('b').textContent = t.conformed ? fmtCm(t.v) + ' cm' : '–';
  const i = el.querySelector('i'); i.classList.toggle('ok', !!t.conformed); i.setAttribute('aria-label', t.conformed ? 'Conformed' : 'Not conformed');
}
function refreshRows() { if (!S.mLive) return; const el = $('#mPanel .tape-list'); if (!el) return; renderSession(); }
function tapeByKey(k) { return S.mLive && S.mLive.list.find(t => t.k === k); }
function unconform(t) { t.conformed = false; t.v = null; t.hull = null; }
function selectTape(k) { const i = S.mLive.list.findIndex(t => t.k === k); if (i >= 0) { S.mLive.active = i; buildTapes(); renderSession(); } }
function mirrorFrom(t) {
  const L = S.mLive, B = S.B;
  if (MIRROR[t.k]) { const m = tapeByKey(MIRROR[t.k]); if (!m) return;
    m.c.set(2 * B.cx - t.c.x, t.c.y, t.c.z); m.n.set(-t.n.x, t.n.y, t.n.z); m.r = t.r; unconform(m); }
  else if (L.sym && t.k !== 'inseam') { t.c.x = B.cx; }
}

