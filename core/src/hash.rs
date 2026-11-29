//! Uniform grid over points for nearest-point lookups.
//! Port of `buildHash` in src/app/avatar/body-analysis.js (same cells, same search order, same results).

pub struct Hash {
    x0: f64,
    y0: f64,
    z0: f64,
    h: f64,
    nx: i64,
    ny: i64,
    nz: i64,
    start: Vec<i32>,
    items: Vec<i32>,
}

impl Hash {
    pub fn new(pos: &[f32], n: usize, h: f64) -> Hash {
        let (mut x0, mut y0, mut z0) = (f64::INFINITY, f64::INFINITY, f64::INFINITY);
        let (mut x1, mut y1, mut z1) = (f64::NEG_INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY);
        for i in 0..n {
            let (x, y, z) = (pos[i * 3] as f64, pos[i * 3 + 1] as f64, pos[i * 3 + 2] as f64);
            if x < x0 { x0 = x; }
            if y < y0 { y0 = y; }
            if z < z0 { z0 = z; }
            if x > x1 { x1 = x; }
            if y > y1 { y1 = y; }
            if z > z1 { z1 = z; }
        }
        let nx = ((x1 - x0) / h).floor() as i64 + 1;
        let ny = ((y1 - y0) / h).floor() as i64 + 1;
        let nz = ((z1 - z0) / h).floor() as i64 + 1;
        let cells = (nx * ny * nz) as usize;
        let cell_of = |i: usize| -> usize {
            let ci = ((pos[i * 3] as f64 - x0) / h).floor() as i64;
            let cj = ((pos[i * 3 + 1] as f64 - y0) / h).floor() as i64;
            let ck = ((pos[i * 3 + 2] as f64 - z0) / h).floor() as i64;
            (ci + nx * (cj + ny * ck)) as usize
        };
        let mut start = vec![0i32; cells + 1];
        let mut items = vec![0i32; n];
        for i in 0..n { start[cell_of(i) + 1] += 1; }
        for c in 0..cells { start[c + 1] += start[c]; }
        let mut fill: Vec<i32> = start[..cells].to_vec();
        for i in 0..n {
            let c = cell_of(i);
            items[fill[c] as usize] = i as i32;
            fill[c] += 1;
        }
        Hash { x0, y0, z0, h, nx, ny, nz, start, items }
    }

    /// Index of the nearest point within 1 to 3 rings of cells around (x, y, z), or -1.
    pub fn nearest(&self, pos: &[f32], x: f64, y: f64, z: f64) -> i32 {
        let ci = ((x - self.x0) / self.h).floor() as i64;
        let cj = ((y - self.y0) / self.h).floor() as i64;
        let ck = ((z - self.z0) / self.h).floor() as i64;
        let (mut best, mut bd) = (-1i32, f64::INFINITY);
        let mut r = 1i64;
        while r <= 3 && best < 0 {
            for k in (ck - r)..=(ck + r) {
                if k < 0 || k >= self.nz { continue; }
                for j in (cj - r)..=(cj + r) {
                    if j < 0 || j >= self.ny { continue; }
                    for i in (ci - r)..=(ci + r) {
                        if i < 0 || i >= self.nx { continue; }
                        let c = (i + self.nx * (j + self.ny * k)) as usize;
                        for q in self.start[c]..self.start[c + 1] {
                            let v = self.items[q as usize] as usize;
                            let dx = pos[v * 3] as f64 - x;
                            let dy = pos[v * 3 + 1] as f64 - y;
                            let dz = pos[v * 3 + 2] as f64 - z;
                            let d = dx * dx + dy * dy + dz * dz;
                            if d < bd { bd = d; best = v as i32; }
                        }
                    }
                }
            }
            r += 1;
        }
        best
    }
}
