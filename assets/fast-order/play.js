/* global document, window */
// Plays the customer-order recording on its own, unless the visitor asked for less motion (then it waits for Play).
(function () {
  var v = document.querySelector('.fast-video video');
  if (!v || !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  v.muted = true;
  var p = v.play();
  if (p && p.catch) p.catch(function () {});
})();
