/* ================= Rust core (experimental, Settings > Experimental > Use Rust core) =================
   The fitting maths is being ported to Rust (core/), compiled to assets/core/fitt3d_core.wasm.
   Each ported function has a JS twin that stays the default: with the setting off, or before the
   module has loaded, or if it fails to load, the JS version runs. Ported so far:
     bodySurface (fitting/fit-check.js): closest skin point + nearest body vertex, used by Fit check,
       with batched Clipping and Weights passes (one call for all points)
     bindToProxy, evalBinding (cage/binding.js): bind a garment to its cage, move it with the cage */
const RC = { ex: null, mem: null, out: null, loading: null, failed: false };
function rustCoreOn() { return !!(SETTINGS.exp.rustCore && RC.ex); }
function rustCoreLoad() {
  if (RC.ex || RC.loading || RC.failed) return RC.loading;
  RC.loading = (async () => {
    try {
      const { instance } = await WebAssembly.instantiate(await fetchAsset('core/fitt3d_core.wasm'), {});
      RC.ex = instance.exports; RC.mem = RC.ex.memory;
      console.info(`FITT3D Rust core v${RC.ex.rc_version()} loaded`);
      if (typeof fitCheckSync === 'function') fitCheckSync(true);
    } catch (err) { RC.failed = true; console.warn('Rust core unavailable, using JS', err); }
    RC.loading = null;
  })();
  return RC.loading;
}
// copy a typed array into module memory; returns the pointer (free with rcFree)
function rcPut(arr) {
  const p = RC.ex.rc_alloc(arr.byteLength);
  new arr.constructor(RC.mem.buffer, p, arr.length).set(arr);
  return p;
}
// copy any array-like into module memory as type Ctor (values converted like a typed-array set)
function rcPutAs(Ctor, arr) {
  const p = RC.ex.rc_alloc(arr.length * Ctor.BYTES_PER_ELEMENT);
  new Ctor(RC.mem.buffer, p, arr.length).set(arr);
  return p;
}
// scratch allocations for one call: put(...) many times, then done() frees them all
function rcScope() {
  const list = [];
  return {
    put(Ctor, arr) { if (!arr) return 0; const p = rcPutAs(Ctor, arr); list.push([p, arr.length * Ctor.BYTES_PER_ELEMENT]); return p; },
    alloc(Ctor, n) { const b = n * Ctor.BYTES_PER_ELEMENT, p = RC.ex.rc_alloc(b); list.push([p, b]); return p; },
    view(Ctor, p, n) { return new Ctor(RC.mem.buffer, p, n); },
    done() { for (const [p, b] of list) RC.ex.rc_free(p, b); list.length = 0; },
  };
}
const rcFree = (p, bytes) => RC.ex.rc_free(p, bytes);
// results of the last query; the view is rebuilt whenever memory has grown
function rcOut() {
  if (!RC.out || RC.out.buffer !== RC.mem.buffer) RC.out = new Float64Array(RC.mem.buffer, RC.ex.rc_out_ptr(), 9);
  return RC.out;
}
// surfaces are used right away (one Fit check pass), so only the last few are kept in module memory
const rcLive = [];

// Rust twin of bodySurface(PB, NB): same { query, PB, fine } interface and same results
function rcBodySurface(PB, NB) {
  const B = S.B, ex = RC.ex, n = B.n;
  const pos = PB instanceof Float32Array ? PB : new Float32Array(PB), nrm = NB instanceof Float32Array ? NB : new Float32Array(NB);
  const tri = B.tri instanceof Uint32Array ? B.tri : new Uint32Array(B.tri);
  const pp = rcPut(pos.subarray(0, n * 3)), pn = rcPut(nrm.subarray(0, n * 3)), pt = rcPut(tri);
  const h = ex.bs_new(pp, pn, n, pt, tri.length);
  rcFree(pp, n * 12); rcFree(pn, n * 12); rcFree(pt, tri.byteLength);
  const res = { t: -1, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, d: 0, dist: 0 };
  const surf = {
    PB,
    fine: { nearest: (x, y, z) => ex.bs_nearest_fine(h, x, y, z) },
    query(x, y, z) {
      if (!ex.bs_query(h, x, y, z)) return null;
      const o = rcOut();
      res.t = o[0]; res.x = o[1]; res.y = o[2]; res.z = o[3]; res.nx = o[4]; res.ny = o[5]; res.nz = o[6]; res.d = o[7]; res.dist = o[8];
      return res;
    },
    // batched Fit check Clipping: signed distance per point (0.06 when no body vertex is within 6 cm)
    clipBatch(W, m) {
      const sc = rcScope(), pp = sc.put(Float64Array, W.length === m * 3 ? W : W.subarray(0, m * 3)), po = sc.alloc(Float64Array, m);
      ex.bs_clip_batch(h, pp, m, po); const D = sc.view(Float64Array, po, m).slice(); sc.done(); return D;
    },
    // batched queries: [found, d, nx, ny, nz] per point
    queryBatch(P, m) {
      const sc = rcScope(), pp = sc.put(Float64Array, P.length === m * 3 ? P : P.subarray(0, m * 3)), po = sc.alloc(Float64Array, m * 5);
      ex.bs_query_batch(h, pp, m, po); const Q = sc.view(Float64Array, po, m * 5).slice(); sc.done(); return Q;
    },
    rust: true,
  };
  rcLive.push(h); while (rcLive.length > 4) ex.bs_free(rcLive.shift());
  return surf;
}

/* ---------- cage binding ---------- */
const isF32 = a => a instanceof Float32Array;

// Rust twin of bindToProxy(Wp, m, seeds, P, N, topo, hash). null = not handled here, run the JS.
function rcBindToProxy(Wp, m, seeds, P, N, topo, hash) {
  if (!hash || hash.pos !== P || !isF32(P) || !isF32(N) || !isF32(Wp) || !hash.h) return null;
  const ex = RC.ex, sc = rcScope(), pm = topo.m;
  try {
    const out = { m, tri: new Int32Array(m), bary: new Float32Array(m * 3), off: new Float32Array(m * 3) };
    const pt = sc.alloc(Int32Array, m), pb = sc.alloc(Float32Array, m * 3), po = sc.alloc(Float32Array, m * 3);
    const ok = ex.bp_bind(
      sc.put(Float32Array, Wp.subarray(0, m * 3)), m, seeds ? sc.put(Int32Array, seeds) : 0,
      sc.put(Float32Array, P.subarray(0, pm * 3)), sc.put(Float32Array, N.subarray(0, pm * 3)), N.tan ? sc.put(Float32Array, N.tan.subarray(0, pm * 3)) : 0, pm,
      sc.put(Uint32Array, topo.tris), topo.tris.length, sc.put(Int32Array, topo.start), sc.put(Int32Array, topo.nbr), topo.nbr.length,
      sc.put(Int32Array, topo.vtStart), sc.put(Int32Array, topo.vt), topo.vt.length,
      hash.n, hash.h, pt, pb, po);
    if (!ok) return null;
    out.tri.set(sc.view(Int32Array, pt, m)); out.bary.set(sc.view(Float32Array, pb, m * 3)); out.off.set(sc.view(Float32Array, po, m * 3));
    return out;
  } finally { sc.done(); }
}

// bindings stay in module memory between redraws; freed when the binding object is garbage collected
const rcBindFree = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(cell => { if (RC.ex && cell.h >= 0) RC.ex.bd_free(cell.h); }) : null;
const rcBinds = new WeakMap();
function rcBindingHandle(bd, topo, map, nf) {
  let cell = rcBinds.get(bd);
  if (cell && cell.tris === topo.tris && cell.map === map && cell.nf === nf && cell.tri === bd.tri) return cell.h;
  if (!cell) { cell = { h: -1 }; rcBinds.set(bd, cell); if (rcBindFree) rcBindFree.register(bd, cell); }
  if (cell.h >= 0) RC.ex.bd_free(cell.h);
  const sc = rcScope(), m = bd.m, ml = map ? map.length : 0;
  cell.h = RC.ex.bd_new(sc.put(Uint32Array, topo.tris), topo.tris.length, sc.put(Int32Array, bd.tri), m,
    sc.put(Float32Array, bd.bary.subarray(0, m * 3)), sc.put(Float32Array, bd.off.subarray(0, m * 3)),
    map ? sc.put(Int32Array, map) : 0, ml, map && nf ? sc.put(Float32Array, nf.subarray(0, ml * 3)) : 0);
  sc.done();
  Object.assign(cell, { tris: topo.tris, map, nf, tri: bd.tri });
  return cell.h;
}

// Rust twin of evalBinding(P, N, topo, bd, outW, map, outPos, nf, outNrm). false = not handled, run the JS.
function rcEvalBinding(P, N, topo, bd, outW, map, outPos, nf, outNrm) {
  if (!isF32(P) || !isF32(N) || !isF32(outW) || !isF32(bd.bary) || !isF32(bd.off) || (outPos && !isF32(outPos)) || (outNrm && !isF32(outNrm))) return false;
  const ex = RC.ex, m = bd.m, pm = topo.m, wantPos = !!(outPos && map), wantNrm = !!(wantPos && nf && outNrm);
  const h = rcBindingHandle(bd, topo, wantPos ? map : null, wantPos ? nf || null : null);
  const sc = rcScope();
  try {
    if (!ex.bd_eval(h, sc.put(Float32Array, P.subarray(0, pm * 3)), sc.put(Float32Array, N.subarray(0, pm * 3)), N.tan ? sc.put(Float32Array, N.tan.subarray(0, pm * 3)) : 0, pm, wantPos ? 1 : 0, wantNrm ? 1 : 0)) return false;
    outW.set(sc.view(Float32Array, ex.bd_out_w(h), m * 3));
    if (wantPos) outPos.set(sc.view(Float32Array, ex.bd_out_pos(h), map.length * 3));
    if (wantNrm) outNrm.set(sc.view(Float32Array, ex.bd_out_nrm(h), map.length * 3));
    return true;
  } finally { sc.done(); }
}
