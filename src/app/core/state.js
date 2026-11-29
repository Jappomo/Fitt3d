/* ---------------- state ---------------- */
const S = {
  params: { ...DEF_BODY }, isMannequin: true, charRoot: null, bodyMeshes: [], B: null,
  equipped: new Map(), pose: 'rest', mixer: null, clips: [], action: null, fileName: null, filter: 'All', busy: false,
  customLib: new Map(), fitting: false, importScale: null, layerOrder: [], selected: null, sculpting: false
};
const garmentGroup = new T.Group(); garmentGroup.name = 'Garments';
const reveals = [];

