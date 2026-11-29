/* ---------------- garment catalog ---------------- */
const ICONS = {
  tee: 'M17 9l-9 6 4 7 5-3v21h14V19l5 3 4-7-9-6c-1 3-4 5-7 5s-6-2-7-5z',
  breton: 'M17 9l-8 5-4 24 5 1 4-18v22h20V21l4 18 5-1-4-24-8-5c-1 3-4 5-7 5s-6-2-7-5z M15 28h18 M15 34h18',
  tank: 'M18 8v5c0 4-3 6-3 10v18h18V23c0-4-3-6-3-10V8 M18 13c2 3 4 4 6 4s4-1 6-4',
  crop: 'M17 12l-8 5 3 6 5-3v10h14V20l5 3 3-6-8-5c-1 2-4 4-7 4s-6-2-7-4z',
  hoodie: 'M18 10c0-4 3-6 6-6s6 2 6 6l9 5-4 24-4-1 1-12v17H16V26l1 12-4 1-4-24 9-5z M18 10c1 4 3 6 6 6s5-2 6-6 M22 16v6 M26 16v6',
  jeans: 'M14 6h20l3 36h-8l-5-24-5 24h-8z M14 11h20',
  shorts: 'M13 10h22l3 20h-10l-4-10-4 10H10z M13 14h22',
  leggings: 'M16 6h16l1 36h-5l-4-26-4 26h-5z',
  skirt: 'M17 10h14l8 28H9z M17 14h14',
  dress: 'M19 5v7l-3 6 2 4-8 20h28l-8-20 2-4-3-6V5 M19 12h10',
  sneakers: 'M7 30c0-5 2-12 4-14l9 5 3-3c5 5 10 8 16 9 3 1 4 4 3 6H7z M7 34h35',
  boots: 'M16 6h11v18l10 6c3 2 3 5 3 8H14c1-4 2-8 2-12z M14 38v3h26v-3',
  socks: 'M18 6h11v20c3 1 6 4 6 8 0 4-3 6-7 6-3 0-5-1-7-4l-4-6c-1-2 1-4 1-6V6z M18 11h11',
  beanie: 'M9 30c0-9 7-17 15-17s15 8 15 17z M8 30h32v6H8z M21 10a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  gloves: 'M16 42V26l-5-7c-1-2 1-4 3-3l4 4V9c0-2 3-2 3 0v9V7c0-2 3-2 3 0v11V8c0-2 3-2 3 0v10v-7c0-2 3-2 3 0v17c0 4-1 7-3 10v4z'
};
const CATALOG = [
  { id: 'tee', name: 'Crew tee', cat: 'Tops', slot: 'top', fabric: 'jersey', color: '#E9E4D8', fit: 'regular', off: 0.007,
    hem: -0.02, sleeve: 0.34, neck: { f: 0.1, b: 0.025, w: 0.44 } },
  { id: 'breton', name: 'Breton top', cat: 'Tops', slot: 'top', fabric: 'stripe', color: '#26375F', fit: 'regular', off: 0.007,
    hem: -0.06, sleeve: 0.93, neck: { f: 0.06, b: 0.02, w: 0.5 } },
  { id: 'tank', name: 'Rib tank', cat: 'Tops', slot: 'top', fabric: 'rib', color: '#1D1F22', fit: 'tight', off: 0.005,
    hem: 0.0, tank: true, neck: { f: 0.17, b: 0.08, w: 0.5 } },
  { id: 'crop', name: 'Crop tee', cat: 'Tops', slot: 'top', fabric: 'rib', color: '#7A8C5A', fit: 'tight', off: 0.005,
    hem: 0.46, sleeve: 0.2, neck: { f: 0.08, b: 0.02, w: 0.44 } },
  { id: 'hoodie', name: 'Hoodie', cat: 'Tops', slot: 'outer', fabric: 'fleece', color: '#8A9BA8', fit: 'loose', off: 0.013,
    hem: -0.13, sleeve: 0.97, collar: true, hood: true, accent: 'darker' },
  { id: 'jeans', name: 'Straight jeans', cat: 'Bottoms', slot: 'bottom', fabric: 'denim', color: '#3B5578', fit: 'regular', off: 0.005,
    waist: 0.2, legs: 0.97 },
  { id: 'shorts', name: 'Chino shorts', cat: 'Bottoms', slot: 'bottom', fabric: 'canvas', color: '#C8B48E', fit: 'regular', off: 0.006,
    waist: 0.2, legs: 0.4 },
  { id: 'leggings', name: 'Leggings', cat: 'Bottoms', slot: 'bottom', fabric: 'jersey', color: '#23262B', fit: 'tight', off: 0.003,
    waist: 0.26, legs: 0.99 },
  { id: 'skirt', name: 'A-line skirt', cat: 'Bottoms', slot: 'bottom', fabric: 'plaid', color: '#9C2F2F', fit: 'regular', off: 0.006,
    skirt: { top: 0.2, len: 0.5, flare: 0.3 } },
  { id: 'dress', name: 'Slip dress', cat: 'Full body', slot: 'dress', fabric: 'satin', color: '#2F4F46', fit: 'regular', off: 0.005,
    hem: 0.1, tank: true, neck: { f: 0.15, b: 0.1, w: 0.5 }, skirt: { top: 0.16, len: 0.8, flare: 0.22 } },
  { id: 'sneakers', name: 'Sneakers', cat: 'Shoes', slot: 'feet', fabric: 'canvas', color: '#F2F0EA', fit: 'regular', off: 0.011,
    feet: true, legFrom: 0.93, sole: true, accent: '#B7824A' },
  { id: 'boots', name: 'Ankle boots', cat: 'Shoes', slot: 'feet', fabric: 'leather', color: '#5A3A28', fit: 'regular', off: 0.009,
    feet: true, legFrom: 0.76, sole: true, accent: '#1E1A18' },
  { id: 'socks', name: 'Crew socks', cat: 'Accessories', slot: 'socks', fabric: 'rib', color: '#D9D4C7', fit: 'tight', off: 0.0035,
    feet: true, legFrom: 0.78 },
  { id: 'beanie', name: 'Beanie', cat: 'Accessories', slot: 'hat', fabric: 'rib', color: '#C28A2E', fit: 'regular', off: 0.006,
    cap: 0.52, accent: 'darker' },
  { id: 'gloves', name: 'Gloves', cat: 'Accessories', slot: 'hands', fabric: 'leather', color: '#3A3431', fit: 'regular', off: 0.003,
    hands: true, armFrom: 0.9 }
];
const BY_ID = Object.fromEntries(CATALOG.map(g => [g.id, g]));
const SWATCHES = ['#E9E4D8', '#1D1F22', '#26375F', '#3B5578', '#8A9BA8', '#2F4F46', '#7A8C5A', '#C28A2E', '#9C2F2F', '#6E3B55', '#C8B48E', '#5A3A28'];
const FIT = {
  tight:   { mul: 0.6, add: 0,     smooth: 2,  amp: 0.0005, pull: 0.6 },
  regular: { mul: 1,   add: 0.002, smooth: 4,  amp: 0.0016, pull: 0.2 },
  loose:   { mul: 1,   add: 0.012, smooth: 10, amp: 0.003,  pull: 0 }
};
function slotsClash(a, b) {
  if (a === b) return true;
  const pair = new Set([a, b]);
  return pair.has('dress') && (pair.has('top') || pair.has('bottom'));
}

/* region test: returns extra offset (metres) or -1 when the vertex is not covered */
function region(def, i, B) {
  const L = B.label[i], vy = B.vY[i], t = B.t[i];
  const x = B.pos[i*3] - B.cx, y = B.pos[i*3+1], z = B.pos[i*3+2];
  if (L === TORSO || L === LEG) {
    if (def.hem !== undefined && vy >= def.hem && !cutNeck(def, x, z, vy, B) && !cutTank(def, x, vy, B)) return 0;
    if (def.waist !== undefined && vy <= def.waist && (L === TORSO || t <= def.legs)) return 0;
    if (def.legFrom !== undefined && L === LEG && t >= def.legFrom) return 0;
    return -1;
  }
  if (L === ARM) {
    if (def.sleeve !== undefined && t <= def.sleeve) return 0;
    if (def.armFrom !== undefined && t >= def.armFrom) return 0;
    return -1;
  }
  if (L === HAND) return def.hands ? 0 : -1;
  if (L === FOOT) return def.feet ? 0 : -1;
  const headSpan = Math.max(1e-6, B.headTopY - B.headBaseY);
  if (L === NECK || L === HEAD) {
    if (def.collar && L === NECK && y < B.headBaseY) return 0.01;
    if (def.hood && (z - B.headCZ) * B.face < 0.3 * B.headDepth) return 0.026 + 0.012 * Math.max(0, (y - B.headBaseY) / headSpan);
    if (def.cap !== undefined && y >= B.headTopY - def.cap * headSpan) return (y > B.headTopY - 0.25 * headSpan) ? 0.004 : 0;
    return -1;
  }
  return -1;
}
function cutNeck(def, x, z, vy, B) {
  if (!def.neck) return false;
  const w = def.neck.w * B.shoulderX, r = Math.abs(x) / w;
  if (vy > 0.985 && r < 1.4) return true;
  if (r >= 1) return false;
  const front = (z - B.cz) * B.face > 0;
  return vy > 1 - (front ? def.neck.f : def.neck.b) * (1 - r * r) - 0.015;
}
function cutTank(def, x, vy, B) {
  if (!def.tank) return false;
  const ax = Math.abs(x) / B.shoulderX;
  if (vy > 0.6 && ax > 0.74) return true;
  if (vy > 0.8 && (ax < 0.3 || ax > 0.6)) return true;
  return false;
}
function accentOf(def, i, B) {
  if (!def.accent) return 0;
  const L = B.label[i];
  if (def.sole) return (B.nrm[i*3+1] < -0.45 || B.pos[i*3+1] < B.minY + 0.018 * B.unit) ? 1 : 0;
  if (def.id === 'hoodie') return (L === ARM && B.t[i] > 0.88) || ((L === TORSO || L === LEG) && B.vY[i] < def.hem + 0.07) ? 1 : 0;
  if (def.cap !== undefined) { const hs = B.headTopY - B.headBaseY; return B.pos[i*3+1] < B.headTopY - def.cap * hs + 0.035 * B.unit ? 1 : 0; }
  return 0;
}

