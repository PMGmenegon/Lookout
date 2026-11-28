"""Embeddings do roteiro (Pessoa 1). Cliente falso, sem rede; só o teste `integracao` chama o Gemini."""

import logging
import math
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ia import embeddings
from app.ia.embeddings import gerar_embedding


class _Vetor:
    def __init__(self, values):
        self.values = values


class _Resposta:
    def __init__(self, values):
        self.embeddings = [_Vetor(values)]


class ClienteFalso:
    def __init__(self, comportamento):
        self.comportamento, self.chamadas, self.fechado, self.models = comportamento, [], False, self

    def embed_content(self, model, contents, config):
        self.chamadas.append({"modelo": model, "texto": contents, "dim": config.output_dimensionality,
                              "tarefa": config.task_type})
        return self.comportamento(len(self.chamadas))

    def close(self):
        self.fechado = True


@pytest.fixture
def cliente(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "fake-de-teste")
    for var in ("EMBED_DIM", "LLM_EMBEDDING_MODEL", "LLM_TIMEOUT_S"):
        monkeypatch.delenv(var, raising=False)
    criados = []

    def instalar(comportamento):
        def novo(cfg):
            c = ClienteFalso(comportamento)
            criados.append(c)
            return c

        monkeypatch.setattr(embeddings, "_novo_cliente", novo)
        return criados

    return instalar


class ErroSDK(Exception):
    def __init__(self, code, status, corpo):
        super().__init__(f"{code} {status}. {corpo}")  # como o APIError: a mensagem traz o corpo
        self.code, self.status = code, status


ROTEIRO = "Golpista diz ser da central do banco, fala de compra suspeita e pede Pix para conta segura."
MARCADOR = "MARCADOR_SINTETICO_5b2d"


def test_768_dimensoes_e_norma_1(cliente):
    criados = cliente(lambda n: _Resposta([3.0, 4.0] + [0.0] * 766))
    v = gerar_embedding(ROTEIRO)
    assert isinstance(v, list) and len(v) == 768 and all(isinstance(x, float) for x in v)
    assert math.isclose(math.fsum(x * x for x in v), 1.0) and v[:2] == [0.6, 0.8]
    chamada = criados[0].chamadas[0]
    assert (chamada["modelo"], chamada["dim"], chamada["tarefa"]) == ("gemini-embedding-001", 768, "SEMANTIC_SIMILARITY")
    assert criados[0].fechado


def test_modelo_pelo_env(cliente, monkeypatch):
    monkeypatch.setenv("LLM_EMBEDDING_MODEL", "gemini-embedding-2")
    criados = cliente(lambda n: _Resposta([1.0] * 768))
    assert gerar_embedding(ROTEIRO) is not None and criados[0].chamadas[0]["modelo"] == "gemini-embedding-2"


@pytest.mark.parametrize("texto", ["", "   ", "\n\t ", None])
def test_texto_vazio_devolve_none_sem_chamar_a_api(cliente, texto):
    criados = cliente(lambda n: pytest.fail("não devia chamar a API"))
    assert gerar_embedding(texto) is None and criados == []


@pytest.mark.parametrize(
    "valores",
    [[1.0] * 767, [1.0] * 769, [1.0] * 3072, [0.0] * 768, [float("nan")] + [1.0] * 767, [float("inf")] + [1.0] * 767],
)
def test_vetor_fora_do_formato_devolve_none(cliente, valores):
    cliente(lambda n: _Resposta(valores))
    assert gerar_embedding(ROTEIRO) is None


@pytest.mark.parametrize(
    "erro,chamadas",
    [
        (ErroSDK(503, "UNAVAILABLE", {"message": MARCADOR}), 2),  # transitória: repete 1 vez
        (TimeoutError(MARCADOR), 2),
        (ErroSDK(429, "RESOURCE_EXHAUSTED", {"message": MARCADOR}), 1),  # 4xx: não repete
        (ErroSDK(400, "INVALID_ARGUMENT", {"message": MARCADOR, "reason": "API_KEY_INVALID"}), 1),
    ],
)
def test_falha_do_provedor_devolve_none_sem_texto_nem_corpo_no_log(cliente, caplog, erro, chamadas):
    def falha(n):
        raise erro

    criados = cliente(falha)
    with caplog.at_level(logging.DEBUG):
        assert gerar_embedding(f"{ROTEIRO} {MARCADOR}-no-texto") is None
    assert len(criados[0].chamadas) == chamadas and criados[0].fechado
    assert MARCADOR not in caplog.text and "central do banco" not in caplog.text


def test_falha_na_1a_e_sucesso_na_2a(cliente):
    def instavel(n):
        if n == 1:
            raise ErroSDK(503, "UNAVAILABLE", {})
        return _Resposta([1.0] * 768)

    criados = cliente(instavel)
    assert len(gerar_embedding(ROTEIRO)) == 768 and len(criados[0].chamadas) == 2


@pytest.mark.parametrize("var,valor", [("GEMINI_API_KEY", ""), ("EMBED_DIM", "1536"), ("EMBED_DIM", "²"), ("LLM_TIMEOUT_S", "x")])
def test_config_invalida_devolve_none_sem_chamar(cliente, monkeypatch, var, valor):
    monkeypatch.setenv(var, valor)
    criados = cliente(lambda n: pytest.fail("não devia chamar"))
    assert gerar_embedding(ROTEIRO) is None and criados == []


def test_import_como_o_casos_py_faz(cliente):
    cliente(lambda n: _Resposta([1.0] * 768))

    def _gerar_embedding(texto):  # mesmo padrão de app/casos.py
        try:
            from app.ia.embeddings import gerar_embedding
        except ImportError:
            return None
        return gerar_embedding(texto)

    v = _gerar_embedding(ROTEIRO)
    assert isinstance(v, list) and len(v) == 768


def test_casos_py_passa_a_usar_o_modulo(cliente):
    from app import casos

    cliente(lambda n: _Resposta([1.0] * 768))
    assert len(casos._gerar_embedding(ROTEIRO)) == 768  # antes: None (ImportError)


def _cosseno(a, b):
    return math.fsum(x * y for x, y in zip(a, b, strict=True))  # vetores já normalizados


@pytest.mark.integracao
def test_falso_suporte_bancario_mais_perto_entre_si_que_de_falso_parente():
    import os

    if not os.getenv("GEMINI_API_KEY") or os.getenv("GEMINI_API_KEY") == "fake":
        pytest.fail("GEMINI_API_KEY real não carregada (faça: set -a && . ./.env && set +a)")
    banco_1 = gerar_embedding(ROTEIRO)
    banco_2 = gerar_embedding("Diz ser do setor de fraudes do banco, avisa de transação suspeita no cartão e pede "
                              "transferência por Pix para uma conta de proteção.")
    parente = gerar_embedding("Diz ser o filho que trocou de número e pede Pix urgente para pagar um boleto atrasado.")
    assert banco_1 and banco_2 and parente
    assert _cosseno(banco_1, banco_2) > max(_cosseno(banco_1, parente), _cosseno(banco_2, parente))
