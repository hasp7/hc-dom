// Testes do Code.gs. Uso: node testes/apps-script-teste.mjs
import { randomUUID } from "node:crypto";
import { ambiente } from "./apps-script-folha.mjs";
let falhas = 0; const verif = (n, c, d = "") => { if (!c) falhas++; console.log(c ? "OK   " : "FALHA", n, d); };
const reg = x => ({ id: randomUUID(), utente_nome: "Maria Teste Fictícia", utente_data_nasc: "1940-01-02", avaliado_em: "2026-12-01T10:00", profissional: "Enf. Teste", fc: 70, ...x });

const a = ambiente(), R = a.ss.getSheetByName("Registos"), L = a.ss.getSheetByName("Locais");
const col = n => R.d[0].indexOf(n);
verif("Cria Registos e Locais, com o ID na posição de sempre", R && L && col("ID do registo") === 41 && col("Projeto") === 42);
verif("Código de acesso errado é recusado", a.pede("ping", {}, "x".repeat(32)).erro === "nao_autorizado");
const r1 = reg({ projeto: "Domicílios", local: "Porto", utente_ref: "U-ABC123" });
verif("Regista com projeto, local e referência", a.pede("registar", { registo: r1 }).ok && R.d[1][42] === "Domicílios" && R.d[1][43] === "Porto" && R.d[1][44] === "U-ABC123");
verif("Repetir o mesmo ID não duplica", a.pede("registar", { registo: r1 }).duplicado === true && R.d.length === 2);
verif("Página antiga em cache, sem local, continua a registar", a.pede("registar", { registo: reg() }).ok && R.d.length === 3);
verif("Valor impossível é recusado", a.pede("registar", { registo: reg({ fc: 999 }) }).detalhe === "fc");
verif("Fórmula no nome fica como texto", a.pede("registar", { registo: reg({ utente_nome: "=HYPERLINK(1)" }) }).ok && R.d[3][3].startsWith("'="));
L.appendRow(["Domicílios", "Porto"]); L.appendRow(["", "sem projeto"]);
verif("Devolve só os locais completos", JSON.stringify(a.pede("locais").locais) === '[["Domicílios","Porto"]]');
const t2 = a.ctx.configurar();
verif("Voltar a correr configurar() mantém código e registos", t2 === a.token && R.d.length === 4 && R.d[1][42] === "Domicílios");
// ---------- Visita VCC ----------
const W = a.ss.getSheetByName("Visitas VCC"), D = a.ss.getSheetByName("Detalhe VCC"), w = (l, n) => W.d[l][W.d[0].indexOf(n)];
const vis = x => ({ id: randomUUID(), estado: "aberta", caso: "VCC-901", local: "Local Teste", auxiliar: "Auxiliar Teste", entrada: "2026-12-01T09:00", versao_form: "t", ...x });
const it = { hora: "10:00", n: 1, cartao: "Eliminação", pergunta: "Onde", resposta: "Sanita", codigo: "elim.o.sanita" };
const v1 = vis(), f1 = { ...v1, estado: "fechada", saida: "2026-12-01T13:05", resumo: { quedas: 0, cuid_ajudou: 5, ref: "FORJADA", estado: "X" }, itens: [it, { ...it, n: 2 }] };
verif("Entrada cria a visita V01, aberta", a.pede("visita", { visita: v1 }).ref === "VCC-901-V01" && w(1, "Estado") === "Aberta");
verif("Saída completa a mesma linha, com duração", a.pede("visita", { visita: f1 }).ok && W.d.length === 2 && w(1, "Estado") === "Fechada" && w(1, "Duração (min)") === 245 && w(1, "Cuidador · ajudou (1–6)") === 5);
verif("O resumo não altera referência nem estado", w(1, "Referência") === "VCC-901-V01");
verif("Detalhe: uma linha por resposta", D.d.length === 3 && D.d[1][7] === "elim.o.sanita");
verif("Repetir a saída não duplica nada", a.pede("visita", { visita: f1 }).duplicado === true && W.d.length === 2 && D.d.length === 3);
verif("Segunda visita do caso é V02; outro caso começa em V01", a.pede("visita", { visita: vis() }).ref === "VCC-901-V02" && a.pede("visita", { visita: vis({ caso: "VCC-902" }) }).ref === "VCC-902-V01");
verif("Saída sem entrada recebida cria a linha já fechada", a.pede("visita", { visita: { ...f1, id: randomUUID() } }).ref === "VCC-901-V03");
const v4 = vis(); a.pede("visita", { visita: v4 }); a.pede("visita", { visita: { ...v4, estado: "anulada", saida: "2026-12-01T09:02" } });
verif("Anulada fica marcada e a numeração segue", W.d.at(-1)[7] === "Anulada" && a.pede("visita", { visita: vis() }).ref === "VCC-901-V05");
verif("Caso real é recusado em modo de teste", a.pede("visita", { visita: vis({ caso: "VCC-012" }) }).detalhe === "caso");
verif("Saída antes da entrada é recusada", a.pede("visita", { visita: { ...f1, id: randomUUID(), saida: "2026-12-01T08:00" } }).detalhe === "saida");
verif("Fórmula numa resposta fica como texto", a.pede("visita", { visita: { ...f1, id: randomUUID(), itens: [{ ...it, resposta: "=1+1" }] } }).ok && D.d.at(-1)[6] === "'=1+1");
verif("Os sinais vitais não foram tocados", R.d.length === 4);

process.exit(falhas ? 1 : 0);
