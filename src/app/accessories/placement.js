/* ---------- geometry in the scene: placement -> lattice -> gizmo transform ---------- */
function accPlacedGeos(e) {
  const src = e.custom, M = placeMatrix(src);
  const geos = src.parts.map(p => { const g = p.geo.clone(); g.applyMatrix4(M); return g; });
  const box = lattBox(geos), A = accOf(e);
  if (lattActive(A.latt)) geos.forEach(g => applyLattice(g, box, A.latt));
  if (A.xform) { const X = new T.Matrix4().fromArray(A.xform); geos.forEach(g => g.applyMatrix4(X)); }
  return { geos, box };
}

/* placed + lattice-deformed shape and its weld are cached; a gizmo move only transforms them */
function accPlacedCached(e) {
  const src = e.custom, A = accOf(e), L = A.latt;
  const key = JSON.stringify(src.place) + '|' + (lattActive(L) ? L.n.join('x') + ':' + Array.from(L.d).map(v => v.toFixed(5)).join(',') : '-');
  let c = e._accCache;
  if (!c || c.key !== key || c.src !== src) {
    const M = placeMatrix(src), geos = src.parts.map(p => { const g = p.geo.clone(); g.applyMatrix4(M); return g; });
    const box = lattBox(geos); if (lattActive(L)) geos.forEach(g => applyLattice(g, box, L));
    c = e._accCache = { key, src, geos, welds: geos.map(g => weldGeo(g)) };
  }
  const X = A.xform ? new T.Matrix4().fromArray(A.xform) : null, v = new T.Vector3();
  const geos = c.geos.map(g => { const q = g.clone(); if (X) q.applyMatrix4(X); return q; });
  const welds = c.welds.map(w => { if (!X) return w; const pos = new Float32Array(w.pos.length);
    for (let i = 0; i < w.m; i++) { v.fromArray(w.pos, i * 3).applyMatrix4(X); v.toArray(pos, i * 3); } return { ...w, pos }; });
  return { geos, welds };
}
