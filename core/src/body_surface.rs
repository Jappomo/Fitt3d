//! Closest point on the body surface, with an interpolated normal and a signed distance.
//! Port of `bodyVT`, `closestTri` and `bodySurface` in src/app/fitting/fit-check.js.

use crate::hash::Hash;
use crate::math::hypot3;

/// Result of one query, same fields as the JS `res` object.
#[derive(Clone, Copy)]
pub struct Hit {
    pub t: i32,
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub nx: f64,
    pub ny: f64,
    pub nz: f64,
    pub d: f64,
    pub dist: f64,
}

pub struct BodySurface {
    pub pos: Vec<f32>,
    nrm: Vec<f32>,
    tri: Vec<u32>,
    vt_start: Vec<i32>,
    vt: Vec<i32>,
    pub fine: Hash,
    coarse: Hash,
    stamp: Vec<i32>,
    tick: i32,
    /// kept between queries, like the JS `res` object (matters only in degenerate cases)
    pub res: Hit,
}

/// Barycentric weights of the closest point on triangle (a, b, c) to p (Ericson, Real-Time Collision Detection).
#[inline]
pub fn closest_tri(px: f64, py: f64, pz: f64, p: &[f32], a: usize, b: usize, c: usize) -> [f64; 3] {
    let g = |i: usize| p[i] as f64;
    let (ax, ay, az) = (g(a * 3), g(a * 3 + 1), g(a * 3 + 2));
    let (abx, aby, abz) = (g(b * 3) - ax, g(b * 3 + 1) - ay, g(b * 3 + 2) - az);
    let (acx, acy, acz) = (g(c * 3) - ax, g(c * 3 + 1) - ay, g(c * 3 + 2) - az);
    let (apx, apy, apz) = (px - ax, py - ay, pz - az);
    let d1 = abx * apx + aby * apy + abz * apz;
    let d2 = acx * apx + acy * apy + acz * apz;
    if d1 <= 0.0 && d2 <= 0.0 { return [1.0, 0.0, 0.0]; }
    let (bpx, bpy, bpz) = (px - g(b * 3), py - g(b * 3 + 1), pz - g(b * 3 + 2));
    let d3 = abx * bpx + aby * bpy + abz * bpz;
    let d4 = acx * bpx + acy * bpy + acz * bpz;
    if d3 >= 0.0 && d4 <= d3 { return [0.0, 1.0, 0.0]; }
    let vc = d1 * d4 - d3 * d2;
    if vc <= 0.0 && d1 >= 0.0 && d3 <= 0.0 { let v = d1 / (d1 - d3); return [1.0 - v, v, 0.0]; }
    let (cpx, cpy, cpz) = (px - g(c * 3), py - g(c * 3 + 1), pz - g(c * 3 + 2));
    let d5 = abx * cpx + aby * cpy + abz * cpz;
    let d6 = acx * cpx + acy * cpy + acz * cpz;
    if d6 >= 0.0 && d5 <= d6 { return [0.0, 0.0, 1.0]; }
    let vb = d5 * d2 - d1 * d6;
    if vb <= 0.0 && d2 >= 0.0 && d6 <= 0.0 { let w = d2 / (d2 - d6); return [1.0 - w, 0.0, w]; }
    let va = d3 * d6 - d5 * d4;
    if va <= 0.0 && (d4 - d3) >= 0.0 && (d5 - d6) >= 0.0 {
        let w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
        return [0.0, 1.0 - w, w];
    }
    let dn = 1.0 / (va + vb + vc);
    let (v, w) = (vb * dn, vc * dn);
    [1.0 - v - w, v, w]
}

impl BodySurface {
    pub fn new(pos: Vec<f32>, nrm: Vec<f32>, tri: Vec<u32>) -> BodySurface {
        let n = pos.len() / 3;
        // vertex -> triangles
        let mut vt_start = vec![0i32; n + 1];
        for &v in &tri { vt_start[v as usize + 1] += 1; }
        for i in 0..n { vt_start[i + 1] += vt_start[i]; }
        let mut vt = vec![0i32; tri.len()];
        let mut fill: Vec<i32> = vt_start[..n].to_vec();
        for (t, &v) in tri.iter().enumerate() {
            let v = v as usize;
            vt[fill[v] as usize] = (t / 3) as i32;
            fill[v] += 1;
        }
        let fine = Hash::new(&pos, n, 0.025);
        let coarse = Hash::new(&pos, n, 0.15);
        let stamp = vec![0i32; tri.len() / 3];
        let res = Hit { t: -1, x: 0.0, y: 0.0, z: 0.0, nx: 0.0, ny: 1.0, nz: 0.0, d: 0.0, dist: 0.0 };
        BodySurface { pos, nrm, tri, vt_start, vt, fine, coarse, stamp, tick: 0, res }
    }

    pub fn nearest_fine(&self, x: f64, y: f64, z: f64) -> i32 { self.fine.nearest(&self.pos, x, y, z) }

    /// Closest surface point among the triangles around the nearest body vertex. None if no vertex is near.
    pub fn query(&mut self, x: f64, y: f64, z: f64) -> Option<Hit> {
        let mut s = self.fine.nearest(&self.pos, x, y, z);
        if s < 0 { s = self.coarse.nearest(&self.pos, x, y, z); }
        if s < 0 { return None; }
        self.tick += 1;
        let (pb, tri) = (&self.pos, &self.tri);
        let mut best = f64::INFINITY;
        let (mut b0, mut b1, mut b2) = (0.0, 0.0, 0.0);
        let s = s as usize;
        for q in self.vt_start[s]..self.vt_start[s + 1] {
            let t = self.vt[q as usize] as usize;
            if self.stamp[t] == self.tick { continue; }
            self.stamp[t] = self.tick;
            let (a, b, c) = (tri[t * 3] as usize, tri[t * 3 + 1] as usize, tri[t * 3 + 2] as usize);
            let o = closest_tri(x, y, z, pb, a, b, c);
            let g = |i: usize| pb[i] as f64;
            let qx = o[0] * g(a * 3) + o[1] * g(b * 3) + o[2] * g(c * 3);
            let qy = o[0] * g(a * 3 + 1) + o[1] * g(b * 3 + 1) + o[2] * g(c * 3 + 1);
            let qz = o[0] * g(a * 3 + 2) + o[1] * g(b * 3 + 2) + o[2] * g(c * 3 + 2);
            let d = (qx - x) * (qx - x) + (qy - y) * (qy - y) + (qz - z) * (qz - z);
            if d < best {
                best = d;
                self.res.t = t as i32;
                b0 = o[0]; b1 = o[1]; b2 = o[2];
                self.res.x = qx; self.res.y = qy; self.res.z = qz;
            }
        }
        let r = &mut self.res;
        if r.t < 0 {
            // the JS version reads past the arrays here and gets NaN normals
            r.nx = f64::NAN; r.ny = f64::NAN; r.nz = f64::NAN;
        } else {
            let t = r.t as usize;
            let (a, b, c) = (tri[t * 3] as usize, tri[t * 3 + 1] as usize, tri[t * 3 + 2] as usize);
            let nb = |i: usize| self.nrm[i] as f64;
            let nx = b0 * nb(a * 3) + b1 * nb(b * 3) + b2 * nb(c * 3);
            let ny = b0 * nb(a * 3 + 1) + b1 * nb(b * 3 + 1) + b2 * nb(c * 3 + 1);
            let nz = b0 * nb(a * 3 + 2) + b1 * nb(b * 3 + 2) + b2 * nb(c * 3 + 2);
            let mut l = hypot3(nx, ny, nz);
            if l == 0.0 || l.is_nan() { l = 1.0; }
            r.nx = nx / l; r.ny = ny / l; r.nz = nz / l;
        }
        r.dist = best.sqrt();
        let sg = (x - r.x) * r.nx + (y - r.y) * r.ny + (z - r.z) * r.nz;
        r.d = if r.dist < 1e-6 { 0.0 } else if sg >= 0.0 { r.dist } else { -r.dist };
        Some(*r)
    }
}
