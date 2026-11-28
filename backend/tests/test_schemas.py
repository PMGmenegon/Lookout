import json
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.schemas import CasoDetalhe, RegistroCaso  # noqa: E402

EXEMPLO = BACKEND.parent / "docs" / "caso_exemplo.json"


def test_caso_exemplo_segue_o_contrato():
    caso = CasoDetalhe.model_validate(json.loads(EXEMPLO.read_text(encoding="utf-8")))
    assert caso.registro.contato.telefone == "+5583998120050"
    assert caso.registro.dinheiro.valor == 3500.0
    assert {lig.motivo for lig in caso.ligacoes} == {"telefone", "roteiro"}


def test_registro_vazio_tem_defaults_seguros():
    # Relato absurdo/curto deve virar ficha vazia, nunca erro (regra 5).
    r = RegistroCaso.model_validate({"contato": {}, "dinheiro": {}, "confianca": {}})
    assert r.contato.telefone is None
    assert r.contato.canal == "desconhecido"
    assert r.confianca.valor == 0
