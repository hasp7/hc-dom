// QA da visita VCC com Playwright. A página fala com o Code.gs verdadeiro, corrido com uma folha simulada.
// Uso: node testes/visita-qa.mjs [pasta-de-capturas]   Nunca toca na folha real.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { createRequire } from "node:module";
import { ambiente } from "./apps-script-folha.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.resolve(process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "visita-"))); fs.mkdirSync(OUT, { recursive: true });
const g = ambiente();
const srv = http.createServer((q, r) => {
  let p = new URL(q.url, "http://x").pathname; if (p.endsWith("/")) p += "index.html";
  const f = path.join(RAIZ, p); if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  if (!f.endsWith(".html")) return fs.createReadStream(f).pipe(r);
  r.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  r.end(fs.readFileSync(f, "utf-8").replace(/var LIGACAO = \{[^;]*\};/, `var LIGACAO = {"url":"https://script.google.com/macros/s/TESTE/exec","token":"${g.token}"};`));
}).listen(0);
const URLV = `http://127.0.0.1:${srv.address().port}/sinais-vitais/`;
let falhas = 0; const verif = (n, c, d = "") => { if (!c) falhas++; console.log(c ? "OK   " : "FALHA", n, d); };

const b = await chromium.launch(), cx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-PT", hasTouch: true, serviceWorkers: "block" }), p = await cx.newPage();
let rede = true;
await cx.route("https://script.google.com/**", r => rede ? r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: g.ctx.doPost({ postData: { contents: r.request().postData() } }) }) : r.abort());
p.on("pageerror", e => verif("Sem erros de página", false, e.message)); p.on("dialog", d => d.accept());
const foto = n => p.screenshot({ path: path.join(OUT, n + ".png") });
const abre = id => p.click(`[data-ct="${id}"]`), op = (q, o) => p.click(`#ctCorpo [data-q="${q}"][data-op="${o}"]`), mais = q => p.click(`#ctCorpo [data-q="${q}"][data-passo="1"]`), guarda = () => p.click("#ctGuardar");
const texto = s => p.textContent(s), W = g.ss.getSheetByName("Visitas VCC"), D = g.ss.getSheetByName("Detalhe VCC"), w = (l, n) => W.d[l][W.d[0].indexOf(n)];

await p.goto(URLV); await p.click("#btnLocal"); await p.fill("#novoProj", "VCC"); await p.fill("#novoLoc", "Local Teste"); await p.click("#novoLocal"); await p.waitForURL("**/visita/");
verif("Escolher um local do VCC abre a visita", await p.isVisible("#btnIniciar"));
const fundo = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor), claro = await fundo();
await p.click("#btnTema"); const esc1 = await fundo();
verif("O botão passa a escuro", esc1 !== claro && await p.getAttribute("#btnTema", "aria-checked") === "true"); await foto("00-escuro-visita");
await p.goto(URLV + "?local=1"); await p.waitForSelector("#dlgLocal[open]"); await p.waitForTimeout(400); await p.focus("#novoLoc"); await foto("00-local-escuro"); await p.click("#dlgLocal .row >> nth=0"); verif("A escolha vale na outra página e depois de recarregar", await fundo() === esc1);
await p.keyboard.press("Escape"); await p.waitForTimeout(400); await foto("00-escuro-vitais");
await p.click("#btnTema"); verif("E volta a claro", await fundo() === claro);
await p.emulateMedia({ colorScheme: "dark" }); verif("A escolha manda sobre o telemóvel", await fundo() === claro);
await p.evaluate(() => localStorage.removeItem("hc-tema")); await p.goto(URLV + "visita/"); verif("Sem escolha, segue o telemóvel", await fundo() === esc1);
await p.emulateMedia({ colorScheme: "light" });
await p.goto(URLV + "?local=1"); await p.waitForSelector("#dlgLocal[open]"); await p.waitForTimeout(400); await p.focus("#novoLoc"); await foto("00-local-claro");
await p.goto(URLV + "visita/"); await p.fill("#caso", "012"); await p.fill("#aux", "Auxiliar Teste"); await p.click("#btnIniciar");
verif("Caso real é travado em modo de teste", (await texto("#iniMsg")).includes("fictícios")); await foto("01-inicio");
await p.fill("#caso", "901"); await p.click("#btnIniciar"); await p.waitForFunction(() => /VCC-901-V01/.test(document.querySelector("#sub").textContent));
verif("A entrada chega logo à folha", W.d.length === 2 && w(1, "Estado") === "Aberta");

await p.click("#btnFechar"); const f = await texto("#bbS");
verif("Fechar sem os obrigatórios diz o que falta", ["quem te recebeu", "quedas", "como estava", "quem ficou"].every(x => f.includes(x)), f);
await abre("entrada"); await op("c", "Cuidador"); await op("p", "Sim, há novidades"); await p.fill('#ctCorpo [data-q="n"]', "Dormiu mal"); await guarda();
await abre("queda"); await op("q", "Sim"); await mais("n"); await mais("n"); await op("p", "Não"); await op("s", "Sem sinais"); await op("s", "Dor");
verif("«Sem sinais» sai quando se marca um sinal", await p.getAttribute('[data-q="s"][data-op="Sem sinais"]', "aria-pressed") === "false");
verif("Queda não vista manda ligar ao Enfermeiro", (await texto(".liga")).includes("Enfermeiro de Referência durante a visita"));
await op("s", "Deformidade"); verif("Queda com deformidade manda ligar 112", (await texto(".liga")).includes("112 agora")); await op("s", "Deformidade");
await foto("02-queda"); await guarda();
await abre("elim"); await op("o", "Sanita"); await op("t", "Urina"); await op("uq", "Habitual"); await op("t", "Fezes");
verif("Trocar para fezes tira as perguntas da urina", await p.locator('[data-q="uq"]').count() === 0); await op("fc", "Moles"); await guarda();
await abre("elim"); await op("o", "Fralda"); await op("t", "Urina"); await guarda();
verif("Segundo registo mostra ×2", (await texto('[data-ct="elim"]')).includes("×2"));
await abre("marcha"); await op("t", "Andou em casa"); await p.fill("#ctCorpo textarea", "x".repeat(200)); verif("Descrição pára nos 80 caracteres", (await texto("#ctCorpo textarea + small")) === "80 de 80"); await guarda();

await abre("ctempo"); await op("o", "Saiu de casa"); await op("p", "Compras");
verif("A barra começa por responder", (await texto(".barra output")) === "–"); await foto("03-barra-vazia");
const cx1 = await p.locator('.barra input').boundingBox(); await p.mouse.click(cx1.x + 14, cx1.y + cx1.height / 2);
await p.waitForTimeout(60); verif("Tocar no 1 conta como resposta 1", (await texto(".barra output")) === "1");
await p.focus(".barra input"); for (let i = 0; i < 4; i++) await p.keyboard.press("ArrowRight");
verif("A barra vai de 1 a 6, sem meio", (await texto(".barra output")) === "5" && await p.getAttribute(".barra input", "max") === "6"); await foto("04-barra"); await guarda();
await abre("csente"); await op("h", "Mal"); await op("w", "Muita"); verif("Cuidador em dificuldade: contar no próprio dia", (await texto(".liga")).includes("Conta hoje"));
const larg = await p.evaluate(() => [document.documentElement.scrollWidth, ...[...document.querySelectorAll(".lk button")].map(x => x.scrollWidth - x.clientWidth)]); verif("Nada transborda a 390 px", larg[0] <= 390 && larg.slice(1).every(x => x <= 0), larg.join()); await foto("05-sente"); await guarda();
await abre("bem"); await op("b", "Como habitual"); await guarda();
await p.reload(); verif("Recarregar mantém a visita", (await texto("#titulo")) === "VCC-901" && (await texto('[data-ct="elim"]')).includes("×2"));
await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: path.join(OUT, "06-visita.png"), fullPage: true });
await abre("saida"); await op("c", "Ninguém"); verif("Ninguém em casa: não sair", (await texto(".liga")).includes("Não saias")); await foto("07-saida");
await op("c", "Cuidador"); await op("p", "Sim"); verif("Havendo motivo, pergunta se ligou ao Enfermeiro", await p.locator('[data-q="e"]').count() > 0); await guarda();
await p.click("#btnFechar"); verif("Sem dizer se ligou, não fecha", (await texto("#bbS")).includes("quem ficou"));
await abre("saida"); await op("e", "Sim"); await p.fill('#ctCorpo [data-q="i"]', "Vigiar"); await guarda();

rede = false; await p.click("#btnFechar"); await p.waitForFunction(() => /Sem rede/.test(document.querySelector("#fimMsg").textContent));
verif("Sem rede fica na fila", await p.evaluate(() => JSON.parse(localStorage.getItem("hcsv.visitas")).length) === 1 && w(1, "Estado") === "Aberta"); await foto("08-fim");
rede = true; await p.click("#dlgFim .btn"); await p.click("#btnFila"); await p.waitForFunction(() => !localStorage.getItem("hcsv.visitas"));
verif("Com rede, a saída completa a linha", W.d.length === 2 && w(1, "Estado") === "Fechada" && w(1, "Quedas desde a última visita") === 2 && w(1, "Cuidador · ajudou (1–6)") === 5 && w(1, "Ligou ao Enfermeiro") === "Sim" && w(1, "A comunicar").includes("Durante a visita: Queda"), w(1, "A comunicar"));
const cod = new Set(fs.readFileSync(path.join(RAIZ, "src/sinais-vitais/terminologia-vcc.csv"), "utf-8").split("\n").map(l => l.split(";")[0]));
verif("Todas as respostas têm código na terminologia", D.d.length > 15 && D.d.slice(1).every(l => cod.has(l[7])), (D.d.length - 1) + " respostas");
verif("A urina apagada não chega à folha", !D.d.some(l => l[7] === "elim.uq.habitual"));
verif("Nada da visita fica no telemóvel", await p.evaluate(() => !localStorage.getItem("hcsv.visita") && !JSON.stringify(localStorage).includes("Dormiu mal")));
await p.fill("#caso", "902"); await p.click("#btnIniciar"); await p.click("#btnAnular"); await p.waitForFunction(() => !localStorage.getItem("hcsv.visitas"));
verif("Anular deixa a visita marcada", W.d.at(-1)[7] === "Anulada");
await p.goto(URLV); await p.waitForURL("**/visita/"); verif("Com o VCC lembrado, abre logo na visita", true);
await p.click("#btnLocal"); await p.waitForSelector("#dlgLocal[open]"); verif("«Mudar» volta à escolha do local", true);
verif("O nome da aplicação é Rounds Go", (await p.title()).endsWith("Rounds Go") && await p.isVisible(".app-nome")); await p.keyboard.press("Escape"); await foto("09-vitais"); verif("O título do ecrã é Registo", (await texto(".hero h1")) === "Registo");
await b.close(); srv.close(); console.log("Capturas em", OUT); process.exit(falhas ? 1 : 0);
