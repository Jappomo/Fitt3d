/* ================= Accessories: solid or partly solid objects (helmets, bags, belts, straps) =================
   An accessory keeps its modelled shape. A painted Deform mask marks the parts that bend with the body
   (a backpack's straps); everything else is solid and follows one spot on the body as a single unit.
   Placement is set with a gizmo or a two-point snap, and the shape is edited with a lattice. */
const ACC_DEFAULT = () => ({ mask: null, xform: null, latt: null, influence: 4, cage: 2.5, ease: 4, parent: false, joint: null });
const isAcc = e => !!e && e.kind === 'accessory';
const poseZero = p => !p || Object.values(p).every(v => !v);
// the pose the accessory was fitted in (Pose to match); everything about it is built and edited in that pose
function accPose(e) { if (e && e.custom && !poseZero(e.custom.pose) && S.skeleton) applyFitPose(e.custom.pose, findPoseBones()); else restPose(); }
function accOf(e) { if (!e.acc) e.acc = ACC_DEFAULT(); return e.acc; }

