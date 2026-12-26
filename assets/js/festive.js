/* Holiday season layer (1 Dec - 7 Jan). The <head> script adds html.festive
   in season; this adds light snowfall (with an off switch) and keeps the
   homepage New Year countdown up to date. Out of season it does nothing. */
(function () {
  var root = document.documentElement;
  if (!root.classList.contains("festive")) return;

  /* ---- New Year countdown in any [data-ny-countdown] ---- */
  var cd = document.querySelectorAll("[data-ny-countdown]");
  if (cd.length) {
    var now = new Date();
    var year = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
    var target = new Date(year, 0, 1, 0, 0, 0);
    var update = function () {
      var ms = target - new Date(), text;
      if (ms <= 0) {
        text = "Happy New Year " + year + "! Wishes and party prompts";
      } else {
        var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
        var left = d > 0 ? d + (d === 1 ? " day " : " days ") + h + "h" : h + "h " + m + "m";
        text = "New Year " + year + " in " + left + ": wishes & party prompts";
      }
      cd.forEach(function (el) { el.textContent = text; });
    };
    update();
    setInterval(update, 30000);
  }

  /* ---- Snowfall, off for reduced motion or once switched off ---- */
  var off = false;
  try { off = localStorage.getItem("pp-snow") === "off"; } catch (e) { /* storage blocked */ }
  if (off || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;

  var layer = document.createElement("div");
  layer.className = "snow";
  layer.setAttribute("aria-hidden", "true");
  var n = window.innerWidth < 700 ? 18 : 34, html = "";
  for (var i = 0; i < n; i++) {
    var size = (Math.random() * 5 + 3).toFixed(1);
    html += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;width:' + size + 'px;height:' + size + 'px;' +
      'animation-duration:' + (Math.random() * 8 + 9).toFixed(1) + 's,' + (Math.random() * 3 + 3).toFixed(1) + 's;' +
      'animation-delay:-' + (Math.random() * 15).toFixed(1) + 's,-' + (Math.random() * 3).toFixed(1) + 's;' +
      'opacity:' + (Math.random() * 0.5 + 0.4).toFixed(2) + '"></i>';
  }
  layer.innerHTML = html;
  document.body.appendChild(layer);

  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "snow-toggle";
  btn.textContent = "❄ Stop snow";
  btn.addEventListener("click", function () {
    layer.remove();
    btn.remove();
    try { localStorage.setItem("pp-snow", "off"); } catch (e) { /* storage blocked */ }
  });
  document.body.appendChild(btn);
})();
