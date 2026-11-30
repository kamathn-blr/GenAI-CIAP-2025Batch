(function () {
  var box = document.getElementById("suggest");
  if (!box) return;
  var q = function (k) { return document.querySelector('[data-money="' + k + '"]'); };
  var num = function (el) { var v = parseFloat((el.value || "").replace(/,/g, "")); return isNaN(v) ? 0 : v; };
  var fmt = function (n) { return "\u20b9" + Math.round(n).toLocaleString("en-IN"); };
  function update() {
    var left = num(q("income")) - num(q("fixed")) - num(q("savings"));
    if (num(q("income")) > 0 && left > 0) {
      document.getElementById("suggest-amount").textContent = fmt(left);
      box.hidden = false; box.dataset.value = String(Math.round(left));
    } else { box.hidden = true; }
  }
  ["income", "fixed", "savings"].forEach(function (k) { q(k).addEventListener("input", update); });
  document.getElementById("suggest-use").addEventListener("click", function () {
    q("limit").value = box.dataset.value; q("limit").focus();
  });
  update();
})();
