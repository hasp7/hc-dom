/* Formulário UFMLO ligado ao registo da HC. A sessão (login, MFA, convite, recuperação) é do HCSessao
   (src/registo/sessao.js); aqui só se grava a avaliação inicial, se corrige e se reabre.
   · Gravar: registar_avaliacao. Se a base de dados encontrar utentes parecidos sem identificador comum,
     nada é gravado e pergunta-se "é este utente?" ou "é outro?" (regras da migração 006).
   · Reenvios seguintes do mesmo rascunho são correções com motivo, sobre a versão que se tem (p_versao_base).
   · ?avaliacao=<id> abre uma avaliação já registada, para consultar ou corrigir.
   O estado do registo fica em sessionStorage, como o rascunho: morre com o separador. */
(function () {
  "use strict";
  if (typeof REGISTO === "undefined" || !REGISTO.url || !window.HCForm || !window.HCSessao || !window.HCUI) return;

  var K_REGISTOS = "hc-ufmlo-registos-v2";
  var TESTES = REGISTO.ambiente === "testes";
  var el = HCUI.el;

  var btnRegisto = document.getElementById("btn-registo");
  var btnSessao = document.getElementById("btn-sessao");
  var estadoReg = document.getElementById("estado-registo");
  var ligacoes = document.getElementById("registo-ligacoes");
  var registos = ler() || {};
  var aCorrer = false;

  function ler() { try { return JSON.parse(sessionStorage.getItem(K_REGISTOS) || "null"); } catch (e) { return null; } }
  function gravar() { try { sessionStorage.setItem(K_REGISTOS, JSON.stringify(registos)); } catch (e) {} }

  function mostrarEstado(texto) {
    var reg = registos[HCForm.id()];
    btnRegisto.textContent = reg ? "Guardar correção" : "Guardar no registo";
    btnSessao.textContent = HCSessao.ativa() ? "Terminar sessão" : "Entrar";
    if (texto) estadoReg.textContent = texto;
    else if (!HCSessao.ativa()) estadoReg.textContent = "Registo: sem sessão";
    else estadoReg.textContent = reg ? "Registado · versão " + reg.versao : "Sessão iniciada · ainda não registado";
    ligacoes.textContent = "";
    if (HCSessao.ativa() && REGISTO.painel) ligacoes.appendChild(el("a", { "class": "botao sec peq", href: REGISTO.painel, texto: "← Painel" }));
    if (reg && reg.ehr && REGISTO.utente) ligacoes.appendChild(el("a", { "class": "botao sec peq", href: REGISTO.utente + "?p=" + reg.ehr, texto: "Abrir processo" }));
  }

  /* ---------- depois de gravar: voltar ao painel, abrir o processo ou começar outro utente ---------- */
  var feito = document.getElementById("registo-feito");
  function mostrarFeito(texto, ehr) {
    document.getElementById("feito-texto").textContent = texto;
    document.getElementById("feito-painel").href = REGISTO.painel;
    var proc = document.getElementById("feito-processo");
    proc.hidden = !ehr;
    if (ehr) proc.href = REGISTO.utente + "?p=" + ehr;
    feito.hidden = false;
    feito.scrollIntoView({ block: "center", behavior: "smooth" });
    document.getElementById("feito-painel").focus({ preventScroll: true });
  }
  document.getElementById("feito-nova").addEventListener("click", function () {
    HCForm.limpar();   // a avaliação já está gravada: não há nada a perder
    document.querySelector("#f input, #f select").focus();
  });

  function resumo(r, verbo) {
    var totais = [r.morse_total != null ? "Morse " + r.morse_total : "", r.braden_total != null ? "Braden " + r.braden_total : ""].filter(Boolean).join(" · ");
    var avisos = (r.avisos || []).length ? " · Atenção: " + r.avisos.join("; ") : "";
    return verbo + " · versão " + r.versao + (totais ? " · " + totais : "") + avisos;
  }

  function guardou(id, r, verbo) {
    registos[id] = { versao: r.versao, ehr: r.ehr_id || (registos[id] && registos[id].ehr) };
    gravar();
    var texto = resumo(r, r.repetido ? "Já estava registado" : verbo);
    mostrarEstado(texto);
    mostrarFeito(texto, registos[id].ehr);
  }

  /* ---------- avaliação nova ---------- */
  function registar(dados, opcoes) {
    var args = { p_dados: dados, p_sintetico: TESTES };
    if (opcoes && opcoes.ehr) args.p_ehr_existente = opcoes.ehr;
    if (opcoes && opcoes.novo) args.p_utente_novo = true;
    return HCSessao.rpc("registar_avaliacao", args).then(function (r) {
      if (r.possivel_duplicado) { escolherUtente(dados, r.candidatos); return; }
      guardou(dados.__id, r, "Registado");
    });
  }

  // Utentes parecidos sem identificador comum: a enfermeira decide; até lá nada fica gravado.
  function escolherUtente(dados, candidatos) {
    var visiveis = candidatos.filter(function (c) { return !c.outro_centro; });
    var ocultos = candidatos.filter(function (c) { return c.outro_centro; });
    var opcoes = visiveis.map(function (c, i) {
      return el("label", { "class": "opcao" },
        el("input", { type: "radio", name: "utente", value: c.ehr_id, checked: i === 0 }),
        el("span", null, el("strong", { texto: c.nome }), " · nasc. " + HCUI.data(c.data_nasc),
           c.centro_id ? " · " + (HCUI.CENTROS[c.centro_id] || c.centro_id) : ""));
    });
    opcoes.push(el("label", { "class": "opcao" },
      el("input", { type: "radio", name: "utente", value: "novo", checked: !visiveis.length }),
      el("span", null, el("strong", { texto: "É outra pessoa" }), " — criar um processo novo para " + dados.u_nome)));
    var corpo = el("div", null,
      el("p", null, "Já existe no registo um utente com dados parecidos (data de nascimento e nome), mas sem o mesmo NIF ou n.º SNS. ",
         "Nada foi gravado. Confirme com o utente antes de escolher."),
      ocultos.length ? el("p", { "class": "aviso-dup" }, "Há também um possível utente igual noutro centro (" +
        ocultos.map(function (c) { return HCUI.CENTROS[c.centro_id] || "outro centro"; }).join(", ") +
        "). Se for a mesma pessoa, fale com a coordenação antes de criar um processo novo.") : null,
      el("fieldset", { "class": "opcoes" }, el("legend", { texto: "Esta pessoa é…" }), opcoes));
    HCUI.modal({
      titulo: "Possível utente repetido",
      corpo: corpo,
      confirmar: "Continuar",
      aoConfirmar: function (f) {
        var v = (f.querySelector("input[name=utente]:checked") || {}).value;
        if (!v) throw new Error("Escolha uma opção.");
        return HCSessao.rpc("registar_avaliacao", v === "novo"
          ? { p_dados: dados, p_sintetico: TESTES, p_utente_novo: true }
          : { p_dados: dados, p_sintetico: TESTES, p_ehr_existente: v })
          .then(function (r) {
            if (r.possivel_duplicado) throw new Error("A base de dados voltou a encontrar candidatos. Recarregue a página.");
            guardou(dados.__id, r, "Registado");
          });
      }
    });
  }

  /* ---------- correção ---------- */
  function corrigir(dados) {
    var reg = registos[dados.__id];
    var motivo = el("textarea", { id: "reg-motivo", rows: "2", required: true });
    HCUI.modal({
      titulo: "Guardar correção",
      corpo: el("div", null,
        el("p", null, "Esta avaliação já está registada (versão " + reg.versao + "). A alteração fica como versão nova e a anterior mantém-se."),
        HCUI.campo("Motivo da correção", motivo)),
      confirmar: "Guardar correção",
      aoConfirmar: function () {
        var m = motivo.value.trim();
        if (m.length < 5) throw new Error("Indique o motivo da correção (mín. 5 caracteres).");
        return HCSessao.rpc("corrigir_avaliacao", { p_id: dados.__id, p_dados: dados, p_motivo: m, p_versao_base: reg.versao })
          .then(function (r) { guardou(dados.__id, r, "Correção guardada"); });
      }
    });
  }

  function enviar() {
    if (aCorrer) return;
    var dados = HCForm.recolher();
    if (registos[dados.__id]) return corrigir(dados);
    aCorrer = true;
    btnRegisto.disabled = true;
    estadoReg.textContent = "A guardar no registo…";
    registar(dados).catch(function (e) {
      mostrarEstado();
      HCUI.modal({ titulo: "Não foi possível registar", confirmar: "Voltar ao formulário",
        corpo: el("div", null, el("p", { "class": "dlg-msg erro", texto: HCSessao.erro(e) }),
          el("p", null, "O rascunho continua guardado neste separador: corrija o que for indicado e volte a carregar em «Guardar no registo».")),
        aoConfirmar: function () {} });
    }).then(function () { aCorrer = false; btnRegisto.disabled = false; });
  }

  /* ---------- reabrir uma avaliação registada ---------- */
  function abrir(id) {
    history.replaceState(null, "", location.pathname);
    HCSessao.garantir()
      .then(function () { return HCSessao.rpc("obter_avaliacao", { p_id: id }); })
      .then(function (r) {
        if (r.tipo !== "avaliacao_inicial") throw new Error("Este registo não é uma avaliação inicial.");
        HCForm.carregar(r.dados);
        registos[id] = { versao: r.versao, ehr: r.ehr_id };
        gravar();
        mostrarEstado("Avaliação de " + HCUI.data(r.dados.v_data) + " aberta · versão " + r.versao +
                      (r.editavel ? " · alterações guardam-se como correção" : " · só consulta"));
        if (!r.editavel) btnRegisto.disabled = true;
      })
      .catch(function (e) { if (!e.cancelado) mostrarEstado("Não foi possível abrir: " + HCSessao.erro(e)); });
  }

  btnRegisto.addEventListener("click", function () {
    HCSessao.garantir().then(function () { mostrarEstado(); enviar(); }, function () { mostrarEstado(); });
  });
  btnSessao.addEventListener("click", function () {
    if (HCSessao.ativa()) { HCSessao.terminar(); return; }
    HCSessao.garantir().then(function () { mostrarEstado(); }, function () {});
  });
  HCSessao.aoMudar(function () { mostrarEstado(); });
  document.addEventListener("hc:limpo", function () {
    btnRegisto.disabled = false;
    feito.hidden = true;
    var a = document.getElementById("aviso-rascunho"); if (a) a.remove();
    mostrarEstado();
  });

  // Vindo do painel ("Nova avaliação inicial"): começa em branco se o rascunho anterior já foi gravado;
  // se houver um rascunho por gravar, mantém-no e pergunta.
  function novaAvaliacao() {
    history.replaceState(null, "", location.pathname);
    if (registos[HCForm.id()] || !HCForm.temConteudo()) { if (registos[HCForm.id()]) HCForm.limpar(); return; }
    var aviso = el("div", { "class": "aviso-rascunho nao-imprimir", id: "aviso-rascunho", role: "alert" },
      el("p", { style: "margin:0 0 8px", texto: "Há um rascunho por gravar neste separador. Quer continuá-lo ou começar uma avaliação nova?" }),
      el("div", { "class": "feito-acoes" },
        el("button", { type: "button", "class": "prim", texto: "Continuar o rascunho", onclick: function () { aviso.remove(); } }),
        el("button", { type: "button", "class": "sec", texto: "Começar em branco (apaga o rascunho)", onclick: function () {
          if (confirm("Apagar o rascunho que não foi gravado?")) HCForm.limpar();
        } })));
    feito.parentNode.insertBefore(aviso, feito);
  }

  if (TESTES) document.getElementById("faixa-testes").hidden = false;
  mostrarEstado();
  var q = new URLSearchParams(location.search);
  if (q.get("avaliacao") && /^[0-9a-f-]{36}$/.test(q.get("avaliacao"))) abrir(q.get("avaliacao"));
  else if (q.get("nova") === "1") novaAvaliacao();
})();
