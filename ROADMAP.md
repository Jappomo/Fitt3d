# FITT3D Roadmap

Current version: **0.1.9 Beta**. Last updated: 2026-11-27.

Status: `[x]` done · `[~]` in progress · `[ ]` to do

---

## 1. V1 launch

### Blockers
- [ ] Version alignment: repo is 0.1.9, last installer is 0.1.7. Build a 0.1.9 installer and finalise patch notes
- [ ] Gumroad products and links in the landing page CONFIG (see section 2)
- [ ] Asset rights for Male_01, the Idle clip and textures
- [ ] License terms (Personal / Business)
- [ ] Code signing, or a SmartScreen note on the download page
- [ ] Install test on a real Windows machine

### Strongly recommended
- [ ] Undo for fitting, mask, lattice, transition paint and gizmo
- [ ] Save-before-close prompt and crash recovery
- [ ] Preloaded demo outfit

---

## 2. Licensing with Gumroad

**Decision:** Gumroad handles sales and license keys. No own server or database for V1.

### Products
- **Personal**: pay what you want, $5 suggested, $0 allowed
- **Business**: $30
- Both as one Gumroad product with two versions (variants), or two products. Decide before setup.

### How it works
1. Gumroad product setting: **Generate a unique license key per sale**. The key is on the buyer's receipt.
2. The buyer pastes the key in FITT3D (**Info > Activate license**).
3. FITT3D calls the Gumroad verify API: `POST https://api.gumroad.com/v2/licenses/verify` with `product_id` and `license_key`.
4. Gumroad answers: valid or not, plus purchase details (product, variant, email, refunded, chargebacked).
5. If valid, FITT3D saves the result on the PC and unlocks. The app keeps working offline.
6. Occasional re-check when online, with `increment_uses_count=false`, to catch refunds and chargebacks without counting extra activations.

### V1 scope: "simple" mode
- The app is fully usable without a key.
- A key marks the copy as licensed: **Personal** or **Business** shown in About and the title bar.
- The verify flow is built in from the start, so features can be gated later without changing the activation.

### Later options
- [ ] Gate Business-only features (for example commercial export or batch work) on a Business key
- [ ] Move the license check into the Rust core (harder to patch out)
- [ ] Per-device limits: Gumroad only counts uses, it cannot tell machines apart. Needs a small server (for example Supabase) only if this becomes necessary

### Limits to accept
- Gumroad does no enforcement itself: the app does the checking.
- Any check inside the app can be bypassed by someone determined. The aim is to keep honest users honest.

### Tasks
- [ ] Create the Gumroad product(s), turn on license keys, note the `product_id`
- [ ] Activation dialog (Info > Activate license): key field, Verify button, clear error messages (invalid, refunded, offline)
- [ ] Store the license locally (key, tier, email, last check date)
- [ ] Silent re-check on start when online (at most once a week), `increment_uses_count=false`
- [ ] Show the tier in About and the title bar; "Deactivate" button
- [ ] Link the landing page Buy buttons to the Gumroad products
- [ ] Wire Info > Donate to the Gumroad pay-what-you-want page

---

## 3. Rust core (fitting maths in WebAssembly)

Behind **Settings > Experimental > Use Rust core**, off by default. Each port must give identical results to the JS version (`npm run test:core`).

- [x] Step 1: body surface queries for Fit check (identical results, about 1.5x faster)
- [x] Step 2: cage binding: `bindToProxy` (about 3x faster) and `evalBinding` used by `deformFromProxy` on every redraw (about 1.6x), identical results, tested in the app on Male_01
- [x] Step 3: batch calls: Fit check Clipping and Weights in one call (1.5 to 1.9x), bindings kept in Rust memory between redraws
- [ ] Step 3b: `proxyNormals` / `proxyTangents`, then profile a full fit to find the slow JS steps (cage building, remeshing)
- [ ] Decide: keep bit-identical results (safer, slower) or allow tiny differences (~1e-7 m) for more speed
- [ ] Step 4: run heavy fitting in a Web Worker so the app stays responsive
- [ ] Step 5: make Rust the default once proven on real garments

---

## 4. Fitting improvements (bit by bit, each tested on real garments)

- [x] Landmark retarget (experimental setting)
- [x] Fit check: Clipping, Stretch, Weights (read-only)
- [~] AutoFit: drag a garment in and it is placed, posed, fitted and bound; an Adjust button reopens the stages
  - [x] Step 1 (2026-11-27): Auto place, experimental setting "Auto place garments" (`SETTINGS.exp.autoPlace`, off by default). Code: `src/app/fitting/auto-place.js`. Shoulders on the shoulder bones, trousers by the crotch, skirts where the waistband girth matches the body, front/back from the neckline, then Auto-match pose. Setting off: fits identical to 0.1.9 (hash-checked)
  - [ ] Step 2: scale only when clearly too small or too big (garment girth against body girth at chest, waist, hips)
  - [ ] Step 3: fit and bind straight after import, Fit check clipping score, Adjust button
  - [ ] Test on the user's own garments (Auto place was tested on garments built from Male_01 only)
- [ ] Liquid cage: cloth sits far from the avatar after releasing a pinch on the user's garment (not reproduced on test garments, needs the garment file)
- [ ] Sleeve alignment
- [ ] Size grading
- [ ] Robust weights and Motion check
- [~] Layer order
  - [x] 2026-11-28: imported garments rank by wardrobe section (Bottoms under Tops / Full body, Outerwear over them, Unsorted as before) in `src/app/layers/stack.js`. Outfit_001: trousers poking through the top went from 89% to 19% of the waist band
  - [x] 2026-11-28: outer garment with a cage over a thick waistband tore its belt and pouches apart. Cause: the cage was pushed along the inner layer's normals, which slid it sideways and sheared its cells (Relax + Layer transition repaired it by hand, the user's clue). Now a cage is pushed straight out along its own normal (`src/app/layers/transition.js`, `pushAt`). Outfit_001: poke-through 19% -> 0.6% (max 0.5 cm), belt intact. Garments without a cage unchanged. Smoothing the push instead made it worse (tried and reverted)
  - [ ] Auto order button by distance from body
- [ ] Keep shape (opt-in, default 0)
- [x] 2026-11-29: Wrinkle lines, experimental setting "Wrinkle lines" (`SETTINGS.exp.wrinkles`, off by default), `src/app/sculpt/wrinkles.js`. Draw lines on the cage in 3 sets, each with Pinch (mm, + fold / - crease), Width (cm) and Integrity (resistance to flattening against the skin). Computed on the garment surface (distance measured across the surface, not through the cage gap), tapered at the ends, small separate pieces (buckles) move rigidly, normals updated for shading. Baked layer `e.wrk` (saved in library and .ft3d), rebuilt after every fit, added in deformFromProxy. Undo/redo, Cancel, Clear set/all. Limit: wrinkles cannot be finer than the garment mesh (Outfit_001 top flap: barely visible; clear on a 16x subdivided copy)
- [ ] Wrinkle lines follow-up: add detail where wrinkles are (local subdivision) or bake them into a normal map, for low-poly game garments
- [x] 2026-11-29: Run simulation in the viewport: toolbar button at the top of the viewport icons (shown with Cloth dynamics on), `src/app/cloth/viewport-sim.js`. Every garment with a cloth mask simulates live during poses and clips: fitted shape skinned each frame, painted points simulated on top (same fabric, forces, Max distance as Play), collisions with the body in the current pose, written back through the inverse skin. Stops (and restores the fitted shape exactly) when toggled off, when any edit mode opens, or when layers rebuild. Outfit_001 top flap: ~10 ms/frame in headless Chrome without GPU. Preview only, nothing saved
- [ ] Gravity Brush: paint an area, the fabric sags and drapes there (static, baked), Gravity and Pinch sliders mixed
- [x] 2026-11-29: Ease slider in Garment options (-3 to +6 cm, double click = fitted). A layer on top of the fit like Sculpt and Liquid cage (`src/app/garments/ease-adjust.js`, `e.easeAmt`, saved as `easeAdj` in the library and .ft3d), reapplied after every refit. Moves the cage along the skin normal; shrinking stops before the skin, then a check on the garment itself holds the cage back where the garment would go into the skin. Outfit_001 top: mean gap 1.4 cm fitted, 3.2 at +2, 1.1 at -1 (it is already close), no point inside the body at any value. Fits with Ease at 0 unchanged (hash-checked)

---

## 5. Project and tooling

- [x] Split index.html into src/ feature modules with a build (`npm run build`)
- [x] Rust core crate and test (`npm run core`, `npm run test:core`)
- [ ] Add `backup/` to .gitignore
- [ ] Remove unused files: `docs/index.html` (check GitHub Pages source first)

---

## 6. Later

- Auto-updater, macOS build
- Walk / Run animation clips, animation preview
- Accessories auto-placement
- Cloth: preview during Idle, "Keep this drape", importer scripts for Blender / Unity / Unreal
- UI placeholders: Info > Feedback, File > Join Discord
- Known gaps: Build rig is experimental, ghost does not show the pre-fitting lattice, Cage size change drops painted weights, favicon
