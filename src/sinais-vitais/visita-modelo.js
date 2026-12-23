/* Modelo da visita da Auxiliar no VCC: cartões, perguntas e níveis de escalada.
   Usado pela página e por terminologia.mjs, que gera a lista de códigos.
   tipo: s uma opção · x várias · n contador · l escala de 5 · r barra de 1 a 6 · t texto curto
   O código de cada resposta é cartao.pergunta.opcao, tirado do texto: mudar o texto muda o código. */
var FASES = [
  ["chegada", "Ao chegar", ""],
  ["antes", "Desde a última visita", "contado pela família"],
  ["durante", "Durante a visita", ""],
  ["cuidador", "O cuidador", "nas palavras dele ou dela"],
  ["fecho", "Antes de fechar o registo", ""]
];
function nd(v) { return !!v && v !== "Prefere não dizer" && v !== "Ninguém sabe"; }
function tem(a, k, re) { return [].concat(a[k] || []).some(function (x) { return re.test(x); }); }
function caiu(a) { return a.q === "Sim"; }
function urina(a) { return tem(a, "t", /^Urina/); }
function fezes(a) { return tem(a, "t", /ezes/); }

var CARTOES = [
  {id: "entrada", nome: "Quem te recebeu", fase: "chegada", obrig: ["c", "p"], q: [
    {id: "c", t: "Quem está em casa com a pessoa?", tipo: "s", op: ["Cuidador", "Outra pessoa", "Ninguém"]},
    {id: "p", t: "Passaram-te informação?", tipo: "s", op: ["Sim, há novidades", "Sim, sem novidades", "Não"], se: function (a) { return a.c && a.c !== "Ninguém"; }},
    {id: "n", t: "Novidades", tipo: "t", max: 160, se: function (a) { return a.p === "Sim, há novidades"; }}]},

  {id: "queda", nome: "Quedas", fase: "antes", obrig: ["q"], q: [
    {id: "q", t: "Caiu desde a última visita?", tipo: "s", op: ["Não", "Sim", "Ninguém sabe"]},
    {id: "n", t: "Quantas vezes", tipo: "n", min: 1, max: 9, passo: 1, ini: 1, un: ["vez", "vezes"], se: caiu},
    {id: "p", t: "Alguém viu a queda?", tipo: "s", op: ["Sim", "Não"], se: caiu, pre: "Presenciada: "},
    {id: "l", t: "Onde", tipo: "s", op: ["Quarto", "Casa de banho", "Cozinha", "Outra divisão", "Rua"], se: caiu},
    {id: "s", t: "Sinais da queda", tipo: "x", op: ["Sem sinais", "Dor", "Dor intensa", "Nódoa negra", "Ferida", "Bateu com a cabeça", "Desmaiou", "Não se consegue mexer", "Deformidade", "Anda pior"], se: caiu},
    {id: "u", t: "Foi a uma unidade de saúde?", tipo: "s", op: ["Não", "112 em casa", "Urgência", "Centro de saúde"], se: caiu, pre: "Assistência: "}]},
  {id: "sono", nome: "Sono da pessoa cuidada", fase: "antes", q: [
    {id: "f", t: "Quem contou", tipo: "s", op: ["Familiar", "A própria pessoa", "Ninguém sabe"], pre: "Contou: "},
    {id: "h", t: "Horas que dormiu", tipo: "n", min: 0, max: 14, passo: 0.5, ini: 7, un: ["h", "h"], se: function (a) { return nd(a.f); }},
    {id: "c", t: "Como dormiu", tipo: "s", op: ["Seguido", "Acordou 1 ou 2 vezes", "Acordou muitas vezes"], se: function (a) { return nd(a.f); }},
    {id: "a", t: "Agitação", tipo: "s", op: ["Nenhuma", "Alguma", "Muita"], se: function (a) { return nd(a.f); }, pre: "Agitação: "}]},

  {id: "elim", nome: "Eliminação", fase: "durante", varios: true, q: [
    {id: "o", t: "Onde", tipo: "s", op: ["Sanita", "Cadeira sanitária", "Arrastadeira", "Urinol", "Fralda"]},
    {id: "t", t: "O quê", tipo: "s", op: ["Urina", "Fezes", "Urina e fezes", "Nada"]},
    {id: "uq", t: "Urina: quantidade", tipo: "s", op: ["Pouca", "Habitual", "Muita"], se: urina, pre: "Urina: "},
    {id: "uc", t: "Urina: aspeto", tipo: "s", op: ["Clara", "Escura", "Turva", "Com sangue"], se: urina, pre: "Aspeto: "},
    {id: "fc", t: "Fezes: consistência", tipo: "s", op: ["Duras", "Moldadas", "Moles", "Líquidas"], se: fezes, pre: "Fezes: "},
    {id: "fs", t: "Fezes: aspeto", tipo: "s", op: ["Habitual", "Muito escuras", "Com sangue"], se: fezes, pre: "Aspeto: "}]},
  {id: "pos", nome: "Posicionamento", fase: "durante", varios: true, q: [
    {id: "p", t: "Ficou em que posição", tipo: "s", op: ["De costas", "Lado direito", "Lado esquerdo", "Semissentado na cama", "Sentado na cama", "Sentado na cadeira", "De barriga para baixo"]},
    {id: "s", t: "Pele à vista", tipo: "s", op: ["Sem alterações", "Vermelhidão nova", "Ferida nova", "Alteração já conhecida", "Não vi"], pre: "Pele: "},
    {id: "h", t: "Pele ou roupa húmida?", tipo: "s", op: ["Não", "Um pouco", "Muito"], pre: "Húmida: "}]},
  {id: "alim", nome: "Alimentação", fase: "durante", varios: true, q: [
    {id: "r", t: "Refeição", tipo: "s", op: ["Pequeno-almoço", "Almoço", "Lanche", "Só líquidos"]},
    {id: "q", t: "Quanto comeu", tipo: "s", op: ["Tudo", "Mais de metade", "Metade", "Menos de metade", "Nada"], se: function (a) { return a.r && a.r !== "Só líquidos"; }, pre: "Comeu: "},
    {id: "c", t: "Copos de líquido", tipo: "n", min: 0, max: 8, passo: 1, ini: 1, un: ["copo", "copos"]},
    {id: "j", t: "Ajuda", tipo: "s", op: ["Comeu sozinha", "Com ajuda", "Dada à boca"]},
    {id: "d", t: "Ao engolir", tipo: "x", op: ["Sem dificuldade", "Tossiu", "Engasgou-se", "Voz molhada", "Restos na boca", "Demorou muito"], pre: "Ao engolir: "}]},
  {id: "marcha", nome: "Marcha e transferências", fase: "durante", varios: true, q: [
    {id: "t", t: "O quê", tipo: "s", op: ["Cama para cadeira", "Cadeira para cama", "Andou em casa", "Andou na rua"]},
    {id: "a", t: "Ajuda", tipo: "s", op: ["Sozinha", "Com apoio de marcha", "Ajuda de 1 pessoa"]},
    {id: "n", t: "Descrição", tipo: "t", max: 80}]},
  {id: "hig", nome: "Higiene e vestir", fase: "durante", q: [
    {id: "x", t: "O que fizeste", tipo: "x", op: ["Boca", "Cara e mãos", "Higiene íntima", "Creme na pele", "Vestir", "Despir"]}]},
  {id: "est", nome: "Companhia e estímulo", fase: "durante", q: [
    {id: "x", t: "O que fizeram", tipo: "x", op: ["Conversa", "Leitura", "Música", "Jogo ou memória", "Movimento", "Orientação no dia"]},
    {id: "n", t: "Descrição", tipo: "t", max: 80}]},
  {id: "oco", nome: "Ocorrência", fase: "durante", varios: true, q: [
    {id: "t", t: "Tipo", tipo: "s", op: ["Recusa que se resolveu", "Recusa que continua", "Pedido de ajuda com medicação", "Risco em casa", "Pedido fora do serviço", "Agressão ou ameaça", "Outra"]},
    {id: "n", t: "O que observaste (factos)", tipo: "t", max: 160}]},

  {id: "cnoite", nome: "A noite do cuidador", fase: "cuidador", q: [
    {id: "d", t: "Conseguiu dormir?", tipo: "s", op: ["Sim", "Mais ou menos", "Não", "Prefere não dizer"], pre: "Dormiu: "},
    {id: "w", t: "Levantou-se para cuidar?", tipo: "s", op: ["Não", "1 ou 2 vezes", "3 ou mais vezes"], se: function (a) { return nd(a.d); }, pre: "Levantou-se: "}]},
  {id: "ctempo", nome: "O tempo durante a visita", fase: "cuidador", q: [
    {id: "o", t: "O que fez neste tempo", tipo: "x", op: ["Saiu de casa", "Descansou", "Tratou da casa", "Trabalhou", "Ficou connosco", "Prefere não dizer"]},
    {id: "p", t: "Saiu para quê, se quiser partilhar", tipo: "x", op: ["Compras", "Assuntos a tratar", "Consulta ou exame", "Passeio ou exercício", "Família ou amigos", "Cuidar de si", "Prefere não dizer"], se: function (a) { return tem(a, "o", /^Saiu/); }, pre: "Para: "},
    {id: "v", t: "Este tempo ajudou?", tipo: "r", min: 1, max: 6, pontas: ["Nada", "Muito"], pre: "Ajudou: "}]},
  {id: "csente", nome: "Como se sente", fase: "cuidador", nota: "Lê as opções em voz alta e marca a resposta que ouvires.", q: [
    {id: "h", t: "Hoje, como se sente?", tipo: "l", op: ["Muito mal", "Mal", "Razoável", "Bem", "Muito bem"], se: function (a) { return !a.r; }, pre: "Sente-se: "},
    {id: "w", t: "Hoje, que preocupação sente?", tipo: "l", op: ["Nenhuma", "Pouca", "Alguma", "Bastante", "Muita"], se: function (a) { return !a.r; }, pre: "Preocupação: "},
    {id: "r", t: "Não respondeu", tipo: "s", op: ["Prefere não dizer"], se: function (a) { return !a.h && !a.w; }}]},

  {id: "bem", nome: "Como estava a pessoa cuidada", fase: "fecho", obrig: ["b"], q: [
    {id: "b", t: "Comparando com o habitual", tipo: "s", op: ["Melhor", "Como habitual", "Pior"]},
    {id: "m", t: "O que mudou", tipo: "x", op: ["Mais sonolenta", "Mais confusa", "Mais agitada", "Mais fraca", "Comeu menos", "Dor nova", "Parece ter febre"], se: function (a) { return a.b === "Pior"; }}]},
  {id: "saida", nome: "Quem ficou com a pessoa", fase: "fecho", obrig: ["c", "p", "e"], q: [
    {id: "c", t: "Quem fica em casa quando sais?", tipo: "s", op: ["Cuidador", "Outra pessoa", "Ninguém"]},
    {id: "p", t: "Passaste a informação da visita?", tipo: "s", op: ["Sim", "Não"], se: function (a) { return a.c && a.c !== "Ninguém"; }, pre: "Informação passada: "},
    {id: "n", t: "Porque não?", tipo: "s", op: ["Não quis ouvir agora", "Prefere telefone", "Não era a pessoa certa"], se: function (a) { return a.p === "Não"; }},
    {id: "e", t: "Ligaste ao Enfermeiro de Referência?", tipo: "s", op: ["Sim", "Não atendeu"], se: function (a, v) { return precisaLigar(a, v); }, pre: "Enfermeiro: "},
    {id: "i", t: "Indicação que recebeste", tipo: "t", max: 160, se: function (a, v) { return precisaLigar(a, v) && a.e === "Sim"; }}]}
];
var CARTAO = {}; CARTOES.forEach(function (c) { CARTAO[c.id] = c; });

/* Níveis: 3 = 112 · 2 = Enfermeiro durante a visita · 1 = no próprio dia.
   Na dúvida, o mais elevado. Devolve [nível, motivo] ou null. */
function escalada(id, a) {
  if (id === "queda" && caiu(a)) {
    var visto = a.u && a.u !== "Não";
    if (tem(a, "s", /intensa|Desmaiou|mexer|Deformidade/)) return visto ? [2, "Queda com sinais de gravidade"] : [3, "Queda com sinais de gravidade"];
    return [visto && !tem(a, "s", /cabeça/) ? 1 : 2, "Queda"];
  }
  if (id === "oco" && a.t) return a.t === "Agressão ou ameaça" ? [3, "Agressão ou ameaça"] : /continua|medicação/.test(a.t) ? [2, a.t] : [1, "Ocorrência"];
  if (id === "bem" && a.b === "Pior") return [2, "Pessoa pior do que o habitual"];
  if (id === "alim" && tem(a, "d", /Engasgou/)) return [2, "Engasgou-se"];
  if (id === "alim" && a.q === "Nada") return [2, "Não comeu"];
  if (id === "pos" && /nova/.test(a.s || "")) return [2, a.s];
  if (id === "elim" && (/sangue/.test(a.uc || "") || /sangue|escuras/.test(a.fs || ""))) return [2, "Alteração na urina ou nas fezes"];
  if (id === "csente" && (a.h === "Muito mal" || a.w === "Muita")) return [1, "Cuidador em dificuldade"];
  if (id === "saida" && a.c === "Ninguém") return [2, "Ninguém para ficar com a pessoa"];
  return null;
}
function motivos(v) {
  var out = [];
  CARTOES.forEach(function (c) { (v.ev[c.id] || []).forEach(function (e) { var x = escalada(c.id, e.a); if (x && !out.some(function (o) { return o[1] === x[1]; })) out.push(x); }); });
  return out.sort(function (x, y) { return y[0] - x[0]; });
}
function precisaLigar(a, v) { return a.c === "Ninguém" || !!v && motivos(v).some(function (m) { return m[0] >= 2 && !/^Ninguém/.test(m[1]); }); }
function visiveis(id, a, v) { return CARTAO[id].q.filter(function (q) { return !q.se || q.se(a, v); }); }
function cheia(x) { return x !== null && x !== undefined && x !== "" && !(Array.isArray(x) && !x.length); }
function completo(id, a, v) { var c = CARTAO[id]; return visiveis(id, a, v).every(function (q) { return !c.obrig || c.obrig.indexOf(q.id) < 0 || cheia(a[q.id]); }); }
function slug(s) { return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""); }
function valor(q, x) {
  if (Array.isArray(x)) return x.join(", ");
  if (q.tipo === "n") return String(x).replace(".", ",") + " " + (x === 1 ? q.un[0] : q.un[1]);
  if (q.tipo === "r") return x + " de " + q.max;
  return String(x);
}
function resumir(id, a, v) {
  return visiveis(id, a, v).filter(function (q) { return cheia(a[q.id]); }).map(function (q) { var x = valor(q, a[q.id]); return q.pre ? q.pre + x.charAt(0).toLowerCase() + x.slice(1) : x; }).join(" · ");
}
/* Uma linha por resposta, para a folha «Detalhe VCC» */
function linhas(v) {
  var out = [];
  CARTOES.forEach(function (c) { (v.ev[c.id] || []).forEach(function (e, i) {
    visiveis(c.id, e.a, v).forEach(function (q) {
      if (!cheia(e.a[q.id])) return;
      [].concat(e.a[q.id]).forEach(function (x) {
        out.push({hora: e.h, n: i + 1, cartao: c.nome, pergunta: q.t, resposta: String(x), codigo: c.id + "." + q.id + (/[sxl]/.test(q.tipo) ? "." + slug(x) : "")});
      });
    });
  }); });
  return out;
}
