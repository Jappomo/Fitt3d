/* ---------- per-frame: fps + gizmo ---------- */
const fpsState = { n: 0, t: 0 };
function uiFrame(dt, now) {
  fpsState.n++; fpsState.t += dt;
  if (fpsState.t >= 0.5) { $('#fpsText').textContent = `${Math.round(fpsState.n / fpsState.t)} fps`; fpsState.n = 0; fpsState.t = 0; }
  drawGizmo(); updateBindMarkers(); if (typeof updateScaleRing === 'function') updateScaleRing();
}

