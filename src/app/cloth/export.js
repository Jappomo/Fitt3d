/* ---------- export: the mask on every garment vertex, through the cage binding ---------- */
function clothVertexMask(e, k) {
  if (!SETTINGS.exp.clothSim || !hasClothMask(e) || isAcc(e)) return null;
  const t = targetsOf(e)[k]; if (!t) return null;
  const n = t.geometry.attributes.position.count, out = new Float32Array(n), Wt = clothWeights(e), px = e.proxy;
  if (px && !px.acc) {
    const bd = px.binds && px.binds[k], w = Wt[0]; if (!bd || !bd.map || !w) return null;
    const cw = weldOf(px.mesh.geometry), tr = px.topo.tris, v = new Float32Array(bd.m);
    for (let i = 0; i < bd.m; i++) { const f = bd.tri[i]; let s = 0; for (let c = 0; c < 3; c++) s += bd.bary[i*3+c] * (w[cw.map[tr[f*3+c]]] || 0); v[i] = Math.min(1, Math.max(0, s)); }
    for (let j = 0; j < n && j < bd.map.length; j++) out[j] = v[bd.map[j]];
  } else {
    const w = Wt[k]; if (!w) return null; const map = weldOf(t.geometry).map;
    for (let j = 0; j < n; j++) out[j] = w[map[j]] || 0;
  }
  return out;
}
/* the settings as they travel with the mesh: plain numbers, with the units in the names */
function clothExportProps(e, ch) {
  const P = clothOf(e).p, r = x => Math.round(x * 1000) / 1000, g = clNorm(P.gDir), w = clNorm(P.wDir);
  return { version: 1, maskChannel: ch, mask: 'white 1 = moves freely up to maxDistanceCm, black 0 = follows the skin',
    preset: P.preset, stretchStiffness: P.stretch / 100, bendStiffness: P.bend / 100, weight: P.weight / 100, damping: P.damping / 100, airDrag: P.drag / 100,
    maxDistanceCm: P.maxDist, thicknessMm: P.thick, friction: P.friction / 100,
    gravityScale: P.gravity / 100, gravityDir: g.map(r), windSpeedMs: P.wind, windDir: w.map(r), turbulence: P.turb / 100, solverIterations: P.iters };
}
/* FBX: user properties on the mesh model (Blender shows them as custom properties) */
function clothFbxProps(cp, pS, pD) {
  const out = [];
  for (const [k, v] of Object.entries(cp)) {
    const nm = 'fitt3dCloth_' + k;
    if (Array.isArray(v)) ['X', 'Y', 'Z'].forEach((a, i) => out.push([pS(nm + a), pS('double'), pS('Number'), pS('U'), pD(v[i])]));
    else if (typeof v === 'number') out.push([pS(nm), pS('double'), pS('Number'), pS('U'), pD(v)]);
    else out.push([pS(nm), pS('KString'), pS(''), pS('U'), pS(String(v))]);
  }
  return out;
}
/* one RGBA colour per vertex from the mask: all three colour channels, or one channel with the rest white */
function clothRGBA(mask, ch) {
  const n = mask.length, c = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const v = mask[i];
    if (ch === 'rgb') { c[i*4] = c[i*4+1] = c[i*4+2] = v; c[i*4+3] = 1; }
    else { c[i*4] = c[i*4+1] = c[i*4+2] = c[i*4+3] = 1; c[i*4 + { r: 0, g: 1, b: 2, a: 3 }[ch]] = v; } }
  return c;
}
