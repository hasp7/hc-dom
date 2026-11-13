/* Sessão do registo da HC, partilhada por todas as páginas (entrar, painel, processo, formulário UFMLO).
   Email + password e segundo fator TOTP obrigatório (a base de dados recusa sem aal2). Contas só por convite:
   o link do email abre a página com ?token_hash=…&type=invite|recovery (ou #access_token=…, formato de origem)
   e aqui se define a password. A sessão fica em sessionStorage: morre com o separador e acaba ao fim de
   15 minutos sem atividade. Fala só com REGISTO.url (a CSP de cada página não deixa sair para mais lado nenhum).

   API: HCSessao.garantir()  → Promise que resolve com sessão aal2 (abre o diálogo se faltar algum passo)
        HCSessao.rpc(f, args) → chama uma função pública da base de dados
        HCSessao.ativa()      → true se há sessão com segundo fator
        HCSessao.terminar()   · HCSessao.aoMudar(fn) · HCSessao.erro(e) (mensagem em português) */
(function () {
  "use strict";
  if (typeof REGISTO === "undefined" || !REGISTO.url) return;

  var K_SESSAO = "hc-registo-sessao-v1";
  var INATIVIDADE_MS = 15 * 60 * 1000;
  var PW_MIN = 12;
  var AQUI = location.origin + location.pathname;

  var sessao = ler(K_SESSAO);
  var fatorId = null;
  var definirPw = false;   // veio de um link de convite ou recuperação: falta definir a password
  var proximaMsg = "";
  var pendentes = [];      // quem está à espera de garantir()
  var ouvintes = [];
  var temporizador = null;
  var dlg, msg, passos;

  function ler(k) { try { return JSON.parse(sessionStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function gravar(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function aal(token) {
    try {
      var p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(atob(p + "===".slice((p.length + 3) % 4))).aal || "aal1";
    } catch (e) { return null; }
  }
  function ativa() { return !!sessao && aal(sessao.access_token) === "aal2" && !definirPw; }

  function guardarSessao(s) {
    sessao = s ? { access_token: s.access_token, refresh_token: s.refresh_token,
                   expira: Date.now() + (+s.expires_in || 3600) * 1000 } : null;
    gravar(K_SESSAO, sessao);
    ouvintes.forEach(function (fn) { try { fn(ativa()); } catch (e) {} });
  }

  /* ---------- pedidos ---------- */
  function traduzir(codigo, m) {
    var t = {
      invalid_credentials: "Email ou password errados.",
      user_banned: "Esta conta está desativada. Fale com a coordenação da HC.",
      mfa_verification_failed: "Código errado ou expirado. Use o código que está agora na aplicação.",
      weak_password: "Password demasiado fraca. Use pelo menos " + PW_MIN + " caracteres, sem palavras óbvias.",
      same_password: "A password nova tem de ser diferente da anterior.",
      otp_expired: "O link expirou ou já foi usado. Peça um novo em «Esqueci-me da password».",
      over_email_send_rate_limit: "Foram pedidos demasiados emails. Espere uns minutos e tente de novo.",
      over_request_rate_limit: "Demasiadas tentativas. Espere uns minutos e tente de novo."
    };
    return t[codigo] || m;
  }

  function pedido(metodo, caminho, corpo, comToken) {
    var h = { "apikey": REGISTO.chave, "Content-Type": "application/json" };
    if (comToken && sessao) h["Authorization"] = "Bearer " + sessao.access_token;
    return fetch(REGISTO.url + caminho, { method: metodo, headers: h, body: corpo == null ? undefined : JSON.stringify(corpo),
                                          cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" })
      .then(function (r) {
        return r.text().then(function (t) {
          var d = null;
          try { d = t ? JSON.parse(t) : null; } catch (e) { d = t; }
          if (!r.ok) {
            var m = d && (d.message || d.msg || d.error_description || d.error) || ("Erro " + r.status);
            var err = new Error(traduzir(d && (d.error_code || d.code), m));
            err.status = r.status; err.codigo = d && (d.code || d.error_code);
            throw err;
          }
          return d;
        });
      }, function () { throw new Error("Sem ligação ao registo. Verifique a rede e tente de novo."); });
  }

  function renovar() {
    if (!sessao) return Promise.reject(new Error("Sessão em falta"));
    if (sessao.expira - Date.now() > 60000) return Promise.resolve();
    return pedido("POST", "/auth/v1/token?grant_type=refresh_token", { refresh_token: sessao.refresh_token })
      .then(guardarSessao, function (e) { guardarSessao(null); throw e; });
  }

  function rpc(funcao, args) {
    return renovar()
      .then(function () { return pedido("POST", "/rest/v1/rpc/" + funcao, args || {}, true); })
      .catch(function (e) {
        // Sessão sem MFA ou expirada do lado do servidor: limpa, para a próxima ação pedir login.
        if (e.codigo === "28000" || e.status === 401) guardarSessao(null);
        throw e;
      });
  }

  /* ---------- diálogo ---------- */
  var HTML_DLG =
    '<h2 id="dlg-titulo">Profissional de Saúde da HC</h2>' +
    '<p class="dlg-msg" id="dlg-msg" aria-live="assertive"></p>' +
    '<form id="frm-login" data-passo="login" hidden>' +
      '<label class="campo">Email <input type="email" id="reg-email" autocomplete="username" required></label>' +
      '<label class="campo">Password <input type="password" id="reg-pw" autocomplete="current-password" required></label>' +
      '<div class="dlg-acoes"><button type="button" class="ligacao" id="btn-esqueci">Esqueci-me da password</button>' +
      '<button type="button" class="sec" data-fechar>Cancelar</button><button class="prim">Entrar</button></div>' +
    '</form>' +
    '<form id="frm-recuperar" data-passo="recuperar" hidden>' +
      '<p>Indique o email da sua conta. Recebe um link para definir uma password nova.</p>' +
      '<label class="campo">Email <input type="email" id="rec-email" autocomplete="username" required></label>' +
      '<div class="dlg-acoes"><button type="button" class="sec" data-fechar>Cancelar</button><button class="prim">Enviar link</button></div>' +
    '</form>' +
    '<form id="frm-password" data-passo="password" hidden>' +
      '<p>Defina a sua password (pelo menos ' + PW_MIN + ' caracteres; uma frase curta é mais fácil de lembrar e mais segura).</p>' +
      '<input type="email" autocomplete="username" hidden aria-hidden="true" tabindex="-1">' +
      '<label class="campo">Password nova <input type="password" id="pw-nova" autocomplete="new-password" minlength="' + PW_MIN + '" required></label>' +
      '<label class="campo">Repetir a password <input type="password" id="pw-repetir" autocomplete="new-password" minlength="' + PW_MIN + '" required></label>' +
      '<div class="dlg-acoes"><button type="button" class="sec" data-fechar>Cancelar</button><button class="prim">Guardar password</button></div>' +
    '</form>' +
    '<form id="frm-inscrever" data-passo="inscrever" hidden>' +
      '<p>Primeira vez: ative o segundo fator. Leia o código QR com uma aplicação de autenticação ' +
      '(Microsoft Authenticator, Google Authenticator, 1Password…) ou introduza a chave à mão.</p>' +
      '<img id="mfa-qr" alt="Código QR para a aplicação de autenticação" width="180" height="180">' +
      '<p class="dica">Chave: <code id="mfa-segredo"></code></p>' +
      '<label class="campo">Código de 6 algarismos <input type="text" id="mfa-codigo-novo" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label>' +
      '<div class="dlg-acoes"><button type="button" class="sec" data-fechar>Cancelar</button><button class="prim">Ativar e continuar</button></div>' +
    '</form>' +
    '<form id="frm-codigo" data-passo="codigo" hidden>' +
      '<label class="campo">Código da aplicação de autenticação <input type="text" id="mfa-codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label>' +
      '<div class="dlg-acoes"><button type="button" class="sec" data-fechar>Cancelar</button><button class="prim">Confirmar</button></div>' +
    '</form>';

  // Na página de entrada os passos ficam dentro da caixa da própria página (#sessao-embutida);
  // nas outras páginas abrem numa janela por cima do conteúdo.
  var embutida = null;
  function montar() {
    if (dlg) return;
    embutida = document.getElementById("sessao-embutida");
    dlg = document.createElement(embutida ? "div" : "dialog");
    dlg.id = "dlg-registo";
    dlg.className = embutida ? "sessao-passos" : "nao-imprimir";
    dlg.setAttribute("aria-labelledby", "dlg-titulo");
    dlg.innerHTML = HTML_DLG;
    (embutida || document.body).appendChild(dlg);
    msg = dlg.querySelector("#dlg-msg");
    passos = dlg.querySelectorAll("[data-passo]");
    if (!embutida) dlg.addEventListener("cancel", function (e) { e.preventDefault(); cancelar(); });
    Array.prototype.forEach.call(dlg.querySelectorAll("[data-fechar]"), function (b) { b.addEventListener("click", cancelar); });

    dlg.querySelector("#frm-login").addEventListener("submit", function (e) {
      e.preventDefault();
      var email = dlg.querySelector("#reg-email").value.trim(), pw = dlg.querySelector("#reg-pw").value;
      pedido("POST", "/auth/v1/token?grant_type=password", { email: email, password: pw })
        .then(function (s) { dlg.querySelector("#reg-pw").value = ""; guardarSessao(s); atividade(); continuar(); }, erroDlg);
    });
    dlg.querySelector("#btn-esqueci").addEventListener("click", function () {
      var email = dlg.querySelector("#reg-email").value.trim();
      passo("recuperar");
      dlg.querySelector("#rec-email").value = email;
    });
    dlg.querySelector("#frm-recuperar").addEventListener("submit", function (e) {
      e.preventDefault();
      var email = dlg.querySelector("#rec-email").value.trim();
      if (!email) return erroDlg(new Error("Indique o email da conta."));
      var aviso = "Se existir uma conta com este email, vai receber um link para definir uma password nova. Abra-o neste dispositivo.";
      var destino = REGISTO.entrar ? new URL(REGISTO.entrar, location.href).href : AQUI;
      pedido("POST", "/auth/v1/recover?redirect_to=" + encodeURIComponent(destino), { email: email })
        .then(function () { passo("login", aviso); },
              function (e) { if (e.codigo === "over_email_send_rate_limit" || e.status === 429) erroDlg(e); else passo("login", aviso); });
    });
    dlg.querySelector("#frm-password").addEventListener("submit", function (e) { e.preventDefault(); definirPassword(); });
    dlg.querySelector("#frm-inscrever").addEventListener("submit", function (e) { e.preventDefault(); verificarCodigo("mfa-codigo-novo"); });
    dlg.querySelector("#frm-codigo").addEventListener("submit", function (e) { e.preventDefault(); verificarCodigo("mfa-codigo"); });
  }

  function passo(nome, texto) {
    montar();
    Array.prototype.forEach.call(passos, function (p) { p.hidden = p.getAttribute("data-passo") !== nome; });
    msg.textContent = texto || proximaMsg;
    msg.className = "dlg-msg";
    proximaMsg = "";
    if (!embutida && !dlg.open) dlg.showModal();
    var sel = '[data-passo="' + nome + '"] ';
    Array.prototype.forEach.call(dlg.querySelectorAll(sel + "input:not([type=email])"), function (c) { c.value = ""; });
    var foco = dlg.querySelector(sel + "input:not([hidden])");
    if (foco) foco.focus();
  }
  function erroDlg(e) {
    montar();
    msg.textContent = e && e.message ? e.message : String(e);
    msg.className = "dlg-msg erro";
  }
  function fechar() { if (dlg && !embutida && dlg.open) dlg.close(); }

  function concluir() {
    fechar();
    var p = pendentes; pendentes = [];
    p.forEach(function (x) { x.res(sessao); });
  }
  function cancelar() {
    fechar();
    var p = pendentes; pendentes = [];
    p.forEach(function (x) { var e = new Error("cancelado"); e.cancelado = true; x.rej(e); });
  }

  /* ---------- fluxo: login → (código | password nova) → (inscrever fator) → concluído ---------- */
  function continuar() {
    if (!sessao) return passo("login");
    var nivel = aal(sessao.access_token);
    if (nivel === "aal2" && definirPw) return passo("password");
    if (nivel === "aal2") return concluir();
    return renovar().then(function () { return pedido("GET", "/auth/v1/user", null, true); }).then(function (u) {
      var fs = (u.factors || []).filter(function (f) { return f.factor_type === "totp"; });
      var ok = fs.filter(function (f) { return f.status === "verified"; })[0];
      if (ok) { fatorId = ok.id; return passo("codigo"); }
      if (definirPw) return passo("password");   // convite: primeiro a password, depois o fator
      // Inscrições a meio (não verificadas) apagam-se antes de começar outra.
      return Promise.all(fs.map(function (f) { return pedido("DELETE", "/auth/v1/factors/" + f.id, null, true); }))
        .then(function () {
          return pedido("POST", "/auth/v1/factors", { factor_type: "totp", friendly_name: "HC registo " + new Date().toISOString().slice(0, 10), issuer: "HC Healthcare" }, true);
        })
        .then(function (f) {
          fatorId = f.id;
          var svg = f.totp.qr_code || "";
          montar();
          dlg.querySelector("#mfa-qr").src = svg.indexOf("data:") === 0 ? svg : "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
          dlg.querySelector("#mfa-segredo").textContent = f.totp.secret;
          passo("inscrever");
        });
    }).catch(function (e) { passo("login"); erroDlg(e); });
  }

  function verificarCodigo(campoId) {
    var codigo = dlg.querySelector("#" + campoId).value.replace(/\s/g, "");
    if (!/^\d{6}$/.test(codigo)) return erroDlg(new Error("O código tem 6 algarismos."));
    pedido("POST", "/auth/v1/factors/" + fatorId + "/challenge", {}, true)
      .then(function (ch) { return pedido("POST", "/auth/v1/factors/" + fatorId + "/verify", { challenge_id: ch.id, code: codigo }, true); })
      .then(function (s) { guardarSessao(s); atividade(); continuar(); }, erroDlg);
  }

  function definirPassword() {
    var a = dlg.querySelector("#pw-nova").value, b = dlg.querySelector("#pw-repetir").value;
    if (a.length < PW_MIN) return erroDlg(new Error("A password tem de ter pelo menos " + PW_MIN + " caracteres."));
    if (a !== b) return erroDlg(new Error("As duas passwords não são iguais."));
    renovar()
      .then(function () { return pedido("PUT", "/auth/v1/user", { password: a }, true); })
      .then(function () {
        definirPw = false;
        proximaMsg = "Password definida.";
        guardarSessao(sessao && { access_token: sessao.access_token, refresh_token: sessao.refresh_token,
                                  expires_in: Math.max(60, (sessao.expira - Date.now()) / 1000) });
        continuar();
      }, erroDlg);
  }

  function terminar() {
    var s = sessao;
    guardarSessao(null);
    if (s) fetch(REGISTO.url + "/auth/v1/logout", { method: "POST", headers: { "apikey": REGISTO.chave, "Authorization": "Bearer " + s.access_token },
                                                   credentials: "omit", referrerPolicy: "no-referrer" }).catch(function () {});
  }

  // Tablets partilhados: a sessão termina ao fim de 15 minutos sem atividade (rascunhos e páginas ficam).
  function atividade() {
    if (temporizador) clearTimeout(temporizador);
    if (sessao) temporizador = setTimeout(function () { terminar(); }, INATIVIDADE_MS);
  }

  /* ---------- links do email (convite e recuperação) ---------- */
  // ?token_hash=…&type=… só se gasta quando esta página o usa (resiste aos verificadores de links do email);
  // #access_token=…&type=… é o formato de origem da Supabase.
  function tratarLink() {
    var q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#/, ""));
    var tipo = q.get("type") || h.get("type");
    var limpar = function () { history.replaceState(null, "", AQUI); };
    if (h.get("error") || h.get("error_code")) {
      limpar();
      passo("login"); erroDlg(new Error(traduzir(h.get("error_code"), h.get("error_description") || "Link inválido.")));
      return true;
    }
    if (q.get("token_hash") && (tipo === "invite" || tipo === "recovery")) {
      var th = q.get("token_hash");
      limpar();
      terminar();
      pedido("POST", "/auth/v1/verify", { type: tipo, token_hash: th })
        .then(function (s) { definirPw = true; guardarSessao(s); atividade(); continuar(); },
              function (e) { passo("login"); erroDlg(e); });
      return true;
    }
    if (h.get("access_token") && (tipo === "invite" || tipo === "recovery")) {
      var s = { access_token: h.get("access_token"), refresh_token: h.get("refresh_token"), expires_in: h.get("expires_in") };
      limpar();
      definirPw = true; guardarSessao(s); atividade(); continuar();
      return true;
    }
    return false;
  }

  window.HCSessao = {
    garantir: function () {
      if (ativa()) return renovar().then(function () { return sessao; }, function () { return HCSessao.garantir(); });
      return new Promise(function (res, rej) { pendentes.push({ res: res, rej: rej }); continuar(); });
    },
    rpc: rpc,
    ativa: ativa,
    terminar: terminar,
    aoMudar: function (fn) { ouvintes.push(fn); },
    erro: function (e) { return e && e.message ? e.message : String(e); },
    linkPendente: function () {
      var q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#/, ""));
      return !!(q.get("token_hash") || h.get("access_token") || h.get("error_code"));
    }
  };

  ["input", "change", "click", "keydown"].forEach(function (ev) { document.addEventListener(ev, atividade, { passive: true }); });
  atividade();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", tratarLink); else tratarLink();
  window.addEventListener("hashchange", tratarLink);
})();
