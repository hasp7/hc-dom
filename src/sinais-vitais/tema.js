/* Claro/escuro. Corre no <head>, antes de pintar. Usa a mesma chave das outras páginas do hc-dom;
   sem escolha guardada, segue o telemóvel. */
(function () {
  "use strict";
  var K = "hc-tema", r = document.documentElement, mq = window.matchMedia("(prefers-color-scheme: dark)"), b = null;
  try { var t = localStorage.getItem(K); if (t === "dark" || t === "light") r.setAttribute("data-theme", t); } catch (e) {}
  function escuro() { var t = r.getAttribute("data-theme"); return t ? t === "dark" : mq.matches; }
  function mostrar() {
    /* a barra do telemóvel acompanha a escolha */
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) { m.content = escuro() ? "#0b1517" : "#f2f5f5"; });
    if (b) b.setAttribute("aria-checked", String(escuro()));
  }
  mostrar();
  if (mq.addEventListener) mq.addEventListener("change", mostrar);
  document.addEventListener("DOMContentLoaded", function () {
    b = document.getElementById("btnTema"); mostrar();
    b.addEventListener("click", function () {
      var novo = escuro() ? "light" : "dark";
      r.setAttribute("data-theme", novo);
      try { localStorage.setItem(K, novo); } catch (e) {}
      mostrar();
    });
  });
})();
