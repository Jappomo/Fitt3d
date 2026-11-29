#!/usr/bin/env node
// Checks the Rust core against the app's own JS code, and times both.
//   node tools/test-core.mjs
// Both sides are read straight from src/ (the JS functions and the Rust glue in core/rust-core.js),
// so the test follows the app. Every value must be identical, bit for bit.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = p => fs.readFileSync(path.join(ROOT, 'src/app', p), 'utf8');

// cut a top-level function out of a source file by matching braces
function fnSource(text, name) {
  const i = text.indexOf(`function ${name}(`); if (i < 0) throw new Error(`${name} not found`);
  let depth = 0;
  for (let j = text.indexOf('{', i); j < text.length; j++) {
    if (text[j] === '{') depth++; else if (text[j] === '}' && --depth === 0) return text.slice(i, j + 1);
  }
  throw new Error(`${name}: unbalanced`);
}

// ---------- the app's JS (Rust switched off inside it) ----------
const S = { B: null };
const JS = new Function('S', 'rustCoreOn', [
  fnSource(src('avatar/body-analysis.js'), 'buildHash'),
  fnSource(src('fitting/fit-check.js'), 'bodyVT'),
  fnSource(src('fitting/fit-check.js'), 'closestTri'),
  fnSource(src('fitting/fit-check.js'), 'bodySurface'),
  fnSource(src('cage/proxy-topology.js'), 'buildTopo'),
  fnSource(src('cage/proxy-build.js'), 'proxyNormals'),
  fnSource(src('cage/proxy-build.js'), 'proxyTangents'),
  fnSource(src('cage/binding.js'), 'closestBary'),
  fnSource(src('cage/binding.js'), 'frameAt'),
  fnSource(src('cage/binding.js'), 'bindToProxy'),
  fnSource(src('cage/binding.js'), 'evalBinding'),
  'return { buildHash, bodySurface, buildTopo, proxyNormals, bindToProxy, evalBinding };'].join('\n'))(S, () => false);

// ---------- the Rust module through the app's own glue (src/app/core/rust-core.js) ----------
const wasmPath = path.join(ROOT, 'assets/core/fitt3d_core.wasm');
const wasm = fs.existsSync(wasmPath) ? fs.readFileSync(wasmPath)
  : zlib.inflateSync(Buffer.from(fs.readFileSync(wasmPath + '.txt', 'utf8').trim(), 'base64'));
const RS = new Function('S', 'SETTINGS', 'fetchAsset', src('core/rust-core.js') +
  '\nreturn { RC, rcBodySurface, rcBindToProxy, rcEvalBinding };')(S, { exp: { rustCore: true } }, null);
RS.RC.ex = (await WebAssembly.instantiate(wasm, {})).instance.exports; RS.RC.mem = RS.RC.ex.memory;
console.log(`Rust core v${RS.RC.ex.rc_version()}, ${(wasm.length / 1024).toFixed(1)} KB\n`);

// ---------- helpers ----------
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
// lumpy closed surface: stands in for a body or a cage
function lumpy(rings, segs, sx, sy, sz, wob = 1) {
  const n = (rings - 1) * segs + 2, pos = new Float32Array(n * 3);
  const set = (i, x, y, z) => { pos[i*3] = x; pos[i*3+1] = y; pos[i*3+2] = z; };
  set(0, 0, sy, 0); set(n - 1, 0, -sy, 0);
  for (let r = 1; r < rings; r++) for (let s = 0; s < segs; s++) {
    const th = Math.PI * r / rings, ph = 2 * Math.PI * s / segs;
    const k = 1 + wob * (0.12 * Math.sin(3 * th) * Math.cos(5 * ph) + 0.05 * Math.sin(11 * ph + 2 * th));
    set(1 + (r - 1) * segs + s, sx * k * Math.sin(th) * Math.cos(ph), sy * Math.cos(th), sz * k * Math.sin(th) * Math.sin(ph));
  }
  const tri = [], v = (r, s) => 1 + (r - 1) * segs + (s % segs);
  for (let s = 0; s < segs; s++) tri.push(0, v(1, s + 1), v(1, s));
  for (let r = 1; r < rings - 1; r++) for (let s = 0; s < segs; s++) tri.push(v(r, s), v(r, s + 1), v(r + 1, s), v(r, s + 1), v(r + 1, s + 1), v(r + 1, s));
  for (let s = 0; s < segs; s++) tri.push(n - 1, v(rings - 1, s), v(rings - 1, s + 1));
  const T = new Uint32Array(tri), nrm = new Float32Array(n * 3);
  for (let t = 0; t < T.length; t += 3) { const a = T[t], b = T[t+1], c = T[t+2];
    const ux = pos[b*3]-pos[a*3], uy = pos[b*3+1]-pos[a*3+1], uz = pos[b*3+2]-pos[a*3+2], wx = pos[c*3]-pos[a*3], wy = pos[c*3+1]-pos[a*3+1], wz = pos[c*3+2]-pos[a*3+2];
    const cx = uy*wz-uz*wy, cy = uz*wx-ux*wz, cz = ux*wy-uy*wx; for (const q of [a, b, c]) { nrm[q*3] += cx; nrm[q*3+1] += cy; nrm[q*3+2] += cz; } }
  for (let i = 0; i < n; i++) { const l = Math.hypot(nrm[i*3], nrm[i*3+1], nrm[i*3+2]) || 1; nrm[i*3] /= l; nrm[i*3+1] /= l; nrm[i*3+2] /= l; }
  return { n, pos, nrm, tri: T };
}
function compare(a, b) {   // lists of typed arrays, compared value by value
  let diff = 0, worst = 0, first = null;
  if (a.length !== b.length) return { diff: Infinity, worst: Infinity, first: ['lists', a.length, b.length] };
  for (let k = 0; k < a.length; k++) {
    const A = a[k], B = b[k];
    if (A.length !== B.length) return { diff: Infinity, worst: Infinity, first: ['length', k, A.length, B.length] };
    for (let i = 0; i < A.length; i++) if (!Object.is(A[i], B[i])) { diff++; worst = Math.max(worst, Math.abs(A[i] - B[i])); first = first || [k, i, A[i], B[i]]; }
  }
  return { diff, worst, first };
}
const time = (f, reps = 3) => { f(); const t0 = performance.now(); let r; for (let k = 0; k < reps; k++) r = f(); return [r, (performance.now() - t0) / reps]; };
let failed = false;
function report(name, ta, tb, c) {
  const speed = ta && tb ? `${ta.toFixed(1).padStart(7)} ms JS   ${tb.toFixed(1).padStart(7)} ms Rust   ${(ta / tb).toFixed(1).padStart(4)}x   ` : ''.padEnd(45);
  console.log(`${name.padEnd(38)} ${speed}${c.diff ? `${c.diff} values differ (largest ${c.worst.toExponential(2)})` : 'identical'}`);
  if (c.diff) { console.log('   first difference:', c.first); failed = true; }
}

// ---------- 1. body surface (Fit check) ----------
for (const [name, B] of [['2.6k verts', lumpy(40, 64, 0.22, 0.85, 0.14)], ['61k verts', lumpy(240, 256, 0.22, 0.85, 0.14)]]) {
  S.B = B;
  const pts = [];
  for (let k = 0; k < 40000; k++) {
    const i = (rnd() * B.n) | 0, off = (rnd() - 0.5) * (k % 10 === 0 ? 0.6 : 0.08);
    pts.push(B.pos[i*3] + B.nrm[i*3] * off + (rnd() - 0.5) * 0.01, B.pos[i*3+1] + B.nrm[i*3+1] * off, B.pos[i*3+2] + B.nrm[i*3+2] * off);
  }
  const P = new Float64Array(pts), m = P.length / 3;
  // Clipping pass, exactly as fitCheckApply does it
  const clipJS = () => { const s = JS.bodySurface(B.pos, B.nrm), D = new Float64Array(m);
    for (let i = 0; i < m; i++) { const x = P[i*3], y = P[i*3+1], z = P[i*3+2], v = s.fine.nearest(x, y, z); let d = 0.06;
      if (v >= 0 && Math.hypot(x - s.PB[v*3], y - s.PB[v*3+1], z - s.PB[v*3+2]) < 0.06) { const q = s.query(x, y, z); if (q) d = q.d; } D[i] = d; } return D; };
  const clipRS = () => RS.rcBodySurface(B.pos, B.nrm).clipBatch(P, m);
  const [a, ta] = time(clipJS), [b, tb] = time(clipRS);
  report(`Fit check Clipping, body ${name}`, ta, tb, compare([a], [b]));
  // Weights pass: full query per point
  const qJS = () => { const s = JS.bodySurface(B.pos, B.nrm), Q = new Float64Array(m * 5);
    for (let i = 0; i < m; i++) { const q = s.query(P[i*3], P[i*3+1], P[i*3+2]); if (q) { Q[i*5] = 1; Q[i*5+1] = q.d; Q[i*5+2] = q.nx; Q[i*5+3] = q.ny; Q[i*5+4] = q.nz; } } return Q; };
  const qRS = () => RS.rcBodySurface(B.pos, B.nrm).queryBatch(P, m);
  const [c, tc] = time(qJS), [d, td] = time(qRS);
  report(`Fit check Weights, body ${name}`, tc, td, compare([c], [d]));
}

// ---------- 2. cage binding ----------
for (const [name, rings, segs, gm] of [['cage 1k, garment 20k', 24, 44, 20000], ['cage 4k, garment 120k', 48, 84, 120000]]) {
  const C = lumpy(rings, segs, 0.24, 0.6, 0.17, 0.6), P = C.pos, topo = JS.buildTopo(C.n, C.tri);
  const fs = new Int8Array(C.tri.length / 3).fill(1);
  const N = JS.proxyNormals(P, topo, fs), hash = JS.buildHash(P, topo.m, 0.05);
  // welded garment points near the cage, seeds for half of them (like px.seeds)
  const Wp = new Float32Array(gm * 3), seeds = new Int32Array(gm).fill(-1);
  for (let i = 0; i < gm; i++) { const v = (rnd() * C.n) | 0, o = (rnd() - 0.3) * 0.04;
    for (let r = 0; r < 3; r++) Wp[i*3+r] = P[v*3+r] + N[v*3+r] * o + (rnd() - 0.5) * 0.02;
    if (i % 2) seeds[i] = v; }
  for (const sd of [null, seeds]) {
    const [a, ta] = time(() => JS.bindToProxy(Wp, gm, sd, P, N, topo, hash), 2);
    const [b, tb] = time(() => RS.rcBindToProxy(Wp, gm, sd, P, N, topo, hash), 2);
    report(`Bind, ${name}${sd ? ', seeds' : ''}`, ta, tb, compare([a.tri, a.bary, a.off], [b.tri, b.bary, b.off]));
  }
  // evaluate on a moved cage, with per-vertex map and authored normals (like deformFromProxy)
  const bd = JS.bindToProxy(Wp, gm, seeds, P, N, topo, hash);
  const P2 = P.slice(); for (let i = 0; i < P2.length; i++) P2[i] += Math.sin(i * 0.37) * 0.01;
  const N2 = JS.proxyNormals(P2, topo, fs);
  const nOut = gm * 2, map = new Int32Array(nOut), nf = new Float32Array(nOut * 3);
  for (let j = 0; j < nOut; j++) { map[j] = j % gm; nf[j*3] = rnd() - 0.5; nf[j*3+1] = rnd() - 0.5; nf[j*3+2] = 1; }
  const W = new Float32Array(gm * 3), pos = new Float32Array(nOut * 3), nrm = new Float32Array(nOut * 3);
  const [, ta] = time(() => JS.evalBinding(P2, N2, topo, bd, W, map, pos, nf, nrm), 5);
  const a = [W.slice(), pos.slice(), nrm.slice()]; W.fill(0); pos.fill(0); nrm.fill(0);
  const [, tb] = time(() => { if (!RS.rcEvalBinding(P2, N2, topo, bd, W, map, pos, nf, nrm)) throw new Error('not handled'); }, 5);
  report(`Deform (each redraw), ${name}`, ta, tb, compare(a, [W, pos, nrm]));
  const c = new Float32Array(gm * 3), d = new Float32Array(gm * 3);
  JS.evalBinding(P2, N2, topo, bd, c); RS.rcEvalBinding(P2, N2, topo, bd, d);
  report(`Deform, welded points only`, 0, 0, compare([c], [d]));
}

if (failed) { console.error('\nFAIL: Rust and JS disagree'); process.exit(1); }
console.log('\nOK');
