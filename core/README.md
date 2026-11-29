# core/: Rust fitting core

The fitting maths, ported from JavaScript one function at a time and compiled to WebAssembly.
The app loads it from `assets/core/` when **Settings > Experimental > Use Rust core** is on;
otherwise (or if it fails to load) the JavaScript version runs. Results must be identical.

## Ported

| Rust | JS twin | Used by | Status |
| --- | --- | --- | --- |
| `src/body_surface.rs` + `src/hash.rs` | `bodySurface`, `closestTri`, `bodyVT` (src/app/fitting/fit-check.js), `buildHash` (src/app/avatar/body-analysis.js) | Fit check (Clipping, Weights), batched: one call for all points | identical, about 1.5 to 1.9x faster |
| `src/binding.rs` | `bindToProxy`, `frameAt`, `closestBary` (src/app/cage/binding.js) | binding a garment to its cage on every fit | identical, about 3x faster |
| `src/binding.rs` | `evalBinding` (src/app/cage/binding.js) | moving the garment with the cage on every redraw (deformFromProxy) | identical, about 1.6x faster; the binding stays in Rust memory between redraws |

Tested in the app on Male_01 with a fitted garment (11.5k verts, cage 854): fitted positions and normals identical with the setting on and off, also after moving the cage; Fit check counts identical in all three views.

## Commands

```
npm run core        # build: core/ -> assets/core/fitt3d_core.wasm (+ .wasm.txt packed copy)
npm run test:core   # compare Rust with the app's JS code and time both
npm run build       # then rebuild index.html as usual
```

Building needs Rust (https://rustup.rs) and `rustup target add wasm32-unknown-unknown`.
Running the app and the test does not: the built module is committed in `assets/core/`.

## How a port is done

1. Copy the JS function into Rust, same operations in the same order (so results match bit for bit).
2. Export it from `src/lib.rs` as a plain C function (numbers and pointers, no binding generator).
3. Add the Rust twin in `src/app/core/rust-core.js` and call it from the JS function behind `rustCoreOn()`.
4. Add it to `tools/test-core.mjs`, run it, then test in the app on real garments.
5. Once proven, it can become the default.

Why not faster: results must match the JS bit for bit, so Rust repeats V8's exact `Math.hypot` and rounds to f32 where the JS stores in Float32Arrays. Dropping that rule (differences around 1e-7 m) would allow more speed.

Next candidates: `proxyNormals` / `proxyTangents` (run before every redraw), then the slow steps of a fit (cage building and remeshing in cage/), moving the work to a Web Worker.
