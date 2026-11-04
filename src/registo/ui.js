/* Peças de interface partilhadas pelas páginas do registo: elementos, janelas modais, datas e identificadores. */
(function () {
  "use strict";

  function el(tag, attrs) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "texto") e.textContent = v;
      else if (k === "html") e.innerHTML = v;
      else if (k.indexOf("on") === 0 && typeof v === "function") e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var f = arguments[i];
      if (f == null || f === false) continue;
      (Array.isArray(f) ? f : [f]).forEach(function (x) {
        if (x == null || x === false) return;
        e.appendChild(typeof x === "string" || typeof x === "number" ? document.createTextNode(String(x)) : x);
      });
    }
    return e;
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function hojeISO() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function horaAgora() { var d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  // "2026-11-04" ou ISO com hora → "04/11/2026" (data civil, sem mudar de dia por fuso)
  function data(iso) {
    if (!iso) return "—";
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (m) return m[3] + "/" + m[2] + "/" + m[1];
    var d = new Date(iso);
    return isNaN(d) ? "—" : pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear();
  }
  function dataHora(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "—" : data(iso) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function haDias(iso) {
    if (!iso) return null;
    return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  }
  function num(v) { return v == null ? "—" : String(v).replace(".", ","); }

  /* Janela modal com formulário. opts: { titulo, corpo (Node), confirmar, perigo, aoConfirmar(form) → Promise }.
     Erros do aoConfirmar aparecem na própria janela; a janela fecha quando a promessa resolve. */
  function modal(opts) {
    var msg = el("p", { "class": "dlg-msg", "aria-live": "assertive" });
    var btnOk = el("button", { "class": opts.perigo ? "perigo" : "prim", type: "submit", texto: opts.confirmar || "Guardar" });
    var form = el("form", { "class": "modal-form", novalidate: true },
      opts.corpo, msg,
      el("div", { "class": "dlg-acoes" },
        el("button", { type: "button", "class": "sec", texto: "Cancelar", onclick: function () { fechar(); } }),
        btnOk));
    var d = el("dialog", { "class": "modal nao-imprimir", "aria-label": opts.titulo }, el("h2", { texto: opts.titulo }), form);
    function fechar() { d.close(); d.remove(); if (opts.aoFechar) opts.aoFechar(); }
    d.addEventListener("cancel", function (e) { e.preventDefault(); fechar(); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      msg.textContent = ""; msg.className = "dlg-msg";
      btnOk.disabled = true;
      Promise.resolve().then(function () { return opts.aoConfirmar(form); })
        .then(function (r) { if (r !== false) fechar(); }, function (err) {
          if (err && err.cancelado) return;
          msg.textContent = window.HCSessao ? HCSessao.erro(err) : String(err);
          msg.className = "dlg-msg erro";
        })
        .then(function () { btnOk.disabled = false; });
    });
    document.body.appendChild(d);
    d.showModal();
    var foco = form.querySelector("input:not([type=hidden]), select, textarea");
    if (foco) foco.focus();
    return { fechar: fechar, dialogo: d };
  }

  function campo(rotulo, controlo, extra) {
    return el("label", { "class": "campo" + (extra ? " " + extra : "") }, rotulo, controlo);
  }

  function identificadores(lista) {
    return (lista || []).map(function (i) { return (i.tipo === "HC" ? "SNS " : i.tipo === "TAX" ? "NIF " : i.tipo + " ") + i.valor; }).join(" · ");
  }

  var CENTROS = { arrabida: "Centro Social da Arrábida", es_massarelos: "Espaço Sénior de Massarelos", am_massarelos: "Associação de Moradores de Massarelos" };
  var MOTIVOS = { alta: "Alta", transferencia: "Transferência", obito: "Óbito", desistencia: "Desistência", outro: "Outro" };
  var TIPOS = { avaliacao_inicial: "Avaliação inicial", reavaliacao: "Reavaliação", nota: "Nota de evolução" };

  window.HCUI = { el: el, uuid: uuid, hojeISO: hojeISO, horaAgora: horaAgora, data: data, dataHora: dataHora,
                  haDias: haDias, num: num, modal: modal, campo: campo, identificadores: identificadores,
                  CENTROS: CENTROS, MOTIVOS: MOTIVOS, TIPOS: TIPOS };
})();
