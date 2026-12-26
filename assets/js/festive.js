/* Festival layer. The <head> script adds html.uttarayan from 26 Dec to
   16 Jan (?festival=uttarayan previews it any time). In season this adds
   flying kites (with an off switch) and keeps the homepage Uttarayan
   countdown up to date. Out of season it does nothing. */
(function () {
  var root = document.documentElement;
  if (!root.classList.contains("uttarayan")) return;

  /* ---- Countdown to the morning of 14 January ---- */
  var els = document.querySelectorAll("[data-utt-countdown]");
  if (els.length) {
    var now = new Date();
    var year = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
    var target = new Date(year, 0, 14, 6);
    var update = function () {
      var ms = target - new Date(), text;
      if (ms > 0) {
        var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
        var left = d > 0 ? d + (d === 1 ? " day " : " days ") + h + "h" : h + "h " + m + "m";
        text = "Uttarayan in " + left + ": kite wishes & photo prompts";
      } else {
        text = "Happy Uttarayan! Kai po che: wishes & kite photo prompts";
      }
      els.forEach(function (el) { el.textContent = text; });
    };
    update();
    setInterval(update, 30000);
  }

  /* ---- Flying kites, off for reduced motion or once switched off ---- */
  var KEY = "pp-kites", off = false;
  try { off = localStorage.getItem(KEY) === "off"; } catch (e) { /* storage blocked */ }
  if (off || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;

  var layer = document.createElement("div");
  layer.className = "kites";
  layer.setAttribute("aria-hidden", "true");
  var small = window.innerWidth < 700, html = "";
  var colors = ["#e4572e", "#f0b429", "#2b7de9", "#0e9f6e", "#c0367a", "#7b4fd6"];
  var n = small ? 2 : 4;
  for (var i = 0; i < n; i++) {
    html += '<span class="kite" style="--c:' + colors[i % colors.length] +
      ";top:" + (4 + i * (small ? 9 : 6) + Math.random() * 4).toFixed(1) + "%" +
      ";--s:" + (small ? 26 : 28 + Math.random() * 12).toFixed(0) + "px" +
      ";animation-duration:" + (26 + Math.random() * 18).toFixed(1) + "s" +
      ";animation-delay:-" + (Math.random() * 40).toFixed(1) + 's"><i></i></span>';
  }
  layer.innerHTML = html;
  document.body.appendChild(layer);

  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "fx-toggle";
  btn.textContent = "🪁 Stop kites";
  btn.addEventListener("click", function () {
    layer.remove();
    btn.remove();
    try { localStorage.setItem(KEY, "off"); } catch (e) { /* storage blocked */ }
  });
  document.body.appendChild(btn);
})();
