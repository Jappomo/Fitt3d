/* ---------------- status + toast ---------------- */
// the viewport only shows framerate; status text lives in the pill's tooltip and a spinner shows work in progress
function status(text, busy = false) { $('#statusText').textContent = text; $('#status').title = text; $('#status').classList.toggle('busy', busy); }
let toastT = 0;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 3200); }

