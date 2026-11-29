/* ================= Menu bar: File · Edit · Settings · Info ================= */
const DISCORD_URL = '';            // set the invite link here to enable File > Join Discord
const MIc = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const MICONS = {
  save: MIc('<path d="M4 4h9.5L16 6.5V16H4z"/><path d="M7 4v4h6V4M7 16v-5h6v5"/>'),
  saveAs: MIc('<path d="M4 4h8l2.5 2.5V9M4 4v12h6"/><path d="M7 4v3.5h5M13 13l3-3 1.5 1.5-3 3H13z"/>'),
  open: MIc('<path d="M3 6.5V15h12.5l2-6.5H6.5L4.5 15M3 6.5V4.5h5l1.5 2h6V8.5"/>'),
  export: MIc('<path d="M10 3v10M6.5 6.5 10 3l3.5 3.5M3.5 13.5V17h13v-3.5"/>'),
  discord: MIc('<path d="M6 5.5c1.2-.5 2.5-.8 4-.8s2.8.3 4 .8c1.3 2 2 4 2 6.5-1.1 1-2.4 1.6-3.8 2l-.8-1.4M6 5.5C4.7 7.5 4 9.5 4 12c1.1 1 2.4 1.6 3.8 2l.8-1.4M6.5 12c2.3 1 4.7 1 7 0"/><circle cx="8" cy="9.8" r=".9"/><circle cx="12" cy="9.8" r=".9"/>'),
  undo: MIc('<path d="M7.5 5 4 8.5 7.5 12"/><path d="M4 8.5h8a4 4 0 0 1 0 8H9"/>'),
  redo: MIc('<path d="M12.5 5 16 8.5 12.5 12"/><path d="M16 8.5H8a4 4 0 0 0 0 8h3"/>'),
  sel: MIc('<path d="M5 3.5 15 9l-4.5 1.2L8.5 15z"/><path d="M3.5 16.5h5" stroke-dasharray="1.5 2"/>'),
  keys: MIc('<rect x="2.5" y="5.5" width="15" height="9" rx="2"/><path d="M5.5 8.5h1M9 8.5h2M13.5 8.5h1M6.5 11.5h7"/>'),
  notes: MIc('<path d="M5 3.5h7l3 3v10H5z"/><path d="M12 3.5v3h3M7.5 10h5M7.5 13h3.5"/>'),
  mail: MIc('<rect x="3" y="5" width="14" height="10.5" rx="2"/><path d="m3.5 6 6.5 5 6.5-5"/>'),
  heart: MIc('<path d="M10 16s-6-3.6-6-8a3.3 3.3 0 0 1 6-2 3.3 3.3 0 0 1 6 2c0 4.4-6 8-6 8z"/>'),
  trash: MIc('<path d="M4 6h12M8 6V4.5h4V6M5.5 6l.8 10h7.4l.8-10M8.5 9v4.5M11.5 9v4.5"/>'),
  tour: MIc('<circle cx="10" cy="10" r="7"/><path d="m8.2 7 4.6 3-4.6 3z"/>'),
  send: MIc('<path d="M17 3 8.5 11.5M17 3l-5 14-3.5-5.5L3 8z"/>'),
  importI: MIc('<path d="M10 3v10M6.5 9.5 10 13l3.5-3.5M3.5 14.5V17h13v-2.5"/>'),
  tee: MIc('<path d="M7 3 3.5 5.2l1.4 2.7 1.6-.9V17h7V7l1.6.9 1.4-2.7L13 3c-.5 1.2-1.7 2-3 2s-2.5-.8-3-2z"/>'),
  person: MIc('<circle cx="10" cy="5" r="2.6"/><path d="M4.5 17c.6-3.4 2.7-5.2 5.5-5.2s4.9 1.8 5.5 5.2"/>'),
  desel: MIc('<rect x="3.5" y="3.5" width="13" height="13" rx="2" stroke-dasharray="2.5 2.5"/>'),
  info: MIc('<circle cx="10" cy="10" r="7"/><path d="M10 9v5M10 6.2v.1"/>')
};

