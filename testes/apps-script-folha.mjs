// Corre o Code.gs fora da Google, com uma folha simulada em memória. Usado pelos testes do recetor e da visita.
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { randomUUID } from "node:crypto";
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const codigo = fs.readFileSync(path.join(RAIZ, "src/sinais-vitais/apps-script/Code.gs"), "utf-8");

function folha(nome) {
  const d = []; let colunas = 26;
  const s = { nome, d, getName: () => nome, getMaxColumns: () => colunas, getMaxRows: () => 1000, insertRowsAfter() {}, insertColumnsAfter: (_, n) => { colunas += n; }, setFrozenRows() {}, setFrozenColumns() {},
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
