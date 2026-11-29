//! FITT3D fitting core.
//!
//! Compiled to WebAssembly (`node tools/build-core.mjs`) and loaded by src/app/core/rust-core.js.
//! The interface is plain C functions on numbers and pointers into the module's memory, so it
//! needs no binding generator. Each Rust function mirrors a JS function and must give the same
//! results: tools/test-core.mjs checks that against the app's own JS code.
//!
//! Ported so far:
//!   body surface queries (closest skin point, nearest body vertex) used by Fit check, one at a time or batched
//!   cage binding: bindToProxy (bind a garment to its cage) and evalBinding (move it with the cage)

pub mod binding;
pub mod body_surface;
pub mod hash;
pub mod math;

use binding::{Binding, Topo};
use body_surface::BodySurface;
use hash::Hash;
use std::cell::RefCell;

thread_local! {
    static SURFACES: RefCell<Vec<Option<BodySurface>>> = RefCell::new(Vec::new());
    static BINDINGS: RefCell<Vec<Option<Binding>>> = RefCell::new(Vec::new());
}

/// Put a value in the first free slot of a handle table.
fn store<T>(v: &mut Vec<Option<T>>, x: T) -> u32 {
    if let Some(i) = v.iter().position(|s| s.is_none()) { v[i] = Some(x); i as u32 } else { v.push(Some(x)); (v.len() - 1) as u32 }
}
/// # Safety
/// `p` must point to `n` valid values, or be null (gives None).
unsafe fn opt_slice<'a, T>(p: *const T, n: usize) -> Option<&'a [T]> { if p.is_null() { None } else { Some(std::slice::from_raw_parts(p, n)) } }
unsafe fn slice<'a, T>(p: *const T, n: usize) -> &'a [T] { if n == 0 { &[] } else { std::slice::from_raw_parts(p, n) } }
/// Results of the last query, read by JS through `rc_out_ptr`.
static mut OUT: [f64; 9] = [0.0; 9];

// ---------- memory: JS copies arrays in through these ----------

#[no_mangle]
pub extern "C" fn rc_alloc(bytes: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(bytes.max(1));
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// # Safety
/// `ptr` and `bytes` must come from one `rc_alloc` call.
#[no_mangle]
pub unsafe extern "C" fn rc_free(ptr: *mut u8, bytes: usize) {
    drop(Vec::from_raw_parts(ptr, 0, bytes.max(1)));
}

#[no_mangle]
pub extern "C" fn rc_out_ptr() -> *const f64 { std::ptr::addr_of!(OUT) as *const f64 }

#[no_mangle]
pub extern "C" fn rc_version() -> u32 { 2 }

// ---------- body surface ----------

/// Build a body surface from n vertices (positions and normals, 3 floats each) and tri_len indices.
/// Returns a handle (0 or more). The data is copied: the caller frees its buffers.
///
/// # Safety
/// The pointers must point to n*3 floats, n*3 floats and tri_len u32 inside the module memory.
#[no_mangle]
pub unsafe extern "C" fn bs_new(pos: *const f32, nrm: *const f32, n: usize, tri: *const u32, tri_len: usize) -> u32 {
    let pos = std::slice::from_raw_parts(pos, n * 3).to_vec();
    let nrm = std::slice::from_raw_parts(nrm, n * 3).to_vec();
    let tri = std::slice::from_raw_parts(tri, tri_len).to_vec();
    let s = BodySurface::new(pos, nrm, tri);
    SURFACES.with(|v| store(&mut v.borrow_mut(), s))
}

#[no_mangle]
pub extern "C" fn bs_free(h: u32) {
    SURFACES.with(|v| { if let Some(x) = v.borrow_mut().get_mut(h as usize) { *x = None; } });
}

/// Nearest body vertex within the fine grid, or -1.
#[no_mangle]
pub extern "C" fn bs_nearest_fine(h: u32, x: f64, y: f64, z: f64) -> i32 {
    SURFACES.with(|v| match v.borrow().get(h as usize) { Some(Some(s)) => s.nearest_fine(x, y, z), _ => -1 })
}

/// Closest surface point. Returns 1 and writes [t, x, y, z, nx, ny, nz, d, dist] to OUT, or 0 if nothing is near.
#[no_mangle]
pub extern "C" fn bs_query(h: u32, x: f64, y: f64, z: f64) -> i32 {
    SURFACES.with(|v| match v.borrow_mut().get_mut(h as usize) {
        Some(Some(s)) => match s.query(x, y, z) {
            Some(r) => {
                unsafe { OUT = [r.t as f64, r.x, r.y, r.z, r.nx, r.ny, r.nz, r.d, r.dist]; }
                1
            }
            None => 0,
        },
        _ => 0,
    })
}

/// Batched Fit check Clipping: for each point (x, y, z as f64), the signed distance to the skin when the
/// nearest body vertex is closer than 6 cm, otherwise 0.06. Same logic as the loop in fitCheckApply.
///
/// # Safety
/// `pts` must hold count*3 f64 and `out` count f64.
#[no_mangle]
pub unsafe extern "C" fn bs_clip_batch(h: u32, pts: *const f64, count: usize, out: *mut f64) {
    let pts = slice(pts, count * 3);
    let out = std::slice::from_raw_parts_mut(out, count);
    SURFACES.with(|v| {
        let mut v = v.borrow_mut();
        let Some(Some(s)) = v.get_mut(h as usize) else { return };
        for i in 0..count {
            let (x, y, z) = (pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
            let vi = s.nearest_fine(x, y, z);
            let mut d = 0.06;
            if vi >= 0 {
                let k = vi as usize * 3;
                let (dx, dy, dz) = (x - s.pos[k] as f64, y - s.pos[k + 1] as f64, z - s.pos[k + 2] as f64);
                if math::hypot3(dx, dy, dz) < 0.06 { if let Some(r) = s.query(x, y, z) { d = r.d; } }
            }
            out[i] = d;
        }
    })
}

/// Batched query: for each point writes [found, d, nx, ny, nz] (found 0 or 1).
///
/// # Safety
/// `pts` must hold count*3 f64 and `out` count*5 f64.
#[no_mangle]
pub unsafe extern "C" fn bs_query_batch(h: u32, pts: *const f64, count: usize, out: *mut f64) {
    let pts = slice(pts, count * 3);
    let out = std::slice::from_raw_parts_mut(out, count * 5);
    SURFACES.with(|v| {
        let mut v = v.borrow_mut();
        let Some(Some(s)) = v.get_mut(h as usize) else { return };
        for i in 0..count {
            let o = &mut out[i * 5..i * 5 + 5];
            match s.query(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]) {
                Some(r) => { o[0] = 1.0; o[1] = r.d; o[2] = r.nx; o[3] = r.ny; o[4] = r.nz; }
                None => { o.fill(0.0); }
            }
        }
    })
}

// ---------- cage binding ----------

/// Port of bindToProxy for m welded points. Writes tri (i32 x m), bary and off (f32 x m*3).
/// The nearest-point grid is built here over the cage (hash_n points, cell size hash_h), like buildHash.
/// Returns 1, or 0 where the JS would throw.
///
/// # Safety
/// All pointers must hold the sizes the JS arrays have; seeds and tan may be null.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn bp_bind(
    wp: *const f32, m: usize, seeds: *const i32,
    p: *const f32, n: *const f32, tan: *const f32, pm: usize,
    tris: *const u32, tris_len: usize, start: *const i32, nbr: *const i32, nbr_len: usize,
    vt_start: *const i32, vt: *const i32, vt_len: usize,
    hash_n: usize, hash_h: f64,
    out_tri: *mut i32, out_bary: *mut f32, out_off: *mut f32,
) -> i32 {
    let p = slice(p, pm * 3);
    let topo = Topo {
        m: pm, tris: slice(tris, tris_len), start: slice(start, pm + 1), nbr: slice(nbr, nbr_len),
        vt_start: slice(vt_start, pm + 1), vt: slice(vt, vt_len),
    };
    let hash = Hash::new(p, hash_n, hash_h);
    match binding::bind_to_proxy(slice(wp, m * 3), m, opt_slice(seeds, m), p, slice(n, pm * 3), opt_slice(tan, pm * 3), &topo, &hash) {
        Some(b) => {
            std::slice::from_raw_parts_mut(out_tri, m).copy_from_slice(&b.tri);
            std::slice::from_raw_parts_mut(out_bary, m * 3).copy_from_slice(&b.bary);
            std::slice::from_raw_parts_mut(out_off, m * 3).copy_from_slice(&b.off);
            1
        }
        None => 0,
    }
}

/// Keep a binding in module memory for repeated evaluation. map and nf may be null.
///
/// # Safety
/// Pointers must hold: tris tris_len, tri m, bary/off m*3, map map_len, nf map_len*3.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn bd_new(tris: *const u32, tris_len: usize, tri: *const i32, m: usize, bary: *const f32, off: *const f32,
                                map: *const i32, map_len: usize, nf: *const f32) -> u32 {
    let b = Binding::new(
        slice(tris, tris_len).to_vec(), slice(tri, m).to_vec(), slice(bary, m * 3).to_vec(), slice(off, m * 3).to_vec(),
        opt_slice(map, map_len).map(|s| s.to_vec()), if map.is_null() { None } else { opt_slice(nf, map_len * 3).map(|s| s.to_vec()) },
    );
    BINDINGS.with(|v| store(&mut v.borrow_mut(), b))
}

#[no_mangle]
pub extern "C" fn bd_free(h: u32) {
    BINDINGS.with(|v| { if let Some(x) = v.borrow_mut().get_mut(h as usize) { *x = None; } });
}

/// Evaluate a binding on the cage as it is now (pm points; tan may be null). Results stay in the
/// binding's buffers: read them through bd_out_w / bd_out_pos / bd_out_nrm.
///
/// # Safety
/// p and n must hold pm*3 f32, tan pm*3 f32 or null.
#[no_mangle]
pub unsafe extern "C" fn bd_eval(h: u32, p: *const f32, n: *const f32, tan: *const f32, pm: usize, want_pos: i32, want_nrm: i32) -> i32 {
    BINDINGS.with(|v| match v.borrow_mut().get_mut(h as usize) {
        Some(Some(b)) => { b.eval(slice(p, pm * 3), slice(n, pm * 3), opt_slice(tan, pm * 3), want_pos != 0, want_nrm != 0); 1 }
        _ => 0,
    })
}

fn bd_ptr(h: u32, pick: fn(&Binding) -> *const f32) -> *const f32 {
    BINDINGS.with(|v| match v.borrow().get(h as usize) { Some(Some(b)) => pick(b), _ => std::ptr::null() })
}
#[no_mangle]
pub extern "C" fn bd_out_w(h: u32) -> *const f32 { bd_ptr(h, |b| b.out_w.as_ptr()) }
#[no_mangle]
pub extern "C" fn bd_out_pos(h: u32) -> *const f32 { bd_ptr(h, |b| b.out_pos.as_ptr()) }
#[no_mangle]
pub extern "C" fn bd_out_nrm(h: u32) -> *const f32 { bd_ptr(h, |b| b.out_nrm.as_ptr()) }
