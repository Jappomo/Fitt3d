window.addEventListener('unhandledrejection', () => { if (S.restoring && window.fittSplash) setTimeout(() => window.fittSplash.done(), 400); });
(async function boot() {
  const SP = v => { if (window.fittSplash) window.fittSplash.set(v); };
  SP(30);
  if (SETTINGS.exp.rustCore) rustCoreLoad();
  resize(); renderSliders(); renderPoses(); renderWearList(); renderLibrary();
  setOrbit('default'); setCam({ fov: VIEW.fov, min: VIEW.min, max: VIEW.max }); setBg(VIEW.bg);
  frameCamera(1.75);
  requestAnimationFrame(tick);
  SP(38);
  const hd = await hotData();
  const saved = (hd && hd.v ? hd : null) || await DB.getMeta('session');
  S.restoring = true;
  if (saved) applySavedUi(saved);
  applyUiMem();
  await nextFrame();
  let ok = false;
  if (saved && saved.avatar === 'imported') { const f = await DB.getMeta('avatarFile'); if (f && f.buf) ok = await loadCharacter(f.name, f.buf, false, { scaleMode: f.scaleMode || 'scale', key: f.key || undefined }); }
  SP(48);
  if (!ok) ok = await loadDefaultAvatar();
  if (!ok) { S.busy = true; buildMannequinChar(); S.busy = false; S.pose = 'rest'; renderPoses(); frameCamera(S.params.height / 100); toast('The default avatar could not load. Using the built-in mannequin.'); }
  SP(84);
  await restoreLibrary();
  renderDemos();
  SP(90);
  let restored = 0;
  if (saved && Array.isArray(saved.equipped) && saved.equipped.length) {
    S.busy = true;
    for (const id of saved.equipped) {
      const e = S.customLib.get(id); if (!e) continue;
      try { await ensureSource(e); if (!e.saved || !e.saved.fit) continue; await nextFrame(); bindCustomEntry(e); S.equipped.set(id, e); restored++; } catch (err) { console.error(err); }
    }
    S.layerOrder = saved.equipped.filter(id => S.equipped.has(id));
    S.busy = false;
    resolveLayers();
    S.selected = saved.selected && S.equipped.has(saved.selected) ? saved.selected : null;
    (saved.hidden || []).forEach(id => { const e = S.equipped.get(id); if (e) e.hidden = true; });
  }
  if (saved) {
    // always open in the bind pose
    if (saved.cam) { camera.position.fromArray(saved.cam.p); controls.target.fromArray(saved.cam.t); controls.update(); }
  }
  S.restoring = false;
  renderWearList(); applyView();
  status('Ready');
  await nextFrame(); await nextFrame();
  if (window.fittSplash) window.fittSplash.done();
  setTimeout(maybeStartTour, 1100);
  if (restored) toast(`Picked up where you left off: ${restored} garment${restored > 1 ? 's' : ''} back on.`);
})();

