// file drop chooser
let pendingFile = null;
function chooseFile(f) {
  pendingFile = f;
  $('#chooserName').textContent = f.name;
  $('#chooser').hidden = false;
  $('#chooseGarment').focus();
}
$('#chooser').addEventListener('click', ev => {
  const b = ev.target.closest('[data-as]'); if (!b) return;
  $('#chooser').hidden = true; const f = pendingFile; pendingFile = null; if (!f) return;
  if (b.dataset.as === 'garment') importGarment(f); else if (b.dataset.as === 'character') { if (F) cancelFitting(true); importFile(f); }
});

