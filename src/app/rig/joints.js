/* ---------- initial joint layout on the target body ---------- */
function rigInitialJoints(R, B) {
  const Fr = R.F, Ft = rigFeatures(B), nb = R.nb, P = R.bones.map(b => b.P.clone());
  const ar = [Fr.minY, Fr.crotch, Fr.neck, Fr.maxY], at = [Ft.minY, Ft.crotch, Ft.neck, Ft.maxY];
  const mapY = y => { let k = y < ar[1] ? 0 : y < ar[2] ? 1 : 2; const t = (y - ar[k]) / ((ar[k+1] - ar[k]) || 1); return at[k] + t * (at[k+1] - at[k]); };
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const wR = cl(Ft.chestW / Fr.chestW, 0.4, 2.5), dR = cl(Ft.chestD / Fr.chestD, 0.4, 2.5);
  const done = new Uint8Array(nb);
  // spine, neck, head: centred in the torso section at the mapped height
  for (const b of R.bones) {
    if (!b.main || R.armOf[b.i] || R.legOf[b.i]) continue;
    const yt = mapY(b.P.y), lr = rigCentral(R.B, b.P.y), lt = rigCentral(B, yt);
    if (rigSide(R, b) === 0 && lr && lt) {
      const w = cl(lt.w / (lr.w || 1), 0.4, 2.5), dz = cl(lt.dz / (lr.dz || 1), 0.4, 2.5);
      P[b.i].set(lt.c.x + (b.P.x - lr.c.x) * w, yt, lt.c.z + (b.P.z - lr.c.z) * dz);
    } else {   // clavicles
      P[b.i].set(Ft.cx + (b.P.x - Fr.cx) * wR, yt, (lt ? lt.c.z : 0) + (b.P.z - (lr ? lr.c.z : 0)) * dR);
    }
    done[b.i] = 1;
  }
  // arms: rotate and scale the reference arm from the shoulder onto the line to the target hand tip
  for (const sd of [1, -1]) {
    const arm = R.bones.filter(b => b.main && R.armOf[b.i] === sd);
    const up = R.bones[R.slot.arm[sd]]; if (!up) continue;
    const lr = rigCentral(R.B, up.P.y), lt = rigCentral(B, mapY(up.P.y));
    const St = rigV(Ft.cx + (up.P.x - Fr.cx) * wR, mapY(up.P.y), (lt ? lt.c.z : 0) + (up.P.z - (lr ? lr.c.z : 0)) * dR);
    const dr = Fr.tip[sd].clone().sub(up.P), dt = Ft.tip[sd].clone().sub(St), k = dt.length() / (dr.length() || 1);
    const Rq = new T.Quaternion().setFromUnitVectors(dr.clone().normalize(), dt.clone().normalize());
    const map = v => St.clone().add(v.clone().sub(up.P).applyQuaternion(Rq).multiplyScalar(k));
    const dn = dt.clone().normalize(), dnr = dr.clone().normalize(), rad = 0.09 * Ft.H;
    P[up.i].copy(St); done[up.i] = 1;
    let handShift = rigV(), hand = null;
    for (const b of arm) {
      if (b === up) continue;
      const J = map(b.P);
      if (b.i === R.slot.fore[sd] || b.i === R.slot.hand[sd]) {
        const lt2 = rigSlice(B, J, dn, rad).sort((a, c) => a.c.distanceTo(J) - c.c.distanceTo(J))[0];
        const lr2 = rigSlice(R.B, b.P, dnr, 0.09 * Fr.H).sort((a, c) => a.c.distanceTo(b.P) - c.c.distanceTo(b.P))[0];
        if (lt2 && lr2) { const s = lt2.c.clone().add(b.P.clone().sub(lr2.c).applyQuaternion(Rq).multiplyScalar(k)); if (b.i === R.slot.hand[sd]) { handShift = s.clone().sub(J); hand = b; } J.copy(s); }
      }
      P[b.i].copy(J); done[b.i] = 1;
    }
    if (hand) for (const b of arm) if (R.fingers.has(b.i)) P[b.i].add(handShift);
  }
  // legs: sections just below the crotch down to the foot
  for (const sd of [1, -1]) {
    for (const b of R.bones) {
      if (!b.main || R.legOf[b.i] !== sd) continue;
      const ys = Math.min(b.P.y, Fr.crotch - 0.03 * Fr.H), yt = mapY(b.P.y), yts = mapY(ys);
      const px = Ft.cx + (b.P.x - Fr.cx) * wR;
      const pick = (ls, cx, x) => ls.filter(l => sd * (l.c.x - cx) > 0).sort((a, c) => Math.abs(a.c.x - x) - Math.abs(c.c.x - x))[0];
      const lr = pick(rigSlice(R.B, rigV(0, ys, 0), UP), Fr.cx, b.P.x), lt = pick(rigSlice(B, rigV(0, yts, 0), UP), Ft.cx, px);
      if (lr && lt) { const w = cl(lt.w / (lr.w || 1), 0.4, 2.5); P[b.i].set(lt.c.x + (b.P.x - lr.c.x) * w, yt, lt.c.z + (b.P.z - lr.c.z) * w); }
      else P[b.i].set(px, yt, b.P.z);
      done[b.i] = 1;
    }
  }
  return P;
}

/* ---------- joint orientations and helper joints follow the main joints ---------- */
function rigDerive(R, Pm) {
  const nb = R.nb, P = Pm.map(v => v.clone()), Qd = new Array(nb).fill(null), K = new Float32Array(nb).fill(1);
  const mainAnc = i => { let p = R.bones[i].parent; while (p >= 0 && !R.bones[p].main) p = R.bones[p].parent; return p; };
  for (const b of R.bones) {
    if (!b.main) continue;
    const mk = b.kids.filter(k => R.bones[k].main); let q = null;
    if (mk.length && mainAnc(b.i) >= 0) {
      const mr = rigV(), mt = rigV(); mk.forEach(k => { mr.add(R.bones[k].P); mt.add(Pm[k]); }); mr.divideScalar(mk.length); mt.divideScalar(mk.length);
      const vr = mr.sub(b.P), vt = mt.sub(Pm[b.i]);
      if (vr.length() > 1e-4 && vt.length() > 1e-4) { K[b.i] = vt.length() / vr.length(); q = new T.Quaternion().setFromUnitVectors(vr.normalize(), vt.normalize()); }
    }
    Qd[b.i] = q;
  }
  // bones without their own direction take their parent's turn
  for (const b of R.bones) if (b.main && !Qd[b.i]) { let p = mainAnc(b.i); while (p >= 0 && !Qd[p]) p = mainAnc(p); Qd[b.i] = p >= 0 ? Qd[p].clone() : new T.Quaternion(); if (p >= 0) K[b.i] = K[p]; }
  for (const b of R.bones) {
    if (b.main) continue;
    const a = mainAnc(b.i); if (a < 0) { Qd[b.i] = new T.Quaternion(); continue; }
    Qd[b.i] = Qd[a].clone(); K[b.i] = K[a];
    P[b.i] = Pm[a].clone().add(b.P.clone().sub(R.bones[a].P).applyQuaternion(Qd[a]).multiplyScalar(Math.min(2, K[a])));
  }
  const Q = R.bones.map(b => Qd[b.i].clone().multiply(b.Q));
  return { P, Q };
}

