/* ---------- Cloth dynamics (experimental): painted mask, fabric settings, gravity and wind, previewed live on the cage ----------
   e.cloth = { w, p }: w holds one Float32Array per edit target (the cage, or the garment when it has none), one value per
   welded point, 0 = follows the body exactly, 1 = free to move up to Max distance; p holds the fabric and force settings.
   Play runs a position based solver on the cage in the viewport (stretch and bend constraints, a tether of
   Max distance x mask back to the fitted shape, collision with the body, gravity and wind). It never changes the fit:
   Stop puts every point back. On export the mask goes to the garment's vertex colours and the settings onto its mesh
   (GLB node extras, FBX user properties), so the data can drive the cloth tools of other apps and engines. */
const CLOTH_PRESETS = {
  cotton: ['Cotton', { stretch: 85, bend: 35, weight: 40, damping: 25, drag: 40 }],
  denim: ['Denim', { stretch: 95, bend: 70, weight: 70, damping: 35, drag: 30 }],
  silk: ['Silk', { stretch: 75, bend: 8, weight: 15, damping: 12, drag: 70 }],
  leather: ['Leather', { stretch: 98, bend: 85, weight: 85, damping: 45, drag: 20 }],
  knit: ['Wool knit', { stretch: 55, bend: 45, weight: 55, damping: 35, drag: 35 }],
  rubber: ['Rubber', { stretch: 40, bend: 60, weight: 60, damping: 20, drag: 15 }]
};
const CLOTH_DEF = () => ({ preset: 'cotton', ...CLOTH_PRESETS.cotton[1], maxDist: 10, thick: 5, friction: 30, gravity: 100, gDir: [0, -1, 0], wind: 0, wDir: [0, 0, -1], turb: 30, iters: 8 });
const CL_TIPS = {
  mask: 'Paint where the fabric may move. White moves freely, black follows the body exactly, grey may drift up to part of Max distance. Right click erases, Shift smooths, Shift + right click clamps. Ctrl Z undoes a stroke.',
  grad: 'Fills the mask from black at the top of the garment to white at the hem: a quick start for skirts, coats and capes.',
  preset: 'Fills the fabric sliders with typical values. Moving a slider afterwards makes it Custom.',
  stretch: 'How much the fabric resists stretching. High keeps its length like woven cotton; low gives like rubber or a thin knit.',
  bend: 'How much the fabric resists folding. Low falls in soft folds like silk; high stays stiff like leather.',
  weight: 'How heavy the fabric is. Heavy fabric is pushed around less by the wind.',
  damping: 'How quickly movement dies down. Low keeps swinging, high settles fast.',
  drag: 'How much the air holds the fabric back and how strongly the wind catches it.',
  maxDist: 'How far a fully white point may move away from the fitted shape. Grey points get their share of it. This is the same idea as the max distance mask in Unreal and Unity cloth.',
  thick: 'The distance the fabric keeps from the skin while it moves.',
  friction: 'How much the fabric grips the body where it touches it.',
  gravity: 'Strength of gravity. Drag the amber arrow in the viewport to tilt it.',
  wind: 'Wind speed. Drag the cyan arrow in the viewport to point it anywhere.',
  wHead: 'Turns the wind around the body: 0° blows toward the front, 180° toward the back.',
  turb: 'Gusts: how much the wind changes over time and across the garment.',
  iters: 'Solver steps per frame. Higher holds the fabric stiffer and more accurate, but is slower on dense cages.',
  play: 'Runs the simulation in the viewport. Painting pauses while it plays; Stop puts the garment back to its fitted shape.',
  dirs: 'Points gravity straight down and the wind toward the back again.',
  export: 'Export writes the mask as vertex colours on the garment and these settings as properties of its mesh. Turn it on in the Export window.'
};
const CL_IC = {
  cloth: '<path d="M4 17.5V3"/><path d="M4 4c3-1.6 5 1.6 8 0s4-.8 4-.8v8s-1-.6-4 .8-5-1.6-8 0"/>',
  play: '<path d="M6.5 4.5v11l9-5.5z"/>',
  stop: '<rect x="5" y="5" width="10" height="10" rx="1.5"/>',
  dirs: '<path d="M10 3v11M6.5 10.5 10 14l3.5-3.5"/><path d="M3 17h14"/>'
};
let CL = null;     // the running preview
let CLA = null;    // the two direction arrows in the viewport
let clDrag = null;
const clNorm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clClone = c => c ? { w: c.w ? c.w.map(a => a && a.slice()) : null, p: c.p ? { ...c.p, gDir: (c.p.gDir || [0, -1, 0]).slice(), wDir: (c.p.wDir || [0, 0, -1]).slice() } : null } : null;
const CL_OK = new WeakSet();   // settings objects already completed with the defaults
function clothOf(e) {
  if (!e.cloth || typeof e.cloth !== 'object') e.cloth = { w: null, p: null };
  if (e.cloth.p && CL_OK.has(e.cloth.p)) return e.cloth;
  const d = CLOTH_DEF(); e.cloth.p = { ...d, ...(e.cloth.p || {}) }; CL_OK.add(e.cloth.p);
  if (!Array.isArray(e.cloth.p.gDir) || e.cloth.p.gDir.length !== 3) e.cloth.p.gDir = d.gDir;
  if (!Array.isArray(e.cloth.p.wDir) || e.cloth.p.wDir.length !== 3) e.cloth.p.wDir = d.wDir;
  return e.cloth;
}
function clothWeights(e) {
  const c = clothOf(e), ts = editTargetsOf(e);
  if (!c.w || c.w.length !== ts.length) c.w = ts.map(() => null);
  return ts.map((t, k) => { const m = weldOf(t.geometry).m; if (!c.w[k] || c.w[k].length !== m) c.w[k] = new Float32Array(m); return c.w[k]; });
}
const hasClothMask = e => !!(e && e.cloth && Array.isArray(e.cloth.w) && e.cloth.w.some(a => a && a.some(x => x > 0)));

