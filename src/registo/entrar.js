/* Página de entrada do registo: abre a sessão (ou trata o link de convite / recuperação) e segue para o painel. */
(function () {
  "use strict";
  var btn = document.getElementById("btn-entrar");
  var estado = document.getElementById("estado-entrar");
  if (REGISTO.ambiente === "testes") document.getElementById("faixa-testes").hidden = false;

  function seguir() { location.replace(REGISTO.painel); }
  function entrar() {
    estado.textContent = "";
    HCSessao.garantir().then(seguir, function (e) { if (!e.cancelado) estado.textContent = HCSessao.erro(e); });
  }

  btn.addEventListener("click", entrar);
  if (HCSessao.ativa()) { seguir(); return; }
  if (HCSessao.linkPendente()) {
    // Convite ou recuperação: o HCSessao conduz os passos; quando a sessão fica completa, segue.
    HCSessao.aoMudar(function (ativa) { if (ativa) seguir(); });
    return;
  }
  entrar();
})();
