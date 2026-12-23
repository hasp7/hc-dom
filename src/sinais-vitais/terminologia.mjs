// Gera terminologia-vcc.csv: um código local por resposta possível e a coluna SNOMED CT por preencher.
// Mantém o que já estiver preenchido. Uso: node src/sinais-vitais/terminologia.mjs
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path";
const D = path.dirname(new URL(import.meta.url).pathname), F = path.join(D, "terminologia-vcc.csv");
const c = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(D, "visita-modelo.js"), "utf-8"), c);
const antes = {}; if (fs.existsSync(F)) fs.readFileSync(F, "utf-8").trim().split("\n").slice(1).forEach(l => { const x = l.split(";"); antes[x[0]] = x.slice(4); });
const out = [];
for (const k of c.CARTOES) for (const q of k.q) {
  const base = k.id + "." + q.id;
  if (/[sxl]/.test(q.tipo)) q.op.forEach(o => out.push([base + "." + c.slug(o), k.nome, q.t, o])); else out.push([base, k.nome, q.t, { n: "número", r: "1 a 6", t: "texto livre" }[q.tipo]]);
}
if (new Set(out.map(x => x[0])).size !== out.length) throw new Error("códigos repetidos");
fs.writeFileSync(F, "codigo;cartao;pergunta;resposta;snomed_ct;validado_por\n" + out.map(x => [...x, ...(antes[x[0]] || ["", ""])].join(";")).join("\n") + "\n");
console.log(out.length + " códigos");
