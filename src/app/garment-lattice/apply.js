/* ================= Garment lattice: up to two free-form lattices per garment, applied before or after fitting =================
   Pre fitting  : deforms the imported shape (source space) before it is fitted and bound, so the fit follows the new shape.
   Post fitting : deforms the fitted result (bind space, on top of sculpting), live, without refitting.
   Each lattice keeps its box from when it was made, so it does not drift when the shape under it changes. */
const GL_MAX = 2, GL_RES_MAX = 8;
const glBoxArr = b => [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
const glArrBox = a => new T.Box3(new T.Vector3(a[0], a[1], a[2]), new T.Vector3(a[3], a[4], a[5]));
function glOf(e) { if (!e.glatt) e.glatt = []; return e.glatt; }
function glNew(stage, n) { return { stage, n: n.slice(), d: new Float32Array(n[0] * n[1] * n[2] * 3), box: null }; }
/* apply a list of lattices in order, in place, on a flat xyz array */
function glDeform(P, list) {
  const n3 = P.length / 3; let tmp = null;
  for (const L of list) { if (!lattActive(L) || !L.box) continue; tmp = tmp || new Float32Array(P.length); latticePoints(P, n3, glArrBox(L.box), L, tmp); P.set(tmp); }
}
function glBoxOf(arrs) {
  const b = new T.Box3(); const v = new T.Vector3();
  for (const P of arrs) for (let i = 0; i < P.length; i += 3) b.expandByPoint(v.set(P[i], P[i + 1], P[i + 2]));
  const pad = b.getSize(new T.Vector3()).multiplyScalar(0.04).addScalar(0.002); b.min.sub(pad); b.max.add(pad);
  return b;
}
const glList = (e, stage) => (e.glatt || []).filter(L => L.stage === stage);

/* ---------- pre fitting: called from fitAndBind on each source part (source space, before placement) ---------- */
function glPreApply(src, geo) {
  const pre = (src.glatt || []).filter(L => L.stage === 'pre' && lattActive(L)); if (!pre.length) return;
  const a = geo.attributes.position; glDeform(a.array, pre); a.needsUpdate = true;
  if (geo.attributes.normal) geo.computeVertexNormals();
}
/* source positions (source space) after the pre lattices before index k */
function glPreInput(e, k) {
  const src = e.custom; if (!src) return [];
  const before = (e.glatt || []).slice(0, k).filter(L => L.stage === 'pre');
  return src.parts.map(p => { const P = p.geo.attributes.position.array.slice(); glDeform(P, before); return P; });
}

/* ---------- post fitting: offsets on the fitted, sculpted shape (bind space) ---------- */
function glPostApply(e, fresh) {
  const ts = editTargetsOf(e); if (!e.fitPos || e.fitPos.length !== ts.length) return;
  const posts = glList(e, 'post').filter(lattActive);
  const old = !fresh && e.lattOff && e.lattOff.length === ts.length ? e.lattOff : null;
  if (!posts.length && !old) { e.lattOff = null; return; }
  e.lattOff = posts.length ? [] : null;
  ts.forEach((t, k) => {
    const fp = e.fitPos[k], base = fp.slice();
    if (old && old[k] && old[k].length === base.length) for (let i = 0; i < base.length; i++) base[i] -= old[k][i];
    let out = base;
    if (posts.length) { out = base.slice(); glDeform(out, posts); const off = new Float32Array(out.length); for (let i = 0; i < out.length; i++) off[i] = out[i] - base[i]; e.lattOff.push(off); }
    fp.set(out);
    const pa = t.geometry.attributes.position; if (pa.array.length === out.length) { pa.array.set(out); pa.needsUpdate = true; }
    if (!e.proxy) t.geometry.computeVertexNormals(); t.geometry.computeBoundingSphere();
  });
  deformFromProxy(e);
}
/* fitted shape (bind space, with sculpting) after the post lattices before index k */
function glPostInput(e, k) {
  const ts = editTargetsOf(e); if (!e.fitPos) return [];
  const before = (e.glatt || []).slice(0, k).filter(L => L.stage === 'post');
  return ts.map((t, j) => { const P = e.fitPos[j].slice(), o = e.lattOff && e.lattOff[j];
    if (o && o.length === P.length) for (let i = 0; i < P.length; i++) P[i] -= o[i];
    glDeform(P, before); return P; });
}
function glMakeBox(e, k) { const L = e.glatt[k]; L.box = glBoxArr(glBoxOf(L.stage === 'pre' ? glPreInput(e, k) : glPostInput(e, k))); }

