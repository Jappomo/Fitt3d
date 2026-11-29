/* ---------------- noise ---------------- */
function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(c(0,0,0), c(1,0,0), u), l(c(0,1,0), c(1,1,0), u), v),
           l(l(c(0,0,1), c(1,0,1), u), l(c(0,1,1), c(1,1,1), u), v), w);
}
function tnoise(x, y, px, py) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const c = (i, j) => hash3((((xi + i) % px) + px) % px, (((yi + j) % py) + py) % py, 11);
  const a = c(0,0) + (c(1,0) - c(0,0)) * u, b = c(0,1) + (c(1,1) - c(0,1)) * u;
  return a + (b - a) * v;
}
function tfbm(x, y, px, py, oct = 3) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let o = 0; o < oct; o++) { s += a * tnoise(x * f, y * f, px * f, py * f); n += a; a *= 0.5; f *= 2; }
  return s / n;
}

/* ---------------- fabrics ---------------- */
const FABRICS = {
  jersey:  { label: 'Cotton jersey', rough: 0.9,  sheen: 0.6,  scale: 14 },
  denim:   { label: 'Denim',         rough: 0.93, sheen: 0.25, scale: 11 },
  fleece:  { label: 'Fleece',        rough: 0.96, sheen: 0.5,  scale: 9 },
  rib:     { label: 'Rib knit',      rough: 0.9,  sheen: 0.7,  scale: 9 },
  stripe:  { label: 'Breton stripe', rough: 0.88, sheen: 0.5,  scale: 4.2, second: '#F1ECE1' },
  plaid:   { label: 'Plaid flannel', rough: 0.92, sheen: 0.6,  scale: 2.6, second: '#1B1E1C' },
  canvas:  { label: 'Canvas twill',  rough: 0.86, sheen: 0.2,  scale: 12 },
  satin:   { label: 'Satin',         rough: 0.32, sheen: 0.4,  scale: 8 },
  leather: { label: 'Leather',       rough: 0.42, sheen: 0,    scale: 6 }
};
function texValue(kind, x, y) {
  switch (kind) {
    case 'jersey': {
      const sx = (x % 8) / 8, sy = (y % 8) / 8, k = Math.abs(sx - 0.5) * 2;
      const st = 1 - Math.min(1, Math.abs(sy - k) * 2.4);
      return 0.8 + 0.13 * st + 0.08 * tfbm(x / 16, y / 16, 16, 16);
    }
    case 'denim': {
      const tw = (((x + y * 2) % 8) + 8) % 8 < 4 ? 1 : 0;
      const n = tfbm(x / 8, y / 32, 32, 8);
      const slub = tnoise(x / 4, y / 64, 64, 4);
      return 0.62 + 0.18 * tw + 0.2 * n + (slub > 0.82 ? 0.12 : 0);
    }
    case 'fleece': return 0.8 + 0.2 * tfbm(x / 16, y / 16, 16, 16, 4);
    case 'rib': return 0.74 + 0.2 * (0.5 + 0.5 * Math.cos(x / 256 * TAU * 32)) + 0.06 * tnoise(x / 8, y / 8, 32, 32);
    case 'stripe': return ((y % 32) < 13 ? 1 : 0.06) + 0.05 * tnoise(x / 4, y / 4, 64, 64);
    case 'plaid': {
      const band = u => { const m = u % 64; return m < 18 ? 1 : m < 22 ? 0 : m < 38 ? 0.45 : m < 40 ? 1 : 0; };
      const weave = ((x + y) % 4) < 2 ? 0.04 : 0;
      return Math.max(0, 1 - 0.34 * band(x) - 0.34 * band(y) - weave);
    }
    case 'canvas': return (((x >> 1) + (y >> 1)) % 2 ? 0.86 : 0.97) + 0.05 * tnoise(x / 8, y / 8, 32, 32);
    case 'satin': return 0.94 + 0.06 * tnoise(x / 32, y / 2, 8, 128);
    case 'leather': {
      const n = tfbm(x / 16, y / 16, 16, 16, 4);
      const c = Math.abs(tfbm(x / 8, y / 8, 32, 32, 2) - 0.5) * 2;
      return 0.84 + 0.12 * n - (c < 0.06 ? 0.08 : 0);
    }
  }
  return 1;
}
const texCache = {};
function fabricTex(kind) {
  if (texCache[kind]) return texCache[kind];
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = Math.max(0, Math.min(1, texValue(kind, x, y))) * 255, o = (y * N + x) * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = v; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
  return (texCache[kind] = t);
}

/* ---------------- cutting-mat floor ---------------- */
function matTexture() {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(N/2, N/2, 0, N/2, N/2, N/2); gr.addColorStop(0, '#3a404a'); gr.addColorStop(1, '#262a31');
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  const cm = N / 250; // disc is 250 cm across
  for (let i = 0; i <= 250; i++) {
    const p = i * cm, major = i % 10 === 0, mid = i % 5 === 0;
    g.strokeStyle = major ? 'rgba(190,200,220,.22)' : mid ? 'rgba(190,200,220,.1)' : 'rgba(190,200,220,.04)';
    g.lineWidth = major ? 1.6 : 1;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, N); g.moveTo(0, p); g.lineTo(N, p); g.stroke();
  }
  g.strokeStyle = 'rgba(143,124,248,.35)'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(N, N); g.moveTo(N, 0); g.lineTo(0, N); g.stroke();
  g.fillStyle = 'rgba(190,200,220,.35)'; g.font = '14px monospace';
  for (let i = 10; i < 250; i += 10) g.fillText(String(i), i * cm + 3, 16);
  const t = new T.CanvasTexture(c); t.anisotropy = 8; t.encoding = T.sRGBEncoding;
  return t;
}

