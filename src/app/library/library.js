/* ================= garment library (shelf with sections) ================= */
const FOLDER_ICON = 'M6 14h13l4 4h19v22H6z';
const DEFAULT_SECTIONS = [
  { id: 'tops', name: 'Tops', icon: 'tee' }, { id: 'outer', name: 'Outerwear', icon: 'hoodie' },
  { id: 'bottoms', name: 'Bottoms', icon: 'jeans' }, { id: 'full', name: 'Full body', icon: 'dress' },
  { id: 'shoes', name: 'Shoes', icon: 'sneakers' }, { id: 'acc', name: 'Accessories', icon: 'beanie' },
  { id: 'unsorted', name: 'Unsorted', icon: null, fixed: true }
];
S.sections = DEFAULT_SECTIONS.map(s => ({ ...s, collapsed: true }));
S.libSearch = '';
const guessTag = n => {
  n = n.toLowerCase();
  if (/hood|jacket|coat|parka|blazer|vest|cardigan/.test(n)) return 'outer';
  if (/dress|suit|jumpsuit|robe|overall|gown/.test(n)) return 'full';
  if (/pant|jean|short|skirt|trouser|legging|jogger/.test(n)) return 'bottoms';
  if (/shoe|boot|sneak|sandal|heel|loafer/.test(n)) return 'shoes';
  if (/hat|cap|glove|sock|scarf|belt|bag|glass|beanie|tie/.test(n)) return 'acc';
  if (/shirt|tee|top|blouse|tank|sweater|polo|jersey/.test(n)) return 'tops';
  return 'unsorted';
};
const newId = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

