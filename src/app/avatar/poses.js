/* ---------------- poses ---------------- */
function restPose() {
  if (!S.rest) return;
  for (const r of S.rest) { r.b.position.copy(r.p); r.b.quaternion.copy(r.q); r.b.scale.copy(r.s); }
  if (S.charRoot) S.charRoot.updateMatrixWorld(true);
}
const POSE_GROUPS = [['Pose', [['rest', 'Bind'], ['relax', 'Idle'], ['apose', 'A pose'], ['tpose', 'T pose']]], ['Animation', [['idle', 'Idle'], ['walk', 'Walk'], ['run', 'Run']]]];
function poseRig() {
  if (!S.skeleton) return null;
  if (S._pr && S._prFor === S.skeleton) return S._pr;
  const b = findPoseBones(); if (!b) return null;
  const elev = {};
  for (const sd of [1, -1]) {
    if (b.arm[sd] && b.hand[sd]) { const s = b.arm[sd].getWorldPosition(new T.Vector3()), h = b.hand[sd].getWorldPosition(new T.Vector3()); elev[sd] = Math.atan2(h.y - s.y, Math.abs(h.x - s.x)) * 180 / Math.PI; }
    else elev[sd] = -40;
  }
  S._pr = { b, elev }; S._prFor = S.skeleton; return S._pr;
}
function applyGenericPose(p, t) {
  restPose();
  if (p === 'rest') return;
  const r = poseRig(); if (!r) return;
  const b = r.b, fs = (S.B && S.B.face) || 1;
  const armTo = (sd, deg) => rotWorld(b.arm[sd], 0, 0, 1, boneSide(b.arm[sd], sd) * (deg - r.elev[sd]));
  const X = (bone, deg) => rotWorld(bone, 1, 0, 0, -fs * deg);
  if (p === 'relax') { for (const sd of [1, -1]) { armTo(sd, -72); X(b.fore[sd], 8); } }
  else if (p === 'apose') { armTo(1, -45); armTo(-1, -45); }
  else if (p === 'tpose') { armTo(1, 0); armTo(-1, 0); }
  else if (p === 'idle') {
    const br = Math.sin(t * 1.7);
    for (const sd of [1, -1]) { armTo(sd, -70 + 1.5 * br); X(b.fore[sd], 10); }
    rotWorld(b.chest, 1, 0, 0, fs * 1.2 * br); rotWorld(b.pelvis, 0, 0, 1, 1.2 * Math.sin(t * 0.6));
    rotWorld(b.head, 0, 1, 0, 10 * Math.sin(t * 0.45));
  } else if (p === 'walk') {
    const ph = t * 4.4, sn = Math.sin(ph);
    rotWorld(b.pelvis, 0, 1, 0, 5 * sn); rotWorld(b.chest, 0, 1, 0, -7 * sn);
    X(b.thigh[1], 24 * sn); X(b.thigh[-1], -24 * sn);
    X(b.shin[1], -42 * Math.max(0, Math.cos(ph))); X(b.shin[-1], -42 * Math.max(0, -Math.cos(ph)));
    for (const sd of [1, -1]) { armTo(sd, -72); X(b.arm[sd], -sd * 20 * sn); X(b.fore[sd], 20); }
  } else if (p === 'run') {
    const ph = t * 8.5, sn = Math.sin(ph);
    rotWorld(b.chest, 1, 0, 0, fs * 8); rotWorld(b.pelvis, 0, 1, 0, 7 * sn); rotWorld(b.chest, 0, 1, 0, -10 * sn);
    X(b.thigh[1], 48 * sn + 8); X(b.thigh[-1], -48 * sn + 8);
    X(b.shin[1], -95 * Math.max(0, Math.cos(ph)) - 20); X(b.shin[-1], -95 * Math.max(0, -Math.cos(ph)) - 20);
    for (const sd of [1, -1]) { armTo(sd, -70); X(b.arm[sd], -sd * 42 * sn); X(b.fore[sd], 85); }
  } else if (p === 'wave') {
    armTo(1, -70); X(b.fore[1], 8);
    armTo(-1, 55); rotWorld(b.fore[-1], 0, 0, 1, -(55 + 22 * Math.sin(t * 7)));
    rotWorld(b.head, 0, 0, 1, 4);
  }
}
function setPose(p) {
  if (S.action) { S.action.stop(); S.action = null; }
  S.pose = p;
  if (String(p).startsWith('clip:') && S.mixer) {
    const clip = S.clips[+p.slice(5)]; if (clip) { restPose(); S.action = S.mixer.clipAction(clip); S.action.reset().play(); }
  } else if (typeof slotClip === 'function' && SLOT[p] && slotClip(p)) {
    restPose(); if (!S.mixer) S.mixer = new T.AnimationMixer(S.charRoot.children[0]);
    S.action = S.mixer.clipAction(slotClip(p)); S.action.reset().play();
  } else restPose();
  renderPoses();
  if (FC.mode === 'clip') requestAnimationFrame(() => fitCheckSync(true));
}

