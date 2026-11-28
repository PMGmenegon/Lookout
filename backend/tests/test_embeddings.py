"""Embeddings do roteiro (Pessoa 1). Cliente falso, sem rede; só o teste `integracao` chama o Gemini."""

import logging
import math
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ia import embeddings
from app.ia.embeddings import gerar_embedding

_NOVO_CLIENTE_REAL = embeddings._novo_cliente  # antes de qualquer monkeypatch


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
                              "tarefa": config.task_type, "timeout_ms": config.http_options.timeout})
        return self.comportamento(len(self.chamadas))

    def close(self):
        self.fechado = True


@pytest.fixture
def cliente(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "fake-de-teste")
    monkeypatch.setenv("LLM_EMBEDDINGS_ATIVO", "1")
    for var in ("EMBED_DIM", "LLM_EMBEDDING_MODEL", "LLM_EMBEDDING_TIMEOUT_S"):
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
        (ErroSDK(503, "UNAVAILABLE", {"message": MARCADOR}), 1),  # uma tentativa só, sempre
        (TimeoutError(MARCADOR), 1),
        (ErroSDK(429, "RESOURCE_EXHAUSTED", {"message": MARCADOR}), 1),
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


@pytest.mark.parametrize("var,valor", [("GEMINI_API_KEY", ""), ("EMBED_DIM", "1536"), ("EMBED_DIM", "²"),
                                       ("LLM_EMBEDDING_TIMEOUT_S", "x"), ("LLM_EMBEDDING_TIMEOUT_S", "0.5"),
                                       ("LLM_EMBEDDING_TIMEOUT_S", "16"), ("LLM_EMBEDDING_TIMEOUT_S", "inf")])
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
    os.environ["LLM_EMBEDDINGS_ATIVO"] = "1"  # roteiros sintéticos
    banco_1 = gerar_embedding(ROTEIRO)
    banco_2 = gerar_embedding("Diz ser do setor de fraudes do banco, avisa de transação suspeita no cartão e pede "
                              "transferência por Pix para uma conta de proteção.")
    parente = gerar_embedding("Diz ser o filho que trocou de número e pede Pix urgente para pagar um boleto atrasado.")
    assert banco_1 and banco_2 and parente
    assert _cosseno(banco_1, banco_2) > max(_cosseno(banco_1, parente), _cosseno(banco_2, parente))


# ---------------- revisão PR #18: desligado por padrão, uma tentativa, prazo próprio ----------------
@pytest.fixture
def sdk_vigiado(monkeypatch):
    """Conta construções do google.genai.Client e chamadas a embed_content na FRONTEIRA do SDK
    (usa o _novo_cliente real, desfazendo o bloqueio de rede do conftest)."""
    from google import genai

    contagem = {"clientes": 0, "embed_content": 0}

    class ClienteVigiado:
        def __init__(self, *a, **k):
            contagem["clientes"] += 1
            self.models = self

        def embed_content(self, **k):
            contagem["embed_content"] += 1
            return _Resposta([1.0] * 768)

        def close(self):
            pass

    monkeypatch.setattr(genai, "Client", ClienteVigiado)
    monkeypatch.setattr(embeddings, "_novo_cliente", _NOVO_CLIENTE_REAL)
    return contagem


@pytest.mark.parametrize("valor", [None, "", "0", "false", "não", "off", "talvez"])
def test_desligado_por_padrao_zero_chamadas_no_sdk(monkeypatch, sdk_vigiado, valor):
    monkeypatch.setenv("GEMINI_API_KEY", "fake-de-teste")
    if valor is None:
        monkeypatch.delenv("LLM_EMBEDDINGS_ATIVO", raising=False)
    else:
        monkeypatch.setenv("LLM_EMBEDDINGS_ATIVO", valor)
    assert gerar_embedding("Fulano de Tal diz ser do banco e pede pix") is None
    assert sdk_vigiado == {"clientes": 0, "embed_content": 0}


def test_ligado_chega_ao_sdk_uma_vez(monkeypatch, sdk_vigiado):
    monkeypatch.setenv("GEMINI_API_KEY", "fake-de-teste")
    monkeypatch.setenv("LLM_EMBEDDINGS_ATIVO", "1")
    assert len(gerar_embedding("diz ser do banco e pede pix")) == 768
    assert sdk_vigiado == {"clientes": 1, "embed_content": 1}


def test_post_casos_com_flag_desligada_nao_envia_o_roteiro(monkeypatch, sdk_vigiado):
    from app import casos

    monkeypatch.setenv("GEMINI_API_KEY", "fake-de-teste")
    monkeypatch.delenv("LLM_EMBEDDINGS_ATIVO", raising=False)
    assert casos._gerar_embedding("Golpista Fulano de Tal diz ser do banco") is None
    assert sdk_vigiado["embed_content"] == 0


@pytest.mark.parametrize("valor,ms", [(None, 8000), ("1", 1000), ("2.5", 2500), ("15", 15000)])
def test_uma_tentativa_com_timeout_proprio_na_faixa(cliente, monkeypatch, valor, ms):
    if valor is not None:
        monkeypatch.setenv("LLM_EMBEDDING_TIMEOUT_S", valor)

    def falha(n):
        raise ErroSDK(503, "UNAVAILABLE", {})

    criados = cliente(falha)
    assert gerar_embedding(ROTEIRO) is None
    assert len(criados[0].chamadas) == 1  # nunca repete
    assert criados[0].chamadas[0]["timeout_ms"] == ms and 1000 <= ms <= 15000


def test_prazo_total_corta_e_fecha_o_cliente(cliente, monkeypatch):
    import threading
    import time

    monkeypatch.setenv("LLM_EMBEDDING_TIMEOUT_S", "1")
    liberar = threading.Event()

    def pendurado(n):
        liberar.wait(10)  # como um httpx que recebe bytes devagar: o timeout por fase não dispara
        return _Resposta([1.0] * 768)

    criados = cliente(pendurado)
    inicio = time.monotonic()
    try:
        assert gerar_embedding(ROTEIRO) is None
        assert time.monotonic() - inicio < 2 and criados[0].fechado
    finally:
        liberar.set()


# ---------------- revisão PR #18: carregar_demo.py sai com código != 0 se faltar ligação ----------------
def _loader():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
    import carregar_demo

    return carregar_demo


def test_loader_201_sem_ligacoes_sai_com_erro_e_lista_os_pares(monkeypatch, capsys):
    carregar_demo = _loader()
    contador = iter(range(100))

    def enviar(url, cliente_id, relato, timeout):
        n = next(contador)
        return 201, {"caso_id": f"id{n}", "caso_id_curto": f"c{n:05d}", "ligacoes": [],
                     "registro": {"contato": {"tipologia": "outro"}}}

    monkeypatch.setattr(carregar_demo, "enviar", enviar)
    monkeypatch.setattr(carregar_demo, "montar_relato", lambda r: r["relato"])  # sem transcrição (sem rede)
    codigo = carregar_demo.main(["--url", "http://teste", "--pausa", "0"])
    saida = capsys.readouterr().out
    assert codigo != 0
    assert "central-2 -> central-1 (telefone)" in saida and "investimento-cpf -> central-1 (chave_pix)" in saida


def test_loader_com_todas_as_ligacoes_sai_com_zero(monkeypatch):
    carregar_demo = _loader()
    curtos = {}

    def enviar(url, cliente_id, relato, timeout):
        rid = next(r["id"] for r in carregar_demo.json.loads(carregar_demo.SEED.read_text(encoding="utf-8"))["relatos"]
                   if r["relato"] == relato)
        curtos[rid] = f"c{len(curtos):05d}"
        ligs = {"central-2": [("central-1", "telefone")], "investimento-cpf": [("central-1", "chave_pix")],
                "central-com-print": [("central-3", "telefone")]}.get(rid, [])
        return 201, {"caso_id_curto": curtos[rid], "registro": {"contato": {"tipologia": "outro"}},
                     "ligacoes": [{"caso_id_curto": curtos[a], "motivo": m, "score": 1.0, "outro_cliente": False}
                                  for a, m in ligs]}

    monkeypatch.setattr(carregar_demo, "enviar", enviar)
    monkeypatch.setattr(carregar_demo, "montar_relato", lambda r: r["relato"])  # sem transcrição (sem rede)
    assert carregar_demo.main(["--url", "http://teste", "--pausa", "0"]) == 0


def test_loader_timeout_cobre_o_pior_caso():
    carregar_demo = _loader()
    # extração na main: até 4 chamadas de 15 s; embedding: padrão 8 s
    assert carregar_demo.TIMEOUT_PADRAO_S >= 4 * 15 + 8


@pytest.mark.integracao
def test_medir_similaridade_do_fingerprint_nos_pares_do_seed(monkeypatch, capsys):
    """Só mede (não muda ROTEIRO_LIMIAR): pares de roteiro parecido do seed e pares sem relação."""
    import json
    import os
    import time

    from app.ia.extracao import extrair
    from app.ia.fingerprint import fingerprint

    if not os.getenv("GEMINI_API_KEY") or os.getenv("GEMINI_API_KEY") == "fake":
        pytest.fail("GEMINI_API_KEY real não carregada (faça: set -a && . ./.env && set +a)")
    monkeypatch.setenv("LLM_EMBEDDINGS_ATIVO", "1")  # seed sintético
    seed = json.loads((Path(__file__).resolve().parents[1] / "seed" / "relatos_demo.json").read_text(encoding="utf-8"))
    relatos = {r["id"]: r["relato"] for r in seed["relatos"]}
    parecidos = [tuple(p) for p in seed["roteiro_parecido"]] + [("central-1", "central-2")]
    sem_relacao = [("central-1", "emprego-telegram"), ("parente-1", "venda-instagram")]
    ids = sorted({i for par in parecidos + sem_relacao for i in par})
    textos, vetores = {}, {}
    for i in ids:
        textos[i] = fingerprint(extrair(relatos[i]))
        vetores[i] = gerar_embedding(textos[i])
        assert vetores[i], f"sem embedding para {i}"
        time.sleep(1)
    limiar = float(os.getenv("ROTEIRO_LIMIAR") or "0.90")
    with capsys.disabled():
        print(f"\nROTEIRO_LIMIAR={limiar}")
        for i in ids:
            print(f"  {i:20} {textos[i]}")
        for rotulo, pares in (("parecido", parecidos), ("sem relação", sem_relacao)):
            for a, b in pares:
                s = _cosseno(vetores[a], vetores[b])
                print(f"  {rotulo:12} {a} × {b}: {s:.3f} ({'acima' if s >= limiar else 'abaixo'} do limiar)")
