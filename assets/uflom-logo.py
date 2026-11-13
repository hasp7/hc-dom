"""Desenha em SVG o logótipo da UFLOM (União das Freguesias de Lordelo do Ouro e Massarelos), redesenhado a partir
de uma fotografia do cartaz: círculo com a ponte em arco, faixa clara com o nome e "UFLOM" a bordô.
Uso: python3 -I gerar_uflom.py <saida.svg>"""
import sys

ESCURO = "#5b4c48"   # taupe da metade de cima
BORDO = "#5e2731"    # bordô da metade de baixo e do texto
CLARO = "#f4f0ee"    # ponte, faixa e letras claras
CX, CY, R = 200, 190, 165

# Arco da ponte: Bézier quadrática P0 (60,214) · P1 (200,70) · P2 (340,214)
def arco(t):
    x = (1 - t) ** 2 * 60 + 2 * t * (1 - t) * 200 + t ** 2 * 340
    y = (1 - t) ** 2 * 214 + 2 * t * (1 - t) * 70 + t ** 2 * 214
    return x, y

pilares = []
for i in range(1, 12):
    x, y = arco(i / 12)
    if y > 128:
        pilares.append(f'<rect x="{x - 2.6:.1f}" y="121" width="5.2" height="{y - 121:.1f}"/>')

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 436" role="img" aria-labelledby="uflom-titulo">
  <title id="uflom-titulo">União das Freguesias de Lordelo do Ouro e Massarelos (UFLOM)</title>
  <defs><clipPath id="uflom-circulo"><circle cx="{CX}" cy="{CY}" r="{R}"/></clipPath></defs>
  <g clip-path="url(#uflom-circulo)">
    <rect x="0" y="0" width="400" height="400" fill="{ESCURO}"/>
    <path d="M60,214 Q200,70 340,214" fill="none" stroke="{CLARO}" stroke-width="9"/>
    <g fill="{CLARO}">{"".join(pilares)}</g>
    <path d="M20,212 Q200,246 380,240 L380,298 Q200,294 20,252 Z" fill="{CLARO}"/>
    <path d="M20,252 Q200,294 380,298 L380,400 L20,400 Z" fill="{BORDO}"/>
  </g>
  <rect x="24" y="112" width="352" height="10" rx="2" fill="{CLARO}"/>
  <rect x="24" y="112" width="352" height="10" rx="2" fill="none" stroke="{ESCURO}" stroke-width="1.5"/>
  <path id="uflom-faixa" d="M58,238 Q200,268 352,272" fill="none"/>
  <text font-family="Optima, Candara, 'Gill Sans', Lato, sans-serif" font-size="17.5" fill="{ESCURO}">
    <textPath href="#uflom-faixa" startOffset="50%" text-anchor="middle">Lordelo do Ouro e Massarelos</textPath>
  </text>
  <text x="{CX}" y="341" text-anchor="middle" font-family="Optima, Candara, 'Gill Sans', Lato, sans-serif"
        font-size="43" letter-spacing="2.5" fill="{CLARO}">UFLOM</text>
  <g font-family="Optima, Candara, 'Gill Sans', Lato, sans-serif" font-size="18.5" letter-spacing="0.6" fill="{BORDO}" text-anchor="middle">
    <text x="{CX}" y="392">UNIÃO DAS FREGUESIAS DE</text>
    <text x="{CX}" y="417">LORDELO DO OURO E MASSARELOS</text>
  </g>
</svg>
'''
open(sys.argv[1], "w", encoding="utf-8").write(svg)
print(sys.argv[1], len(svg), "bytes,", len(pilares), "pilares")
