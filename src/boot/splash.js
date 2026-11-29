(function () {
  var p = 0, t = 12, fin = false, f = document.getElementById('spFill'), el = document.getElementById('splash');
  function tick() {
    if (fin) p += Math.max(2.5, (100 - p) * 0.22); else if (p < t) p += Math.max(0.35, (t - p) * 0.14); else if (p < 94) p += 0.04;
    f.style.width = Math.min(p, 100) + '%';
    if (fin && p >= 99.5) { el.classList.add('out'); setTimeout(function () { el.remove(); }, 650); return; }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  window.fittSplash = {
    set: function (v) { t = Math.max(t, v); },
    done: function () { if (fin) return; fin = true; t = 100; }
  };
  setTimeout(function () { window.fittSplash.done(); }, 30000);
})();
