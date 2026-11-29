/* ---------- thumbnails ---------- */
function makeThumb(src) {
  if (!src) return null;
  const N = 192, rt = new T.WebGLRenderTarget(N, N, { samples: 4 });
  rt.texture.encoding = T.sRGBEncoding;
  const sc = new T.Scene();
  sc.add(new T.HemisphereLight(0xffffff, 0x8a8f86, 0.9));
  const dl = new T.DirectionalLight(0xffffff, 1.1); dl.position.set(1.5, 2.5, 3); sc.add(dl);
  const g = new T.Group();
  for (const p of src.parts) g.add(new T.Mesh(p.geo, p.material));
  sc.add(g); g.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(g), c = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3());
  const cam = new T.PerspectiveCamera(28, 1, 0.001, 1e6);
  const dist = Math.max(s.x, s.y) / (2 * Math.tan(14 * Math.PI / 180)) * 1.12 + s.z / 2;
  cam.position.copy(c).add(new T.Vector3(0.18, 0.08, 1).normalize().multiplyScalar(dist)); cam.lookAt(c);
  cam.near = dist / 100; cam.far = dist * 10; cam.updateProjectionMatrix();
  const prevRT = renderer.getRenderTarget(), prevAlpha = renderer.getClearAlpha(), prevCol = renderer.getClearColor(new T.Color());
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
  const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, px);
  renderer.setRenderTarget(prevRT); renderer.setClearColor(prevCol, prevAlpha);
  rt.dispose();
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N);
  for (let y = 0; y < N; y++) img.data.set(px.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4);
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL('image/png');
}

