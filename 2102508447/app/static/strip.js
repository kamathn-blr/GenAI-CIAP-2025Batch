(function () {
  // Slide a finger (or press and drag) across the day strip to read each day's amount.
  // Mouse hover and keyboard focus are handled in CSS; this adds touch scrubbing.
  var strip = document.querySelector(".strip");
  if (!strip) return;
  var days = [].slice.call(strip.querySelectorAll(".day"));
  function pick(x) {
    var r = strip.getBoundingClientRect();
    var i = Math.min(days.length - 1, Math.max(0, Math.floor((x - r.left) / r.width * days.length)));
    days.forEach(function (d, k) { d.classList.toggle('active', k === i); });
  }
  strip.addEventListener("pointerdown", function (e) { pick(e.clientX); });
  strip.addEventListener("pointermove", function (e) { if (e.pointerType !== "mouse" || e.buttons) pick(e.clientX); });
  document.addEventListener("pointerdown", function (e) {
    if (!strip.contains(e.target)) days.forEach(function (d) { d.classList.remove("active"); });
  });
})();
