/**
 * HC Healthcare & Innovation — recetor do formulário de sinais vitais, glicemia e risco de queda.
 * Formulário: https://hasp7.github.io/hc-dom/sinais-vitais/
 *
 * Instalação (resumo; passo a passo no README do hc-dom, secção «Registo de sinais vitais»):
 *   1. Criar uma Google Sheet nova, numa conta com acesso restrito. Extensões > Apps Script.
 *   2. Colar este ficheiro em Code.gs (e o appsscript.json, se mostrares o manifesto).
 *   3. Executar a função configurar() uma vez e autorizar. O código de acesso aparece no registo
 *      de execução e numa caixa na folha.
 *   4. Implementar > Nova implementação > App da Web. Executar como: Eu. Quem tem acesso: Qualquer pessoa.
 *   5. No formulário (Definições): colar o URL /exec e o código de acesso.
 *
 * Segurança: o endpoint é público por necessidade (o formulário não faz login Google). O código de
 * acesso vai embebido no formulário (ligado de fábrica), por isso trava escrita casual, não um
 * atacante: por isso há validação de valores, limite de envios e nenhum registo devolvido (só os nomes da folha «Locais»). Se aparecerem
 * linhas estranhas: novoCodigoDeAcesso(), atualizar ligacao.json no hc-dom e voltar a gerar a página.
 * A folha não deve ser partilhada para além de quem precisa de ver os registos.
 */

var VERSAO = '1.4.0';
var NOME_FOLHA = 'Registos';
var NOME_LOCAIS = 'Locais'; // projeto | local: a lista que os telemóveis mostram. Só nomes de sítios, nunca de pessoas.

var NOME_VISITAS = 'Visitas VCC';
var NOME_DETALHE = 'Detalhe VCC';

/* VCC: enquanto não houver autorização escrita do responsável pelos dados para usar a Google, só entram casos fictícios (VCC-900 a VCC-999). Mudar aqui e em SO_TESTE na página da visita. */
var VCC_SO_TESTE = true;

/* O formulário vem ligado de fábrica, por isso o código de acesso está no HTML público. Estes
   limites travam quem o use para encher a folha; ajustar se a equipa crescer. */
var LIMITE_POR_MINUTO = 20;
var LIMITE_POR_6_HORAS = 400;

/* [chave no registo, cabeçalho na folha, tipo] — tipo: t texto, n número, d data, dh data e hora, s carimbo do servidor */
var COLUNAS = [
  ['registado_em', 'Registado em', 's'],
  ['avaliado_em', 'Avaliado em', 'dh'],
  ['profissional', 'Profissional', 't'],
  ['utente_nome', 'Utente', 't'],
  ['utente_data_nasc', 'Data de nascimento', 'd'],
  ['idade', 'Idade', 'n'],
  ['ta_sist', 'TA sistólica (mmHg)', 'n'],
  ['ta_diast', 'TA diastólica (mmHg)', 'n'],
  ['ta_classe', 'TA · leitura', 't'],
  ['fc', 'FC (bpm)', 'n'],
  ['fc_classe', 'FC · leitura', 't'],
  ['fr', 'FR (cpm)', 'n'],
  ['fr_classe', 'FR · leitura', 't'],
  ['spo2', 'SpO2 (%)', 'n'],
  ['spo2_classe', 'SpO2 · leitura', 't'],
  ['o2_suplementar', 'O2 suplementar', 't'],
  ['o2_lmin', 'O2 (L/min)', 'n'],
  ['temperatura', 'Temperatura (°C)', 'n'],
  ['temperatura_classe', 'Temperatura · leitura', 't'],
  ['dor', 'Dor (0–10)', 'n'],
  ['dor_classe', 'Dor · leitura', 't'],
  ['glicemia', 'Glicemia (mg/dL)', 'n'],
  ['glicemia_momento', 'Glicemia · momento', 't'],
  ['glicemia_perfil', 'Glicemia · perfil', 't'],
  ['glicemia_classe', 'Glicemia · leitura', 't'],
  ['mo_hist', 'Morse · historial de quedas', 'n'],
  ['mo_diag', 'Morse · diagnóstico secundário', 'n'],
  ['mo_apoio', 'Morse · ajuda para caminhar', 'n'],
  ['mo_ev', 'Morse · terapia IV', 'n'],
  ['mo_marcha', 'Morse · postura/marcha', 'n'],
  ['mo_mental', 'Morse · estado mental', 'n'],
  ['morse_total', 'Morse · total', 'n'],
  ['morse_classe', 'Morse · leitura', 't'],
  ['tug_segundos', 'TUG (s)', 'n'],
  ['tug_auxiliar', 'TUG · auxiliar de marcha', 't'],
  ['tug_nao_realizado', 'TUG não realizado', 't'],
  ['tug_motivo', 'TUG · motivo', 't'],
  ['tug_classe', 'TUG · leitura', 't'],
  ['alertas', 'A sinalizar', 't'],
  ['observacoes', 'Observações', 't'],
  ['versao_form', 'Versão do formulário', 't'],
  ['id', 'ID do registo', 't'],
  /* Colunas novas entram sempre no fim, para não desalinhar os registos antigos. */
  ['projeto', 'Projeto', 't'],
  ['local', 'Local', 't'],
  ['utente_ref', 'Referência do utente', 't']
];

var COLUNAS_LOCAIS = [['projeto', 'Projeto', 't'], ['local', 'Local', 't']];

/* Uma linha por visita. */
var COLUNAS_VISITAS = [
  ['ref', 'Referência', 't'],
  ['caso', 'Caso', 't'],
  ['local', 'Local', 't'],
  ['auxiliar', 'Auxiliar', 't'],
  ['entrada', 'Entrada', 'dh'],
  ['saida', 'Saída', 'dh'],
  ['duracao_min', 'Duração (min)', 'n'],
  ['estado', 'Estado', 't'],
  ['recebido_por', 'Quem recebeu', 't'],
  ['info_inicio', 'Informação à chegada', 't'],
  ['ficou_com', 'Quem ficou com a pessoa', 't'],
  ['info_fim', 'Informação passada à saída', 't'],
  ['quedas', 'Quedas desde a última visita', 'n'],
  ['estado_pessoa', 'Pessoa, face ao habitual', 't'],
  ['cuid_dormiu', 'Cuidador · dormiu', 't'],
  ['cuid_tempo', 'Cuidador · tempo da visita', 't'],
  ['cuid_ajudou', 'Cuidador · ajudou (1–6)', 'n'],
  ['cuid_sente', 'Cuidador · como se sente', 't'],
  ['cuid_preocupacao', 'Cuidador · preocupação', 't'],
  ['n_eliminacao', 'N.º eliminações', 'n'],
  ['n_posicionamento', 'N.º posicionamentos', 'n'],
  ['n_alimentacao', 'N.º refeições', 'n'],
  ['contactar', 'A comunicar', 't'],
  ['enfermeiro', 'Ligou ao Enfermeiro', 't'],
  ['indicacao', 'Indicação recebida', 't'],
  ['aberta_em', 'Entrada recebida em', 's'],
  ['fechada_em', 'Saída recebida em', 's'],
  ['versao_form', 'Versão do formulário', 't'],
  ['id', 'ID da visita', 't']
];
/* Uma linha por resposta. O código liga à lista terminologia-vcc.csv (hc-dom), onde se faz o mapa para SNOMED CT. */
var COLUNAS_DETALHE = [
  ['ref', 'Referência', 't'], ['caso', 'Caso', 't'], ['hora', 'Hora', 't'], ['cartao', 'Cartão', 't'], ['n', 'N.º', 'n'],
  ['pergunta', 'Pergunta', 't'], ['resposta', 'Resposta', 't'], ['codigo', 'Código', 't'], ['id', 'ID da visita', 't']
];

/* Limites de plausibilidade, iguais aos do formulário. */
var LIMITES = {
  idade: [0, 130], ta_sist: [40, 300], ta_diast: [20, 200], fc: [20, 250], fr: [4, 70], spo2: [50, 100],
  o2_lmin: [0.5, 15], temperatura: [30, 44], dor: [0, 10], glicemia: [10, 700], tug_segundos: [1, 300],
  mo_hist: [0, 25], mo_diag: [0, 15], mo_apoio: [0, 30], mo_ev: [0, 20], mo_marcha: [0, 20], mo_mental: [0, 15], morse_total: [0, 125]
};

/* ---------------------------------------------------------------- instalação */

/** Executar uma vez, a partir do editor, e outra vez quando o Code.gs trouxer colunas ou folhas novas.
    Cria o que faltar; não apaga registos nem troca o código de acesso. */
function configurar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Abre o Apps Script a partir da folha (Extensões > Apps Script).');
  ss.setSpreadsheetTimeZone('Europe/Lisbon');
  prepararFolha_(ss, NOME_FOLHA, COLUNAS, 4);
  prepararFolha_(ss, NOME_LOCAIS, COLUNAS_LOCAIS, 0);
  prepararFolha_(ss, NOME_VISITAS, COLUNAS_VISITAS, 2);
  prepararFolha_(ss, NOME_DETALHE, COLUNAS_DETALHE, 0);
  var props = PropertiesService.getScriptProperties();
  props.setProperty('FOLHA_ID', ss.getId());
  var token = props.getProperty('TOKEN');
  if (!token) { token = novoToken_(); props.setProperty('TOKEN', token); }
  Logger.log('Folha pronta: %s · código de acesso: %s', NOME_FOLHA, token);
  try { SpreadsheetApp.getUi().alert('Folha pronta', 'Código de acesso para o formulário:\n\n' + token + '\n\nGuarda-o num sítio seguro e partilha-o só com quem regista.', SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) { /* sem interface: fica no registo de execução */ }
  return token;
}

/** Cria a folha se faltar, garante as colunas e reescreve só a linha do cabeçalho. */
function prepararFolha_(ss, nome, colunas, fixas) {
  var sh = ss.getSheetByName(nome) || ss.insertSheet(nome, ss.getSheets().length);
  if (sh.getMaxColumns() < colunas.length) sh.insertColumnsAfter(sh.getMaxColumns(), colunas.length - sh.getMaxColumns());
  var cab = colunas.map(function (c) { return c[1]; });
  sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#e5f6f4').setFontColor('#0e5b6b').setWrap(true);
  sh.setFrozenRows(1);
  if (fixas) sh.setFrozenColumns(fixas);
  colunas.forEach(function (c, i) {
    var col = sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1);
    if (c[2] === 's' || c[2] === 'dh') col.setNumberFormat('dd/mm/yyyy hh:mm');
    else if (c[2] === 'd') col.setNumberFormat('dd/mm/yyyy');
    else if (c[2] === 't') col.setNumberFormat('@');
  });
  return sh;
}

/** Gera um código novo (os telemóveis com o código antigo deixam de conseguir enviar). */
function novoCodigoDeAcesso() {
  var token = novoToken_();
  PropertiesService.getScriptProperties().setProperty('TOKEN', token);
  Logger.log('Novo código de acesso: %s', token);
  try { SpreadsheetApp.getUi().alert('Novo código de acesso', token, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return token;
}

function novoToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 32);
}

/* ---------------------------------------------------------------- web app */

function doGet() {
  return json_({ ok: true, servico: 'hc-sinais-vitais', versao: VERSAO });
}

function doPost(e) {
  try {
    var corpo = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
    if (!token || typeof corpo.token !== 'string' || !iguais_(corpo.token, token)) return json_({ ok: false, erro: 'nao_autorizado' });

    var sh = folha_();
    if (corpo.acao === 'ping') return json_({ ok: true, folha: NOME_FOLHA, registos: Math.max(0, sh.getLastRow() - 1), versao: VERSAO });
    if (corpo.acao === 'locais') return json_({ ok: true, locais: locais_() });
    if (corpo.acao === 'visita') return json_(visita_(corpo.visita || {}));
    if (corpo.acao !== 'registar') return json_({ ok: false, erro: 'acao_desconhecida' });

    var r = corpo.registo || {};
    var falha = validar_(r);
    if (falha) return json_({ ok: false, erro: 'dados_invalidos', detalhe: falha });

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      if (existe_(sh, r.id)) return json_({ ok: true, id: r.id, duplicado: true });
      if (excedeLimite_()) return json_({ ok: false, erro: 'limite' });
      sh.appendRow(COLUNAS.map(function (c) { return celula_(c, r[c[0]]); }));
    } finally {
      lock.releaseLock();
    }
    return json_({ ok: true, id: r.id });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, erro: 'erro_servidor' });
  }
}

/* ---------------------------------------------------------------- auxiliares */

function livro_() {
  var id = PropertiesService.getScriptProperties().getProperty('FOLHA_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function folha_() {
  var sh = livro_().getSheetByName(NOME_FOLHA);
  if (!sh) throw new Error('Folha em falta: corre configurar()');
  return sh;
}

/** Visita VCC. A entrada cria a linha; a saída ou a anulação completam a mesma linha. */
function visita_(v) {
  var falha = validarVisita_(v);
  if (falha) return { ok: false, erro: 'dados_invalidos', detalhe: falha };
  var ss = livro_(), sh = ss.getSheetByName(NOME_VISITAS), dt = ss.getSheetByName(NOME_DETALHE);
  if (!sh || !dt) throw new Error('Folhas do VCC em falta: corre configurar()');

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var linha = linhaDe_(sh, COLUNAS_VISITAS, v.id), atual = null;
    if (linha) {
      atual = {};
      var vals = sh.getRange(linha, 1, 1, COLUNAS_VISITAS.length).getValues()[0];
      COLUNAS_VISITAS.forEach(function (c, i) { atual[c[0]] = vals[i]; });
      if (v.estado === 'aberta' || atual.estado !== 'Aberta') return { ok: true, id: v.id, ref: atual.ref, duplicado: true };
    }
    if (excedeLimite_()) return { ok: false, erro: 'limite' };

    var ref = atual ? atual.ref : novaRef_(sh, v.caso), agora = new Date(), r = v.resumo || {}, reg = {};
    COLUNAS_VISITAS.forEach(function (c) { if (r[c[0]] !== undefined) reg[c[0]] = r[c[0]]; });
    ['caso', 'local', 'auxiliar', 'entrada', 'saida', 'versao_form', 'id'].forEach(function (k) { reg[k] = v[k]; });
    reg.ref = ref;
    reg.estado = { aberta: 'Aberta', fechada: 'Fechada', anulada: 'Anulada' }[v.estado];
    reg.duracao_min = v.estado === 'fechada' ? minutos_(v.entrada, v.saida) : null;
    var nova = COLUNAS_VISITAS.map(function (c) {
      if (c[0] === 'aberta_em') return atual ? atual.aberta_em : agora;
      if (c[0] === 'fechada_em') return v.estado === 'aberta' ? '' : agora;
      return celula_(c, reg[c[0]]);
    });

    /* O detalhe entra antes de a linha ficar «Fechada»: se falhar a meio, o telemóvel repete e não duplica. */
    if (v.estado === 'fechada' && v.itens.length && !linhaDe_(dt, COLUNAS_DETALHE, v.id)) {
      var bloco = v.itens.map(function (x) {
        x.ref = ref; x.caso = v.caso; x.id = v.id;
        return COLUNAS_DETALHE.map(function (c) { return celula_(c, x[c[0]]); });
      });
      var ini = dt.getLastRow() + 1, falta = ini + bloco.length - 1 - dt.getMaxRows();
      if (falta > 0) dt.insertRowsAfter(dt.getMaxRows(), falta + 200);
      dt.getRange(ini, 1, bloco.length, COLUNAS_DETALHE.length).setValues(bloco);
    }
    if (linha) sh.getRange(linha, 1, 1, nova.length).setValues([nova]); else sh.appendRow(nova);
    return { ok: true, id: v.id, ref: ref };
  } finally {
    lock.releaseLock();
  }
}

function minutos_(a, b) {
  function t(s) { var m = s.match(/\d+/g); return Date.UTC(+m[0], +m[1] - 1, +m[2], +m[3], +m[4]); }
  return Math.round((t(b) - t(a)) / 60000);
}

/** VCC-901-V03: a numeração é da folha, para dois telemóveis não darem a mesma. */
function novaRef_(sh, caso) {
  var n = 0, u = sh.getLastRow();
  if (u > 1) sh.getRange(2, 1, u - 1, 1).getValues().forEach(function (l) {
    var m = String(l[0]).match(/^(VCC-\d{3})-V(\d+)$/);
    if (m && m[1] === caso) n = Math.max(n, +m[2]);
  });
  return caso + '-V' + (n < 9 ? '0' : '') + (n + 1);
}

function linhaDe_(sh, colunas, id) {
  var u = sh.getLastRow();
  if (u < 2) return 0;
  var c = sh.getRange(2, indice_(colunas, 'id'), u - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
  return c ? c.getRow() : 0;
}

function validarVisita_(v) {
  var dh = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
  function texto(x, max) { return typeof x === 'string' && x.trim() && x.length <= max; }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.id || '')) return 'id';
  if (['aberta', 'fechada', 'anulada'].indexOf(v.estado) < 0) return 'estado';
  if (!(VCC_SO_TESTE ? /^VCC-9\d\d$/ : /^VCC-\d{3}$/).test(v.caso || '')) return 'caso';
  if (!texto(v.auxiliar, 80)) return 'auxiliar';
  if (!texto(v.local, 80)) return 'local';
  if (!dh.test(v.entrada || '')) return 'entrada';
  if (v.estado === 'aberta') return null;
  if (!dh.test(v.saida || '')) return 'saida';
  var min = minutos_(v.entrada, v.saida);
  if (min < 0 || min > 4320) return 'saida';
  if (v.estado === 'anulada') return null;
  if (!Array.isArray(v.itens) || v.itens.length > 400) return 'itens';
  for (var i = 0; i < v.itens.length; i++) {
    var x = v.itens[i] || {};
    if (!/^\d{2}:\d{2}$/.test(x.hora || '') || !texto(x.cartao, 60) || !texto(x.pergunta, 80) || !texto(x.resposta, 200) || !/^[a-z]+\.[a-z]+(\.[a-z0-9_]+)?$/.test(x.codigo || '')) return 'itens';
  }
  var r = v.resumo || {};
  for (var k in r) if (r[k] != null && typeof r[k] !== 'number' && (typeof r[k] !== 'string' || r[k].length > 600)) return 'resumo';
  return null;
}

/** Projetos e locais escritos à mão na folha «Locais». É a única leitura que o endpoint devolve. */
function locais_() {
  var sh = livro_().getSheetByName(NOME_LOCAIS);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, Math.min(sh.getLastRow() - 1, 200), 2).getValues()
    .map(function (l) { return [String(l[0]).trim().slice(0, 60), String(l[1]).trim().slice(0, 80)]; })
    .filter(function (l) { return l[0] && l[1]; });
}

/** Conta envios por minuto e por janela de 6 h (máximo do CacheService). */
function excedeLimite_() {
  var c = CacheService.getScriptCache(), agora = new Date();
  var km = 'lim_m_' + Utilities.formatDate(agora, 'Europe/Lisbon', 'yyyyMMddHHmm');
  var kj = 'lim_6h_' + Utilities.formatDate(agora, 'Europe/Lisbon', 'yyyyMMdd') + '_' + Math.floor(agora.getHours() / 6);
  var m = Number(c.get(km) || 0) + 1, j = Number(c.get(kj) || 0) + 1;
  if (m > LIMITE_POR_MINUTO || j > LIMITE_POR_6_HORAS) {
    console.warn('Limite de envios atingido: %s/min, %s/6h', m, j);
    return true;
  }
  c.put(km, String(m), 120);
  c.put(kj, String(j), 21600);
  return false;
}

function validar_(r) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.id || '')) return 'id';
  if (typeof r.utente_nome !== 'string' || r.utente_nome.trim().length < 3 || r.utente_nome.length > 120) return 'utente_nome';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.utente_data_nasc || '')) return 'utente_data_nasc';
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(r.avaliado_em || '')) return 'avaliado_em';
  if (typeof r.profissional !== 'string' || !r.profissional.trim() || r.profissional.length > 80) return 'profissional';
  /* Opcionais aqui: um telemóvel com a página antiga em cache ainda não os envia. */
  if (r.projeto != null && (typeof r.projeto !== 'string' || r.projeto.length > 60)) return 'projeto';
  if (r.local != null && (typeof r.local !== 'string' || r.local.length > 80)) return 'local';
  if (r.utente_ref != null && !/^(U-[0-9A-Z]{4,14})?$/.test(r.utente_ref)) return 'utente_ref';
  for (var k in LIMITES) {
    var v = r[k];
    if (v === null || v === undefined || v === '') continue;
    if (typeof v !== 'number' || !isFinite(v) || v < LIMITES[k][0] || v > LIMITES[k][1]) return k;
  }
  if (r.ta_sist != null && r.ta_diast != null && r.ta_diast >= r.ta_sist) return 'ta_diast';
  return null;
}

function celula_(col, v) {
  var tipo = col[2];
  if (tipo === 's') return new Date();
  if (v === null || v === undefined || v === '') return '';
  if (tipo === 'n') return typeof v === 'number' ? v : '';
  if (tipo === 'd' || tipo === 'dh') {
    var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : '';
  }
  var s = String(v).slice(0, 2000);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; // impede injeção de fórmulas
}

function indice_(colunas, chave) {
  for (var i = 0; i < colunas.length; i++) if (colunas[i][0] === chave) return i + 1;
  throw new Error('Coluna em falta: ' + chave);
}

function existe_(sh, id) {
  var n = sh.getLastRow();
  if (n < 2) return false;
  var col = indice_(COLUNAS, 'id');
  return !!sh.getRange(2, col, n - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
}

function iguais_(a, b) {
  if (a.length !== b.length) return false;
  var d = 0;
  for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
