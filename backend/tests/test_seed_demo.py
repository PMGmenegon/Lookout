"""Valida o seed sintético da demo sem rede: documentos válidos, indicadores que normalizam e pares ligados."""

import json
import re
import sys
import uuid
from collections import defaultdict
from pathlib import Path

import pytest
from validate_docbr import CPF

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.ia.normalizacao import (
    evidencia,
    normalizar_chave,
    normalizar_telefone,
    papel_do_identificador,
)

SEED = json.loads((BACKEND / "seed" / "relatos_demo.json").read_text(encoding="utf-8"))
RELATOS = SEED["relatos"]
POR_ID = {r["id"]: r for r in RELATOS}


def _indicadores(r):
    """(tipo, valor) como o casos.py grava: ("telefone", E.164) e ("chave_pix", chave normalizada)."""
    e = r["esperado"]
    out = set()
    if e["telefone"]:
        out.add(("telefone", e["telefone"]))
    if e["chave_pix"]:
        out.add(("chave_pix", e["chave_pix"]["valor"]))
    return out


def _token_no_relato(r, valor_normalizado, normalizar):
    """O token escrito no relato que normaliza para o valor esperado."""
    candidatos = re.findall(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|\+?\(?\d[\d\s().\-/]*\d", r["relato"])
    return next((t for t in candidatos if normalizar(t) == valor_normalizado), None)


def test_estrutura():
    assert 8 <= len(RELATOS) <= 12
    assert sorted(r["ordem"] for r in RELATOS) == list(range(1, len(RELATOS) + 1))
    assert len(POR_ID) == len(RELATOS)
    assert {r["cliente_id"] for r in RELATOS} == {"citibank", "inst_b"}
    assert all(len(r["relato"]) >= 20 for r in RELATOS)  # RELATO_MINIMO do casos.py


@pytest.mark.parametrize("r", RELATOS, ids=lambda r: r["id"])
def test_documentos_e_chaves_validos(r):
    chave = r["esperado"]["chave_pix"]
    if chave["tipo"] == "cpf":
        assert CPF().validate(chave["valor"])
    if chave["tipo"] == "aleatoria":
        assert uuid.UUID(chave["valor"]).version == 4
    if chave["tipo"] == "email":
        dominio = chave["valor"].split("@")[1]
        assert dominio in {"example.com", "example.org", "example.net"} or dominio.endswith(".invalid")  # reservados


@pytest.mark.parametrize("r", RELATOS, ids=lambda r: r["id"])
def test_telefone_e_chave_escritos_no_relato_normalizam(r):
    e = r["esperado"]
    if r.get("imagens"):
        # Telefone e chave estão SÓ no print: o texto não os cita e cada print anexado é um PNG que existe.
        assert e["telefone"] and _token_no_relato(r, e["telefone"], normalizar_telefone) is None
        assert _token_no_relato(r, e["chave_pix"]["valor"], lambda t: normalizar_chave(t).valor) is None
        for img in r["imagens"]:
            assert img["mime"] == "image/png"
            assert (BACKEND / img["arquivo"]).read_bytes().startswith(b"\x89PNG\r\n\x1a\n")
        return
    if e["telefone"]:
        token = _token_no_relato(r, e["telefone"], normalizar_telefone)
        assert token, "telefone esperado não está escrito no relato"
        assert evidencia(token, None, r["relato"]) > 0 and papel_do_identificador(token, r["relato"]) == "outro"
    token = _token_no_relato(r, e["chave_pix"]["valor"], lambda t: normalizar_chave(t).valor)
    assert token, "chave esperada não está escrita no relato"
    nc = normalizar_chave(token)
    assert (nc.valor, nc.tipo.value) == (e["chave_pix"]["valor"], e["chave_pix"]["tipo"]) and nc.vinculo
    assert papel_do_identificador(token, r["relato"]) == "outro"  # papel de golpista/recebedor
    for numero in e.get("nao_pode_virar_indicador", []):
        token = _token_no_relato(r, numero, normalizar_telefone)
        assert token and papel_do_identificador(token, r["relato"]) == "vitima"


def test_pares_que_compartilham_indicador_sao_exatamente_os_declarados():
    dono = defaultdict(list)
    for r in sorted(RELATOS, key=lambda r: r["ordem"]):
        for ind in _indicadores(r):
            dono[ind].append(r["id"])
    obtido = set()
    for (tipo, _), ids in dono.items():
        for i, posterior in enumerate(ids):
            obtido |= {(posterior, anterior, tipo) for anterior in ids[:i]}
    declarado = {(r["id"], x["id"], x["motivo"]) for r in RELATOS for x in r["esperado"]["liga_com"]}
    assert obtido == declarado
    ligados = {a for a, _, _ in obtido} | {b for _, b, _ in obtido}
    assert ligados == {"central-1", "central-2", "investimento-cpf", "central-3", "central-com-print"}
    for posterior, anterior, _ in declarado:
        assert POR_ID[anterior]["ordem"] < POR_ID[posterior]["ordem"]  # "na ordem certa"


def test_roteiro_parecido_com_indicadores_diferentes():
    for a, b in SEED["roteiro_parecido"]:
        assert POR_ID[a]["esperado"]["tipologia"] == POR_ID[b]["esperado"]["tipologia"]
        assert _indicadores(POR_ID[a]).isdisjoint(_indicadores(POR_ID[b]))
        assert not POR_ID[a]["esperado"]["liga_com"] and not POR_ID[b]["esperado"]["liga_com"]


def test_script_carrega_o_seed_na_ordem():
    sys.path.insert(0, str(BACKEND / "scripts"))
    import carregar_demo

    assert carregar_demo.SEED.exists()
