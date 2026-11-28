"""Carrega os relatos SINTÉTICOS da demo (seed/relatos_demo.json) na API rodando localmente.

    python scripts/carregar_demo.py                       # http://localhost:8000
    python scripts/carregar_demo.py --url http://localhost:8000 --pausa 8
    LOOKOUT_API_URL=http://localhost:8000 python scripts/carregar_demo.py

Envia na ordem de "ordem" (quem liga vem depois de com quem liga), espera --pausa segundos entre
relatos (cada POST /casos faz até 3 chamadas ao Gemini + 1 de embedding) e imprime as ligações
que a API devolveu. Sai com código 1 se algum relato falhar ou se faltar alguma ligação esperada
(lista os pares). Nunca imprime o texto do relato.

Timeout por relato (padrão 80 s): pior caso da extração na main (até 4 chamadas de LLM_TIMEOUT_S=15 s
= 60 s) + embedding (LLM_EMBEDDING_TIMEOUT_S, até 8 s por padrão) + folga.
"""

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

SEED = Path(__file__).resolve().parents[1] / "seed" / "relatos_demo.json"
TIMEOUT_PADRAO_S = 4 * 15 + 8 + 12  # extração (4 × 15 s) + embedding (8 s) + folga


def enviar(url: str, cliente_id: str, relato: str, timeout: float) -> tuple[int, dict]:
    corpo = json.dumps({"cliente_id": cliente_id, "relato": relato}).encode()
    pedido = urllib.request.Request(f"{url}/casos", data=corpo, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(pedido, timeout=timeout) as resp:
            return resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except ValueError:
            return e.code, {}


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--url", default=os.getenv("LOOKOUT_API_URL", "http://localhost:8000"))
    p.add_argument("--pausa", type=float, default=8.0, help="segundos entre relatos (orçamento do Gemini)")
    p.add_argument("--timeout", type=float, default=TIMEOUT_PADRAO_S, help="segundos por relato (pior caso)")
    args = p.parse_args(argv)
    url = args.url.rstrip("/")

    relatos = sorted(json.loads(SEED.read_text(encoding="utf-8"))["relatos"], key=lambda r: r["ordem"])
    ids: dict[str, str] = {}  # id do seed -> caso_id_curto devolvido pela API
    falhas = 0
    faltando: list[tuple[str, str, str]] = []  # (relato, com quem devia ligar, motivo)
    for i, r in enumerate(relatos):
        if i:
            time.sleep(args.pausa)
        status, corpo = enviar(url, r["cliente_id"], r["relato"], args.timeout)
        if status != 201:
            falhas += 1
            print(f"[{r['ordem']:2}] {r['id']:20} ERRO {status}: {corpo.get('detail', '')}")
            continue
        ids[r["id"]] = corpo["caso_id_curto"]
        reg = corpo["registro"]
        print(f"[{r['ordem']:2}] {r['id']:20} caso {corpo['caso_id_curto']} ({r['cliente_id']}) "
              f"tipologia={reg['contato']['tipologia']}")
        for lig in corpo.get("ligacoes", []):
            origem = next((k for k, v in ids.items() if v == lig["caso_id_curto"]), "?")
            print(f"       -> liga com {lig['caso_id_curto']} ({origem}) por {lig['motivo']}"
                  f" score={lig['score']:.2f} outro_cliente={lig['outro_cliente']}"
                  f" indicador={lig.get('indicador_mascarado')}")
        esperado = {(x["id"], x["motivo"]) for x in r["esperado"]["liga_com"]}
        obtido = {(next((k for k, v in ids.items() if v == lig["caso_id_curto"]), "?"), lig["motivo"])
                  for lig in corpo.get("ligacoes", []) if lig["motivo"] != "roteiro"}
        for com, motivo in sorted(esperado - obtido):
            faltando.append((r["id"], com, motivo))
            print(f"       !! faltou ligação com {com} por {motivo}")
    print(f"\n{len(relatos) - falhas}/{len(relatos)} relatos carregados em {url}")
    if faltando:
        print(f"{len(faltando)} ligação(ões) esperada(s) não voltaram:")
        for relato, com, motivo in faltando:
            print(f"  - {relato} -> {com} ({motivo})")
    return 1 if falhas or faltando else 0


if __name__ == "__main__":
    sys.exit(main())
