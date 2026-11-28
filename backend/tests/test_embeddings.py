"""Fingerprint da abordagem e embeddings do roteiro (Pessoa 1). Só dados fictícios; sem rede, exceto integracao."""

import logging
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ia import embeddings
from app.ia.embeddings import gerar_embedding, similaridade_cosseno
from app.ia.extracao import ErroIA
from app.ia.fingerprint import fingerprint
from app.schemas import RegistroCaso


def ficha(canal="ligacao", tipologia="falsa_central", se_apresentou="central de segurança do banco", roteiro="",
          telefone=None, chave=None, tipo_chave="desconhecida", nome=None, valor=None):
    return RegistroCaso.model_validate({
        "contato": {"telefone": telefone, "telefone_bruto": telefone, "canal": canal, "tipologia": tipologia,
                    "se_apresentou_como": se_apresentou, "roteiro_resumo": roteiro},
        "dinheiro": {"chave_pix": chave, "tipo_chave": tipo_chave, "nome_recebedor": nome, "valor": valor,
                     "banco_destino": "Nubank"},
        "confianca": {},
    })


PII_MARIA = {"telefone": "+5583998120050", "chave": "ana.souza@exemplo.com", "tipo_chave": "email", "nome": "Ana Souza", "valor": 4800.0}
PII_JOAO = {"telefone": "+5511987654321", "chave": "52998224725", "tipo_chave": "cpf", "nome": "João Pereira", "valor": 1200.0}


def roteiro_central(pii):
    return (f"Golpista diz ser da central do banco, fala de compra suspeita de R$ {pii['valor']:.2f} e pede Pix "
            f"para conta segura na chave {pii['chave']}, CPF 529.982.247-25, ligando do {pii['telefone']}. "
            f"{pii['nome']} insiste e manda o UUID 123e4567-e89b-12d3-a456-426614174000.")


# ---------------- fingerprint ----------------
@pytest.mark.parametrize("pii", [PII_MARIA, PII_JOAO])
def test_fingerprint_nao_tem_dado_pessoal(pii):
    texto = fingerprint(ficha(roteiro=roteiro_central(pii), se_apresentou=f"{pii['nome']} da central do Banco", **pii))
    assert not re.search(r"\d", texto)  # nenhum número: telefone, CPF, CNPJ, valor, data, UUID
    assert "@" not in texto and "123e4567" not in texto
    palavras = set(texto.replace("|", " ").replace(":", " ").replace(",", " ").split())
    proibidas = set(pii["nome"].lower().split()) | {"nubank", "ana", "souza", "joão", "pereira", "cpf", "mil", "reais"}
    assert palavras.isdisjoint(proibidas)


def test_fingerprint_por_extenso_e_nome_no_inicio_da_frase():
    texto = fingerprint(ficha(roteiro="Carlos ligou dizendo ser do banco e pediu dois mil reais por pix. Ana confirmou."))
    palavras = set(texto.replace("|", " ").replace(":", " ").split())
    assert palavras.isdisjoint({"carlos", "ana", "dois", "mil", "reais"})


def test_mesma_abordagem_com_dados_pessoais_diferentes_gera_o_mesmo_texto():
    a = fingerprint(ficha(roteiro=roteiro_central(PII_MARIA), **PII_MARIA))
    b = fingerprint(ficha(roteiro=roteiro_central(PII_JOAO), **PII_JOAO))
    assert a == b and a  # não vazio
    assert "canal: ligacao" in a and "finge ser: funcionário de banco" in a
    assert "pretexto: transação suspeita" in a and "transferir para conta segura" in a


def test_fingerprint_estavel_e_campo_desconhecido_omitido():
    f = ficha(canal="desconhecido", tipologia="outro", se_apresentou=None, roteiro="")
    assert fingerprint(f) == ""
    f = ficha(canal="whatsapp", tipologia="falso_parente", se_apresentou="filho com número novo",
              roteiro="Diz ser filho com número novo e pede Pix para pagar boleto.")
    assert fingerprint(f) == fingerprint(f.model_copy(deep=True))
    assert fingerprint(f) == ("canal: whatsapp | tipologia: falso_parente | finge ser: parente | "
                              "pretexto: número novo, pagamento de conta | pede: fazer pix | "
                              "roteiro: diz ser filho com número novo e pede para pagar boleto")


# ---------------- embeddings com cliente falso (sem rede) ----------------
class _Embedding:
    def __init__(self, values):
        self.values = values


class _Resp:
    def __init__(self, values):
        self.embeddings = [_Embedding(values)]


class ClienteFalso:
    def __init__(self, comportamento):
        self.comportamento, self.chamadas, self.fechado, self.models = comportamento, [], False, self

    def embed_content(self, model, contents, config):
        self.chamadas.append((model, contents, config.output_dimensionality, config.task_type))
        return self.comportamento(len(self.chamadas), config.output_dimensionality)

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
    def __init__(self, code, status, mensagem="", razao=None):
        detalhes = [{"@type": "type.googleapis.com/google.rpc.ErrorInfo", "reason": razao}] if razao else []
        super().__init__(f"{code} {status}. {mensagem}")
        self.code, self.status = code, status
        self.details = {"error": {"code": code, "status": status, "message": mensagem, "details": detalhes}}


def test_gerar_embedding_devolve_vetor_normalizado_com_a_dimensao(cliente):
    criados = cliente(lambda n, dim: _Resp([3.0, 4.0] + [0.0] * (dim - 2)))
    v = gerar_embedding("Golpista diz ser do banco e pede pix para conta segura")
    assert isinstance(v, list) and len(v) == 768 and all(isinstance(x, float) for x in v)
    assert v[:2] == [0.6, 0.8] and abs(sum(x * x for x in v) - 1) < 1e-9
    modelo, _, dim, tarefa = criados[0].chamadas[0]
    assert (modelo, dim, tarefa) == ("gemini-embedding-001", 768, "SEMANTIC_SIMILARITY")
    assert criados[0].fechado


def test_modelo_e_dimensao_pelo_env(cliente, monkeypatch):
    monkeypatch.setenv("LLM_EMBEDDING_MODEL", "gemini-embedding-2")
    monkeypatch.setenv("EMBED_DIM", "256")
    criados = cliente(lambda n, dim: _Resp([1.0] * dim))
    assert len(gerar_embedding("pede pix")) == 256
    assert criados[0].chamadas[0][0] == "gemini-embedding-2" and criados[0].chamadas[0][2] == 256


def test_numeros_e_emails_nao_saem_para_o_provedor(cliente):
    criados = cliente(lambda n, dim: _Resp([1.0] * dim))
    gerar_embedding("liga do (83) 99812-0050 e pede R$ 2.000 para golpe@exemplo.com")
    enviado = criados[0].chamadas[0][1]
    assert "99812" not in enviado and "@" not in enviado and "2.000" not in enviado


@pytest.mark.parametrize("texto", ["", "   ", None, "... 123 456"])
def test_texto_vazio_nao_chama_o_provedor(cliente, texto):
    criados = cliente(lambda n, dim: pytest.fail("não devia chamar"))
    assert gerar_embedding(texto) == [] and criados == []


MARCADOR = "MARCADOR_SINTETICO_7c1e"


@pytest.mark.parametrize(
    "erro,chamadas,motivo",
    [
        (ErroSDK(503, "UNAVAILABLE", MARCADOR), 2, "provedor"),  # transitória: repete 1 vez
        (TimeoutError(MARCADOR), 2, "provedor"),
        (ErroSDK(429, "RESOURCE_EXHAUSTED", MARCADOR), 1, "provedor"),
        (ErroSDK(400, "INVALID_ARGUMENT", MARCADOR), 1, "provedor"),
        (ErroSDK(400, "INVALID_ARGUMENT", MARCADOR, razao="API_KEY_INVALID"), 1, "config"),
        (ErroSDK(401, "UNAUTHENTICATED", MARCADOR), 1, "config"),
    ],
)
def test_falha_vira_erro_ia_generico_sem_texto_no_log(cliente, caplog, erro, chamadas, motivo):
    def falha(n, dim):
        raise erro

    criados = cliente(falha)
    with caplog.at_level(logging.DEBUG), pytest.raises(ErroIA) as exc:
        gerar_embedding(f"relato com o texto {MARCADOR} dentro")
    assert exc.value.motivo == motivo and str(exc.value) == ErroIA.MENSAGEM and exc.value.__cause__ is None
    assert len(criados[0].chamadas) == chamadas and criados[0].fechado
    assert MARCADOR not in caplog.text and "relato com o texto" not in caplog.text


@pytest.mark.parametrize("resposta", [lambda n, dim: _Resp([1.0] * (dim - 1)), lambda n, dim: _Resp([0.0] * dim),
                                      lambda n, dim: _Resp([float("nan")] * dim)])
def test_resposta_fora_do_formato_vira_erro_ia(cliente, resposta):
    cliente(resposta)
    with pytest.raises(ErroIA):
        gerar_embedding("pede pix")


@pytest.mark.parametrize("var,valor", [("GEMINI_API_KEY", ""), ("EMBED_DIM", "²"), ("EMBED_DIM", "0"), ("EMBED_DIM", "abc"),
                                       ("LLM_TIMEOUT_S", "x")])
def test_config_invalida_vira_erro_ia_config_sem_chamar(cliente, monkeypatch, var, valor):
    monkeypatch.setenv(var, valor)
    criados = cliente(lambda n, dim: pytest.fail("não devia chamar"))
    with pytest.raises(ErroIA) as exc:
        gerar_embedding("pede pix")
    assert exc.value.motivo == "config" and criados == []


# ---------------- similaridade de cosseno ----------------
def test_cosseno():
    assert similaridade_cosseno([1.0, 2.0, 3.0], [1.0, 2.0, 3.0]) == pytest.approx(1.0)
    assert similaridade_cosseno([1.0, 2.0, 3.0], [-1.0, -2.0, -3.0]) == pytest.approx(-1.0)
    assert similaridade_cosseno([1.0, 0.0], [0.0, 5.0]) == pytest.approx(0.0)
    assert similaridade_cosseno([2.0, 0.0], [7.0, 0.0]) == pytest.approx(1.0)  # não depende da norma


@pytest.mark.parametrize("a,b,trecho", [([], [1.0], "vazio"), ([1.0], [], "vazio"), ([1.0, 2.0], [1.0], "tamanhos diferentes"),
                                        ([0.0, 0.0], [1.0, 1.0], "nulo"), ([float("inf"), 1.0], [1.0, 1.0], "não finito")])
def test_cosseno_erro_claro(a, b, trecho):
    with pytest.raises(ValueError, match=trecho):
        similaridade_cosseno(a, b)


# ---------------- interface usada pelo casos.py da Pessoa 2 ----------------
def test_import_como_o_casos_py_faz(cliente):
    cliente(lambda n, dim: _Resp([1.0] * dim))

    def _gerar_embedding(texto):  # cópia do jeito que app/casos.py importa e chama
        try:
            from app.ia.embeddings import gerar_embedding
        except ImportError:
            return None
        return gerar_embedding(texto)

    v = _gerar_embedding("Golpista diz ser do banco e pede pix")
    assert isinstance(v, list) and len(v) == 768


def test_casos_py_usa_o_modulo_real(cliente):
    from app import casos

    cliente(lambda n, dim: _Resp([1.0] * dim))
    v = casos._gerar_embedding("Golpista diz ser do banco e pede pix")
    assert v is not None and len(v) == 768  # antes: None (ImportError, sem ligação por roteiro)


# ---------------- integração (Gemini real) ----------------
@pytest.mark.integracao
def test_falso_suporte_bancario_fica_mais_perto_entre_si_que_de_falso_parente():
    import os

    if not os.getenv("GEMINI_API_KEY") or os.getenv("GEMINI_API_KEY") == "fake":
        pytest.fail("GEMINI_API_KEY real não carregada (faça: set -a && . ./.env && set +a)")
    banco_1 = ficha(roteiro=roteiro_central(PII_MARIA), **PII_MARIA)
    banco_2 = ficha(canal="ligacao", se_apresentou="atendente do setor de fraudes do banco",
                    roteiro="Diz ser do setor de fraudes do banco, avisa de transação suspeita no cartão e pede "
                            "transferência por Pix para uma conta de proteção.", **PII_JOAO)
    parente = ficha(canal="whatsapp", tipologia="falso_parente", se_apresentou="filho com número novo",
                    roteiro="Diz ser o filho que trocou de número e pede Pix urgente para pagar um boleto atrasado.",
                    **PII_JOAO)
    a, b, c = (gerar_embedding(fingerprint(f)) for f in (banco_1, banco_2, parente))
    entre_bancos = similaridade_cosseno(a, b)
    assert entre_bancos > similaridade_cosseno(a, c) and entre_bancos > similaridade_cosseno(b, c)
