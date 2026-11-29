/* ---------------- scene ---------------- */
const canvas = $('#view'), stage = $('#stage');
const renderer = new T.WebGLRenderer({ canvas, antialias: SETTINGS.render.aa !== false, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputEncoding = T.sRGBEncoding;
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.68;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
const scene = new T.Scene();
try { const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture; } catch (e) { /* optional */ }
const camera = new T.PerspectiveCamera(30, 1, 0.05, 60);
const controls = new T.OrbitControls(camera, canvas);
controls.enableDamping = true; controls.minDistance = 0.8; controls.maxDistance = 9; controls.maxPolarAngle = Math.PI * 0.53;
scene.add(new T.HemisphereLight(0xffffff, 0x7d857b, 0.35));
const key = new T.DirectionalLight(0xfff3e4, 1.25); key.position.set(2.2, 4, 3); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 2.2, bottom: -0.4, near: 0.5, far: 12 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
scene.add(key);
const rim = new T.DirectionalLight(0xdfeaff, 0.55); rim.position.set(-2.5, 2.5, -3.5); scene.add(rim);
const floor = new T.Mesh(new T.CircleGeometry(1.25, 96), new T.MeshStandardMaterial({ map: matTexture(), roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.013; floor.receiveShadow = true; scene.add(floor);
const bodyMat = new T.MeshStandardMaterial({ color: lin('#CBC3B6'), roughness: 0.58, metalness: 0, envMapIntensity: 0.7 });

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
function frameCamera(H = 1.75) {
  const fov = camera.fov * Math.PI / 180, aspect = Math.max(0.45, camera.aspect);
  const dist = (H * 0.62) / Math.tan(fov / 2) / Math.min(1, aspect * 1.25);
  controls.target.set(0, H * 0.53, 0);
  const dir = new T.Vector3(0.32, 0.12, 1).normalize();
  camera.position.copy(controls.target).addScaledVector(dir, dist);
  controls.update();
}

