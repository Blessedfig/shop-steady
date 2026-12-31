/* global document, window */
// A link to a folded part ("How it was built", "For tech people") opens it, so nobody lands on a closed box.
(function () {
  function open() {
    var el = window.location.hash.length > 1 && document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
    var box = el && el.closest('details');
    if (!box) return;
    box.open = true;
    el.scrollIntoView({ behavior: 'instant' });
  }
  window.addEventListener('hashchange', open);
  open();
  window.addEventListener('load', open); // again once the pictures above have their place
})();
