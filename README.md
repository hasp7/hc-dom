# hc-dom · HC Healthcare & Innovation

Ferramentas estáticas de cuidados domiciliários da HC, publicadas no GitHub Pages. Cada página é
um ficheiro HTML único: não recolhe, não envia e não guarda dados fora do browser de quem preenche.
**Exceção deliberada:** o registo de sinais vitais (`sinais-vitais/`) envia para uma Google Sheet
através de um Apps Script, e só depois de o dispositivo ser configurado com o código de acesso.

| Página | Caminho |
|---|---|
| Índice | `/` → `index.html` |
| Avaliação inicial do utente | `/eval-hc-patient/` → `eval-hc-patient/index.html` |
| Índice de Barthel (isolado) | `/barthel/` → `barthel/index.html` |
| Escala de Morse (isolada) | `/morse/` → `morse/index.html` |
| Escala de Braden (isolada) | `/braden/` → `braden/index.html` |
| Escala de Sobrecarga do Cuidador (Zarit) | `/esc-zarit/` → `esc-zarit/index.html` |
| Rounds Go: registo de sinais vitais, glicemia, risco de queda e visita | `/sinais-vitais/` → `sinais-vitais/index.html` |

## Estrutura

| Ficheiro | O que é |
|---|---|
| `src/index.src.html` | Índice do site |
| `src/shared/escalas.js` | **Fonte única** das escalas Barthel, Morse e Braden (itens, descrições, faixas), usada pelo formulário e pelas páginas isoladas |
| `src/escala/escala.src.html`, `src/escala/escala.js` | Modelo e motor das ferramentas de escala isolada; cada escala é uma configuração no `build.py` |
| `src/eval-hc-patient/form.src.html` | Estrutura e estilo do formulário. Marcadores `{{…}}` no lugar dos scripts, logótipo e fontes |
| `src/eval-hc-patient/dados.js` | Dados fixos: fármacos (DCI), CID-10, MIF, sinais vitais, unidades, vias, horários |
| `src/eval-hc-patient/app.js` | Lógica: identificação do utente, escalas, alertas, linhas repetíveis, regras dos focos, rascunho, impressão |
| `assets/` | Logótipo e fontes HC (derivados de `claude/design-md/hc/assets/` no hasp-HQ) |
| `build.py` | Gera todas as páginas (lista em `PAGINAS`) |
| `index.html`, `*/index.html` | **Gerados** — nunca editar à mão |

```
python3 build.py
```

Editar sempre em `src/`, correr o build e fazer commit dos ficheiros gerados juntamente com as fontes.

## Escalas isoladas (barthel/, morse/, braden/)

Cada escala tem uma página própria, para reavaliações rápidas sem abrir o formulário completo:
identificação curta (utente, SNS, data de nascimento com idade calculada, data, avaliador, contexto),
os itens com todas as opções descritas, o total e a classificação automáticos, a tabela de faixas
com a faixa atual destacada, observações e PDF. Em impressão, a Morse cabe numa folha A4 e a
Barthel ocupa duas.

Para acrescentar outra escala: definir os itens e as faixas em `src/shared/escalas.js` e juntar
uma entrada a `PAGINAS` no `build.py`.

# Avaliação inicial do utente

## Conteúdo

Cabeçalho de identificação do utente (nome, n.º SNS, data de nascimento com idade calculada, NIF
com validação do dígito de controlo — repetido no topo de cada página impressa) e 16 secções:
identificação da visita, seguimento clínico, antecedentes e diagnósticos (CID-10), sinais vitais
(referência, habitual e na visita), respiratório e cardíaco, medicação habitual, funcionalidade e
risco (Barthel, MIF, Morse, PPS, pele, alimentação), cognição e noites, planeamento de cuidados,
cuidadores, mapa de necessidades, modelo de apoio, casa e logística, sinais de alerta, focos de
atenção de enfermagem e fecho.

O conteúdo comercial (preços, valor da consulta, condições de orçamento) fica fora de propósito:
a página é pública e o PDF pode ser visto pela família.

## Focos de atenção — regras fixas, sem IA

`src/eval-hc-patient/app.js → calcularFocos()` percorre o que foi preenchido e aplica regras escritas à mão. Por
exemplo: MIF banho ≤ 5 ou Barthel banho 0 dá "Autocuidado: tomar banho"; Morse ≥ 51 dá "Queda —
risco elevado"; 5 ou mais fármacos dá "Gestão do regime terapêutico"; código J84/J44/J96/I50 dá
"Dispneia". Cada sugestão mostra a fundamentação.

**Nada vai para o PDF sem validação do enfermeiro** (checkbox por foco). A regra só lembra; quem
decide é o enfermeiro. As articulações sugeridas (paliativos, médico assistente, medicação
parentérica, sinais fora do intervalo, equipamento em falta) seguem a mesma lógica.

Os rótulos inspiram-se na linguagem CIPE, mas não são uma implementação certificada da
classificação.

## Avisos de conteúdo clínico

- **CID-10:** a lista é da versão OMS 2019, escolhida à mão, e serve de apoio ao registo. Não
  substitui a codificação clínica oficial; a codificação hospitalar em Portugal usa a ICD-10-CM.
  Validar os códigos antes de qualquer uso administrativo.
- **MIF (FIM™):** instrumento com direitos da UDSMR. Para uso interno de avaliação clínica não há
  problema prático; antes de a incluir num produto comercial, confirmar o licenciamento.
- **Sinais vitais:** as referências são para adulto em repouso. Na doença respiratória crónica o
  alvo de SpO₂ pode ser 88–92 %, por isso o alerta abaixo de 92 % é um lembrete para confrontar com
  o alvo prescrito, não um diagnóstico.
- **Morse:** versão portuguesa, com os cortes 0–24 sem risco, 25–50 baixo e ≥ 51 alto.
- **Braden:** versão adulto da Orientação DGS n.º 017/2011 (Anexo I, tradução portuguesa de 2001),
  com o corte da DGS: ≤ 16 alto risco, ≥ 17 baixo. Só a página isolada, por agora. A DGS manda
  aplicá-la com o instrumento de avaliação da pele (Anexo II), que ainda não está feito.

## Privacidade (dados de saúde, RGPD art. 9.º)

- Sem servidor e sem envio: o formulário não submete nada e uma CSP (`default-src 'none'`,
  `form-action 'none'`) impede qualquer pedido de rede.
- O rascunho fica em `sessionStorage`. Sobrevive se a página recarregar e apaga-se quando o
  separador fecha ou quando se carrega em *Limpar*. Não usa `localStorage` de propósito.
- Os dados só saem pelo PDF, que se entrega pelo canal da HC.
- A página publicada não contém dados nenhuns. Mesmo assim leva `noindex`.

## Impressão / PDF

O botão *Imprimir / Guardar PDF* abre o diálogo do browser e sugere o nome de ficheiro
`HC_Avaliacao-Inicial_<data>_<iniciais>`. Na impressão:

- a medicação sai numa tabela, com fármaco e dose nas linhas e os horários em colunas;
- os diagnósticos saem numa tabela com o código CID-10, primeiro os ativos e depois os antecedentes;
- os sinais vitais fora do intervalo saem a laranja, com ↑/↓;
- os focos só aparecem se tiverem sido validados;
- o rodapé leva os dados legais e a numeração `n / total`. Funciona no Chrome e no Edge; noutros
  browsers o rodapé pode não aparecer;
- no diálogo de impressão, desligar "Cabeçalhos e rodapés" do browser e manter "Gráficos de fundo"
  ligado.

Testado em Chromium headless com dados fictícios: 7 páginas A4, sem erros de JavaScript.

## Publicar no GitHub Pages

Pages servido a partir da branch `gh-pages`, pasta raiz. O `.nojekyll` garante que os ficheiros
são servidos tal como estão.

# Rounds Go: registo de sinais vitais, glicemia e risco de queda

Chamava-se «Sinais vitais» até à v1.3.0. O nome mudou no que se vê; o endereço `/sinais-vitais/` e as pastas
ficaram iguais, para não partir atalhos.

Formulário mobile-first (`/sinais-vitais/`) para registar numa visita: tensão arterial, FC, FR, SpO₂
(com O₂ suplementar e débito), temperatura, dor 0–10, glicemia capilar com **momento** (jejum,
pós-prandial, ocasional) e **perfil** (sem diabetes, diabético, sob ADO, sob insulinoterapia),
Escala de Morse (de `src/shared/escalas.js`) e *Timed Up and Go* com cronómetro. Identifica o
utente por nome e data de nascimento.

Desde a v1.2.0 a TA, a FC, a FR, a SpO₂ e a temperatura registam-se **sem interpretação** (saíram as
leituras pelo NEWS2) e a glicemia não se compara com alvos. Ficam a leitura da dor (ligeira, moderada,
intensa) e do TUG (risco a partir de 12 s, corte do STEADI; alto risco a partir de 15 s desde a v1.5.2), a categoria da Morse, a hipoglicemia (< 70 e < 54 mg/dL,
em qualquer perfil), porque pede ação na hora, e o aviso de valor impossível. Na folha, as colunas
«· leitura» que deixaram de se usar mantêm-se, vazias, para não desalinhar os registos antigos.

**Local lembrado (v1.3.0).** Escolhe-se projeto e local uma vez e ficam lembrados. O telemóvel guarda a
lista de utentes que registou nesse local, separa os que faltam hoje, sugere o próximo e mostra o valor
anterior. A lista fica só no telemóvel (`localStorage`), cada utente sai ao fim de 30 dias sem registos e
apaga-se em Definições. Os locais comuns a todos escrevem-se na folha **Locais** (projeto | local): são a
única coisa que o recetor devolve, por isso só levam nomes de sítios. Na folha «Registos» entram três
colunas, no fim: projeto, local e referência do utente. A referência é calculada do nome e da data de
nascimento: junta registos da mesma pessoa, mas não anonimiza e muda se o nome for escrito de outra forma.

| Ficheiro | O que é |
|---|---|
| `src/sinais-vitais/sv.src.html` | Página (estrutura, estilo e lógica) |
| `src/sinais-vitais/ligacao.json` | **Ligação de fábrica**: URL `/exec` do Apps Script e código de acesso, embebidos no build |
| `src/sinais-vitais/sw.src.js`, `manifest.webmanifest`, `icons/` | App instalável que abre sem rede |
| `src/sinais-vitais/apps-script/Code.gs` | Recetor em Google Apps Script |
| `src/sinais-vitais/visita.src.html` e `visita-modelo.js` | Página da visita VCC e o seu modelo (cartões, perguntas, avisos) |
| `src/sinais-vitais/tema.js` | Botão claro/escuro do Rounds Go. Sem escolha, segue o telemóvel; a escolha vale para todas as páginas do site |
| `src/sinais-vitais/comum.js` | O que as duas páginas partilham (ligação, envio, folhas) |
| `src/sinais-vitais/terminologia-vcc.csv` | Um código por resposta e a coluna SNOMED CT, **por preencher e validar**. Gera-se com `node src/sinais-vitais/terminologia.mjs`, que mantém o que já lá estiver |
| `testes/visita-qa.mjs` | Visita completa no browser, contra o `Code.gs` com a folha simulada |
| `testes/apps-script-teste.mjs` | Corre o `Code.gs` fora da Google, com uma folha simulada |
| `testes/sinais-vitais-qa.mjs` | QA em Chromium headless (fluxo completo, fila sem rede, token errado, modo escuro) |

O `build.py` gera `sinais-vitais/index.html` e copia service worker, manifest e ícones.
**Subir `VERSAO_SV`** em cada alteração, para os telemóveis trocarem a cache.

```
python3 build.py && node testes/apps-script-teste.mjs && node testes/visita-qa.mjs && node testes/sinais-vitais-qa.mjs
```

## Instalar o recetor (uma vez)

1. Numa conta Google com acesso restrito, criar uma **Google Sheet nova**. Não a partilhar para
   além de quem tem de ver os registos.
2. Na folha: **Extensões → Apps Script**. Colar `src/sinais-vitais/apps-script/Code.gs` em
   `Code.gs`. Em ⚙️ Definições do projeto, fuso horário `Europe/Lisbon`.
3. Executar a função **`configurar`** e autorizar. Aparece o **código de acesso** (também no
   registo de execução) e é criada a folha `Registos`, com cabeçalho.
4. **Implementar → Nova implementação → App da Web.** Executar como **Eu**; quem tem acesso
   **Qualquer pessoa**. Copiar o URL terminado em `/exec`.
5. Pôr o URL e o código em `src/sinais-vitais/ligacao.json`, correr `python3 build.py`, fazer commit
   e publicar. A partir daí o formulário vem **ligado de fábrica**: o enfermeiro abre e regista,
   sem configurar nada. O nome do profissional fica memorizado no telemóvel ao primeiro envio.
   Para instalar: Safari → Partilhar → Adicionar ao ecrã principal.

Com o `ligacao.json` vazio, cada dispositivo configura a ligação nas Definições. Mesmo ligado de
fábrica, as Definições deixam alterar a ligação num dispositivo (botão «Alterar»).

Trocar o código de acesso: executar `novoCodigoDeAcesso`, atualizar o `ligacao.json`, voltar a
gerar e publicar. Depois de mudar o `Code.gs`: **Gerir implementações → Editar → Nova versão**
(mantém o URL). Se a versão trouxer colunas ou folhas novas, correr antes `configurar` outra vez: não apaga
registos nem troca o código. **Atualizar sempre o recetor antes de publicar a página**; ao contrário, os
campos novos perdem-se em silêncio.

## Como se comporta sem rede

O registo entra primeiro numa fila local e só sai dela depois de a folha confirmar a receção. Sem
rede, segue sozinho quando a ligação voltar, ou quando o formulário se reabrir. Cada registo tem um
ID e a folha ignora duplicados. Se a folha não estiver disponível, **Definições → Descarregar em
CSV** exporta os pendentes (separador `;`).

## Visita da Auxiliar no VCC (v1.4.0, só para teste)

Quando o projeto lembrado é o VCC, o telemóvel abre `sinais-vitais/visita/`. A entrada segue logo para a folha
«Visitas VCC»; a saída completa a mesma linha e escreve uma linha por resposta em «Detalhe VCC». Sem rede,
espera no telemóvel. A referência (`VCC-901-V01`) é dada pela folha.

- **Só casos fictícios**, de VCC-900 a VCC-999: há uma trava na página (`SO_TESTE`) e outra no recetor
  (`VCC_SO_TESTE`). As duas mudam-se em conjunto, e só por decisão da HC.
- O caso vai por código, sem nome nem data de nascimento. Os textos livres são curtos e pedem que não se escrevam nomes.
- A Auxiliar regista factos. Os avisos dizem a quem ligar; não interpretam nem são escalas.
- As perguntas ao cuidador são de acompanhamento, não um instrumento validado.
- A Zarit de 3 perguntas não está implementada: faltam os itens originais, a versão portuguesa e a licença.

## Privacidade (RGPD)

- Nome e data de nascimento tornam os registos **dados de saúde identificáveis**. A Sheet deve
  ficar numa conta da organização, com acesso nominal e mínimo, e com prazo de conservação definido.
- O endpoint do Apps Script é público por necessidade e **não devolve registos** (só confirma a
  receção e dá os nomes da folha «Locais»). Com a ligação de fábrica, o código de acesso está visível no HTML publicado: trava
  escrita casual, não quem o procure. Por isso o servidor valida os limites dos valores, neutraliza
  fórmulas (`=`, `+`, `-`, `@`) e limita os envios (20 por minuto, 400 por 6 h, ajustáveis no
  `Code.gs`). Se aparecerem linhas estranhas na folha, trocar o código.
- No telemóvel ficam a lista de utentes do local e o último valor de cada um, até 30 dias sem registos:
  são dados de saúde, por isso o telemóvel tem de ter bloqueio e não se partilha. Os registos completos ficam só
  enquanto não são enviados. O rascunho vive só na
  aba aberta (`sessionStorage`). A CSP da página só permite ligações a `script.google.com`.
