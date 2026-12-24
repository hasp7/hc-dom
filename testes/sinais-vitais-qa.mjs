// QA do formulário com Chromium headless por CDP (sem dependências).
// Uso: node testes/sinais-vitais-qa.mjs [pasta-de-capturas]   (por omissão, uma pasta temporária)
// Simula o Apps Script dentro da página (fetch intercetado): sucesso, falha de rede e token errado.
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.resolve(process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "sv-capturas-")));
fs.mkdirSync(OUT, { recursive: true });

// servidor estático
const tipos = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": tipos[path.extname(f)] || "application/octet-stream" });
  // A ligação embebida no build é sempre substituída: vazia por omissão, fictícia com ?fabrica=1.
  // O QA nunca usa a ligação real (e o fetch está simulado).
  if (f.endsWith(".html")) {
    const lig = /[?&]fabrica=1/.test(q.url) ? '{"url": "https://script.google.com/macros/s/AKfycbFABRICA/exec", "token": "tokenDeFabrica1234567890"}' : '{"url": "", "token": ""}';
    return r.end(fs.readFileSync(f, "utf-8").replace(/var LIGACAO = \{[^;]*\};/, "var LIGACAO = " + lig + ";"));
  }
  fs.createReadStream(f).pipe(r);
}).listen(0);
const PORTA = srv.address().port;

const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "qa-chr-"));
const chr = spawn("chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", "--remote-debugging-port=0", "--lang=pt-PT", `--user-data-dir=${perfil}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((ok, ko) => { let b = ""; chr.stderr.on("data", d => { b += d; const m = b.match(/ws:\/\/[^\s]+/); if (m) ok(m[0]); }); setTimeout(() => ko(new Error("chromium não arrancou")), 15000); });
const base = wsUrl.replace(/^ws/, "http").replace(/\/devtools.*/, "");
const alvo = (await (await fetch(base + "/json/list")).json()).find(t => t.type === "page");
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener("open", r));
let seq = 0; const pend = new Map(); const erros = [];
ws.addEventListener("message", ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { const { ok, ko } = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(m.error.message)) : ok(m.result); }
  if (m.method === "Runtime.exceptionThrown") erros.push("EXCEÇÃO " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) erros.push("CONSOLA " + m.params.args.map(a => a.value ?? a.description).join(" "));
  if (m.method === "Log.entryAdded" && ["error", "warning"].includes(m.params.entry.level) && !/favicon|serviceWorker|navigator\.vibrate/i.test(m.params.entry.text)) erros.push("LOG " + m.params.entry.text);
});
const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++seq; pend.set(id, { ok, ko }); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => { const r = await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const lembraLocal = () => ev(`localStorage.setItem("hcsv.local", JSON.stringify({p:"Centros", l:"Sala Azul"})); 1`);
const pausa = ms => new Promise(r => setTimeout(r, ms));
const foto = async (nome, cheia = false) => {
  const p = { format: "png" };
  if (cheia) { const h = await ev("document.documentElement.scrollHeight"); p.clip = { x: 0, y: 0, width: 390, height: h, scale: 1 }; p.captureBeyondViewport = true; }
  const r = await cdp("Page.captureScreenshot", p); fs.writeFileSync(path.join(OUT, nome + ".png"), Buffer.from(r.data, "base64")); };

await cdp("Runtime.enable"); await cdp("Log.enable"); await cdp("Page.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
// Apps Script simulado: o modo vem de localStorage.qaModo (ok | rede | token)
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `
  window.__enviados = [];
  window.fetch = function (url, o) {
    var modo = localStorage.getItem("qaModo") || "ok";
    if (modo === "rede") return Promise.reject(new TypeError("Failed to fetch"));
    var c = JSON.parse(o.body); (window.__tokens = window.__tokens || []).push(c.token);
    var j = modo === "token" ? {ok:false, erro:"nao_autorizado"} : c.acao === "locais" ? {ok:true, locais:[["Centros","Sala Azul"],["Centros","Sala Verde"],["Domicílios","Porto"]]} : c.acao === "ping" ? {ok:true, folha:"Registos", registos: window.__enviados.length} : (window.__enviados.push(c.registo), {ok:true, id:c.registo.id});
    return new Promise(function (r) { setTimeout(function () { r(new Response(JSON.stringify(j), {headers: {"Content-Type": "application/json"}})); }, 250); });
  };` });

const URLF = `http://127.0.0.1:${PORTA}/sinais-vitais/index.html`;
const ir = async () => { await cdp("Page.navigate", { url: URLF }); await pausa(900); await ev("document.fonts.ready.then(()=>1)"); };
const resultados = []; const verif = (nome, cond, det = "") => { resultados.push([cond ? "OK " : "FALHA", nome, det]); };

// helpers para preencher como um utilizador
const escreve = (id, v) => ev(`(function(){var e=document.getElementById(${JSON.stringify(id)}); e.focus(); e.value=${JSON.stringify(v)}; e.dispatchEvent(new Event("input",{bubbles:true})); e.dispatchEvent(new Event("change",{bubbles:true})); return 1})()`);
const escolhe = (name, value) => ev(`(function(){var e=document.querySelector('input[name="${name}"][value="${value}"]'); e.closest("label").click(); return e.checked})()`);
const clica = sel => ev(`(function(){document.querySelector(${JSON.stringify(sel)}).click(); return 1})()`);

// ---------- 1. Primeira abertura ----------
await ir();
await ev(`localStorage.clear(); sessionStorage.clear(); 1`); await ir();
await foto("01-inicio");
verif("Banner de ligação visível sem configuração", await ev(`!document.getElementById("banner").hidden`));
verif("Data/hora da avaliação preenchida", await ev(`/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$/.test(document.getElementById("avaliado_em").value)`));

// alvos de toque < 44 px (visíveis, interativos)
const pequenos = await ev(`(function(){var o=[];document.querySelectorAll('button,a,label.opt,.seg span,.pain span,input:not([type=radio]):not([type=checkbox]),textarea,.sw-toggle').forEach(function(e){var r=e.getBoundingClientRect(); if(!r.width||e.closest('[hidden]')||e.closest('dialog:not([open])'))return; var row=e.closest('.row,.tile,.tile-row'); var h=row&&e.matches('input,textarea')?row.getBoundingClientRect().height:r.height; if(h<44&&!e.matches('.sw-toggle')) o.push((e.id||e.className||e.tagName)+':'+Math.round(h));}); return o})()`);
verif("Alvos de toque ≥ 44 px", pequenos.length === 0, pequenos.join(", "));
const largura = await ev(`document.documentElement.scrollWidth`);
verif("Sem scroll horizontal a 390 px", largura <= 390, "scrollWidth=" + largura);

// ---------- 2. Rever vazio: validação ----------
await clica("#btnRever"); await pausa(500);
await foto("02-validacao");
const nErr = await ev(`document.querySelectorAll(".invalid").length`);
verif("Validação marca obrigatórios e pede uma medição", nErr >= 4, nErr + " campos");
verif("Navegação mostra secção com erro", await ev(`document.querySelector('.step[data-go="s-utente"]').dataset.state === "erro"`));

// ---------- 2b. Local ----------
verif("Validação pede o local", await ev(`!!document.querySelector('[data-f="local"].invalid')`));
await ev(`localStorage.setItem("hcsv.local", JSON.stringify({p:"VCC", l:"Local Teste"})); atualizar(); 1`);
verif("VCC escolhido: oferece a visita e trava sinais vitais", await ev(`!document.getElementById("btnVisita").hidden && validar().some(x => x.f === "local" && /VCC/.test(x.m))`));
await ev(`localStorage.removeItem("hcsv.local"); atualizar(); 1`);
verif("Fora do VCC, a visita não aparece", await ev(`document.getElementById("btnVisita").hidden`));
await clica("#btnLocal"); await pausa(400); await foto("02b-local");
await escreve("novoProj", "Centros"); await escreve("novoLoc", "Sala Azul"); await clica("#novoLocal"); await pausa(300);
verif("Local escolhido fica lembrado e limpa o erro", await ev(`JSON.parse(localStorage.getItem("hcsv.local")).l === "Sala Azul" && !document.querySelector('[data-f="local"].invalid') && !document.getElementById("dlgLocal").open`));

// ---------- 3. Preencher um caso realista ----------
await escreve("utente_nome", "Maria da Conceição Ferreira");
await escreve("utente_data_nasc", "1941-03-08");
await escreve("profissional", "Enf. Teste");
verif("Erros resolvidos desaparecem ao corrigir", await ev(`!document.querySelector('[data-f="utente_nome"]').classList.contains("invalid")`));
verif("Idade calculada", await ev(`document.getElementById("idade").textContent`) === "85 anos", await ev(`document.getElementById("idade").textContent`));
await escreve("ta_sist", "168"); await escreve("ta_diast", "94");
await escreve("fc", "88"); await escreve("fr", "18"); await escreve("spo2", "93"); await escreve("temperatura", "36,8");
await escolhe("dor", "4");
verif("TA 168/94 registada sem leitura", await ev(`(e => !e.dataset.n && e.textContent.trim() === "Registado")(document.querySelector('[data-st="ta"]'))`));
verif("SpO2 93 registada sem leitura", await ev(`!document.querySelector('[data-st="spo2"]').dataset.n`));
verif("Temperatura com vírgula aceite", (await ev(`document.querySelector('[data-st="temperatura"]').textContent`)).trim() === "Registado");
await escreve("glicemia", "62");
verif("Glicemia 62 → hipoglicemia mesmo sem momento", await ev(`document.querySelector('[data-st="glicemia"]').dataset.n`) === "al");
await escolhe("glicemia_momento", "Jejum"); await escolhe("glicemia_perfil", "Diabético sob insulinoterapia");
verif("Hipoglicemia em insulina sugere protocolo", (await ev(`document.querySelector('[data-st="glicemia"]').textContent`)).includes("protocolo"));
verif("Dor 4 lida como moderada", await ev(`(e => e.dataset.n === "at" && e.textContent.includes("moderada"))(document.querySelector('[data-st="dor"]'))`));
verif("TA, SpO2 e dor moderada não contam; a hipoglicemia conta", (await ev(`document.getElementById("bbS").textContent`)).includes("1 a sinalizar"));
await clica("#btnRever"); await pausa(500);
verif("Revisão destaca a hipoglicemia", (await ev(`document.querySelector(".alerts")?.textContent || ""`)).includes("hipoglicemia"));
await ev(`document.getElementById("dlgRever").close(); 1`);
await escreve("glicemia", "142");
verif("Glicemia 142 registada sem leitura", (await ev(`document.querySelector('[data-st="glicemia"]').textContent`)).trim() === "Registado");
for (const [n, v] of [["mo_hist", "25"], ["mo_diag", "15"], ["mo_apoio", "15"], ["mo_ev", "0"], ["mo_marcha", "10"], ["mo_mental", "0"]]) await escolhe(n, v);
verif("Morse total 65: categoria da escala, sem alerta", (await ev(`document.getElementById("morseTot").textContent`)).startsWith("65") && (await ev(`(e => !e.dataset.n && /alto risco/i.test(e.textContent))(document.querySelector('[data-st="morse"]'))`)));
// cronómetro
await clica("#swGo"); await pausa(1300); await clica("#swGo");
const tug = await ev(`document.getElementById("tug_segundos").value`);
verif("Cronómetro preenche o TUG", /^1,[2-4]$/.test(tug), tug);
for (const [v, n, t] of [["11,9", "ok", /sem risco/i], ["12", "at", /^risco de queda/i], ["14,9", "at", /^risco de queda/i], ["15", "al", /alto risco/i], ["30", "al", /dependente/i]]) {
  await escreve("tug_segundos", v);
  const lido = await ev(`(e => e.dataset.n + "|" + e.textContent.trim())(document.querySelector('[data-st="tug"]'))`);
  verif("TUG " + v + " s → " + n, lido.startsWith(n + "|") && t.test(lido.split("|")[1]), lido);
}
await escreve("tug_segundos", "17,4"); await foto("03-tug-alto-risco");
await escreve("tug_segundos", "14,2"); await escolhe("tug_auxiliar", "Bengala/canadiana");
verif("TUG 14,2 → risco de queda", await ev(`document.querySelector('[data-st="tug"]').dataset.n`) === "at");
await escreve("observacoes", "Medição após pequeno-almoço tardio? Confirmado jejum de 10 h.");
await ev(`window.scrollTo(0,0)`); await pausa(300);
await foto("03-preenchido-topo");
await foto("04-preenchido-pagina", true);

// dor: tocar de novo limpa
await ev(`(function(){var l=document.querySelector('input[name="dor"][value="4"]').closest("label"); l.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true})); l.click(); return 1})()`);
verif("Dor: segundo toque limpa", await ev(`!document.querySelector('input[name="dor"]:checked')`));
await escolhe("dor", "4");

// valores impossíveis
await escreve("fc", "400");
verif("FC 400 marcada como impossível", (await ev(`document.querySelector('[data-st="fc"]').textContent`)).includes("impossível"));
await escreve("fc", "88");

// ---------- 4. Rever e enviar sem configuração → fica pendente ----------
await clica("#btnRever"); await pausa(600);
await foto("05-rever");
verif("Folha de revisão aberta", await ev(`document.getElementById("dlgRever").open`));
verif("Revisão sinaliza só o TUG", await ev(`document.querySelectorAll(".alerts li").length === 1 && document.querySelector(".alerts li").textContent.startsWith("TUG 14,2")`));
await clica("#rvEnviar"); await pausa(500);
await foto("06-pendente-semcfg");
verif("Sem configuração: registo fica na fila", await ev(`JSON.parse(localStorage.getItem("hcsv.fila")).length`) === 1);
verif("Formulário limpo após guardar", await ev(`document.getElementById("utente_nome").value === "" && document.getElementById("profissional").value === "Enf. Teste"`));
verif("Profissional memorizado", await ev(`JSON.parse(localStorage.getItem("hcsv.cfg")).prof`) === "Enf. Teste");
await clica("#rvCfg"); await pausa(500);

// ---------- 5. Definições: token errado, depois certo ----------
await escreve("cfg_url", "https://script.google.com/macros/s/AKfycbTESTE123/exec");
await escreve("cfg_token", "codigo-errado");
await ev(`localStorage.setItem("qaModo","token"); 1`);
await clica("#cfgTestar"); await pausa(700);
verif("Token errado: mensagem clara", (await ev(`document.getElementById("cfgMsg").textContent`)).includes("código de acesso não foi aceite"));
await foto("07-definicoes-erro");
await ev(`localStorage.setItem("qaModo","ok"); 1`);
await escreve("cfg_token", "codigo-certo");
await clica("#cfgTestar"); await pausa(700);
verif("Teste de ligação OK", (await ev(`document.getElementById("cfgMsg").textContent`)).includes("Ligação confirmada"));
await clica("#cfgGuardar"); await pausa(900);
verif("Ao guardar, a fila pendente é enviada", await ev(`JSON.parse(localStorage.getItem("hcsv.fila")||"[]").length === 0 && window.__enviados.length === 1`));
verif("Banner escondido depois de configurar", await ev(`document.getElementById("banner").hidden`));
const reg = await ev(`window.__enviados[0]`);
verif("Registo enviado tem as colunas esperadas", reg && reg.morse_total === 65 && reg.temperatura === 36.8 && reg.glicemia === 142 && reg.tug_segundos === 14.2 && reg.dor === 4 && reg.mo_hist === 25 && /^TUG 14,2/.test(reg.alertas) && !reg.alertas.includes(";") && reg.ta_classe === "" && reg.dor_classe === "Dor moderada" && reg.tug_classe === "Risco de queda (12 a 14,9 s)" && /alto risco/i.test(reg.morse_classe), JSON.stringify(reg).slice(0, 200) + "…");

verif("Registo leva projeto, local e referência", reg.projeto === "Centros" && reg.local === "Sala Azul" && /^U-[0-9A-Z]{4,14}$/.test(reg.utente_ref), reg.utente_ref);

// ---------- 5b. Lista do local ----------
await ev(`(function(){var a=JSON.parse(localStorage.getItem("hcsv.utentes")); a[0].t-=864e5; a.push({ref:"U-VELHO1",nome:"Antigo Teste",dn:"1930-01-01",p:"Centros",l:"Sala Azul",t:Date.now()-31*864e5,v:{}}, {ref:"U-OUTRO1",nome:"Outra Sala Teste",dn:"1930-01-01",p:"Centros",l:"Sala Verde",t:Date.now(),v:{}}); localStorage.setItem("hcsv.utentes",JSON.stringify(a)); return 1})()`);
await ir();
verif("Ao abrir, com local lembrado, mostra a lista", await ev(`document.getElementById("dlgLista").open`));
await foto("05b-lista");
verif("Só aparece quem é do local; passados 30 dias sai", await ev(`document.querySelectorAll("#listaCorpo .ut").length === 1 && JSON.parse(localStorage.getItem("hcsv.utentes")).length === 2`));
await escreve("busca", "CONCEICAO"); verif("Pesquisa ignora acentos", await ev(`document.querySelectorAll("#listaCorpo .ut").length`) === 1);
await clica("#listaCorpo .ut"); await pausa(300);
verif("Escolher preenche nome e data e mostra o valor anterior", await ev(`document.getElementById("utente_nome").value === "Maria da Conceição Ferreira" && document.getElementById("utente_data_nasc").value === "1941-03-08" && document.querySelector('[data-st="ta"]').textContent.trim().startsWith("Antes: 168/94")`));
await foto("05c-anterior");
await ev(`window.confirm=()=>true; sessionStorage.clear(); 1`); await clica("#btnLocal"); await pausa(300);
verif("Locais da folha aparecem agrupados por projeto", await ev(`document.querySelectorAll("#locLista .ut").length === 3 && document.querySelectorAll("#locLista .sub-h").length === 2`));
await foto("05d-locais"); await ev(`document.getElementById("dlgLocal").close(); 1`);

// ---------- 6. Envio normal ----------
await escreve("utente_nome", "José Teste Silva"); await escreve("utente_data_nasc", "1950-01-01"); await escreve("spo2", "97");
await clica("#btnRever"); await pausa(500); await clica("#rvEnviar"); await pausa(900);
await foto("08-enviado");
verif("Envio com sucesso mostra «Registo enviado»", (await ev(`document.getElementById("rvCorpo").textContent`)).includes("Registo enviado"));
verif("Depois de enviar sugere o próximo por registar", (await ev(`document.getElementById("rvProx")?.textContent || ""`)).includes("Maria da Conceição"));
await clica("#rvNovo"); await pausa(400);

// ---------- 7. Sem rede ----------
await ev(`localStorage.setItem("qaModo","rede"); 1`);
await escreve("utente_nome", "Ana Teste Costa"); await escreve("utente_data_nasc", "1938-12-31"); await escreve("fc", "72");
await clica("#btnRever"); await pausa(500); await clica("#rvEnviar"); await pausa(900);
verif("Sem rede: fica guardado e o ícone da fila aparece", (await ev(`document.getElementById("rvCorpo").textContent`)).includes("Guardado neste telemóvel") && await ev(`!document.getElementById("btnFila").hidden`));
await clica("#rvNovo"); await pausa(300);
await ev(`window.scrollTo(0,0)`); await pausa(200);
await foto("09-fila-pendente");

// ---------- 8. Rascunho sobrevive a recarregar ----------
await ev(`localStorage.setItem("qaModo","rede"); 1`);
await escreve("utente_nome", "Rascunho Teste"); await escreve("fc", "61"); await pausa(500);
await ir();
verif("Rascunho recuperado após recarregar", await ev(`document.getElementById("utente_nome").value`) === "Rascunho Teste");

// ---------- 8b. Ligado de fábrica: zero configuração ----------
await ev(`localStorage.clear(); sessionStorage.clear(); localStorage.setItem("qaModo","ok"); 1`); await lembraLocal();
await cdp("Page.navigate", { url: URLF + "?fabrica=1" }); await pausa(900);
verif("Fábrica: sem banner de ligação", await ev(`document.getElementById("banner").hidden`));
await escreve("utente_nome", "Rui Teste Fábrica"); await escreve("utente_data_nasc", "1944-05-20"); await escreve("profissional", "Enf. Turno"); await escreve("fc", "70");
await clica("#btnRever"); await pausa(500);
verif("Fábrica: botão diz «Enviar registo»", (await ev(`document.getElementById("rvEnviar").textContent`)) === "Enviar registo");
await clica("#rvEnviar"); await pausa(900);
verif("Fábrica: envia sem configurar nada, com o código de fábrica", (await ev(`document.getElementById("rvCorpo").textContent`)).includes("Registo enviado") && (await ev(`window.__tokens.slice(-1)[0]`)) === "tokenDeFabrica1234567890");
await clica("#rvNovo"); await pausa(300);
await clica("#btnCfg"); await pausa(500);
verif("Fábrica: definições mostram «Ligada pela HC» e escondem o código", await ev(`!document.getElementById("cfgFabrica").hidden && document.getElementById("cfgTokRow").hidden`));
await foto("08b-fabrica-definicoes");
await clica("#cfgTestar"); await pausa(700);
verif("Fábrica: «Testar» usa a ligação de fábrica", (await ev(`document.getElementById("cfgMsg").textContent`)).includes("Ligação confirmada"));
await ev(`document.getElementById("dlgCfg").close(); 1`);
await clica("#btnCfg"); await pausa(300); await ev(`window.confirm=()=>true; 1`); await clica("#utApagar");
verif("Apagar a lista tira os utentes do telemóvel", await ev(`localStorage.getItem("hcsv.utentes") === null`));
await ev(`document.getElementById("dlgCfg").close(); 1`);
await ev(`localStorage.setItem("qaModo","rede"); 1`); await escreve("utente_nome", "Rascunho Teste"); await pausa(400);

// ---------- 9. Modo escuro e ecrã largo ----------
await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
await pausa(300);
await foto("10-escuro-topo");
await ev(`document.getElementById("s-quedas").scrollIntoView(); 1`); await pausa(400);
await foto("11-escuro-quedas");
await clica("#btnCfg"); await pausa(500); await foto("12-escuro-definicoes");
await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });

console.log("\n" + resultados.map(r => r.join("  ")).join("\n"));
console.log("\nErros de consola/CSP:", erros.length ? "\n  " + [...new Set(erros)].join("\n  ") : "nenhum");
console.log("Capturas em", OUT);
ws.close(); chr.kill(); srv.close();
process.exit(resultados.some(r => r[0] === "FALHA") || erros.length ? 1 : 0);
