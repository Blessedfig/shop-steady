/* global document, window, IntersectionObserver */
// Plays the customer-order recording when it comes into view, unless the visitor asked for less motion (then it waits
// for Play). Nothing downloads until then, so someone who only reads the top of the page doesn't pay for the video.
(function () {
  var v = document.querySelector('.fast-video video');
  if (!v || !window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  v.muted = true;
  var seen = new IntersectionObserver(
    function (list) {
      if (!list[0].isIntersecting) return;
      seen.disconnect();
      var p = v.play();
      if (p && p.catch) p.catch(function () {});
    },
    { threshold: 0.35 },
  );
  seen.observe(v);
})();
