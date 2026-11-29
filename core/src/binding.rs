//! Cage binding: how a garment rides on its low-poly cage.
//! Port of `frameAt`, `bindToProxy` and `evalBinding` in src/app/cage/binding.js
//! (`closestBary` is the same maths as `closestTri`, see body_surface.rs).
//!
//! Matching JS exactly: the JS keeps frames, barycentrics and offsets in Float32Arrays, so every
//! value that JS stores in one is rounded to f32 here at the same point; everything else is f64.

use crate::body_surface::closest_tri as closest_bary;
use crate::hash::Hash;
use crate::math::hypot3;

/// Cage connectivity, the arrays of the JS `topo` object.
pub struct Topo<'a> {
    pub m: usize,
    pub tris: &'a [u32],
    pub start: &'a [i32],
    pub nbr: &'a [i32],
    pub vt_start: &'a [i32],
    pub vt: &'a [i32],
}

#[inline]
fn norm_or_one(l: f64) -> f64 { if l == 0.0 || l.is_nan() { 1.0 } else { l } }

/// Local frame on the cage at barycentric (u, v, w) of triangle t:
/// f[0..3] point, f[3..6] tangent, f[6..9] bitangent, f[9..12] normal (stored as f32, like the JS).
#[allow(clippy::too_many_arguments)]
#[inline]
pub fn frame_at(p: &[f32], n: &[f32], tan: Option<&[f32]>, tris: &[u32], t: usize, u: f64, v: f64, w: f64, f: &mut [f32; 12]) {
    let (a, b, c) = (tris[t * 3] as usize, tris[t * 3 + 1] as usize, tris[t * 3 + 2] as usize);
    let g = |arr: &[f32], i: usize| arr[i] as f64;
    f[0] = (u * g(p, a * 3) + v * g(p, b * 3) + w * g(p, c * 3)) as f32;
    f[1] = (u * g(p, a * 3 + 1) + v * g(p, b * 3 + 1) + w * g(p, c * 3 + 1)) as f32;
    f[2] = (u * g(p, a * 3 + 2) + v * g(p, b * 3 + 2) + w * g(p, c * 3 + 2)) as f32;
    let mut nx = u * g(n, a * 3) + v * g(n, b * 3) + w * g(n, c * 3);
    let mut ny = u * g(n, a * 3 + 1) + v * g(n, b * 3 + 1) + w * g(n, c * 3 + 1);
    let mut nz = u * g(n, a * 3 + 2) + v * g(n, b * 3 + 2) + w * g(n, c * 3 + 2);
    let l = norm_or_one(hypot3(nx, ny, nz));
    nx /= l; ny /= l; nz /= l;
    let edge = || (g(p, b * 3) - g(p, a * 3), g(p, b * 3 + 1) - g(p, a * 3 + 1), g(p, b * 3 + 2) - g(p, a * 3 + 2));
    let (mut ex, mut ey, mut ez) = match tan {
        Some(tg) => (
            u * g(tg, a * 3) + v * g(tg, b * 3) + w * g(tg, c * 3),
            u * g(tg, a * 3 + 1) + v * g(tg, b * 3 + 1) + w * g(tg, c * 3 + 1),
            u * g(tg, a * 3 + 2) + v * g(tg, b * 3 + 2) + w * g(tg, c * 3 + 2),
        ),
        None => edge(),
    };
    if tan.is_some() && hypot3(ex, ey, ez) < 1e-6 { (ex, ey, ez) = edge(); }
    let d = ex * nx + ey * ny + ez * nz;
    ex -= nx * d; ey -= ny * d; ez -= nz * d;
    let l = norm_or_one(hypot3(ex, ey, ez));
    ex /= l; ey /= l; ez /= l;
    f[3] = ex as f32; f[4] = ey as f32; f[5] = ez as f32;
    f[6] = (ny * ez - nz * ey) as f32; f[7] = (nz * ex - nx * ez) as f32; f[8] = (nx * ey - ny * ex) as f32;
    f[9] = nx as f32; f[10] = ny as f32; f[11] = nz as f32;
}

/// Binding of m welded garment points to the cage: triangle, barycentrics and offset in the cage frame.
pub struct Bound {
    pub tri: Vec<i32>,
    pub bary: Vec<f32>,
    pub off: Vec<f32>,
}

/// Port of `bindToProxy`. None where the JS would throw (a point with no candidate triangle).
#[allow(clippy::too_many_arguments)]
pub fn bind_to_proxy(wp: &[f32], m: usize, seeds: Option<&[i32]>, p: &[f32], n: &[f32], tan: Option<&[f32]>, topo: &Topo, hash: &Hash) -> Option<Bound> {
    let mut out = Bound { tri: vec![0; m], bary: vec![0.0; m * 3], off: vec![0.0; m * 3] };
    let nt = topo.tris.len() / 3;
    // candidate triangles in first-seen order, like the JS Set
    let mut stamp = vec![0u32; nt];
    let mut cand: Vec<usize> = Vec::with_capacity(64);
    let mut f = [0f32; 12];
    let g = |i: usize| p[i] as f64;
    for i in 0..m {
        let (x, y, z) = (wp[i * 3] as f64, wp[i * 3 + 1] as f64, wp[i * 3 + 2] as f64);
        let mut s: i64 = match seeds { Some(sd) => sd[i] as i64, None => -1 };
        if s < 0 { s = hash.nearest(p, x, y, z) as i64; }
        if s < 0 {
            let mut bd = f64::INFINITY;
            for q in 0..topo.m {
                let d = (g(q * 3) - x) * (g(q * 3) - x) + (g(q * 3 + 1) - y) * (g(q * 3 + 1) - y) + (g(q * 3 + 2) - z) * (g(q * 3 + 2) - z);
                if d < bd { bd = d; s = q as i64; }
            }
        }
        if s < 0 { return None; }
        let s = s as usize;
        let tick = (i + 1) as u32;
        cand.clear();
        let mut add = |t: i32, cand: &mut Vec<usize>| { let t = t as usize; if stamp[t] != tick { stamp[t] = tick; cand.push(t); } };
        for q in topo.vt_start[s]..topo.vt_start[s + 1] { add(topo.vt[q as usize], &mut cand); }
        for q in topo.start[s]..topo.start[s + 1] {
            let j = topo.nbr[q as usize] as usize;
            for r in topo.vt_start[j]..topo.vt_start[j + 1] { add(topo.vt[r as usize], &mut cand); }
        }
        let (mut best, mut bd) = (-1i64, f64::INFINITY);
        let mut bb = [0f64; 3];
        for &t in &cand {
            let (a, b, c) = (topo.tris[t * 3] as usize, topo.tris[t * 3 + 1] as usize, topo.tris[t * 3 + 2] as usize);
            let br = closest_bary(x, y, z, p, a, b, c);
            let qx = br[0] * g(a * 3) + br[1] * g(b * 3) + br[2] * g(c * 3);
            let qy = br[0] * g(a * 3 + 1) + br[1] * g(b * 3 + 1) + br[2] * g(c * 3 + 1);
            let qz = br[0] * g(a * 3 + 2) + br[1] * g(b * 3 + 2) + br[2] * g(c * 3 + 2);
            let d = (qx - x) * (qx - x) + (qy - y) * (qy - y) + (qz - z) * (qz - z);
            if d < bd { bd = d; best = t as i64; bb = br; }
        }
        if best < 0 { return None; }
        out.tri[i] = best as i32;
        out.bary[i * 3] = bb[0] as f32; out.bary[i * 3 + 1] = bb[1] as f32; out.bary[i * 3 + 2] = bb[2] as f32;
        frame_at(p, n, tan, topo.tris, best as usize, bb[0], bb[1], bb[2], &mut f);
        let (dx, dy, dz) = (x - f[0] as f64, y - f[1] as f64, z - f[2] as f64);
        let fv = |k: usize| f[k] as f64;
        out.off[i * 3] = (dx * fv(3) + dy * fv(4) + dz * fv(5)) as f32;
        out.off[i * 3 + 1] = (dx * fv(6) + dy * fv(7) + dz * fv(8)) as f32;
        out.off[i * 3 + 2] = (dx * fv(9) + dy * fv(10) + dz * fv(11)) as f32;
    }
    Some(out)
}

/// A binding kept in module memory between redraws (the arrays do not change after binding),
/// with its own output buffers.
pub struct Binding {
    pub tris: Vec<u32>,
    pub tri: Vec<i32>,
    pub bary: Vec<f32>,
    pub off: Vec<f32>,
    pub map: Option<Vec<i32>>,
    pub nf: Option<Vec<f32>>,
    pub out_w: Vec<f32>,
    pub out_pos: Vec<f32>,
    pub out_nrm: Vec<f32>,
    f9: Vec<f32>,
}

impl Binding {
    pub fn new(tris: Vec<u32>, tri: Vec<i32>, bary: Vec<f32>, off: Vec<f32>, map: Option<Vec<i32>>, nf: Option<Vec<f32>>) -> Binding {
        let m = tri.len();
        let nmap = map.as_ref().map_or(0, |v| v.len());
        Binding {
            out_w: vec![0.0; m * 3],
            out_pos: vec![0.0; nmap * 3],
            out_nrm: vec![0.0; if nf.is_some() { nmap * 3 } else { 0 }],
            f9: vec![0.0; if nf.is_some() { m * 9 } else { 0 }],
            tris, tri, bary, off, map, nf,
        }
    }

    /// Port of `evalBinding`: welded positions into out_w; with a map, per-vertex positions into
    /// out_pos and (with nf and want_nrm) normals into out_nrm.
    pub fn eval(&mut self, p: &[f32], n: &[f32], tan: Option<&[f32]>, want_pos: bool, want_nrm: bool) {
        let m = self.tri.len();
        let use_f9 = self.nf.is_some();
        let mut f = [0f32; 12];
        for i in 0..m {
            let (u, v, w) = (self.bary[i * 3] as f64, self.bary[i * 3 + 1] as f64, self.bary[i * 3 + 2] as f64);
            frame_at(p, n, tan, &self.tris, self.tri[i] as usize, u, v, w, &mut f);
            let (o0, o1, o2) = (self.off[i * 3] as f64, self.off[i * 3 + 1] as f64, self.off[i * 3 + 2] as f64);
            let fv = |k: usize| f[k] as f64;
            self.out_w[i * 3] = (fv(0) + o0 * fv(3) + o1 * fv(6) + o2 * fv(9)) as f32;
            self.out_w[i * 3 + 1] = (fv(1) + o0 * fv(4) + o1 * fv(7) + o2 * fv(10)) as f32;
            self.out_w[i * 3 + 2] = (fv(2) + o0 * fv(5) + o1 * fv(8) + o2 * fv(11)) as f32;
            if use_f9 { self.f9[i * 9..i * 9 + 9].copy_from_slice(&f[3..12]); }
        }
        if !want_pos { return; }
        let Some(map) = self.map.as_ref() else { return };
        for (j, &i) in map.iter().enumerate() {
            let i = i as usize;
            self.out_pos[j * 3] = self.out_w[i * 3];
            self.out_pos[j * 3 + 1] = self.out_w[i * 3 + 1];
            self.out_pos[j * 3 + 2] = self.out_w[i * 3 + 2];
            if let (true, Some(nf)) = (want_nrm, self.nf.as_ref()) {
                let e = i * 9;
                let (a, b, c) = (nf[j * 3] as f64, nf[j * 3 + 1] as f64, nf[j * 3 + 2] as f64);
                let q = |k: usize| self.f9[e + k] as f64;
                let nx = a * q(0) + b * q(3) + c * q(6);
                let ny = a * q(1) + b * q(4) + c * q(7);
                let nz = a * q(2) + b * q(5) + c * q(8);
                let l = norm_or_one(hypot3(nx, ny, nz));
                self.out_nrm[j * 3] = (nx / l) as f32;
                self.out_nrm[j * 3 + 1] = (ny / l) as f32;
                self.out_nrm[j * 3 + 2] = (nz / l) as f32;
            }
        }
    }
}
