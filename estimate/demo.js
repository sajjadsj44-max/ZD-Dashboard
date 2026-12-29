/* ZD Estimate & Control: the demo. A window with the video of the whole program: it opens at the start (until its box is
   unticked), closes, opens again from Demo at the top, and goes to any chapter. The video (demo.mp4), its first picture
   (demo.jpg) and its chapters and captions (demo-data.js: ZDEMO) are made together, so replace them together. */
(function () {
'use strict';
var U = window.ZU, A = window.ZA, D = window.ZDEMO, esc = U.esc, open = null; if (!D) return;
var clock = function (s) { s = Math.floor(s); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); };
/* first: opened by itself at the start */
A.demo = function (first) {
  if (open) return; var v, tr, at = U.get('demo-at', 0), want = null, blob = ''; if (!(at > 5 && at < D.len - 10)) at = 0;
  open = U.dialog({title: first ? 'Welcome to Estimate & Control' : 'How to use Estimate & Control', wide: true, no: 'Close', ok: 'Open the sample job', onOk: function () { A.sample(); }, onClose: function () { try { sessionStorage.setItem('zd-est-demo', '1'); } catch (e) {} if (v.currentTime > 5 && !v.ended) U.set('demo-at', Math.floor(v.currentTime)); else if (v.ended) U.set('demo-at', 0); open = null; v.pause(); v.removeAttribute('src'); v.load(); if (blob) URL.revokeObjectURL(blob); },
    html: '<p class="mut demo-i">The whole program in ' + Math.round(D.len / 60) + ' minutes, from an empty job to the reports. Pick a chapter to go straight to it.</p><div class="demo"><div class="demo-v"><div class="demo-s"><video playsinline preload="none" poster="demo.jpg?v=' + D.v + '"></video><button type="button" class="demo-p"><i></i><span></span></button></div><p class="demo-c"></p></div><div class="demo-l"><ol>' +
      D.ch.map(function (c, i) { return '<li><button type="button" data-c="' + i + '"><b>' + esc(c[1]) + '</b><span>' + clock(c[0]) + '</span></button></li>'; }).join('') + '</ol></div></div>',
    init: function (d) {
      d.classList.add('demo-w'); v = d.querySelector('video'); var play = d.querySelector('.demo-p'), cap = d.querySelector('.demo-c'), L = [].slice.call(d.querySelectorAll('[data-c]')), now = -1;
      d.querySelector('.err').insertAdjacentHTML('beforebegin', '<label class="ck"><input type="checkbox" data-start' + (U.get('demo', 1) ? ' checked' : '') + '> Show this at the start</label>'); d.querySelector('[data-start]').onchange = function () { U.set('demo', this.checked ? 1 : 0); };
      play.querySelector('span').textContent = at ? 'Carry on from ' + clock(at) : 'Play the demo'; v.src = 'demo.mp4?v=' + D.v;
      tr = v.addTextTrack('captions', 'Captions', 'en'); D.cap.forEach(function (c) { tr.addCue(new VTTCue(c[0], c[1], c[2])); }); tr.mode = 'hidden';
      /* the words are under the picture; on the picture only when it fills the screen */
      tr.oncuechange = function () { var c = tr.activeCues && tr.activeCues[0]; cap.textContent = c ? c.text : ''; }; v.addEventListener('fullscreenchange', function () { tr.mode = document.fullscreenElement === v ? 'showing' : 'hidden'; });
      function mark() { var t = v.currentTime + 0.05, n = -1; D.ch.forEach(function (c, i) { if (c[0] <= t) n = i; }); if (n === now) return; now = n; L.forEach(function (b, i) { if (i === n) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); if (L[n]) L[n].scrollIntoView({block: 'nearest'}); }
      function from(t) { play.hidden = v.controls = true; want = t; if (v.readyState) seek(); var p = v.play(); if (p) p.catch(function () {}); }
      function seek() { if (want != null) { v.currentTime = want; want = null; } }
      /* where the file only comes from its start (no byte ranges: the Windows app, a simple server) it is read whole, so that every chapter can be reached */
      v.onloadedmetadata = function () { var s = v.seekable; if (blob || s.length && s.end(s.length - 1) > v.duration - 2) return seek(); if (want == null) want = v.currentTime; blob = '-'; fetch(v.src).then(function (r) { return r.blob(); }).then(function (b) { if (!open) return; blob = URL.createObjectURL(b); v.src = blob; v.play().catch(function () {}); }); }; v.ontimeupdate = v.onseeked = mark; v.onplay = function () { play.hidden = true; };
      v.onerror = function () { if (!open) return; play.hidden = true; cap.textContent = 'The video could not be played here. It needs a connection the first time, and a browser such as Edge or Chrome.'; };
      play.onclick = function () { from(at); }; d.querySelector('.demo-l').onclick = function (e) { var b = e.target.closest('[data-c]'); if (b) from(D.ch[+b.dataset.c][0]); }; play.focus();
    }});
};
/* once in each tab or start of the Windows app: when it has been closed, a reload does not bring it back (a reload while it is open does: a new version loading itself) */
A.demoStart = function () { if (!U.get('demo', 1)) return; try { if (sessionStorage.getItem('zd-est-demo')) return; } catch (e) {} A.demo(true); };
document.getElementById('demo').onclick = function () { A.demo(); };
})();
