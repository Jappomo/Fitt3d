// Matte conversion: any imported material becomes a fully rough, non-metallic standard material (keeps colour, maps and alpha)
function matte(m) {
  if (!m) return m;
  const n = new T.MeshStandardMaterial({ color: m.color ? m.color.clone() : 0xffffff, map: m.map || null, normalMap: m.normalMap || null,
    alphaMap: m.alphaMap || null, transparent: !!m.transparent, opacity: m.opacity ?? 1, alphaTest: m.alphaTest || 0,
    vertexColors: !!m.vertexColors, roughness: 1, metalness: 0, side: m.side });
  n.name = m.name; if (m.normalScale) n.normalScale.copy(m.normalScale);
  if (m.skinning) n.skinning = true;
  return n;
}

