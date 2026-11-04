/* Processo do utente: identificação (dois identificadores), estado atual, tendências, histórico e escrita
   (reavaliação rápida, nota de evolução, correções, saída do programa).
   Cada escrita mostra quem é o utente e envia a data de nascimento que está no ecrã (p_data_nasc): se não
   corresponder ao processo, a base de dados recusa — salvaguarda contra escrever no processo errado.
   Escalas de Morse e Braden: definições partilhadas (src/shared/escalas.js). Dados entram como texto. */
(function () {
  "use strict";
  var el = HCUI.el;
  var raiz = document.getElementById("conteudo");
  var ehr = new URLSearchParams(location.search).get("p");
  var proc = null;

  if (REGISTO.ambiente === "testes") document.getElementById("faixa-testes").hidden = false;
  document.getElementById("lnk-painel").href = REGISTO.painel;
  document.getElementById("btn-sair").addEventListener("click", function () { HCSessao.terminar(); });

  var CAMPOS_REAV = ["__id", "v_data", "v_hora", "sv_tas_vis", "sv_tad_vis", "sv_fc_vis", "sv_fr_vis", "sv_spo2_vis", "sv_temp_vis", "sv_dor_vis", "obs", "__focos"]
    .concat(MORSE_ITENS.map(function (i) { return i[0]; }), BRADEN_ITENS.map(function (i) { return i[0]; }));
  var CAMPOS_NOTA = ["__id", "v_data", "v_hora", "texto", "__focos"];
  var SINAIS = [["tas", "TAS (mmHg)"], ["tad", "TAD (mmHg)"], ["fc", "FC (bpm)"], ["fr", "FR (cpm)"], ["spo2", "SpO₂ (%)"], ["temp", "Temp. (°C)"], ["dor", "Dor (0–10)"]];

  function nomeCentro(id) { return HCUI.CENTROS[id] || id; }
  function filtrar(d, chaves) { var o = {}; chaves.forEach(function (k) { if (d[k] != null) o[k] = d[k]; }); return o; }
  function chips(lista, neutro) { return el("span", { "class": "chips" }, (lista || []).map(function (a) { return el("span", { "class": "chip" + (neutro ? " neutro" : ""), texto: a }); })); }
  function classeMorse(v) { return v == null ? "" : v >= 51 ? "alto risco de queda" : v >= 25 ? "baixo risco de queda" : "sem risco de queda"; }
  function classeBraden(v) { return v == null ? "" : v <= 16 ? "alto risco de úlcera" : "baixo risco de úlcera"; }
  function textoSinais(s) {
    if (!s) return "";
    var p = [];
    if (s.tas != null || s.tad != null) p.push("TA " + HCUI.num(s.tas) + "/" + HCUI.num(s.tad));
    if (s.fc != null) p.push("FC " + HCUI.num(s.fc));
    if (s.fr != null) p.push("FR " + HCUI.num(s.fr));
    if (s.spo2 != null) p.push("SpO₂ " + HCUI.num(s.spo2) + " %");
    if (s.temp != null) p.push("Temp. " + HCUI.num(s.temp) + " °C");
    if (s.dor != null) p.push("Dor " + HCUI.num(s.dor) + "/10");
    return p.join(" · ");
  }

  // Quem é o utente, antes de gravar (OMS: pelo menos dois identificadores — nome e data de nascimento).
  function confirmaUtente() {
    var u = proc.utente;
    return el("p", { "class": "confirma-utente" }, "Utente: ", el("strong", { texto: u.nome }),
      " · nasc. " + HCUI.data(u.data_nasc) + (u.identificadores.length ? " · " + HCUI.identificadores(u.identificadores) : ""));
  }

  /* ---------- reavaliação ---------- */
  function escala(titulo, itens, valores, aoMudar) {
    var fs = el("fieldset", { "class": "escala" }, el("legend", { texto: titulo }));
    itens.forEach(function (it) {
      var s = el("select", { name: it[0] }, el("option", { value: "", texto: "—" }),
        it[2].map(function (o) { return el("option", { value: o[0], title: o[2] || null, texto: o[0] + " · " + o[1], selected: valores[it[0]] === o[0] }); }));
      s.addEventListener("change", aoMudar);
      fs.appendChild(HCUI.campo(it[1], s));
    });
    return fs;
  }

  function janelaReavaliacao(existente) {
    var d = existente ? existente.dados : { __id: HCUI.uuid(), v_data: HCUI.hojeISO(), v_hora: HCUI.horaAgora() };
    var data = el("input", { type: "date", name: "v_data", value: d.v_data, max: HCUI.hojeISO(), required: true, disabled: !!existente });
    var hora = el("input", { type: "time", name: "v_hora", value: d.v_hora || "", disabled: !!existente });
    var sinais = el("div", { "class": "grelha" }, SINAIS.map(function (s) {
      return HCUI.campo(s[1], el("input", { type: "text", inputmode: "decimal", name: "sv_" + s[0] + "_vis", value: d["sv_" + s[0] + "_vis"] || "" }));
    }));
    var totM = el("p", { "class": "total-escala" }), totB = el("p", { "class": "total-escala" });
    var obs = el("textarea", { name: "obs", rows: "2" }); obs.value = d.obs || "";
    var motivo = existente ? el("textarea", { rows: "2", required: true }) : null;
    var corpo = el("div", { "class": "modal-form" }, confirmaUtente(),
      el("div", { "class": "grelha" }, HCUI.campo("Data", data), HCUI.campo("Hora", hora)),
      el("h3", { texto: "Sinais vitais" }), sinais,
      escala("Escala de Morse", MORSE_ITENS, d, totais), totM,
      escala("Escala de Braden", BRADEN_ITENS, d, totais), totB,
      HCUI.campo("Observações", obs),
      motivo ? HCUI.campo("Motivo da correção", motivo) : null);
    function soma(form, itens) {
      var t = 0, n = 0;
      itens.forEach(function (it) { var v = form.querySelector("[name=" + it[0] + "]").value; if (v !== "") { t += +v; n++; } });
      return n === itens.length ? t : null;
    }
    function totais() {
      var m = soma(corpo, MORSE_ITENS), b = soma(corpo, BRADEN_ITENS);
      totM.textContent = ""; totB.textContent = "";
      totM.appendChild(document.createTextNode("Morse: ")); totM.appendChild(el("strong", { texto: m == null ? "incompleta" : m + " (" + classeMorse(m) + ")" }));
      totB.appendChild(document.createTextNode("Braden: ")); totB.appendChild(el("strong", { texto: b == null ? "incompleta" : b + " (" + classeBraden(b) + ")" }));
    }
    totais();
    HCUI.modal({
      titulo: existente ? "Corrigir reavaliação" : "Reavaliação",
      corpo: corpo,
      confirmar: existente ? "Guardar correção" : "Guardar reavaliação",
      aoConfirmar: function (form) {
        var o = { __id: d.__id, v_data: data.value, v_hora: hora.value };
        if (!o.v_data) throw new Error("Indique a data.");
        Array.prototype.forEach.call(form.querySelectorAll("[name^=sv_], select[name]"), function (c) { o[c.name] = c.value.trim(); });
        o.obs = obs.value.trim();
        if (d.__focos) o.__focos = d.__focos;
        if (existente) {
          if (motivo.value.trim().length < 5) throw new Error("Indique o motivo da correção (mín. 5 caracteres).");
          return HCSessao.rpc("corrigir_avaliacao", { p_id: d.__id, p_dados: o, p_motivo: motivo.value.trim(), p_versao_base: existente.versao })
            .then(function (r) { depois("Correção guardada (versão " + r.versao + ")", r); });
        }
        return HCSessao.rpc("registar_registo", { p_ehr: ehr, p_tipo: "reavaliacao", p_dados: o, p_data_nasc: proc.utente.data_nasc })
          .then(function (r) { depois("Reavaliação registada", r); });
      }
    });
  }

  /* ---------- nota ---------- */
  function janelaNota(existente) {
    var d = existente ? existente.dados : { __id: HCUI.uuid(), v_data: HCUI.hojeISO(), v_hora: HCUI.horaAgora() };
    var data = el("input", { type: "date", value: d.v_data, max: HCUI.hojeISO(), required: true, disabled: !!existente });
    var hora = el("input", { type: "time", value: d.v_hora || "", disabled: !!existente });
    var texto = el("textarea", { rows: "6", required: true, maxlength: "4000" }); texto.value = d.texto || "";
    var motivo = existente ? el("textarea", { rows: "2", required: true }) : null;
    HCUI.modal({
      titulo: existente ? "Corrigir nota de evolução" : "Nota de evolução",
      corpo: el("div", { "class": "modal-form" }, confirmaUtente(),
        el("div", { "class": "grelha" }, HCUI.campo("Data", data), HCUI.campo("Hora", hora)),
        HCUI.campo("O que se observou ou fez", texto),
        motivo ? HCUI.campo("Motivo da correção", motivo) : null),
      confirmar: existente ? "Guardar correção" : "Guardar nota",
      aoConfirmar: function () {
        var o = filtrar({ __id: d.__id, v_data: data.value, v_hora: hora.value, texto: texto.value.trim(), __focos: d.__focos }, CAMPOS_NOTA);
        if (!o.v_data) throw new Error("Indique a data.");
        if ((o.texto || "").length < 3) throw new Error("Escreva a nota.");
        if (existente) {
          if (motivo.value.trim().length < 5) throw new Error("Indique o motivo da correção (mín. 5 caracteres).");
          return HCSessao.rpc("corrigir_avaliacao", { p_id: d.__id, p_dados: o, p_motivo: motivo.value.trim(), p_versao_base: existente.versao })
            .then(function (r) { depois("Correção guardada (versão " + r.versao + ")", r); });
        }
        return HCSessao.rpc("registar_registo", { p_ehr: ehr, p_tipo: "nota", p_dados: o, p_data_nasc: proc.utente.data_nasc })
          .then(function (r) { depois("Nota registada", r); });
      }
    });
  }

  /* ---------- saída do programa ---------- */
  function janelaSaida() {
    var data = el("input", { type: "date", value: HCUI.hojeISO(), max: HCUI.hojeISO(), required: true });
    var motivo = el("select", { required: true }, el("option", { value: "", texto: "—" }),
      Object.keys(HCUI.MOTIVOS).map(function (k) { return el("option", { value: k, texto: HCUI.MOTIVOS[k] }); }));
    var nota = el("textarea", { rows: "2" });
    HCUI.modal({
      titulo: "Registar saída do programa",
      corpo: el("div", { "class": "modal-form" }, confirmaUtente(),
        el("p", { texto: "O processo fica consultável. Para voltar ao programa faz-se uma nova avaliação inicial." }),
        el("div", { "class": "grelha" }, HCUI.campo("Data de saída", data), HCUI.campo("Motivo", motivo)),
        HCUI.campo("Nota (obrigatória se o motivo for «Outro»)", nota)),
      confirmar: "Registar saída",
      perigo: true,
      aoConfirmar: function () {
        if (!motivo.value) throw new Error("Escolha o motivo.");
        return HCSessao.rpc("registar_alta", { p_ehr: ehr, p_data: data.value, p_motivo: motivo.value, p_nota: nota.value.trim() || null, p_data_nasc: proc.utente.data_nasc })
          .then(function () { depois("Saída registada", {}); });
      }
    });
  }

  function corrigir(reg) {
    HCSessao.rpc("obter_avaliacao", { p_id: reg.id }).then(function (r) {
      if (r.tipo === "reavaliacao") janelaReavaliacao({ dados: filtrar(r.dados, CAMPOS_REAV), versao: r.versao });
      else if (r.tipo === "nota") janelaNota({ dados: filtrar(r.dados, CAMPOS_NOTA), versao: r.versao });
    }, function (e) { aviso(HCSessao.erro(e), true); });
  }

  var avisoEl = el("p", { "class": "dlg-msg", "aria-live": "polite" });
  function aviso(t, erro) { avisoEl.textContent = t; avisoEl.className = "dlg-msg" + (erro ? " erro" : ""); }
  function depois(texto, r) {
    var extra = [];
    if (r && r.alertas && r.alertas.length) extra.push("Alertas: " + r.alertas.join("; "));
    if (r && r.avisos && r.avisos.length) extra.push("Atenção: " + r.avisos.join("; "));
    carregar().then(function () { aviso(texto + (extra.length ? " · " + extra.join(" · ") : "")); });
  }

  /* ---------- tendências (um pequeno gráfico por medida; nunca dois eixos) ---------- */
  function tendencia(titulo, pontos, sufixo) {
    if (pontos.length < 2) return null;
    var ns = "http://www.w3.org/2000/svg", W = 200, H = 56, m = 6;
    var vs = pontos.map(function (p) { return p.v; }), min = Math.min.apply(null, vs), max = Math.max.apply(null, vs);
    if (min === max) { min -= 1; max += 1; }
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", titulo + ": " + pontos.map(function (p) { return HCUI.data(p.d) + " " + p.v; }).join(", "));
    var xy = pontos.map(function (p, i) { return [m + i * (W - 2 * m) / (pontos.length - 1), H - m - (p.v - min) * (H - 2 * m) / (max - min)]; });
    var pl = document.createElementNS(ns, "polyline"); pl.setAttribute("points", xy.map(function (q) { return q.join(","); }).join(" "));
    svg.appendChild(pl);
    xy.forEach(function (q, i) {
      var c = document.createElementNS(ns, "circle"); c.setAttribute("cx", q[0]); c.setAttribute("cy", q[1]); c.setAttribute("r", 4);
      var t = document.createElementNS(ns, "title"); t.textContent = HCUI.data(pontos[i].d) + ": " + pontos[i].v + (sufixo || ""); c.appendChild(t);
      svg.appendChild(c);
    });
    var ult = pontos[pontos.length - 1];
    return el("figure", null, el("figcaption", null, titulo + " · último ", el("strong", { texto: ult.v + (sufixo || "") }), " (" + HCUI.data(ult.d) + ")"), svg);
  }

  /* ---------- montagem ---------- */
  function desenhar() {
    var u = proc.utente, e = proc.estado || {};
    raiz.textContent = "";
    var atual = proc.inscricoes.filter(function (i) { return !i.fim; })[0];
    var ultima = proc.inscricoes[0];
    raiz.appendChild(el("div", { "class": "banner" },
      el("h1", { "class": "nome", texto: u.nome }),
      el("span", { texto: "Nasc. " + HCUI.data(u.data_nasc) + (u.idade != null ? " · " + u.idade + " anos" : "") }),
      el("span", { "class": "ids", texto: HCUI.identificadores(u.identificadores) }),
      proc.sintetico ? el("span", { "class": "etiqueta sint", texto: "fictício" }) : null,
      el("span", { "class": "ids", texto: atual ? "Ativo · " + atual.centro + " desde " + HCUI.data(atual.inicio) : "Sem inscrição ativa" }),
      proc.fundidos ? el("span", { "class": "etiqueta", texto: "inclui " + proc.fundidos + (proc.fundidos === 1 ? " processo fundido" : " processos fundidos") }) : null));

    if (proc.ativo) {
      raiz.appendChild(el("div", { "class": "acoes nao-imprimir" },
        el("button", { "class": "prim", type: "button", texto: "Reavaliação", onclick: function () { janelaReavaliacao(); } }),
        el("button", { "class": "sec", type: "button", texto: "Nota de evolução", onclick: function () { janelaNota(); } }),
        el("button", { "class": "sec", type: "button", texto: "Registar saída", onclick: janelaSaida })));
    } else if (ultima) {
      raiz.appendChild(el("div", { "class": "saiu" }, "Saiu do programa em " + HCUI.data(ultima.fim) + " (" + (HCUI.MOTIVOS[ultima.motivo_fim] || ultima.motivo_fim) + ")" +
        (ultima.nota_fim ? " — " + ultima.nota_fim : "") + ". ",
        el("a", { href: REGISTO.avaliacao + "?nova=1", texto: "Nova avaliação inicial (readmissão)" })));
    }
    raiz.appendChild(avisoEl);

    // Estado atual
    raiz.appendChild(el("section", null, el("h2", { texto: "Estado atual" }),
      el("div", { "class": "cartoes" },
        el("div", { "class": "cartao" }, el("h3", { texto: "Braden" }), el("div", { "class": "grande", texto: e.braden == null ? "—" : e.braden }),
          el("div", { "class": "rot", texto: e.braden == null ? "sem avaliação completa" : classeBraden(e.braden) + " · " + HCUI.data(e.braden_em) })),
        el("div", { "class": "cartao" }, el("h3", { texto: "Morse" }), el("div", { "class": "grande", texto: e.morse == null ? "—" : e.morse }),
          el("div", { "class": "rot", texto: e.morse == null ? "sem avaliação completa" : classeMorse(e.morse) + " · " + HCUI.data(e.morse_em) })),
        el("div", { "class": "cartao" }, el("h3", { texto: "Últimos sinais vitais" }),
          el("div", { "class": "linha", texto: e.sinais ? textoSinais(e.sinais) : "sem registo" }),
          e.sinais_em ? el("div", { "class": "rot", texto: HCUI.data(e.sinais_em) }) : null)),
      (e.alertas || []).length ? el("div", { style: "margin-top:10px" }, chips(e.alertas)) : null));

    // Tendências
    var cron = proc.registos.slice().reverse();
    var serie = function (f) { return cron.filter(function (r) { return f(r) != null; }).map(function (r) { return { d: r.inicio, v: f(r) }; }); };
    var figs = [tendencia("Braden", serie(function (r) { return r.braden; })),
                tendencia("Morse", serie(function (r) { return r.morse; })),
                tendencia("TA sistólica", serie(function (r) { return r.sinais && r.sinais.tas; }), " mmHg")].filter(Boolean);
    if (figs.length) raiz.appendChild(el("section", null, el("h2", { texto: "Tendências" }), el("div", { "class": "mini" }, figs)));

    // Histórico
    raiz.appendChild(el("section", null, el("h2", { texto: "Histórico (" + proc.registos.length + ")" }),
      el("ul", { "class": "historico" }, proc.registos.map(function (r) {
        var corpo = [];
        if (r.tipo === "nota") corpo.push(r.texto || "");
        else {
          var esc = [r.morse != null ? "Morse " + r.morse : "", r.braden != null ? "Braden " + r.braden : ""].filter(Boolean).join(" · ");
          if (esc) corpo.push(esc);
          var s = textoSinais(r.sinais); if (s) corpo.push(s);
          if (r.obs) corpo.push(r.obs);
        }
        var acoes = [];
        if (r.tipo === "avaliacao_inicial") acoes.push(el("a", { "class": "botao sec peq", href: REGISTO.avaliacao + "?avaliacao=" + r.id, texto: r.editavel ? "Abrir no formulário" : "Consultar no formulário" }));
        else if (r.editavel && proc.ativo) acoes.push(el("button", { "class": "sec peq", type: "button", texto: "Corrigir", onclick: function () { corrigir(r); } }));
        return el("li", { "class": r.tipo },
          el("div", { "class": "cab-reg" },
            el("span", { "class": "tipo", texto: HCUI.TIPOS[r.tipo] || r.tipo }),
            el("span", { "class": "meta", texto: HCUI.dataHora(r.inicio) + " · " + nomeCentro(r.centro_id) + " · " + (r.autor || "") + (r.versao > 1 ? " · corrigido (versão " + r.versao + ")" : "") })),
          corpo.length ? el("div", { "class": "corpo", texto: corpo.join("\n") }) : null,
          acoes.length ? el("div", { "class": "acoes-reg nao-imprimir" }, acoes) : null);
      }))));

    // Inscrições
    raiz.appendChild(el("section", null, el("h2", { texto: "Inscrições no programa" }),
      el("ul", { "class": "lista" }, proc.inscricoes.map(function (i) {
        return el("li", null, el("strong", { texto: i.centro }),
          el("span", { "class": "meta", texto: "desde " + HCUI.data(i.inicio) + (i.fim ? " até " + HCUI.data(i.fim) + " (" + (HCUI.MOTIVOS[i.motivo_fim] || i.motivo_fim) + ")" : " · ativa") }),
          i.nota_fim ? el("span", { "class": "meta", texto: i.nota_fim }) : null);
      }))));
  }

  function carregar() {
    if (!/^[0-9a-f-]{36}$/.test(ehr || "")) {
      raiz.textContent = "";
      raiz.appendChild(el("p", { "class": "dlg-msg erro", texto: "Processo não indicado. Volte ao painel e escolha o utente." }));
      return Promise.resolve();
    }
    return HCSessao.rpc("obter_processo", { p_ehr: ehr }).then(function (p) {
      if (p.redirecionar) { location.replace(location.pathname + "?p=" + p.redirecionar); return; }
      proc = p;
      document.title = "Processo · Registo UFMLO · HC";
      desenhar();
    }, function (e) {
      raiz.textContent = "";
      raiz.appendChild(el("p", { "class": "dlg-msg erro", texto: "Não foi possível abrir o processo: " + HCSessao.erro(e) }));
    });
  }

  function semSessao() {
    proc = null;
    raiz.textContent = "";
    raiz.appendChild(el("div", null, el("p", { texto: "A sessão terminou. Os dados saíram do ecrã." }),
      el("button", { "class": "prim", type: "button", texto: "Entrar", onclick: iniciar })));
  }
  function iniciar() { HCSessao.garantir().then(carregar, function (e) { if (e.cancelado) semSessao(); }); }

  HCSessao.aoMudar(function (ativa) { if (!ativa) semSessao(); });
  iniciar();
})();
