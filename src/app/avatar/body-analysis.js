/* ---------------- body analysis ---------------- */
function boneCat(raw) {
  const n = raw.toLowerCase().replace(/^.*[:|]/, '');
  if (/thumb|index|middle|ring|pinky|finger|little/.test(n)) return HAND;
  if (/hand|wrist|palm/.test(n)) return HAND;
  if (/forearm|lowerarm|lower_arm|elbow/.test(n)) return ARM;
  if (/upleg|thigh|upperleg|upper_leg/.test(n)) return LEG;
  if (/foot|toe|ankle|ball/.test(n)) return FOOT;
  if (/leg|calf|shin|knee/.test(n)) return LEG;
  if (/clavicle|collar|shoulder/.test(n)) return TORSO;
  if (/arm/.test(n)) return ARM;
  if (/neck/.test(n)) return NECK;
  if (/head|jaw|eye|skull|face|hair/.test(n)) return HEAD;
  return TORSO;
}
function buildHash(pos, n, h) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { const x = pos[i*3], y = pos[i*3+1], z = pos[i*3+2];
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z; if (x > x1) x1 = x; if (y > y1) y1 = y; if (z > z1) z1 = z; }
  const nx = Math.floor((x1 - x0) / h) + 1, ny = Math.floor((y1 - y0) / h) + 1, nz = Math.floor((z1 - z0) / h) + 1;
  const cellOf = i => Math.floor((pos[i*3]-x0)/h) + nx * (Math.floor((pos[i*3+1]-y0)/h) + ny * Math.floor((pos[i*3+2]-z0)/h));
  const start = new Int32Array(nx * ny * nz + 1), items = new Int32Array(n);
  for (let i = 0; i < n; i++) start[cellOf(i) + 1]++;
  for (let c = 0; c < nx * ny * nz; c++) start[c + 1] += start[c];
  const fill = start.slice(0, -1);
  for (let i = 0; i < n; i++) items[fill[cellOf(i)]++] = i;
  return {
    pos, n, h,   // read by the Rust core (core/rust-core.js) to build the same grid
    nearest(x, y, z, filter) {
      const ci = Math.floor((x - x0) / h), cj = Math.floor((y - y0) / h), ck = Math.floor((z - z0) / h);
      let best = -1, bd = Infinity;
      for (let r = 1; r <= 3 && best < 0; r++) {
        for (let k = ck - r; k <= ck + r; k++) { if (k < 0 || k >= nz) continue;
          for (let j = cj - r; j <= cj + r; j++) { if (j < 0 || j >= ny) continue;
            for (let i = ci - r; i <= ci + r; i++) { if (i < 0 || i >= nx) continue;
              const c = i + nx * (j + ny * k);
              for (let q = start[c]; q < start[c + 1]; q++) {
                const v = items[q]; if (filter && !filter(v)) continue;
                const dx = pos[v*3]-x, dy = pos[v*3+1]-y, dz = pos[v*3+2]-z, d = dx*dx+dy*dy+dz*dz;
                if (d < bd) { bd = d; best = v; }
              } } } }
      }
      return best;
    }
  };
}
const comp = (a, i, q) => q === 0 ? a.getX(i) : q === 1 ? a.getY(i) : q === 2 ? a.getZ(i) : a.getW(i);
/* entries: [{geo, matrix, remap}] ; skeleton or null */
function analyzeBody(entries, skeleton) {
  const skinned = !!skeleton;
  let total = 0; for (const e of entries) total += e.geo.attributes.position.count;
  const rawP = new Float32Array(total * 3), rawI = skinned ? new Uint16Array(total * 4) : null, rawW = skinned ? new Float32Array(total * 4) : null;
  const tris = [], entryOff = [];
  let off = 0; const v3 = new T.Vector3();
  for (const e of entries) {
    entryOff.push(off);
    const g = e.geo, pa = g.attributes.position, n = pa.count;
    for (let i = 0; i < n; i++) { v3.fromBufferAttribute(pa, i).applyMatrix4(e.matrix); rawP[(off+i)*3] = v3.x; rawP[(off+i)*3+1] = v3.y; rawP[(off+i)*3+2] = v3.z; }
    if (skinned) {
      const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
      for (let i = 0; i < n; i++) for (let q = 0; q < 4; q++) {
        const bi = comp(si, i, q); rawI[(off+i)*4+q] = e.remap ? Math.max(0, e.remap[bi]) : bi; rawW[(off+i)*4+q] = comp(sw, i, q);
      }
    }
    if (g.index) { const ix = g.index; for (let t = 0; t < ix.count; t++) tris.push(ix.getX(t) + off); }
    else for (let t = 0; t < n; t++) tris.push(t + off);
    off += n;
  }
  // bounds
  let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < total; i++) { const x = rawP[i*3], y = rawP[i*3+1], z = rawP[i*3+2];
    if (y < minY) minY = y; if (y > maxY) maxY = y; if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; }
  const H = maxY - minY, unit = 1; // bind space is the page's metre-scaled world for every avatar
  // weld
  const q = H * 1e-4, map = new Map(), remap = new Int32Array(total);
  const wP = [], wI = [], wW = [];
  for (let i = 0; i < total; i++) {
    const key = Math.round(rawP[i*3]/q) + ',' + Math.round(rawP[i*3+1]/q) + ',' + Math.round(rawP[i*3+2]/q);
    let id = map.get(key);
    if (id === undefined) { id = wP.length / 3; map.set(key, id); wP.push(rawP[i*3], rawP[i*3+1], rawP[i*3+2]);
      if (skinned) for (let k = 0; k < 4; k++) { wI.push(rawI[i*4+k]); wW.push(rawW[i*4+k]); } }
    remap[i] = id;
  }
  const n = wP.length / 3, pos = new Float32Array(wP);
  const T3 = [];
  for (let t = 0; t < tris.length; t += 3) { const a = remap[tris[t]], b = remap[tris[t+1]], c = remap[tris[t+2]]; if (a !== b && b !== c && a !== c) T3.push(a, b, c); }
  const tri = new Uint32Array(T3);
  const nrm = new Float32Array(n * 3);
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t], b = tri[t+1], c = tri[t+2];
    const ux = pos[b*3]-pos[a*3], uy = pos[b*3+1]-pos[a*3+1], uz = pos[b*3+2]-pos[a*3+2];
    const vx = pos[c*3]-pos[a*3], vy = pos[c*3+1]-pos[a*3+1], vz = pos[c*3+2]-pos[a*3+2];
    const cx = uy*vz-uz*vy, cy = uz*vx-ux*vz, cz = ux*vy-uy*vx;
    for (const v of [a, b, c]) { nrm[v*3] += cx; nrm[v*3+1] += cy; nrm[v*3+2] += cz; }
  }
  for (let i = 0; i < n; i++) { const l = Math.hypot(nrm[i*3], nrm[i*3+1], nrm[i*3+2]) || 1; nrm[i*3] /= l; nrm[i*3+1] /= l; nrm[i*3+2] /= l; }
  const B = { n, pos, nrm, tri, skinned, skeleton, skinIdx: skinned ? new Uint16Array(wI) : null, skinW: skinned ? new Float32Array(wW) : null,
    minY, maxY, H, unit, label: new Uint8Array(n), side: new Int8Array(n), t: new Float32Array(n), vY: new Float32Array(n) };
  const cx = (minX + maxX) / 2; B.cx = cx;
  // landmarks
  const lm = { shoulder: {}, hand: {}, hip: {}, ankle: {} };
  let boneCats = null;
  if (skinned) {
    const tmp = new T.Matrix4();
    const bp = skeleton.bones.map((b, i) => new T.Vector3().setFromMatrixPosition(tmp.copy(skeleton.boneInverses[i]).invert()));
    const nm = skeleton.bones.map(b => b.name.toLowerCase().replace(/^.*[:|]/, ''));
    boneCats = nm.map(boneCat);
    const pick = (test, side, mode, ref) => {
      let best = -1, bv = Infinity;
      nm.forEach((n, i) => {
        if (!test(n)) return;
        if (side && Math.sign(bp[i].x - cx) !== side) return;
        const v = mode === 'minAbsX' ? Math.abs(bp[i].x - cx) : mode === 'maxY' ? -bp[i].y : mode === 'minY' ? bp[i].y : bp[i].distanceTo(ref);
        if (v < bv) { bv = v; best = i; }
      });
      return best >= 0 ? bp[best].clone() : null;
    };
    const finger = /thumb|index|middle|ring|pinky|finger|little/;
    for (const sd of [1, -1]) {
      lm.shoulder[sd] = pick(n => /arm/.test(n) && !/fore|lower|elbow|twist|roll/.test(n) && !/hand/.test(n) && !finger.test(n), sd, 'minAbsX');
      if (lm.shoulder[sd]) lm.hand[sd] = pick(n => /hand|wrist/.test(n) && !finger.test(n), sd, 'near', lm.shoulder[sd]);
      lm.hip[sd] = pick(n => /upleg|thigh|upperleg|upper_leg/.test(n), sd, 'maxY') || pick(n => /leg/.test(n), sd, 'maxY');
      lm.ankle[sd] = pick(n => /foot|ankle/.test(n) && !/toe/.test(n), sd, 'maxY');
    }
    const neck = pick(n => /neck/.test(n), 0, 'minY'), head = pick(n => /head/.test(n) && !/top|end/.test(n), 0, 'minY');
    B.neckY = neck ? neck.y : head ? head.y - 0.03 * H : minY + 0.84 * H;
    B.headBaseY = head ? head.y : B.neckY + 0.05 * H;
  } else {
    B.neckY = minY + 0.84 * H; B.headBaseY = minY + 0.87 * H;
  }
  for (const sd of [1, -1]) {
    if (!lm.shoulder[sd]) lm.shoulder[sd] = new T.Vector3(cx + sd * 0.1 * H, minY + 0.81 * H, 0);
    if (!lm.hip[sd]) lm.hip[sd] = new T.Vector3(cx + sd * 0.055 * H, minY + 0.52 * H, 0);
    if (!lm.ankle[sd]) lm.ankle[sd] = new T.Vector3(cx + sd * 0.06 * H, minY + 0.045 * H, 0);
  }
  B.crotchY = (lm.hip[1].y + lm.hip[-1].y) / 2;
  const vspan = Math.max(1e-6, B.neckY - B.crotchY);
  // labels
  if (skinned) {
    const acc = new Float32Array(7);
    for (let i = 0; i < n; i++) {
      acc.fill(0);
      for (let k = 0; k < 4; k++) acc[boneCats[B.skinIdx[i*4+k]]] += B.skinW[i*4+k];
      let bl = 0; for (let c = 1; c < 7; c++) if (acc[c] > acc[bl]) bl = c;
      B.label[i] = bl;
    }
  } else {
    for (let i = 0; i < n; i++) {
      const x = pos[i*3] - cx, y = pos[i*3+1];
      let L;
      if (y > B.neckY && Math.abs(x) < 0.09 * H) L = y < B.headBaseY ? NECK : HEAD;
      else if (y > B.crotchY - 0.06 * H && Math.abs(x) > 0.125 * H) L = ARM;
      else if (y < minY + 0.045 * H) L = FOOT;
      else if (y < B.crotchY) L = LEG;
      else L = TORSO;
      B.label[i] = L;
    }
  }
  // hands for unrigged or missing hand bones: farthest arm verts
  for (const sd of [1, -1]) {
    if (lm.hand[sd]) continue;
    let far = null, fd = -1; const S = lm.shoulder[sd];
    for (let i = 0; i < n; i++) if ((B.label[i] === ARM || B.label[i] === HAND) && Math.sign(pos[i*3] - cx) === sd) {
      const d = Math.hypot(pos[i*3]-S.x, pos[i*3+1]-S.y, pos[i*3+2]-S.z); if (d > fd) { fd = d; far = i; } }
    lm.hand[sd] = far !== null ? new T.Vector3(pos[far*3], pos[far*3+1], pos[far*3+2]).lerp(S, 0.12) : new T.Vector3(cx + sd * 0.35 * H, minY + 0.5 * H, 0);
  }
  for (let i = 0; i < n; i++) {
    const x = pos[i*3], y = pos[i*3+1], z = pos[i*3+2], sd = x >= cx ? 1 : -1, L = B.label[i];
    B.side[i] = sd; B.vY[i] = (y - B.crotchY) / vspan;
    if (L === ARM || L === HAND) {
      const S = lm.shoulder[sd], Hd = lm.hand[sd];
      const dx = Hd.x - S.x, dy = Hd.y - S.y, dz = Hd.z - S.z, l2 = dx*dx + dy*dy + dz*dz || 1;
      let t = ((x - S.x) * dx + (y - S.y) * dy + (z - S.z) * dz) / l2;
      if (!skinned && L === ARM && t > 0.86) { B.label[i] = HAND; }
      B.t[i] = B.label[i] === HAND ? Math.max(t, 1) : t;
    } else if (L === LEG || L === FOOT) {
      const Hp = lm.hip[sd], A = lm.ankle[sd];
      const dx = A.x - Hp.x, dy = A.y - Hp.y, dz = A.z - Hp.z, l2 = dx*dx + dy*dy + dz*dz || 1;
      const t = ((x - Hp.x) * dx + (y - Hp.y) * dy + (z - Hp.z) * dz) / l2;
      B.t[i] = L === FOOT ? Math.max(t, 1) : t;
    }
  }
  // centres and facing
  let sz = 0, sc = 0, hz = 0, hc = 0, hz0 = Infinity, hz1 = -Infinity, fz = 0, fc = 0;
  for (let i = 0; i < n; i++) {
    const L = B.label[i], z = pos[i*3+2];
    if (L === TORSO && B.vY[i] > 0.5 && B.vY[i] < 0.9) { sz += z; sc++; }
    if (L === HEAD) { hz += z; hc++; if (z < hz0) hz0 = z; if (z > hz1) hz1 = z; }
    if (L === FOOT) { fz += z; fc++; }
  }
  B.cz = sc ? sz / sc : 0;
  B.headCZ = hc ? hz / hc : B.cz; B.headDepth = hc ? (hz1 - hz0) / 2 : 0.1 * unit;
  const ankZ = (lm.ankle[1].z + lm.ankle[-1].z) / 2;
  B.face = fc && (fz / fc) < ankZ - 0.002 * unit ? -1 : 1;
  B.headTopY = maxY;
  B.ankleY = (lm.ankle[1].y + lm.ankle[-1].y) / 2;
  B.shoulderX = Math.max(0.05 * H, (Math.abs(lm.shoulder[1].x - cx) + Math.abs(lm.shoulder[-1].x - cx)) / 2);
  B.lm = lm;
  B.hash = buildHash(pos, n, 0.025 * unit);
  B.weld = remap; B.entryOff = entryOff;
  return B;
}
function measureBody(B) {
  const u = B.unit, span = B.neckY - B.crotchY, band = 0.012 * u;
  const idx = [];
  for (let i = 0; i < B.n; i++) if (B.label[i] === TORSO || B.label[i] === LEG) idx.push(i);
  idx.sort((a, b) => B.pos[a*3+1] - B.pos[b*3+1]);
  const ys = idx.map(i => B.pos[i*3+1]);
  const lower = y => { let lo = 0, hi = ys.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ys[m] < y) lo = m + 1; else hi = m; } return lo; };
  const circ = y => {
    const pts = [];
    for (let k = lower(y - band); k < ys.length && ys[k] <= y + band; k++) { const i = idx[k]; pts.push([B.pos[i*3], B.pos[i*3+2]]); }
    if (pts.length < 24) return 0;
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length-2], lo[lo.length-1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length-2], up[up.length-1], p) <= 0) up.pop(); up.push(p); }
    const hull = lo.slice(0, -1).concat(up.slice(0, -1));
    let per = 0; for (let i = 0; i < hull.length; i++) { const a = hull[i], b = hull[(i + 1) % hull.length]; per += Math.hypot(a[0]-b[0], a[1]-b[1]); }
    return per;
  };
  const scan = (v0, v1, pickMax) => { let best = pickMax ? 0 : Infinity; for (let s = 0; s <= 8; s++) { const c = circ(B.crotchY + (v0 + (v1 - v0) * s / 8) * span); if (!c) continue; best = pickMax ? Math.max(best, c) : Math.min(best, c); } return best === Infinity ? 0 : best; };
  const cm = v => Math.round(v / u * 100);
  return { height: cm(B.H), chest: cm(scan(0.62, 0.78, true)), waist: cm(scan(0.25, 0.5, false)), hips: cm(scan(-0.12, 0.12, true)), inseam: cm(B.crotchY - B.minY) };
}

