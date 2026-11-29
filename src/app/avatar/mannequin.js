/* ---------------- SDF mannequin ---------------- */
function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
function evalPrim(p, x, y, z) {
  if (p.type === 'e') {
    let dx = x - p.cx, dy = y - p.cy, dz = z - p.cz;
    if (p.rot) { const c = p.cr, s = p.sr; const rx = c * dx + s * dy, ry = -s * dx + c * dy; dx = rx; dy = ry; }
    const ax = dx / p.rx, ay = dy / p.ry, az = dz / p.rz;
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const bx = dx / (p.rx * p.rx), by = dy / (p.ry * p.ry), bz = dz / (p.rz * p.rz);
    const k1 = Math.sqrt(bx * bx + by * by + bz * bz) || 1e-9;
    return k0 * (k0 - 1) / k1;
  }
  // round cone (iq)
  const bax = p.bx - p.ax, bay = p.by - p.ay, baz = p.bz - p.az;
  const l2 = bax * bax + bay * bay + baz * baz, rr = p.r1 - p.r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pax = x - p.ax, pay = y - p.ay, paz = z - p.az;
  const yy = pax * bax + pay * bay + paz * baz, zz = yy - l2;
  const xvx = pax * l2 - bax * yy, xvy = pay * l2 - bay * yy, xvz = paz * l2 - baz * yy;
  const x2 = xvx * xvx + xvy * xvy + xvz * xvz, y2 = yy * yy * l2, z2 = zz * zz * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - p.r2;
  if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - p.r1;
  return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - p.r1;
}
const DEF_BODY = { height: 175, shoulders: 42, chest: 96, waist: 78, hips: 98, limbs: 1 };
const BODY_SLIDERS = [
  ['height', 'Height', 150, 200, 1, 'cm'], ['shoulders', 'Shoulder width', 34, 52, 1, 'cm'],
  ['chest', 'Chest', 78, 124, 1, 'cm'], ['waist', 'Waist', 58, 116, 1, 'cm'],
  ['hips', 'Hips', 80, 126, 1, 'cm'], ['limbs', 'Limb build', 0.8, 1.3, 0.01, '×']
];
function ellPerim(a, b) { return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))); }
const A_POSE = 40 * Math.PI / 180;
function mannequinSpec(P) {
  const s = P.height / 175, L = P.limbs;
  const shx = Math.max(0.15, P.shoulders / 200 - 0.025);
  const qc = 0.68, qw = 0.78, qh = 0.72;
  const chA = P.chest / 100 * 1.0 / ellPerim(1, qc);
  const waA = P.waist / 100 * 1.0 / ellPerim(1, qw);
  const hiA = P.hips / 100 * 0.88 / ellPerim(1, qh);
  const hipx = Math.min(0.125, Math.max(0.075, hiA * 0.55));
  const bones = [];
  const B = (name, parent, x, y, z) => { bones.push({ name, parent, pos: new T.Vector3(x, y, z) }); };
  B('Hips', null, 0, 0.97 * s, 0);
  B('Spine', 'Hips', 0, 1.08 * s, 0);
  B('Spine1', 'Spine', 0, 1.24 * s, 0);
  B('Neck', 'Spine1', 0, 1.45 * s, -0.01 * s);
  B('Head', 'Neck', 0, 1.55 * s, 0);
  const prims = [];
  const E = (bone, k, cx, cy, cz, rx, ry, rz, rot = 0) => prims.push({ type: 'e', bone, k, cx, cy, cz, rx, ry, rz, rot, cr: Math.cos(rot), sr: Math.sin(rot) });
  const C = (bone, k, a, b, r1, r2) => prims.push({ type: 'c', bone, k, ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, r1, r2 });
  const V = (x, y, z) => new T.Vector3(x, y, z);
  E('Spine1', 0.07 * s, 0, 1.27 * s, 0, chA, 0.17 * s, chA * qc);
  E('Spine', 0.07 * s, 0, 1.08 * s, 0.005 * s, waA, 0.13 * s, waA * qw);
  E('Hips', 0.06 * s, 0, 0.93 * s, -0.01 * s, hiA, 0.12 * s, hiA * qh);
  C('Neck', 0.03 * s, V(0, 1.36 * s, -0.015 * s), V(0, 1.56 * s, 0), 0.056 * s, 0.05 * s);
  E('Head', 0.03 * s, 0, 1.645 * s, 0.012 * s, 0.078 * s, 0.105 * s, 0.098 * s);
  E('Head', 0.03 * s, 0, 1.585 * s, 0.04 * s, 0.058 * s, 0.05 * s, 0.06 * s);
  for (const sg of [1, -1]) {
    const S = sg > 0 ? 'Left' : 'Right';
    const dir = V(sg * Math.sin(A_POSE), -Math.cos(A_POSE), 0);
    const sh = V(sg * 0.035 * s, 1.4 * s, -0.01 * s);
    const arm = V(sg * shx, 1.4 * s, -0.01 * s);
    const fore = arm.clone().addScaledVector(dir, 0.285 * s);
    const hand = fore.clone().addScaledVector(dir, 0.25 * s);
    const up = V(sg * hipx, 0.93 * s, 0), knee = V(sg * (hipx + 0.005), 0.505 * s, 0.01 * s);
    const foot = V(sg * (hipx + 0.01), 0.085 * s, -0.015 * s);
    B(S + 'Shoulder', 'Spine1', sh.x, sh.y, sh.z);
    B(S + 'Arm', S + 'Shoulder', arm.x, arm.y, arm.z);
    B(S + 'ForeArm', S + 'Arm', fore.x, fore.y, fore.z);
    B(S + 'Hand', S + 'ForeArm', hand.x, hand.y, hand.z);
    B(S + 'UpLeg', 'Hips', up.x, up.y, up.z);
    B(S + 'Leg', S + 'UpLeg', knee.x, knee.y, knee.z);
    B(S + 'Foot', S + 'Leg', foot.x, foot.y, foot.z);
    C(S + 'Shoulder', 0.05 * s, V(0, 1.385 * s, -0.015 * s), V(sg * shx, 1.4 * s, -0.015 * s), 0.062 * s, 0.047 * s * L);
    E(S + 'Arm', 0.03 * s, arm.x, arm.y, arm.z, 0.047 * s * L, 0.05 * s * L, 0.047 * s * L);
    C(S + 'Arm', 0.02 * s, arm, fore, 0.05 * s * L, 0.038 * s * L);
    C(S + 'ForeArm', 0.015 * s, fore, hand, 0.037 * s * L, 0.026 * s * L);
    const hc = hand.clone().addScaledVector(dir, 0.085 * s);
    E(S + 'Hand', 0.015 * s, hc.x, hc.y, hc.z, 0.024 * s, 0.085 * s, 0.045 * s, sg * A_POSE);
    E('Hips', 0.04 * s, sg * hiA * 0.45, 0.88 * s, -0.055 * s, hiA * 0.5, 0.085 * s, hiA * qh * 0.6);
    C(S + 'UpLeg', 0.05 * s, up, knee, 0.09 * s * L, 0.056 * s * L);
    C(S + 'Leg', 0.02 * s, knee, foot, 0.054 * s * L, 0.035 * s * L);
    const cm = knee.clone().lerp(foot, 0.3); cm.z -= 0.015 * s;
    E(S + 'Leg', 0.03 * s, cm.x, cm.y, cm.z, 0.052 * s * L, 0.1 * s, 0.055 * s * L);
    C(S + 'Foot', 0.025 * s, foot, V(sg * (hipx + 0.015), 0.035 * s, 0.13 * s), 0.042 * s, 0.03 * s);
    E(S + 'Foot', 0.025 * s, sg * (hipx + 0.01), 0.04 * s, -0.01 * s, 0.035 * s, 0.04 * s, 0.045 * s);
  }
  for (const p of prims) {
    let mn, mx;
    if (p.type === 'e') { const r = Math.max(p.rx, p.ry, p.rz); mn = [p.cx - r, p.cy - r, p.cz - r]; mx = [p.cx + r, p.cy + r, p.cz + r]; }
    else { const r = Math.max(p.r1, p.r2); mn = [Math.min(p.ax, p.bx) - r, Math.min(p.ay, p.by) - r, Math.min(p.az, p.bz) - r]; mx = [Math.max(p.ax, p.bx) + r, Math.max(p.ay, p.by) + r, Math.max(p.az, p.bz) + r]; }
    p.x0 = mn[0]; p.y0 = mn[1]; p.z0 = mn[2]; p.x1 = mx[0]; p.y1 = mx[1]; p.z1 = mx[2];
  }
  const reach = shx + 0.72 * s * Math.sin(A_POSE) + 0.08;
  return { s, bones, prims, bounds: { x0: -reach, x1: reach, y0: -0.02, y1: 1.79 * s, z0: -0.2 * s, z1: 0.26 * s } };
}
function sdfFull(prims, x, y, z) {
  let d = evalPrim(prims[0], x, y, z);
  for (let i = 1; i < prims.length; i++) d = smin(d, evalPrim(prims[i], x, y, z), prims[i].k);
  return d;
}
function sdfBand(prims, x, y, z, band) {
  let d = 1e9;
  for (let i = 0; i < prims.length; i++) {
    const p = prims[i];
    const dx = Math.max(p.x0 - x, 0, x - p.x1), dy = Math.max(p.y0 - y, 0, y - p.y1), dz = Math.max(p.z0 - z, 0, z - p.z1);
    const db = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (db > (d < band ? d : band) + p.k) continue;
    const di = evalPrim(p, x, y, z);
    d = d === 1e9 ? di : smin(d, di, p.k);
  }
  return d === 1e9 ? band : d;
}
function surfaceNets(F, nx, ny, nz, ox, oy, oz, cell) {
  const I = (i, j, k) => i + nx * (j + ny * k);
  const cellV = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const cor = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
  const edges = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const v = F[I(i + cor[c][0], j + cor[c][1], k + cor[c][2])]; cv[c] = v; if (v < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      const va = cv[a], vb = cv[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      sx += cor[a][0] + (cor[b][0] - cor[a][0]) * t; sy += cor[a][1] + (cor[b][1] - cor[a][1]) * t; sz += cor[a][2] + (cor[b][2] - cor[a][2]) * t; n++;
    }
    cellV[I(i, j, k)] = pos.length / 3;
    pos.push(ox + (i + sx / n) * cell, oy + (j + sy / n) * cell, oz + (k + sz / n) * cell);
  }
  const idx = [];
  const quad = (a, b, c, d) => { if (a >= 0 && b >= 0 && c >= 0 && d >= 0) idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const in0 = F[I(i, j, k)] < 0;
    if (in0 !== (F[I(i + 1, j, k)] < 0)) quad(cellV[I(i, j - 1, k - 1)], cellV[I(i, j, k - 1)], cellV[I(i, j, k)], cellV[I(i, j - 1, k)]);
    if (in0 !== (F[I(i, j + 1, k)] < 0)) quad(cellV[I(i - 1, j, k - 1)], cellV[I(i, j, k - 1)], cellV[I(i, j, k)], cellV[I(i - 1, j, k)]);
    if (in0 !== (F[I(i, j, k + 1)] < 0)) quad(cellV[I(i - 1, j - 1, k)], cellV[I(i, j - 1, k)], cellV[I(i, j, k)], cellV[I(i - 1, j, k)]);
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}
function buildMannequin(P, material) {
  const sp = mannequinSpec(P), prims = sp.prims, bd = sp.bounds;
  const cell = 0.0085 * sp.s, band = cell * 3;
  const nx = Math.ceil((bd.x1 - bd.x0) / cell) + 1, ny = Math.ceil((bd.y1 - bd.y0) / cell) + 1, nz = Math.ceil((bd.z1 - bd.z0) / cell) + 1;
  const F = new Float32Array(nx * ny * nz);
  let o = 0;
  for (let k = 0; k < nz; k++) { const z = bd.z0 + k * cell;
    for (let j = 0; j < ny; j++) { const y = bd.y0 + j * cell;
      for (let i = 0; i < nx; i++, o++) F[o] = sdfBand(prims, bd.x0 + i * cell, y, z, band); } }
  const { pos, idx } = surfaceNets(F, nx, ny, nz, bd.x0, bd.y0, bd.z0, cell);
  const nv = pos.length / 3, nrm = new Float32Array(nv * 3);
  const boneNames = sp.bones.map(b => b.name), boneIndex = Object.fromEntries(boneNames.map((n, i) => [n, i]));
  for (const p of prims) p.bi = boneIndex[p.bone];
  const skinI = new Uint16Array(nv * 4), skinW = new Float32Array(nv * 4);
  const e = 0.002 * sp.s, sig = 0.012 * sp.s, acc = new Float32Array(boneNames.length), dist = new Float32Array(prims.length);
  for (let v = 0; v < nv; v++) {
    let x = pos[v*3], y = pos[v*3+1], z = pos[v*3+2];
    for (let it = 0; it < 2; it++) {
      const gx = sdfFull(prims, x + e, y, z) - sdfFull(prims, x - e, y, z);
      const gy = sdfFull(prims, x, y + e, z) - sdfFull(prims, x, y - e, z);
      const gz = sdfFull(prims, x, y, z + e) - sdfFull(prims, x, y, z - e);
      const gl = Math.hypot(gx, gy, gz) || 1;
      const nxv = gx / gl, nyv = gy / gl, nzv = gz / gl;
      if (it === 0) { const d = sdfFull(prims, x, y, z); x -= nxv * d; y -= nyv * d; z -= nzv * d; }
      else { nrm[v*3] = nxv; nrm[v*3+1] = nyv; nrm[v*3+2] = nzv; }
    }
    pos[v*3] = x; pos[v*3+1] = y; pos[v*3+2] = z;
    acc.fill(0); let dmin = 1e9;
    for (let p = 0; p < prims.length; p++) { dist[p] = evalPrim(prims[p], x, y, z); if (dist[p] < dmin) dmin = dist[p]; }
    for (let p = 0; p < prims.length; p++) acc[prims[p].bi] += Math.exp(-(dist[p] - dmin) / sig);
    const top = [...acc.keys()].sort((a, b) => acc[b] - acc[a]).slice(0, 4);
    let sum = 0; for (const b of top) sum += acc[b];
    top.forEach((b, q) => { skinI[v*4+q] = b; skinW[v*4+q] = acc[b] / sum; });
  }
  // orient triangles outward
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t+1], c = idx[t+2];
    const ux = pos[b*3]-pos[a*3], uy = pos[b*3+1]-pos[a*3+1], uz = pos[b*3+2]-pos[a*3+2];
    const vx = pos[c*3]-pos[a*3], vy = pos[c*3+1]-pos[a*3+1], vz = pos[c*3+2]-pos[a*3+2];
    const cx = uy*vz-uz*vy, cy = uz*vx-ux*vz, cz = ux*vy-uy*vx;
    const sx = nrm[a*3]+nrm[b*3]+nrm[c*3], sy = nrm[a*3+1]+nrm[b*3+1]+nrm[c*3+1], sz = nrm[a*3+2]+nrm[b*3+2]+nrm[c*3+2];
    if (cx*sx + cy*sy + cz*sz < 0) { idx[t+1] = c; idx[t+2] = b; }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.BufferAttribute(nrm, 3));
  geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(skinI, 4));
  geo.setAttribute('skinWeight', new T.Float32BufferAttribute(skinW, 4));
  geo.setIndex(new T.BufferAttribute(idx, 1));
  const mesh = new T.SkinnedMesh(geo, material);
  mesh.name = 'Mannequin';
  const bones = sp.bones.map(b => { const bo = new T.Bone(); bo.name = b.name; return bo; });
  sp.bones.forEach((b, i) => {
    const bo = bones[i];
    if (b.parent) { const pi = boneIndex[b.parent]; bo.position.copy(b.pos).sub(sp.bones[pi].pos); bones[pi].add(bo); }
    else { bo.position.copy(b.pos); mesh.add(bo); }
    bo.userData.rest = bo.position.clone();
  });
  mesh.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(bones);
  mesh.bind(skeleton, new T.Matrix4());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

