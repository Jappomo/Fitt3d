/* ---------- Auto place (experimental, Settings > Experimental > Auto place garments) ----------
   Puts an imported garment on the body from the avatar's own landmarks, then matches the pose:
   - the garment is read from its shape: trouser legs (two columns at the bottom), the shoulder line, the neckline
     and the opening at the top;
   - a few placements are tried: shoulders on the shoulder joints (tops, dresses, jumpsuits), crotch under the hip
     joints (trousers), the waistband where the body's girth matches it (skirts and anything without shoulders or
     legs), and the position it already has (garments exported together with this avatar);
   - each is tried facing both ways and scored by how much of the garment would sit inside the body and how far the
     rest floats away; the best one wins, the neckline (lower in front) settles front and back when it is clear;
   - Auto-match pose then raises the arms and spreads the legs into the sleeves and trouser legs.
   Only the Place values (x, y, z, rot, tilt; scale untouched) and the pose change. Nothing else in the fit does. */
const AP_TIP = 'Places the garment on the body from the avatar\'s joints: shoulders on the shoulders, trousers under the hips, a skirt where its waistband fits. Then matches the pose. Check the result and adjust by hand if needed.';
/* garment points relative to its own box centre, at the current Scale (world units). The surface is sampled by area
   (about one point per square centimetre, capped), so a low-poly garment reads the same as a dense one. */
function apSamples(src, max) {
  max = max || 12000;
  const s = src.baseScale * src.place.scale / 100, px = src.pivot.x, py = src.pivot.y, pz = src.pivot.z, tris = [];
  let area = 0;
  for (const p of src.parts) { const a = p.geo.attributes.position.array, ix = p.geo.index, n = ix ? ix.count : a.length / 3;
    for (let t = 0; t < n; t += 3) { const i0 = ix ? ix.getX(t) : t, i1 = ix ? ix.getX(t+1) : t+1, i2 = ix ? ix.getX(t+2) : t+2;
      const ux = (a[i1*3]-a[i0*3])*s, uy = (a[i1*3+1]-a[i0*3+1])*s, uz = (a[i1*3+2]-a[i0*3+2])*s, vx = (a[i2*3]-a[i0*3])*s, vy = (a[i2*3+1]-a[i0*3+1])*s, vz = (a[i2*3+2]-a[i0*3+2])*s;
      const ar = Math.hypot(uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx) / 2; if (!(ar > 0)) continue; area += ar; tris.push(a, i0, i1, i2, ar); } }
  const per = Math.max(1e-4, area / max), out = []; let acc = 0, seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // fixed seed: same garment, same result
  for (let k = 0; k < tris.length; k += 5) { const a = tris[k], i0 = tris[k+1], i1 = tris[k+2], i2 = tris[k+3]; acc += tris[k+4] / per;
    while (acc >= 1) { acc -= 1; let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
      out.push(((a[i0*3]*w + a[i1*3]*u + a[i2*3]*v) - px) * s, ((a[i0*3+1]*w + a[i1*3+1]*u + a[i2*3+1]*v) - py) * s, ((a[i0*3+2]*w + a[i1*3+2]*u + a[i2*3+2]*v) - pz) * s); } }
  if (out.length < 300) for (const p of src.parts) { const a = p.geo.attributes.position.array; for (let i = 0; i < a.length; i += 3) out.push((a[i] - px) * s, (a[i+1] - py) * s, (a[i+2] - pz) * s); }
  return new Float32Array(out);
}
/* the garment's triangles in the sample frame (box centre, current Scale), all parts in one list */
function apTris(src) {
  const s = src.baseScale * src.place.scale / 100, P = [], tri = [];
  for (const p of src.parts) { const a = p.geo.attributes.position.array, ix = p.geo.index, o = P.length / 3, n = ix ? ix.count : a.length / 3;
    for (let i = 0; i < a.length; i += 3) P.push((a[i] - src.pivot.x) * s, (a[i+1] - src.pivot.y) * s, (a[i+2] - src.pivot.z) * s);
    for (let t = 0; t < n; t++) tri.push(o + (ix ? ix.getX(t) : t)); }
  return { P: new Float32Array(P), tri };
}
/* perimeter of the 2D convex hull of (x, z) pairs */
function apHull(xz) {
  const n = xz.length / 2; if (n < 3) return 0;
  const idx = [...Array(n).keys()].sort((a, b) => xz[a*2] - xz[b*2] || xz[a*2+1] - xz[b*2+1]);
  const cr = (o, a, b) => (xz[a*2] - xz[o*2]) * (xz[b*2+1] - xz[o*2+1]) - (xz[a*2+1] - xz[o*2+1]) * (xz[b*2] - xz[o*2]);
  const lo = [], up = [];
  for (const i of idx) { while (lo.length > 1 && cr(lo[lo.length-2], lo[lo.length-1], i) <= 0) lo.pop(); lo.push(i); }
  for (let k = idx.length - 1; k >= 0; k--) { const i = idx[k]; while (up.length > 1 && cr(up[up.length-2], up[up.length-1], i) <= 0) up.pop(); up.push(i); }
  const h = lo.slice(0, -1).concat(up.slice(0, -1)); let per = 0;
  for (let k = 0; k < h.length; k++) { const a = h[k], b = h[(k + 1) % h.length]; per += Math.hypot(xz[a*2] - xz[b*2], xz[a*2+1] - xz[b*2+1]); }
  return per;
}
/* the lowest height where a surface crosses the centre plane x = cx (within ylo..yhi): the crotch of a body or of trousers */
function apCrossMin(P, tri, cx, ylo, yhi) {
  let best = Infinity; const cut = (a, b) => { const xa = P[a*3] - cx, xb = P[b*3] - cx; if ((xa < 0) === (xb < 0)) return; const f = xa / (xa - xb), y = P[a*3+1] + (P[b*3+1] - P[a*3+1]) * f; if (y >= ylo && y <= yhi && y < best) best = y; };
  for (let t = 0; t < tri.length; t += 3) { const a = tri[t], b = tri[t+1], c = tri[t+2]; cut(a, b); cut(b, c); cut(c, a); }
  return best < Infinity ? best : null;
}
/* the avatar, unposed: torso slices, shoulder joints, crotch, facing */
function apBody(bones) {
  const B = S.B, { PB, NB } = posedBody(), n = B.n;
  let minY = Infinity, maxY = -Infinity; for (let i = 0; i < n; i++) { const y = PB[i*3+1]; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  const h = maxY - minY, body = { PB, NB, h, minY, maxY, face: B.face || 1, cx: B.cx || 0, cz: B.cz || 0, crotchY: B.crotchY, neckY: B.neckY, hash: buildHash(PB, n, 0.04) };
  const torso = i => B.label ? (B.label[i] === TORSO || B.label[i] === LEG) : true;
  body.slice = (y, band) => { const xz = []; band = band || 0.012 * h;
    for (let i = 0; i < n; i++) if (Math.abs(PB[i*3+1] - y) < band && torso(i)) xz.push(PB[i*3], PB[i*3+2]);
    if (xz.length < 6) return null; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let k = 0; k < xz.length; k += 2) { x0 = Math.min(x0, xz[k]); x1 = Math.max(x1, xz[k]); z0 = Math.min(z0, xz[k+1]); z1 = Math.max(z1, xz[k+1]); }
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, girth: apHull(xz) }; };
  // shoulder joints from the rig, or from the chest slice on an unrigged avatar
  body.sh = {};
  for (const sd of [1, -1]) {
    const b = bones && bones.arm && bones.arm[sd];
    if (b) { const p = b.getWorldPosition(new T.Vector3()); body.sh[sd] = { x: p.x, y: p.y, z: p.z }; }
  }
  if (!body.sh[1] || !body.sh[-1]) { const y = body.neckY - 0.06 * h, sl = body.slice(y) || { cx: body.cx, cz: body.cz, w: 0.36 * h / 1.75 };
    for (const sd of [1, -1]) body.sh[sd] = { x: sl.cx + sd * sl.w * 0.42, y, z: sl.cz }; }
  // the top of the shoulder over each joint (where a shoulder seam rests)
  body.shTop = 0; let c = 0;
  for (const sd of [1, -1]) { const j = body.sh[sd]; let top = -Infinity;
    for (let i = 0; i < n; i++) { const x = PB[i*3], y = PB[i*3+1], z = PB[i*3+2];
      if (Math.abs(x - j.x) < 0.025 * h / 1.75 && Math.abs(z - j.z) < 0.06 * h / 1.75 && y < body.neckY + 0.02 * h && y > j.y - 0.1 * h && y > top) top = y; }
    if (top > -Infinity) { body.shTop += top; c++; } }
  body.shTop = c ? body.shTop / c : (body.sh[1].y + body.sh[-1].y) / 2 + 0.04 * h / 1.75;
  if (!(body.crotchY > minY)) body.crotchY = minY + 0.47 * h;
  body.crotch = apCrossMin(PB, B.tri, body.cx, body.crotchY - 0.25 * h / 1.75, body.crotchY + 0.08 * h / 1.75);
  if (body.crotch === null) body.crotch = body.crotchY - 0.06 * h / 1.75;
  return body;
}
/* the garment's shape: legs, crotch, shoulder tops over the body's shoulder joints, top opening, neckline */
function apGarment(g, body, gtri) {
  const m = g.length / 3; let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
  for (let i = 0; i < m; i++) { const y = g[i*3+1], x = g[i*3]; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x; }
  const H = y1 - y0, W = x1 - x0, NB = 40, bins = Array.from({ length: NB }, () => []);
  for (let i = 0; i < m; i++) bins[Math.min(NB - 1, Math.floor((g[i*3+1] - y0) / (H || 1) * NB))].push(i);
  // columns per height: split the sorted x where a gap opens (two at the bottom = trouser legs)
  const cols = bins.map(b => { if (b.length < 4) return []; const xs = b.map(i => g[i*3]).sort((a, c) => a - c), gap = Math.max(0.02, 0.06 * W), out = [[xs[0], xs[0]]];
    for (let k = 1; k < xs.length; k++) { if (xs[k] - xs[k-1] > gap) out.push([xs[k], xs[k]]); else out[out.length-1][1] = xs[k]; } return out; });
  const two = c => c.length === 2 && c[0][1] < (x0 + x1) / 2 + 0.25 * W && c[1][0] > (x0 + x1) / 2 - 0.25 * W;
  let legs = 0, crotch = null;
  for (let k = 0; k < NB * 0.6; k++) { if (two(cols[k])) { legs++; crotch = y0 + (k + 1) / NB * H; } else if (legs >= 3) break; }
  const hasLegs = legs >= Math.max(3, NB * 0.15);
  if (hasLegs && gtri) { const c = apCrossMin(gtri.P, gtri.tri, (x0 + x1) / 2, y0 + 0.05 * H, y0 + 0.92 * H); if (c !== null) crotch = c; }
  // shoulder tops: highest garment point over each shoulder joint column (garment centred on the body in x)
  const mid = (x0 + x1) / 2, out = { y0, y1, H, W, mid, hasLegs, crotch: hasLegs ? crotch : null, shTop: null, topGirth: 0, neckFrontBack: 0 };
  const sw = Math.abs(body.sh[1].x - body.sh[-1].x) / 2; let st = 0, sc = 0;
  for (const sd of [1, -1]) { let top = -Infinity; for (let i = 0; i < m; i++) if (Math.abs(g[i*3] - mid - sd * sw) < Math.max(0.03, 0.05 * W)) top = Math.max(top, g[i*3+1]); if (top > -Infinity) { st += top; sc++; } }
  if (sc === 2 && W > 1.2 * sw) out.shTop = st / 2;
  // the opening at the top (a waistband for skirts and trousers)
  const xz = []; for (const i of bins[NB - 1].concat(bins[NB - 2])) xz.push(g[i*3], g[i*3+2]); out.topGirth = apHull(xz);
  // neckline / rise: the top of the centre front against the centre back (the front is lower on almost every garment)
  let ft = -Infinity, bt = -Infinity, zs = 0; for (let i = 0; i < m; i++) zs += g[i*3+2]; zs /= m || 1;
  for (let i = 0; i < m; i++) { if (Math.abs(g[i*3] - mid) > Math.max(0.04, 0.06 * W)) continue; const y = g[i*3+1]; if (g[i*3+2] > zs) ft = Math.max(ft, y); else bt = Math.max(bt, y); }
  out.neckFrontBack = ft > -Infinity && bt > -Infinity ? ft - bt : 0;   // in +z terms: > 0 means +z side is higher
  return out;
}
/* how well a placement sits: what pokes into the body weighs most, then how far it floats (capped) */
function apScore(g, body, rot, t) {
  const m = g.length / 3, c = Math.cos(rot), s = Math.sin(rot), { PB, NB, hash } = body; let pen = 0, gap = 0, cnt = 0, miss = 0;
  for (let i = 0; i < m; i += 2) {
    const gx = g[i*3], gy = g[i*3+1], gz = g[i*3+2], x = t.x + c * gx + s * gz, y = t.y + gy, z = t.z - s * gx + c * gz;
    const b = hash.nearest(x, y, z); if (b < 0) { miss++; continue; }
    const d = (x - PB[b*3]) * NB[b*3] + (y - PB[b*3+1]) * NB[b*3+1] + (z - PB[b*3+2]) * NB[b*3+2];
    if (d < 0) pen += Math.min(-d, 0.1); else gap += Math.min(d, 0.12); cnt++;
  }
  const all = cnt + miss || 1;
  return (pen * 8 + gap + miss * 0.12) / all;
}
/* the placements to try, as a box-centre position t and a turn (0 or PI) */
function apCandidates(g, gm, body, src) {
  const out = [], rots = [0, Math.PI];
  for (const rot of rots) {
    const flip = rot ? -1 : 1, at = y => body.slice(y) || { cx: body.cx, cz: body.cz };
    const cen = (y, tag, extra) => { const sl = at(y); out.push({ tag, rot, extra, t: { x: sl.cx - flip * gm.mid, y: null, z: sl.cz } }); return out[out.length - 1]; };
    if (gm.shTop !== null) { const c = cen(body.shTop - 0.12 * body.h / 1.75, 'shoulders'); c.t.y = body.shTop + 0.004 - gm.shTop; }
    if (gm.hasLegs) { const c = cen(body.crotch + 0.1 * body.h / 1.75, 'crotch'); c.t.y = body.crotch - 0.01 * body.h / 1.75 - gm.crotch; }
    if (!gm.hasLegs || gm.shTop === null) {
      // waistband: from the narrowest point of the waist down to the hips, it rests where the body is as wide as the band
      const lo = body.crotch + 0.06 * body.h / 1.75, hi = body.crotch + 0.42 * body.h / 1.75, step = 0.01 * body.h / 1.75, rows = [];
      for (let y = lo; y <= hi; y += step) { const sl = body.slice(y); if (sl) rows.push([y, sl.girth]); }
      if (rows.length > 3 && gm.topGirth > 0) {
        let wi = 0; for (let k = 0; k < rows.length; k++) if (rows[k][1] < rows[wi][1]) wi = k;
        let y = rows[wi][0];
        if (gm.topGirth > rows[wi][1]) { y = rows[0][0]; for (let k = wi; k >= 0; k--) if (rows[k][1] >= gm.topGirth * 0.98) { y = rows[k][0]; break; } }
        const c = cen(y, 'waist'); c.t.y = y + 0.01 * body.h / 1.75 - gm.y1;
      }
    }
  }
  // where it is now (rot 0 or 180 only; a free gizmo turn keeps its own candidate out)
  if (!src.place.xf && !src.place.tilt && (src.place.rot % 180 === 0)) {
    const r = (((src.place.rot % 360) + 360) % 360) ? Math.PI : 0;
    out.push({ tag: 'current', rot: r, t: { x: src.anchor.x + src.place.x / 100, y: src.anchor.y + src.place.y / 100, z: src.anchor.z + src.place.z / 100 } });
  }
  return out;
}
/* the whole step; quiet = run on import (no status unless it worked) */
function autoPlace(quiet) {
  if (!F || F.accessory || !S.B) return null;
  const src = F.src, saved = { ...src.pose };
  if (F.bones) applyFitPose({ armRaise: 0, armFwd: 0, elbow: 0, legSpread: 0, knee: 0, footPitch: 0, footTwist: 0 });
  const body = apBody(F.bones), g = apSamples(src), gm = apGarment(g, body, apTris(src)), cands = apCandidates(g, gm, body, src);
  let best = null;
  for (const c of cands) { c.score = apScore(g, body, c.rot, c.t) * (c.tag === 'current' ? 0.9 : 1); if (!best || c.score < best.score) best = c; }
  if (!best) { if (F.bones) applyFitPose(saved); if (!quiet) status('Could not find where this garment goes. Place it by hand.'); return null; }
  // front and back: the neckline (or the front rise) is lower in front; turn it round when it clearly faces away
  let rot = best.rot; const faceZ = body.face * (rot ? -1 : 1);   // which garment z ends up at the body's front
  if (best.tag !== 'current' && Math.abs(gm.neckFrontBack) > 0.015 * body.h / 1.75 && Math.sign(gm.neckFrontBack) === Math.sign(faceZ)) {
    const alt = cands.find(c => c.tag === best.tag && c.rot !== rot); if (alt) { best = alt; rot = alt.rot; }
  }
  // settle it: a short search around the chosen spot (up to 4 cm each way) for the least poking through and the smallest gaps
  if (best.tag !== 'current') {
    const t = { ...best.t }, t0 = { ...best.t }; let sc = apScore(g, body, rot, t);
    for (const st of [0.02, 0.01, 0.005]) for (let pass = 0; pass < 4; pass++) { let moved = false;
      for (const ax of ['y', 'x', 'z']) for (const sg of [1, -1]) { const tr = { ...t }; tr[ax] += sg * st; if (Math.abs(tr[ax] - t0[ax]) > 0.04) continue;
        const v = apScore(g, body, rot, tr); if (v < sc - 1e-6) { sc = v; t.x = tr.x; t.y = tr.y; t.z = tr.z; moved = true; } }
      if (!moved) break; }
    best = { ...best, t, score: sc };
  }
  const p = src.place; p.xf = null; p.tilt = 0; p.rot = rot ? 180 : 0;
  p.x = Math.round((best.t.x - src.anchor.x) * 1000) / 10; p.y = Math.round((best.t.y - src.anchor.y) * 1000) / 10; p.z = Math.round((best.t.z - src.anchor.z) * 1000) / 10;
  updateGhost(); if (typeof fitGizmoAttach === 'function') fitGizmoAttach();
  src.autoPlaced = { tag: best.tag, score: +best.score.toFixed(4) };
  const what = { shoulders: 'shoulders on the shoulders', crotch: 'trousers under the hips', waist: 'waistband where it fits', current: 'kept where it was' }[best.tag];
  if (F.bones) { applyFitPose(saved); autoMatch(); }
  status(`Auto placed ${src.name}: ${what}${F.bones ? ', pose matched' : ''}. Adjust by hand if needed.`);
  return best;
}
$('#autoPlace') && $('#autoPlace').addEventListener('click', () => autoPlace(false));
if ($('#tipAutoPlace')) { $('#tipAutoPlace').dataset.tip = AP_TIP; $('#tipAutoPlace').setAttribute('aria-label', 'About Auto place: ' + AP_TIP); }
