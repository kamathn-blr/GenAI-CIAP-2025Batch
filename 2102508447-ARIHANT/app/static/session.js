// Signs this page out as soon as the server says the session is gone
// (logged out elsewhere, account deleted, idle expiry), and on back/forward restores.
(function () {
  var busy = false;
  function check() {
    if (busy || document.hidden) return;
    busy = true;
    fetch("/session/ping", {credentials: "same-origin", cache: "no-store"})
      .then(function (r) { if (r.status === 401) location.replace("/login"); })
      .catch(function () {})
      .then(function () { busy = false; });
  }
  window.addEventListener("pageshow", function (e) { if (e.persisted) check(); });
  document.addEventListener("visibilitychange", check);
  setInterval(check, 60000);
})();
