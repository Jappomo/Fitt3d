/* ---------- mask: undo, whole-garment fills ---------- */
function clPushUndo() { K.clUndo.push(clothWeights(K.e).map(a => a.slice())); if (K.clUndo.length > 30) K.clUndo.shift(); K.clRedo = []; }
function clUndoStep(redo) {
  const from = redo ? K.clRedo : K.clUndo, to = redo ? K.clUndo : K.clRedo;
  if (!from.length) { toast(redo ? 'Nothing to redo.' : 'Nothing to undo.'); return; }
  const cur = clothWeights(K.e); to.push(cur.map(a => a.slice()));
  const s = from.pop(); cur.forEach((a, k) => { if (s[k] && s[k].length === a.length) a.set(s[k]); });
  if (!CL) showBlendPaint(true); renderSculptBox(); status(redo ? 'Redid the mask paint' : 'Undid the mask paint');
}
function clWhole(how) {
  if (!K || CL) return; clPushUndo();
  const Wt = clothWeights(K.e);
  if (how === 'smooth') K.parts.forEach((p, k) => { const sel = []; for (let i = 0; i < p.wd.m; i++) sel.push([i, 1]); for (let it = 0; it < 3; it++) filterBlend(p, Wt[k], sel, 'smooth', 0.6); });
  else if (how === 'grad') {
    let top = -Infinity, bot = Infinity; K.parts.forEach(p => { const W = p.wd.W; for (let i = 0; i < p.wd.m; i++) { top = Math.max(top, W[i*3+1]); bot = Math.min(bot, W[i*3+1]); } });
    const h = Math.max(1e-4, top - bot);
    K.parts.forEach((p, k) => { const W = p.wd.W, w = Wt[k]; for (let i = 0; i < p.wd.m; i++) { const t = Math.min(1, Math.max(0, (top - W[i*3+1]) / h)); w[i] = t * t * (3 - 2 * t); } });
  } else Wt.forEach(w => w.fill(+how));
  showBlendPaint(true); renderSculptBox();
  status(how === 'grad' ? 'Mask filled from the top to the hem' : how === 'smooth' ? 'Smoothed the mask' : how === '1' ? 'The whole garment moves freely' : 'Cleared the mask');
}

