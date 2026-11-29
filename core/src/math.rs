//! Small math helpers that match JavaScript bit for bit.

/// `Math.hypot(x, y, z)` as V8 computes it (scaled by the largest value, Kahan-compensated sum),
/// so normals come out exactly like in the JS version.
pub fn hypot3(x: f64, y: f64, z: f64) -> f64 {
    let (ax, ay, az) = (x.abs(), y.abs(), z.abs());
    if ax == f64::INFINITY || ay == f64::INFINITY || az == f64::INFINITY { return f64::INFINITY; }
    if ax.is_nan() || ay.is_nan() || az.is_nan() { return f64::NAN; }
    let max = ax.max(ay).max(az);
    if max == 0.0 { return 0.0; }
    let (mut sum, mut comp) = (0.0f64, 0.0f64);
    for v in [ax, ay, az] {
        let n = v / max;
        let summand = n * n - comp;
        let pre = sum + summand;
        comp = (pre - sum) - summand;
        sum = pre;
    }
    sum.sqrt() * max
}
