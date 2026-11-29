/* ================= custom garments: import, pose-match, fit, bind ================= */
const POSE_SLIDERS = [
  ['armRaise', 'Arms raise', -30, 90, '°'], ['armFwd', 'Arms forward', -30, 80, '°'], ['elbow', 'Elbows bend', 0, 120, '°'],
  ['legSpread', 'Legs apart', -10, 45, '°'], ['knee', 'Knees bend', 0, 90, '°'],
  ['footPitch', 'Feet tilt', -45, 60, '°'], ['footTwist', 'Feet turn', -45, 45, '°']
];
const PLACE_SLIDERS = [
  ['scale', 'Scale', 50, 200, '%', 1], ['y', 'Lift', -40, 40, 'cm', 0.5], ['z', 'Forward / back', -30, 30, 'cm', 0.5],
  ['x', 'Sideways', -30, 30, 'cm', 0.5], ['rot', 'Turn', -180, 180, '°', 1], ['tilt', 'Upright fix', -90, 90, '°', 90]
];
const FIT_SLIDERS = [
  ['ease', 'Ease from skin', 0, 30, 'mm', 0.5], ['conform', 'Conform to body', 0, 100, '%', 1], ['proxy', 'Cage size', 1.5, 8, 'cm', 0.5], ['smoothW', 'Weight smoothing', 0, 20, '', 1]
];
const FIT_TIPS = {
  'place.scale': 'Uniform scale of the garment. 100% is the file size after unit detection: centimetre and millimetre files are converted to metres automatically, and garments from the same pipeline as the avatar reuse its scale.',
  'place.y': 'Moves the garment up or down before fitting, in centimetres. Use it when the garment was not modelled at the avatar\'s height.',
  'place.z': 'Moves the garment toward the front (positive) or back of the avatar, in centimetres.',
  'place.x': 'Moves the garment left or right, in centimetres. Normally 0, since the garment is centred on the avatar automatically.',
  'place.rot': 'Turns the garment around the vertical axis. Use 180° if it was exported facing backwards.',
  'place.tilt': 'Rotates the garment 90° around the side axis. Use it when a file was exported Z-up or Y-up and the garment appears lying down.',
  'pose.armRaise': 'Raises (positive) or lowers both upper arms from the bind pose, rotating around the front axis. Match the arm angle the garment was modelled in: a T-pose garment on an A-pose avatar needs about +50°.',
  'pose.armFwd': 'Swings both arms forward (positive) or back, for sleeves modelled reaching forward.',
  'pose.elbow': 'Bends both forearms forward, for sleeves modelled with bent elbows.',
  'pose.legSpread': 'Opens the legs sideways, for trousers or skirts modelled with a wide stance.',
  'pose.knee': 'Bends both knees backward, for garments modelled in a seated or bent-leg pose.',
  'pose.footPitch': 'Tilts both feet: positive points the toes down (like a high heel), negative lifts them. Match the angle the shoes were modelled at.',
  'pose.footTwist': 'Turns both feet around the leg: positive turns the toes outward, negative inward. Use it when shoes were modelled with the feet pointing out.',
  'place.gizmo': 'Drag the gizmo in the viewport to move, rotate or scale the garment (W, E, R switch mode). Reset position puts it back where it was imported.',
  'fit.ease': 'Minimum gap between the cage and the skin, in millimetres. It is always enforced: anything closer is pushed out. Raise it to leave room for layers underneath or to stop skin poking through; 0 hugs the skin.',
  'fit.conform': 'How strongly the cage is pulled in toward the body where the garment is looser than the ease. 0% keeps the original drape, 100% shrink-wraps it. Pushing out of the skin always happens, whatever this is set to.',
  'fit.proxy': 'Cell size of the low-resolution cage that drives your mesh. Smaller cages follow the body closely; larger cages keep more of the garment\'s original silhouette. Your mesh rides on the cage either way, so its folds and trims keep their shape.',
  'fit.parts': 'The separate pieces of the model. Shell: the fabric itself, it gets the cage. Overlay: pockets, patches, collars or an inner layer sitting on the shell; they follow the shell without a cage of their own. Rigid: buttons, rivets, zipper pulls and other small hard parts; they ride on the shell as solid objects and never bend. Roles are picked automatically, change any of them here.',
  'fit.cageSrc': 'Where the cage is built from. Custom uses a cage mesh you load (FBX, GLB or OBJ, exported in the same place and scale as the garment); it is rebuilt at the Cage size density. Garment/Object follows the object\'s own shape. Avatar builds a smooth cage from the patch of skin the object covers (grown a little to close gaps), which is much easier to deform for belts, straps, harnesses and other thin or holey pieces. Very tight gaps are then harder to push through, which sculpting can fix.',
  'fit.smoothW': 'How many times the skin weights are blurred across the cage. Higher values give softer bending at shoulders, elbows and hips; lower values follow each bone more tightly.',
  'autoPose': 'Samples the outer part of each sleeve and trouser leg and sets Arms raise, Arms forward and Legs apart so the limbs sit inside them. Fine-tune the result by hand.',
  'seeThrough': 'Shows the garment semi-transparent while you place it, so you can see the body inside it. It does not affect the result.'
};
const tipIcon = (key, label) => FIT_TIPS[key] ? `<span class="tip" tabindex="0" role="button" data-tip="${FIT_TIPS[key].replace(/"/g, '&quot;')}" aria-label="About ${label}: ${FIT_TIPS[key].replace(/"/g, '&quot;')}">?</span>` : '';
S.customLib = new Map(); let customSeq = 0; let F = null;

async function parseModel(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!['glb', 'gltf', 'fbx', 'obj'].includes(ext)) throw new Error('ext');
  const buf = await file.arrayBuffer();
  if (ext === 'glb' || ext === 'gltf') {
    const g = await new Promise((res, rej) => new T.GLTFLoader().parse(ext === 'gltf' ? new TextDecoder().decode(buf) : buf, '', res, rej));
    return { root: g.scene, clips: g.animations || [] };
  }
  if (ext === 'fbx') { const r = new T.FBXLoader().parse(buf, ''); return { root: r, clips: r.animations || [] }; }
  return { root: new T.OBJLoader().parse(new TextDecoder().decode(buf)), clips: [] };
}

