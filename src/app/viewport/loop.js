/* ---------------- loop ---------------- */
const clock = new T.Clock(); let time = 0;
let lastFrame = 0;
function tick(now) {
  const cap = SETTINGS.render.cap;
  if (cap && now - lastFrame < 1000 / cap - 2) { requestAnimationFrame(tick); return; }
  lastFrame = now;
  const dt = Math.min(0.05, clock.getDelta()); time += dt;
  if (S.fitting || S.sculpting || S.measuring || S.exporting || S.accMode || S.zEditing) { /* pose held while fitting, sculpting, measuring or slicing */ }
  else if (S.mixer && S.action) S.mixer.update(dt);
  else if (S.skeleton) applyGenericPose(S.pose, time);
  if (VS) vsFrame(dt);
  tickReveals(now);
  controls.update();
  if (typeof uiFrame === 'function') uiFrame(dt, now);
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}


