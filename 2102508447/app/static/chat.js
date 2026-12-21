(function () {
  var log = document.getElementById("log");
  var form = document.getElementById("chat-form");
  var input = document.getElementById("chat-input");
  var button = document.getElementById("chat-send");
  function scroll() { log.scrollTop = log.scrollHeight; }
  function add(role, text, html) {
    var empty = document.getElementById("empty-chat");
    if (empty) empty.remove();
    var d = document.createElement("div");
    d.className = "bubble " + role;
    if (html) { d.innerHTML = html; } else { d.textContent = text; }   // html comes from the server's escaping renderer
    log.appendChild(d);
    scroll();
    return d;
  }
  scroll();
  function send(text) {
    text = (text || "").trim();
    if (!text) return;
    add("user", text);
    input.value = "";
    button.disabled = true;
    var pending = add("assistant", "");
    pending.innerHTML = '<span class="typing" aria-label="The coach is typing"><i></i><i></i><i></i></span>';
    fetch("/chat/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ text: text })
    }).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, j: j }; }, function () { return { ok: false, j: {} }; });
    }).then(function (res) {
      if (res.ok && res.j.html) { pending.innerHTML = res.j.html; }
      else if (res.ok) { pending.textContent = res.j.reply; }
      else { pending.className = "bubble assistant error"; pending.textContent = res.j.detail || "Something went wrong. Please try again."; }
      if (res.ok && res.j.model) {
        var via = document.createElement("div");
        via.className = "via";
        via.textContent = "Answered by " + res.j.model;       // textContent: never markup
        pending.appendChild(via);
      }
      scroll();
    }).catch(function () {
      pending.className = "bubble assistant error";
      pending.textContent = "Couldn't reach the server. Check your connection and try again.";
    }).finally(function () { button.disabled = false; input.focus(); });
  }
  form.addEventListener("submit", function (e) { e.preventDefault(); send(input.value); });
  document.addEventListener("click", function (e) {
    var chip = e.target.closest && e.target.closest("[data-say]");
    if (chip) { send(chip.getAttribute("data-say")); }
  });
})();
