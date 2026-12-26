/* PoloPrompt 3D motion layer: card tilt with glare, scroll reveals and
   hero parallax. Decoration only: content is fully visible without it,
   and nothing runs for people who prefer reduced motion. */
(function () {
  var mm = window.matchMedia;
  if (!mm || mm("(prefers-reduced-motion: reduce)").matches) return;
  var root = document.documentElement;
  root.classList.add("fx");

  var finePointer = mm("(hover: hover) and (pointer: fine)").matches;

  /* ---- Tilt: cards lean toward the pointer, with a moving glare ---- */
  var TILT = "a.card, .steps li, .tilt";
  function bindTilt(el) {
    if (el.__tilt) return;
    el.__tilt = true;
    var raf = 0, px = 0.5, py = 0.5;
    var max = el.classList.contains("tilt-soft") ? 4 : 8;
    function draw() {
      raf = 0;
      el.style.setProperty("--ty", ((px - 0.5) * max * 2).toFixed(2) + "deg");
      el.style.setProperty("--tx", ((0.5 - py) * max * 2).toFixed(2) + "deg");
      el.style.setProperty("--gx", (px * 100).toFixed(1) + "%");
      el.style.setProperty("--gy", (py * 100).toFixed(1) + "%");
    }
    el.addEventListener("pointermove", function (e) {
      var r = el.getBoundingClientRect();
      px = (e.clientX - r.left) / r.width;
      py = (e.clientY - r.top) / r.height;
      if (!raf) raf = requestAnimationFrame(draw);
    });
    el.addEventListener("pointerleave", function () {
      px = 0.5; py = 0.5;
      el.style.removeProperty("--tx");
      el.style.removeProperty("--ty");
    });
  }

  /* ---- Reveal: blocks rise into place the first time they scroll in ---- */
  var REVEAL = [
    ".section-head", ".section-head-row", ".tool-group-title", ".card", ".steps li",
    ".tool-panel", ".hero-copy > *", ".sheru-hero-copy > *", ".prose > h2", ".prose > table",
    ".faq details", ".assistant-chip", ".footer-newsletter", ".demo-card"
  ].join(",");
  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      en.target.classList.add("in");
      io.unobserve(en.target);
    });
  }, { rootMargin: "0px", threshold: 0 }) : null;

  function prepReveal(el) {
    if (!io || el.__rev) return;
    el.__rev = true;
    // Stagger siblings in the same grid so rows cascade in.
    var p = el.parentElement, i = 0;
    if (p) i = Array.prototype.indexOf.call(p.children, el);
    el.style.setProperty("--i", Math.min(i, 8));
    // Anything already on screen at load shows at once, without waiting.
    var r = el.getBoundingClientRect();
    el.classList.add("reveal");
    if (r.top < window.innerHeight * 0.92 && r.bottom > 0) {
      requestAnimationFrame(function () { el.classList.add("in"); });
    } else {
      io.observe(el);
    }
  }

  function scan(scope) {
    (scope || document).querySelectorAll(REVEAL).forEach(prepReveal);
    if (finePointer) (scope || document).querySelectorAll(TILT).forEach(bindTilt);
  }

  /* ---- Hero parallax: layers marked data-depth drift with the pointer ---- */
  function bindParallax() {
    var scene = document.querySelector("[data-scene]");
    if (!scene || !finePointer) return;
    var raf = 0, x = 0, y = 0;
    function draw() {
      raf = 0;
      scene.style.setProperty("--px", x.toFixed(3));
      scene.style.setProperty("--py", y.toFixed(3));
    }
    window.addEventListener("pointermove", function (e) {
      x = e.clientX / window.innerWidth - 0.5;
      y = e.clientY / window.innerHeight - 0.5;
      if (!raf) raf = requestAnimationFrame(draw);
    }, { passive: true });
  }

  function start() {
    scan();
    bindParallax();
    // Library and image grids render cards after load and on every filter.
    if ("MutationObserver" in window) {
      var pending = false;
      new MutationObserver(function () {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () { pending = false; scan(); });
      }).observe(document.querySelector("main") || document.body, { childList: true, subtree: true });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
