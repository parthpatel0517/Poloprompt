/* Festival layer. The <head> script adds html.festive (1 Dec - 7 Jan) or
   html.uttarayan (8 - 16 Jan); ?festival=christmas|uttarayan previews one.
   In season this adds falling snow or flying kites (with an off switch) and
   keeps the homepage countdown banners up to date. Otherwise it does nothing. */
(function () {
  var root = document.documentElement;
  var xmas = root.classList.contains("festive");
  var utt = root.classList.contains("uttarayan");
  if (!xmas && !utt) return;

  function left(ms) {
    var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
    return d > 0 ? d + (d === 1 ? " day " : " days ") + h + "h" : h + "h " + m + "m";
  }
  function countdown(selector, target, before, after) {
    var els = document.querySelectorAll(selector);
    if (!els.length) return;
    var update = function () {
      var ms = target - new Date();
      var text = ms > 0 ? before(left(ms)) : after;
      els.forEach(function (el) { el.textContent = text; });
    };
    update();
    setInterval(update, 30000);
  }

  var now = new Date();
  if (xmas) {
    var ny = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
    countdown("[data-ny-countdown]", new Date(ny, 0, 1),
      function (l) { return "New Year " + ny + " in " + l + ": wishes & party prompts"; },
      "Happy New Year " + ny + "! Wishes and party prompts");
  }
  if (utt) {
    // Kite flying in Gujarat starts on the morning of 14 January.
    var uy = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
    countdown("[data-utt-countdown]", new Date(uy, 0, 14, 6),
      function (l) { return "Uttarayan in " + l + ": kite wishes & photo prompts"; },
      "Happy Uttarayan! Kai po che: wishes & kite photo prompts");
  }

  /* ---- Snow or kites, off for reduced motion or once switched off ---- */
  var KEY = utt ? "pp-kites" : "pp-snow", off = false;
  try { off = localStorage.getItem(KEY) === "off"; } catch (e) { /* storage blocked */ }
  if (off || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;

  var layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  var small = window.innerWidth < 700, html = "", i;
  if (utt) {
    layer.className = "kites";
    var colors = ["#e4572e", "#f0b429", "#2b7de9", "#0e9f6e", "#c0367a", "#7b4fd6"];
    var n = small ? 2 : 4;
    for (i = 0; i < n; i++) {
      html += '<span class="kite" style="--c:' + colors[i % colors.length] +
        ";top:" + (4 + i * (small ? 9 : 6) + Math.random() * 4).toFixed(1) + "%" +
        ";--s:" + (small ? 26 : 28 + Math.random() * 12).toFixed(0) + "px" +
        ";animation-duration:" + (26 + Math.random() * 18).toFixed(1) + "s," + (3 + Math.random() * 2).toFixed(1) + "s" +
        ";animation-delay:-" + (Math.random() * 40).toFixed(1) + "s,-" + (Math.random() * 3).toFixed(1) + 's"><i></i></span>';
    }
  } else {
    layer.className = "snow";
    var flakes = small ? 18 : 34;
    for (i = 0; i < flakes; i++) {
      var size = (Math.random() * 5 + 3).toFixed(1);
      html += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;width:' + size + 'px;height:' + size + 'px;' +
        'animation-duration:' + (Math.random() * 8 + 9).toFixed(1) + 's,' + (Math.random() * 3 + 3).toFixed(1) + 's;' +
        'animation-delay:-' + (Math.random() * 15).toFixed(1) + 's,-' + (Math.random() * 3).toFixed(1) + 's;' +
        'opacity:' + (Math.random() * 0.5 + 0.4).toFixed(2) + '"></i>';
    }
  }
  layer.innerHTML = html;
  document.body.appendChild(layer);

  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "snow-toggle";
  btn.textContent = utt ? "🪁 Stop kites" : "❄ Stop snow";
  btn.addEventListener("click", function () {
    layer.remove();
    btn.remove();
    try { localStorage.setItem(KEY, "off"); } catch (e) { /* storage blocked */ }
  });
  document.body.appendChild(btn);
})();
