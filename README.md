# FITT3D

3D garment fitting: import a garment, wrap it onto any avatar through a low-poly cage, refine it and export it rigged.
Live web copy: https://jappomo.github.io/Fitt3d/

## How the project works

The app still runs as **one file, `index.html`**, but you no longer edit it by hand. The code lives in
`src/`, split by feature, and a small build joins it back into `index.html`, byte for byte as before.

```
npm run build      # or: node tools/build.mjs        -> writes index.html
npm run watch      # rebuilds on every save in src/
npm run check      # fails if index.html is out of date with src/
```

Node 18 or newer, no packages to install.

**Rule: edit `src/`, then build. Changes made straight in `index.html` are lost on the next build.**

## Folders

```
Fitt3d/
├─ index.html          BUILT app (do not edit). Served by GitHub Pages, packaged by the desktop build.
├─ src/                app sources
│  ├─ index.html       page shell: head, script tags, include points
│  ├─ styles/          CSS, one file per area; order in styles/_bundle.txt
│  ├─ markup/          HTML of the splash, top bar, wardrobe, viewport, inspector, overlays
│  ├─ boot/            splash progress script (runs before three.js loads)
│  ├─ images/          logos inlined into the page at build time
│  └─ app/             the app script, one folder per feature; order in app/_bundle.txt
├─ assets/             avatars, animations, manifest.json, patch-notes.json (loaded at runtime)
├─ core/               Rust fitting core (planned, see core/README.md)
├─ tools/build.mjs     the build
├─ docs/               docs page
├─ backup/             local backups
└─ builder/            Ravel build tool (local only, git-ignored)
```

## App modules (`src/app/`)

| Folder | What it holds |
| --- | --- |
| `core/` | shared helpers, app version and settings, asset manifest, global state, delete browser data |
| `materials/` | procedural fabric textures, matte conversion, fabric materials |
| `viewport/` | renderer and scene, render loop, selection and picking, view modes, camera, fps |
| `avatar/` | SDF mannequin, body analysis, character setup, poses, default avatar, textures |
| `avatar/measurements/` | measurement tapes, panel, tape session |
| `avatar/body-zones/` | zone slicing, cut rings, panel |
| `avatar/map-binding/` | bone mapping and the joint picker |
| `garments/` | built-in catalog, shell fitting, equip / unequip, texture maps |
| `fitting/` | custom garment fitting: parameters, pose bones, placement, session, core fit, retarget, fit and bind, fit check |
| `fitting/ui/` | Adjust fit panel, parts list, snap points, custom cage, gizmo bar |
| `cage/` | cage builder, connected pieces, isotropic remesh, custom cages, proxy cage and binding |
| `layers/` | layer stack, layer transition; `ui/` for layer forces, influence popover, layers and transition panels |
| `sculpt/` | brushes, strokes, undo, input, sculpt layer; `ui/` for the sculpt panel |
| `liquid-cage/` | Liquid cage (experimental) |
| `cloth/` | Cloth dynamics (experimental): setup, mask, arrows, solver, mode, export |
| `accessories/` | accessory bind, lattice, mask paint, position and snap, input, panel |
| `garment-lattice/` | garment lattice: apply before / after fitting, edit session, panel |
| `library/` | wardrobe library: storage (IndexedDB), thumbnails, tiles, rename and drag, item menu |
| `export/` | GLB and FBX export and the export window |
| `project/` | undo / redo, `.ft3d` project files, autosave |
| `rig/` | Build rig (experimental): reference, cross sections, joints, weights, rig mode |
| `io/` | file import, file drop, downloads |
| `ui/` | toast, menus, actions and shortcuts, tooltips, dialogs, patch notes, tour, about, garment window |
| `boot.js` | startup: loads the avatar, restores the session |

### Important: one shared scope

All files in `src/app/` are pieces of the same script (the app's main function), joined in the order of
`app/_bundle.txt`. They are not separate JS modules: there are no imports or exports, and every file can see
every other file's functions and variables. So:

- Functions can live in any file.
- A `const` or `let` used while the app starts up must come **earlier** in `_bundle.txt` than the code that uses it.
- To add a file, create it and add its path to `_bundle.txt` at the right place.

Turning these into real ES modules (with imports) is possible later, one area at a time, but it is a bigger change.

## Desktop build

The desktop app is built from `index.html` and `assets/` as before. Build first (`npm run build`) so it
picks up your changes.
