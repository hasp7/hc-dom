// Corre o Code.gs fora da Google, com uma folha simulada em memória. Uso: node testes/apps-script-teste.mjs
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { randomUUID } from "node:crypto";
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const codigo = fs.readFileSync(path.join(RAIZ, "src/sinais-vitais/apps-script/Code.gs"), "utf-8");

function folha(nome) {
  const d = []; let colunas = 26;
  const s = { nome, d, getName: () => nome, getMaxColumns: () => colunas, getMaxRows: () => 1000, insertColumnsAfter: (_, n) => { colunas += n; }, setFrozenRows() {}, setFrozenColumns() {},
    getLastRow: () => d.length, appendRow: l => { d.push([...l]); },
    getRange(r, c, nr = 1, nc = 1) {
      if (c + nc - 1 > colunas) throw new Error("fora da folha: coluna " + (c + nc - 1));
      const g = { setValues(v) { v.forEach((l, i) => { d[r - 1 + i] = d[r - 1 + i] || []; l.forEach((x, j) => { d[r - 1 + i][c - 1 + j] = x; }); }); return g; },
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => d[r - 1 + i]?.[c - 1 + j] ?? "")),
        createTextFinder: t => ({ matchEntireCell: () => ({ findNext: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (String(d[r - 1 + i]?.[c - 1 + j]) === t) return { getRow: () => r + i }; return null; } }) }) };
      for (const m of ["setFontWeight", "setBackground", "setFontColor", "setWrap", "setNumberFormat"]) g[m] = () => g;
      return g; } };
  return s;
}
export function ambiente() {
  const fs_ = [], props = {}, cache = {};
  const ss = { getId: () => "x", setSpreadsheetTimeZone() {}, getSheets: () => fs_, getSheetByName: n => fs_.find(f => f.nome === n) || null, insertSheet: n => { const f = folha(n); fs_.push(f); return f; } };
  const ctx = vm.createContext({ console: { error: e => { ctx.__erro = e; }, warn() {} }, Logger: { log() {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss, getUi() { throw new Error("sem ui"); } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: randomUUID, formatDate: d => d.toISOString() },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: t => ({ setMimeType: () => t }) } });
  vm.runInContext(codigo, ctx);
  const token = ctx.configurar();
  return { ctx, ss, token, pede: (acao, extra = {}, tk = token) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ token: tk, acao, ...extra }) } })) };
}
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
/*VCC*/
process.exit(falhas ? 1 : 0);
