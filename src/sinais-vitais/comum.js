/* Partilhado pelo registo de sinais vitais e pela visita VCC. Precisa de LIGACAO definida antes. */
/* ---------- Utilitários ---------- */
function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function store(kind) { try { return kind === "s" ? window.sessionStorage : window.localStorage; } catch (e) { return null; } }
function sGet(kind, k, d) { try { var st = store(kind); var v = st && st.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function sSet(kind, k, v) { try { var st = store(kind); if (!st) return false; if (v === null) st.removeItem(k); else st.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
var K = { cfg: "hcsv.cfg", fila: "hcsv.fila", rasc: "hcsv.rascunho", loc: "hcsv.local", locs: "hcsv.locais", ut: "hcsv.utentes",
  visita: "hcsv.visita", filaV: "hcsv.visitas", casos: "hcsv.casos" };
function ehVCC(l) { return !!l && /^VCC\b/i.test(l.p); }
/* ligação efetiva: a que o dispositivo tiver alterado, senão a de fábrica */
function ligacao() { var c = sGet("l", K.cfg, {}); return {url: c.url || LIGACAO.url || "", token: c.token || LIGACAO.token || "", prof: c.prof || ""}; }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]; }); }
function pad(n) { return (n < 10 ? "0" : "") + n; }
function agoraLocal() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); }
function hojeISO() { return agoraLocal().slice(0, 10); }
function fmt(v, dec) { if (v == null || isNaN(v)) return "—"; return Number(v).toLocaleString("pt-PT", {minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0}); }
function dataPT(iso) { if (!iso) return ""; var p = iso.split("T"), d = p[0].split("-"); return d[2] + "/" + d[1] + "/" + d[0] + (p[1] ? ", " + p[1].slice(0, 5) : ""); }
function uuid() {
  if (window.crypto && crypto.randomUUID) { try { return crypto.randomUUID(); } catch (e) {} }
  var b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
  return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
}
function vib(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }
var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

/* ---------- Toast ---------- */
var toastT;
function toast(msg, acao, fn) {
  var t = $("#toast"), b = $("#toastB");
  $("#toastT").textContent = msg; b.hidden = !acao;
  if (acao) { b.textContent = acao; b.onclick = function () { t.classList.remove("show"); fn(); }; }
  t.classList.add("show"); clearTimeout(toastT);
  toastT = setTimeout(function () { t.classList.remove("show"); }, acao ? 6000 : 2800);
}

/* ---------- Folhas ---------- */
function abrir(d) { if (d.open) return; if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", ""); }
function fechar(d) { if (typeof d.close === "function") d.close(); else d.removeAttribute("open"); }
$$("dialog").forEach(function (d) {
  d.addEventListener("click", function (e) {
    if (e.target.hasAttribute("data-close")) fechar(d);
    if (e.target === d) { var rc = d.getBoundingClientRect(); if (e.clientY < rc.top || e.clientY > rc.bottom || e.clientX < rc.left || e.clientX > rc.right) fechar(d); }
  });
});

/* ---------- Envio ---------- */
function postar(corpo, cfg) {
  var ctl = "AbortController" in window ? new AbortController() : null;
  var to = setTimeout(function () { if (ctl) ctl.abort(); }, 20000);
  return fetch(cfg.url, {method: "POST", body: JSON.stringify(corpo), headers: {"Content-Type": "text/plain;charset=utf-8"}, redirect: "follow", signal: ctl ? ctl.signal : undefined})
    .then(function (res) { clearTimeout(to); return res.json(); })
    .then(function (j) { if (!j || !j.ok) { var er = new Error((j && j.erro) || "resposta_invalida"); er.servidor = true; throw er; } return j; },
          function (err) { clearTimeout(to); throw err; });
}
var MSG_ERRO = {
  nao_autorizado: "O código de acesso não foi aceite. Confirma-o nas definições.",
  dados_invalidos: "A folha recusou o registo por ter dados inválidos.",
  resposta_invalida: "A folha respondeu de forma inesperada. Confirma o endereço.",
  limite: "A folha recebeu demasiados registos seguidos. O registo segue sozinho daqui a pouco."
};
