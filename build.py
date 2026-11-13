#!/usr/bin/env python3
"""Constrói o site hc-dom: cada página sai como ficheiro HTML único e autossuficiente.

Páginas: índice, eval-hc-patient/, ufmlo/, barthel/, morse/, braden/, esc-zarit/ e o registo UFMLO (registo/, registo/painel/, registo/utente/). As escalas vêm de src/shared/escalas.js.

Embebe scripts, logótipo e fontes (assets/) para que o site funcione igual no GitHub Pages,
offline ou enviado por email — sem nenhum pedido de rede. Sem dependências: só biblioteca padrão.

Uso:  python3 build.py
"""
import base64
import pathlib
import sys

RAIZ = pathlib.Path(__file__).resolve().parent
ASSETS = RAIZ / "assets"
SRC = RAIZ / "src"

# Derivados de claude/design-md/hc/assets/ (hasp-HQ). Se a marca mudar, recopiar de lá.
EMBEBER = {
    "{{LOGO_PNG}}": (ASSETS / "hc-logo-horizontal.png", "image/png"),
    # Logótipo branco sem fundo (inbox/hc_identidade_v1.0/HC_2000x1000px_branco(semfundo).png, aparado e a 900 px)
    "{{LOGO_BRANCO_PNG}}": (ASSETS / "hc-logo-branco.png", "image/png"),
    "{{FONT_LATO_400}}": (ASSETS / "fonts" / "lato-400.woff2", "font/woff2"),
    "{{FONT_LATO_700}}": (ASSETS / "fonts" / "lato-700.woff2", "font/woff2"),
    "{{FONT_MONTSERRAT}}": (ASSETS / "fonts" / "montserrat-var.woff2", "font/woff2"),
}

ESCALAS_JS = SRC / "shared" / "escalas.js"

# Embebidos em todas as páginas que tenham o marcador (tema claro/escuro)
GLOBAIS = {
    "{{TEMA_CSS}}": SRC / "shared" / "tema.css",
    "{{TEMA_JS}}": SRC / "shared" / "tema.js",
}

FONTE_BARTHEL = ("Índice de Barthel: Mahoney FI, Barthel DW (1965). Pontuação 0–20 (Wade & Collin, 1988) e classificação de Martins (2004) usada na validação portuguesa (Araújo et al., 2007). "
                 "Instrumento de apoio à avaliação; a interpretação é sempre do profissional.")
FONTE_MORSE = ("Escala de Quedas de Morse: Morse JM, Morse RM, Tylko SJ (1989); versão portuguesa: Costa-Dias, Ferreira, Oliveira (2014). "
               "Instrumento de apoio à avaliação do risco; não dispensa o juízo clínico.")
FONTE_BRADEN = ("Escala de Braden (adulto): Bergstrom N, Braden BJ et al. (1987); versão portuguesa de 2001 (Margato, Miguéns, Ferreira, Gouveia, Furtado; GAIF/CEISUC), "
                "Anexo I da Orientação DGS n.º 017/2011. Corte DGS: ≤ 16 alto risco, ≥ 17 baixo risco. "
                "Instrumento de apoio à avaliação do risco; não dispensa o juízo clínico nem a avaliação da pele.")


# Registo da UFMLO. Projeto de TESTES (hc-ufmlo-dev, org nex7, Frankfurt): só dados fictícios.
# A chave é a publicável (pública por desenho); quem protege os dados é a base de dados (MFA + perfil).
# Para produção: projeto da HC, ambiente "producao" — ver HC-Health/uf-lordelo-massarelos-centros-convivio/registo-dados/.
REGISTO_UFMLO = {
    "{{REGISTO_URL}}": "https://rvhevyavbfumnnddfksm.supabase.co",
    "{{REGISTO_CHAVE}}": "sb_publishable_FoEVdikUnlh4SOcOFNXwlA_aTnADXlI",
    "{{REGISTO_AMBIENTE}}": "testes",
}

# Onde vive cada página do registo (pasta servida). As ligações entre elas são relativas, por isso funcionam
# igual em localhost, no GitHub Pages (/hc-dom/…) e num domínio próprio.
ROTAS_REGISTO = {"entrar": "registo", "painel": "registo/painel", "utente": "registo/utente", "avaliacao": "ufmlo"}


def rotas_desde(pasta: str) -> dict:
    """Marcadores {{REGISTO_ENTRAR}} … com o caminho relativo de `pasta` para cada página (sempre a acabar em /)."""
    import posixpath
    return {"{{REGISTO_%s}}" % k.upper(): "./" if v == pasta else posixpath.relpath(v, pasta) + "/"
            for k, v in ROTAS_REGISTO.items()}


def pagina_entrada() -> dict:
    """Página de entrada do registo: fundo azul-petróleo, caixa de login com os logótipos HC e UFLOM, sem nada da aplicação."""
    pasta = ROTAS_REGISTO["entrar"]
    return dict(
        template=SRC / "registo" / "entrar.src.html",
        scripts={"{{BASE_CSS}}": SRC / "registo" / "base.css", "{{SESSAO_JS}}": SRC / "registo" / "sessao.js",
                 "{{PAGINA_JS}}": SRC / "registo" / "entrar.js"},
        # Logótipo da UFLOM redesenhado em vetor a partir de uma fotografia do cartaz; em linha para usar as fontes da página
        textos={**REGISTO_UFMLO, **rotas_desde(pasta),
                "{{UFLOM_SVG}}": (ASSETS / "uflom-logo.svg").read_text(encoding="utf-8")},
        saida=RAIZ / pasta / "index.html",
    )


def pagina_registo(nome: str, titulo: str, extra_js=None) -> dict:
    pasta = ROTAS_REGISTO[nome]
    scripts = {
        "{{BASE_CSS}}": SRC / "registo" / "base.css",
        "{{SESSAO_JS}}": SRC / "registo" / "sessao.js",
        "{{UI_JS}}": SRC / "registo" / "ui.js",
        "{{PAGINA_JS}}": SRC / "registo" / (nome + ".js"),
    }
    textos = {**REGISTO_UFMLO, **rotas_desde(pasta), "{{TITULO}}": titulo,
              "{{CORPO}}": (SRC / "registo" / (nome + ".corpo.html")).read_text(encoding="utf-8")}
    if extra_js:
        scripts["{{EXTRA_JS}}"] = extra_js
    else:
        textos["{{EXTRA_JS}}"] = ""
    return dict(template=SRC / "registo" / "pagina.src.html", scripts=scripts, textos=textos,
                saida=RAIZ / pasta / "index.html")


def config_escala(chave, nome, itens, classes, faixas, fonte, info, divisor="null"):
    return (f'var ESCALA = {{ chave: "{chave}", nome: "{nome}", itens: {itens}, classes: {classes}, '
            f'faixas: {faixas}, fonte: "{fonte}", info: {info}, divisor: {divisor} }};')


# Cada página: template, scripts embebidos (ficheiros), textos a substituir, saída
PAGINAS = [
    dict(template=SRC / "index.src.html", scripts={}, textos={}, saida=RAIZ / "index.html"),
    dict(
        template=SRC / "eval-hc-patient" / "form.src.html",
        scripts={
            "{{ESCALAS_JS}}": ESCALAS_JS,
            "{{DADOS_JS}}": SRC / "eval-hc-patient" / "dados.js",
            "{{APP_JS}}": SRC / "eval-hc-patient" / "app.js",
        },
        textos={},
        saida=RAIZ / "eval-hc-patient" / "index.html",
    ),
    dict(
        # Variante do formulário para os centros de convívio UFMLO (partilha escalas e dados),
        # com registo na base de dados da HC (src/ufmlo/registo.js)
        template=SRC / "ufmlo" / "form.src.html",
        scripts={
            "{{ESCALAS_JS}}": ESCALAS_JS,
            "{{DADOS_JS}}": SRC / "eval-hc-patient" / "dados.js",
            "{{APP_JS}}": SRC / "ufmlo" / "app.js",
            "{{SESSAO_JS}}": SRC / "registo" / "sessao.js",
            "{{UI_JS}}": SRC / "registo" / "ui.js",
            "{{REGISTO_JS}}": SRC / "ufmlo" / "registo.js",
        },
        textos={**REGISTO_UFMLO, **rotas_desde(ROTAS_REGISTO["avaliacao"])},
        saida=RAIZ / "ufmlo" / "index.html",
    ),
    dict(
        template=SRC / "escala" / "escala.src.html",
        scripts={"{{ESCALAS_JS}}": ESCALAS_JS, "{{ESCALA_JS}}": SRC / "escala" / "escala.js"},
        textos={
            "{{TITULO}}": "Índice de Barthel",
            "{{SUBTITULO}}": "Avaliação da independência nas atividades de vida diária",
            "{{CONFIG_JS}}": config_escala("barthel", "Barthel", "BARTHEL_ITENS", "BARTHEL_CLASSES",
                                           "BARTHEL_FAIXAS", FONTE_BARTHEL, "BARTHEL_INFO", "BARTHEL_DIVISOR"),
        },
        saida=RAIZ / "barthel" / "index.html",
    ),
    dict(
        template=SRC / "escala" / "escala.src.html",
        scripts={"{{ESCALAS_JS}}": ESCALAS_JS, "{{ESCALA_JS}}": SRC / "escala" / "escala.js"},
        textos={
            "{{TITULO}}": "Escala de Morse",
            "{{SUBTITULO}}": "Avaliação do risco de queda",
            "{{CONFIG_JS}}": config_escala("morse", "Morse", "MORSE_ITENS", "MORSE_CLASSES",
                                           "MORSE_FAIXAS", FONTE_MORSE, "MORSE_INFO"),
        },
        saida=RAIZ / "morse" / "index.html",
    ),
    dict(
        template=SRC / "escala" / "escala.src.html",
        scripts={"{{ESCALAS_JS}}": ESCALAS_JS, "{{ESCALA_JS}}": SRC / "escala" / "escala.js"},
        textos={
            "{{TITULO}}": "Escala de Braden",
            "{{SUBTITULO}}": "Avaliação do risco de úlcera de pressão no adulto",
            "{{CONFIG_JS}}": config_escala("braden", "Braden", "BRADEN_ITENS", "BRADEN_CLASSES",
                                           "BRADEN_FAIXAS", FONTE_BRADEN, "BRADEN_INFO"),
        },
        saida=RAIZ / "braden" / "index.html",
    ),
    dict(
        template=SRC / "esc" / "esc.src.html",
        scripts={"{{ESC_ITENS_JS}}": SRC / "shared" / "esc-itens.js", "{{ESC_JS}}": SRC / "esc" / "esc.js"},
        textos={},
        saida=RAIZ / "esc-zarit" / "index.html",
    ),
    # Registo UFMLO: entrada, painel e processo do utente (sessão e interface partilhadas em src/registo/)
    pagina_entrada(),
    pagina_registo("painel", "Painel"),
    pagina_registo("utente", "Processo do utente", extra_js=ESCALAS_JS),
]


def data_uri(caminho: pathlib.Path, mime: str) -> str:
    return f"data:{mime};base64," + base64.b64encode(caminho.read_bytes()).decode("ascii")


def construir(template: pathlib.Path, scripts: dict, textos: dict, saida: pathlib.Path) -> bool:
    html = template.read_text(encoding="utf-8")
    for marcador, texto in textos.items():
        html = html.replace(marcador, texto)
    for marcador, caminho in {**GLOBAIS, **scripts}.items():
        js = caminho.read_text(encoding="utf-8")
        if "</script" in js.lower():
            print(f"erro: {caminho.name} contém '</script' e partiria o HTML", file=sys.stderr)
            return False
        html = html.replace(marcador, js)
    for marcador, (caminho, mime) in EMBEBER.items():
        if marcador in html:
            html = html.replace(marcador, data_uri(caminho, mime))
    if "{{" in html:
        print(f"erro: ficaram marcadores por substituir em {saida.relative_to(RAIZ)}", file=sys.stderr)
        return False
    saida.parent.mkdir(parents=True, exist_ok=True)
    saida.write_text(html, encoding="utf-8")
    print(f"{saida.relative_to(RAIZ)} · {saida.stat().st_size / 1024:.0f} KB")
    return True


def main() -> int:
    ok = all([construir(**p) for p in PAGINAS])
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
