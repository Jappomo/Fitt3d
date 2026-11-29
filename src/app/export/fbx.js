/* ---------- FBX (binary 7.4) ---------- */
const FBXW = (() => {
  const P = (t, v) => ({ t, v });
  const node = (name, props = [], kids = []) => ({ name, props, kids });
  class Buf {
    constructor() { this.a = new Uint8Array(1 << 20); this.n = 0; this.dv = new DataView(this.a.buffer); }
    need(k) { if (this.n + k <= this.a.length) return; let c = this.a.length * 2; while (c < this.n + k) c *= 2; const b = new Uint8Array(c); b.set(this.a.subarray(0, this.n)); this.a = b; this.dv = new DataView(b.buffer); }
    u8(v) { this.need(1); this.a[this.n++] = v; } u32(v) { this.need(4); this.dv.setUint32(this.n, v, true); this.n += 4; }
    i16(v) { this.need(2); this.dv.setInt16(this.n, v, true); this.n += 2; } i32(v) { this.need(4); this.dv.setInt32(this.n, v, true); this.n += 4; }
    f32(v) { this.need(4); this.dv.setFloat32(this.n, v, true); this.n += 4; } f64(v) { this.need(8); this.dv.setFloat64(this.n, v, true); this.n += 8; }
    i64(v) { this.need(8); this.dv.setBigInt64(this.n, BigInt(v), true); this.n += 8; }
    bytes(b) { this.need(b.length); this.a.set(b, this.n); this.n += b.length; }
  }
  const enc = new TextEncoder();
  const strBytes = s => typeof s === 'string' ? enc.encode(s) : s;
  function writeProp(b, p) {
    b.u8(p.t.charCodeAt(0));
    switch (p.t) {
      case 'C': b.u8(p.v ? 1 : 0); break; case 'Y': b.i16(p.v); break; case 'I': b.i32(p.v); break;
      case 'F': b.f32(p.v); break; case 'D': b.f64(p.v); break; case 'L': b.i64(p.v); break;
      case 'S': case 'R': { const s = strBytes(p.v); b.u32(s.length); b.bytes(s); break; }
      default: { // arrays
        const T0 = { d: Float64Array, f: Float32Array, i: Int32Array, l: BigInt64Array, b: Uint8Array }[p.t];
        const arr = p.v instanceof T0 ? p.v : (p.t === 'l' ? BigInt64Array.from(p.v, x => BigInt(x)) : T0.from(p.v));
        const raw = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
        b.u32(arr.length);
        if (raw.length > 128) { const z = fflate.zlibSync(raw, { level: 6 }); b.u32(1); b.u32(z.length); b.bytes(z); }
        else { b.u32(0); b.u32(raw.length); b.bytes(raw); }
      }
    }
  }
  function writeNode(b, nd) {
    const start = b.n; b.u32(0); b.u32(nd.props.length); b.u32(0);
    const nm = enc.encode(nd.name); b.u8(nm.length); b.bytes(nm);
    const ps = b.n; for (const p of nd.props) writeProp(b, p); const plen = b.n - ps;
    for (const k of nd.kids) writeNode(b, k);
    if (nd.kids.length || !nd.props.length) b.bytes(new Uint8Array(13));
    b.dv.setUint32(start, b.n, true); b.dv.setUint32(start + 8, plen, true);
  }
  function encode(top, version = 7400) {
    const b = new Buf();
    b.bytes(enc.encode('Kaydara FBX Binary  ')); b.u8(0); b.u8(0x1a); b.u8(0); b.u32(version);
    for (const nd of top) writeNode(b, nd);
    b.bytes(new Uint8Array(13));
    b.bytes(Uint8Array.from([0xfa, 0xbc, 0xab, 0x09, 0xd0, 0xc8, 0xd4, 0x66, 0xb1, 0x76, 0xfb, 0x83, 0x1c, 0xf7, 0x26, 0x7e]));
    b.bytes(new Uint8Array(4));
    let pad = ((b.n + 15) & ~15) - b.n; if (pad === 0) pad = 16; b.bytes(new Uint8Array(pad));
    b.u32(version); b.bytes(new Uint8Array(120));
    b.bytes(Uint8Array.from([0xf8, 0x5a, 0x8c, 0x6a, 0xde, 0xf5, 0xd9, 0x7e, 0xec, 0xe9, 0x0c, 0xe3, 0x75, 0x8f, 0x29, 0x0b]));
    return b.a.slice(0, b.n);
  }
  return { P, node, encode };
})();
const fbxName = (name, cls) => { const a = enc8(String(name).replace(/[\x00\x01]/g, '')), b = enc8(cls); const o = new Uint8Array(a.length + 2 + b.length); o.set(a); o[a.length] = 0; o[a.length + 1] = 1; o.set(b, a.length + 2); return o; };
const enc8 = s => new TextEncoder().encode(s);
async function writeFBX(X, o) {
  // the scene is in metres. FBX is written in centimetres (UnitScaleFactor 1) unless o.units is 'm' (UnitScaleFactor 100),
  // Y up unless o.upAxis is 'z' (everything turned +90 degrees about X, so +Y becomes +Z and the front faces -Y)
  const { P, node } = FBXW, CM = o.units === 'm' ? 1 : 100, ZUP = o.upAxis === 'z', USF = 100 / CM;
  const RZ = new T.Matrix4().makeRotationX(Math.PI / 2);
  let nid = 1000000;
  const id = () => ++nid;
  const p70 = list => node('Properties70', [], list.map(a => node('P', a)));
  const pS = s => P('S', s), pI = v => P('I', v), pD = v => P('D', v), pL = v => P('L', v);
  const vec3P = (name, type, x, y, z) => [pS(name), pS(type), pS(''), pS('A'), pD(x), pD(y), pD(z)];
  const objects = [], conns = [], conn = (a, b, prop) => conns.push(node('C', prop ? [pS('OP'), pL(a), pL(b), pS(prop)] : [pS('OO'), pL(a), pL(b)]));
  const counts = {}; const count = k => (counts[k] = (counts[k] || 0) + 1);
  const toArr = m => Array.from(m.elements);
  const cmMat = m => { const c = ZUP ? RZ.clone().multiply(m) : m.clone(); c.elements[12] *= CM; c.elements[13] *= CM; c.elements[14] *= CM; return c; };
  const trs = M => { const t = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); M.decompose(t, q, s); const e = new T.Euler().setFromQuaternion(q, 'ZYX'); return { t, r: [e.x, e.y, e.z].map(T.MathUtils.radToDeg), s }; };
  const modelNode = (mid, name, type, L, extra) => { const k = trs(L); count('Model');
    return node('Model', [pL(mid), P('S', fbxName(name, 'Model')), pS(type)], [node('Version', [pI(232)]),
      p70([vec3P('Lcl Translation', 'Lcl Translation', k.t.x, k.t.y, k.t.z), vec3P('Lcl Rotation', 'Lcl Rotation', ...k.r), vec3P('Lcl Scaling', 'Lcl Scaling', k.s.x, k.s.y, k.s.z),
        [pS('DefaultAttributeIndex'), pS('int'), pS('Integer'), pS(''), pI(0)], [pS('InheritType'), pS('enum'), pS(''), pS(''), pI(1)], ...(extra || [])]),
      node('MultiLayer', [pI(0)]), node('MultiTake', [pI(0)]), node('Shading', [P('C', true)]), node('Culling', [pS('CullingOff')])]); };
  // skeleton
  const boneIds = [];
  if (X.rigged) X.bones.forEach((b, i) => {
    const mid = id(), aid = id(); boneIds.push(mid);
    const L = b.parent >= 0 ? cmMat(X.bones[b.parent].pose).invert().multiply(cmMat(b.pose)) : cmMat(b.pose);
    objects.push(modelNode(mid, b.name, 'LimbNode', L));
    objects.push(node('NodeAttribute', [pL(aid), P('S', fbxName(b.name, 'NodeAttribute')), pS('LimbNode')], [p70([[pS('Size'), pS('double'), pS('Number'), pS(''), pD(1)]]), node('TypeFlags', [pS('Skeleton')])])); count('NodeAttribute');
    conn(aid, mid);
  });
  X.bones.forEach((b, i) => { if (X.rigged) conn(boneIds[i], b.parent >= 0 ? boneIds[b.parent] : 0); });
  // materials (shared) and textures
  const matIds = new Map(), texDone = new Map();
  const matFor = async m => {
    if (matIds.has(m)) return matIds.get(m);
    const mid = id(), c = m.color || new T.Color(1, 1, 1), op = m.opacity ?? 1; matIds.set(m, mid); count('Material');
    objects.push(node('Material', [pL(mid), P('S', fbxName(m.name || 'Material', 'Material')), pS('')], [node('Version', [pI(102)]), node('ShadingModel', [pS('Phong')]), node('MultiLayer', [pI(0)]),
      p70([vec3P('DiffuseColor', 'Color', c.r, c.g, c.b), [pS('DiffuseFactor'), pS('double'), pS('Number'), pS('A'), pD(1)], vec3P('AmbientColor', 'Color', 0, 0, 0),
        vec3P('SpecularColor', 'Color', 0, 0, 0), [pS('SpecularFactor'), pS('double'), pS('Number'), pS('A'), pD(0)], [pS('ShininessExponent'), pS('double'), pS('Number'), pS('A'), pD(2)],
        [pS('TransparencyFactor'), pS('double'), pS('Number'), pS('A'), pD(1 - op)], [pS('Opacity'), pS('double'), pS('Number'), pS('A'), pD(op)]])]));
    if (o.maps) for (const [k, slot] of [['map', 'DiffuseColor'], ['normalMap', 'NormalMap']]) {
      const tx = m[k]; if (!tx || !tx.image) continue;
      let t = texDone.get(tx.image);
      if (!t) {
        const tid = id(), vid = id(), fname = (tx.name || m.name || 'texture').replace(/[^\w.-]+/g, '_').replace(/\.(png|jpe?g|webp)$/i, '') + '_' + texDone.size + '.png';
        const data = await imageBytes(tx.image);
        objects.push(node('Video', [pL(vid), P('S', fbxName(fname, 'Video')), pS('Clip')], [node('Type', [pS('Clip')]), p70([[pS('Path'), pS('KString'), pS('XRefUrl'), pS(''), pS(fname)]]),
          node('UseMipMap', [pI(0)]), node('Filename', [pS(fname)]), node('RelativeFilename', [pS(fname)]), node('Content', [P('R', data)])])); count('Video');
        objects.push(node('Texture', [pL(tid), P('S', fbxName(fname, 'Texture')), pS('')], [node('Type', [pS('TextureVideoClip')]), node('Version', [pI(202)]), node('TextureName', [P('S', fbxName(fname, 'Texture'))]),
          p70([[pS('UseMaterial'), pS('bool'), pS(''), pS(''), pI(1)]]), node('Media', [P('S', fbxName(fname, 'Video'))]), node('FileName', [pS(fname)]), node('RelativeFilename', [pS(fname)]),
          node('ModelUVTranslation', [pD(0), pD(0)]), node('ModelUVScaling', [pD(1), pD(1)]), node('Texture_Alpha_Source', [pS('None')]), node('Cropping', [pI(0), pI(0), pI(0), pI(0)])])); count('Texture');
        conn(vid, tid); t = tid; texDone.set(tx.image, tid);
      }
      conn(t, mid, slot);
    }
    return mid;
  };
  const poseNodes = [];
  const cageMat = { name: 'Cage', color: new T.Color(0.36, 0.79, 0.84), opacity: 1 };
  for (const m of X.meshes) {
    const mid = id(), gid = id(); const tris = m.index.length / 3;
    const pvi = new Int32Array(m.index.length), nrm = new Float64Array(m.index.length * 3);
    const turn = ZUP && !(m.boneParent >= 0 && X.rigged);   // meshes carried by a joint are in the joint's frame, which is turned already
    for (let t = 0; t < tris; t++) for (let c = 0; c < 3; c++) { const k = t * 3 + c, cp = m.cornerCp[k]; pvi[k] = c === 2 ? -cp - 1 : cp; const nn = m.cornerN[k];
      if (turn) { nrm[k*3] = nn[0]; nrm[k*3+1] = -nn[2]; nrm[k*3+2] = nn[1]; } else { nrm[k*3] = nn[0]; nrm[k*3+1] = nn[1]; nrm[k*3+2] = nn[2]; } }
    const verts = new Float64Array(m.cp.length);
    if (turn) for (let i = 0; i < m.cp.length; i += 3) { verts[i] = m.cp[i] * CM; verts[i+1] = -m.cp[i+2] * CM; verts[i+2] = m.cp[i+1] * CM; }
    else for (let i = 0; i < m.cp.length; i++) verts[i] = m.cp[i] * CM;
    const layer = [node('Version', [pI(100)]), node('LayerElement', [], [node('Type', [pS('LayerElementNormal')]), node('TypedIndex', [pI(0)])])];
    const geoKids = [p70([]), node('GeometryVersion', [pI(124)]), node('Vertices', [P('d', verts)]), node('PolygonVertexIndex', [P('i', pvi)]),
      node('LayerElementNormal', [pI(0)], [node('Version', [pI(101)]), node('Name', [pS('')]), node('MappingInformationType', [pS('ByPolygonVertex')]), node('ReferenceInformationType', [pS('Direct')]), node('Normals', [P('d', nrm)])])];
    if (m.cornerUV) {
      const uvKey = new Map(), uvs = [], uvi = new Int32Array(m.cornerUV.length);
      m.cornerUV.forEach((u, k) => { const key = Math.round(u[0] * 1e6) + ',' + Math.round(u[1] * 1e6); let j = uvKey.get(key); if (j === undefined) { j = uvs.length / 2; uvKey.set(key, j); uvs.push(u[0], u[1]); } uvi[k] = j; });
      geoKids.push(node('LayerElementUV', [pI(0)], [node('Version', [pI(101)]), node('Name', [pS('UVMap')]), node('MappingInformationType', [pS('ByPolygonVertex')]), node('ReferenceInformationType', [pS('IndexToDirect')]),
        node('UV', [P('d', new Float64Array(uvs))]), node('UVIndex', [P('i', uvi)])]));
      layer.push(node('LayerElement', [], [node('Type', [pS('LayerElementUV')]), node('TypedIndex', [pI(0)])]));
    }
    if (m.cornerCol) {   // cloth mask as vertex colours
      const cKey = new Map(), cols = [], ci = new Int32Array(m.cornerCol.length);
      m.cornerCol.forEach((c, k) => { const key = c.map(x => Math.round(x * 1e4)).join(','); let j = cKey.get(key); if (j === undefined) { j = cols.length / 4; cKey.set(key, j); cols.push(c[0], c[1], c[2], c[3]); } ci[k] = j; });
      geoKids.push(node('LayerElementColor', [pI(0)], [node('Version', [pI(101)]), node('Name', [pS('ClothMask')]), node('MappingInformationType', [pS('ByPolygonVertex')]), node('ReferenceInformationType', [pS('IndexToDirect')]),
        node('Colors', [P('d', new Float64Array(cols))]), node('ColorIndex', [P('i', ci)])]));
      layer.push(node('LayerElement', [], [node('Type', [pS('LayerElementColor')]), node('TypedIndex', [pI(0)])]));
    }
    const pm = new Int32Array(tris); for (const g of m.groups) for (let t = g.start / 3; t < (g.start + g.count) / 3; t++) pm[t] = g.mi;
    const usedMats = m.cage ? [cageMat] : m.mats;
    geoKids.push(node('LayerElementMaterial', [pI(0)], [node('Version', [pI(101)]), node('Name', [pS('')]), node('MappingInformationType', [pS(usedMats.length > 1 ? 'ByPolygon' : 'AllSame')]),
      node('ReferenceInformationType', [pS('IndexToDirect')]), node('Materials', [P('i', usedMats.length > 1 ? pm : new Int32Array([0]))])]));
    layer.push(node('LayerElement', [], [node('Type', [pS('LayerElementMaterial')]), node('TypedIndex', [pI(0)])]));
    geoKids.push(node('Layer', [pI(0)], layer));
    objects.push(node('Geometry', [pL(gid), P('S', fbxName(m.name, 'Geometry')), pS('Mesh')], geoKids)); count('Geometry');
    const local = new T.Matrix4();
    objects.push(modelNode(mid, m.name, 'Mesh', local, m.clothP ? clothFbxProps(m.clothP, pS, pD) : null));
    conn(gid, mid); conn(mid, m.boneParent >= 0 && X.rigged ? boneIds[m.boneParent] : 0);
    for (const mt of usedMats) conn(await matFor(mt), mid);
    poseNodes.push([mid, m.boneParent >= 0 && X.rigged ? cmMat(X.bones[m.boneParent].bind) : new T.Matrix4()]);
    // skin
    if (m.cpSkin && X.rigged) {
      const sid = id(); count('Deformer');
      objects.push(node('Deformer', [pL(sid), P('S', fbxName(m.name, 'Deformer')), pS('Skin')], [node('Version', [pI(101)]), node('Link_DeformAcuracy', [pD(50)]), node('SkinningType', [pS('Linear')])]));
      conn(sid, gid);
      const per = new Map(), nc = m.cp.length / 3;
      for (let v = 0; v < nc; v++) for (let k = 0; k < 4; k++) { const w = m.cpSkin.w[v*4+k]; if (w <= 0) continue; const b = m.cpSkin.idx[v*4+k]; if (!per.has(b)) per.set(b, [[], []]); per.get(b)[0].push(v); per.get(b)[1].push(w); }
      for (const [b, [ix, ws]] of per) {
        const cid = id(); count('Deformer'); const link = cmMat(X.bones[b].bind);
        objects.push(node('Deformer', [pL(cid), P('S', fbxName(X.bones[b].name, 'SubDeformer')), pS('Cluster')], [node('Version', [pI(100)]), node('UserData', [pS(''), pS('')]),
          node('Indexes', [P('i', new Int32Array(ix))]), node('Weights', [P('d', new Float64Array(ws))]),
          node('Transform', [P('d', new Float64Array(toArr(link.clone().invert())))]), node('TransformLink', [P('d', new Float64Array(toArr(link)))])]));
        conn(cid, sid); conn(boneIds[b], cid);
      }
    }
  }
  if (X.rigged) {
    X.bones.forEach((b, i) => poseNodes.push([boneIds[i], cmMat(b.bind)]));
    const pid = id(); count('Pose');
    objects.push(node('Pose', [pL(pid), P('S', fbxName('BindPose', 'Pose')), pS('BindPose')], [node('Type', [pS('BindPose')]), node('Version', [pI(100)]), node('NbPoseNodes', [pI(poseNodes.length)]),
      ...poseNodes.map(([n, M]) => node('PoseNode', [], [node('Node', [pL(n)]), node('Matrix', [P('d', new Float64Array(toArr(M)))])]))]));
  }
  const now = new Date();
  const header = node('FBXHeaderExtension', [], [node('FBXHeaderVersion', [pI(1003)]), node('FBXVersion', [pI(7400)]), node('EncryptionType', [pI(0)]),
    node('CreationTimeStamp', [], [node('Version', [pI(1000)]), node('Year', [pI(now.getFullYear())]), node('Month', [pI(now.getMonth() + 1)]), node('Day', [pI(now.getDate())]),
      node('Hour', [pI(now.getHours())]), node('Minute', [pI(now.getMinutes())]), node('Second', [pI(now.getSeconds())]), node('Millisecond', [pI(0)])]),
    node('Creator', [pS('FITT3D ' + APP_VERSION)]),
    node('SceneInfo', [P('S', fbxName('GlobalInfo', 'SceneInfo')), pS('UserData')], [node('Type', [pS('UserData')]), node('Version', [pI(100)]),
      node('MetaData', [], [node('Version', [pI(100)]), node('Title', [pS('')]), node('Subject', [pS('')]), node('Author', [pS('')]), node('Keywords', [pS('')]), node('Revision', [pS('')]), node('Comment', [pS('')])])])]);
  const gs = node('GlobalSettings', [], [node('Version', [pI(1000)]), p70([
    [pS('UpAxis'), pS('int'), pS('Integer'), pS(''), pI(ZUP ? 2 : 1)], [pS('UpAxisSign'), pS('int'), pS('Integer'), pS(''), pI(1)],
    [pS('FrontAxis'), pS('int'), pS('Integer'), pS(''), pI(ZUP ? 1 : 2)], [pS('FrontAxisSign'), pS('int'), pS('Integer'), pS(''), pI(ZUP ? -1 : 1)],
    [pS('CoordAxis'), pS('int'), pS('Integer'), pS(''), pI(0)], [pS('CoordAxisSign'), pS('int'), pS('Integer'), pS(''), pI(1)],
    [pS('OriginalUpAxis'), pS('int'), pS('Integer'), pS(''), pI(ZUP ? 2 : 1)], [pS('OriginalUpAxisSign'), pS('int'), pS('Integer'), pS(''), pI(1)],
    [pS('UnitScaleFactor'), pS('double'), pS('Number'), pS(''), pD(USF)], [pS('OriginalUnitScaleFactor'), pS('double'), pS('Number'), pS(''), pD(USF)],
    [pS('AmbientColor'), pS('ColorRGB'), pS('Color'), pS(''), pD(0), pD(0), pD(0)], [pS('DefaultCamera'), pS('KString'), pS(''), pS(''), pS('Producer Perspective')],
    [pS('TimeMode'), pS('enum'), pS(''), pS(''), pI(11)], [pS('TimeSpanStart'), pS('KTime'), pS('Time'), pS(''), pL(0)], [pS('TimeSpanStop'), pS('KTime'), pS('Time'), pS(''), pL(46186158000)],
    [pS('CustomFrameRate'), pS('double'), pS('Number'), pS(''), pD(24)]])]);
  const defs = node('Definitions', [], [node('Version', [pI(100)]), node('Count', [pI(Object.values(counts).reduce((a, b) => a + b, 1))]),
    node('ObjectType', [pS('GlobalSettings')], [node('Count', [pI(1)])]), ...Object.entries(counts).map(([k, c]) => node('ObjectType', [pS(k)], [node('Count', [pI(c)])]))]);
  const top = [header,
    node('FileId', [P('R', Uint8Array.from([0x28, 0xb3, 0x2a, 0xeb, 0xb6, 0x24, 0xcc, 0xc2, 0xbf, 0xc8, 0xb0, 0x2a, 0xa9, 0x2b, 0xfc, 0xf1]))]),
    node('CreationTime', [pS('1970-01-01 10:00:00:000')]), node('Creator', [pS('FITT3D ' + APP_VERSION)]),
    gs, node('Documents', [], [node('Count', [pI(1)]), node('Document', [pL(id()), pS('Scene'), pS('Scene')], [p70([[pS('SourceObject'), pS('object'), pS(''), pS('')], [pS('ActiveAnimStackName'), pS('KString'), pS(''), pS(''), pS('')]]), node('RootNode', [pL(0)])])]),
    node('References', []), defs, node('Objects', [], objects), node('Connections', [], conns), node('Takes', [], [node('Current', [pS('')])])];
  return FBXW.encode(top);
}

