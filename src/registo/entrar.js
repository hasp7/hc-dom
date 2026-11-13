/* Página de entrada: os passos de login (password, código, convite, recuperação) aparecem dentro da caixa
   (#sessao-embutida, desenhados pelo HCSessao). Com a sessão completa, segue para o painel. */
(function () {
  "use strict";
  var estado = document.getElementById("estado-entrar");
  if (REGISTO.ambiente === "testes") document.getElementById("faixa-testes").hidden = false;

  function seguir() { location.replace(REGISTO.painel); }

  if (HCSessao.ativa()) { seguir(); return; }
  HCSessao.aoMudar(function (ativa) { if (ativa) seguir(); });
  // Convite ou recuperação: o HCSessao conduz os passos a partir do link; senão, começa pelo login.
  if (!HCSessao.linkPendente()) {
    HCSessao.garantir().then(seguir, function (e) { if (!e.cancelado) estado.textContent = HCSessao.erro(e); });
  }
})();
