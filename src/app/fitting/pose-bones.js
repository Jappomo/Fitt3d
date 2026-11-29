/* ---------- pose bones ---------- */
const BIND_SLOTS = [['pelvis', 'Pelvis', 0], ['chest', 'Chest', 0], ['neck', 'Neck', 0], ['head', 'Head', 0],
  ['arm', 'Shoulder', 2], ['fore', 'Elbow', 2], ['hand', 'Wrist', 2], ['thigh', 'Hip', 2], ['shin', 'Knee', 2], ['foot', 'Ankle', 2]];
S.boneMap = {};
/* auto-detect the joints the poser needs; user choices from Map binding override the guesses */
function findPoseBones(noRest) {
  if (!S.skeleton) return null;
  if (!noRest) restPose();
  return detectPoseBones(S.poseBones || S.skeleton.bones, S.B ? S.B.cx : 0, S.boneMap);
}
/* the poser's joints for any list of bones: names are only a first guess, the structure fills gaps and the
   Map binding (map) has the last word. Used for the avatar, the Build rig reference and its preview. */
function detectPoseBones(bones, cx, map) {
  const out = { arm: {}, fore: {}, thigh: {}, shin: {}, hand: {}, foot: {}, pelvis: null, chest: null, neck: null, head: null, auto: {} };
  const list = bones.map(b => ({ b, n: b.name.toLowerCase().replace(/^.*[:|]/, ''), p: b.getWorldPosition(new T.Vector3()) }));
  const finger = /thumb|index|middle|ring|pinky|finger|little|carpal|metacarp/, helper = /twist|roll|share|helper|corrective|_end$|nub|tip$|(^|[^a-z])ik([^a-z]|$)|ctrl|control|target|pole|effector|socket|attach|weapon|gun|prop/;
  // bones that carry skin weights win over helper / IK chains that share a name (UE ik_hand_l, ik_foot_l…)
  const skin = S.skeleton ? new Set(S.skeleton.bones) : null;
  const pick1 = (test, sd, score, skinOnly) => { let best = null, bv = Infinity; for (const e of list) { if (!test(e.n) || helper.test(e.n)) continue; if (skinOnly && !skin.has(e.b)) continue; if (sd && Math.sign(e.p.x - cx) !== sd) continue; const v = score(e); if (v < bv) { bv = v; best = e.b; } } return best; };
  const pick = (test, sd, score) => (skin && pick1(test, sd, score, true)) || pick1(test, sd, score, false);
  const realParent = b => { let p = b && b.parent; while (p && p.isBone && helper.test(p.name.toLowerCase())) p = p.parent; return p && p.isBone ? p : null; };
  for (const sd of [1, -1]) {
    out.arm[sd] = pick(n => (/arm|shldr|humerus|bicep/.test(n)) && !/fore|lower|elbow/.test(n) && !/hand/.test(n) && !finger.test(n), sd, e => Math.abs(e.p.x - cx));
    out.fore[sd] = pick(n => /forearm|lowerarm|lower_arm|elbow|ulna|radius/.test(n), sd, e => Math.abs(e.p.x - cx));
    out.hand[sd] = pick(n => /hand|wrist/.test(n) && !finger.test(n), sd, e => Math.abs(e.p.x - cx));
    out.thigh[sd] = pick(n => /upleg|thigh|upperleg|upper_leg|femur/.test(n), sd, e => -e.p.y);
    out.shin[sd] = pick(n => /(leg|calf|shin|knee|tibia)/.test(n) && !/upleg|thigh|upperleg|upper_leg/.test(n), sd, e => -e.p.y);
    out.foot[sd] = pick(n => /foot|ankle/.test(n) && !/toe/.test(n), sd, e => -e.p.y);
    // structural fallback: walk up from the wrist and ankle when names are unfamiliar
    if (out.hand[sd]) { if (!out.fore[sd]) out.fore[sd] = realParent(out.hand[sd]); if (!out.arm[sd] && out.fore[sd]) out.arm[sd] = realParent(out.fore[sd]); }
    if (out.foot[sd]) { if (!out.shin[sd]) out.shin[sd] = realParent(out.foot[sd]); if (!out.thigh[sd] && out.shin[sd]) out.thigh[sd] = realParent(out.shin[sd]); }
  }
  out.pelvis = pick(n => /pelvis|hips|hip$|root_?hip/.test(n), 0, e => e.p.y);
  out.chest = pick(n => /spine|chest/.test(n), 0, e => -e.p.y);
  out.neck = pick(n => /neck/.test(n), 0, e => e.p.y);
  out.head = pick(n => /head/.test(n) && !/top|end/.test(n), 0, e => e.p.y);
  // overrides
  const byName = new Map(bones.map(b => [b.name, b]));
  for (const [slot, , paired] of BIND_SLOTS) {
    const m = map && map[slot];
    if (paired) for (const sd of [1, -1]) { out.auto[slot + sd] = out[slot][sd]; if (m && m[sd] && byName.has(m[sd])) out[slot][sd] = byName.get(m[sd]); }
    else { out.auto[slot] = out[slot]; if (m && typeof m === 'string' && byName.has(m)) out[slot] = byName.get(m); }
  }
  return out;
}
const _pq = new T.Quaternion(), _qw = new T.Quaternion(), _ax = new T.Vector3();
function rotWorld(bone, ax, ay, az, deg) {
  if (!bone || !deg) return;
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_pq);
  _qw.setFromAxisAngle(_ax.set(ax, ay, az), deg * Math.PI / 180);
  const local = _pq.clone().invert().multiply(_qw).multiply(_pq);
  bone.quaternion.premultiply(local);
  bone.updateWorldMatrix(false, true);
}
/* which side of the body a joint is really on (+1 = +X), from where it sits in the rest pose, so a raise always lifts the
   arm away from the body whatever the avatar's facing or how the Left / Right columns were mapped */
function boneSide(bone, sd) {
  if (!bone) return sd; const x = bone.getWorldPosition(new T.Vector3()).x - (S.B ? S.B.cx : 0);
  return Math.abs(x) > 1e-4 ? Math.sign(x) : sd;
}
function applyFitPose(p, bones) {
  const b = bones || (F && F.bones);
  if (!S.skeleton || !b || !p) return;
  restPose(); S.charRoot.updateMatrixWorld(true);
  const fs = S.B.face || 1;
  for (const sd of [1, -1]) {
    const sa = boneSide(b.arm[sd], sd), sl = boneSide(b.thigh[sd], sd);
    rotWorld(b.arm[sd], 0, 0, 1, sa * p.armRaise);
    rotWorld(b.arm[sd], 1, 0, 0, -fs * p.armFwd);
    rotWorld(b.fore[sd], 1, 0, 0, -fs * p.elbow);
    rotWorld(b.thigh[sd], 0, 0, 1, sl * p.legSpread);
    rotWorld(b.shin[sd], 1, 0, 0, fs * p.knee);
    if (b.foot && b.foot[sd]) { if (p.footTwist) rotWorld(b.foot[sd], 0, 1, 0, boneSide(b.foot[sd], sd) * p.footTwist); if (p.footPitch) rotWorld(b.foot[sd], 1, 0, 0, fs * p.footPitch); }
  }
  S.charRoot.updateMatrixWorld(true);
}

