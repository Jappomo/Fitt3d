/* ================= avatar measurements: tape session with torso and limb rings ================= */
const TAPES = {
  chest:  { label: 'Chest',  info: 'Around the fullest part of the chest, under the arms.' },
  waist:  { label: 'Waist',  info: 'Around the narrowest part of the torso, above the navel.' },
  hips:   { label: 'Hips',   info: 'Around the fullest part of the hips and seat.' },
  inseam: { label: 'Inseam', info: 'From the crotch straight down to the floor.' },
  armL:   { label: 'Arm L',  info: 'Around the middle of the left upper arm.' },
  armR:   { label: 'Arm R',  info: 'Around the middle of the right upper arm.' },
  legL:   { label: 'Leg L',  info: 'Around the middle of the left thigh.' },
  legR:   { label: 'Leg R',  info: 'Around the middle of the right thigh.' }
};
const TABS = [['limbs', 'Limbs'], ['chest', 'Chest'], ['waist', 'Waist'], ['hips', 'Hips'], ['inseam', 'Inseam']];
const MIRROR = { armL: 'armR', armR: 'armL', legL: 'legR', legR: 'legL' };
S.meas = {}; S.mTab = 'limbs'; S.mLive = null;
const fmtCm = v => v ? (Math.round(v * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 }) : '–';
const saveMeasures = () => { if (S.avatarKey) DB.putMeta('measure:' + S.avatarKey, S.meas); };
const TORSO_LABELS = [TORSO, LEG];

/* default ring for each tape, from the body's landmarks */
function defaultTape(k) {
  const B = S.B, span = B.neckY - B.crotchY, V = (x, y, z) => new T.Vector3(x, y, z), up = V(0, 1, 0);
  if (k === 'chest' || k === 'waist' || k === 'hips' || k === 'inseam') {
    const y = k === 'chest' ? B.crotchY + 0.7 * span : k === 'waist' ? B.crotchY + 0.4 * span : k === 'hips' ? B.crotchY + 0.03 * span : B.crotchY;
    let r = 0.1;
    if (k !== 'inseam') { const sec = section(V(B.cx, y, B.cz), up, 0.5, TORSO_LABELS); let m = 0; for (const [x, z] of sec.pts) m = Math.max(m, Math.hypot(x, z)); if (m) r = Math.min(0.45, m + 0.03); }
    return { k, c: V(B.cx, y, B.cz), n: up.clone(), r };
  }
  const sd = k.endsWith('L') ? 1 : -1, lm = B.lm;
  const a = k.startsWith('arm') ? lm.shoulder[sd] : lm.hip[sd], b = k.startsWith('arm') ? lm.hand[sd] : lm.ankle[sd];
  const n = b.clone().sub(a).normalize(), c = a.clone().lerp(b, 0.25); // middle of the upper arm / thigh
  const sec = section(c, n, 0.2, k.startsWith('arm') ? [ARM] : [LEG], sd); let m = 0; for (const [x, z] of sec.pts) m = Math.max(m, Math.hypot(x, z));
  return { k, c, n, r: m ? Math.min(0.2, m + 0.02) : 0.07 };
}
/* exact cross-section of the avatar with the plane through c with normal n, kept within radius r of c; 2D coords in the plane */
function section(c, n, r, labels, side) {
  const B = S.B, P = B.pos, tr = B.tri, pts = [];
  const u = new T.Vector3(1, 0, 0); if (Math.abs(n.x) > 0.9) u.set(0, 0, 1); u.sub(n.clone().multiplyScalar(u.dot(n))).normalize();
  const v = new T.Vector3().crossVectors(n, u);
  const ok = i => (!labels || labels.includes(B.label[i])) && (!side || B.side[i] === side);
  const sd = i => (P[i*3] - c.x) * n.x + (P[i*3+1] - c.y) * n.y + (P[i*3+2] - c.z) * n.z;
  for (let t = 0; t < tr.length; t += 3) {
    const a = tr[t], b = tr[t+1], cc = tr[t+2], da = sd(a), db = sd(b), dc = sd(cc);
    if ((da > 0 && db > 0 && dc > 0) || (da < 0 && db < 0 && dc < 0)) continue;
    if (ok(a) + ok(b) + ok(cc) < 2) continue;
    for (const [p, q, dp, dq] of [[a, b, da, db], [b, cc, db, dc], [cc, a, dc, da]]) {
      if ((dp > 0) === (dq > 0) && dp !== 0) continue;
      const s = dp === dq ? 0 : dp / (dp - dq);
      const x = P[p*3] + (P[q*3] - P[p*3]) * s - c.x, y = P[p*3+1] + (P[q*3+1] - P[p*3+1]) * s - c.y, z = P[p*3+2] + (P[q*3+2] - P[p*3+2]) * s - c.z;
      const pu = x * u.x + y * u.y + z * u.z, pv = x * v.x + y * v.y + z * v.z;
      if (r && Math.hypot(pu, pv) > r) continue;
      pts.push([pu, pv]);
    }
  }
  return { pts, u, v };
}
function hull2(pts) {
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0]), lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length-2], lo[lo.length-1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length-2], up[up.length-1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
const perim = h => { let s = 0; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; s += Math.hypot(a[0]-b[0], a[1]-b[1]); } return s; };
/* wrap a tape: circumference of the convex outline (how a tape measure sits), or crotch height for the inseam */
function conformOne(t) {
  const B = S.B;
  if (t.k === 'inseam') {
    let best = Infinity;
    for (let i = 0; i < B.n; i++) {
      const lb = B.label[i]; if (lb !== TORSO && lb !== LEG) continue;
      const x = B.pos[i*3], y = B.pos[i*3+1], z = B.pos[i*3+2];
      if (Math.abs(x - t.c.x) > 0.02 || Math.abs(z - t.c.z) > 0.06 || Math.abs(y - t.c.y) > 0.2) continue;
      if (y < best) best = y;
    }
    if (!isFinite(best)) return false;
    t.c.y = best; t.v = (best - B.minY) * 100; t.conformed = true; return true;
  }
  const labels = t.k.startsWith('arm') ? [ARM] : t.k.startsWith('leg') ? [LEG] : TORSO_LABELS;
  const side = MIRROR[t.k] ? (t.k.endsWith('L') ? 1 : -1) : 0;
  const sec = section(t.c, t.n, t.r + 0.01, labels, side);
  if (sec.pts.length < 12) return false;
  const h = hull2(sec.pts);
  t.hull = h.map(([a, b]) => t.c.clone().addScaledVector(sec.u, a).addScaledVector(sec.v, b));
  t.v = perim(h) * 100; t.conformed = true; return true;
}
function autoMeasure() {
  const B = S.B; S.measAuto = {};
  if (!B) return;
  const M = measureBody(B); Object.assign(S.measAuto, M, { height: Math.round(B.H * 100) });
  if (B.skinned || B.lm) for (const k of ['armL', 'armR', 'legL', 'legR']) { try { const t = defaultTape(k); if (conformOne(t)) S.measAuto[k] = t.v; } catch (e) { /* no landmarks */ } }
}
function mval(k) {
  if (k === 'arm' || k === 'leg') { const a = mval(k + 'L'), b = mval(k + 'R'); return a && b ? (a + b) / 2 : a || b; }
  const m = S.meas[k]; return m && m.v ? m.v : (S.measAuto || {})[k];
}
const isTaped = k => k === 'limbs' ? ['armL', 'armR', 'legL', 'legR'].some(x => S.meas[x]) : !!S.meas[k];

