/* ---------------- fabric material ---------------- */
function makeMaterial(entry) {
  const f = FABRICS[entry.fabric], def = entry.def;
  const col = lin(entry.color);
  let accent = col.clone().multiplyScalar(0.72);
  if (def.accent && def.accent !== 'darker') accent = lin(def.accent);
  const m = new T.MeshPhysicalMaterial({
    color: col, roughness: f.rough, metalness: 0, sheen: f.sheen, sheenRoughness: 0.7,
    sheenColor: col.clone().lerp(new T.Color(1, 1, 1), 0.12), side: T.DoubleSide, map: fabricTex(entry.fabric), envMapIntensity: 0.55
  });
  m.userData.uniforms = { uScale: { value: f.scale }, uAccent: { value: accent }, uSecond: { value: f.second ? lin(f.second) : new T.Color(0, 0, 0) } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, m.userData.uniforms);
    sh.vertexShader = 'attribute vec3 rest;\nattribute vec3 restNormal;\nattribute float accent;\nvarying vec3 vRest;\nvarying vec3 vRestN;\nvarying float vAccent;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest; vRestN = restNormal; vAccent = accent;');
    sh.fragmentShader = 'uniform float uScale;\nuniform vec3 uAccent;\nuniform vec3 uSecond;\nvarying vec3 vRest;\nvarying vec3 vRestN;\nvarying float vAccent;\n' +
      sh.fragmentShader.replace('#include <map_fragment>', `
#ifdef USE_MAP
  vec3 bw = pow(abs(normalize(vRestN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z + 1e-5);
  vec3 tp = vRest * uScale;
  float tx = texture2D(map, tp.zy).r * bw.x + texture2D(map, tp.xz).r * bw.y + texture2D(map, tp.xy).r * bw.z;
  vec3 base = mix(uSecond, diffuseColor.rgb, tx);
  base = mix(base, uAccent * mix(1.0, tx, 0.5), vAccent);
  diffuseColor.rgb = base;
#endif
  if (!gl_FrontFacing) diffuseColor.rgb *= 0.55;
`);
  };
  m.customProgramCacheKey = () => 'drape-fabric';
  return m;
}

