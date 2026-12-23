#!/usr/bin/env python3
"""Constrói o site hc-dom: cada página sai como ficheiro HTML único e autossuficiente.

Páginas: índice, eval-hc-patient/, barthel/, morse/, braden/, esc-zarit/, sinais-vitais/. As escalas vêm de src/shared/escalas.js.

Embebe scripts, logótipo e fontes (assets/) para que o site funcione igual no GitHub Pages,
offline ou enviado por email — sem nenhum pedido de rede. Sem dependências: só biblioteca padrão.

Exceção: sinais-vitais/ envia registos para um Google Apps Script (só depois de configurado com o
código de acesso) e leva service worker, manifest e ícones para abrir sem rede no telemóvel.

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
    "{{FONT_LATO_400}}": (ASSETS / "fonts" / "lato-400.woff2", "font/woff2"),
    "{{FONT_LATO_700}}": (ASSETS / "fonts" / "lato-700.woff2", "font/woff2"),
    "{{FONT_MONTSERRAT}}": (ASSETS / "fonts" / "montserrat-var.woff2", "font/woff2"),
    # Recortados (sem margem transparente) para a barra de topo do registo de sinais vitais
    "{{LOGO_RECORTADO}}": (ASSETS / "hc-logo-recortado.png", "image/png"),
    "{{LOGO_NEGATIVO_RECORTADO}}": (ASSETS / "hc-logo-negativo-recortado.png", "image/png"),
}

SV = SRC / "sinais-vitais"
VERSAO_SV = "1.5.0"  # subir a cada alteração: muda o nome da cache do service worker


def ligacao_sv() -> str:
    """Ligação de fábrica do registo de sinais vitais (URL /exec do Apps Script + código de acesso).

    Fica embebida no HTML público: o recetor não devolve dados e limita os envios. Vazia = cada
    dispositivo configura nas Definições."""
    import json
    import re
    dados = json.loads((SV / "ligacao.json").read_text(encoding="utf-8"))
    url, token = dados.get("url", "").strip(), dados.get("token", "").strip()
    if url and not re.fullmatch(r"https://script\.google\.com/macros/s/[\w-]+/exec", url):
        raise SystemExit("erro: ligacao.json — o url tem de ser o /exec da app da Web do Apps Script")
    if bool(url) != bool(token):
        raise SystemExit("erro: ligacao.json — preencher url e token, ou nenhum")
    if token and not re.fullmatch(r"[A-Za-z0-9_-]{16,64}", token):
        raise SystemExit("erro: ligacao.json — token com formato inesperado")
    return json.dumps({"url": url, "token": token})

def css_sv() -> str:
    """A visita usa o mesmo estilo do registo de sinais vitais, tirado da própria página."""
    return (SV / "sv.src.html").read_text(encoding="utf-8").split("<style>", 1)[1].split("</style>", 1)[0]


ESCALAS_JS = SRC / "shared" / "escalas.js"

# Embebidos em todas as páginas que tenham o marcador (tema claro/escuro)
GLOBAIS = {
    "{{TEMA_CSS}}": SRC / "shared" / "tema.css",
    "{{TEMA_JS}}": SRC / "shared" / "tema.js",
    "{{TEMA_SV_JS}}": SV / "tema.js",
}

FONTE_BARTHEL = ("Índice de Barthel: Mahoney FI, Barthel DW (1965). Pontuação 0–20 (Wade & Collin, 1988) e classificação de Martins (2004) usada na validação portuguesa (Araújo et al., 2007). "
                 "Instrumento de apoio à avaliação; a interpretação é sempre do profissional.")
FONTE_MORSE = ("Escala de Quedas de Morse: Morse JM, Morse RM, Tylko SJ (1989); versão portuguesa: Costa-Dias, Ferreira, Oliveira (2014). "
               "Instrumento de apoio à avaliação do risco; não dispensa o juízo clínico.")
FONTE_BRADEN = ("Escala de Braden (adulto): Bergstrom N, Braden BJ et al. (1987); versão portuguesa de 2001 (Margato, Miguéns, Ferreira, Gouveia, Furtado; GAIF/CEISUC), "
                "Anexo I da Orientação DGS n.º 017/2011. Corte DGS: ≤ 16 alto risco, ≥ 17 baixo risco. "
                "Instrumento de apoio à avaliação do risco; não dispensa o juízo clínico nem a avaliação da pele.")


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
    dict(
        template=SV / "sv.src.html",
        scripts={"{{SV_COMUM_JS}}": SV / "comum.js", "{{ESCALAS_JS}}": ESCALAS_JS},
        textos={"{{VERSAO}}": VERSAO_SV, "{{LIGACAO_JSON}}": ligacao_sv()},
        saida=RAIZ / "sinais-vitais" / "index.html",
    ),
    dict(
        template=SV / "visita.src.html",
        scripts={"{{SV_COMUM_JS}}": SV / "comum.js", "{{MODELO_JS}}": SV / "visita-modelo.js"},
        textos={"{{SV_CSS}}": css_sv(), "{{VERSAO}}": VERSAO_SV, "{{LIGACAO_JSON}}": ligacao_sv()},
        saida=RAIZ / "sinais-vitais" / "visita" / "index.html",
    ),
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


def extras_sinais_vitais() -> bool:
    """Service worker (com a versão no nome da cache), manifest e ícones da app instalável."""
    destino = RAIZ / "sinais-vitais"
    (destino / "icons").mkdir(parents=True, exist_ok=True)
    sw = (SV / "sw.src.js").read_text(encoding="utf-8").replace("{{VERSAO}}", VERSAO_SV)
    (destino / "sw.js").write_text(sw, encoding="utf-8")
    (destino / "manifest.webmanifest").write_bytes((SV / "manifest.webmanifest").read_bytes())
    for icone in (SV / "icons").glob("*.png"):
        (destino / "icons" / icone.name).write_bytes(icone.read_bytes())
    print(f"sinais-vitais/ · sw.js, manifest e ícones (v{VERSAO_SV})")
    return True


def main() -> int:
    ok = all([construir(**p) for p in PAGINAS]) and extras_sinais_vitais()
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
