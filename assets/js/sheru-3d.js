/* Sheru Bhai page: tilts the layered 3D lion toward the pointer.
   Decoration only; does nothing when the user prefers reduced motion. */
(function () {
  var stage = document.querySelector(".sheru-stage");
  if (!stage || !window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var lion = stage.querySelector(".lion3d");
  var raf = 0, tx = 0, ty = 0;
  function apply() {
    raf = 0;
    lion.style.setProperty("--ry", (tx * 22).toFixed(2) + "deg");
    lion.style.setProperty("--rx", (-ty * 16).toFixed(2) + "deg");
  }
  function queue() { if (!raf) raf = requestAnimationFrame(apply); }
  window.addEventListener("pointermove", function (e) {
    var r = stage.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 1.2)));
    ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 1.2)));
    queue();
  }, { passive: true });
  stage.addEventListener("pointerleave", function () { tx = 0; ty = 0; queue(); });
  // Phones: follow the tilt of the device where the browser allows it without a prompt.
  window.addEventListener("deviceorientation", function (e) {
    if (e.gamma == null) return;
    tx = Math.max(-1, Math.min(1, e.gamma / 30));
    ty = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
    queue();
  }, { passive: true });
})();
