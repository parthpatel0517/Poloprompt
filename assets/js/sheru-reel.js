/* Homepage Sheru Bhai 3D reel: plays four short scenes in a loop.
   Pauses off screen and on request; shows the final scene, still,
   for people who prefer reduced motion. */
(function () {
  var reel = document.querySelector(".reel");
  if (!reel) return;
  var SCENES = [
    { who: "Auctioneer", line: "Aaj ki badi neelami shuru!", mean: "Today's big auction begins!" },
    { who: "Sheru Bhai", line: "Jitna bhi lagao, main double dunga.", mean: "Whatever you bid, I'll double it." },
    { who: "Sheru Bhai", line: "Ek arab. Baat khatam.", mean: "One arab. End of discussion." },
    { who: "Sheru Bhai", line: "Sheru ka faisla, aakhri faisla.", mean: "Sheru's decision is the final decision." }
  ];
  var LEN = 3500;
  var who = reel.querySelector(".reel-who"), line = reel.querySelector(".reel-line"), mean = reel.querySelector(".reel-mean");
  var btn = reel.querySelector(".reel-toggle");
  var sub = reel.querySelector(".reel-sub");
  var i = 0, timer = 0, playing = false, visible = false, userPaused = false;

  function show(n) {
    i = n;
    var sc = SCENES[n];
    reel.setAttribute("data-scene", String(n + 1));
    sub.classList.remove("swap");
    void sub.offsetWidth; // restart the subtitle animation
    sub.classList.add("swap");
    who.textContent = sc.who;
    line.textContent = sc.line;
    mean.textContent = sc.mean;
  }
  function tick() { show((i + 1) % SCENES.length); }
  function play() {
    if (playing) return;
    playing = true;
    reel.classList.remove("is-paused");
    timer = setInterval(tick, LEN);
  }
  function pause() {
    playing = false;
    clearInterval(timer);
    reel.classList.add("is-paused");
  }
  function sync() {
    if (visible && !userPaused && !document.hidden) play(); else pause();
    btn.textContent = userPaused ? "▶" : "❚❚";
    btn.setAttribute("aria-label", userPaused ? "Play animation" : "Pause animation");
  }

  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    show(3);
    reel.classList.add("is-still");
    btn.hidden = true;
    return;
  }
  show(0);
  btn.addEventListener("click", function () { userPaused = !userPaused; sync(); });
  document.addEventListener("visibilitychange", sync);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; sync(); }, { threshold: 0.25 }).observe(reel);
  } else { visible = true; sync(); }
})();
