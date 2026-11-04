/* Painel do registo: centros, risco e alertas, reavaliações em atraso, possíveis duplicados (coordenação),
   atividade semanal, qualidade dos dados e lista/pesquisa de utentes.
   Tudo vem das funções painel() e listar_utentes(), que só devolvem os centros do profissional.
   Os dados entram no ecrã como texto (nunca HTML) e saem do ecrã quando a sessão termina. */
(function () {
  "use strict";
  var el = HCUI.el;
  var raiz = document.getElementById("conteudo");
  var quem = document.getElementById("quem");
  var centroSel = null;     // null = todos os centros do profissional
  var perfil = null;

  if (REGISTO.ambiente === "testes") document.getElementById("faixa-testes").hidden = false;
  document.getElementById("btn-sair").addEventListener("click", function () { HCSessao.terminar(); });
  document.getElementById("lnk-avaliacao").href = REGISTO.avaliacao + "?nova=1";

  function nomeCentro(id) { return HCUI.CENTROS[id] || id; }
  function lnkUtente(ehr, nome) { return el("a", { "class": "nome", href: REGISTO.utente + "?p=" + encodeURIComponent(ehr), texto: nome }); }
  function chips(lista, neutro) {
    return el("span", { "class": "chips" }, (lista || []).map(function (a) { return el("span", { "class": "chip" + (neutro ? " neutro" : ""), texto: a }); }));
  }
  function sint(x) { return x.sintetico ? el("span", { "class": "etiqueta sint", texto: "fictício" }) : null; }

  /* ---------- secções ---------- */
  function seccaoCentros(p) {
    return el("section", null, el("h2", { texto: "Centros" }),
      el("div", { "class": "cartoes" }, p.centros.map(function (c) {
        return el("div", { "class": "cartao" },
          el("h3", { texto: c.nome }),
          el("div", { "class": "grande", texto: c.ativos }),
          el("div", { "class": "rot", texto: c.ativos === 1 ? "utente ativo" : "utentes ativos" }),
          el("div", { "class": "linha", texto: "Registos: " + c.registos_7d + " nos últimos 7 dias · " + c.registos_30d + " em 30 dias" }),
          el("div", { "class": "linha", texto: "Última visita: " + (c.ultima_visita ? HCUI.data(c.ultima_visita) : "ainda nenhuma") }));
      })));
  }

  function seccaoRisco(p) {
    var risco = el("section", null, el("h2", { texto: "Risco e alertas (" + p.risco.length + ")" }),
      p.risco.length ? el("ul", { "class": "lista" }, p.risco.map(function (u) {
        return el("li", null, lnkUtente(u.ehr_id, u.nome), sint(u), el("span", { "class": "meta", texto: nomeCentro(u.centro_id) + " · última visita " + HCUI.data(u.ultima_visita) }), chips(u.alertas));
      })) : el("p", { "class": "vazio", texto: "Sem alertas nos utentes ativos." }),
      el("p", { "class": "dica", texto: "Valores fora dos intervalos de referência do formulário no último registo. Não é diagnóstico." }));
    var atraso = el("section", null, el("h2", { texto: "Reavaliações em atraso (" + p.atraso.length + ")" }),
      p.atraso.length ? el("ul", { "class": "lista" }, p.atraso.map(function (u) {
        return el("li", null, lnkUtente(u.ehr_id, u.nome), sint(u), el("span", { "class": "meta", texto: nomeCentro(u.centro_id) }), chips(u.motivos, true));
      })) : el("p", { "class": "vazio", texto: "Tudo em dia." }),
      el("p", { "class": "dica", texto: "Braden a reavaliar ao fim de " + p.parametros.braden_reavaliar_dias + " dias (DGS, domicílio); alerta de ausência ao fim de " + p.parametros.sem_visita_dias + " dias sem registo." }));
    return el("div", { "class": "duas" }, risco, atraso);
  }

  function seccaoDuplicados(p) {
    if (!p.duplicados) return null;
    return el("section", null, el("h2", { texto: "Possíveis duplicados (" + p.duplicados.length + ")" }),
      p.duplicados.length ? el("div", { "class": "tab-scroll" }, el("table", { "class": "tab" },
        el("thead", null, el("tr", null, el("th", { texto: "Utente A" }), el("th", { texto: "Utente B" }), el("th", { texto: "Nascimento" }), el("th", { "class": "n", texto: "Semelhança do nome" }))),
        el("tbody", null, p.duplicados.map(function (d) {
          return el("tr", null,
            el("td", null, lnkUtente(d.ehr_a, d.nome_a)), el("td", null, lnkUtente(d.ehr_b, d.nome_b)),
            el("td", { texto: HCUI.data(d.nasc_a) + (d.mesma_data_nasc ? " (igual)" : " / " + HCUI.data(d.nasc_b)) }),
            el("td", { "class": "n", texto: Math.round(d.semelhanca * 100) + " %" }));
        })))) : el("p", { "class": "vazio", texto: "Nenhum par para rever." }),
      el("p", { "class": "dica", texto: "Mesma data de nascimento e nome semelhante, sem identificador comum. Resolver no SQL Editor: fundir (clin.admin_fundir_utentes) ou marcar como pessoas diferentes (clin.admin_nao_duplicado) — ver runbook." }));
  }

  // Últimas 8 semanas (segunda-feira de cada), com zeros onde não houve registos.
  function semanas(p) {
    var por = {};
    p.semanas.forEach(function (s) { por[s.semana] = (por[s.semana] || 0) + s.n; });
    var hoje = new Date(); hoje.setHours(12, 0, 0, 0);
    var seg = new Date(hoje); seg.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7));
    var out = [];
    for (var i = 7; i >= 0; i--) {
      var d = new Date(seg); d.setDate(seg.getDate() - 7 * i);
      var iso = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      out.push({ semana: iso, n: por[iso] || 0 });
    }
    return out;
  }

  function seccaoAtividade(p) {
    var dados = semanas(p);
    var max = Math.max(1, Math.max.apply(null, dados.map(function (d) { return d.n; })));
    var W = 640, H = 180, ml = 28, mb = 26, mt = 10, larg = (W - ml) / dados.length;
    var ns = "http://www.w3.org/2000/svg";
    function s(tag, attrs, txt) { var e = document.createElementNS(ns, tag); Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); }); if (txt != null) e.textContent = txt; return e; }
    var svg = s("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Registos por semana nas últimas 8 semanas" });
    svg.appendChild(s("line", { "class": "eixo", x1: ml, x2: W, y1: H - mb, y2: H - mb }));
    svg.appendChild(s("text", { x: ml - 6, y: H - mb, "text-anchor": "end" }, "0"));
    svg.appendChild(s("text", { x: ml - 6, y: mt + 10, "text-anchor": "end" }, String(max)));
    dados.forEach(function (d, i) {
      var h = (H - mb - mt) * d.n / max, x = ml + i * larg + larg * 0.2, w = larg * 0.6;
      if (d.n > 0) {
        var r = s("rect", { "class": "barra", x: x, y: H - mb - h, width: w, height: h, rx: 3 });
        r.appendChild(s("title", null, "Semana de " + HCUI.data(d.semana) + ": " + d.n + (d.n === 1 ? " registo" : " registos")));
        svg.appendChild(r);
      }
      svg.appendChild(s("text", { x: x + w / 2, y: H - 8, "text-anchor": "middle" }, HCUI.data(d.semana).slice(0, 5)));
    });
    var tabela = el("table", { "class": "tab" },
      el("thead", null, el("tr", null, el("th", { texto: "Semana de" }), el("th", { "class": "n", texto: "Registos" }))),
      el("tbody", null, dados.map(function (d) { return el("tr", null, el("td", { texto: HCUI.data(d.semana) }), el("td", { "class": "n", texto: d.n })); })));
    return el("section", null, el("h2", { texto: "Atividade" }),
      el("figure", { "class": "grafico" }, svg, el("figcaption", { texto: "Registos por semana (avaliações iniciais, reavaliações e notas), últimas 8 semanas." })),
      el("details", { "class": "numeros" }, el("summary", { texto: "Ver números" }), tabela));
  }

  function seccaoQualidade(p) {
    var cols = [["semana", "Semana de"], ["centro_id", "Centro"], ["avaliacoes", "Registos"], ["pct_morse_completa", "Morse completa"],
                ["pct_braden_completa", "Braden completa"], ["pct_ta_fc_registadas", "TA e FC"], ["diagnosticos_sem_codigo", "Diagnósticos sem CID-10"], ["corrigidas", "Corrigidos"]];
    return el("section", null, el("h2", { texto: "Qualidade dos dados" }),
      p.qualidade.length ? el("div", { "class": "tab-scroll" }, el("table", { "class": "tab" },
        el("thead", null, el("tr", null, cols.map(function (c, i) { return el("th", { "class": i > 1 ? "n" : null, texto: c[1] }); }))),
        el("tbody", null, p.qualidade.map(function (q) {
          return el("tr", null, cols.map(function (c, i) {
            var v = q[c[0]];
            if (c[0] === "semana") v = HCUI.data(v);
            else if (c[0] === "centro_id") v = nomeCentro(v);
            else if (c[0].indexOf("pct_") === 0) v = HCUI.num(v) + " %";
            else if (c[0] === "diagnosticos_sem_codigo") v = v + " de " + q.diagnosticos;
            return el("td", { "class": i > 1 ? "n" : null, texto: v });
          }));
        })))) : el("p", { "class": "vazio", texto: "Sem registos nas últimas 8 semanas." }),
      el("p", { "class": "dica", texto: "Percentagens sobre a versão mais recente de cada registo. Diagnósticos sem código indicam onde a lista CID-10 não chega." }));
  }

  /* ---------- utentes ---------- */
  var listaEl = el("div");
  function desenharUtentes(lista, pesquisou) {
    listaEl.textContent = "";
    if (!lista.length) { listaEl.appendChild(el("p", { "class": "vazio", texto: pesquisou ? "Nenhum utente encontrado." : "Sem utentes ativos." })); return; }
    listaEl.appendChild(el("div", { "class": "tab-scroll" }, el("table", { "class": "tab" },
      el("thead", null, el("tr", null, ["Utente", "Nasc.", "Centro", "Última visita", "Morse", "Braden", "Alertas"].map(function (t, i) {
        return el("th", { "class": i === 4 || i === 5 ? "n" : null, texto: t }); }))),
      el("tbody", null, lista.map(function (u) {
        return el("tr", null,
          el("td", null, lnkUtente(u.ehr_id, u.nome), " ", sint(u), u.ativo ? null : el("span", { "class": "etiqueta inativo", texto: "saiu " + HCUI.data(u.saida_em) })),
          el("td", { texto: HCUI.data(u.data_nasc) + (u.idade != null ? " (" + u.idade + ")" : "") }),
          el("td", { texto: nomeCentro(u.centro_id) }),
          el("td", { texto: HCUI.data(u.ultima_visita) }),
          el("td", { "class": "n", texto: u.morse_total == null ? "—" : u.morse_total }),
          el("td", { "class": "n", texto: u.braden_total == null ? "—" : u.braden_total }),
          el("td", null, chips(u.alertas)));
      })))));
  }

  function seccaoUtentes() {
    var termo = el("input", { type: "search", id: "pesq", placeholder: "Nome (3 letras), NIF ou n.º SNS", autocomplete: "off" });
    var inativos = el("input", { type: "checkbox", id: "inativos" });
    var msg = el("p", { "class": "dlg-msg erro", "aria-live": "polite" });
    function procurar(e) {
      if (e) e.preventDefault();
      msg.textContent = "";
      var t = termo.value.trim();
      HCSessao.rpc("listar_utentes", { p_centro: centroSel, p_pesquisa: t || null, p_incluir_inativos: inativos.checked })
        .then(function (l) { desenharUtentes(l, !!t); }, function (err) { msg.textContent = HCSessao.erro(err); });
    }
    var f = el("form", { "class": "pesquisa", role: "search", onsubmit: procurar },
      HCUI.campo("Procurar utente", termo),
      el("label", { "class": "marca" }, inativos, "incluir quem saiu"),
      el("button", { "class": "sec", type: "submit", texto: "Procurar" }));
    inativos.addEventListener("change", procurar);
    procurar();
    return el("section", null, el("h2", { texto: "Utentes" }), f, msg, listaEl,
      el("p", { "class": "dica", texto: "Cada pesquisa e cada processo aberto ficam registados." }));
  }

  /* ---------- montagem ---------- */
  function filtro(p) {
    var sel = el("select", { id: "centro", "aria-label": "Centro" },
      el("option", { value: "", texto: "Todos os meus centros" }),
      p.perfil.centros.map(function (id) { return el("option", { value: id, texto: nomeCentro(id), selected: id === centroSel }); }));
    sel.addEventListener("change", function () { centroSel = sel.value || null; carregar(); });
    return el("div", { "class": "topo" }, HCUI.campo("Centro", sel));
  }

  function carregar() {
    raiz.textContent = "";
    raiz.appendChild(el("p", { "class": "carregar", texto: "A carregar…" }));
    HCSessao.rpc("painel", { p_centro: centroSel }).then(function (p) {
      perfil = p.perfil;
      quem.textContent = "";
      quem.appendChild(el("span", null, el("strong", { texto: perfil.nome }), " · " + (perfil.papel === "coordenacao" ? "coordenação" : "enfermagem")));
      raiz.textContent = "";
      [filtro(p), seccaoCentros(p), seccaoRisco(p), seccaoDuplicados(p), seccaoUtentes(), seccaoAtividade(p), seccaoQualidade(p)]
        .forEach(function (s) { if (s) raiz.appendChild(s); });
    }, function (e) {
      raiz.textContent = "";
      raiz.appendChild(el("p", { "class": "dlg-msg erro", texto: "Não foi possível carregar o painel: " + HCSessao.erro(e) }));
    });
  }

  function semSessao() {
    raiz.textContent = "";
    quem.textContent = "";
    raiz.appendChild(el("div", null, el("p", { texto: "A sessão terminou. Os dados saíram do ecrã." }),
      el("button", { "class": "prim", type: "button", texto: "Entrar", onclick: iniciar })));
  }
  function iniciar() { HCSessao.garantir().then(carregar, function (e) { if (e.cancelado) semSessao(); }); }

  HCSessao.aoMudar(function (ativa) { if (!ativa) semSessao(); });
  iniciar();
})();
